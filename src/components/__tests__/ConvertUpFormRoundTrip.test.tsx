// @vitest-environment jsdom

import { TV } from "@/classes/TokenValue";
import ConvertUpOrderProvider, {
  useConvertUpOrderFormContext,
} from "@/components/Tractor/ConvertUp/ConvertUpTractorContext";
import {
  convertUpOrderDialogSchema,
  defaultConvertOrderUpValues,
  transformConvertUpFormValues,
} from "@/components/Tractor/form/schema/convertUp.schema";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@/hooks/tractor/useGetTractorTokenStrategy", () => ({
  useGetTractorTokenStrategyWithBlueprint: () => ({
    isLoading: false,
    getTokenStrategy: () => ({ type: "LOWEST_SEEDS" }),
  }),
}));
vi.mock("@/state/tractor/useTractorOperatorAverageTipPaid", () => ({ default: () => ({ data: undefined }) }));
let root: Root;
let container: HTMLDivElement;
let context: ReturnType<typeof useConvertUpOrderFormContext>;
function Harness() {
  context = useConvertUpOrderFormContext();
  return null;
}
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

test.each(["1", "-1", "0.000001"])("disabled seed toggle encodes zero regardless of retained %s", (seedDifference) => {
  const values = { ...defaultConvertOrderUpValues, seedDifferenceCheck: false, seedDifference };
  expect(transformConvertUpFormValues(values, 1337).seedDifference.tv.toBigInt()).toBe(0n);
  expect(transformConvertUpFormValues({ ...values, seedDifferenceCheck: true }, 1337).seedDifference.tv.toHuman()).toBe(
    seedDifference,
  );
});
test.each([0n, 1n, -1_000_000n])("Modify preserves slippage and the actual seed constraint (%s)", (seed) => {
  const numeric = transformConvertUpFormValues({ ...defaultConvertOrderUpValues, slippageRatio: "0.1" }, 1337);
  const convertUpParams = Object.fromEntries(
    Object.entries(numeric).map(([key, value]) => [key, (value as any)?.tv ?? value]),
  );
  convertUpParams.sourceTokenIndices = [0];
  convertUpParams.seedDifference = TV.fromBigInt(seed, 6);
  const existingOrder = { decodedData: { convertUpParams, opParams: { operatorTipAmount: TV.fromHuman("0.2", 6) } } };
  act(() =>
    root.render(
      <ConvertUpOrderProvider mode="modify" existingOrder={existingOrder as any} onOpenChange={() => {}}>
        <Harness />
      </ConvertUpOrderProvider>,
    ),
  );
  const values = context.form.getValues();
  expect(values.slippageRatio).toBe("0.1");
  expect(values.seedDifferenceCheck).toBe(seed !== 0n);
  const encoded = transformConvertUpFormValues(values, 1337);
  expect(encoded.slippageRatio.tv.toBigInt()).toBe(1_000_000_000_000_000n);
  expect(encoded.seedDifference.tv.toBigInt()).toBe(seed);
});
test.each([
  ["", 0n],
  ["0", 0n],
  ["0.5", 5_000_000_000_000_000n],
  ["1", 10_000_000_000_000_000n],
  ["3", 30_000_000_000_000_000n],
  ["100", 1_000_000_000_000_000_000n],
])("a Stalk penalty limit of %s%% is encoded as a ratio and prefilled as a percentage", (percent, ratio) => {
  const numeric = transformConvertUpFormValues(
    { ...defaultConvertOrderUpValues, maxGrownStalkPerBdvPenalty: percent },
    1337,
  );
  expect(numeric.maxGrownStalkPerBdvPenalty.tv.toBigInt()).toBe(ratio);
  const convertUpParams = Object.fromEntries(
    Object.entries(numeric).map(([key, value]) => [key, (value as any)?.tv ?? value]),
  );
  convertUpParams.sourceTokenIndices = [0];
  const existingOrder = { decodedData: { convertUpParams, opParams: { operatorTipAmount: TV.fromHuman("0.2", 6) } } };
  act(() =>
    root.render(
      <ConvertUpOrderProvider mode="modify" existingOrder={existingOrder as any} onOpenChange={() => {}}>
        <Harness />
      </ConvertUpOrderProvider>,
    ),
  );
  expect(context.form.getValues().maxGrownStalkPerBdvPenalty).toBe(percent || "0");
});
test.each([
  ["", true],
  ["0", true],
  ["100", true],
  ["101", false],
])("a Stalk penalty limit of %s%% is valid: %s", (percent, valid) => {
  const result = convertUpOrderDialogSchema.safeParse({
    ...defaultConvertOrderUpValues,
    maxGrownStalkPerBdvPenalty: percent,
  });
  const issues = result.success ? [] : result.error.issues.filter((i) => i.path[0] === "maxGrownStalkPerBdvPenalty");
  expect(issues.length === 0).toBe(valid);
});
const renderModify = (limit: TV) => {
  const numeric = transformConvertUpFormValues(defaultConvertOrderUpValues, 1337);
  const convertUpParams = Object.fromEntries(
    Object.entries(numeric).map(([key, value]) => [key, (value as any)?.tv ?? value]),
  );
  convertUpParams.sourceTokenIndices = [0];
  convertUpParams.maxGrownStalkPerBdv = limit;
  const existingOrder = { decodedData: { convertUpParams, opParams: { operatorTipAmount: TV.fromHuman("0.2", 6) } } };
  act(() =>
    root.render(
      <ConvertUpOrderProvider mode="modify" existingOrder={existingOrder as any} onOpenChange={() => {}}>
        <Harness />
      </ConvertUpOrderProvider>,
    ),
  );
  return context.form.getValues().maxGrownStalkPerBdv;
};
// Stem tip of PINTOUSDC on December 28, 2026: a Deposit with stem 0 has this much Grown Stalk per PDV.
const USDC_STEM_TIP = 43_982_807_325n; // 4.398 Stalk per PDV
test.each([
  ["0.0000000001", 1n, true],
  ["0.5", 5_000_000_000n, true],
  ["4.3", 43_000_000_000n, true],
  ["4.4", 44_000_000_000n, false],
  ["100", 1_000_000_000_000n, false],
])("a limit of %s Stalk per PDV is signed in stem units and kept when modified", (limit, signed, excludesOldest) => {
  const numeric = transformConvertUpFormValues({ ...defaultConvertOrderUpValues, maxGrownStalkPerBdv: limit }, 1337);
  const encoded = numeric.maxGrownStalkPerBdv.tv.toBigInt();
  expect(encoded).toBe(signed);
  // The contract uses Deposits from `stemTip - limit` on.
  expect(USDC_STEM_TIP - encoded > 0n).toBe(excludesOldest);
  expect(renderModify(TV.fromBigInt(encoded, 10))).toBe(limit);
});
test("an older order with six extra decimals is filled in with the number that was entered", () => {
  expect(renderModify(TV.fromBigInt(10n ** 18n, 10))).toBe("100");
});
test.each([
  ["0", false],
  ["0.00000000001", false],
  ["0.0000000001", true],
  ["0.000001", true],
  ["100", true],
  ["99,999", true],
  ["100,000", false],
])("a limit of %s Stalk per PDV is valid: %s", (limit, valid) => {
  const result = convertUpOrderDialogSchema.safeParse({ ...defaultConvertOrderUpValues, maxGrownStalkPerBdv: limit });
  const issues = result.success ? [] : result.error.issues.filter((i) => i.path[0] === "maxGrownStalkPerBdv");
  expect(issues.length === 0).toBe(valid);
});
test("canceling advanced edits restores form units and unchecked retained seed input", () => {
  act(() =>
    root.render(
      <ConvertUpOrderProvider onOpenChange={() => {}}>
        <Harness />
      </ConvertUpOrderProvider>,
    ),
  );
  act(() => {
    context.form.setValue("slippageRatio", "0.1");
    context.form.setValue("seedDifference", "-2");
    context.form.setValue("seedDifferenceCheck", false);
    context.setDraftState(true);
  });
  expect(context.draftState.originalValues?.slippageRatio).toBe("0.1");
  expect(context.draftState.originalValues?.seedDifference).toBe("-2");
  act(() => {
    context.form.setValue("slippageRatio", "1");
    context.form.reset(context.draftState.originalValues!);
  });
  const encoded = transformConvertUpFormValues(context.form.getValues(), 1337);
  expect(encoded.slippageRatio.tv.toBigInt()).toBe(1_000_000_000_000_000n);
  expect(encoded.seedDifference.tv.toBigInt()).toBe(0n);
});
