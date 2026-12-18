// @vitest-environment jsdom

import { TV } from "@/classes/TokenValue";
import { Form } from "@/components/Form";
import SowOrderV0Fields, { getTemperatureSliderConfig } from "@/components/Tractor/form/SowOrderV0Fields";
import { type SowOrderV0FormSchema, sowOrderDialogSchema } from "@/components/Tractor/form/SowOrderV0Schema";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const tempFixture = vi.hoisted(() => ({
  contractMaxTemperature: undefined as bigint | undefined,
  stateMaxTemperature: undefined as ReturnType<typeof TV.fromHuman> | undefined,
}));

vi.mock("@/generated/contractHooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/generated/contractHooks")>();
  return {
    ...actual,
    useReadBeanstalk_MaxTemperature: () => ({ data: tempFixture.contractMaxTemperature }),
  };
});

vi.mock("@/state/useFieldData", () => ({
  useTemperature: () => ({ max: tempFixture.stateMaxTemperature }),
}));

vi.mock("@/utils/chain", () => ({
  useChainConstant: () => ({ decimals: 6, symbol: "PINTO" }),
}));

vi.mock("@/components/ui/Slider", () => ({
  MultiSlider: ({
    min,
    max,
    step,
    value,
    onValueChange,
  }: {
    min: number;
    max: number;
    step: number;
    value: number[];
    onValueChange: (val: number[]) => void;
  }) => (
    <input
      data-testid="mock-temp-slider"
      type="range"
      min={min}
      max={max}
      step={step}
      value={value[0]}
      onChange={(e) => onValueChange([Number(e.target.value)])}
    />
  ),
}));

vi.mock("@/components/ui/Label", () => ({
  Label: ({ children }: { children: React.ReactNode }) => <label>{children}</label>,
  TooltipLabel: ({ children }: { children: React.ReactNode }) => <label>{children}</label>,
}));

describe("getTemperatureSliderConfig", () => {
  it("always starts at 1% with step 1 so dragging reaches both endpoints", () => {
    for (const temp of [0, 1, 50, 200, 251, 500, 1_500, 5_289, 5_400, 12_345]) {
      const config = getTemperatureSliderConfig(temp);
      expect(config.min).toBe(1);
      expect(config.step).toBe(1);
      expect(config.max).toBeGreaterThanOrEqual(200);
    }
  });

  it("uses a 200% floor when current temperature is missing, invalid, or low", () => {
    expect(getTemperatureSliderConfig(0)).toEqual({ min: 1, max: 200, step: 1 });
    expect(getTemperatureSliderConfig(-10)).toEqual({ min: 1, max: 200, step: 1 });
    expect(getTemperatureSliderConfig(Number.NaN)).toEqual({ min: 1, max: 200, step: 1 });
    expect(getTemperatureSliderConfig(50)).toEqual({ min: 1, max: 200, step: 1 });
  });

  it("rounds 2x current temperature smoothly without 4x jumps across ranges", () => {
    expect(getTemperatureSliderConfig(150)).toEqual({ min: 1, max: 300, step: 1 });
    expect(getTemperatureSliderConfig(250)).toEqual({ min: 1, max: 500, step: 1 });
    expect(getTemperatureSliderConfig(251)).toEqual({ min: 1, max: 600, step: 1 });
    expect(getTemperatureSliderConfig(400)).toEqual({ min: 1, max: 800, step: 1 });
    expect(getTemperatureSliderConfig(500)).toEqual({ min: 1, max: 1_000, step: 1 });
    expect(getTemperatureSliderConfig(900)).toEqual({ min: 1, max: 2_000, step: 1 });
    expect(getTemperatureSliderConfig(5_289)).toEqual({ min: 1, max: 11_000, step: 1 });
    expect(getTemperatureSliderConfig(5_400)).toEqual({ min: 1, max: 11_000, step: 1 });
    expect(getTemperatureSliderConfig(10_200)).toEqual({ min: 1, max: 20_000, step: 1 });
  });
});

describe("sowOrderDialogSchema temperature validation", () => {
  const baseValues = {
    totalAmount: "100",
    minSoil: "10",
    maxPerSeason: "100",
    podLineLength: "1000",
    morningAuction: false,
    operatorTip: "1",
    selectedTokenStrategy: { type: "LOWEST_SEEDS" as const },
  };

  it("rejects temperatures below 1% (including lone decimal '.') and accepts 1% and values above slider max", () => {
    expect(sowOrderDialogSchema.safeParse({ ...baseValues, temperature: "." }).success).toBe(false);
    expect(sowOrderDialogSchema.safeParse({ ...baseValues, temperature: "0" }).success).toBe(false);
    expect(sowOrderDialogSchema.safeParse({ ...baseValues, temperature: "0.5" }).success).toBe(false);
    expect(sowOrderDialogSchema.safeParse({ ...baseValues, temperature: "0.99" }).success).toBe(false);
    expect(sowOrderDialogSchema.safeParse({ ...baseValues, temperature: "1" }).success).toBe(true);
    expect(sowOrderDialogSchema.safeParse({ ...baseValues, temperature: "5400" }).success).toBe(true);
    expect(sowOrderDialogSchema.safeParse({ ...baseValues, temperature: "25000" }).success).toBe(true);
  });
});

describe("SowOrderV0Fields.Temperature UI behavior", () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    tempFixture.contractMaxTemperature = undefined;
    tempFixture.stateMaxTemperature = TV.NEGATIVE_ONE;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function Harness({ initialTemp = "" }: { initialTemp?: string }) {
    const form = useForm<SowOrderV0FormSchema>({
      defaultValues: {
        totalAmount: "100",
        minSoil: "10",
        maxPerSeason: "100",
        temperature: initialTemp,
        podLineLength: "1000",
        morningAuction: false,
        operatorTip: "1",
        selectedTokenStrategy: { type: "LOWEST_SEEDS" },
      },
    });
    return (
      <Form {...form}>
        <SowOrderV0Fields.Temperature />
      </Form>
    );
  }

  it("ignores TV.NEGATIVE_ONE until valid temperature loads, supports quick-select buttons, and preserves typed values above slider max", () => {
    // Mount before temperature loads (TV.NEGATIVE_ONE sentinel)
    act(() => root.render(<Harness />));

    const textInput = () => container.querySelector('input[type="text"]') as HTMLInputElement;
    const sliderInput = () => container.querySelector('[data-testid="mock-temp-slider"]') as HTMLInputElement;

    expect(textInput().value).toBe("");

    // Valid temperature loads (5,400%)
    tempFixture.contractMaxTemperature = 5400_000000n;
    act(() => root.render(<Harness />));

    expect(textInput().value).toBe("5400");
    expect(sliderInput().min).toBe("1");
    expect(sliderInput().max).toBe("11000");

    // Quick-select 1%
    const minBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "1%");
    if (!minBtn) throw new Error("Expected 1% quick-select button");
    act(() => minBtn.click());
    expect(textInput().value).toBe("1");
    expect(sliderInput().value).toBe("1");

    // Quick-select Max (5,400%)
    const maxSeasonBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Max (5,400%)"),
    );
    if (!maxSeasonBtn) throw new Error("Expected Max (5,400%) quick-select button");
    act(() => maxSeasonBtn.click());
    expect(textInput().value).toBe("5400");

    // Quick-select slider upper bound (11,000%)
    const ceilingBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "11,000%");
    if (!ceilingBtn) throw new Error("Expected 11,000% quick-select button");
    act(() => ceilingBtn.click());
    expect(textInput().value).toBe("11000");

    // Manually typed value above slider max (25,000%) is preserved in the text input while slider clamps to 11,000
    act(() => {
      root.render(<Harness initialTemp="25000" />);
    });
    // Re-mount clean with prefilled 25000
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<Harness initialTemp="25000" />));
    expect(textInput().value).toBe("25000");
    expect(sliderInput().value).toBe("11000");
  });
});
