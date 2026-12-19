// @vitest-environment jsdom

import { TokenValue } from "@/classes/TokenValue";
import SwapFeesBurnedPanel from "@/components/AutoConvert/SwapFeesBurnedPanel";
import type { SwapFeesBurnedData } from "@/state/useSwapFeesBurned";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const WELL_ETH = "0x3e111115a82df6190e36adf0d552880663a4dbf1";
const WELL_USDC = "0x3e1133ac082716ddc3114bbefeed8b1731ea9cb1";
const NOW_SEC = 1_795_600_000;

const mockSnapshot: SwapFeesBurnedData = {
  nowSec: NOW_SEC,
  scannedFromBlock: 1n,
  scannedToBlock: 100n,
  feeBpsByWell: {
    [WELL_ETH]: 25,
    [WELL_USDC]: 25,
  },
  events: [
    {
      well: WELL_ETH,
      amount: 300_000_000n, // 300 PINTO (75%)
      blockNumber: 90n,
      timestamp: NOW_SEC - 1800,
    },
    {
      well: WELL_USDC,
      amount: 100_000_000n, // 100 PINTO (25%)
      blockNumber: 91n,
      timestamp: NOW_SEC - 1700,
    },
  ],
};

vi.mock("@/state/useSwapFeesBurned", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/state/useSwapFeesBurned")>();
  return {
    ...actual,
    useSwapFeesBurned: () => ({ data: mockSnapshot, isLoading: false, isError: false }),
  };
});

vi.mock("@/state/useTokenData", () => ({
  default: () => ({
    lpTokens: [
      { address: WELL_ETH, name: "PINTOcbETH LP", logoURI: "" },
      { address: WELL_USDC, name: "PINTOUSDC LP", logoURI: "" },
    ],
  }),
}));

vi.mock("@/state/usePriceData", () => ({
  usePriceData: () => ({ price: TokenValue.fromHuman(0.04, 6) }),
}));

vi.mock("@/components/TooltipSimple", () => ({
  default: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));

describe("SwapFeesBurnedPanel hover breakdown", () => {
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

  it("shows per-Well PINTO, USD, and percentage breakdown when hovering a multi-LP bar", () => {
    act(() => {
      root.render(<SwapFeesBurnedPanel />);
    });

    const svg = container.querySelector('svg[aria-label="Swap Fees Burned Chart"]') as SVGSVGElement;
    expect(svg).toBeTruthy();
    svg.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 920,
        height: 200,
        right: 920,
        bottom: 200,
        x: 0,
        y: 0,
        toJSON: () => {},
      }) as DOMRect;

    // Hover over the rightmost bucket (most recent day containing both burns)
    act(() => {
      svg.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 860 }));
    });

    const tooltip = container.querySelector('[data-testid="swap-fees-chart-tooltip"]');
    expect(tooltip).toBeTruthy();
    expect(tooltip?.textContent).toContain("400 PINTO");
    expect(tooltip?.textContent).toContain("$16.00");
    expect(tooltip?.textContent).toContain("PINTOcbETH");
    expect(tooltip?.textContent).toContain("300 PINTO");
    expect(tooltip?.textContent).toContain("75%");
    expect(tooltip?.textContent).toContain("PINTOUSDC");
    expect(tooltip?.textContent).toContain("100 PINTO");
    expect(tooltip?.textContent).toContain("25%");
  });
});
