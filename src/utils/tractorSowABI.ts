import { sowBlueprintReferralV0ABI } from "@/constants/abi/SowBlueprintReferralV0ABI";
import { sowBlueprintv0ABI } from "@/constants/abi/SowBlueprintv0ABI";
import { sowTimestampABI, sowTimestampReferralABI } from "@/constants/abi/tractorOrderTypesABI";
import { sowReleaseABI } from "@/constants/abi/tractorReleaseABI";
import { toFunctionSelector } from "viem";

// The tuple is unchanged, but removing the v0 suffix changes the selector. The timestamp orders have the same
// tuple as well, except that their wait after Sunrise is in seconds.
export const sowCompatibleABI = [...sowBlueprintv0ABI, ...sowReleaseABI, ...sowTimestampABI] as const;
export const sowReferralCompatibleABI = [...sowBlueprintReferralV0ABI, ...sowTimestampReferralABI] as const;
export const SOW_RELEASE_SELECTOR = toFunctionSelector(sowReleaseABI[0]);
export const SOW_TIMESTAMP_SELECTOR = toFunctionSelector(sowTimestampABI[0]);
export const SOW_TIMESTAMP_REFERRAL_SELECTOR = toFunctionSelector(sowTimestampReferralABI[0]);

export function sowEntryPoint(explicitRelease: boolean) {
  return explicitRelease ? "sowBlueprint" : "sowBlueprintv0";
}
