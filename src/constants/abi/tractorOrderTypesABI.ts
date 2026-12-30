import { parseAbi } from "viem";

// Entry points of the order types without a generated ABI. The app creates only Mow, Plant and Harvest orders with these.

const OPERATOR_PARAMS =
  "struct OperatorParams { address[] whitelistedOperators; address tipAddress; int256 operatorTipAmount; }";

const SOW_TIMESTAMP_STRUCTS = [
  "struct SowAmounts { uint256 totalAmountToSow; uint256 minAmountToSowPerSeason; uint256 maxAmountToSowPerSeason; }",
  "struct SowParams { uint8[] sourceTokenIndices; SowAmounts sowAmounts; uint256 minTemp; uint256 maxPodlineLength; uint256 maxGrownStalkPerBdv; uint256 runSecondsAfterSunrise; uint256 slippageRatio; }",
  OPERATOR_PARAMS,
  "struct SowTimestampStruct { SowParams sowParams; OperatorParams opParams; }",
] as const;

export const sowTimestampABI = parseAbi([
  ...SOW_TIMESTAMP_STRUCTS,
  "function sowBlueprintTimestamp(SowTimestampStruct params) payable",
]);

export const sowTimestampReferralABI = parseAbi([
  ...SOW_TIMESTAMP_STRUCTS,
  "struct SowTimestampReferralStruct { SowTimestampStruct params; address referral; }",
  "function sowBlueprintTimestampReferral(SowTimestampReferralStruct params) payable",
]);

export const mowPlantHarvestABI = parseAbi([
  "struct FieldHarvestConfig { uint256 fieldId; uint256 minHarvestAmount; }",
  "struct MowPlantHarvestParams { uint256 minMowAmount; uint256 minTwaDeltaB; uint256 minPlantAmount; FieldHarvestConfig[] fieldHarvestConfigs; uint8[] sourceTokenIndices; uint256 maxGrownStalkPerBdv; uint256 slippageRatio; }",
  OPERATOR_PARAMS,
  "struct MowPlantHarvestOperatorParams { OperatorParams baseOpParams; int256 mowTipAmount; int256 plantTipAmount; int256 harvestTipAmount; }",
  "struct MowPlantHarvestStruct { MowPlantHarvestParams mowPlantHarvestParams; MowPlantHarvestOperatorParams opParams; }",
  "function mowPlantHarvestBlueprint(MowPlantHarvestStruct params) payable",
]);
