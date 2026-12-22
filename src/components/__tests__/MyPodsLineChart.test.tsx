// @vitest-environment jsdom
import { TokenValue } from "@/classes/TokenValue";
import MyPodsLineChart from "@/components/MyPodsLineChart";
import {
  buildLiveLoupeZone,
  buildMiniBarSlices,
  buildPodLineAxisTicks,
  buildPodLineSegments,
  buildRestingLoupeZones,
  computeRestingCardLayouts,
  computeVisualBarSlices,
  extractPodEntries,
  findNearestMiniSlice,
  findNearestSegment,
  formatAxisPods,
  formatCompactPods,
  formatLineShare,
  resolveEffectivePodLine,
  resolveOverviewPointer,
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

function stubMatchMedia(isMobile = false) {
  const original = window.matchMedia;
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: isMobile,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  return () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: original,
    });
  };
}

describe("MyPodsLineChart (The Loupe) utilities", () => {
  it("positions owned plots proportionally along the Pod Line and merges sub-pixel touching gaps", () => {
    const harvestableIndex = tv(3_000_000);
    const podLine = tv(40_000_000);
    const plots = [
      // Plot 1 at place 4M (10%), 1M wide (2.5%)
      makePlot(7_000_000, 1_000_000),
      // Plot 2 within 0.05% gap (place 5.02M, gap = 20K)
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

  it("prevents dense micro-plot portfolios from chaining into inflated solid blocks (data and visual layers)", () => {
    const harvestableIndex = tv(0);
    const podLine = tv(1_000_000);
    // 220 1-Pod plots spaced 1,000 Pods apart = 0.022% actual ownership
    const plots = Array.from({ length: 220 }, (_, i) => makePlot(i * 1_000, 1));

    const segments = buildPodLineSegments(plots, harvestableIndex, podLine, 750);
    const totalRenderedWidthPercent = segments.reduce((sum, s) => sum + s.widthPercent, 0);
    expect(segments.length).toBeGreaterThan(100);
    expect(totalRenderedWidthPercent).toBeLessThan(1);

    // Visual layer encodes crowded sub-pixel runs with low density opacity rather than 100%-opaque solid blocks
    const visual = computeVisualBarSlices(segments, 1_000_000, 750, 2);
    expect(visual.every((v) => v.opacity < 0.25)).toBe(true);
    const effectiveOpaqueInkPercent = visual.reduce((sum, v) => sum + v.widthPercent * v.opacity, 0);
    expect(effectiveOpaqueInkPercent).toBeLessThan(4);

    // Meanwhile an isolated small plot keeps full opacity (1) and crisp minimum locator width
    const isolatedSegments = buildPodLineSegments([makePlot(500_000, 100)], harvestableIndex, podLine, 750);
    const isolatedVisual = computeVisualBarSlices(isolatedSegments, 1_000_000, 750, 2);
    expect(isolatedVisual).toHaveLength(1);
    expect(isolatedVisual[0].opacity).toBe(1);
    expect(isolatedVisual[0].minWidthPx).toBe(2);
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
    expect(zones[0].windowEnd).toBeLessThanOrEqual(zones[1].windowStart);
    expect(zones[1].windowEnd).toBeLessThanOrEqual(zones[2].windowStart);
    expect(zones[0].ownedPods).toBeCloseTo(500_000, 0);
    expect(zones[1].ownedPods).toBeCloseTo(550_000, 0);
    expect(zones[2].ownedPods).toBeCloseTo(600_000, 0);
  });

  it("never produces overlapping windows or duplicate plots when there are <= 3 adjacent clusters", () => {
    const podLine = tv(1_000_000);
    // Case A: two 100K plots separated by 5K (100K..200K and 205K..305K)
    const twoPlotZones = buildRestingLoupeZones(
      [makePlot(100_000, 100_000), makePlot(205_000, 100_000)],
      tv(0),
      podLine,
      3,
    );
    for (let i = 1; i < twoPlotZones.length; i += 1) {
      expect(twoPlotZones[i - 1].windowEnd).toBeLessThanOrEqual(twoPlotZones[i].windowStart);
    }
    const seenKeys = new Set<string>();
    for (const z of twoPlotZones) {
      for (const s of z.miniSlices) {
        for (const k of s.plotKeys) {
          expect(seenKeys.has(k)).toBe(false);
          seenKeys.add(k);
        }
      }
    }

    // Case B: continuous 20% span split by max-span rule into 2 adjacent clusters (0..14% and 14..20%)
    const continuousPlots = Array.from({ length: 20 }, (_, i) => makePlot(i * 10_000, 10_000));
    const splitZones = buildRestingLoupeZones(continuousPlots, tv(0), podLine, 3);
    expect(splitZones.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < splitZones.length; i += 1) {
      expect(splitZones[i - 1].windowEnd).toBeLessThanOrEqual(splitZones[i].windowStart);
    }
  });

  it("clips live loupe ownership to the displayed window and excludes boundary-touching plots", () => {
    const podLineNum = 1_000_000;
    // Plot A: 700K..740K (40K pods), Plot B touches right edge at 735K..750K
    const entries = extractPodEntries([makePlot(700_000, 40_000), makePlot(735_000, 15_000)], tv(0), podLineNum);
    // Live window centered at 720K with 3% width => 705K..735K (30K span)
    const live = buildLiveLoupeZone(entries, 720_000, podLineNum);
    expect(live.windowStart).toBeCloseTo(705_000, 0);
    expect(live.windowEnd).toBeCloseTo(735_000, 0);
    // Plot B only touches 735K boundary -> excluded (no zero-width slice!)
    expect(live.plots).toHaveLength(1);
    expect(live.miniSlices).toHaveLength(1);
    // Visible ownership inside 705K..735K is 30K, matching the displayed range
    expect(live.ownedPods).toBeCloseTo(30_000, 0);
    expect(live.miniSlices[0].ownedPods).toBeCloseTo(30_000, 0);
  });

  it("handles fractional small pod lines without empty-card contradictions", () => {
    const entries = extractPodEntries([makePlot(0, 0.25)], tv(0), 0.5);
    const live = buildLiveLoupeZone(entries, 0.1, 0.5);
    expect(live.plots).toHaveLength(1);
    expect(live.miniSlices).toHaveLength(1);
    expect(live.ownedPods).toBeGreaterThan(0);
  });

  it("handles partially harvestable plots starting before harvestableIndex", () => {
    // Plot starts at 2.8M with 500K total pods (200K harvestable, 300K unharvestable)
    const plot = makePlot(2_800_000, 500_000, 200_000);
    const entries = extractPodEntries([plot], tv(3_000_000), 10_000_000);
    expect(entries).toHaveLength(1);
    expect(entries[0].startPlace).toBe(0);
    expect(entries[0].endPlace).toBeCloseTo(300_000, 0);
    expect(entries[0].ownedPods).toBeCloseTo(300_000, 0);
  });

  it("resolves hover and click to the exact same plot inside merged segments and follows pointer on wide plots", () => {
    const podLine = tv(1_000_000);
    const plotA = makePlot(100_000, 10_000);
    const plotB = makePlot(111_000, 10_000);
    const entries = extractPodEntries([plotA, plotB], tv(0), 1_000_000);
    const zones = buildRestingLoupeZones([plotA, plotB], tv(0), podLine, 3);

    // Pointer at 116,000 (inside Plot B) resolves Plot B cleanly
    const resB = resolveOverviewPointer(116_000, 1_000_000, entries, zones);
    expect(resB.kind).toBe("rest");
    expect(resB.plotKey).toBe(plotB.index.toHuman());

    // Outside resting zones on a wide plot (e.g. 500K..600K), scrubbing follows pointer directly
    const widePlot = makePlot(500_000, 100_000);
    const wideEntries = extractPodEntries([widePlot], tv(0), 1_000_000);
    const resWide1 = resolveOverviewPointer(520_000, 1_000_000, wideEntries, []);
    const resWide2 = resolveOverviewPointer(580_000, 1_000_000, wideEntries, []);
    expect(resWide1.kind).toBe("live");
    expect(resWide2.kind).toBe("live");
    if (resWide1.kind === "live" && resWide2.kind === "live") {
      expect(resWide1.centerPlace).toBe(520_000);
      expect(resWide2.centerPlace).toBe(580_000);
    }

    // Direct ownership beats padded zone boundaries on 20 contiguous plots (137K belongs to plot 130K, not 140K)
    const contiguousPlots = Array.from({ length: 20 }, (_, i) => makePlot(i * 10_000, 10_000));
    const contigEntries = extractPodEntries(contiguousPlots, tv(0), 1_000_000);
    const contigZones = buildRestingLoupeZones(contiguousPlots, tv(0), podLine, 3);
    const res137 = resolveOverviewPointer(137_000, 1_000_000, contigEntries, contigZones);
    expect(res137.plotKey).toBe(contiguousPlots[13].index.toHuman());
  });

  it("centers 1- and 2-plot resting cards naturally without overlap or crossing", () => {
    const podLine = tv(40_000_000);
    const zones1 = buildRestingLoupeZones([makePlot(20_000_000, 400_000)], tv(0), podLine, 3);
    const layout1 = computeRestingCardLayouts(zones1, 760);
    const c1 = layout1.get(zones1[0].id);
    expect(c1).toBeTruthy();
    if (c1) {
      // Centered near 50% (380px)
      expect(c1.x + c1.width / 2).toBeCloseTo(380, -1);
    }

    const zones2 = buildRestingLoupeZones(
      [makePlot(1_600_000, 10_000), makePlot(20_000_000, 300_000)],
      tv(0),
      podLine,
      3,
    );
    const layout2 = computeRestingCardLayouts(zones2, 760);
    const left = layout2.get(zones2[0].id);
    const right = layout2.get(zones2[1].id);
    expect(left && right).toBeTruthy();
    if (left && right) {
      expect(left.x + left.width).toBeLessThanOrEqual(right.x);
      // Right card sits as close to 50% (380px) as the left card + 14px gap allows (404px vs far-right 630px)
      expect(Math.abs(right.x + right.width / 2 - 380)).toBeLessThan(30);
    }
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

  it("handles stale podLine snapshots by expanding effectivePodLine cleanly", () => {
    const effective = resolveEffectivePodLine([makePlot(10_500_000, 500_000)], tv(0), tv(10_000_000));
    expect(effective).toBe(11_000_000);
  });

  it("builds clean interior axis ticks and avoids 1000K / 1000M unit-boundary rounding bugs", () => {
    const ticks = buildPodLineAxisTicks(43_830_000);
    expect(ticks.map((t) => t.label)).toEqual(["10M", "20M", "30M"]);
    expect(formatCompactPods(999_600)).toBe("1.00M");
    expect(formatCompactPods(999_600_000)).toBe("1.00B");
    expect(formatCompactPods(99_950)).toBe("100K");
    expect(formatCompactPods(99_960_000)).toBe("100M");
    expect(formatAxisPods(999_960)).toBe("1M");
    expect(formatAxisPods(999_960_000)).toBe("1B");
    expect(formatCompactPods(43_830_000)).toBe("43.8M");
    expect(formatLineShare(100, 43_830_000)).toBe("<0.01%");
    expect(formatLineShare(2_893_129, 43_830_000)).toBe("6.60%");

    const segments = buildPodLineSegments([makePlot(20_000_000, 50_000)], tv(0), tv(100_000_000));
    expect(findNearestSegment(segments, 20.8, 2.5)?.id).toBe(segments[0].id);
    expect(findNearestSegment(segments, 35, 2.5)).toBeNull();
  });
});

describe("MyPodsLineChart (The Loupe) component", () => {
  let container: HTMLDivElement | null = null;
  let root: ReturnType<typeof createRoot> | null = null;
  let restoreMatchMedia: (() => void) | null = null;

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    container?.remove();
    container = null;
    restoreMatchMedia?.();
    restoreMatchMedia = null;
    vi.restoreAllMocks();
  });

  function mockLayoutRects(width = 720) {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      width,
      height: 162,
      top: 0,
      left: 0,
      bottom: 162,
      right: width,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
  }

  it("renders isolated stacking context, resting loupe cards, overview segments, harvestable badge, and click callback", () => {
    restoreMatchMedia = stubMatchMedia(false);
    mockLayoutRects(720);

    const onSelect = vi.fn();
    const onHarvestableClick = vi.fn();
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
          harvestableIndex={tv(3_000_000)}
          podLine={tv(40_000_000)}
          onSegmentSelect={onSelect}
          onHarvestableClick={onHarvestableClick}
        />,
      );
    });

    expect(container.firstElementChild?.className).toContain("isolate");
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

    expect(container.querySelectorAll("[data-podline-segment]")).toHaveLength(2);
    expect(container.querySelectorAll("[data-loupe-mini-slice]")).toHaveLength(2);

    // Click the first Loupe card directly (role="button")
    const loupeCards = container.querySelectorAll('[role="button"]');
    expect(loupeCards.length).toBe(2);
    act(() => {
      (loupeCards[0] as HTMLElement).click();
    });
    expect(onSelect).toHaveBeenCalledWith(plots[1].index.toHuman());
  });

  it("supports keyboard navigation on the overview bar (ArrowRight -> Enter -> Escape)", () => {
    restoreMatchMedia = stubMatchMedia(false);
    mockLayoutRects(720);

    const onSelect = vi.fn();
    const onHover = vi.fn();
    const plots = [makePlot(7_000_000, 1_000_000), makePlot(27_000_000, 1_000_000)];

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <MyPodsLineChart
          plots={plots}
          harvestableIndex={tv(3_000_000)}
          podLine={tv(40_000_000)}
          onSegmentHover={onHover}
          onSegmentSelect={onSelect}
        />,
      );
    });

    const slider = container.querySelector('[role="slider"]') as HTMLElement;
    expect(slider).toBeTruthy();

    act(() => {
      slider.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    act(() => {
      slider.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    act(() => {
      slider.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(onSelect).toHaveBeenCalledWith(plots[1].index.toHuman());

    act(() => {
      slider.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onHover).toHaveBeenLastCalledWith(null);
  });

  it("renders a Harvestable summary card (never an infinite skeleton) when loaded with podLine=0", () => {
    restoreMatchMedia = stubMatchMedia(false);
    const onHarvestableClick = vi.fn();

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <MyPodsLineChart
          plots={[makePlot(500_000, 15_000, 15_000)]}
          harvestableIndex={tv(1_000_000)}
          podLine={tv(0)}
          isLoading={false}
          onHarvestableClick={onHarvestableClick}
        />,
      );
    });

    expect(container.textContent).toContain("All of your Pods are Harvestable");
    const btn = container.querySelector("button");
    expect(btn?.textContent).toContain("15.0K Harvestable");
    act(() => {
      btn?.click();
    });
    expect(onHarvestableClick).toHaveBeenCalledOnce();

    // When loaded with podLine=0 and BOTH harvestable + unharvestable pods (stale zero snapshot),
    // never falsely claim "All of your Pods are Harvestable"
    act(() => {
      root?.render(
        <MyPodsLineChart
          plots={[makePlot(500_000, 15_000, 15_000), makePlot(2_000_000, 50_000, 0)]}
          harvestableIndex={tv(1_000_000)}
          podLine={tv(0)}
          isLoading={false}
        />,
      );
    });
    expect(container.innerHTML).toBe("");

    // And when loaded with 0 plots and 0 harvestable pods, renders nothing instead of a skeleton
    act(() => {
      root?.render(<MyPodsLineChart plots={[]} harvestableIndex={tv(0)} podLine={tv(0)} isLoading={false} />);
    });
    expect(container.innerHTML).toBe("");
  });

  it("generates unique SVG gradient IDs across multiple mounted chart instances", () => {
    restoreMatchMedia = stubMatchMedia(false);
    mockLayoutRects(720);

    const plots = [makePlot(7_000_000, 1_000_000)];
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <>
          <MyPodsLineChart plots={plots} harvestableIndex={tv(0)} podLine={tv(40_000_000)} />
          <MyPodsLineChart plots={plots} harvestableIndex={tv(0)} podLine={tv(40_000_000)} />
        </>,
      );
    });

    const ids = Array.from(container.querySelectorAll("linearGradient")).map((el) => el.id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
  });

  it("mounts Loupe cards and SVG trapezoids after transitioning from isLoading=true to isLoading=false", () => {
    restoreMatchMedia = stubMatchMedia(false);
    mockLayoutRects(720);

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

  it("clears mobile hover highlights on pointercancel and when plots change", () => {
    restoreMatchMedia = stubMatchMedia(true);
    mockLayoutRects(340);

    const onHover = vi.fn();
    const plots = [makePlot(5_000_000, 1_000_000), makePlot(30_000_000, 1_000_000)];

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <MyPodsLineChart plots={plots} harvestableIndex={tv(0)} podLine={tv(40_000_000)} onSegmentHover={onHover} />,
      );
    });

    const slider = container.querySelector('[role="slider"]') as HTMLElement;
    act(() => {
      slider.dispatchEvent(new MouseEvent("pointerdown", { clientX: 50, bubbles: true }));
    });
    expect(onHover).toHaveBeenCalledWith([plots[0].index.toHuman()]);

    act(() => {
      slider.dispatchEvent(new Event("pointercancel", { bubbles: true }));
    });
    expect(onHover).toHaveBeenLastCalledWith(null);

    // Mini-bar pointercancel followed immediately by bubbling pointerout (React's synthetic onPointerLeave)
    // must NOT restore zone hover keys
    const miniBar = container.querySelector("[data-loupe-mini-slice]")?.parentElement as HTMLElement;
    expect(miniBar).toBeTruthy();
    act(() => {
      miniBar.dispatchEvent(new MouseEvent("pointermove", { clientX: 50, bubbles: true }));
    });
    expect(onHover).toHaveBeenLastCalledWith([plots[0].index.toHuman()]);
    act(() => {
      miniBar.dispatchEvent(new Event("pointercancel", { bubbles: true }));
    });
    act(() => {
      miniBar.dispatchEvent(new MouseEvent("pointerout", { bubbles: true }));
    });
    expect(onHover).toHaveBeenLastCalledWith(null);

    // Mobile card activation jumps to the currently inspected plot rather than always zone.plotKeys[0]
    const onSelect = vi.fn();
    act(() => {
      root?.render(
        <MyPodsLineChart
          plots={[makePlot(5_000_000, 100_000), makePlot(5_300_000, 100_000)]}
          harvestableIndex={tv(0)}
          podLine={tv(40_000_000)}
          onSegmentHover={onHover}
          onSegmentSelect={onSelect}
        />,
      );
    });
    const mobileMiniBar = container.querySelector("[data-loupe-mini-slice]")?.parentElement as HTMLElement;
    act(() => {
      // Hover near the right plot inside the 340px mobile card mini-bar
      mobileMiniBar.dispatchEvent(new MouseEvent("pointermove", { clientX: 280, bubbles: true }));
    });
    const mobileCard = container.querySelector('[role="button"]') as HTMLElement;
    act(() => {
      mobileCard.click();
    });
    expect(onSelect).toHaveBeenCalledWith("5300000");
  });

  it("preserves density opacity when highlighting dense micro-plot zones, aligns mini-bar hover/click, and hits exact SVG edges", () => {
    restoreMatchMedia = stubMatchMedia(false);
    mockLayoutRects(750);

    // 1. Dense 220 micro-plot portfolio keeps low density opacity even when zone is highlighted
    const densePlots = Array.from({ length: 220 }, (_, i) => makePlot(i * 1_000, 1));
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(<MyPodsLineChart plots={densePlots} harvestableIndex={tv(0)} podLine={tv(1_000_000)} />);
    });

    const denseCard = container.querySelector('[role="button"]') as HTMLElement;
    act(() => {
      denseCard.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    });
    const highlightedSegments = Array.from(container.querySelectorAll("[data-podline-segment]")) as HTMLElement[];
    expect(highlightedSegments.length).toBeGreaterThan(0);
    expect(highlightedSegments.every((el) => Number(el.style.opacity) < 0.25)).toBe(true);

    // 2. Exact SVG trapezoid endpoints at x=0 and x=stageWidth without inward clamping
    const edgePlots = [makePlot(0, 50_000), makePlot(950_000, 50_000)];
    act(() => {
      root?.render(<MyPodsLineChart plots={edgePlots} harvestableIndex={tv(0)} podLine={tv(1_000_000)} />);
    });
    const lines = Array.from(container.querySelectorAll("svg line"));
    const x2Values = lines.map((l) => Number(l.getAttribute("x2")));
    expect(x2Values).toContain(0);
    expect(x2Values).toContain(750);

    // 3. Mini-bar hover and click resolve the exact same target even in gaps between two plots
    const onHover = vi.fn();
    const onSelect = vi.fn();
    const gapPlots = [makePlot(100_000, 1_000), makePlot(110_000, 1_000)];
    act(() => {
      root?.render(
        <MyPodsLineChart
          plots={gapPlots}
          harvestableIndex={tv(0)}
          podLine={tv(1_000_000)}
          onSegmentHover={onHover}
          onSegmentSelect={onSelect}
        />,
      );
    });
    const miniBar = container.querySelector("[data-loupe-mini-slice]")?.parentElement as HTMLElement;
    // Test pointer at 73% of 750px mock width (547.5px) — hover and click use the exact same snap radius
    act(() => {
      miniBar.dispatchEvent(new MouseEvent("pointermove", { clientX: 547.5, bubbles: true }));
    });
    const hoveredAfterMove = onHover.mock.calls[onHover.mock.calls.length - 1]?.[0] as string[];
    act(() => {
      miniBar.dispatchEvent(new MouseEvent("click", { clientX: 547.5, bubbles: true }));
    });
    const clickedKey = onSelect.mock.calls[onSelect.mock.calls.length - 1]?.[0] as string;
    expect(hoveredAfterMove).toContain(clickedKey);
    // If hover resolved a single plot, click must select that exact plot; if gap fell back to zone, click picks zone[0]
    if (hoveredAfterMove.length === 1) {
      expect(clickedKey).toBe(hoveredAfterMove[0]);
    } else {
      expect(clickedKey).toBe(gapPlots[0].index.toHuman());
    }
  });

  it("reconciles removed selected plot and keyboard index when portfolio shrinks within the same zone", () => {
    restoreMatchMedia = stubMatchMedia(false);
    mockLayoutRects(720);

    const onSelect = vi.fn();
    const onHover = vi.fn();
    const plot1 = makePlot(5_000_000, 100_000);
    const plot2 = makePlot(5_200_000, 100_000);

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <MyPodsLineChart
          plots={[plot1, plot2]}
          harvestableIndex={tv(0)}
          podLine={tv(40_000_000)}
          onSegmentHover={onHover}
          onSegmentSelect={onSelect}
        />,
      );
    });

    const slider = container.querySelector('[role="slider"]') as HTMLElement;
    // Focus plot2 (index 1)
    act(() => {
      slider.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    act(() => {
      slider.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(slider.getAttribute("aria-valuenow")).toBe("1");

    // Remove plot2 while keeping plot1 (same resting zone ID!)
    act(() => {
      root?.render(
        <MyPodsLineChart
          plots={[plot1]}
          harvestableIndex={tv(0)}
          podLine={tv(40_000_000)}
          onSegmentHover={onHover}
          onSegmentSelect={onSelect}
        />,
      );
    });

    expect(slider.getAttribute("aria-valuemax")).toBe("0");
    expect(Number(slider.getAttribute("aria-valuenow"))).toBeLessThanOrEqual(0);
    expect(onHover).toHaveBeenLastCalledWith(null);

    // Pressing Enter now must select remaining plot1, never the removed plot2
    act(() => {
      slider.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(onSelect).toHaveBeenCalledWith(plot1.index.toHuman());
  });
});
