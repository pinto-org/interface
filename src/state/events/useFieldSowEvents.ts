import { TV } from "@/classes/TokenValue";
import { diamondABI } from "@/constants/abi/diamondABI";
import {
  estimateBaseBlockTimestampMs,
  getBaseLookbackFromBlock,
  reconstructBaseBlockTimestampMs,
} from "@/constants/blocks";
import { PODS } from "@/constants/internalTokens";
import { defaultQuerySettingsMedium } from "@/constants/query";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { queryKeys } from "@/state/queryKeys";
import { useHarvestableIndex } from "@/state/useFieldData";
import { useSunData } from "@/state/useSunData";
import { formatter } from "@/utils/format";
import { MinimumViableBlock } from "@/utils/types";
import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { Address, PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { FieldSowEventItem } from "./types";

interface UseFieldSowEventsOptions {
  amount?: number;
  order?: "asc" | "desc";
}

const DEFAULT_OPTIONS: Required<UseFieldSowEventsOptions> = {
  amount: 100,
  order: "desc",
} as const;

const SEASON_DURATION_MS = 3_600_000;
const FIELD_ACTIVITY_LOOKBACK_SECONDS = 30n * 86_400n;
const FIELD_ACTIVITY_CHUNK_SECONDS = 7n * 86_400n;
// Cap each RPC log query to <= 1,296,000 blocks (same max span as pre-Denim single-call queries).
const MAX_LOG_CHUNK_BLOCKS = 1_296_000n;
const SUNRISE_LOOKBACK_BUFFER_SECONDS = 2n * 3_600n;

export type SowContractEvent = {
  args: {
    account?: Address;
    fieldId?: bigint;
    index?: bigint;
    beans?: bigint;
    pods?: bigint;
  };
  blockNumber: bigint | null;
  logIndex?: number | null;
  transactionHash: string;
  blockTimestamp?: unknown;
  blockTimestampMs?: unknown;
};

export type SunriseContractEvent = {
  args: {
    season?: bigint;
  };
  blockNumber: bigint | null;
  logIndex?: number | null;
};

type SunriseBoundary = {
  season: number;
  blockNumber: number;
  logIndex: number;
};

type FieldSowEventsQueryResult = {
  data: SowContractEvent[];
  sunriseEvents: SunriseContractEvent[];
  latestBlock: MinimumViableBlock<bigint>;
};

export default function useFieldSowEvents(options?: UseFieldSowEventsOptions) {
  // Hooks
  const diamond = useProtocolAddress();
  const client = usePublicClient();

  // State
  const harvestableIndex = useHarvestableIndex();
  const { current: season, sunriseBlock } = useSunData();

  // Options
  const amount = options?.amount ?? DEFAULT_OPTIONS.amount;
  const order = options?.order ?? DEFAULT_OPTIONS.order;

  // biome-ignore lint/correctness/useExhaustiveDependencies: Only rerender when object properties that are not referentially equal change
  const handleSelectFieldSowEvents = useCallback(
    (args: FieldSowEventsQueryResult | undefined) => {
      if (!args?.data || !args?.latestBlock || season <= 0 || harvestableIndex.lte(0)) {
        return;
      }

      return selectFieldSowEvents(args.data, args.latestBlock, season, harvestableIndex, {
        amount,
        order,
        sunriseEvents: args.sunriseEvents,
        currentSunriseBlock: sunriseBlock,
      });
    },
    [season, sunriseBlock, harvestableIndex.blockchainString, amount, order],
  );

  const fetchTargetCount = order === "desc" ? Math.max(amount, DEFAULT_OPTIONS.amount) : undefined;

  return useQuery({
    queryKey: [...queryKeys.events.fieldSowEvents, client?.chain?.id ?? "unknown", diamond, fetchTargetCount ?? "all"],
    enabled: Boolean(client && diamond),
    queryFn: async (): Promise<FieldSowEventsQueryResult> => {
      if (!client || !diamond) {
        throw new Error("Missing client or protocol address for field sow events");
      }
      const latestBlock = await client.getBlock({ blockTag: "latest" });
      const { sowEvents, sunriseEvents } = await getFieldActivityLogs(client, diamond, latestBlock, {
        targetNonZeroCount: fetchTargetCount,
      });
      return { data: sowEvents, sunriseEvents, latestBlock };
    },
    select: handleSelectFieldSowEvents,
    ...defaultQuerySettingsMedium,
  });
}

// ────────────────────────────────────────────────────────────────────────────────
// HELPER FUNCTIONS
// ────────────────────────────────────────────────────────────────────────────────

export interface GetFieldActivityLogsOptions {
  targetNonZeroCount?: number;
}

const buildLookbackChunks = (
  latestBlock: bigint,
  minFromBlock: bigint,
): Array<{ fromBlock: bigint; toBlock: bigint }> => {
  const chunks: Array<{ fromBlock: bigint; toBlock: bigint }> = [];
  let cursorTo = latestBlock;

  while (cursorTo >= minFromBlock) {
    const timeBoundedFrom = getBaseLookbackFromBlock(cursorTo, FIELD_ACTIVITY_CHUNK_SECONDS);
    const blockBoundedFrom = cursorTo > MAX_LOG_CHUNK_BLOCKS ? cursorTo - MAX_LOG_CHUNK_BLOCKS : 0n;
    const candidateFrom = timeBoundedFrom > blockBoundedFrom ? timeBoundedFrom : blockBoundedFrom;
    const chunkFrom = candidateFrom > minFromBlock ? candidateFrom : minFromBlock;
    chunks.push({ fromBlock: chunkFrom, toBlock: cursorTo });
    if (chunkFrom <= minFromBlock || chunkFrom === 0n) {
      break;
    }
    cursorTo = chunkFrom - 1n;
  }

  return chunks;
};

const countNonZeroSowEvents = (events: readonly SowContractEvent[]): number => {
  let count = 0;
  for (const event of events) {
    if ((event.args.beans ?? 0n) > 0n) {
      count++;
    }
  }
  return count;
};

export const getFieldActivityLogs = async (
  pubclient: PublicClient,
  diamond: Address,
  block: MinimumViableBlock<bigint>,
  options: GetFieldActivityLogsOptions = {},
): Promise<{ sowEvents: SowContractEvent[]; sunriseEvents: SunriseContractEvent[] }> => {
  const targetNonZeroCount = options.targetNonZeroCount;
  const fromBlock = getBaseLookbackFromBlock(block.number, FIELD_ACTIVITY_LOOKBACK_SECONDS);
  const sowChunks = buildLookbackChunks(block.number, fromBlock);

  if (sowChunks.length === 0) {
    return { sowEvents: [], sunriseEvents: [] };
  }

  // Query the newest bounded chunk first so busy periods stop early without scanning a full 30-day range.
  const newestChunk = sowChunks[0];
  const newestEvents = (await pubclient.getContractEvents({
    address: diamond,
    abi: diamondABI,
    eventName: "Sow",
    fromBlock: newestChunk.fromBlock,
    toBlock: newestChunk.toBlock,
  })) as unknown as SowContractEvent[];

  const sowEvents: SowContractEvent[] = [...newestEvents];
  let nonZeroCount = countNonZeroSowEvents(newestEvents);

  const SOW_CHUNK_BATCH_SIZE = 3;

  if (sowChunks.length > 1 && (targetNonZeroCount === undefined || nonZeroCount < targetNonZeroCount)) {
    let hitChunkError = false;
    for (let start = 1; start < sowChunks.length; start += SOW_CHUNK_BATCH_SIZE) {
      if (hitChunkError || (targetNonZeroCount !== undefined && nonZeroCount >= targetNonZeroCount)) {
        break;
      }

      const batch = sowChunks.slice(start, start + SOW_CHUNK_BATCH_SIZE);
      const batchResults = await Promise.allSettled(
        batch.map((chunk) =>
          pubclient.getContractEvents({
            address: diamond,
            abi: diamondABI,
            eventName: "Sow",
            fromBlock: chunk.fromBlock,
            toBlock: chunk.toBlock,
          }),
        ),
      );

      // Append older chunks newest-first and stop at the first failure so history stays contiguous without silent gaps.
      for (const result of batchResults) {
        if (result.status === "rejected") {
          console.warn(
            "[useFieldSowEvents] Failed to fetch older Sow chunk; returning newest contiguous history",
            result.reason,
          );
          hitChunkError = true;
          break;
        }
        const chunkEvents = result.value as unknown as SowContractEvent[];
        sowEvents.push(...chunkEvents);
        nonZeroCount += countNonZeroSowEvents(chunkEvents);
        if (targetNonZeroCount !== undefined && nonZeroCount >= targetNonZeroCount) {
          break;
        }
      }
    }
  }

  if (sowEvents.length === 0) {
    return { sowEvents: [], sunriseEvents: [] };
  }

  // Bound Sunrise queries to only the span covered by fetched Sow events plus a 2-hour buffer.
  let earliestSowBlock = block.number;
  for (const event of sowEvents) {
    if (event.blockNumber !== null && event.blockNumber !== undefined && event.blockNumber < earliestSowBlock) {
      earliestSowBlock = event.blockNumber;
    }
  }

  const sunriseFromBlock = getBaseLookbackFromBlock(earliestSowBlock, SUNRISE_LOOKBACK_BUFFER_SECONDS);
  const sunriseChunks = buildLookbackChunks(block.number, sunriseFromBlock);
  const sunriseResults = await Promise.allSettled(
    sunriseChunks.map((chunk) =>
      pubclient.getContractEvents({
        address: diamond,
        abi: diamondABI,
        eventName: "Sunrise",
        fromBlock: chunk.fromBlock,
        toBlock: chunk.toBlock,
      }),
    ),
  );

  const sunriseEvents: SunriseContractEvent[] = [];
  for (const result of sunriseResults) {
    if (result.status === "rejected") {
      console.warn(
        "[useFieldSowEvents] Failed to fetch Sunrise events; falling back to estimated seasons",
        result.reason,
      );
      break;
    }
    sunriseEvents.push(...(result.value as unknown as SunriseContractEvent[]));
  }

  return { sowEvents, sunriseEvents };
};

export interface SelectFieldSowEventsOptions extends UseFieldSowEventsOptions {
  sunriseEvents?: readonly SunriseContractEvent[];
  currentSunriseBlock?: number;
}

export const selectFieldSowEvents = (
  events: readonly SowContractEvent[] | undefined,
  block: MinimumViableBlock<bigint> | undefined,
  currentSeason: number,
  harvestableIndex: TV,
  options: SelectFieldSowEventsOptions = {},
): FieldSowEventItem[] | undefined => {
  if (!events || !block || currentSeason <= 0 || harvestableIndex.lte(0)) {
    return;
  }

  const amount = options.amount ?? DEFAULT_OPTIONS.amount;
  const order = options.order ?? DEFAULT_OPTIONS.order;

  if (events.length === 0 || amount <= 0) {
    return [];
  }

  const latestBlockNumber = Number(block.number);
  const latestBlockTimestamp = Number(block.timestamp);
  const sortedSunrises = normalizeSunriseBoundaries(options.sunriseEvents);

  const orderedEvents = [...events].sort((a, b) => {
    const cmp = compareEventsAscending(a, b);
    return order === "desc" ? -cmp : cmp;
  });

  const items: FieldSowEventItem[] = [];

  for (let index = 0; index < orderedEvents.length; index++) {
    if (items.length >= amount) {
      break;
    }

    const event = orderedEvents[index];
    const { args, blockNumber, transactionHash } = event;

    if (blockNumber === null || blockNumber === undefined) {
      continue;
    }

    // From the ABI, Sow event has: account, fieldId, index, beans, pods
    const account = args.account || "0x0000000000000000000000000000000000000000";
    const podIndex = args.index || 0n;
    const beans = args.beans || 0n; // PINTO amount in beans
    const pods = args.pods || 0n;

    // Skip events where 0 beans were sown (e.g., referral bonus Pod mints) before applying `amount`
    if (beans === 0n) {
      continue;
    }

    const eventBlockNumber = Number(blockNumber);
    const timestamp = resolveEventTimestampSeconds(event, latestBlockNumber, latestBlockTimestamp);
    const resolvedSeason = resolveSeasonForEvent(
      eventBlockNumber,
      event.logIndex,
      sortedSunrises,
      latestBlockNumber,
      currentSeason,
      options.currentSunriseBlock,
    );

    // Convert the podIndex to a TokenValue
    const podIndexTV = TV.fromBlockchain(podIndex, PODS.decimals);

    // Calculate the actual place in line by subtracting the harvestable index
    const actualPlaceInLine = podIndexTV.sub(harvestableIndex);

    // Format the place in line for display
    const placeInLine = formatter.number(Math.max(0, Number(actualPlaceInLine.toHuman())));

    // Calculate temperature from the ratio of pods to beans
    // This represents the bonus percentage (pods/beans - 100%)
    const beanAmount = TV.fromBlockchain(beans.toString(), 6);
    const podAmount = TV.fromBlockchain(pods.toString(), 6);
    const rawTemperature = beanAmount.gt(0) ? Math.round(podAmount.div(beanAmount).mul(100).toNumber()) : 0;

    // Subtract 100% to get the bonus percentage
    const temperature = Math.max(0, rawTemperature - 100);

    // Add to activity items in sequence
    items.push({
      id: `${transactionHash}-${event.logIndex ?? index}`,
      timestamp,
      season: resolvedSeason,
      type: "sow",
      amount: beanAmount,
      pods: podAmount,
      temperature, // Calculated temperature percentage
      placeInLine,
      address: account as string,
      txHash: transactionHash,
    });
  }

  return items;
};

const compareEventsAscending = (
  a: { blockNumber: bigint | null; logIndex?: number | null },
  b: { blockNumber: bigint | null; logIndex?: number | null },
): number => {
  const aBlock = a.blockNumber ?? 0n;
  const bBlock = b.blockNumber ?? 0n;
  if (aBlock !== bBlock) {
    return aBlock < bBlock ? -1 : 1;
  }
  return (a.logIndex ?? 0) - (b.logIndex ?? 0);
};

const parsePositiveTimestampValue = (raw: unknown): number | null => {
  if (typeof raw === "bigint") {
    const value = Number(raw);
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed = trimmed.startsWith("0x") || trimmed.startsWith("0X") ? Number(BigInt(trimmed)) : Number(trimmed);
      return Number.isSafeInteger(Math.floor(parsed)) && parsed > 0 ? Math.floor(parsed) : null;
    } catch {
      return null;
    }
  }
  return null;
};

export const parseBlockTimestampSeconds = (raw: unknown): number | null => parsePositiveTimestampValue(raw);

export const parseBlockTimestampMsToSeconds = (raw: unknown): number | null => {
  const ms = parsePositiveTimestampValue(raw);
  if (ms === null) return null;
  const seconds = Math.floor(ms / 1000);
  return seconds > 0 ? seconds : null;
};

export const resolveEventTimestampSeconds = (
  event: Pick<SowContractEvent, "blockNumber" | "blockTimestamp" | "blockTimestampMs">,
  latestBlockNumber: number,
  latestBlockTimestamp: number,
): number => {
  const exactTimestamp = parseBlockTimestampSeconds(event.blockTimestamp);
  if (exactTimestamp !== null) {
    return exactTimestamp;
  }

  const exactTimestampFromMs = parseBlockTimestampMsToSeconds(event.blockTimestampMs);
  if (exactTimestampFromMs !== null) {
    return exactTimestampFromMs;
  }

  const latestTimestampMs = reconstructBaseBlockTimestampMs(latestBlockNumber, latestBlockTimestamp);
  const estimatedMs = estimateBaseBlockTimestampMs(
    Number(event.blockNumber ?? latestBlockNumber),
    latestBlockNumber,
    latestTimestampMs,
  );
  return Math.floor(estimatedMs / 1000);
};

const normalizeSunriseBoundaries = (sunriseEvents: readonly SunriseContractEvent[] | undefined): SunriseBoundary[] => {
  if (!sunriseEvents?.length) {
    return [];
  }

  const boundaries: SunriseBoundary[] = [];
  for (const event of sunriseEvents) {
    if (event.blockNumber === null || event.blockNumber === undefined || event.args.season === undefined) {
      continue;
    }
    const season = Number(event.args.season);
    if (!Number.isFinite(season) || season <= 0) {
      continue;
    }
    boundaries.push({
      season,
      blockNumber: Number(event.blockNumber),
      logIndex: typeof event.logIndex === "number" ? event.logIndex : -1,
    });
  }

  boundaries.sort((a, b) => {
    if (a.blockNumber !== b.blockNumber) {
      return a.blockNumber - b.blockNumber;
    }
    return a.logIndex - b.logIndex;
  });

  return boundaries;
};

export const resolveSeasonForEvent = (
  eventBlockNumber: number,
  eventLogIndex: number | null | undefined,
  sortedSunrises: readonly SunriseBoundary[],
  latestBlockNumber: number,
  currentSeason: number | undefined,
  currentSunriseBlock?: number,
): number | null => {
  if (sortedSunrises.length > 0) {
    const normalizedLogIndex = typeof eventLogIndex === "number" ? eventLogIndex : Number.MAX_SAFE_INTEGER;
    let lo = 0;
    let hi = sortedSunrises.length - 1;
    let matched: SunriseBoundary | null = null;

    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const boundary = sortedSunrises[mid];
      const isAtOrBeforeEvent =
        boundary.blockNumber < eventBlockNumber ||
        (boundary.blockNumber === eventBlockNumber && boundary.logIndex < normalizedLogIndex);

      if (isAtOrBeforeEvent) {
        matched = boundary;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    if (matched) {
      return matched.season;
    }

    // Event occurred before the earliest fetched Sunrise: preserve same-block ordering,
    // otherwise anchor backward from that Sunrise.
    const earliest = sortedSunrises[0];
    if (eventBlockNumber === earliest.blockNumber) {
      return earliest.season > 1 ? earliest.season - 1 : null;
    }
    return estimateSeasonFromBlock(eventBlockNumber, latestBlockNumber, earliest.season, earliest.blockNumber);
  }

  return estimateSeasonFromBlock(eventBlockNumber, latestBlockNumber, currentSeason, currentSunriseBlock);
};

/**
 * Fallback season estimation when onchain Sunrise logs are unavailable.
 * Anchors to a known sunrise block when available; otherwise falls back to latestBlockNumber.
 * Uses era-aware Base block timing (2,000ms pre-Denim, 200ms post-Denim) per 1-hour season.
 */
export const estimateSeasonFromBlock = (
  eventBlockNumber: number,
  latestBlockNumber: number,
  anchorSeason: number | undefined,
  anchorSunriseBlock?: number,
): number | null => {
  if (!anchorSeason || anchorSeason <= 0) return null;

  if (anchorSunriseBlock && anchorSunriseBlock > 0) {
    if (eventBlockNumber >= anchorSunriseBlock) {
      return anchorSeason;
    }
    const elapsedMs = -estimateBaseBlockTimestampMs(eventBlockNumber, anchorSunriseBlock, 0);
    const seasonsAgo = Math.floor((elapsedMs - 1) / SEASON_DURATION_MS) + 1;
    const estimatedSeason = anchorSeason - seasonsAgo;
    return estimatedSeason > 0 ? estimatedSeason : null;
  }

  if (!latestBlockNumber) return null;

  const elapsedMs = Math.max(0, -estimateBaseBlockTimestampMs(eventBlockNumber, latestBlockNumber, 0));
  const seasonsAgo = Math.floor(elapsedMs / SEASON_DURATION_MS);
  const estimatedSeason = anchorSeason - seasonsAgo;
  return estimatedSeason > 0 ? estimatedSeason : null;
};
