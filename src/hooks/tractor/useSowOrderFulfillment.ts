import { defaultQuerySettingsMedium } from "@/constants/query";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import type { TractorRequisitionEvent as RequisitionEvent, SowBlueprintData } from "@/lib/Tractor";
import { fetchFulfilledSowOrderHashes } from "@/lib/Tractor/sowOrder/sowFulfillment";
import { queryKeys } from "@/state/queryKeys";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useChainId, usePublicClient } from "wagmi";

const EMPTY_FULFILLED = new Set<string>();

export default function useSowOrderFulfillment(orders: readonly RequisitionEvent<SowBlueprintData>[] | undefined) {
  const chainId = useChainId();
  const publicClient = usePublicClient({ chainId });
  const diamond = useProtocolAddress();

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
    ...defaultQuerySettingsMedium,
  });

  return {
    fulfilledHashes: query.data ?? EMPTY_FULFILLED,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}
