import { defaultQuerySettingsQuote } from "@/constants/query";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import type { TractorRequisitionEvent as RequisitionEvent, SowBlueprintData } from "@/lib/Tractor";
import { fetchFulfilledSowOrderHashes } from "@/lib/Tractor/sowOrder/sowFulfillment";
import { queryKeys } from "@/state/queryKeys";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef } from "react";
import { useChainId, usePublicClient } from "wagmi";

const EMPTY_FULFILLED = new Set<string>();
const FULFILLMENT_STALE_TIME = 30_000;

export default function useSowOrderFulfillment(orders: readonly RequisitionEvent<SowBlueprintData>[] | undefined) {
  const chainId = useChainId();
  const publicClient = usePublicClient({ chainId });
  const diamond = useProtocolAddress();
  const scopeKey = `${chainId}:${diamond.toLowerCase()}`;

  // Fulfillment is monotonic on-chain (orderToPintosLeft never resets once
  // maxUint256 or sub-minimum dust is reached). Retaining confirmed fulfilled
  // hashes per (chainId, diamond) prevents transient RPC failures or older
  // cached candidate keys from resurrecting an already-fulfilled order.
  const confirmedByScopeRef = useRef<Map<string, Set<string>>>(new Map());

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
    queryFn: async () => {
      if (!publicClient || candidates.length === 0) return EMPTY_FULFILLED;
      return fetchFulfilledSowOrderHashes(publicClient, candidates);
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

  const fulfilledHashes = useMemo(() => {
    const existing = confirmedByScopeRef.current.get(scopeKey);
    const incoming = query.data;
    if (!incoming || incoming.size === 0) {
      return existing ?? EMPTY_FULFILLED;
    }

    let changed = !existing;
    const next = new Set(existing);
    for (const hash of incoming) {
      if (!next.has(hash)) {
        next.add(hash);
        changed = true;
      }
    }

    if (!changed && existing) {
      return existing;
    }

    confirmedByScopeRef.current.set(scopeKey, next);
    return next;
  }, [scopeKey, query.data]);

  return {
    fulfilledHashes,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
}
