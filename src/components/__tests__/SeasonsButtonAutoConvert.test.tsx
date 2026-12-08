// @vitest-environment jsdom
import { TokenValue } from "@/classes/TokenValue";
import SeasonsButton, { buildAutoConvertBySeason } from "@/components/nav/SeasonsButton";
import type { AutoConvertSeasonHistoryRow } from "@/utils/autoConvertStatus";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let mockAutoConvertData: unknown = null;
let mockHistory: AutoConvertSeasonHistoryRow[] = [];
let mockFieldSeasons: number[] = [17286, 17285, 17284];

vi.mock("@/state/useAutoConvertData", () => ({
  useAutoConvertData: () => ({ data: mockAutoConvertData, history: mockHistory, isLoading: false, isError: false }),
}));
vi.mock("@/state/useSunData", () => ({
  useSeason: () => 17286,
}));
vi.mock("@/state/useFieldSnapshots", () => ({
  default: () => ({
    data: mockFieldSeasons.map((season) => ({
      season,
      podRate: TokenValue.fromHuman(10, 18),
      issuedSoil: TokenValue.fromHuman(100, 6),
      temperature: 100,
      deltaTemperature: 0,
    })),
  }),
}));
vi.mock("@/state/useSiloSnapshots", () => ({
  default: () => ({
    data: mockFieldSeasons.map((season) => ({
      season,
      deltaBeanMints: TokenValue.ZERO,
      beanToMaxLpGpPerBdvRatio: TokenValue.fromHuman(0.5, 18),
    })),
  }),
}));
vi.mock("@/state/useSupplySnapshots", () => ({
  default: () => ({
    data: mockFieldSeasons.map((season) => ({
      season,
      rewardBeans: TokenValue.ZERO,
      floodSiloBeans: TokenValue.ZERO,
      floodFieldBeans: TokenValue.ZERO,
      incentiveBeans: TokenValue.ZERO,
    })),
  }),
}));
vi.mock("@/state/useDiamondEvaluationParameters", () => ({
  useDiamondEvalulationParameters: () => ({
    data: undefined,
    getEvaluationParametersWithSeason: undefined,
  }),
}));
vi.mock("@/hooks/display/useIsExtraSmall", () => ({ default: () => false }));
vi.mock("@/hooks/display/useIsMobile", () => ({ default: () => false }));
vi.mock("@/hooks/display/useIsTablet", () => ({ default: () => false }));
vi.mock("@/components/TooltipSimple", () => ({
  default: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));

describe("SeasonsButton AutoConvert column", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    mockAutoConvertData = null;
    mockHistory = [];
    mockFieldSeasons = [17286, 17285, 17284];
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("aggregates multi-cycle rows for the same season and distinguishes active vs qualifying rows", () => {
    const map = buildAutoConvertBySeason([
      { season: 17286, blockNumber: 1n, autoConvertCycleId: 1, outcome: 3, bdvConverted: 500_000_000n },
      { season: 17286, blockNumber: 2n, autoConvertCycleId: 2, outcome: 3, bdvConverted: 250_000_000n },
      { season: 17285, blockNumber: 3n, autoConvertCycleId: 1, outcome: 0, flowStatus: 3, bdvConverted: 0n },
    ]);
    expect(map.get(17286)).toEqual({ bdvConverted: 750_000_000n, active: true });
    expect(map.get(17285)).toEqual({ bdvConverted: 0n, active: false });
  });

  it("hides the AutoConvert column when AutoConvert was not active in any visible season", () => {
    mockHistory = [
      // Warming up / qualifying row in visible season
      { season: 17286, blockNumber: 1n, outcome: 0, flowStatus: 3, bdvConverted: 0n },
      // Active conversion outside the visible season window
      { season: 17000, blockNumber: 1n, outcome: 3, bdvConverted: 1_000_000_000n },
    ];
    act(() => {
      root.render(
        <MemoryRouter>
          <SeasonsButton isOpen togglePanel={() => {}} />
        </MemoryRouter>,
      );
    });
    const headers = Array.from(container.querySelectorAll("th")).map((el) => el.textContent?.trim());
    expect(headers).not.toContain("AutoConvert");
  });

  it("shows the AutoConvert column with converted PDV when active in visible seasons", () => {
    mockHistory = [
      { season: 17286, blockNumber: 1n, outcome: 3, bdvConverted: 1_234_560_000n },
      { season: 17285, blockNumber: 2n, outcome: 3, bdvConverted: 0n },
    ];
    act(() => {
      root.render(
        <MemoryRouter>
          <SeasonsButton isOpen togglePanel={() => {}} />
        </MemoryRouter>,
      );
    });
    const headers = Array.from(container.querySelectorAll("th")).map((el) => el.textContent?.trim());
    expect(headers).toContain("AutoConvert");
    expect(container.textContent).toContain("1,235 PDV");
    expect(container.textContent).toContain("Converted");
    expect(container.textContent).toContain("0 PDV");
    expect(container.textContent).toContain("Active");
  });

  it("closes the Seasons dropdown when clicking the AutoConvert Details link", () => {
    const togglePanel = vi.fn();
    mockAutoConvertData = {
      supported: true,
      state: { configured: true },
      status: {
        phase: "active",
        tone: "green",
        badgeLabel: "Active",
        shortLabel: "Active",
        headline: "AutoConvert is active",
      },
    };
    act(() => {
      root.render(
        <MemoryRouter>
          <SeasonsButton isOpen togglePanel={togglePanel} />
        </MemoryRouter>,
      );
    });
    const detailsLink = Array.from(container.querySelectorAll("a")).find((a) => a.textContent?.includes("Details"));
    expect(detailsLink).toBeTruthy();
    act(() => {
      detailsLink?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    });
    expect(togglePanel).toHaveBeenCalledTimes(1);
  });
});
