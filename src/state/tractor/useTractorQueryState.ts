import { useCallback, useEffect, useMemo, useRef } from "react";

export interface TractorApiSyncSnapshot<T> {
  data: T | undefined;
  dataUpdatedAt: number;
  lastUpdated: number;
}

export interface TractorApiSyncHandle<T> {
  scopeKey: string;
  apiDataUpdatedAt: number;
  apiLastUpdated: number;
  isCurrentScope: () => boolean;
  recordAttempt: () => TractorApiSyncSnapshot<T>;
  updateSnapshot: (data: T | undefined, dataUpdatedAt?: number, lastUpdated?: number) => void;
}

const MAX_TRACKED_SCOPES = 100;
const lastAttemptByScope = new Map<string, { updatedAt: number; cursor: number }>();

const setLastAttempt = (scopeKey: string, value: { updatedAt: number; cursor: number }) => {
  // Refresh insertion order for LRU eviction so map size stays bounded across long sessions.
  lastAttemptByScope.delete(scopeKey);
  lastAttemptByScope.set(scopeKey, value);
  if (lastAttemptByScope.size > MAX_TRACKED_SCOPES) {
    const oldestKey = lastAttemptByScope.keys().next().value;
    if (oldestKey !== undefined) {
      lastAttemptByScope.delete(oldestKey);
    }
  }
};

/** Exposed for unit tests to isolate shared sync state between test cases. */
export function resetTractorApiSyncState() {
  lastAttemptByScope.clear();
}

/**
 * Tracks the latest upstream Tractor API snapshot in a scope-specific box so a
 * stable-key on-chain reconciliation query always reads its own scope's fresh
 * API data without leaking snapshots across wallet/chain/filter switches, and
 * old scopes are garbage-collected once their outstanding callbacks finish.
 */
export function useTractorApiSync<T>(
  scopeKey: string,
  apiData: T | undefined,
  apiDataUpdatedAt: number,
  apiLastUpdated: number,
): TractorApiSyncHandle<T> {
  const currentScopeKeyRef = useRef(scopeKey);
  currentScopeKeyRef.current = scopeKey;

  // Allocate a distinct mutable box per scopeKey. Once callbacks bound to a prior
  // scopeKey finish and React Query drops them, that box becomes eligible for GC.
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally allocate a new box whenever scopeKey changes
  const scopeBox = useMemo<{ current: TractorApiSyncSnapshot<T> }>(
    () => ({
      current: {
        data: apiData,
        dataUpdatedAt: apiDataUpdatedAt,
        lastUpdated: apiLastUpdated,
      },
    }),
    [scopeKey],
  );

  scopeBox.current = {
    data: apiData,
    dataUpdatedAt: apiDataUpdatedAt,
    lastUpdated: apiLastUpdated,
  };

  const isCurrentScope = useCallback(() => currentScopeKeyRef.current === scopeKey, [scopeKey]);

  const recordAttempt = useCallback((): TractorApiSyncSnapshot<T> => {
    const snap = scopeBox.current;
    const prev = lastAttemptByScope.get(scopeKey);
    const monotonicUpdatedAt = prev ? Math.max(prev.updatedAt, snap.dataUpdatedAt) : snap.dataUpdatedAt;
    setLastAttempt(scopeKey, { updatedAt: monotonicUpdatedAt, cursor: snap.lastUpdated });
    return snap;
  }, [scopeKey, scopeBox]);

  const updateSnapshot = useCallback(
    (data: T | undefined, dataUpdatedAt?: number, lastUpdated?: number) => {
      if (data === undefined || currentScopeKeyRef.current !== scopeKey) return;
      scopeBox.current = {
        data,
        dataUpdatedAt: dataUpdatedAt ?? Date.now(),
        lastUpdated: lastUpdated ?? 0,
      };
    },
    [scopeKey, scopeBox],
  );

  return useMemo(
    () => ({
      scopeKey,
      apiDataUpdatedAt,
      apiLastUpdated,
      isCurrentScope,
      recordAttempt,
      updateSnapshot,
    }),
    [scopeKey, apiDataUpdatedAt, apiLastUpdated, isCurrentScope, recordAttempt, updateSnapshot],
  );
}

function evaluateChainSyncAction({
  scopeKey,
  enabled,
  chainOnly,
  apiDataUpdatedAt,
  apiLastUpdated,
  chainIsFetching,
  chainDataUpdatedAt,
  chainErrorUpdatedAt,
}: {
  scopeKey: string;
  enabled: boolean;
  chainOnly: boolean;
  apiDataUpdatedAt: number;
  apiLastUpdated: number;
  chainIsFetching: boolean;
  chainDataUpdatedAt: number;
  chainErrorUpdatedAt: number;
}): "none" | "advance-zero" | "refetch" {
  const hasCompletedChainAttempt = chainDataUpdatedAt > 0 || chainErrorUpdatedAt > 0;
  if (chainOnly || !enabled || !apiDataUpdatedAt || chainIsFetching || !hasCompletedChainAttempt) {
    return "none";
  }

  const lastAttempt = lastAttemptByScope.get(scopeKey);
  if (lastAttempt) {
    // Strictly monotonic: an older or equal API timestamp must never re-trigger a refetch.
    if (apiDataUpdatedAt <= lastAttempt.updatedAt) return "none";
    // Avoid launching a second full-history scan when we already scanned from deployment
    // (cursor 0) and the API is still returning a cursor-0 outage fallback.
    if (lastAttempt.cursor === 0 && apiLastUpdated === 0) {
      return "advance-zero";
    }
    return "refetch";
  }

  // Mounted onto an already-settled shared cache entry: only refetch if the API
  // snapshot is newer than the last settled chain reconciliation.
  const lastChainSettledAt = Math.max(chainDataUpdatedAt, chainErrorUpdatedAt);
  return apiDataUpdatedAt > lastChainSettledAt ? "refetch" : "none";
}

/**
 * Triggers a single deduplicated refetch of a stable-key Tractor chain query
 * whenever its upstream API query produces a fresher snapshot, while skipping
 * duplicate full-history scans across consecutive cursor-0 outage responses.
 */
export function useSyncTractorChainQuery<T>(
  sync: TractorApiSyncHandle<T>,
  {
    enabled,
    chainOnly,
    chainIsFetching,
    chainDataUpdatedAt,
    chainErrorUpdatedAt,
    refetchChain,
  }: {
    enabled: boolean;
    chainOnly: boolean;
    chainIsFetching: boolean;
    chainDataUpdatedAt: number;
    chainErrorUpdatedAt: number;
    refetchChain: (options?: { cancelRefetch?: boolean }) => unknown;
  },
): boolean {
  const { scopeKey, apiDataUpdatedAt, apiLastUpdated } = sync;

  const needsSync =
    evaluateChainSyncAction({
      scopeKey,
      enabled,
      chainOnly,
      apiDataUpdatedAt,
      apiLastUpdated,
      chainIsFetching,
      chainDataUpdatedAt,
      chainErrorUpdatedAt,
    }) === "refetch";

  useEffect(() => {
    // Re-evaluate against the latest shared map entry inside the effect so a
    // stale consumer cannot overwrite a fresher attempt recorded by another consumer.
    const action = evaluateChainSyncAction({
      scopeKey,
      enabled,
      chainOnly,
      apiDataUpdatedAt,
      apiLastUpdated,
      chainIsFetching,
      chainDataUpdatedAt,
      chainErrorUpdatedAt,
    });
    if (action === "advance-zero") {
      setLastAttempt(scopeKey, { updatedAt: apiDataUpdatedAt, cursor: 0 });
      return;
    }
    if (action === "refetch") {
      void refetchChain({ cancelRefetch: false });
    }
  }, [
    scopeKey,
    enabled,
    chainOnly,
    apiDataUpdatedAt,
    apiLastUpdated,
    chainIsFetching,
    chainDataUpdatedAt,
    chainErrorUpdatedAt,
    refetchChain,
  ]);

  return needsSync;
}
