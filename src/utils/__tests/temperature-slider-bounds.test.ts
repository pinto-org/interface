import { getTemperatureSliderConfig } from "@/components/Tractor/form/SowOrderV0Fields";
import { describe, expect, it } from "vitest";

describe("getTemperatureSliderConfig", () => {
  it("always starts at 1% with step 1 so dragging reaches both endpoints", () => {
    for (const temp of [0, 1, 50, 200, 500, 1_500, 5_289, 5_400, 12_345]) {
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

  it("rounds 2x current temperature cleanly across low, medium, and high ranges", () => {
    expect(getTemperatureSliderConfig(150)).toEqual({ min: 1, max: 300, step: 1 });
    expect(getTemperatureSliderConfig(250)).toEqual({ min: 1, max: 500, step: 1 });
    expect(getTemperatureSliderConfig(400)).toEqual({ min: 1, max: 1_000, step: 1 });
    expect(getTemperatureSliderConfig(900)).toEqual({ min: 1, max: 2_000, step: 1 });
    expect(getTemperatureSliderConfig(5_289)).toEqual({ min: 1, max: 11_000, step: 1 });
    expect(getTemperatureSliderConfig(5_400)).toEqual({ min: 1, max: 11_000, step: 1 });
    expect(getTemperatureSliderConfig(10_200)).toEqual({ min: 1, max: 20_000, step: 1 });
  });
});
