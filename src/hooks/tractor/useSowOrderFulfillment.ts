import { defaultQuerySettingsQuote } from "@/constants/query";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import type { TractorRequisitionEvent as RequisitionEvent, SowBlueprintData } from "@/lib/Tractor";
import { fetchFulfilledSowOrderHashes } from "@/lib/Tractor/sowOrder/sowFulfillment";
import { queryKeys } from "@/state/queryKeys";
import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { useChainId, usePublicClient } from "wagmi";

const EMPTY_FULFILLED = new Set<string>();
const FULFILLMENT_STALE_TIME = 30_000;

function confirmedFulfilledQueryKey(chainId: number, diamond: string | undefined) {
  return ["TRACTOR_SOW_CONFIRMED_FULFILLED", chainId, diamond?.toLowerCase() ?? ""] as const;
}

function mergeConfirmedHashes(
  queryClient: QueryClient,
  confirmedKey: readonly unknown[],
  fresh: Set<string>,
): Set<string> {
  if (fresh.size === 0) {
    return queryClient.getQueryData<Set<string>>(confirmedKey) ?? EMPTY_FULFILLED;
  }

  let result: Set<string> = fresh;
  queryClient.setQueryData<Set<string>>(confirmedKey, (prev) => {
    if (!prev || prev.size === 0) {
      result = fresh;
      return fresh;
    }
    let changed = false;
    const merged = new Set(prev);
    for (const hash of fresh) {
      if (!merged.has(hash)) {
        merged.add(hash);
        changed = true;
      }
    }
    result = changed ? merged : prev;
    return result;
  });

  return result;
}

export default function useSowOrderFulfillment(orders: readonly RequisitionEvent<SowBlueprintData>[] | undefined) {
  const chainId = useChainId();
  const publicClient = usePublicClient({ chainId });
  const diamond = useProtocolAddress();
  const queryClient = useQueryClient();

  const confirmedKey = useMemo(() => confirmedFulfilledQueryKey(chainId, diamond), [chainId, diamond]);

  // Subscribe to the per-(chainId, diamond) confirmed fulfillment cache with
  // infinite gcTime so confirmations are never evicted mid-session or across
  // tab remounts, and updates from any candidateKey re-render reactively.
  const confirmedQuery = useQuery<Set<string>>({
    queryKey: confirmedKey,
    queryFn: () => queryClient.getQueryData<Set<string>>(confirmedKey) ?? EMPTY_FULFILLED,
    enabled: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });

  const candidates = useMemo(
    () => (orders ?? []).filter((req) => !req.isCancelled && Boolean(req.decodedData)),
    [orders],
  );

  const candidateKey = useMemo(
    () =>
      candidates
        .map((req) => req.requisition.blueprintHash.toLowerCase())
        .sort()
        .join(","),
    [candidates],
  );

  const query = useQuery({
    queryKey: [queryKeys.base.tractor, "sowOrderFulfillment", chainId, diamond, candidateKey],
    queryFn: async ({ signal }) => {
      // Fulfillment is monotonic on-chain (orderToPintosLeft never resets once
      // maxUint256 or sub-minimum dust is reached). Merge freshly confirmed
      // hashes via a functional updater after awaiting RPC so overlapping or
      // cancelled reads can never overwrite newer confirmations.
      if (!publicClient || candidates.length === 0) {
        return queryClient.getQueryData<Set<string>>(confirmedKey) ?? EMPTY_FULFILLED;
      }
      const fresh = await fetchFulfilledSowOrderHashes(publicClient, candidates, signal);
      if (signal.aborted) {
        return queryClient.getQueryData<Set<string>>(confirmedKey) ?? EMPTY_FULFILLED;
      }
      return mergeConfirmedHashes(queryClient, confirmedKey, fresh);
    },
    enabled: Boolean(publicClient && candidates.length > 0),
    placeholderData: (previousData, previousQuery) => {
      const prevKey = previousQuery?.queryKey;
      if (Array.isArray(prevKey) && prevKey[2] === chainId && prevKey[3] === diamond) {
        return previousData;
      }
      return undefined;
    },
    ...defaultQuerySettingsQuote,
    staleTime: FULFILLMENT_STALE_TIME,
  });

  const confirmed = confirmedQuery.data;
  const fulfilledHashes = useMemo(() => {
    const data = query.data;
    if (!confirmed || confirmed.size === 0) {
      return data ?? EMPTY_FULFILLED;
    }
    if (!data || data.size === 0 || data === confirmed) {
      return confirmed;
    }
    let hasExtra = false;
    for (const hash of data) {
      if (!confirmed.has(hash)) {
        hasExtra = true;
        break;
      }
    }
    if (!hasExtra) {
      return confirmed;
    }
    const union = new Set(confirmed);
    for (const hash of data) {
      union.add(hash);
    }
    return union;
  }, [query.data, confirmed]);

  return {
    fulfilledHashes,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
}
