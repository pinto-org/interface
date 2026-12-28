import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { computeSeasonalPodRate } from "../seasonal/seasonalDataHooks";
import useSeasonsData from "../useSeasonsData";
import stalkData from "./fixtures/advanced-chart.json";

const beanFixtures = vi.hoisted(() => ({
  rows: [] as unknown[],
}));

vi.mock("wagmi", () => ({ useChainId: () => 8453 }));
vi.mock("../useTokenData", () => ({
  default: () => ({ mainToken: { address: "0xb170000aeefa790fa61d6e837d1035906839a3c8", decimals: 6 } }),
}));
vi.mock("../seasonal/queries/useSeasonalInternalQueries", () => ({
  default: (queryName: string) => ({
    data: queryName === "all_seasonsTableBean" ? beanFixtures.rows : [],
    isLoading: false,
  }),
  useMultiSeasonalQueries: () => ({ data: stalkData, isLoading: false }),
}));
vi.mock("../seasonal/queries/useSeasonalAPY", () => ({
  APYWindow: { DAILY: 24, WEEKLY: 168, MONTHLY: 720 },
  useSeasonalAPYs: () => ({ data: undefined, isLoading: false, isError: false }),
}));
vi.mock("../seasonal/queries/useSeasonalTractorSnapshots", () => ({
  default: () => ({ data: undefined, isLoading: false, isError: false }),
}));
vi.mock("../seasonal/queries/useSeasonalInflowSnapshots", () => ({
  default: () => ({ data: undefined, isLoading: false, isError: false }),
}));
vi.mock("../seasonal/queries/useSeasonalMarketPerformance", () => ({
  SMPChartType: {},
  useMarketPerformanceCalc: () => ({}),
  useSeasonalMarketPerformanceData: () => ({ data: [], isLoading: false }),
}));

describe("computeSeasonalPodRate", () => {
  it("computes Pod Rate as podLine / supply matching on-chain values", () => {
    const t1 = new Date(1797699600 * 1000);
    const t2 = new Date(1797703200 * 1000);

    const result = computeSeasonalPodRate(
      [
        { season: 18219, value: 44_076_286.576608, timestamp: t2 },
        { season: 18218, value: 44_053_956.304521, timestamp: t1 },
      ],
      [
        { season: 18218, value: 10_781_849.600568, timestamp: t1 },
        { season: 18219, value: 10_781_410.132222, timestamp: t2 },
      ],
    );

    expect(result).toHaveLength(2);
    expect(result[0].season).toBe(18218);
    expect(result[0].value).toBeCloseTo(4.085937, 5);
    expect(result[1].season).toBe(18219);
    expect(result[1].value).toBeCloseTo(4.088174, 5);
  });

  it("handles zero supply, empty arrays, and seasons missing from supply data", () => {
    const ts = new Date(1732035600 * 1000);
    expect(computeSeasonalPodRate(undefined, [])).toEqual([]);
    expect(
      computeSeasonalPodRate(
        [
          { season: 1, value: 100, timestamp: ts },
          { season: 2, value: 200, timestamp: ts },
        ],
        [{ season: 1, value: 0, timestamp: ts }],
      ),
    ).toEqual([{ season: 1, value: 0, timestamp: ts }]);
  });
});

describe("useSeasonsData podRate calculation", () => {
  it("derives podRate from unharvestablePods / bean supply when beanData is enabled", () => {
    beanFixtures.rows = [
      {
        beanHourlySnapshot: {
          season: { season: 17028, timestamp: "1793415657" },
          crosses: 10,
          supplyInPegLP: "0.077731",
          supply: "9081410132222",
          marketCap: "10781410",
          l2sr: 0.5,
          instPrice: "1",
          instDeltaB: "0",
          twaDeltaB: "0",
          twaPrice: "1",
        },
      },
      {
        beanHourlySnapshot: {
          season: { season: 17027, timestamp: "1793412057" },
          crosses: 10,
          supplyInPegLP: "0.077731",
          supply: "10781410132222",
          marketCap: "10781410",
          l2sr: 0.5,
          instPrice: "1",
          instDeltaB: "0",
          twaDeltaB: "0",
          twaPrice: "1",
        },
      },
    ];

    // The token index can return a different ordering from Pintostalk.
    beanFixtures.rows.reverse();
    let result: ReturnType<typeof useSeasonsData> | undefined;
    function Probe() {
      result = useSeasonsData(17028, 17028, {
        seasonSync: true,
        beanData: true,
        basinData: false,
        apyData: false,
        tractorData: false,
        inflowData: false,
        marketPerformanceData: false,
      });
      return null;
    }
    renderToStaticMarkup(createElement(Probe));

    expect(result?.data).toHaveLength(1);
    const row = result?.data[0];
    const expected = (Number(stalkData.fieldHourlySnapshots[1].unharvestablePods) / 10_781_410_132_222) * 100;
    expect(row?.supplyInPegLP.toNumber()).toBeCloseTo(0.077731, 6);
    expect(row?.podRate.toNumber()).toBeCloseTo(expected, 4);
  });
});
