import { BASE_DENIM_ACTIVATION_BLOCK } from "@/constants/blocks";
import { describe, expect, it } from "vitest";
import { buildSoilSeries, indexTokenSeasons, soilElapsedMs } from "./seasonHistory";

const start = Number(BASE_DENIM_ACTIVATION_BLOCK);
const sow = (block: number, beans: number) => ({ blockNumber: BigInt(block), args: { beans: BigInt(beans * 1e6) } });

describe("Season history", () => {
  it("joins by Season when Pintostalk skips a Sunrise", () => {
    const tokens = indexTokenSeasons(
      [13975, 13974, 13973].map((season) => ({ beanHourlySnapshot: { season: { season }, supply: season * 10 } })),
    );
    expect([13975, 13973].map((season) => tokens.get(season)?.supply)).toEqual([139750, 139730]);
    expect(tokens.get(13972)).toBeUndefined();
  });

  it("converts elapsed blocks on both sides of Denim", () => {
    expect(soilElapsedMs(start - 1800, 1800)).toBe(3600000);
    expect(soilElapsedMs(start, 18000)).toBe(3600000);
    expect(soilElapsedMs(start - 2, 7)).toBe(5000);
  });

  it("counts same-block Sows once each and excludes the next Sunrise", () => {
    const series = buildSoilSeries(start - 1800, start, start + 18000, 100, 100, [
      sow(start - 1, 20),
      sow(start, 1),
      sow(start, 2),
      sow(start + 5, 7),
      sow(start + 17999, 40),
      sow(start + 18000, 50),
    ]);
    expect(series[0][1799].values).toEqual([20]);
    expect(series[1][0].values).toEqual([3]);
    expect(series[1][1].values).toEqual([10]);
    expect(series[1][300].interval).toBe("XX:10:00");
    expect(series[1][1800]).toEqual({ interval: "XY:00:00", values: [50] });
  });

  it("ends the live line at the last block and leaves a zero-Soil line empty", () => {
    const series = buildSoilSeries(start, start + 18000, start + 18011, 0, 20, [sow(start + 18010, 10)]);
    expect(series[0][0].values).toEqual([null]);
    expect(series[1][1].values).toEqual([50]);
    expect(series[1][2].values).toEqual([null]);
  });
});
