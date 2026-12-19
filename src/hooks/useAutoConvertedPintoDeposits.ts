import { autoConvertABI } from "@/constants/abi/autoConvertABI";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { getAnvilForkFloorBlock, useAutoConvertSupported } from "@/state/useAutoConvertData";
import { useSeason } from "@/state/useSunData";
import type { Token } from "@/utils/types";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { type Address, type Client, parseAbiItem } from "viem";
import { getBlock, getLogs } from "viem/actions";
import { useAccount, useChainId, useConfig } from "wagmi";

const ADD_DEPOSIT_EVENT = parseAbiItem(
  "event AddDeposit(address indexed account, address indexed token, int96 stem, uint256 amount, uint256 bdv)",
);

const AUTO_CONVERT_POSITION_EVENT = (() => {
  const event = autoConvertABI.find(
    (entry): entry is Extract<(typeof autoConvertABI)[number], { type: "event"; name: "AutoConvertPosition" }> =>
      entry.type === "event" && entry.name === "AutoConvertPosition",
  );
  if (!event) throw new Error("Missing AutoConvertPosition event in autoConvertABI");
  return event;
})();

const AUTO_CONVERT_WELL_EVENT = (() => {
  const event = autoConvertABI.find(
    (entry): entry is Extract<(typeof autoConvertABI)[number], { type: "event"; name: "AutoConvertWell" }> =>
      entry.type === "event" && entry.name === "AutoConvertWell",
  );
  if (!event) throw new Error("Missing AutoConvertWell event in autoConvertABI");
  return event;
})();

export interface RawPositionLog {
  blockNumber: bigint;
  logIndex: number;
  transactionHash: string;
  autoConvertCycleId: number;
  account: Address;
  well: Address;
  sourceStem: bigint;
  lpAmount: bigint;
  beanAmount: bigint;
  bdv: bigint;
}

export interface RawAddDepositLog {
  blockNumber: bigint;
  logIndex: number;
  transactionHash: string;
  account: Address;
  token: Address;
  stem: bigint;
  amount: bigint;
  bdv: bigint;
}

export interface RawWellConversionLog {
  blockNumber: bigint;
  logIndex: number;
  transactionHash: string;
  autoConvertCycleId: number;
  observationSeason: number;
  well: Address;
  beanAmount: bigint;
  currentPriceWad: bigint;
  postPriceWad: bigint;
  valueUsd: bigint;
}

export interface AutoConvertedDepositEvent {
  season: number;
  cycleId: number;
  sourceWell: Address;
  beanAmount: bigint;
  conversionPriceWad: bigint;
  prePriceWad?: bigint;
  postPriceWad?: bigint;
  txHash: string;
}

export interface AutoConvertedDepositOrigin {
  stem: string;
  averagePriceWad: bigint;
  totalBeanAmount: bigint;
  latestSeason: number;
  latestSourceWell?: Address;
  events: AutoConvertedDepositEvent[];
}

export function correlateAutoConvertedPintoDeposits({
  positionLogs,
  addDepositLogs,
  wellLogs,
}: {
  positionLogs: readonly RawPositionLog[];
  addDepositLogs: readonly RawAddDepositLog[];
  wellLogs: readonly RawWellConversionLog[];
}): Map<string, AutoConvertedDepositOrigin> {
  const result = new Map<string, AutoConvertedDepositOrigin>();
  if (positionLogs.length === 0 || addDepositLogs.length === 0) return result;

  const addsByTx = new Map<string, RawAddDepositLog[]>();
  for (const log of addDepositLogs) {
    const tx = log.transactionHash.toLowerCase();
    const list = addsByTx.get(tx) ?? [];
    list.push(log);
    addsByTx.set(tx, list);
  }
  for (const list of addsByTx.values()) {
    list.sort((a, b) => a.logIndex - b.logIndex);
  }

  const wellByTxAndAddr = new Map<string, RawWellConversionLog[]>();
  for (const log of wellLogs) {
    const key = `${log.transactionHash.toLowerCase()}:${log.well.toLowerCase()}`;
    const list = wellByTxAndAddr.get(key) ?? [];
    list.push(log);
    wellByTxAndAddr.set(key, list);
  }
  for (const list of wellByTxAndAddr.values()) {
    list.sort((a, b) => a.logIndex - b.logIndex);
  }

  const sortedPositions = [...positionLogs].sort((a, b) =>
    a.blockNumber !== b.blockNumber ? (a.blockNumber < b.blockNumber ? -1 : 1) : a.logIndex - b.logIndex,
  );

  const usedAddKeys = new Set<string>();
  const eventsByStem = new Map<string, AutoConvertedDepositEvent[]>();

  for (const pos of sortedPositions) {
    const tx = pos.transactionHash.toLowerCase();
    const candidates = addsByTx.get(tx);
    if (!candidates || candidates.length === 0) continue;

    // AutoConvert emits AddDeposit for the converted Pinto right before AutoConvertPosition in the same tx.
    let matchedAdd: RawAddDepositLog | undefined;
    for (let i = candidates.length - 1; i >= 0; i -= 1) {
      const cand = candidates[i];
      const candKey = `${tx}:${cand.logIndex}`;
      if (usedAddKeys.has(candKey) || cand.logIndex >= pos.logIndex) continue;
      if (cand.amount === pos.beanAmount) {
        matchedAdd = cand;
        break;
      }
    }
    if (!matchedAdd) continue;
    usedAddKeys.add(`${tx}:${matchedAdd.logIndex}`);

    // Match the AutoConvertWell log immediately following this AutoConvertPosition for the same well.
    const wellCandidates = wellByTxAndAddr.get(`${tx}:${pos.well.toLowerCase()}`) ?? [];
    const matchedWell =
      wellCandidates.find((w) => w.logIndex > pos.logIndex) ?? wellCandidates[wellCandidates.length - 1];

    let conversionPriceWad = 0n;
    if (matchedWell) {
      if (matchedWell.valueUsd > 0n && matchedWell.beanAmount > 0n) {
        conversionPriceWad = (matchedWell.valueUsd * 10n ** 18n) / matchedWell.beanAmount;
      } else if (matchedWell.currentPriceWad > 0n && matchedWell.postPriceWad > 0n) {
        conversionPriceWad = (matchedWell.currentPriceWad + matchedWell.postPriceWad) / 2n;
      } else if (matchedWell.postPriceWad > 0n) {
        conversionPriceWad = matchedWell.postPriceWad;
      } else if (matchedWell.currentPriceWad > 0n) {
        conversionPriceWad = matchedWell.currentPriceWad;
      }
    }

    const stemKey = matchedAdd.stem.toString();
    const list = eventsByStem.get(stemKey) ?? [];
    list.push({
      season: matchedWell?.observationSeason ?? 0,
      cycleId: pos.autoConvertCycleId,
      sourceWell: pos.well,
      beanAmount: pos.beanAmount,
      conversionPriceWad,
      prePriceWad: matchedWell && matchedWell.currentPriceWad > 0n ? matchedWell.currentPriceWad : undefined,
      postPriceWad: matchedWell && matchedWell.postPriceWad > 0n ? matchedWell.postPriceWad : undefined,
      txHash: pos.transactionHash,
    });
    eventsByStem.set(stemKey, list);
  }

  for (const [stem, events] of eventsByStem.entries()) {
    let weightedPriceSum = 0n;
    let priceWeightSum = 0n;
    let totalBeanAmount = 0n;
    let latestSeason = 0;
    let latestSourceWell: Address | undefined;

    for (const ev of events) {
      totalBeanAmount += ev.beanAmount;
      if (ev.conversionPriceWad > 0n) {
        const weight = ev.beanAmount > 0n ? ev.beanAmount : 1n;
        weightedPriceSum += ev.conversionPriceWad * weight;
        priceWeightSum += weight;
      }
      if (ev.season >= latestSeason) {
        latestSeason = ev.season;
        latestSourceWell = ev.sourceWell;
      }
    }

    result.set(stem, {
      stem,
      averagePriceWad: priceWeightSum > 0n ? weightedPriceSum / priceWeightSum : 0n,
      totalBeanAmount,
      latestSeason,
      latestSourceWell,
      events,
    });
  }

  return result;
}

async function fetchLogsChunked<T>(
  fromBlock: bigint,
  toBlock: bigint,
  chunkSize: bigint,
  fetcher: (start: bigint, end: bigint) => Promise<T[]>,
): Promise<T[]> {
  if (fromBlock > toBlock) return [];
  const all: T[] = [];
  let cursor = fromBlock;
  while (cursor <= toBlock) {
    const end = cursor + chunkSize - 1n < toBlock ? cursor + chunkSize - 1n : toBlock;
    const chunk = await fetcher(cursor, end);
    all.push(...chunk);
    cursor = end + 1n;
  }
  return all;
}

async function readAutoConvertedPintoDeposits(
  client: Client,
  diamond: Address,
  chainId: number,
  account: Address,
  pintoAddress: Address,
): Promise<Map<string, AutoConvertedDepositOrigin>> {
  const latestBlock = await getBlock(client, { blockTag: "latest" });
  const isLocal = chainId === 1337 || chainId === 31337 || chainId === 41337;
  const lookback = isLocal ? 100_000n : 20_000n;
  const chunkSize = isLocal ? 50_000n : 2_000n;

  let fromBlock = latestBlock.number > lookback ? latestBlock.number - lookback : 0n;
  if (isLocal) {
    const forkFloor = await getAnvilForkFloorBlock(client);
    if (forkFloor !== null && forkFloor > fromBlock) {
      fromBlock = forkFloor;
    }
  }
  if (fromBlock > latestBlock.number) {
    return new Map();
  }

  const rawPositions = await fetchLogsChunked(fromBlock, latestBlock.number, chunkSize, (start, end) =>
    getLogs(client, {
      address: diamond,
      event: AUTO_CONVERT_POSITION_EVENT,
      args: { account },
      fromBlock: start,
      toBlock: end,
    }),
  );

  if (rawPositions.length === 0) {
    return new Map();
  }

  // Narrow subsequent AddDeposit + AutoConvertWell queries to the exact block span of matched positions.
  let minPosBlock = rawPositions[0].blockNumber ?? fromBlock;
  let maxPosBlock = rawPositions[0].blockNumber ?? latestBlock.number;
  for (const log of rawPositions) {
    const bn = log.blockNumber ?? fromBlock;
    if (bn < minPosBlock) minPosBlock = bn;
    if (bn > maxPosBlock) maxPosBlock = bn;
  }

  const [rawAdds, rawWells] = await Promise.all([
    fetchLogsChunked(minPosBlock, maxPosBlock, chunkSize, (start, end) =>
      getLogs(client, {
        address: diamond,
        event: ADD_DEPOSIT_EVENT,
        args: { account, token: pintoAddress },
        fromBlock: start,
        toBlock: end,
      }),
    ),
    fetchLogsChunked(minPosBlock, maxPosBlock, chunkSize, (start, end) =>
      getLogs(client, {
        address: diamond,
        event: AUTO_CONVERT_WELL_EVENT,
        fromBlock: start,
        toBlock: end,
      }),
    ),
  ]);

  const positionLogs: RawPositionLog[] = rawPositions.flatMap((l) => {
    const { transactionHash } = l;
    const { account, well } = l.args;
    if (!transactionHash || !account || !well) return [];
    return [
      {
        blockNumber: l.blockNumber ?? 0n,
        logIndex: l.logIndex ?? 0,
        transactionHash,
        autoConvertCycleId: Number(l.args.autoConvertCycleId ?? 0),
        account,
        well,
        sourceStem: BigInt(l.args.stem ?? 0n),
        lpAmount: BigInt(l.args.lpAmount ?? 0n),
        beanAmount: BigInt(l.args.beanAmount ?? 0n),
        bdv: BigInt(l.args.bdv ?? 0n),
      },
    ];
  });

  const addDepositLogs: RawAddDepositLog[] = rawAdds.flatMap((l) => {
    const { transactionHash } = l;
    const { account, token } = l.args;
    if (!transactionHash || !account || !token) return [];
    return [
      {
        blockNumber: l.blockNumber ?? 0n,
        logIndex: l.logIndex ?? 0,
        transactionHash,
        account,
        token,
        stem: BigInt(l.args.stem ?? 0n),
        amount: BigInt(l.args.amount ?? 0n),
        bdv: BigInt(l.args.bdv ?? 0n),
      },
    ];
  });

  const wellLogs: RawWellConversionLog[] = rawWells.flatMap((l) => {
    const { transactionHash } = l;
    const { well, plan } = l.args;
    if (!transactionHash || !well || !plan) return [];
    return [
      {
        blockNumber: l.blockNumber ?? 0n,
        logIndex: l.logIndex ?? 0,
        transactionHash,
        autoConvertCycleId: Number(l.args.autoConvertCycleId ?? 0),
        observationSeason: Number(l.args.observationSeason ?? 0),
        well,
        beanAmount: BigInt(l.args.beanAmount ?? 0n),
        currentPriceWad: BigInt(plan.currentPriceWad ?? 0n),
        postPriceWad: BigInt(plan.postPriceWad ?? 0n),
        valueUsd: BigInt(plan.valueUsd ?? 0n),
      },
    ];
  });

  return correlateAutoConvertedPintoDeposits({ positionLogs, addDepositLogs, wellLogs });
}

export function useAutoConvertedPintoDeposits(token: Token, enabled = true) {
  const chainId = useChainId();
  const config = useConfig();
  const diamond = useProtocolAddress();
  const season = useSeason();
  const { address } = useAccount();
  const { isSupported: autoConvertSupported } = useAutoConvertSupported();

  const shouldFetch = Boolean(
    enabled &&
      autoConvertSupported &&
      token.isMain &&
      address &&
      diamond &&
      [8453, 1337, 31337, 41337].includes(chainId),
  );

  const query = useQuery({
    queryKey: ["autoConvertedPintoDeposits", chainId, diamond, address?.toLowerCase(), token.address, season],
    enabled: shouldFetch,
    queryFn: async () => {
      if (!address) throw new Error("Account address is required");
      const client = config.getClient({ chainId });
      return readAutoConvertedPintoDeposits(client, diamond, chainId, address, token.address);
    },
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });

  const originsByStem = useMemo(
    () => (shouldFetch && !query.isError && query.data ? query.data : new Map<string, AutoConvertedDepositOrigin>()),
    [shouldFetch, query.isError, query.data],
  );

  return {
    originsByStem,
    isLoading: shouldFetch && query.isLoading,
  };
}
