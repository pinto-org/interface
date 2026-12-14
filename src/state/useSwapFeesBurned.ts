import { SG_FETCH_DISABLED, subgraphs } from "@/constants/subgraph";
import { fetchSwapFeesBurnedFromSubgraph } from "@/state/swapFeesSubgraph";
import { getAnvilForkFloorBlock, useAutoConvertData } from "@/state/useAutoConvertData";
import { useSeason } from "@/state/useSunData";
import useTokenData from "@/state/useTokenData";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { type Address, type Client, parseAbi, parseAbiItem } from "viem";
import { getBlock, getLogs, readContract } from "viem/actions";
import { useChainId, useConfig } from "wagmi";

const PINTO_FEE_BURNED_EVENT = parseAbiItem("event PintoFeeBurned(uint256 amount)");
const FEE_WELL_VIEW_ABI = parseAbi(["function swapFeeBps() view returns (uint256)"]);

/** Base mainnet block where PINTOUSDC, PINTOcbBTC, and PINTOcbETH upgraded to PintoFeeWell. */
export const BASE_FEE_WELL_UPGRADE_BLOCK = 69_998_926n;

export type FeeBurnTimeframe = "1D" | "1W" | "1M" | "1Y" | "ALL";

export interface FeeBurnEvent {
  well: Address;
  amount: bigint;
  blockNumber: bigint;
  timestamp: number;
  txHash?: string;
  eventCount?: number;
  /** Optional UTC bucket width in seconds for aggregated subgraph snapshots (3600 or 86400). */
  bucketSpanSec?: number;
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
  logError?: boolean;
}

type BurnLogCacheEntry = {
  fromBlock: bigint;
  toBlock: bigint;
  toBlockHash: `0x${string}` | null;
  events: FeeBurnEvent[];
};

const burnLogCache = new Map<string, BurnLogCacheEntry>();
const blockTimestampCache = new Map<string, number>();
const confirmedFeeRatesCache = new Map<number, Record<string, number>>();
const MAX_SUBGRAPH_TAIL_BLOCKS = 20_000n;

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
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function summarizeSwapFeesBurned(
  events: readonly FeeBurnEvent[],
  nowSec: number,
  timeframe: FeeBurnTimeframe,
): FeeBurnWindowSummary {
  const cutoffSec = timeframe === "ALL" ? 0 : Math.max(0, nowSec - TIMEFRAME_SECONDS[timeframe]);
  const filtered = events
    .filter((e) => (e.bucketSpanSec ? e.timestamp + e.bucketSpanSec > cutoffSec : e.timestamp >= cutoffSec))
    .sort((a, b) => a.timestamp - b.timestamp || (a.blockNumber < b.blockNumber ? -1 : 1));

  let totalPinto = 0n;
  let totalEventCount = 0;
  const byWell: Record<string, { amount: bigint; count: number }> = {};
  for (const ev of filtered) {
    const deltaCount = ev.eventCount ?? 1;
    totalPinto += ev.amount;
    totalEventCount += deltaCount;
    const key = ev.well.toLowerCase();
    const cur = byWell[key] ?? { amount: 0n, count: 0 };
    cur.amount += ev.amount;
    cur.count += deltaCount;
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
      buckets[idx].count += ev.eventCount ?? 1;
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
    eventCount: totalEventCount,
    byWell,
    buckets,
  };
}

type RawBurnLog = {
  address: Address;
  amount: bigint;
  blockNumber: bigint;
  txHash?: string;
};

const MIN_ADAPTIVE_CHUNK = 500n;

async function fetchBurnRangeAdaptive(
  client: Client,
  wells: Address[],
  fromBlock: bigint,
  toBlock: bigint,
  retriesLeft = 1,
): Promise<RawBurnLog[]> {
  try {
    const chunk = await getLogs(client, {
      address: wells,
      event: PINTO_FEE_BURNED_EVENT,
      fromBlock,
      toBlock,
    });
    const parsed: RawBurnLog[] = [];
    for (const log of chunk) {
      const amount = BigInt(log.args.amount ?? 0n);
      if (amount <= 0n || log.blockNumber === null) continue;
      parsed.push({
        address: log.address,
        amount,
        blockNumber: log.blockNumber,
        txHash: log.transactionHash ?? undefined,
      });
    }
    return parsed;
  } catch (err) {
    const span = toBlock - fromBlock + 1n;
    if (span > MIN_ADAPTIVE_CHUNK) {
      const mid = fromBlock + (toBlock - fromBlock) / 2n;
      const left = await fetchBurnRangeAdaptive(client, wells, fromBlock, mid, retriesLeft);
      const right = await fetchBurnRangeAdaptive(client, wells, mid + 1n, toBlock, retriesLeft);
      return [...left, ...right];
    }
    if (retriesLeft > 0) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      return fetchBurnRangeAdaptive(client, wells, fromBlock, toBlock, retriesLeft - 1);
    }
    throw err;
  }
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

  const ranges: Array<[bigint, bigint]> = [];
  let cursor = fromBlock;
  while (cursor <= toBlock) {
    const end = cursor + chunkSize - 1n < toBlock ? cursor + chunkSize - 1n : toBlock;
    ranges.push([cursor, end]);
    cursor = end + 1n;
  }

  const rawLogs: RawBurnLog[] = [];
  const concurrency = 3;
  for (let i = 0; i < ranges.length; i += concurrency) {
    const batch = ranges.slice(i, i + concurrency);
    const results = await Promise.all(batch.map(([start, end]) => fetchBurnRangeAdaptive(client, wells, start, end)));
    for (const part of results) {
      rawLogs.push(...part);
    }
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

export async function readFeeWellRates(
  client: Client,
  wells: Address[],
  blockNumber?: bigint,
): Promise<Record<string, number>> {
  const entries = await Promise.all(
    wells.map(async (well) => {
      const bps = await readContract(client, {
        address: well,
        abi: FEE_WELL_VIEW_ABI,
        functionName: "swapFeeBps",
        ...(blockNumber !== undefined ? { blockNumber } : {}),
      }).catch(() => undefined);
      return [well.toLowerCase(), typeof bps === "bigint" ? Number(bps) : -1] as const;
    }),
  );
  const feeBpsByWell: Record<string, number> = {};
  for (const [key, bps] of entries) {
    if (bps >= 0) {
      feeBpsByWell[key] = bps;
    }
  }
  return feeBpsByWell;
}

export async function readSwapFeesBurned(
  client: Client,
  wells: Address[],
  chainId: number,
): Promise<SwapFeesBurnedData> {
  const latestBlock = await getBlock(client, { blockTag: "latest" });
  const nowSec = Number(latestBlock.timestamp);
  const isLocal = chainId === 1337 || chainId === 31337 || chainId === 41337;
  const fallbackLookback = 100_000n;
  const chunkSize = isLocal ? 20_000n : 5_000n;

  let targetFrom: bigint;
  if (isLocal) {
    const forkFloor = await getAnvilForkFloorBlock(client);
    if (forkFloor !== null && forkFloor >= BASE_FEE_WELL_UPGRADE_BLOCK) {
      // Fork of post-upgrade Base mainnet: include real mainnet burns since Well upgrade + local fork burns.
      targetFrom = BASE_FEE_WELL_UPGRADE_BLOCK;
    } else if (forkFloor !== null) {
      // Pre-upgrade QA fork: keep scans strictly inside local Anvil state.
      targetFrom = forkFloor;
    } else {
      targetFrom = latestBlock.number > fallbackLookback ? latestBlock.number - fallbackLookback : 0n;
    }
  } else if (chainId === 8453 && latestBlock.number >= BASE_FEE_WELL_UPGRADE_BLOCK) {
    targetFrom = BASE_FEE_WELL_UPGRADE_BLOCK;
  } else {
    targetFrom = latestBlock.number > fallbackLookback ? latestBlock.number - fallbackLookback : 0n;
  }

  const rawFeeBpsByWell = await readFeeWellRates(client, wells, latestBlock.number);
  const priorRates = confirmedFeeRatesCache.get(chainId) ?? {};
  const feeBpsByWell: Record<string, number> = { ...priorRates, ...rawFeeBpsByWell };
  if (Object.keys(rawFeeBpsByWell).length > 0) {
    confirmedFeeRatesCache.set(chainId, feeBpsByWell);
  }
  const feeWells = wells.filter((w) => feeBpsByWell[w.toLowerCase()] !== undefined);

  // Base mainnet: prefer upgraded exchange/basin subgraph aggregates (O(1) all-time history),
  // falling back seamlessly to onchain eth_getLogs scanning until basin 1.4.0 is live.
  const basinSubgraphUrl = !isLocal && !SG_FETCH_DISABLED ? subgraphs[chainId]?.basin : undefined;
  if (chainId === 8453 && basinSubgraphUrl && targetFrom <= latestBlock.number) {
    const sgFees = await fetchSwapFeesBurnedFromSubgraph(basinSubgraphUrl, nowSec);
    if (
      sgFees &&
      sgFees.reconciled &&
      sgFees.indexedBlock >= BASE_FEE_WELL_UPGRADE_BLOCK &&
      sgFees.indexedBlock <= latestBlock.number &&
      latestBlock.number - sgFees.indexedBlock <= MAX_SUBGRAPH_TAIL_BLOCKS
    ) {
      let canonical = true;
      if (sgFees.indexedBlockHash) {
        try {
          const rpcBlock =
            sgFees.indexedBlock === latestBlock.number
              ? latestBlock
              : await getBlock(client, { blockNumber: sgFees.indexedBlock });
          canonical = Boolean(rpcBlock.hash && rpcBlock.hash.toLowerCase() === sgFees.indexedBlockHash);
        } catch {
          canonical = false;
        }
      }

      if (canonical) {
        const allowedWellSet = new Set([
          ...feeWells.map((w) => w.toLowerCase()),
          ...sgFees.canonicalWells.map((w) => w.toLowerCase()),
        ]);
        const tailWells = Array.from(allowedWellSet) as Address[];
        let combinedEvents = sgFees.events.filter((e) => allowedWellSet.has(e.well.toLowerCase()));
        let scannedToBlock = sgFees.indexedBlock;
        let logError = false;

        if (latestBlock.number > sgFees.indexedBlock && tailWells.length > 0) {
          try {
            const tail = await fetchBurnLogsChunked(
              client,
              tailWells,
              sgFees.indexedBlock + 1n,
              latestBlock.number,
              chunkSize,
              chainId,
            );
            if (tail.length > 0) {
              combinedEvents = [...combinedEvents, ...tail];
            }
            scannedToBlock = latestBlock.number;
          } catch {
            // Surface partial-tail failure explicitly so UI/React Query reflects verified coverage.
            logError = true;
          }
        }

        return {
          events: combinedEvents,
          nowSec,
          feeBpsByWell,
          scannedFromBlock: targetFrom,
          scannedToBlock,
          logError,
        };
      }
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
  let events: FeeBurnEvent[] = [];
  let canExtend = false;

  if (cached && latestBlock.number >= cached.toBlock && targetFrom >= cached.fromBlock && cached.toBlockHash) {
    try {
      const checkBlock =
        cached.toBlock === latestBlock.number ? latestBlock : await getBlock(client, { blockNumber: cached.toBlock });
      canExtend = checkBlock.hash === cached.toBlockHash;
    } catch {
      canExtend = false;
    }
  }

  try {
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
      logError: false,
    };
  } catch {
    // Keep feeBpsByWell and any cached events intact so the panel degrades gracefully instead of vanishing.
    return {
      events: cached ? cached.events.filter((e) => e.blockNumber >= targetFrom) : [],
      nowSec,
      feeBpsByWell,
      scannedFromBlock: cached?.fromBlock ?? targetFrom,
      scannedToBlock: cached?.toBlock ?? latestBlock.number,
      logError: true,
    };
  }
}

export function useFeeWellsSupported() {
  const chainId = useChainId();
  const config = useConfig();
  const { lpTokens } = useTokenData();

  const candidateWells = useMemo(() => lpTokens.filter((t) => t.isWhitelisted).map((t) => t.address), [lpTokens]);
  const wellKey = useMemo(
    () =>
      candidateWells
        .map((w) => w.toLowerCase())
        .sort()
        .join(","),
    [candidateWells],
  );
  const enabled = Boolean(candidateWells.length > 0 && [8453, 1337, 31337, 41337].includes(chainId));

  const query = useQuery({
    queryKey: ["feeWellsSupported", chainId, wellKey],
    enabled,
    queryFn: async () => {
      const client = config.getClient({ chainId });
      return readFeeWellRates(client, candidateWells);
    },
    staleTime: 60_000,
    refetchInterval: (q) => (q.state.data && Object.keys(q.state.data).length > 0 ? 120_000 : 60_000),
    refetchOnWindowFocus: true,
  });

  const feeBpsByWell = enabled && !query.isError && query.data ? query.data : {};
  const isSupported = Object.keys(feeBpsByWell).length > 0;

  return {
    isSupported,
    feeBpsByWell,
    isLoading: enabled && query.isLoading,
    isError: enabled && query.isError,
  };
}

export function useSwapFeesBurned(enabledOverride = true) {
  const chainId = useChainId();
  const config = useConfig();
  const season = useSeason();
  const { lpTokens } = useTokenData();
  const { isSupported: feeWellsSupported } = useFeeWellsSupported();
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
    enabledOverride && feeWellsSupported && wells.length > 0 && [8453, 1337, 31337, 41337].includes(chainId),
  );

  const query = useQuery({
    queryKey: [
      "swapFeesBurned",
      chainId,
      wells
        .map((w) => w.toLowerCase())
        .sort()
        .join(","),
      season,
    ],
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

export function useWellSwapFeesBurned(wellAddress?: string) {
  const { data, isLoading, isError } = useSwapFeesBurned(Boolean(wellAddress));

  return useMemo(() => {
    const key = wellAddress?.toLowerCase();
    if (!key || !data) {
      return {
        isFeeWell: false,
        feeBps: undefined as number | undefined,
        totalPinto: 0n,
        past24hPinto: 0n,
        past7dPinto: 0n,
        eventCount: 0,
        sharePct: 0,
        allWellsTotalPinto: 0n,
        scannedFromBlock: undefined as bigint | undefined,
        scannedToBlock: undefined as bigint | undefined,
        logError: false,
        isLoading,
        isError,
      };
    }

    const feeBps = data.feeBpsByWell[key];
    const isFeeWell = feeBps !== undefined;
    const allSummary = summarizeSwapFeesBurned(data.events, data.nowSec, "ALL");
    const daySummary = summarizeSwapFeesBurned(data.events, data.nowSec, "1D");
    const weekSummary = summarizeSwapFeesBurned(data.events, data.nowSec, "1W");

    const wellAll = allSummary.byWell[key];
    const totalPinto = wellAll?.amount ?? 0n;
    const eventCount = wellAll?.count ?? 0;
    const past24hPinto = daySummary.byWell[key]?.amount ?? 0n;
    const past7dPinto = weekSummary.byWell[key]?.amount ?? 0n;
    const sharePct = allSummary.totalPinto > 0n ? Number((totalPinto * 10_000n) / allSummary.totalPinto) / 100 : 0;

    return {
      isFeeWell,
      feeBps,
      totalPinto,
      past24hPinto,
      past7dPinto,
      eventCount,
      sharePct,
      allWellsTotalPinto: allSummary.totalPinto,
      scannedFromBlock: data.scannedFromBlock,
      scannedToBlock: data.scannedToBlock,
      logError: Boolean(data.logError),
      isLoading,
      isError,
    };
  }, [wellAddress, data, isLoading, isError]);
}
