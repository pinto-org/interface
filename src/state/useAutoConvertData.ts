import { autoConvertABI } from "@/constants/abi/autoConvertABI";
import { SG_FETCH_DISABLED, subgraphs } from "@/constants/subgraph";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import {
  type AutoConvertDecodedEntry,
  BASE_AUTO_CONVERT_UPGRADE_BLOCK,
  fetchAutoConvertSubgraphHistory,
  fetchBaseSunriseBlocks,
} from "@/state/autoConvertSubgraph";
import { useSeason } from "@/state/useSunData";
import {
  type AutoConvertFlowResetMeta,
  type AutoConvertFlowStateData,
  type AutoConvertFlowTransitionMeta,
  type AutoConvertFlowWindowData,
  type AutoConvertInvalidOracleWell,
  type AutoConvertLimitsData,
  type AutoConvertResetPauseData,
  type AutoConvertResetPolicyData,
  type AutoConvertScheduleData,
  type AutoConvertSeasonHistoryRow,
  type AutoConvertSnapshot,
  type AutoConvertStateData,
  type AutoConvertWellPlanData,
  type AutoConvertWellSnapshot,
  type SiloRedemptionSummary,
  deriveAutoConvertStatus,
} from "@/utils/autoConvertStatus";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  type Address,
  type Client,
  type Log,
  decodeEventLog,
  parseAbi,
  toFunctionSelector,
  zeroAddress,
  zeroHash,
} from "viem";
import { getBlock, getLogs, readContract } from "viem/actions";
import { useChainId, useConfig } from "wagmi";

const AUX_VIEWS_ABI = parseAbi([
  "function facetAddress(bytes4 selector) view returns (address)",
  "function paused() view returns (bool)",
  "function season() view returns (uint32)",
]);

const WELL_TRADING_FLOW_ABI = parseAbi([
  "function tradingFlow() view returns (uint256 version, int256 cumulative, uint256 invalidity)",
]);

const AUTO_CONVERT_EVENT_NAMES = new Set([
  "AutoConvertDecision",
  "AutoConvertBatch",
  "AutoConvertWell",
  "AutoConvertWellOracle",
  "AutoConvertFlowState",
  "AutoConvertActivated",
  "AutoConvertEnded",
  "AutoConvertPauseChanged",
  "AutoConvertResetPauseStarted",
  "AutoConvertResetPauseExpired",
  "AutoConvertResetPauseClearedByCompletion",
  "AutoConvertScheduleStarted",
  "AutoConvertScheduleReset",
]);

const AUTO_CONVERT_ABI_EVENTS = autoConvertABI.filter(
  (entry): entry is Extract<(typeof autoConvertABI)[number], { type: "event" }> =>
    entry.type === "event" && AUTO_CONVERT_EVENT_NAMES.has(entry.name),
);

export interface AutoConvertHistoryResult {
  rows: AutoConvertSeasonHistoryRow[];
  latestFlowTransition?: AutoConvertFlowTransitionMeta;
  latestDecision?: { cycleId: number; season: number; outcome: number; reason: number };
  lastKnownRequiredChillFactor?: bigint;
  latestFlowReset?: AutoConvertFlowResetMeta;
  scannedFromBlock: bigint;
  scannedToBlock: bigint;
}

type HistoryCacheEntry = {
  fromBlock: bigint;
  toBlock: bigint;
  toBlockHash: `0x${string}` | null;
  logs: Log[];
};

const historyLogCache = new Map<string, HistoryCacheEntry>();
const sunriseBlockLogCache = new Map<string, Log[]>();
const SUNRISE_FETCH_CONCURRENCY = 6;
const FINALIZED_CONFIRMATIONS = 256n;
const MAX_SUBGRAPH_TAIL_BLOCKS = 20_000n;

export async function getAnvilForkFloorBlock(client: Client): Promise<bigint | null> {
  try {
    const info = (await client.request({
      method: "anvil_nodeInfo" as never,
      params: [] as never,
    })) as { forkConfig?: { forkBlockNumber?: number | string } } | null;
    const forkNum = info?.forkConfig?.forkBlockNumber;
    if (forkNum !== undefined && forkNum !== null) {
      const parsed = BigInt(forkNum);
      if (parsed >= 0n) {
        // Anvil forwards eth_getLogs at/below forkBlockNumber to the upstream fork RPC.
        // Starting at forkBlockNumber + 1 keeps all local-fork scans in local Anvil state.
        return parsed + 1n;
      }
    }
  } catch {
    // Non-Anvil local node — fall back to standard lookback window.
  }
  return null;
}

async function fetchAutoConvertLogsRange(
  client: Client,
  diamond: Address,
  fromBlock: bigint,
  toBlock: bigint,
  chunkSize: bigint,
): Promise<Log[]> {
  if (fromBlock > toBlock) return [];
  const allLogs: Log[] = [];
  let cursor = fromBlock;
  while (cursor <= toBlock) {
    const end = cursor + chunkSize - 1n < toBlock ? cursor + chunkSize - 1n : toBlock;
    // Pass viem's native `events` array so the RPC applies topic0 OR-filtering server-side.
    const chunk = await getLogs(client, {
      address: diamond,
      events: AUTO_CONVERT_ABI_EVENTS,
      fromBlock: cursor,
      toBlock: end,
    });
    allLogs.push(...(chunk as unknown as Log[]));
    cursor = end + 1n;
  }
  return allLogs;
}

function decodeRawLogsToEntries(rawLogs: readonly Log[]): AutoConvertDecodedEntry[] {
  const entries: AutoConvertDecodedEntry[] = [];
  for (const log of rawLogs) {
    let decoded: { eventName: string; args: Record<string, unknown> };
    try {
      decoded = decodeEventLog({
        abi: autoConvertABI,
        data: log.data,
        topics: log.topics,
        strict: false,
      }) as unknown as { eventName: string; args: Record<string, unknown> };
    } catch {
      continue;
    }
    if (!AUTO_CONVERT_EVENT_NAMES.has(decoded.eventName)) continue;

    entries.push({
      eventName: decoded.eventName,
      args: decoded.args ?? {},
      blockNumber: log.blockNumber ?? 0n,
      logIndex: log.logIndex ?? 0,
      txHash: log.transactionHash ?? undefined,
    });
  }
  return entries;
}

export function reduceAutoConvertHistoryEntries(
  rawEntries: readonly AutoConvertDecodedEntry[],
): Omit<AutoConvertHistoryResult, "scannedFromBlock" | "scannedToBlock"> {
  const seen = new Set<string>();
  const entries: AutoConvertDecodedEntry[] = [];
  const txToSeason = new Map<string, number>();
  const blockToSeason = new Map<bigint, number>();

  for (const entry of rawEntries) {
    const dedupeKey = `${entry.blockNumber.toString()}:${entry.logIndex}:${entry.eventName}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    entries.push(entry);

    // Record authoritative Season numbers per tx/block so Season-less lifecycle events bind accurately.
    const explicitSeason = Number(
      entry.args.season ?? entry.args.observationSeason ?? entry.args.activationSeason ?? 0,
    );
    if (explicitSeason > 0) {
      if (entry.txHash) txToSeason.set(entry.txHash, explicitSeason);
      blockToSeason.set(entry.blockNumber, explicitSeason);
    }
  }

  // Sort chronologically by blockNumber, then logIndex
  entries.sort((a, b) =>
    a.blockNumber < b.blockNumber ? -1 : a.blockNumber > b.blockNumber ? 1 : a.logIndex - b.logIndex,
  );

  const byKey = new Map<string, AutoConvertSeasonHistoryRow>();
  const wellPriceAccum = new Map<string, { preWeighted: bigint; postWeighted: bigint; totalWeight: bigint }>();
  const oracleBySeason = new Map<
    number,
    { lookbackSec?: number; invalidWells: AutoConvertInvalidOracleWell[]; seenInvalid: Set<string> }
  >();
  let latestFlowTransition: AutoConvertFlowTransitionMeta | undefined;
  let latestDecision: { cycleId: number; season: number; outcome: number; reason: number } | undefined;
  let lastSeenSeason = 0;

  const getOrCreate = (
    season: number,
    cycleId: number,
    blockNumber: bigint,
    txHash?: string,
  ): AutoConvertSeasonHistoryRow => {
    // Key by (cycleId, season) when cycleId is known so same-season re-activation never
    // reassigns an earlier cycle's converted volume to the new cycle.
    const key = `${cycleId}:${season}`;
    let row = byKey.get(key);
    if (!row) {
      row = {
        season,
        blockNumber,
        txHash,
        autoConvertCycleId: cycleId > 0 ? cycleId : undefined,
        bdvConverted: 0n,
      };
      byKey.set(key, row);
    } else if (blockNumber >= row.blockNumber) {
      row.blockNumber = blockNumber;
      if (txHash) row.txHash = txHash;
    }
    if (season > lastSeenSeason) lastSeenSeason = season;
    return row;
  };

  const resolveSeasonForEvent = (entry: AutoConvertDecodedEntry, fallbackSeason?: number): number => {
    if (entry.txHash) {
      const txSeason = txToSeason.get(entry.txHash);
      if (txSeason !== undefined) return txSeason;
    }
    const blockSeason = blockToSeason.get(entry.blockNumber);
    if (blockSeason !== undefined) return blockSeason;
    if (fallbackSeason && fallbackSeason > 0) return fallbackSeason;
    return lastSeenSeason;
  };

  for (const entry of entries) {
    const { eventName, args, blockNumber, txHash } = entry;
    const cycleId = Number(args.autoConvertCycleId ?? args.programId ?? 0);

    switch (eventName) {
      case "AutoConvertActivated": {
        const season = Number(args.activationSeason ?? 0);
        if (season <= 0) break;
        const row = getOrCreate(season, cycleId, blockNumber, txHash);
        if (!row.eventLabel) row.eventLabel = "Activated";
        break;
      }
      case "AutoConvertDecision": {
        const season = Number(args.season ?? 0);
        if (season <= 0) break;
        const row = getOrCreate(season, cycleId, blockNumber, txHash);
        const outcome = Number(args.outcome ?? 0);
        const reason = Number(args.reason ?? 0);
        row.outcome = outcome;
        row.reason = reason;
        row.gasUsed = BigInt((args.gasUsed as bigint | number | undefined) ?? 0n);
        latestDecision = { cycleId, season, outcome, reason };
        break;
      }
      case "AutoConvertBatch": {
        const season = Number(args.observationSeason ?? 0);
        if (season <= 0) break;
        const row = getOrCreate(season, cycleId, blockNumber, txHash);
        row.wellCount = Number(args.wellCount ?? 0);
        row.bdvConverted = BigInt((args.bdvConverted as bigint | number | undefined) ?? 0n);
        const details = args.details as Record<string, unknown> | undefined;
        if (details) {
          row.targetPriceWad = BigInt((details.targetPriceWad as bigint | number | undefined) ?? 0n);
          row.marketTargetWad = BigInt((details.marketTargetWad as bigint | number | undefined) ?? 0n);
          row.inventoryLimited = Boolean(details.inventoryLimited);
        }
        row.eventLabel = "Converted";
        break;
      }
      case "AutoConvertWell": {
        const season = Number(args.observationSeason ?? 0);
        if (season <= 0) break;
        const plan = args.plan as Record<string, unknown> | undefined;
        if (!plan) break;
        const preWad = BigInt((plan.currentPriceWad as bigint | number | undefined) ?? 0n);
        const postWad = BigInt((plan.postPriceWad as bigint | number | undefined) ?? 0n);
        const valueUsd = BigInt((plan.valueUsd as bigint | number | undefined) ?? 0n);
        const row = getOrCreate(season, cycleId, blockNumber, txHash);
        if (valueUsd > 0n) {
          row.valueUsd = (row.valueUsd ?? 0n) + valueUsd;
        }
        if (preWad <= 0n || postWad <= 0n) break;
        const bdvConverted = BigInt((args.bdvConverted as bigint | number | undefined) ?? 0n);
        const weight = valueUsd > 0n ? valueUsd : bdvConverted > 0n ? bdvConverted : 1n;
        const key = `${cycleId}:${season}`;
        const acc = wellPriceAccum.get(key) ?? { preWeighted: 0n, postWeighted: 0n, totalWeight: 0n };
        acc.preWeighted += preWad * weight;
        acc.postWeighted += postWad * weight;
        acc.totalWeight += weight;
        wellPriceAccum.set(key, acc);
        break;
      }
      case "AutoConvertWellOracle": {
        const season = Number(args.season ?? 0);
        if (season <= 0) break;
        const valid = Boolean(args.valid);
        const well = args.well as Address | undefined;
        const details = args.details as Record<string, unknown> | undefined;
        const reason = Number(details?.reason ?? 0);
        const lookback = Number(details?.lookback ?? 0);
        let acc = oracleBySeason.get(season);
        if (!acc) {
          acc = { invalidWells: [], seenInvalid: new Set() };
          oracleBySeason.set(season, acc);
        }
        if (!valid && well) {
          const norm = well.toLowerCase();
          if (!acc.seenInvalid.has(norm)) {
            acc.seenInvalid.add(norm);
            acc.invalidWells.push({ well, reason });
          }
        } else if (valid && lookback > 0 && (acc.lookbackSec === undefined || lookback > acc.lookbackSec)) {
          acc.lookbackSec = lookback;
        }
        break;
      }
      case "AutoConvertFlowState": {
        const season = Number(args.season ?? 0);
        const phase = Number(args.phase ?? 0);
        const flowArgs = args.state as Record<string, unknown> | undefined;
        if (season <= 0 || !flowArgs) break;
        const row = getOrCreate(season, cycleId, blockNumber, txHash);
        row.chillFactor = BigInt((flowArgs.chillFactor as bigint | number | undefined) ?? 0n);
        row.requiredChillFactor = BigInt((flowArgs.requiredChillFactor as bigint | number | undefined) ?? 0n);
        row.qualified = Boolean(flowArgs.qualified);
        const measurementValid = Boolean(flowArgs.measurementValid);
        row.measurementValid = measurementValid;
        row.outflowPaused = Boolean(flowArgs.outflowPaused);

        const openingValid = Boolean(flowArgs.openingValid);
        const pintoPrice = BigInt((flowArgs.pintoPriceUsd as bigint | number | undefined) ?? 0n);
        if (openingValid && pintoPrice > 0n) {
          row.pintoPriceUsd = pintoPrice;
        }
        const openingAllowance = BigInt((flowArgs.openingAllowanceUsd as bigint | number | undefined) ?? 0n);
        const observationAllowance = BigInt((flowArgs.observationAllowanceUsd as bigint | number | undefined) ?? 0n);
        if (phase === 0 && Boolean(flowArgs.observationProcessed)) {
          const status = Number(flowArgs.status ?? 0);
          row.flowStatus = status;
          if (measurementValid) {
            row.adverseUsd = BigInt((flowArgs.adverseUsd as bigint | number | undefined) ?? 0n);
          } else {
            row.adverseUsd = undefined;
          }
          if (observationAllowance > 0n) row.allowanceUsd = observationAllowance;
          if (status === 7) {
            row.eventLabel = "Minting Resumed (Cycle Completed)";
          } else if (status === 5 && !row.eventLabel) {
            row.eventLabel = "Qualified";
          }
          latestFlowTransition = { cycleId, season, status };
        } else if (openingAllowance > 0n && row.allowanceUsd === undefined) {
          row.allowanceUsd = openingAllowance;
        }
        break;
      }
      case "AutoConvertResetPauseStarted": {
        const season = Number(args.season ?? 0);
        if (season <= 0) break;
        const row = getOrCreate(season, cycleId, blockNumber, txHash);
        row.eventLabel = `Reset Pause → S${Number(args.pauseUntilSeason ?? 0)}`;
        break;
      }
      case "AutoConvertResetPauseClearedByCompletion": {
        const season = resolveSeasonForEvent(entry);
        if (season <= 0) break;
        const row = getOrCreate(season, cycleId, blockNumber, txHash);
        row.eventLabel = "Minting Resumed (Pause Cleared)";
        break;
      }
      case "AutoConvertResetPauseExpired": {
        const season = resolveSeasonForEvent(entry, Number(args.pauseUntilSeason ?? 0));
        if (season <= 0) break;
        const row = getOrCreate(season, cycleId, blockNumber, txHash);
        if (!row.eventLabel) row.eventLabel = "Reset Pause Expired";
        break;
      }
      case "AutoConvertScheduleStarted": {
        const season = Number(args.season ?? 0);
        if (season <= 0) break;
        const row = getOrCreate(season, cycleId, blockNumber, txHash);
        if (!row.eventLabel) row.eventLabel = "Schedule Started";
        break;
      }
      case "AutoConvertScheduleReset": {
        const season = Number(args.season ?? 0);
        if (season <= 0) break;
        const row = getOrCreate(season, cycleId, blockNumber, txHash);
        row.eventLabel = "Schedule Reset";
        break;
      }
      case "AutoConvertPauseChanged": {
        const paused = Boolean(args.paused);
        const season = resolveSeasonForEvent(entry);
        if (season <= 0) break;
        const row = getOrCreate(season, cycleId, blockNumber, txHash);
        row.eventLabel = paused ? "Governance Paused" : "Governance Unpaused";
        break;
      }
      case "AutoConvertEnded": {
        const season = resolveSeasonForEvent(entry);
        if (season <= 0) break;
        const row = getOrCreate(season, cycleId, blockNumber, txHash);
        row.eventLabel = "Ended";
        break;
      }
      default:
        break;
    }
  }

  // Attach value-weighted post-convert price and exact percentage delta from AutoConvertWell logs.
  for (const [key, acc] of wellPriceAccum.entries()) {
    if (acc.totalWeight <= 0n) continue;
    const row = byKey.get(key);
    if (!row) continue;
    const avgPreWad = acc.preWeighted / acc.totalWeight;
    const avgPostWad = acc.postWeighted / acc.totalWeight;
    if (avgPreWad > 0n && avgPostWad > 0n) {
      row.postConvertPriceWad = avgPostWad;
      const scaledBps = ((avgPostWad - avgPreWad) * 1_000_000n) / avgPreWad;
      row.priceDeltaPct = Number(scaledBps) / 10_000;
    }
  }

  // Attach per-Season oracle telemetry (invalid Well observations & lookback duration).
  for (const row of byKey.values()) {
    const oracle = oracleBySeason.get(row.season);
    if (!oracle) continue;
    if (oracle.lookbackSec !== undefined) {
      row.oracleLookbackSec = oracle.lookbackSec;
    }
    if (oracle.invalidWells.length > 0) {
      row.invalidOracleWells = oracle.invalidWells;
    }
  }

  // Compute cumulative BDV ascending per cycle, then return descending (most recent first)
  const ascending = Array.from(byKey.values()).sort(
    (a, b) => a.season - b.season || (a.autoConvertCycleId ?? 0) - (b.autoConvertCycleId ?? 0),
  );
  let runningBdv = 0n;
  let lastCycle: number | undefined;
  let lastKnownRequiredChillFactor: bigint | undefined;
  let latestFlowReset: AutoConvertFlowResetMeta | undefined;
  for (const row of ascending) {
    if (row.autoConvertCycleId && lastCycle !== undefined && row.autoConvertCycleId !== lastCycle) {
      runningBdv = 0n;
      lastKnownRequiredChillFactor = undefined;
      latestFlowReset = undefined;
    }
    if (row.autoConvertCycleId) lastCycle = row.autoConvertCycleId;
    runningBdv += row.bdvConverted;
    row.cumulativeBdvConverted = runningBdv;

    if (row.requiredChillFactor !== undefined && row.requiredChillFactor > 0n) {
      lastKnownRequiredChillFactor = row.requiredChillFactor;
    }
    const hasInvalidOracle = Boolean(row.invalidOracleWells && row.invalidOracleWells.length > 0);
    if (row.measurementValid === true && !hasInvalidOracle) {
      latestFlowReset = undefined;
    } else if ((row.measurementValid === false && !row.outflowPaused) || hasInvalidOracle) {
      const cycleId = row.autoConvertCycleId ?? lastCycle ?? 0;
      const isIntervalIssue =
        row.flowStatus === 2 ||
        (row.oracleLookbackSec !== undefined && (row.oracleLookbackSec > 4500 || row.oracleLookbackSec < 2700));
      const kind = hasInvalidOracle ? "well_oracle" : isIntervalIssue ? "sunrise_interval" : "missing_data";
      // Preserve a specific root-cause reset (invalid Well oracle or out-of-tolerance Sunrise interval)
      // across subsequent normal refilling Seasons until the 24h flow window produces a valid measurement.
      if (kind !== "missing_data" || !latestFlowReset || latestFlowReset.cycleId !== cycleId) {
        latestFlowReset = {
          cycleId,
          season: row.season,
          kind,
          oracleLookbackSec: row.oracleLookbackSec,
          invalidWells: row.invalidOracleWells,
        };
      }
    }
  }

  return {
    rows: ascending.reverse(),
    latestFlowTransition,
    latestDecision,
    lastKnownRequiredChillFactor,
    latestFlowReset,
  };
}

export function decodeAutoConvertHistoryLogs(
  rawLogs: readonly Log[],
): Omit<AutoConvertHistoryResult, "scannedFromBlock" | "scannedToBlock"> {
  return reduceAutoConvertHistoryEntries(decodeRawLogsToEntries(rawLogs));
}

export async function verifyCanonicalSubgraphBlock(
  client: Client,
  indexedBlock: bigint,
  indexedBlockHash: `0x${string}` | null,
  latestBlock: { number: bigint; hash: `0x${string}` | null },
): Promise<boolean> {
  if (indexedBlock <= 0n || indexedBlock > latestBlock.number) return false;
  if (!indexedBlockHash) return false;
  try {
    const rpcBlock =
      indexedBlock === latestBlock.number ? latestBlock : await getBlock(client, { blockNumber: indexedBlock });
    return Boolean(rpcBlock.hash && rpcBlock.hash.toLowerCase() === indexedBlockHash);
  } catch {
    return false;
  }
}

async function fetchAutoConvertLogsBySunriseBlocks(
  client: Client,
  diamond: Address,
  chainId: number,
  sunriseBlocks: readonly bigint[],
  latestBlockNumber: bigint,
): Promise<{ logs: Log[]; fromBlock: bigint; toBlock: bigint }> {
  const uniqueBlocks = Array.from(
    new Set<bigint>([
      ...(latestBlockNumber >= BASE_AUTO_CONVERT_UPGRADE_BLOCK ? [BASE_AUTO_CONVERT_UPGRADE_BLOCK] : []),
      ...sunriseBlocks.filter((bn) => bn > 0n && bn <= latestBlockNumber),
    ]),
  ).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  if (uniqueBlocks.length === 0) {
    return { logs: [], fromBlock: latestBlockNumber, toBlock: latestBlockNumber };
  }

  const cachePrefix = `${chainId}:${diamond.toLowerCase()}`;
  const allLogs: Log[] = [];
  const missingBlocks: bigint[] = [];

  for (const bn of uniqueBlocks) {
    const cached = sunriseBlockLogCache.get(`${cachePrefix}:${bn.toString()}`);
    if (cached) {
      allLogs.push(...cached);
    } else {
      missingBlocks.push(bn);
    }
  }

  for (let i = 0; i < missingBlocks.length; i += SUNRISE_FETCH_CONCURRENCY) {
    const batch = missingBlocks.slice(i, i + SUNRISE_FETCH_CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (bn) => {
        const logs = (await getLogs(client, {
          address: diamond,
          events: AUTO_CONVERT_ABI_EVENTS,
          fromBlock: bn,
          toBlock: bn,
        })) as unknown as Log[];
        if (bn + FINALIZED_CONFIRMATIONS <= latestBlockNumber) {
          sunriseBlockLogCache.set(`${cachePrefix}:${bn.toString()}`, logs);
        }
        return logs;
      }),
    );
    for (const part of results) {
      allLogs.push(...part);
    }
  }

  const latestSunriseBlock = uniqueBlocks[uniqueBlocks.length - 1];
  let actualToBlock = latestSunriseBlock;
  if (latestBlockNumber > latestSunriseBlock && latestBlockNumber - latestSunriseBlock <= MAX_SUBGRAPH_TAIL_BLOCKS) {
    try {
      const tailLogs = await fetchAutoConvertLogsRange(
        client,
        diamond,
        latestSunriseBlock + 1n,
        latestBlockNumber,
        2_000n,
      );
      allLogs.push(...tailLogs);
      actualToBlock = latestBlockNumber;
    } catch {
      // Keep the Sunrise-block history intact and report the verified latestSunriseBlock upper bound.
    }
  }

  return {
    logs: allLogs,
    fromBlock: uniqueBlocks[0],
    toBlock: actualToBlock,
  };
}

export async function readAutoConvertHistory(
  client: Client,
  diamond: Address,
  chainId: number,
): Promise<AutoConvertHistoryResult> {
  const latestBlock = await getBlock(client, { blockTag: "latest" });
  const isLocal = chainId === 1337 || chainId === 31337 || chainId === 41337;

  // Base mainnet: prefer upgraded pintostalk subgraph entities (O(1) all-time history),
  // falling back to Sunrise-block targeted 1-block eth_getLogs when subgraph entities aren't deployed yet.
  const beanstalkSubgraphUrl = !isLocal && !SG_FETCH_DISABLED ? subgraphs[chainId]?.beanstalk : undefined;
  if (chainId === 8453 && beanstalkSubgraphUrl) {
    const sgHistory = await fetchAutoConvertSubgraphHistory(beanstalkSubgraphUrl);
    if (
      sgHistory &&
      !sgHistory.truncated &&
      sgHistory.indexedBlock >= BASE_AUTO_CONVERT_UPGRADE_BLOCK &&
      sgHistory.indexedBlock <= latestBlock.number &&
      latestBlock.number - sgHistory.indexedBlock <= MAX_SUBGRAPH_TAIL_BLOCKS
    ) {
      const canonical = await verifyCanonicalSubgraphBlock(
        client,
        sgHistory.indexedBlock,
        sgHistory.indexedBlockHash,
        latestBlock,
      );
      if (canonical) {
        let combinedEntries = sgHistory.entries;
        let scannedToBlock = sgHistory.indexedBlock;
        if (latestBlock.number > sgHistory.indexedBlock) {
          try {
            const tailLogs = await fetchAutoConvertLogsRange(
              client,
              diamond,
              sgHistory.indexedBlock + 1n,
              latestBlock.number,
              2_000n,
            );
            if (tailLogs.length > 0) {
              combinedEntries = [...sgHistory.entries, ...decodeRawLogsToEntries(tailLogs)];
            }
            scannedToBlock = latestBlock.number;
          } catch {
            // Keep subgraph history intact and report the verified sgHistory.indexedBlock upper bound.
          }
        }
        const reduced = reduceAutoConvertHistoryEntries(combinedEntries);
        return {
          ...reduced,
          scannedFromBlock: sgHistory.oldestBlock > 0n ? sgHistory.oldestBlock : BASE_AUTO_CONVERT_UPGRADE_BLOCK,
          scannedToBlock,
        };
      }
    }

    const sunriseBlocks = await fetchBaseSunriseBlocks(beanstalkSubgraphUrl);
    if (sunriseBlocks.length > 0) {
      try {
        const { logs, fromBlock, toBlock } = await fetchAutoConvertLogsBySunriseBlocks(
          client,
          diamond,
          chainId,
          sunriseBlocks,
          latestBlock.number,
        );
        const decoded = decodeAutoConvertHistoryLogs(logs);
        return {
          ...decoded,
          scannedFromBlock: fromBlock,
          scannedToBlock: toBlock,
        };
      } catch {
        // Fall through to the short rolling lookback window below.
      }
    }
  }

  const lookback = isLocal ? 100_000n : 20_000n;
  const chunkSize = isLocal ? 50_000n : 2_000n;
  let targetFrom = latestBlock.number > lookback ? latestBlock.number - lookback : 0n;
  if (isLocal) {
    const forkFloor = await getAnvilForkFloorBlock(client);
    if (forkFloor !== null && forkFloor > targetFrom) {
      targetFrom = forkFloor;
    }
  }
  if (targetFrom > latestBlock.number) {
    return {
      rows: [],
      scannedFromBlock: targetFrom,
      scannedToBlock: latestBlock.number,
    };
  }
  const cacheKey = `${chainId}:${diamond.toLowerCase()}`;

  const cached = historyLogCache.get(cacheKey);
  let rawLogs: Log[];
  let canExtend = false;

  if (cached && latestBlock.number >= cached.toBlock && targetFrom >= cached.fromBlock && cached.toBlockHash) {
    // Verify canonicality at cached.toBlock before extending (catches reorgs and same-height Anvil scenario swaps).
    try {
      const checkBlock =
        cached.toBlock === latestBlock.number ? latestBlock : await getBlock(client, { blockNumber: cached.toBlock });
      canExtend = checkBlock.hash === cached.toBlockHash;
    } catch {
      canExtend = false;
    }
  }

  if (canExtend && cached) {
    // Clamp incremental start to targetFrom so long idle gaps never scan or retain out-of-window logs.
    const incrementalFrom = cached.toBlock + 1n > targetFrom ? cached.toBlock + 1n : targetFrom;
    const newLogs =
      latestBlock.number >= incrementalFrom
        ? await fetchAutoConvertLogsRange(client, diamond, incrementalFrom, latestBlock.number, chunkSize)
        : [];
    rawLogs = [...cached.logs.filter((l) => (l.blockNumber ?? 0n) >= targetFrom), ...newLogs];
  } else {
    rawLogs = await fetchAutoConvertLogsRange(client, diamond, targetFrom, latestBlock.number, chunkSize);
  }

  historyLogCache.set(cacheKey, {
    fromBlock: targetFrom,
    toBlock: latestBlock.number,
    toBlockHash: latestBlock.hash,
    logs: rawLogs,
  });

  const decoded = decodeAutoConvertHistoryLogs(rawLogs);
  return {
    ...decoded,
    scannedFromBlock: targetFrom,
    scannedToBlock: latestBlock.number,
  };
}

export async function readAutoConvertSnapshot(
  client: Client,
  diamond: Address,
  historyMeta?: Pick<
    AutoConvertHistoryResult,
    "latestFlowTransition" | "latestDecision" | "lastKnownRequiredChillFactor" | "latestFlowReset"
  >,
): Promise<AutoConvertSnapshot | null> {
  const block = await getBlock(client, { blockTag: "latest" });
  const options = { address: diamond, blockNumber: block.number };

  const facet = await readContract(client, {
    ...options,
    abi: AUX_VIEWS_ABI,
    functionName: "facetAddress",
    args: [toFunctionSelector("getAutoConvertState()")],
  });
  if (facet === zeroAddress) {
    return null;
  }

  // Note: paused() and season() propagate errors rather than substituting false / 0
  // so RPC failures cannot masquerade as an unpaused protocol or bogus reset countdown.
  const [
    rawState,
    rawFlow,
    rawWindow,
    rawSchedule,
    rawLimits,
    rawResetPause,
    rawResetPauseDuration,
    rawResetPolicy,
    rawMinPositionValue,
    rawOutflowMultiplierBps,
    rawPricePolicy,
    rawRedemptionPolicy,
    rawRedemptionEma,
    protocolPaused,
    onChainSeason,
  ] = await Promise.all([
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertState" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertFlowState" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertFlowWindow" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertSchedule" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertLimits" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertResetPause" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertResetPauseDuration" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertResetPolicy" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertMinPositionValue" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertOutflowMultiplierBps" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertPricePolicy" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getSiloRedemptionPolicy" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getSiloRedemptionEmaState" }),
    readContract(client, { ...options, abi: AUX_VIEWS_ABI, functionName: "paused" }),
    readContract(client, { ...options, abi: AUX_VIEWS_ABI, functionName: "season" }),
  ]);

  const stateRecord = rawState as unknown as Record<string, unknown>;
  const state: AutoConvertStateData = {
    configured: Boolean(stateRecord.configured),
    active: Boolean(stateRecord.active),
    paused: Boolean(stateRecord.paused),
    autoConvertCycleId: Number(stateRecord.autoConvertCycleId ?? stateRecord.programId ?? 0),
    configVersion: Number(stateRecord.configVersion ?? 0),
    activationSeason: Number(stateRecord.activationSeason ?? 0),
    lastUsedObservationSeason: Number(stateRecord.lastUsedObservationSeason ?? 0),
    totalBdvConverted: BigInt((stateRecord.totalBdvConverted as bigint | undefined) ?? 0n),
    wells: (stateRecord.wells as readonly Address[]) ?? [],
  };

  const flow: AutoConvertFlowStateData = {
    enabled: Boolean(rawFlow.enabled),
    priceAggregation: Number(rawFlow.priceAggregation),
    counter: {
      eligibility: rawFlow.counter.eligibility,
      lastConsumedSeason: rawFlow.counter.lastConsumedSeason,
      lastClosedAt: Number(rawFlow.counter.lastClosedAt),
      initialized: Boolean(rawFlow.counter.initialized),
      activated: Boolean(rawFlow.counter.activated),
    },
    opening: {
      valid: Boolean(rawFlow.opening.valid),
      season: Number(rawFlow.opening.season),
      configVersion: Number(rawFlow.opening.configVersion),
      timestamp: Number(rawFlow.opening.timestamp),
      pintoPriceUsd: rawFlow.opening.pintoPriceUsd,
      wells: rawFlow.opening.wells.map((w) => ({
        well: w.well,
        configuration: w.configuration,
        cumulative: w.cumulative,
        invalidity: w.invalidity,
        quotePriceUsd: w.quotePriceUsd,
        tokenUnit: w.tokenUnit,
        completedQuoteReserve: w.completedQuoteReserve,
      })),
    },
    values: {
      status: Number(rawFlow.values.status),
      liquidityUsd: rawFlow.values.liquidityUsd,
      supplyUsd: rawFlow.values.supplyUsd,
      minimumUsd: rawFlow.values.minimumUsd,
      allowanceUsd: rawFlow.values.allowanceUsd,
    },
    pintoSupply: rawFlow.pintoSupply,
    unharvestablePods: rawFlow.unharvestablePods,
    requiredChillFactor: rawFlow.requiredChillFactor,
    outflowPaused: Boolean(rawFlow.outflowPaused),
    outflowMeasurementValid: Boolean(rawFlow.outflowMeasurementValid),
    outflowObservedAt: Number(rawFlow.outflowObservedAt),
    outflowAverageUsd: rawFlow.outflowAverageUsd,
    outflowAllowanceUsd: rawFlow.outflowAllowanceUsd,
    launchCreditPending: Boolean(rawFlow.launchCreditPending),
  };

  const flowWindow: AutoConvertFlowWindowData = {
    ready: Boolean(rawWindow.ready),
    samples: Number(rawWindow.samples),
    openedAt: Number(rawWindow.openedAt),
    closedAt: Number(rawWindow.closedAt),
    netFlowUsd: rawWindow.netFlowUsd,
    averageHourlyFlowUsd: rawWindow.averageHourlyFlowUsd,
  };

  const schedule: AutoConvertScheduleData = {
    referenceSeason: Number(rawSchedule.referenceSeason),
    referencePriceUsd: rawSchedule.referencePriceUsd,
    durationSeasons: rawSchedule.durationSeasons,
    hourlyPriceFactor: rawSchedule.hourlyPriceFactor,
  };

  const limits: AutoConvertLimitsData = {
    maxWells: Number(rawLimits.maxWells),
    maxPositions: Number(rawLimits.maxPositions),
    maxPositionsPerWell: Number(rawLimits.maxPositionsPerWell),
    maxPriceImpactBps: Number(rawLimits.maxPriceImpactBps),
    observationIntervalTolerance: Number(rawLimits.observationIntervalTolerance),
    maxObservationAge: Number(rawLimits.maxObservationAge),
    hourlyPriceFactor: rawLimits.hourlyPriceFactor,
  };

  const resetPause: AutoConvertResetPauseData = {
    paused: Boolean(rawResetPause[0]),
    pauseUntilSeason: Number(rawResetPause[1]),
    durationSunrises: Number(rawResetPauseDuration[0]),
    durationConfigured: Boolean(rawResetPauseDuration[1]),
  };

  const resetPolicy: AutoConvertResetPolicyData = {
    configured: Boolean(rawResetPolicy.configured),
    bufferBps: Number(rawResetPolicy.bufferBps),
    cycleResetEnabled: Boolean(rawResetPolicy.cycleResetEnabled),
    cycleBufferBps: Number(rawResetPolicy.cycleBufferBps),
  };

  const currentSeason = Number(onChainSeason);
  const canExecuteNow =
    state.active &&
    !protocolPaused &&
    !state.paused &&
    !resetPause.paused &&
    !(resetPause.pauseUntilSeason > 0 && currentSeason < resetPause.pauseUntilSeason) &&
    !flow.outflowPaused &&
    flow.counter.activated &&
    schedule.hourlyPriceFactor > 0n;

  let basketPlan: { targetPriceWad: bigint; wells: AutoConvertWellPlanData[] } | undefined;
  if (canExecuteNow) {
    try {
      const [targetPriceWad, rawWellPlans] = await readContract(client, {
        ...options,
        abi: autoConvertABI,
        functionName: "getAutoConvertBasketPlan",
      });
      basketPlan = {
        targetPriceWad,
        wells: rawWellPlans.map((wp) => ({
          well: wp.well,
          lpAmount: wp.lpAmount,
          beanAmount: wp.beanAmount,
          valueUsd: wp.valueUsd,
          lossUsd: wp.lossUsd,
          currentPriceWad: wp.currentPriceWad,
          postPriceWad: wp.postPriceWad,
          targetAlreadyMet: Boolean(wp.targetAlreadyMet),
          sourceExhausted: Boolean(wp.sourceExhausted),
        })),
      };
    } catch {
      basketPlan = undefined;
    }
  }

  const openingWellMap = new Map(flow.opening.wells.map((w) => [w.well.toLowerCase(), w]));
  const planWellMap = new Map((basketPlan?.wells ?? []).map((w) => [w.well.toLowerCase(), w]));

  const wells: AutoConvertWellSnapshot[] = await Promise.all(
    state.wells.map(async (well) => {
      const [rawPrio, rawObs, rawOrd, rawMig, redemptionEnabled, liveTradingFlow] = await Promise.all([
        readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertPriority", args: [well] }),
        readContract(client, {
          ...options,
          abi: autoConvertABI,
          functionName: "getAutoConvertWellObservation",
          args: [well],
        }),
        readContract(client, {
          ...options,
          abi: autoConvertABI,
          functionName: "getOrderedDepositStatus",
          args: [well],
        }),
        readContract(client, {
          ...options,
          abi: autoConvertABI,
          functionName: "getOrderedDepositMigration",
          args: [well],
        }),
        readContract(client, {
          ...options,
          abi: autoConvertABI,
          functionName: "isSiloRedemptionWell",
          args: [well],
        }),
        readContract(client, {
          address: well,
          blockNumber: block.number,
          abi: WELL_TRADING_FLOW_ABI,
          functionName: "tradingFlow",
        }).catch(() => undefined),
      ]);

      const prioComplete = Boolean(rawPrio[5]);

      // getAutoConvertNextCandidate reverts when AutoConvert is inactive or the Well's ordered index
      // is incomplete (LibAutoConvertPriority._check). Only query it when valid so ended / backfilling
      // snapshots never fail.
      let nextCandidate: AutoConvertWellSnapshot["nextCandidate"] = {
        available: false,
        account: zeroAddress,
        well,
        stem: 0n,
        amount: 0n,
        ready: false,
        nextNode: zeroHash,
      };
      if (state.active && prioComplete) {
        try {
          const rawNext = await readContract(client, {
            ...options,
            abi: autoConvertABI,
            functionName: "getAutoConvertNextCandidate",
            args: [well],
          });
          nextCandidate = {
            available: true,
            account: rawNext[0].account,
            well: rawNext[0].well,
            stem: rawNext[0].stem,
            amount: rawNext[0].amount,
            ready: Boolean(rawNext[1]),
            nextNode: rawNext[2],
          };
        } catch {
          nextCandidate.available = false;
        }
      }

      const openingRef = openingWellMap.get(well.toLowerCase());
      const flowGuardVerified = Boolean(
        flow.opening.valid && openingRef !== undefined && liveTradingFlow !== undefined && liveTradingFlow[0] === 1n,
      );
      const flowInvalidated =
        flowGuardVerified && liveTradingFlow && openingRef ? liveTradingFlow[2] !== openingRef.invalidity : false;

      return {
        well,
        priority: {
          newestFirst: Boolean(rawPrio[0]),
          pintoRate: Number(rawPrio[1]),
          lpRate: Number(rawPrio[2]),
          minPositionLp: rawPrio[3],
          indexedCount: rawPrio[4],
          complete: prioComplete,
        },
        nextCandidate,
        observation: {
          valid: Boolean(rawObs.valid),
          season: Number(rawObs.season),
          configVersion: Number(rawObs.configVersion),
          timestamp: Number(rawObs.timestamp),
          reserve0: rawObs.reserve0,
          reserve1: rawObs.reserve1,
          twaDeltaB: rawObs.twaDeltaB,
          beanUsdPrice: rawObs.beanUsdPrice,
        },
        orderedDeposits: {
          enabled: Boolean(rawOrd.enabled),
          complete: Boolean(rawOrd.complete),
          count: rawOrd.count,
          indexedAmount: rawOrd.indexedAmount,
          depositedAmount: rawOrd.depositedAmount,
        },
        migration: {
          operator: rawMig.operator,
          configured: Boolean(rawMig.configured),
          verified: Boolean(rawMig.verified),
        },
        plan: planWellMap.get(well.toLowerCase()),
        redemptionEnabled: Boolean(redemptionEnabled),
        flowInvalidated,
        flowGuardVerified,
      };
    }),
  );

  const [minGrownStalkPerBdv, initializedSeason] = rawRedemptionPolicy;
  const [meanScaled, activeSeasons, configuredSeasons, lastSeason] = rawRedemptionEma;
  const redemption: SiloRedemptionSummary = {
    minGrownStalkPerBdv,
    initializedSeason: Number(initializedSeason),
    meanScaled,
    activeSeasons: Number(activeSeasons),
    configuredSeasons: Number(configuredSeasons),
    lastSeason: Number(lastSeason),
    warmingUp: minGrownStalkPerBdv === 0n && meanScaled === 0n && Number(configuredSeasons) > 0,
  };

  const pricePolicy = {
    maxStepBps: Number(rawPricePolicy[0]),
    minimumFeeBps: Number(rawPricePolicy[1]),
  };

  const status = deriveAutoConvertStatus({
    currentSeason,
    protocolPaused: Boolean(protocolPaused),
    state,
    flow,
    window: flowWindow,
    schedule,
    limits,
    resetPause,
    outflowMultiplierBps: Number(rawOutflowMultiplierBps),
    pricePolicy,
    wells,
    basketPlan,
    latestFlowTransition: historyMeta?.latestFlowTransition,
    latestDecision: historyMeta?.latestDecision,
    lastKnownRequiredChillFactor: historyMeta?.lastKnownRequiredChillFactor,
    latestFlowReset: historyMeta?.latestFlowReset,
  });

  return {
    supported: true,
    blockNumber: block.number,
    timestamp: block.timestamp,
    currentSeason,
    protocolPaused: Boolean(protocolPaused),
    state,
    flow,
    window: flowWindow,
    schedule,
    limits,
    resetPause,
    resetPolicy,
    minPositionValueUsd: rawMinPositionValue[0],
    minPositionValueConfigured: Boolean(rawMinPositionValue[1]),
    outflowMultiplierBps: Number(rawOutflowMultiplierBps),
    pricePolicy,
    basketPlan,
    wells,
    redemption,
    latestFlowTransition: historyMeta?.latestFlowTransition,
    latestDecision: historyMeta?.latestDecision,
    lastKnownRequiredChillFactor: historyMeta?.lastKnownRequiredChillFactor,
    latestFlowReset: historyMeta?.latestFlowReset,
    status,
  };
}

export function useAutoConvertHistory(enabledOverride = false) {
  const chainId = useChainId();
  const config = useConfig();
  const diamond = useProtocolAddress();
  const season = useSeason();
  const enabled = Boolean(enabledOverride && diamond && [8453, 1337, 31337, 41337].includes(chainId));

  return useQuery({
    queryKey: ["autoConvertHistory", chainId, diamond, season],
    enabled,
    queryFn: async () => {
      const client = config.getClient({ chainId });
      return readAutoConvertHistory(client, diamond, chainId);
    },
    staleTime: 10_000,
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
  });
}

export function useAutoConvertSupported() {
  const chainId = useChainId();
  const config = useConfig();
  const diamond = useProtocolAddress();
  const enabled = Boolean(diamond && [8453, 1337, 31337, 41337].includes(chainId));

  const query = useQuery({
    queryKey: ["autoConvert", chainId, diamond, "facetSupported"],
    enabled,
    queryFn: async () => {
      const client = config.getClient({ chainId });
      const facet = await readContract(client, {
        address: diamond,
        abi: AUX_VIEWS_ABI,
        functionName: "facetAddress",
        args: [toFunctionSelector("getAutoConvertState()")],
      });
      return facet !== zeroAddress;
    },
    staleTime: 60_000,
    refetchInterval: (q) => (q.state.data === true ? 120_000 : 60_000),
    refetchOnWindowFocus: true,
  });

  return {
    isSupported: enabled && query.data === true,
    data: query.data,
    isLoading: enabled && query.isLoading,
    isError: enabled && query.isError,
    errorUpdatedAt: query.errorUpdatedAt,
  };
}

export function useSiloRedemptionSupported() {
  const chainId = useChainId();
  const config = useConfig();
  const diamond = useProtocolAddress();
  const enabled = Boolean(diamond && [8453, 1337, 31337, 41337].includes(chainId));

  const query = useQuery({
    queryKey: ["siloRedemption", chainId, diamond, "facetSupported"],
    enabled,
    queryFn: async () => {
      const client = config.getClient({ chainId });
      const facet = await readContract(client, {
        address: diamond,
        abi: AUX_VIEWS_ABI,
        functionName: "facetAddress",
        args: [toFunctionSelector("getSiloRedemptionPolicy()")],
      });
      return facet !== zeroAddress;
    },
    staleTime: 60_000,
    refetchInterval: (q) => (q.state.data === true ? 120_000 : 60_000),
    refetchOnWindowFocus: true,
  });

  return {
    isSupported: enabled && query.data === true,
    data: query.data,
    isLoading: enabled && query.isLoading,
    isError: enabled && query.isError,
  };
}

export function useAutoConvertData(options: { includeHistory?: boolean } = {}) {
  const chainId = useChainId();
  const config = useConfig();
  const diamond = useProtocolAddress();
  const season = useSeason();
  const enabled = Boolean(diamond && [8453, 1337, 31337, 41337].includes(chainId));

  const facetQuery = useAutoConvertSupported();

  const snapshotQuery = useQuery({
    queryKey: ["autoConvert", chainId, diamond, season],
    enabled: Boolean(enabled && facetQuery.data === true),
    queryFn: async () => {
      const client = config.getClient({ chainId });
      return readAutoConvertSnapshot(client, diamond);
    },
    staleTime: 5_000,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });

  const confirmedSupported = facetQuery.data === true;
  const needsTransitionCheck = Boolean(
    confirmedSupported &&
      snapshotQuery.data?.supported &&
      snapshotQuery.data.state.active &&
      !snapshotQuery.data.flow.counter.activated,
  );
  const historyEnabled = Boolean((options.includeHistory && confirmedSupported) || needsTransitionCheck);

  const historyQuery = useAutoConvertHistory(historyEnabled);

  const mergedData = useMemo(() => {
    const snap = snapshotQuery.data;
    if (!snap || !confirmedSupported) return null;
    const latestFlowTransition = historyQuery.data?.latestFlowTransition;
    const latestDecision = historyQuery.data?.latestDecision;
    const lastKnownRequiredChillFactor = historyQuery.data?.lastKnownRequiredChillFactor;
    const latestFlowReset = historyQuery.data?.latestFlowReset;
    if (!latestFlowTransition && !latestDecision && !lastKnownRequiredChillFactor && !latestFlowReset) return snap;
    return {
      ...snap,
      latestFlowTransition,
      latestDecision,
      lastKnownRequiredChillFactor,
      latestFlowReset,
      status: deriveAutoConvertStatus({
        currentSeason: snap.currentSeason,
        protocolPaused: snap.protocolPaused,
        state: snap.state,
        flow: snap.flow,
        window: snap.window,
        schedule: snap.schedule,
        limits: snap.limits,
        resetPause: snap.resetPause,
        outflowMultiplierBps: snap.outflowMultiplierBps,
        pricePolicy: snap.pricePolicy,
        wells: snap.wells,
        basketPlan: snap.basketPlan,
        latestFlowTransition,
        latestDecision,
        lastKnownRequiredChillFactor,
        latestFlowReset,
      }),
    };
  }, [
    confirmedSupported,
    snapshotQuery.data,
    historyQuery.data?.latestFlowTransition,
    historyQuery.data?.latestDecision,
    historyQuery.data?.lastKnownRequiredChillFactor,
    historyQuery.data?.latestFlowReset,
  ]);

  return {
    data: mergedData,
    history: confirmedSupported ? historyQuery.data?.rows ?? [] : [],
    isLoading: facetQuery.isLoading || (confirmedSupported && snapshotQuery.isLoading),
    isHistoryLoading: historyEnabled && historyQuery.isLoading,
    isHistoryReady: Boolean(historyEnabled && confirmedSupported && historyQuery.data !== undefined),
    isError: confirmedSupported && snapshotQuery.isError,
    isHistoryError: historyEnabled && historyQuery.isError,
    isFacetProbeError: Boolean(options.includeHistory && !confirmedSupported && facetQuery.isError),
    refetch: snapshotQuery.refetch,
  };
}

export function useAutoConvertWellData(wellAddress?: string) {
  const { data, isLoading, isError } = useAutoConvertData();

  const well = useMemo(() => {
    if (!data || !wellAddress) return undefined;
    const target = wellAddress.toLowerCase();
    return data.wells.find((w) => w.well.toLowerCase() === target);
  }, [data, wellAddress]);

  return {
    snapshot: data,
    well,
    isLoading,
    isError,
  };
}
