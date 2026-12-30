import { diamondABI } from "@/constants/abi/diamondABI";
import { SILO_HELPERS_ADDRESS, TRACTOR_HELPERS_ADDRESS } from "@/constants/address";
import { MAIN_TOKEN } from "@/constants/tokens";
import { MOW_PLANT_HARVEST_BLUEPRINT } from "@/constants/tractorDeployments";
import type { useFarmerSilo } from "@/state/useFarmerSilo";
import { getChainConstant } from "@/utils/chain";
import { assertTractorDeploymentReady } from "@/utils/tractorDeployment";
import type { Address, PublicClient } from "viem";
import { type CreateTractorDataReturnType, encodeTractorAndOptimizeDeposits } from "../core";
import {
  type MowPlantHarvestOrder,
  type MowPlantHarvestTerms,
  decodeMowPlantHarvestOrder,
  encodeMowPlantHarvestCall,
  toMowPlantHarvestStruct,
} from "./order";
import { type TipSource, resolveTipSource } from "./tipSource";

export interface CreateMowPlantHarvestArgs {
  client: PublicClient;
  protocolAddress: Address;
  userAddress: Address;
  order: Omit<MowPlantHarvestOrder, "sourceTokenIndices">;
  tipSource: TipSource;
  farmerDeposits?: ReturnType<typeof useFarmerSilo>["deposits"];
}

export async function createMowPlantHarvestTractorData({
  client,
  protocolAddress,
  userAddress,
  order,
  tipSource,
  farmerDeposits,
}: CreateMowPlantHarvestArgs): Promise<CreateTractorDataReturnType & { terms: MowPlantHarvestTerms }> {
  const hasTractorHelpers = Boolean(import.meta.env.VITE_TRACTOR_HELPERS_ADDRESS);
  const hasSiloHelpers = Boolean(import.meta.env.VITE_SILO_HELPERS_ADDRESS);
  const [chainId, statuses] = await Promise.all([
    client.getChainId(),
    client.readContract({ address: protocolAddress, abi: diamondABI, functionName: "getWhitelistStatuses" }),
    assertTractorDeploymentReady(client, protocolAddress, {
      explicit: hasTractorHelpers && hasSiloHelpers,
      partial: hasTractorHelpers !== hasSiloHelpers,
      blueprint: MOW_PLANT_HARVEST_BLUEPRINT,
      silo: SILO_HELPERS_ADDRESS,
      tractor: TRACTOR_HELPERS_ADDRESS,
    }),
  ]);

  const sourceTokenIndices = resolveTipSource(tipSource, statuses, getChainConstant(chainId, MAIN_TOKEN).address);
  const rawCall = encodeMowPlantHarvestCall(toMowPlantHarvestStruct({ ...order, sourceTokenIndices }));

  const { data, depositOptimizationCalls } = await encodeTractorAndOptimizeDeposits(
    { client, protocolAddress, farmerAddress: userAddress },
    { target: MOW_PLANT_HARVEST_BLUEPRINT, callData: rawCall, clipboard: "0x0000" },
    farmerDeposits,
  );

  // The review step shows what was encoded, never what was typed.
  const terms = decodeMowPlantHarvestOrder(data);
  if (!terms) throw new Error("The order could not be read back");

  return { data, operatorPasteInstrs: [], rawCall, depositOptimizationCalls, terms };
}
