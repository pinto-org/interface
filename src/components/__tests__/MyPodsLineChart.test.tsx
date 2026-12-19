// @vitest-environment jsdom
import { TokenValue } from "@/classes/TokenValue";
import MyPodsLineChart from "@/components/MyPodsLineChart";
import {
  buildPodLineAxisTicks,
  buildPodLineSegments,
  findNearestSegment,
  formatCompactPods,
  formatLineShare,
  selectIndicatorLineSegments,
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

describe("MyPodsLineChart utilities", () => {
  it("positions owned plots proportionally along the Pod Line and only merges sub-pixel gaps", () => {
    const harvestableIndex = tv(3_000_000);
    const podLine = tv(40_000_000);
    const plots = [
      // Plot 1 at place 4M (10%), 1M wide (2.5%)
      makePlot(7_000_000, 1_000_000),
      // Plot 2 touching Plot 1 within 0.15% gap (place 5.02M, gap = 20K = 0.05%)
      makePlot(8_020_000, 500_000),
      // Plot 3 far away at place 20M (50%), 2M wide (5%)
      makePlot(23_000_000, 2_000_000),
    ];

    const segments = buildPodLineSegments(plots, harvestableIndex, podLine);
    expect(segments).toHaveLength(2);

    // First segment merges plots 1 & 2 while keeping exact ownedPods sum (1.5M, NOT 1.52M)
    expect(segments[0].plots).toHaveLength(2);
    expect(segments[0].ownedPods).toBeCloseTo(1_500_000, 0);
    expect(segments[0].leftPercent).toBeCloseTo(10, 2);

    // Second segment stays distinct
    expect(segments[1].plots).toHaveLength(1);
    expect(segments[1].leftPercent).toBeCloseTo(50, 2);
    expect(segments[1].widthPercent).toBeCloseTo(5, 2);
  });

  it("skips fully harvestable plots from unharvested bar segments", () => {
    const harvestableIndex = tv(3_000_000);
    const podLine = tv(40_000_000);
    const plots = [makePlot(1_000_000, 50_000, 50_000), makePlot(13_000_000, 100_000, 0)];

    const segments = buildPodLineSegments(plots, harvestableIndex, podLine);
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

  it("deduplicates static indicator lines when segments are nearly overlapping, keeping the larger one", () => {
    const harvestableIndex = tv(0);
    const podLine = tv(100_000_000);
    const plots = [
      makePlot(10_000_000, 100_000), // center 10.05%
      makePlot(10_300_000, 250_000), // center 10.425% (within 0.65% of previous, larger)
      makePlot(50_000_000, 100_000), // center 50.05%
    ];
    const segments = buildPodLineSegments(plots, harvestableIndex, podLine);
    expect(segments).toHaveLength(3);

    const ticks = selectIndicatorLineSegments(segments);
    expect(ticks).toHaveLength(2);
    expect(ticks[0].ownedPods).toBeCloseTo(250_000, 0);
    expect(ticks[1].ownedPods).toBeCloseTo(100_000, 0);
  });

  it("snaps pointer lookups to nearby narrow segments", () => {
    const segments = buildPodLineSegments([makePlot(20_000_000, 50_000)], tv(0), tv(100_000_000));
    expect(findNearestSegment(segments, 20.8, 2.5)?.id).toBe(segments[0].id);
    expect(findNearestSegment(segments, 35, 2.5)).toBeNull();
  });

  it("formats compact pod counts and tiny shares cleanly", () => {
    expect(formatCompactPods(43_830_000)).toBe("43.8M");
    expect(formatCompactPods(1_982_971)).toBe("1.98M");
    expect(formatCompactPods(403_750)).toBe("404K");
    expect(formatLineShare(100, 43_830_000)).toBe("<0.01%");
    expect(formatLineShare(2_893_129, 43_830_000)).toBe("6.60%");
  });
});

describe("MyPodsLineChart component", () => {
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
  });

  it("renders summary share, owned segments, harvestable badge, and click callback", () => {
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

    const renderedSegments = container.querySelectorAll("[data-podline-segment]");
    expect(renderedSegments).toHaveLength(2);
  });
});
