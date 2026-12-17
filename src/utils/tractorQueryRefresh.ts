import { queryKeys } from "@/state/queryKeys";
import type { QueryClient } from "@tanstack/react-query";
import { isProtocolSeasonQuery } from "./protocolSeasonRefresh";

export function refreshTractorOrders(client: QueryClient) {
  const queryKey = [queryKeys.base.tractor];
  // Cancel any in-flight Tractor reads started before confirmation (including
  // initial fetches on a new candidate key with placeholderData) so invalidation
  // always starts a fresh post-confirmation read instead of reusing a stale one.
  void client.cancelQueries({ queryKey });
  return client.invalidateQueries({
    // Tractor keys contain the base array as their first element. The flat
    // ["TRACTOR"] prefix does not match those order/progress/execution keys.
    queryKey,
    refetchType: "active",
  });
}

export function refreshAfterTractorExecution(client: QueryClient, chainId: number, diamond: string) {
  return Promise.all([
    refreshTractorOrders(client),
    client.invalidateQueries({
      predicate: (query) => isProtocolSeasonQuery(query.queryKey, chainId, diamond),
      refetchType: "active",
    }),
  ]);
}
