// @vitest-environment jsdom
import AutoConvertExplorer from "@/pages/explorer/AutoConvertExplorer";
import type { AutoConvertSeasonHistoryRow } from "@/utils/autoConvertStatus";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
});
