import { SG_FETCH_DISABLED, subgraphs } from "@/constants/subgraph";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import {
  BASE_AUTO_CONVERT_START_SEASON,
  fetchAutoConvertSubgraphRecentHistory,
  isAutoConvertSubgraphUnsupported,
} from "@/state/autoConvertSubgraph";
import { reduceAutoConvertHistoryEntries } from "@/state/useAutoConvertData";
import { useSunData } from "@/state/useSunData";
import type { AutoConvertSeasonHistoryRow } from "@/utils/autoConvertStatus";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { getBlock } from "viem/actions";
import { useChainId, useConfig } from "wagmi";

const LOCAL_FORK_CHAIN_IDS = new Set([1337, 31337, 41337]);

/** Covers the 48-season window rendered by useFieldSnapshots with a small safety buffer. */
const RECENT_SEASON_LOOKBACK = 55;

/** Bounded freshness so same-height reorgs recover even without an observed season change. */
const FRESH_STALE_TIME_MS = 60_000;

export const AUTO_CONVERT_SEASON_SNAPSHOTS_QUERY_KEY = "autoConvertSeasonSnapshots" as const;

export interface AutoConvertSeasonSnapshotsData {
  rows: AutoConvertSeasonHistoryRow[];
  indexedBlock: bigint;
  chainId: number;
  diamond: string;
}

export default function useAutoConvertSeasonSnapshots(waitForCurrent = false) {
  const { current: season, sunriseBlock } = useSunData();
  const chainId = useChainId();
  const config = useConfig();
  const diamond = useProtocolAddress();
  const isLocalFork = LOCAL_FORK_CHAIN_IDS.has(chainId);
  const beanstalkSubgraphUrl =
    chainId === 8453 && !isLocalFork && !SG_FETCH_DISABLED ? subgraphs[chainId]?.beanstalk : undefined;
  const canUseSubgraph = Boolean(beanstalkSubgraphUrl && diamond);
  const enabled = canUseSubgraph && season >= BASE_AUTO_CONVERT_START_SEASON;
  const minSeason = Math.max(BASE_AUTO_CONVERT_START_SEASON, season - RECENT_SEASON_LOOKBACK);
  const sunriseBlockBigInt = Number.isSafeInteger(sunriseBlock) && sunriseBlock > 0 ? BigInt(sunriseBlock) : undefined;
  const normalizedDiamond = diamond?.toLowerCase() ?? "";

  const queryKey = useMemo(
    () => [AUTO_CONVERT_SEASON_SNAPSHOTS_QUERY_KEY, chainId, normalizedDiamond, season] as const,
    [chainId, normalizedDiamond, season],
  );

  const query = useQuery<AutoConvertSeasonSnapshotsData | null>({
    queryKey,
    enabled,
    queryFn: async ({ signal }) => {
      if (!beanstalkSubgraphUrl || !diamond) return null;
      const sg = await fetchAutoConvertSubgraphRecentHistory(beanstalkSubgraphUrl, minSeason, {
        signal,
        throwOnTransientError: true,
      });
      if (!sg || sg.truncated) {
        return null;
      }
      if (!sg.indexedBlockHash) {
        throw new Error("Missing canonical block hash in AutoConvert subgraph response");
      }
      if (signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      const client = config.getClient({ chainId });
      const rpcBlock = await getBlock(client, { blockNumber: sg.indexedBlock });
      if (!rpcBlock.hash || rpcBlock.hash.toLowerCase() !== sg.indexedBlockHash) {
        throw new Error("Noncanonical AutoConvert subgraph block hash");
      }
      const reduced = reduceAutoConvertHistoryEntries(sg.entries);
      return {
        rows: reduced.rows,
        indexedBlock: sg.indexedBlock,
        chainId,
        diamond: normalizedDiamond,
      };
    },
    // Preserve previous season's rows across Sunrise so the AutoConvert column and panel width do not flash.
    placeholderData: (previousData) =>
      previousData && previousData.chainId === chainId && previousData.diamond === normalizedDiamond
        ? previousData
        : undefined,
    retry: 1,
    retryDelay: 500,
    staleTime: (q) => {
      const data = q.state.data;
      if (!data) return 0;
      if (sunriseBlockBigInt !== undefined && data.indexedBlock < sunriseBlockBigInt) {
        return 0;
      }
      return FRESH_STALE_TIME_MS;
    },
    refetchInterval: ({ state }) => {
      if (!waitForCurrent) return false;
      if (state.status === "error") return 30_000;
      if (state.status === "success" && state.data === null) {
        return isAutoConvertSubgraphUnsupported(beanstalkSubgraphUrl, "recent") ? false : 30_000;
      }
      if (
        state.status === "success" &&
        state.data &&
        sunriseBlockBigInt !== undefined &&
        state.data.indexedBlock < sunriseBlockBigInt
      ) {
        return 15_000;
      }
      return false;
    },
  });

  const isLagging = Boolean(
    enabled &&
      !query.isPlaceholderData &&
      query.data &&
      sunriseBlockBigInt !== undefined &&
      query.data.indexedBlock < sunriseBlockBigInt,
  );
  const currentLagKey = `${chainId}:${normalizedDiamond}:${season}:${sunriseBlock}`;
  const [persistentLagKey, setPersistentLagKey] = useState<string | null>(null);
  const prevWaitForCurrentRef = useRef(waitForCurrent);
  const refetchedLagKeyRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  const currentLagKeyRef = useRef(currentLagKey);
  currentLagKeyRef.current = currentLagKey;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const isCaughtUp = Boolean(
    enabled &&
      !query.isPlaceholderData &&
      query.data &&
      sunriseBlockBigInt !== undefined &&
      query.data.indexedBlock >= sunriseBlockBigInt,
  );

  // Reset the per-open lag-refresh guard whenever the panel closes or a verified snapshot reaches Sunrise,
  // so reopening or a later indexing regression triggers a fresh check and fallback if lag persists.
  useEffect(() => {
    if (!waitForCurrent || isCaughtUp) {
      refetchedLagKeyRef.current = null;
    }
  }, [waitForCurrent, isCaughtUp]);

  // Immediately refresh when opening the panel if the cached snapshot is behind Sunrise or previously errored,
  // and activate bounded fallback if indexing remains behind after that refresh.
  useEffect(() => {
    const justOpened = waitForCurrent && !prevWaitForCurrentRef.current;
    prevWaitForCurrentRef.current = waitForCurrent;
    if (!waitForCurrent || !enabled || query.isFetching) return;

    if (isLagging && refetchedLagKeyRef.current !== currentLagKey) {
      refetchedLagKeyRef.current = currentLagKey;
      const attemptKey = currentLagKey;
      const targetSunriseBlock = sunriseBlockBigInt;
      void query.refetch().then((res) => {
        if (!isMountedRef.current || currentLagKeyRef.current !== attemptKey) return;
        if (res.data && targetSunriseBlock !== undefined && res.data.indexedBlock >= targetSunriseBlock) {
          refetchedLagKeyRef.current = null;
          setPersistentLagKey((prev) => (prev === attemptKey ? null : prev));
        } else {
          // Still behind Sunrise, or refresh failed/returned null: keep persistentLagKey armed
          // until a verified snapshot actually reaches Sunrise.
          setPersistentLagKey(attemptKey);
        }
      });
      return;
    }

    if (!justOpened) return;

    const shouldRecoverError =
      query.isError ||
      (!query.isPlaceholderData &&
        query.isFetched &&
        query.data === null &&
        !isAutoConvertSubgraphUnsupported(beanstalkSubgraphUrl, "recent"));

    if (shouldRecoverError || query.isStale) {
      void query.refetch();
    }
  }, [
    waitForCurrent,
    enabled,
    isLagging,
    query.isFetching,
    query.isError,
    query.isPlaceholderData,
    query.isFetched,
    query.isStale,
    query.data,
    query.refetch,
    beanstalkSubgraphUrl,
    sunriseBlockBigInt,
    currentLagKey,
  ]);

  const hasPersistentLag = isLagging && persistentLagKey === currentLagKey;
  const hasHardNullResult = !query.isPlaceholderData && query.isFetched && query.data === null;

  // Fall back to full RPC/all-time history on non-Base/local-fork/SG-disabled environments,
  // on errors/null/truncated responses, or when subgraph indexing stays persistently behind Sunrise.
  const needsFallback = !canUseSubgraph || (enabled && (query.isError || hasHardNullResult || hasPersistentLag));

  return {
    rows: query.data?.rows ?? null,
    indexedBlock: query.data?.indexedBlock,
    queryKey,
    enabled,
    isLagging,
    needsFallback,
    isLoading: enabled && query.isLoading,
  };
}
