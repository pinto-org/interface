import { Clipboard } from "@/classes/Clipboard";
import { diamondABI } from "@/constants/abi/diamondABI";
import type { AdvancedFarmCall } from "@/utils/types";
import { type Address, type Hex, decodeFunctionResult, encodeFunctionData } from "viem";
import type { ConvertResultStruct } from "./SiloConvert";
import type { SiloConvertType } from "./strategies/core/types";
import { decodeConvertResults } from "./utils";

export type SettledConvertResult<T> = ConvertResultStruct<T> & {
  oneSeasonBdv: T;
  twoSeasonBdv: T;
  grownStalk: T;
};

/**
 * Both convert and pipelineConvert can return only the carried Deposit. PI-18
 * deposits any additional principal at the target's Stem tip. Measure changes
 * there inside the same eth_call, including when a Deposit already exists.
 * The workflow submitted to the wallet must never include these reads.
 */
export function buildConvertPreview(
  steps: readonly AdvancedFarmCall[],
  convertIndexes: readonly number[],
  account: Address,
  target: Address,
) {
  const readTipDeposit = {
    callData: encodeFunctionData({ abi: diamondABI, functionName: "getDeposit", args: [account, target, 0n] }),
    clipboard: Clipboard.encodeSlot(0, 0, 2),
  };
  const calls: AdvancedFarmCall[] = [
    {
      callData: encodeFunctionData({ abi: diamondABI, functionName: "stemTipForToken", args: [target] }),
      clipboard: Clipboard.encode([]),
    },
    {
      callData: encodeFunctionData({ abi: diamondABI, functionName: "getGerminatingStem", args: [target] }),
      clipboard: Clipboard.encode([]),
    },
    readTipDeposit,
  ];
  const indexes: number[] = [];
  for (const [i, step] of steps.entries()) {
    // Nested Pipeline clipboards keep their indexes. A future strategy using
    // references between outer Farm calls would need those references remapped.
    if (step.clipboard !== "0x" && !step.clipboard.startsWith("0x00")) {
      throw new Error("Unsupported cross-call clipboard in Convert preview");
    }
    calls.push(step);
    if (i === convertIndexes[indexes.length]) {
      indexes.push(calls.length - 1);
      calls.push(readTipDeposit);
    }
  }
  if (indexes.length !== convertIndexes.length || !indexes.length) throw new Error("Invalid Convert indexes");
  return { calls, indexes };
}

const readDeposit = (data: Hex) => decodeFunctionResult({ abi: diamondABI, functionName: "getDeposit", data });

export function decodeConvertPreview(
  data: readonly Hex[],
  indexes: readonly number[],
  type: SiloConvertType,
): SettledConvertResult<bigint>[] {
  const tip = decodeFunctionResult({ abi: diamondABI, functionName: "stemTipForToken", data: data[0] });
  const germinatingStem = decodeFunctionResult({ abi: diamondABI, functionName: "getGerminatingStem", data: data[1] });
  let [previousAmount, previousBdv] = readDeposit(data[2]);
  const results = decodeConvertResults(
    indexes.map((i) => data[i]),
    type,
  );

  return results.map((result, i) => {
    const [amount, bdv] = readDeposit(data[indexes[i] + 1]);
    const tipAmount = amount - previousAmount;
    const tipBdv = bdv - previousBdv;
    previousAmount = amount;
    previousBdv = bdv;

    // A fresh-only or merged Pipeline return already includes the tip. Use
    // the observed increase once, never add that return to the same Deposit.
    const atTip = result.toStem === tip;
    if (
      result.toStem > tip ||
      tipAmount < 0n ||
      tipBdv < 0n ||
      (atTip && (tipAmount < result.toAmount || tipBdv < result.toBdv))
    ) {
      throw new Error("Inconsistent target Deposit in Convert preview");
    }
    return {
      ...result,
      toAmount: atTip ? tipAmount : result.toAmount + tipAmount,
      toBdv: atTip ? tipBdv : result.toBdv + tipBdv,
      oneSeasonBdv: !atTip && result.toStem >= germinatingStem ? result.toBdv : 0n,
      twoSeasonBdv: tipBdv,
      // Only the returned Stem can carry growth. Never apply its age to the surplus.
      grownStalk: (tip - result.toStem) * result.toBdv,
    };
  });
}
