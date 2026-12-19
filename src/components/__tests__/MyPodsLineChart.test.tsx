// @vitest-environment jsdom
import { TokenValue } from "@/classes/TokenValue";
import MyPodsLineChart from "@/components/MyPodsLineChart";
import {
  buildLiveLoupeZone,
  buildMiniBarSlices,
  buildPodLineAxisTicks,
  buildPodLineSegments,
  buildRestingLoupeZones,
  extractPodEntries,
  findNearestMiniSlice,
  findNearestSegment,
  formatCompactPods,
  formatLineShare,
} from "@/components/MyPodsLineChart.utils";
import { PODS } from "@/constants/internalTokens";
import { Plot } from "@/utils/types";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tv = (n: string | number) => TokenValue.fromHuman(String(n), PODS.decimals);

function makePlot(index: number, pods: number, harvestablePods = 0): Plot {
  const unharvestable = Math.max(0, pods - harvestablePods);
  return {
    index: tv(index),
    pods: tv(pods),
    harvestablePods: tv(harvestablePods),
    unharvestablePods: tv(unharvestable),
    harvestedPods: tv(0),
    fullyHarvested: false,
    id: String(index),
    idHex: `0x${index.toString(16)}`,
  };
}

describe("MyPodsLineChart (The Loupe) utilities", () => {
  it("positions owned plots proportionally along the Pod Line and only merges sub-pixel gaps", () => {
    const harvestableIndex = tv(3_000_000);
    const podLine = tv(40_000_000);
    const plots = [
      // Plot 1 at place 4M (10%), 1M wide (2.5%)
      makePlot(7_000_000, 1_000_000),
      // Plot 2 within 0.12% gap (place 5.02M, gap = 20K = 0.05%)
      makePlot(8_020_000, 500_000),
      // Plot 3 far away at place 20M (50%), 2M wide (5%)
      makePlot(23_000_000, 2_000_000),
    ];

    const segments = buildPodLineSegments(plots, harvestableIndex, podLine);
    expect(segments).toHaveLength(2);
    expect(segments[0].plots).toHaveLength(2);
    expect(segments[0].ownedPods).toBeCloseTo(1_500_000, 0);
    expect(segments[0].leftPercent).toBeCloseTo(10, 2);
    expect(segments[1].leftPercent).toBeCloseTo(50, 2);
    expect(segments[1].widthPercent).toBeCloseTo(5, 2);
  });

  it("selects up to 3 well-separated non-overlapping resting loupe zones sorted left-to-right", () => {
    const harvestableIndex = tv(0);
    const podLine = tv(40_000_000);
    const plots = [
      makePlot(500_000, 300_000), // early cluster (~1.25%)
      makePlot(900_000, 200_000),
      makePlot(18_000_000, 400_000), // mid cluster (~45%)
      makePlot(18_500_000, 150_000),
      makePlot(32_000_000, 600_000), // late cluster (~80%)
      makePlot(39_500_000, 15_000), // tiny far-right plot (~99%)
    ];

    const zones = buildRestingLoupeZones(plots, harvestableIndex, podLine, 3);
    expect(zones).toHaveLength(3);
    // Ordered left to right so trapezoids never cross
    expect(zones[0].windowEnd).toBeLessThanOrEqual(zones[1].windowStart);
    expect(zones[1].windowEnd).toBeLessThanOrEqual(zones[2].windowStart);
    // Top 3 clusters chosen by Pod volume
    expect(zones[0].ownedPods).toBeCloseTo(500_000, 0);
    expect(zones[1].ownedPods).toBeCloseTo(550_000, 0);
    expect(zones[2].ownedPods).toBeCloseTo(600_000, 0);
  });

  it("builds a live magnified loupe zone around isolated plots outside resting zones", () => {
    const harvestableIndex = tv(0);
    const podLineNum = 40_000_000;
    const entries = extractPodEntries([makePlot(39_600_000, 20_000)], harvestableIndex, podLineNum);

    const live = buildLiveLoupeZone(entries, 39_610_000, podLineNum);
    expect(live.plots).toHaveLength(1);
    expect(live.ownedPods).toBeCloseTo(20_000, 0);
    expect(live.miniSlices).toHaveLength(1);
    expect(live.windowEnd).toBeLessThanOrEqual(podLineNum);
  });

  it("projects plots accurately into a zoomed mini-bar and snaps nearest slice", () => {
    const entries = extractPodEntries(
      [makePlot(10_200_000, 100_000), makePlot(10_700_000, 200_000)],
      tv(0),
      40_000_000,
    );
    const slices = buildMiniBarSlices(entries, 10_000_000, 11_000_000);
    expect(slices).toHaveLength(2);
    expect(slices[0].leftPercent).toBeCloseTo(20, 2);
    expect(slices[1].leftPercent).toBeCloseTo(70, 2);
    expect(findNearestMiniSlice(slices, 23, 6)?.id).toBe(slices[0].id);
    expect(findNearestMiniSlice(slices, 50, 6)).toBeNull();
  });

  it("skips fully harvestable plots from unharvested bar segments", () => {
    const segments = buildPodLineSegments(
      [makePlot(1_000_000, 50_000, 50_000), makePlot(13_000_000, 100_000, 0)],
      tv(3_000_000),
      tv(40_000_000),
    );
    expect(segments).toHaveLength(1);
    expect(segments[0].leftPercent).toBeCloseTo(25, 2);
  });

  it("builds clean interior axis ticks avoiding edges", () => {
    const ticks = buildPodLineAxisTicks(43_830_000);
    expect(ticks.map((t) => t.label)).toEqual(["10M", "20M", "30M"]);
    for (const tick of ticks) {
      expect(tick.percent).toBeGreaterThanOrEqual(12);
      expect(tick.percent).toBeLessThanOrEqual(86);
    }
  });

  it("snaps overview pointer lookups to nearby narrow segments and formats compact numbers", () => {
    const segments = buildPodLineSegments([makePlot(20_000_000, 50_000)], tv(0), tv(100_000_000));
    expect(findNearestSegment(segments, 20.8, 2.5)?.id).toBe(segments[0].id);
    expect(findNearestSegment(segments, 35, 2.5)).toBeNull();
    expect(formatCompactPods(43_830_000)).toBe("43.8M");
    expect(formatCompactPods(1_982_971)).toBe("1.98M");
    expect(formatLineShare(100, 43_830_000)).toBe("<0.01%");
    expect(formatLineShare(2_893_129, 43_830_000)).toBe("6.60%");
  });
});

describe("MyPodsLineChart (The Loupe) component", () => {
  let container: HTMLDivElement | null = null;
  let root: ReturnType<typeof createRoot> | null = null;

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    container?.remove();
    container = null;
    vi.restoreAllMocks();
  });

  it("renders resting loupe cards, overview segments, harvestable badge, and click callback", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      width: 720,
      height: 166,
      top: 0,
      left: 0,
      bottom: 166,
      right: 720,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);

    const onSelect = vi.fn();
    const onHarvestableClick = vi.fn();
    const harvestableIndex = tv(3_000_000);
    const podLine = tv(40_000_000);
    const plots = [
      makePlot(1_000_000, 25_000, 25_000),
      makePlot(7_000_000, 1_000_000),
      makePlot(27_000_000, 1_000_000),
    ];

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <MyPodsLineChart
          plots={plots}
          harvestableIndex={harvestableIndex}
          podLine={podLine}
          onSegmentSelect={onSelect}
          onHarvestableClick={onHarvestableClick}
        />,
      );
    });

    expect(container.textContent).toContain("My Position in the Pod Line");
    expect(container.textContent).toContain("5.00% of line · 2 plots");

    const harvButton = Array.from(container.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("25.0K Harvestable"),
    );
    expect(harvButton).toBeTruthy();

    act(() => {
      harvButton?.click();
    });
    expect(onHarvestableClick).toHaveBeenCalledOnce();

    const overviewSegments = container.querySelectorAll("[data-podline-segment]");
    expect(overviewSegments).toHaveLength(2);

    const miniSlices = container.querySelectorAll("[data-loupe-mini-slice]");
    expect(miniSlices).toHaveLength(2);

    act(() => {
      (miniSlices[0] as HTMLElement).click();
    });
    expect(onSelect).toHaveBeenCalledWith(plots[1].index.toHuman());
  });

  it("mounts Loupe cards and SVG trapezoids after transitioning from isLoading=true to isLoading=false", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      width: 720,
      height: 166,
      top: 0,
      left: 0,
      bottom: 166,
      right: 720,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);

    const plots = [makePlot(7_000_000, 1_000_000), makePlot(27_000_000, 1_000_000)];
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(<MyPodsLineChart plots={[]} harvestableIndex={tv(0)} podLine={tv(0)} isLoading={true} />);
    });
    expect(container.querySelectorAll("[data-loupe-mini-slice]")).toHaveLength(0);

    act(() => {
      root?.render(
        <MyPodsLineChart plots={plots} harvestableIndex={tv(3_000_000)} podLine={tv(40_000_000)} isLoading={false} />,
      );
    });

    expect(container.querySelectorAll("[data-loupe-mini-slice]")).toHaveLength(2);
    expect(container.querySelectorAll("svg polygon")).toHaveLength(2);
  });
});
