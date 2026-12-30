import { defaultQuerySettingsMedium } from "@/constants/query";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { loadMowPlantHarvestOrders } from "@/lib/Tractor/mowPlantHarvest";
import { queryKeys } from "@/state/queryKeys";
import type { HashString } from "@/utils/types.generic";
import { useQuery } from "@tanstack/react-query";
import { useChainId, usePublicClient } from "wagmi";

/** The open Mow, Plant and Harvest orders of a publisher. */
export function useMowPlantHarvestOrders(publisher: HashString | undefined, enabled = true) {
  const client = usePublicClient();
  const chainId = useChainId();
  const diamond = useProtocolAddress();
  return useQuery({
    queryKey: queryKeys.tractor.mowPlantHarvestOrders(publisher, chainId, diamond),
    queryFn: async () => {
      if (!publisher || !client) throw new Error("Missing publisher or client");
      return loadMowPlantHarvestOrders(client, diamond, publisher);
    },
    enabled: !!publisher && !!client && enabled,
    ...defaultQuerySettingsMedium,
  });
}
