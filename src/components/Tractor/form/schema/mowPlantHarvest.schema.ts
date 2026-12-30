import {
  MOW_PLANT_HARVEST_DECIMALS as DECIMALS,
  type MowPlantHarvestOrder,
  type TipSource,
  formatExactAmount,
  parseExactAmount,
  tipSourceUsesLP,
} from "@/lib/Tractor/mowPlantHarvest";
import { isAddress } from "viem";
import { z } from "zod";

/** Amounts stay as typed. They are read once, exactly, and an amount that cannot be read exactly is an error. */
export const mowPlantHarvestFormFields = z.object({
  mow: z.boolean(),
  minGrownStalk: z.string(),
  minDeltaP: z.string(),
  mowTip: z.string(),
  plant: z.boolean(),
  minEarnedPinto: z.string(),
  plantTip: z.string(),
  harvest: z.boolean(),
  minPods: z.string(),
  harvestTip: z.string(),
  tipSource: z.custom<TipSource>(
    (value) =>
      typeof value === "string" &&
      (["PINTO", "PINTO_THEN_LP", "LEAST_SEEDS", "BEST_PRICE"].includes(value) || isAddress(value)),
    "Choose a source for the tips",
  ),
  maxGrownStalkPerPdv: z.string(),
  /** Percent. */
  slippage: z.string(),
});

export type MowPlantHarvestFormValues = z.infer<typeof mowPlantHarvestFormFields>;
export type MowPlantHarvestAmountField = {
  [K in keyof MowPlantHarvestFormValues]: K extends "tipSource"
    ? never
    : MowPlantHarvestFormValues[K] extends string
      ? K
      : never;
}[keyof MowPlantHarvestFormValues];

export const DEFAULT_SLIPPAGE = "1";
export const DEFAULT_MAX_GROWN_STALK_PER_PDV = "100";
/** The pool price can be moved by others. A wide limit would let a tip use up far more LP tokens than it is worth. */
const MAX_SLIPPAGE_PERCENT = 5n;
/** Stems and Grown Stalk are far smaller. The same ceiling applies to Convert Up orders. */
const MAX_GROWN_STALK_PER_PDV = 100_000n;
/** 0.01, about what a new Deposit grows in half a day. */
const MIN_GROWN_STALK_LIMIT = 10n ** BigInt(DECIMALS.grownStalkPerPdv - 2);

export const defaultMowPlantHarvestValues: MowPlantHarvestFormValues = {
  mow: false,
  minGrownStalk: "",
  minDeltaP: "0",
  mowTip: "",
  plant: false,
  minEarnedPinto: "",
  plantTip: "",
  harvest: false,
  minPods: "",
  harvestTip: "",
  tipSource: "PINTO",
  maxGrownStalkPerPdv: DEFAULT_MAX_GROWN_STALK_PER_PDV,
  slippage: DEFAULT_SLIPPAGE,
};

export type MowPlantHarvestFormErrors = Partial<Record<keyof MowPlantHarvestFormValues, string>>;

type ReadResult = {
  /** Undefined while anything is missing or invalid. */
  order?: Omit<MowPlantHarvestOrder, "sourceTokenIndices">;
  /** The tips that could be read, also when another field is still invalid. */
  tips: { mow: bigint; plant: bigint; harvest: bigint };
  errors: MowPlantHarvestFormErrors;
};

const pinto = (value: bigint) => `${formatExactAmount(value, DECIMALS.pinto)} PINTO`;

/** The only place that turns the form into the numbers of an order. Validation and encoding both use it. */
export function readMowPlantHarvestForm(values: MowPlantHarvestFormValues): ReadResult {
  const errors: MowPlantHarvestFormErrors = {};
  const read = (field: MowPlantHarvestAmountField, decimals: number) => {
    const parsed = parseExactAmount(values[field], decimals);
    if (parsed.error !== undefined) errors[field] = parsed.error;
    return parsed.value;
  };

  const minGrownStalk = values.mow ? read("minGrownStalk", DECIMALS.stalk) : undefined;
  const minDeltaP = values.mow ? read("minDeltaP", DECIMALS.deltaP) : undefined;
  const mowTip = values.mow ? read("mowTip", DECIMALS.pinto) : 0n;
  const minEarnedPinto = values.plant ? read("minEarnedPinto", DECIMALS.pinto) : undefined;
  const plantTip = values.plant ? read("plantTip", DECIMALS.pinto) : 0n;
  const minPods = values.harvest ? read("minPods", DECIMALS.pods) : undefined;
  const harvestTip = values.harvest ? read("harvestTip", DECIMALS.pinto) : 0n;
  const maxGrownStalkPerPdv = read("maxGrownStalkPerPdv", DECIMALS.grownStalkPerPdv);
  // Without LP tokens the contract does not use the slippage, so a hidden entry must not block the form.
  const slippageRatio = tipSourceUsesLP(values.tipSource)
    ? read("slippage", DECIMALS.slippageRatio - 2)
    : parseExactAmount(DEFAULT_SLIPPAGE, DECIMALS.slippageRatio - 2).value;

  if (!values.mow && !values.plant && !values.harvest) errors.mow = "Choose at least one action";

  // The contract Mows, for a tip, as soon as there is more Grown Stalk than the minimum. That is every Season for 0.
  if (minGrownStalk === 0n) errors.minGrownStalk = "Enter more than 0, or you may pay a tip every Season";
  if (mowTip === 0n && values.mow) errors.mowTip = "Enter more than 0. Operators run orders for their tip";

  const checkRun = (
    minimum: bigint | undefined,
    tip: bigint | undefined,
    minimumField: "minEarnedPinto" | "minPods",
    tipField: "plantTip" | "harvestTip",
    action: string,
  ) => {
    if (tip === undefined || mowTip === undefined) return;
    const cost = mowTip + tip;
    if (cost === 0n) errors[tipField] = "Enter more than 0. Operators run orders for their tip";
    if (minimum !== undefined && minimum <= cost) {
      errors[minimumField] = `Enter more than ${pinto(cost)}, the tip for one ${action}`;
    }
  };
  if (values.plant) checkRun(minEarnedPinto, plantTip, "minEarnedPinto", "plantTip", "Plant");
  if (values.harvest) checkRun(minPods, harvestTip, "minPods", "harvestTip", "Harvest");

  if (maxGrownStalkPerPdv !== undefined && maxGrownStalkPerPdv < MIN_GROWN_STALK_LIMIT) {
    errors.maxGrownStalkPerPdv = "Enter at least 0.01, or no Deposit can pay a tip";
  }
  if (
    maxGrownStalkPerPdv !== undefined &&
    maxGrownStalkPerPdv >= MAX_GROWN_STALK_PER_PDV * 10n ** BigInt(DECIMALS.grownStalkPerPdv)
  ) {
    errors.maxGrownStalkPerPdv = "Enter less than 100,000";
  }
  if (slippageRatio === 0n) errors.slippage = "Enter more than 0";
  if (slippageRatio !== undefined && slippageRatio > MAX_SLIPPAGE_PERCENT * 10n ** BigInt(DECIMALS.slippageRatio - 2)) {
    errors.slippage = `Enter at most ${MAX_SLIPPAGE_PERCENT}`;
  }

  const tips = { mow: mowTip ?? 0n, plant: plantTip ?? 0n, harvest: harvestTip ?? 0n };
  if (Object.keys(errors).length || maxGrownStalkPerPdv === undefined || slippageRatio === undefined) {
    return { tips, errors };
  }
  return {
    tips,
    errors,
    order: {
      mow:
        minGrownStalk !== undefined && minDeltaP !== undefined
          ? { minGrownStalk, minDeltaP, tip: tips.mow }
          : undefined,
      plant: minEarnedPinto !== undefined ? { minEarnedPinto, tip: tips.plant } : undefined,
      harvest: minPods !== undefined ? { minPods, tip: tips.harvest } : undefined,
      maxGrownStalkPerPdv,
      slippageRatio,
    },
  };
}

export const mowPlantHarvestSchema = mowPlantHarvestFormFields.superRefine((values, ctx) => {
  for (const [field, message] of Object.entries(readMowPlantHarvestForm(values).errors)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: [field] });
  }
});

const roundUp = (value: number, digits: number) => (Math.ceil(value * 10 ** digits) / 10 ** digits).toFixed(digits);

/**
 * Starting values. Each action pays what Operators earn per run today. A Plant or Harvest waits until its tips are at
 * most about 5% of what it brings in, and a Mow until it adds about 1% to the Stalk of the user.
 */
export function suggestMowPlantHarvestAmounts(averageTip: number, stalk: number) {
  const tip = roundUp(Math.max(averageTip, 0.01), 2);
  const minimum = String(Math.ceil(Number(tip) * 2 * 20));
  const share = stalk / 100;
  return {
    mowTip: tip,
    plantTip: tip,
    harvestTip: tip,
    minEarnedPinto: minimum,
    minPods: minimum,
    minGrownStalk: share >= 0.01 ? String(Number(share.toPrecision(2))) : "",
  };
}
