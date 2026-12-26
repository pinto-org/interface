import { SOW_BLUEPRINT_REFERRAL_V0_SELECTOR } from "@/constants/address";
import { sowReferralCompatibleABI } from "@/utils/tractorSowABI";
import { decodeFunctionData } from "viem";
import type { BlueprintDecoder, DecodedBlueprintResult } from "./index";

export const sowBlueprintReferralDecoder: BlueprintDecoder = {
  selector: SOW_BLUEPRINT_REFERRAL_V0_SELECTOR,
  abi: sowReferralCompatibleABI,
  functionName: "sowBlueprintReferral",
  decode: (callData: string): DecodedBlueprintResult | null => {
    try {
      const decoded = decodeFunctionData({
        abi: sowReferralCompatibleABI,
        data: callData as `0x${string}`,
      });

      if (
        (decoded.functionName === "sowBlueprintReferral" || decoded.functionName === "sowBlueprintTimestampReferral") &&
        decoded.args[0]
      ) {
        const referralStruct = decoded.args[0];

        if (typeof referralStruct === "object" && referralStruct !== null && "params" in referralStruct) {
          return {
            type: "sow",
            functionName: decoded.functionName,
            params: referralStruct.params,
          };
        }
      }
    } catch (error) {
      console.error("Error decoding sowBlueprintReferral:", error);
    }

    return null;
  },
};
