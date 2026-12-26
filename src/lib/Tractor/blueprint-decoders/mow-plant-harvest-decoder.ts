import { mowPlantHarvestABI } from "@/constants/abi/tractorOrderTypesABI";
import { decodeFunctionData, toFunctionSelector } from "viem";
import type { BlueprintDecoder, DecodedBlueprintResult } from "./index";

export const mowPlantHarvestBlueprintDecoder: BlueprintDecoder = {
  selector: toFunctionSelector(mowPlantHarvestABI[0]),
  abi: mowPlantHarvestABI,
  functionName: "mowPlantHarvestBlueprint",
  decode: (callData: string): DecodedBlueprintResult | null => {
    try {
      const decoded = decodeFunctionData({
        abi: mowPlantHarvestABI,
        data: callData as `0x${string}`,
      });

      return {
        type: "mowPlantHarvest",
        functionName: decoded.functionName,
        params: decoded.args[0],
      };
    } catch (error) {
      console.error("Error decoding mowPlantHarvestBlueprint:", error);
    }

    return null;
  },
};
