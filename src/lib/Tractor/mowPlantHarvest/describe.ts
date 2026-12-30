import { zeroAddress } from "viem";
import { formatExactAmount } from "./amounts";
import {
  MOW_PLANT_HARVEST_DECIMALS as DECIMALS,
  type MowPlantHarvestTerms,
  PINTO_FIELD_ID,
  TIP_SOURCE_LOWEST_PRICE,
  TIP_SOURCE_LOWEST_SEEDS,
  mowPlantHarvestCosts,
} from "./order";

const SEASONS_PER_DAY = 24n;

/** MAX_PLOTS_TO_HARVEST and MAX_PLOTS_TO_SCAN of the contract. Above them it only harvests Plots an Operator lists. */
export const MAX_HARVESTABLE_PLOTS = 50;
export const MAX_PLOTS = 500;
export const MANY_PLOTS_NOTE = `With more than ${MAX_HARVESTABLE_PLOTS} harvestable Plots, or more than ${MAX_PLOTS} Plots in all, a run can leave out some or all of them. Harvest them yourself in that case.`;

const pinto = (value: bigint) => `${formatExactAmount(value, DECIMALS.pinto)} PINTO`;

export type MowPlantHarvestActionId = "mow" | "plant" | "harvest";

export interface MowPlantHarvestActionText {
  id: MowPlantHarvestActionId;
  title: string;
  condition: string;
  result: string;
  cost: string;
}

export interface MowPlantHarvestText {
  actions: MowPlantHarvestActionText[];
  /** Names the actions that this order never starts. */
  excluded?: string;
  tips: string[];
  runs: string[];
}

const joinWords = (words: string[], word: "and" | "or" = "and") =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} ${word} ${words[words.length - 1]}`;

/** Which Deposits pay the tips. The first source decides whether harvested and planted Pinto can be used. */
function describeTipSource(terms: MowPlantHarvestTerms, tokenName: (index: number) => string): string[] {
  const [first, ...rest] = terms.sourceTokenIndices;
  const proceeds = [terms.harvests.length ? "harvested Pinto" : "", terms.plant ? "planted Pinto" : ""].filter(Boolean);

  if (first === TIP_SOURCE_LOWEST_SEEDS || first === TIP_SOURCE_LOWEST_PRICE) {
    const quality = first === TIP_SOURCE_LOWEST_SEEDS ? "the least Seeds" : "the best price";
    return [
      `Tips come from your Deposits of the token with ${quality} at the time of the run, then from the next one if it is not enough.`,
      ...(proceeds.length
        ? [
            `If that token is PINTO, the ${joinWords(proceeds)} of the same run ${proceeds.length > 1 ? "are" : "is"} used first.`,
          ]
        : []),
    ];
  }

  const names = [first, ...rest].map(tokenName);
  const deposits = names.map((name) => `your ${name} Deposits`);
  const order = first === 0 ? [...proceeds.map((name) => `the ${name} of the same run`), ...deposits] : deposits;
  const sentence = `Tips come from ${order.join(", then from ")}.`;
  if (first === 0 || rest.includes(0) || !terms.harvests.length) return [sentence];
  return [sentence, "Harvested Pinto is not used for tips. All of it is Deposited."];
}

const usesLP = (indices: readonly number[]) => indices.some((index) => index !== 0);

function describeHarvest(terms: MowPlantHarvestTerms) {
  const conditions = terms.harvests.map(({ fieldId, minPods }) => {
    const field = fieldId === PINTO_FIELD_ID ? "" : ` in Field ${fieldId}`;
    return minPods === 0n
      ? `you have any harvestable Pods${field}`
      : `you have at least ${formatExactAmount(minPods, DECIMALS.pods)} harvestable Pods${field}`;
  });
  return `When ${joinWords(conditions, "or")}.`;
}

/**
 * The whole order in words. Every number comes from the signed data, so the text cannot show something other than what
 * the contract will do.
 */
export function describeMowPlantHarvest(
  terms: MowPlantHarvestTerms,
  tokenName: (index: number) => string,
): MowPlantHarvestText {
  const { mow, plant, harvests, tips } = terms;
  const costs = mowPlantHarvestCosts(terms);
  const alsoMows = " Your Grown Stalk is Mown in the same run.";
  const costWithMow = (total: bigint, tip: bigint, action: string) =>
    tips.mow === 0n
      ? pinto(total)
      : `${pinto(total)} (${pinto(tips.mow)} for the Mow and ${pinto(tip)} for the ${action})`;

  const actions: MowPlantHarvestActionText[] = [];
  if (mow) {
    actions.push({
      id: "mow",
      title: "Mow",
      condition: `When your Grown Stalk is more than ${formatExactAmount(mow.minGrownStalk, DECIMALS.stalk)}, the average ΔP of the current Season is above ${formatExactAmount(mow.minDeltaP, DECIMALS.deltaP)}, and at least 55 minutes of the Season have passed.`,
      result: "Mows all your Grown Stalk just before the next Season.",
      cost: pinto(tips.mow),
    });
  }
  if (plant && costs.plant !== undefined) {
    actions.push({
      id: "plant",
      title: "Plant",
      condition:
        plant.minEarnedPinto === 0n
          ? "When you have any Earned Pinto."
          : `When your Earned Pinto is at least ${formatExactAmount(plant.minEarnedPinto, DECIMALS.pinto)}.`,
      result: `Plants all your Earned Pinto as a Deposit in the Silo.${alsoMows}`,
      cost: costWithMow(costs.plant, tips.plant, "Plant"),
    });
  }
  if (harvests.length && costs.harvest !== undefined) {
    actions.push({
      id: "harvest",
      title: "Harvest",
      condition: describeHarvest(terms),
      result: `Harvests your harvestable Pods and Deposits the Pinto in the Silo. It is not sent to your wallet.${alsoMows} ${MANY_PLOTS_NOTE}`,
      cost: costWithMow(costs.harvest, tips.harvest, "Harvest"),
    });
  }

  const runs = ["The order runs at most once per Season, which is about once an hour."];
  if (costs.plantAndHarvest !== undefined) {
    runs.push(`When Plant and Harvest are both due, they share one run that costs ${pinto(costs.plantAndHarvest)}.`);
  }
  runs.push(
    `Tips are at most ${pinto(costs.highest)} per run and at most ${pinto(costs.highest * SEASONS_PER_DAY)} per day.`,
  );
  runs.push("If none of the conditions is met or the tip cannot be paid, nothing happens and you pay nothing.");

  const tipLines = [...describeTipSource(terms, tokenName)];
  tipLines.push(
    `Paying from a Deposit gives up its Stalk. Deposits with the least Grown Stalk are used first, and only those with at most ${formatExactAmount(terms.maxGrownStalkPerPdv, DECIMALS.grownStalkPerPdv)} Grown Stalk per PDV.`,
  );
  if (usesLP(terms.sourceTokenIndices)) {
    // The form takes a percentage: 1% is a ratio of 0.01, so a percentage has two decimals fewer.
    const percent = formatExactAmount(terms.slippageRatio, DECIMALS.slippageRatio - 2);
    tipLines.push(
      `LP tokens are exchanged for PINTO to pay a tip, which also costs the fee of the pool. This only happens while the pool price is within ${percent}% of its recent average.`,
    );
  }
  const operators = terms.whitelistedOperators.length;
  tipLines.push(
    terms.tipAddress === zeroAddress
      ? "Tips go to the Operator who runs the order."
      : `Tips go to ${terms.tipAddress}, not to the Operator who runs the order.`,
  );
  if (operators) tipLines.push(`Only these Operators can run it: ${terms.whitelistedOperators.join(", ")}.`);

  return { actions, excluded: describeExcluded(terms), tips: tipLines, runs };
}

/** A Mow comes with every Plant and Harvest, also when it is not an action of its own. */
function describeExcluded({ mow, plant, harvests, tips }: MowPlantHarvestTerms): string | undefined {
  const excluded = [mow ? "" : "Mow", plant ? "" : "Plant", harvests.length ? "" : "Harvest"].filter(Boolean);
  if (!excluded.length) return undefined;
  const mowNote = mow ? "" : ` A Plant or Harvest still Mows first${tips.mow === 0n ? ", at no extra cost" : ""}.`;
  return `This order never starts a ${joinWords(excluded, "or")} on its own.${mowNote}`;
}
