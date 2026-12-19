// @vitest-environment jsdom

import AutoConvertExplorer, {
  buildPaginationItems,
  describeFlowAllowance,
  filterHistoryByTimeframe,
} from "@/pages/explorer/AutoConvertExplorer";
import type { AutoConvertSeasonHistoryRow } from "@/utils/autoConvertStatus";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/state/useTokenData", () => ({
  default: () => ({ lpTokens: [] }),
}));

const mockHistory: AutoConvertSeasonHistoryRow[] = [
  {
    season: 17312,
    blockNumber: 3n,
    autoConvertCycleId: 1,
    outcome: 3,
    bdvConverted: 3_254_000_000n,
    valueUsd: 127_650_000n,
    cumulativeBdvConverted: 112_536_000_000n,
    pintoPriceUsd: 39_200n,
    priceDeltaPct: 0.24,
    chillFactor: 288n,
    requiredChillFactor: 288n,
    qualified: true,
    eventLabel: "Converted",
  },
  {
    season: 17311,
    blockNumber: 2n,
    autoConvertCycleId: 1,
    outcome: 3,
    bdvConverted: 2_900_000_000n,
    valueUsd: 113_390_000n,
    cumulativeBdvConverted: 109_282_000_000n,
    pintoPriceUsd: 39_100n,
    priceDeltaPct: 0.23,
    chillFactor: 288n,
    requiredChillFactor: 288n,
    qualified: true,
    eventLabel: "Converted",
  },
  {
    season: 17310,
    blockNumber: 1n,
    autoConvertCycleId: 1,
    outcome: 3,
    bdvConverted: 2_800_000_000n,
    valueUsd: 109_200_000n,
    cumulativeBdvConverted: 106_382_000_000n,
    pintoPriceUsd: 39_000n,
    priceDeltaPct: 0.22,
    chillFactor: 288n,
    requiredChillFactor: 288n,
    qualified: true,
    eventLabel: "Converted",
  },
];

vi.mock("@/state/useAutoConvertData", () => ({
  useAutoConvertData: () => ({
    data: null,
    history: mockHistory,
    isHistoryLoading: false,
    isHistoryError: false,
    isFacetProbeError: false,
  }),
}));

vi.mock("@/components/AutoConvert/AutoConvertStatusPanel", () => ({
  default: () => <div data-testid="mock-status-panel" />,
}));

vi.mock("@/components/AutoConvert/SwapFeesBurnedPanel", () => ({
  default: () => <div data-testid="mock-swap-fees-panel" />,
}));

vi.mock("@/components/TooltipSimple", () => ({
  default: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));

describe("AutoConvertExplorer interactive timeline chart", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("shows exact opening price and post-convert delta on mouseover and mobile touch", () => {
    act(() => {
      root.render(
        <MemoryRouter>
          <AutoConvertExplorer />
        </MemoryRouter>,
      );
    });

    // Switch to Opening Price metric
    const priceBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Opening Price",
    );
    expect(priceBtn).toBeTruthy();
    act(() => {
      priceBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const svg = container.querySelector('svg[aria-label="AutoConvert Season Timeline Chart"]') as SVGSVGElement;
    expect(svg).toBeTruthy();
    // Mock bounding rect so pointer coordinates map cleanly to rightmost point (Season 17312)
    svg.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 760,
        height: 220,
        right: 760,
        bottom: 220,
        x: 0,
        y: 0,
        toJSON: () => {},
      }) as DOMRect;

    act(() => {
      svg.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 700 }));
    });

    const tooltip = container.querySelector('[data-testid="autoconvert-chart-tooltip"]');
    const mobileReadout = container.querySelector('[data-testid="autoconvert-chart-mobile-readout"]');
    expect(tooltip?.textContent).toContain("Season 17312");
    expect(tooltip?.textContent).toContain("$0.0392");
    expect(tooltip?.textContent).toContain("+0.24%");
    expect(mobileReadout?.textContent).toContain("Season 17312");
    expect(mobileReadout?.textContent).toContain("$0.0392");

    // Mouse leave (React maps mouseout -> onMouseLeave) clears tooltip
    act(() => {
      svg.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
    });
    expect(container.querySelector('[data-testid="autoconvert-chart-tooltip"]')).toBeNull();

    // Touch tap near left edge selects earliest Season (17310)
    act(() => {
      const touchEvent = new Event("touchstart", { bubbles: true }) as unknown as TouchEvent;
      Object.defineProperty(touchEvent, "touches", { value: [{ clientX: 60 }] });
      svg.dispatchEvent(touchEvent);
    });
    const touchedReadout = container.querySelector('[data-testid="autoconvert-chart-mobile-readout"]');
    expect(touchedReadout?.textContent).toContain("Season 17310");
    expect(touchedReadout?.textContent).toContain("$0.0390");
  });

  it("aligns hover selection precisely over rendered points on wide pillarboxed desktop containers", () => {
    act(() => {
      root.render(
        <MemoryRouter>
          <AutoConvertExplorer />
        </MemoryRouter>,
      );
    });

    const priceBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Opening Price",
    );
    act(() => {
      priceBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const svg = container.querySelector('svg[aria-label="AutoConvert Season Timeline Chart"]') as SVGSVGElement;
    // Simulate a 1200x220 desktop SVG hosting the default 760x220 viewBox:
    // scale = 1, offsetX = (1200 - 760) / 2 = 220px.
    // Point 0 (Season 17310) renders at clientX = 220 + 56 = 276px.
    // Point 1 (Season 17311) renders at clientX = 220 + 380 = 600px.
    // Point 2 (Season 17312) renders at clientX = 220 + 704 = 924px.
    // At clientX = 400 (closer to 276 than 600) and clientX = 800 (closer to 924 than 600),
    // the old width-only formula selected Season 17311 for BOTH; exact geometry selects 17310 and 17312.
    svg.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 1200,
        height: 220,
        right: 1200,
        bottom: 220,
        x: 0,
        y: 0,
        toJSON: () => {},
      }) as DOMRect;

    act(() => {
      svg.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 400 }));
    });
    const leftTooltip = container.querySelector('[data-testid="autoconvert-chart-tooltip"]') as HTMLDivElement;
    expect(leftTooltip?.textContent).toContain("Season 17310");
    // Rendered X for point 0 is 276 / 1200 = 23%, so tooltip left = 24.5% (not naive 56/760 + 1.5 = 8.87%)
    expect(Number.parseFloat(leftTooltip.style.left)).toBeCloseTo(24.5, 1);

    act(() => {
      svg.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 800 }));
    });
    const rightTooltip = container.querySelector('[data-testid="autoconvert-chart-tooltip"]') as HTMLDivElement;
    expect(rightTooltip?.textContent).toContain("Season 17312");
    // Rendered X for point 2 is 924 / 1200 = 77%, so tooltip right = 100 - 77 + 1.5 = 24.5%
    expect(Number.parseFloat(rightTooltip.style.right)).toBeCloseTo(24.5, 1);
  });

  it("renders timeframe selector buttons on both charts and filters Seasons accurately", () => {
    const wideRows: AutoConvertSeasonHistoryRow[] = [
      { season: 20_000, blockNumber: 4n, bdvConverted: 100n },
      { season: 19_980, blockNumber: 3n, bdvConverted: 100n }, // within 24H (20 seasons back)
      { season: 19_500, blockNumber: 2n, bdvConverted: 100n }, // within 30D (500 seasons back), outside 7D
      { season: 18_500, blockNumber: 1n, bdvConverted: 100n }, // within 3M (1500 seasons back), outside 30D
      { season: 10_000, blockNumber: 0n, bdvConverted: 100n }, // outside 1Y (10000 seasons back)
    ];

    expect(filterHistoryByTimeframe(wideRows, "24H").map((r) => r.season)).toEqual([20_000, 19_980]);
    expect(filterHistoryByTimeframe(wideRows, "7D").map((r) => r.season)).toEqual([20_000, 19_980]);
    expect(filterHistoryByTimeframe(wideRows, "30D").map((r) => r.season)).toEqual([20_000, 19_980, 19_500]);
    expect(filterHistoryByTimeframe(wideRows, "3M").map((r) => r.season)).toEqual([20_000, 19_980, 19_500, 18_500]);
    expect(filterHistoryByTimeframe(wideRows, "1Y").map((r) => r.season)).toEqual([20_000, 19_980, 19_500, 18_500]);
    expect(filterHistoryByTimeframe(wideRows, "ALL")).toHaveLength(5);

    act(() => {
      root.render(
        <MemoryRouter>
          <AutoConvertExplorer />
        </MemoryRouter>,
      );
    });

    const timelineGroup = container.querySelector('[aria-label="AutoConvert Season Timeline timeframe"]');
    const chillGroup = container.querySelector('[aria-label="Chill Factor Over Time timeframe"]');
    expect(timelineGroup).toBeTruthy();
    expect(chillGroup).toBeTruthy();
    for (const label of ["24H", "7D", "30D", "3M", "1Y", "All"]) {
      expect(timelineGroup?.textContent).toContain(label);
      expect(chillGroup?.textContent).toContain(label);
    }
  });

  it("explains Measurement invalid and exact threshold headroom/excess in describeFlowAllowance", () => {
    const warming = describeFlowAllowance({
      season: 17314,
      blockNumber: 1n,
      bdvConverted: 0n,
      measurementValid: false,
      outflowPaused: false,
      flowStatus: 0,
      allowanceUsd: 100_000_000n,
    });
    expect(warming.title).toContain("Warming Up");
    expect(warming.explanation).toContain("No outflow threshold was crossed");
    expect(warming.pauseThresholdUsd).toBe(300_000_000n);

    const meterInvalidated = describeFlowAllowance({
      season: 17315,
      blockNumber: 2n,
      bdvConverted: 0n,
      measurementValid: false,
      outflowPaused: true,
      allowanceUsd: 100_000_000n,
    });
    expect(meterInvalidated.title).toContain("Meter Invalidated");
    expect(meterInvalidated.explanation).toContain("rather than an outflow-volume threshold breach");

    const breached = describeFlowAllowance(
      {
        season: 17316,
        blockNumber: 3n,
        bdvConverted: 0n,
        measurementValid: true,
        outflowPaused: true,
        adverseUsd: 345_500_000n, // $345.50/hr
        allowanceUsd: 100_000_000n, // $100/hr -> pause threshold $300/hr
      },
      30_000,
    );
    expect(breached.title).toBe("Outflow Pause Threshold Crossed");
    expect(breached.crossedThreshold).toBe(true);
    expect(breached.allowanceDiffText).toContain("Over allowance by $245.50/hr");
    expect(breached.pauseDiffText).toContain("Crossed pause threshold by $45.50/hr");

    // Late Sunrise (1h 15m 6s -> 6s over 75m max)
    const lateSunrise = describeFlowAllowance({
      season: 18124,
      blockNumber: 4n,
      bdvConverted: 0n,
      measurementValid: false,
      outflowPaused: false,
      flowStatus: 1,
      oracleLookbackSec: 4506,
    });
    expect(lateSunrise.title).toBe("Late Sunrise (Over 75m Limit)");
    expect(lateSunrise.explanation).toContain("1h 15m 6s");
    expect(lateSunrise.explanation).toContain("6s over the 75m maximum");
    expect(lateSunrise.explanation).toContain("preserving the Chill Factor");

    // Short catch-up Sunrise where a Well snapshot hit capture gas cap (PINTO/cbETH reason=5, other Wells lookback=7200)
    const wellNames = new Map([["0x3e111115a82df6190e36adf0d552880663a4dbf1", "PINTOcbETH LP"]]);
    const invalidOracle = describeFlowAllowance(
      {
        season: 18125,
        blockNumber: 5n,
        bdvConverted: 0n,
        measurementValid: false,
        outflowPaused: false,
        flowStatus: 1,
        oracleLookbackSec: 7200,
        invalidOracleWells: [{ well: "0x3e111115A82dF6190e36ADf0d552880663A4dBF1", reason: 5 }],
      },
      30_000,
      wellNames,
    );
    expect(invalidOracle.title).toBe("Short Catch-Up Sunrise (Snapshot Skipped)");
    expect(invalidOracle.explanation).toContain("PINTOcbETH LP");
    expect(invalidOracle.explanation).toContain("capture gas cap");
    expect(invalidOracle.explanation).toContain("preserving the Chill Factor");
  });

  it("builds direct page-number pagination items with up to ~10 visible pages and ellipses", () => {
    expect(buildPaginationItems(0, 5)).toEqual([0, 1, 2, 3, 4]);
    expect(buildPaginationItems(2, 10)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(buildPaginationItems(0, 20)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, "ellipsis", 19]);
    expect(buildPaginationItems(10, 20)).toEqual([0, "ellipsis", 6, 7, 8, 9, 10, 11, 12, 13, 14, "ellipsis", 19]);
    expect(buildPaginationItems(19, 20)).toEqual([0, "ellipsis", 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  });
});
