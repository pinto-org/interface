import { getAnvilForkFloorBlock, useAutoConvertData, useAutoConvertSupported } from "@/state/useAutoConvertData";
import { useSeason } from "@/state/useSunData";
import useTokenData from "@/state/useTokenData";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { type Address, type Client, parseAbi, parseAbiItem } from "viem";
import { getBlock, getLogs, readContract } from "viem/actions";
import { useChainId, useConfig } from "wagmi";

const PINTO_FEE_BURNED_EVENT = parseAbiItem("event PintoFeeBurned(uint256 amount)");
const FEE_WELL_VIEW_ABI = parseAbi(["function swapFeeBps() view returns (uint256)"]);

export type FeeBurnTimeframe = "1D" | "1W" | "1M" | "1Y" | "ALL";

export interface FeeBurnEvent {
  well: Address;
  amount: bigint;
  blockNumber: bigint;
  timestamp: number;
  txHash?: string;
}

export interface FeeBurnBucket {
  startSec: number;
  endSec: number;
  label: string;
  amount: bigint;
  cumulativeAmount: bigint;
  byWell: Record<string, bigint>;
  cumulativeByWell: Record<string, bigint>;
  count: number;
}

export interface FeeBurnWindowSummary {
  timeframe: FeeBurnTimeframe;
  totalPinto: bigint;
  eventCount: number;
  byWell: Record<string, { amount: bigint; count: number }>;
  buckets: FeeBurnBucket[];
}

export interface SwapFeesBurnedData {
  events: FeeBurnEvent[];
  nowSec: number;
  feeBpsByWell: Record<string, number>;
  scannedFromBlock: bigint;
  scannedToBlock: bigint;
}

type BurnLogCacheEntry = {
  fromBlock: bigint;
  toBlock: bigint;
  toBlockHash: `0x${string}` | null;
  events: FeeBurnEvent[];
};

const burnLogCache = new Map<string, BurnLogCacheEntry>();
const blockTimestampCache = new Map<string, number>();

const TIMEFRAME_SECONDS: Record<Exclude<FeeBurnTimeframe, "ALL">, number> = {
  "1D": 86_400,
  "1W": 7 * 86_400,
  "1M": 30 * 86_400,
  "1Y": 365 * 86_400,
};

function formatBucketLabel(timestampSec: number, timeframe: FeeBurnTimeframe): string {
  const date = new Date(timestampSec * 1000);
  if (timeframe === "1D") {
    return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
  if (timeframe === "1Y" || timeframe === "ALL") {
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function summarizeSwapFeesBurned(
  events: readonly FeeBurnEvent[],
  nowSec: number,
  timeframe: FeeBurnTimeframe,
): FeeBurnWindowSummary {
  const cutoffSec = timeframe === "ALL" ? 0 : Math.max(0, nowSec - TIMEFRAME_SECONDS[timeframe]);
  const filtered = events
    .filter((e) => e.timestamp >= cutoffSec)
    .sort((a, b) => a.timestamp - b.timestamp || (a.blockNumber < b.blockNumber ? -1 : 1));

  let totalPinto = 0n;
  const byWell: Record<string, { amount: bigint; count: number }> = {};
  for (const ev of filtered) {
    totalPinto += ev.amount;
    const key = ev.well.toLowerCase();
    const cur = byWell[key] ?? { amount: 0n, count: 0 };
    cur.amount += ev.amount;
    cur.count += 1;
    byWell[key] = cur;
  }

  // Build evenly-spaced time buckets for the selected window so empty periods show cleanly as 0.
  const buckets: FeeBurnBucket[] = [];
  if (filtered.length > 0) {
    let bucketSizeSec: number;
    let windowStartSec: number;
    let windowEndSec = Math.max(nowSec, filtered[filtered.length - 1].timestamp);

    if (timeframe === "1D") {
      bucketSizeSec = 3_600; // 24 hourly buckets
      windowStartSec = windowEndSec - 24 * 3_600;
    } else if (timeframe === "1W") {
      bucketSizeSec = 86_400; // 7 daily buckets
      windowStartSec = windowEndSec - 7 * 86_400;
    } else if (timeframe === "1M") {
      bucketSizeSec = 86_400; // 30 daily buckets
      windowStartSec = windowEndSec - 30 * 86_400;
    } else if (timeframe === "1Y") {
      bucketSizeSec = 14 * 86_400; // ~26 bi-weekly buckets
      windowStartSec = windowEndSec - 365 * 86_400;
    } else {
      const firstTs = filtered[0].timestamp;
      const span = Math.max(3_600, windowEndSec - firstTs);
      if (span <= 86_400) {
        bucketSizeSec = 3_600;
      } else if (span <= 30 * 86_400) {
        bucketSizeSec = 86_400;
      } else {
        bucketSizeSec = Math.ceil(span / 24);
      }
      windowStartSec = firstTs;
      windowEndSec = Math.max(windowEndSec, windowStartSec + bucketSizeSec);
    }

    const bucketCount = Math.max(1, Math.min(32, Math.ceil((windowEndSec - windowStartSec) / bucketSizeSec)));
    const actualStep = Math.max(1, Math.ceil((windowEndSec - windowStartSec) / bucketCount));

    for (let i = 0; i < bucketCount; i++) {
      const startSec = windowStartSec + i * actualStep;
      const endSec = i === bucketCount - 1 ? windowEndSec + 1 : startSec + actualStep;
      buckets.push({
        startSec,
        endSec,
        label: formatBucketLabel(startSec, timeframe),
        amount: 0n,
        cumulativeAmount: 0n,
        byWell: {},
        cumulativeByWell: {},
        count: 0,
      });
    }

    for (const ev of filtered) {
      let idx = Math.floor((ev.timestamp - windowStartSec) / actualStep);
      if (idx < 0) idx = 0;
      if (idx >= buckets.length) idx = buckets.length - 1;
      const wellKey = ev.well.toLowerCase();
      buckets[idx].amount += ev.amount;
      buckets[idx].byWell[wellKey] = (buckets[idx].byWell[wellKey] ?? 0n) + ev.amount;
      buckets[idx].count += 1;
    }

    let running = 0n;
    const runningByWell: Record<string, bigint> = {};
    for (const bucket of buckets) {
      running += bucket.amount;
      bucket.cumulativeAmount = running;
      for (const [wellKey, amt] of Object.entries(bucket.byWell)) {
        runningByWell[wellKey] = (runningByWell[wellKey] ?? 0n) + amt;
      }
      bucket.cumulativeByWell = { ...runningByWell };
    }
  }

  return {
    timeframe,
    totalPinto,
    eventCount: filtered.length,
    byWell,
    buckets,
  };
}

async function fetchBurnLogsChunked(
  client: Client,
  wells: Address[],
  fromBlock: bigint,
  toBlock: bigint,
  chunkSize: bigint,
  chainId: number,
): Promise<FeeBurnEvent[]> {
  if (fromBlock > toBlock || wells.length === 0) return [];
  const rawLogs: { address: Address; amount: bigint; blockNumber: bigint; txHash?: string }[] = [];
  let cursor = fromBlock;
  while (cursor <= toBlock) {
    const end = cursor + chunkSize - 1n < toBlock ? cursor + chunkSize - 1n : toBlock;
    const chunk = await getLogs(client, {
      address: wells,
      event: PINTO_FEE_BURNED_EVENT,
      fromBlock: cursor,
      toBlock: end,
    });
    for (const log of chunk) {
      const amount = BigInt(log.args.amount ?? 0n);
      if (amount <= 0n || log.blockNumber === null) continue;
      rawLogs.push({
        address: log.address,
        amount,
        blockNumber: log.blockNumber,
        txHash: log.transactionHash ?? undefined,
      });
    }
    cursor = end + 1n;
  }

  if (rawLogs.length === 0) return [];

  const uniqueBlocks = [...new Set(rawLogs.map((l) => l.blockNumber))];
  const missingBlocks = uniqueBlocks.filter((bn) => !blockTimestampCache.has(`${chainId}:${bn.toString()}`));

  // Fetch missing block timestamps in bounded batches.
  for (let i = 0; i < missingBlocks.length; i += 20) {
    const batch = missingBlocks.slice(i, i + 20);
    const blocks = await Promise.all(batch.map((blockNumber) => getBlock(client, { blockNumber })));
    blocks.forEach((blk, idx) => {
      blockTimestampCache.set(`${chainId}:${batch[idx].toString()}`, Number(blk.timestamp));
    });
  }

  return rawLogs.map((l) => ({
    well: l.address,
    amount: l.amount,
    blockNumber: l.blockNumber,
    timestamp: blockTimestampCache.get(`${chainId}:${l.blockNumber.toString()}`) ?? 0,
    txHash: l.txHash,
  }));
}

export async function readSwapFeesBurned(
  client: Client,
  wells: Address[],
  chainId: number,
): Promise<SwapFeesBurnedData> {
  const latestBlock = await getBlock(client, { blockTag: "latest" });
  const nowSec = Number(latestBlock.timestamp);
  const isLocal = chainId === 1337 || chainId === 31337 || chainId === 41337;
  // Base blocks are ~2s: 20,000 blocks on mainnet (~11h default chunked scan; wider on local fork).
  const lookback = isLocal ? 100_000n : 100_000n;
  const chunkSize = isLocal ? 50_000n : 5_000n;

  let targetFrom = latestBlock.number > lookback ? latestBlock.number - lookback : 0n;
  if (isLocal) {
    const forkFloor = await getAnvilForkFloorBlock(client);
    if (forkFloor !== null && forkFloor > targetFrom) {
      targetFrom = forkFloor;
    }
  }

  const feeEntries = await Promise.all(
    wells.map(async (well) => {
      const bps = await readContract(client, {
        address: well,
        abi: FEE_WELL_VIEW_ABI,
        functionName: "swapFeeBps",
        blockNumber: latestBlock.number,
      }).catch(() => undefined);
      return [well.toLowerCase(), typeof bps === "bigint" ? Number(bps) : -1] as const;
    }),
  );
  const feeBpsByWell: Record<string, number> = {};
  const feeWells: Address[] = [];
  for (let i = 0; i < wells.length; i++) {
    const [key, bps] = feeEntries[i];
    if (bps >= 0) {
      feeBpsByWell[key] = bps;
      feeWells.push(wells[i]);
    }
  }

  if (feeWells.length === 0 || targetFrom > latestBlock.number) {
    return {
      events: [],
      nowSec,
      feeBpsByWell,
      scannedFromBlock: targetFrom,
      scannedToBlock: latestBlock.number,
    };
  }

  const cacheKey = `${chainId}:${feeWells
    .map((w) => w.toLowerCase())
    .sort()
    .join(",")}`;
  const cached = burnLogCache.get(cacheKey);
  let events: FeeBurnEvent[];
  let canExtend = false;

  if (cached && latestBlock.number >= cached.toBlock && targetFrom >= cached.fromBlock && cached.toBlockHash) {
    try {
      const checkBlock =
        cached.toBlock === latestBlock.number
          ? latestBlock
          : await getBlock(client, { blockNumber: cached.toBlock });
      canExtend = checkBlock.hash === cached.toBlockHash;
    } catch {
      canExtend = false;
    }
  }

  if (canExtend && cached) {
    const incrementalFrom = cached.toBlock + 1n > targetFrom ? cached.toBlock + 1n : targetFrom;
    const newer =
      latestBlock.number >= incrementalFrom
        ? await fetchBurnLogsChunked(client, feeWells, incrementalFrom, latestBlock.number, chunkSize, chainId)
        : [];
    events = [...cached.events.filter((e) => e.blockNumber >= targetFrom), ...newer];
  } else {
    events = await fetchBurnLogsChunked(client, feeWells, targetFrom, latestBlock.number, chunkSize, chainId);
  }

  burnLogCache.set(cacheKey, {
    fromBlock: targetFrom,
    toBlock: latestBlock.number,
    toBlockHash: latestBlock.hash,
    events,
  });

  return {
    events,
    nowSec,
    feeBpsByWell,
    scannedFromBlock: targetFrom,
    scannedToBlock: latestBlock.number,
  };
}

export function useSwapFeesBurned(enabledOverride = true) {
  const chainId = useChainId();
  const config = useConfig();
  const season = useSeason();
  const { lpTokens } = useTokenData();
  const { isSupported: autoConvertSupported } = useAutoConvertSupported();
  const { data: autoConvert } = useAutoConvertData();

  const wells = useMemo(() => {
    const seen = new Map<string, Address>();
    for (const w of autoConvert?.state.wells ?? []) {
      seen.set(w.toLowerCase(), w);
    }
    for (const token of lpTokens) {
      if (token.isWhitelisted) {
        seen.set(token.address.toLowerCase(), token.address);
      }
    }
    return Array.from(seen.values());
  }, [autoConvert?.state.wells, lpTokens]);

  const enabled = Boolean(
    enabledOverride &&
      autoConvertSupported &&
      wells.length > 0 &&
      [8453, 1337, 31337, 41337].includes(chainId),
  );

  const query = useQuery({
    queryKey: ["swapFeesBurned", chainId, wells.map((w) => w.toLowerCase()).sort().join(","), season],
    enabled,
    queryFn: async () => {
      const client = config.getClient({ chainId });
      return readSwapFeesBurned(client, wells, chainId);
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  return {
    ...query,
    data: enabled && !query.isError ? query.data : undefined,
  };
}
