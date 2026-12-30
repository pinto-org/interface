import type { MowPlantHarvestFormValues } from "@/components/Tractor/form/schema/mowPlantHarvest.schema";
import { readMowPlantHarvestForm } from "@/components/Tractor/form/schema/mowPlantHarvest.schema";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { type Blueprint, createBlueprintFromBlock } from "@/lib/Tractor";
import { type MowPlantHarvestTerms, createMowPlantHarvestTractorData } from "@/lib/Tractor/mowPlantHarvest";
import type { useFarmerSilo } from "@/state/useFarmerSilo";
import { useCallback, useState } from "react";
import { maxUint256 } from "viem";
import { useAccount, usePublicClient } from "wagmi";

export interface PreparedMowPlantHarvestOrder {
  blueprint: Blueprint;
  /** Read back from the encoded order. */
  terms: MowPlantHarvestTerms;
  depositOptimizationCalls: `0x${string}`[];
}

/** Encodes the form into an order that is ready for review and signature. */
export function useCreateMowPlantHarvestOrder() {
  const client = usePublicClient();
  const { address } = useAccount();
  const protocolAddress = useProtocolAddress();
  const [isLoading, setIsLoading] = useState(false);

  const createOrder = useCallback(
    async (
      values: MowPlantHarvestFormValues,
      farmerDeposits?: ReturnType<typeof useFarmerSilo>["deposits"],
    ): Promise<PreparedMowPlantHarvestOrder> => {
      if (!client || !address) throw new Error("Connect your wallet first");
      const { order } = readMowPlantHarvestForm(values);
      if (!order) throw new Error("Some entries are not valid");

      setIsLoading(true);
      try {
        const [tractorData, block] = await Promise.all([
          createMowPlantHarvestTractorData({
            client,
            protocolAddress,
            userAddress: address,
            order,
            tipSource: values.tipSource,
            farmerDeposits,
          }),
          client.getBlock({ blockTag: "latest" }),
        ]);
        return {
          terms: tractorData.terms,
          depositOptimizationCalls: tractorData.depositOptimizationCalls ?? [],
          blueprint: createBlueprintFromBlock({
            block,
            publisher: address,
            data: tractorData.data,
            operatorPasteInstrs: tractorData.operatorPasteInstrs,
            maxNonce: maxUint256,
          }),
        };
      } finally {
        setIsLoading(false);
      }
    },
    [client, address, protocolAddress],
  );

  return { createOrder, isLoading } as const;
}
