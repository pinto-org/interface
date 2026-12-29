// @vitest-environment jsdom

import { TokenValue } from "@/classes/TokenValue";
import SeasonsButton, {
  buildAutoConvertBySeason,
  formatSeasonDeltaPct,
  formatSeasonPrice,
} from "@/components/nav/SeasonsButton";
import type { AutoConvertSeasonHistoryRow } from "@/utils/autoConvertStatus";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let mockAutoConvertData: unknown = null;
let mockHistory: AutoConvertSeasonHistoryRow[] = [];
let mockHistoryReady = false;
let mockSeasonSnapshotRows: AutoConvertSeasonHistoryRow[] | null = null;
let mockSeasonSnapshotsNeedsFallback = true;
const mockUseAutoConvertData = vi.fn();
const mockUseAutoConvertSeasonSnapshots = vi.fn();
let mockFieldSeasons: number[] = [17286, 17285, 17284];
let mockSupplyPrices: Record<number, number> = {
  17286: 0.0392,
  17285: 0.0391,
  17284: 0.0393,
};
let mockSunrise: readonly [{ current: number; sunriseBlock: bigint }, bigint] | undefined;
const mockRead = vi.fn();
vi.mock("wagmi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("wagmi")>()),
  useReadContracts: (options: unknown) => {
    mockRead(options);
    return { data: mockSunrise };
  },
}));
vi.mock("@/hooks/pinto/useProtocolAddress", () => ({
  useProtocolAddress: () => "0x0000000000000000000000000000000000000001",
}));
let mockRainSeason: number | undefined;
let mockRewardBeansBySeason: Record<number, number> = {};

vi.mock("@/state/useAutoConvertData", () => ({
  useAutoConvertData: (options?: unknown) => {
    mockUseAutoConvertData(options);
    return {
      data: mockAutoConvertData,
      history: mockHistory,
      isHistoryReady: mockHistoryReady,
      isLoading: false,
      isError: false,
    };
  },
}));
vi.mock("@/state/useAutoConvertSeasonSnapshots", () => ({
  default: (waitForCurrent?: boolean) => {
    mockUseAutoConvertSeasonSnapshots(waitForCurrent);
    return {
      rows: mockSeasonSnapshotRows,
      indexedBlock: undefined,
      queryKey: ["autoConvertSeasonSnapshots"],
      enabled: !mockSeasonSnapshotsNeedsFallback,
      needsFallback: mockSeasonSnapshotsNeedsFallback,
      isLoading: false,
    };
  },
}));
vi.mock("@/state/useSunData", () => ({
  useSeason: () => 17286,
  useSunData: () => ({ current: 17286, sunriseBlock: 75_750_100 }),
}));
vi.mock("@/state/useFieldSnapshots", () => ({
  default: () => ({
    data: mockFieldSeasons.map((season) => ({
      season,
      podRate: TokenValue.fromHuman(10, 18),
      issuedSoil: TokenValue.fromHuman(100, 6),
      seasonBlock: season === 17286 ? 75_750_100 : 75_732_100,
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
      price: mockSupplyPrices[season],
      raining: season === mockRainSeason,
      rewardBeans: TokenValue.fromHuman(mockRewardBeansBySeason[season] ?? 0, 6),
      floodSiloBeans: TokenValue.ZERO,
      floodFieldBeans: TokenValue.ZERO,
      incentiveBeans: TokenValue.ZERO,
    })),
    isLocalFork: false,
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
    mockHistoryReady = false;
    mockSeasonSnapshotRows = null;
    mockSeasonSnapshotsNeedsFallback = true;
    mockUseAutoConvertData.mockClear();
    mockUseAutoConvertSeasonSnapshots.mockClear();
    mockFieldSeasons = [17286, 17285, 17284];
    mockSupplyPrices = {
      17286: 0.0392,
      17285: 0.0391,
      17284: 0.0393,
    };
    mockSunrise = undefined;
    mockRead.mockClear();
    mockRainSeason = undefined;
    mockRewardBeansBySeason = {};
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function renderTemperatures(isOpen = true) {
    act(() =>
      root.render(
        <MemoryRouter>
          <SeasonsButton isOpen={isOpen} togglePanel={() => {}} />
        </MemoryRouter>,
      ),
    );
    return Array.from(container.querySelectorAll("tbody tr")).map(
      (row) => row.querySelector("td:last-child")?.textContent,
    );
  }

  it("pins the current Max Temperature to Sunrise even if the indexed rows arrive out of order", () => {
    mockFieldSeasons = [17285, 17286];
    mockSunrise = [{ current: 17286, sunriseBlock: 75_750_100n }, 5_213_000_000n];
    const values = renderTemperatures();
    expect(values[0]).toContain("100.00%");
    expect(values[1]).toContain("5,213.00%");
    expect(mockRead).toHaveBeenCalledWith(
      expect.objectContaining({
        blockNumber: 75_750_100n,
        allowFailure: false,
        contracts: [
          expect.objectContaining({ functionName: "time" }),
          expect.objectContaining({ functionName: "maxTemperature" }),
        ],
      }),
    );
  });

  it("does not apply a stale Season, wrong block or absent response to the current row", () => {
    for (const [current, sunriseBlock] of [
      [17285, 75_750_100n],
      [17286, 75_732_100n],
    ] as const) {
      mockSunrise = [{ current, sunriseBlock }, 5_213_000_000n];
      expect(renderTemperatures()[0]).toContain("100.00%");
    }
    mockSunrise = undefined;
    expect(renderTemperatures()[0]).toContain("100.00%");
  });

  it("retains a verified zero and disables the extra read when the panel is closed", () => {
    mockSunrise = [{ current: 17286, sunriseBlock: 75_750_100n }, 0n];
    expect(renderTemperatures()[0]).toMatch(/^0[.]00%/);
    renderTemperatures(false);
    expect(mockRead.mock.lastCall?.[0].query.enabled).toBe(false);
  });

  it("aggregates multi-cycle rows for the same season including USD value and price impact", () => {
    const map = buildAutoConvertBySeason([
      {
        season: 17286,
        blockNumber: 1n,
        autoConvertCycleId: 1,
        outcome: 3,
        bdvConverted: 500_000_000n,
        valueUsd: 20_000_000n,
        priceDeltaPct: 0.12,
      },
      {
        season: 17286,
        blockNumber: 2n,
        autoConvertCycleId: 2,
        outcome: 3,
        bdvConverted: 250_000_000n,
        pintoPriceUsd: 40_000n,
        priceDeltaPct: 0.1,
      },
      { season: 17285, blockNumber: 3n, autoConvertCycleId: 1, outcome: 0, flowStatus: 3, bdvConverted: 0n },
    ]);
    const s17286 = map.get(17286);
    expect(s17286?.bdvConverted).toBe(750_000_000n);
    expect(s17286?.valueUsd).toBe(30_000_000n); // $20 + (250 * $0.04 = $10)
    expect(s17286?.priceDeltaPct).toBeCloseTo(0.22012, 4);
    expect(s17286?.active).toBe(true);
    expect(map.get(17285)).toMatchObject({ bdvConverted: 0n, valueUsd: 0n, active: false });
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

  it("shows the AutoConvert column with PDV, USD value, and price impact %, and hides Pinto Supply when no mints occurred", () => {
    mockHistory = [
      {
        season: 17286,
        blockNumber: 1n,
        outcome: 3,
        bdvConverted: 1_234_560_000n,
        valueUsd: 48_390_000n,
        priceDeltaPct: 0.24,
      },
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
    expect(headers).toContain("Pinto Price");
    expect(headers).toContain("Crop Ratio");
    expect(headers).toContain("AutoConvert");
    expect(headers).toContain("Total Soil");
    expect(headers).toContain("Max Temperature");
    expect(headers).not.toContain("New Pinto");
    const bodyText = container.querySelector("tbody")?.textContent ?? "";
    expect(bodyText).not.toContain("Pinto Price");
    expect(bodyText).not.toContain("Crop Ratio");
    expect(bodyText).not.toContain("Total Soil");
    expect(bodyText).not.toContain("Max Temperature");
    expect(container.textContent).toContain("1,235 PDV");
    expect(container.textContent).toContain("$48.39");
    expect(container.textContent).toContain("(+0.24%)");
    expect(container.textContent).toContain("0 PDV");
    expect(container.textContent).toContain("Active");
    // Price column with multi-decimal value and delta from previous season
    expect(container.textContent).toContain("$0.03920");
    expect(container.textContent).toContain("(+0.26%)");
    expect(container.textContent).toContain("$0.03910");
    expect(container.textContent).toContain("(-0.51%)");
  });

  it("shows the Pinto Supply column when new Pinto was minted in a visible season", () => {
    mockRewardBeansBySeason = { 17286: 500 };
    act(() => {
      root.render(
        <MemoryRouter>
          <SeasonsButton isOpen togglePanel={() => {}} />
        </MemoryRouter>,
      );
    });
    const headers = Array.from(container.querySelectorAll("th")).map((el) => el.textContent?.trim());
    expect(headers).toContain("Pinto Price");
    expect(headers).toContain("New Pinto");
    expect(container.textContent).toContain("500");
  });

  it("shows the recorded Rain flag even when no rewards were shipped and the Pod Rate exceeds 5%", () => {
    mockRainSeason = 17285;
    act(() => {
      root.render(
        <MemoryRouter>
          <SeasonsButton isOpen togglePanel={() => {}} />
        </MemoryRouter>,
      );
    });
    const rows = Array.from(container.querySelectorAll("tr")).filter((row) => row.textContent?.includes("(Rain)"));
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain("17285");
  });

  it("formats season prices and signed delta percentages cleanly", () => {
    expect(formatSeasonPrice(0.0392)).toBe("$0.03920");
    expect(formatSeasonPrice(0.9984)).toBe("$0.9984");
    expect(formatSeasonPrice(1.0123)).toBe("$1.0123");
    expect(formatSeasonDeltaPct(0)).toBe("+0.00%");
    expect(formatSeasonDeltaPct(0.256)).toBe("+0.26%");
    expect(formatSeasonDeltaPct(-0.509)).toBe("-0.51%");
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

  it("uses fast prefetched AutoConvert season snapshots without triggering full history fallback", () => {
    mockSeasonSnapshotsNeedsFallback = false;
    mockSeasonSnapshotRows = [
      {
        season: 17286,
        blockNumber: 1n,
        outcome: 3,
        bdvConverted: 2_500_000_000n,
        valueUsd: 98_000_000n,
        priceDeltaPct: 0.31,
      },
    ];
    mockHistory = [];
    act(() => {
      root.render(
        <MemoryRouter>
          <SeasonsButton isOpen togglePanel={() => {}} />
        </MemoryRouter>,
      );
    });
    expect(mockUseAutoConvertSeasonSnapshots).toHaveBeenCalledWith(true);
    expect(mockUseAutoConvertData).toHaveBeenCalledWith({ includeHistory: false });
    expect(container.textContent).toContain("2,500 PDV");
    expect(container.textContent).toContain("$98.00");
    expect(container.textContent).toContain("(+0.31%)");
  });

  it("falls back to full AutoConvert history when fast season snapshots require fallback", () => {
    mockSeasonSnapshotsNeedsFallback = true;
    mockSeasonSnapshotRows = null;
    mockHistory = [
      {
        season: 17286,
        blockNumber: 1n,
        outcome: 3,
        bdvConverted: 1_000_000_000n,
        valueUsd: 40_000_000n,
      },
    ];
    act(() => {
      root.render(
        <MemoryRouter>
          <SeasonsButton isOpen togglePanel={() => {}} />
        </MemoryRouter>,
      );
    });
    expect(mockUseAutoConvertData).toHaveBeenCalledWith({ includeHistory: true });
    expect(container.textContent).toContain("1,000 PDV");
  });

  it("prefers loaded fallback history (including authoritative empty results) over stale cached snapshots when needsFallback is true", () => {
    mockSeasonSnapshotsNeedsFallback = true;
    mockSeasonSnapshotRows = [
      {
        season: 17286,
        blockNumber: 1n,
        outcome: 3,
        bdvConverted: 1_000_000_000n,
        valueUsd: 40_000_000n,
      },
    ];
    mockHistory = [];
    mockHistoryReady = false;
    // While fallback history is still loading, retains cached snapshot rows (no blank flash)
    act(() => {
      root.render(
        <MemoryRouter>
          <SeasonsButton isOpen togglePanel={() => {}} />
        </MemoryRouter>,
      );
    });
    expect(mockUseAutoConvertData).toHaveBeenCalledWith({ includeHistory: true });
    expect(container.textContent).toContain("1,000 PDV");

    // When fallback authoritatively returns empty (e.g. reorg invalidated prior conversion), clears stale row
    mockHistory = [];
    mockHistoryReady = true;
    act(() => {
      root.render(
        <MemoryRouter>
          <SeasonsButton isOpen togglePanel={() => {}} />
        </MemoryRouter>,
      );
    });
    expect(container.textContent).not.toContain("1,000 PDV");

    // Once fallback history loads non-empty rows, renders fresher fallback history
    mockHistory = [
      {
        season: 17286,
        blockNumber: 2n,
        outcome: 3,
        bdvConverted: 3_500_000_000n,
        valueUsd: 140_000_000n,
      },
    ];
    mockHistoryReady = true;
    act(() => {
      root.render(
        <MemoryRouter>
          <SeasonsButton isOpen togglePanel={() => {}} />
        </MemoryRouter>,
      );
    });
    expect(container.textContent).toContain("3,500 PDV");
  });
});
