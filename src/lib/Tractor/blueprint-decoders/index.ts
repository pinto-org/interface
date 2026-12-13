import {
  CONVERT_UP_BLUEPRINT_V0_SELECTOR,
  SOW_BLUEPRINT_REFERRAL_V0_SELECTOR,
  SOW_BLUEPRINT_V0_SELECTOR,
} from "@/constants/address";
import { SOW_RELEASE_SELECTOR } from "@/utils/tractorSowABI";
import { extractTractorBlueprintCall } from "../requisitions/tractor-requisition";
import { convertUpBlueprintDecoder } from "./convert-up-decoder";
import { genericBlueprintDecoder } from "./generic-decoder";
import { sowBlueprintDecoder } from "./sow-decoder";
import { sowBlueprintReferralDecoder } from "./sow-referral-decoder";

export interface BlueprintDecoder {
  selector: string;
  abi: readonly unknown[];
  functionName: string;
  decode: (callData: string) => DecodedBlueprintResult | null;
}

export interface DecodedBlueprintResult {
  type: "sow" | "convertUp" | "generic";
  functionName: string;
  params: any;
}

export const BLUEPRINT_REGISTRY: Record<string, BlueprintDecoder> = {
  [SOW_BLUEPRINT_V0_SELECTOR]: sowBlueprintDecoder,
  [SOW_RELEASE_SELECTOR]: sowBlueprintDecoder,
  [SOW_BLUEPRINT_REFERRAL_V0_SELECTOR]: sowBlueprintReferralDecoder,
  [CONVERT_UP_BLUEPRINT_V0_SELECTOR]: convertUpBlueprintDecoder,
} as const;

export function getBlueprintDecoder(selector: string): BlueprintDecoder | null {
  return BLUEPRINT_REGISTRY[selector.toLowerCase()] || null;
}

export function extractSelector(callData: string): string {
  return callData.slice(0, 10).toLowerCase();
}

export function decodeBlueprintCallData(callData: string): DecodedBlueprintResult | null {
  // First extract the actual blueprint call from the tractor wrapper
  const blueprintCall = extractTractorBlueprintCall(callData as `0x${string}`);

  if (!blueprintCall) {
    return null;
  }

  const selector = extractSelector(blueprintCall);
  const decoder = getBlueprintDecoder(selector);

  if (decoder) {
    return decoder.decode(blueprintCall);
  }

  // Unregistered/custom blueprint selectors fall back directly to the generic decoder
  // without invoking incompatible typed ABI decoders or spamming console.error.
  return genericBlueprintDecoder.decode(blueprintCall);
}

export type BlueprintType = "sow" | "convertUp" | "auto";
