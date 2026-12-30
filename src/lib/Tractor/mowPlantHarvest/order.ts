import { mowPlantHarvestABI } from "@/constants/abi/tractorOrderTypesABI";
import { PINTO } from "@/constants/tokens";
import {
  type Address,
  type ContractFunctionArgs,
  type Hex,
  decodeFunctionData,
  encodeFunctionData,
  maxInt256,
  maxUint256,
  zeroAddress,
} from "viem";
import { GROWN_STALK_PER_PDV_DECIMALS } from "../convertUp/grownStalkLimit";
import { decodeEncodedTractorDataToAdvancedPipeCalls } from "../core";
import { TRACTOR_TOKEN_STRATEGY_INDICIES } from "../core/constants";
import { isMowPlantHarvestBlueprint } from "../events/mow-plant-harvest";

export const MOW_PLANT_HARVEST_DECIMALS = {
  stalk: 16,
  pinto: PINTO.decimals,
  pods: 6,
  deltaP: 6,
  grownStalkPerPdv: GROWN_STALK_PER_PDV_DECIMALS,
  /** 1e18 = 100%. */
  slippageRatio: 18,
} as const;

/** The Field of Pinto. Other Fields have no harvestable Pods. */
export const PINTO_FIELD_ID = 0n;

/** Special values for the first source token, as defined by the SiloHelpers that this order type uses. */
export const TIP_SOURCE_LOWEST_SEEDS = TRACTOR_TOKEN_STRATEGY_INDICIES.LOWEST_SEEDS;
export const TIP_SOURCE_LOWEST_PRICE = TRACTOR_TOKEN_STRATEGY_INDICIES.LOWEST_PRICE;

/** The limits, tips and tip source of a new order. An action that is left out can never start a run. */
export interface MowPlantHarvestOrder {
  mow?: { minGrownStalk: bigint; minDeltaP: bigint; tip: bigint };
  plant?: { minEarnedPinto: bigint; tip: bigint };
  harvest?: { minPods: bigint; tip: bigint };
  sourceTokenIndices: number[];
  maxGrownStalkPerPdv: bigint;
  slippageRatio: bigint;
}

export type MowPlantHarvestStruct = ContractFunctionArgs<
  typeof mowPlantHarvestABI,
  "payable",
  "mowPlantHarvestBlueprint"
>[0];

/** What a signed order does, read back from its data. */
export interface MowPlantHarvestTerms {
  /** Undefined when the signed thresholds can never be met. */
  mow?: { minGrownStalk: bigint; minDeltaP: bigint };
  plant?: { minEarnedPinto: bigint };
  harvests: { fieldId: bigint; minPods: bigint }[];
  tips: { mow: bigint; plant: bigint; harvest: bigint };
  sourceTokenIndices: readonly number[];
  maxGrownStalkPerPdv: bigint;
  slippageRatio: bigint;
  whitelistedOperators: readonly Address[];
  tipAddress: Address;
}

function assertOrder(order: MowPlantHarvestOrder) {
  const { mow, plant, harvest } = order;
  if (!mow && !plant && !harvest) throw new Error("Choose at least one action");

  const minimums = [
    mow?.minGrownStalk,
    mow?.minDeltaP,
    plant?.minEarnedPinto,
    harvest?.minPods,
    order.maxGrownStalkPerPdv,
    order.slippageRatio,
  ];
  // maxUint256 means "never" to this order type, so it cannot be a chosen minimum.
  if (minimums.some((value) => value !== undefined && (value < 0n || value >= maxUint256))) {
    throw new Error("Order limits are out of range");
  }
  // The average ΔP is a signed number on chain, so nothing is above the largest signed number.
  if (mow && mow.minDeltaP >= maxInt256) throw new Error("Order limits are out of range");
  // A negative tip would make the operator pay the user, and no operator would run the order.
  const tips = [mow?.tip, plant?.tip, harvest?.tip];
  if (tips.some((value) => value !== undefined && (value < 0n || value > maxInt256 / 4n))) {
    throw new Error("Tips are out of range");
  }
  if (order.slippageRatio > 10n ** 18n) throw new Error("Slippage is above 100%");
  if (!order.sourceTokenIndices.length) throw new Error("Choose a source for the tips");
  if (order.sourceTokenIndices.some((index) => !Number.isInteger(index) || index < 0 || index > 255)) {
    throw new Error("Tip source is out of range");
  }
}

/** The contract starts any action whose minimum is met, so actions that were not chosen get one that never is. */
export function toMowPlantHarvestStruct(order: MowPlantHarvestOrder): MowPlantHarvestStruct {
  assertOrder(order);
  const { mow, plant, harvest } = order;
  return {
    mowPlantHarvestParams: {
      minMowAmount: mow ? mow.minGrownStalk : maxUint256,
      minTwaDeltaB: mow ? mow.minDeltaP : maxUint256,
      minPlantAmount: plant ? plant.minEarnedPinto : maxUint256,
      fieldHarvestConfigs: harvest ? [{ fieldId: PINTO_FIELD_ID, minHarvestAmount: harvest.minPods }] : [],
      sourceTokenIndices: order.sourceTokenIndices,
      maxGrownStalkPerBdv: order.maxGrownStalkPerPdv,
      slippageRatio: order.slippageRatio,
    },
    opParams: {
      // The contract does not use operatorTipAmount. It pays the three tips below.
      baseOpParams: { whitelistedOperators: [], tipAddress: zeroAddress, operatorTipAmount: 0n },
      // Every Plant and Harvest also Mows and pays this tip, so it must be 0 when Mow was not chosen.
      mowTipAmount: mow ? mow.tip : 0n,
      plantTipAmount: plant ? plant.tip : 0n,
      harvestTipAmount: harvest ? harvest.tip : 0n,
    },
  };
}

export const encodeMowPlantHarvestCall = (struct: MowPlantHarvestStruct): Hex =>
  encodeFunctionData({ abi: mowPlantHarvestABI, functionName: "mowPlantHarvestBlueprint", args: [struct] });

function readTerms({ mowPlantHarvestParams: params, opParams }: MowPlantHarvestStruct): MowPlantHarvestTerms {
  const canMow = params.minMowAmount < maxUint256 && params.minTwaDeltaB < maxInt256;
  // The contract merges entries for the same Field and keeps the highest minimum.
  const harvestMinimums = new Map<bigint, bigint>();
  for (const { fieldId, minHarvestAmount } of params.fieldHarvestConfigs) {
    const current = harvestMinimums.get(fieldId);
    if (current === undefined || minHarvestAmount > current) harvestMinimums.set(fieldId, minHarvestAmount);
  }
  return {
    mow: canMow ? { minGrownStalk: params.minMowAmount, minDeltaP: params.minTwaDeltaB } : undefined,
    plant: params.minPlantAmount < maxUint256 ? { minEarnedPinto: params.minPlantAmount } : undefined,
    harvests: Array.from(harvestMinimums, ([fieldId, minPods]) => ({ fieldId, minPods })).filter(
      ({ minPods }) => minPods < maxUint256,
    ),
    tips: { mow: opParams.mowTipAmount, plant: opParams.plantTipAmount, harvest: opParams.harvestTipAmount },
    sourceTokenIndices: params.sourceTokenIndices,
    maxGrownStalkPerPdv: params.maxGrownStalkPerBdv,
    slippageRatio: params.slippageRatio,
    whitelistedOperators: opParams.baseOpParams.whitelistedOperators,
    tipAddress: opParams.baseOpParams.tipAddress,
  };
}

/** Reads the terms from signed order data. Null for anything but a single plain call to the live contract. */
export function decodeMowPlantHarvestOrder(
  data: Hex,
  operatorPasteInstrs: readonly Hex[] = [],
): MowPlantHarvestTerms | null {
  if (!isMowPlantHarvestBlueprint({ data, operatorPasteInstrs })) return null;
  const call = decodeEncodedTractorDataToAdvancedPipeCalls(data)?.[0];
  if (!call) return null;
  return readTerms(decodeFunctionData({ abi: mowPlantHarvestABI, data: call.callData }).args[0]);
}

/** What one run pays, depending on the actions that are due. Plant and Harvest always include a Mow. */
export function mowPlantHarvestCosts({ mow, plant, harvests, tips }: MowPlantHarvestTerms) {
  const canHarvest = harvests.length > 0;
  const costs = {
    mow: mow ? tips.mow : undefined,
    plant: plant ? tips.mow + tips.plant : undefined,
    harvest: canHarvest ? tips.mow + tips.harvest : undefined,
    plantAndHarvest: plant && canHarvest ? tips.mow + tips.plant + tips.harvest : undefined,
  };
  const possible = Object.values(costs).filter((cost): cost is bigint => cost !== undefined);
  const highest = possible.reduce((max, cost) => (cost > max ? cost : max), possible[0] ?? 0n);
  return { ...costs, highest };
}
