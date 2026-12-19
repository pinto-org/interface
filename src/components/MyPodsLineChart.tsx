import { TokenValue } from "@/classes/TokenValue";
import TextSkeleton from "@/components/TextSkeleton";
import useIsMobile from "@/hooks/display/useIsMobile";
import { formatter } from "@/utils/format";
import { Plot } from "@/utils/types";
import { cn } from "@/utils/utils";
import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type LoupeMiniSlice,
  type LoupeZone,
  buildLiveLoupeZone,
  buildPodLineAxisTicks,
  buildPodLineSegments,
  buildRestingLoupeZones,
  extractPodEntries,
  findNearestMiniSlice,
  findNearestSegment,
  formatAxisPods,
  formatCompactPods,
  formatLineShare,
  formatPositionPercent,
  formatRangeLabel,
  getPlotEffectiveTemp,
} from "./MyPodsLineChart.utils";

interface MyPodsLineChartProps {
  plots: Plot[];
  harvestableIndex: TokenValue;
  podLine: TokenValue;
  isLoading?: boolean;
  /** Plot index key (`plot.index.toHuman()`) currently hovered in PlotsTable */
  hoveredPlotKey?: string | null;
  /** Called when a user hovers/leaves a segment or loupe in the chart */
  onSegmentHover?: (plotKeys: string[] | null) => void;
  /** Called when a user clicks a segment or loupe slice (passes plot key to scroll/highlight) */
  onSegmentSelect?: (plotKey: string) => void;
  /** Called when the harvestable pill is clicked */
  onHarvestableClick?: () => void;
  className?: string;
}

type InspectState =
  | { mode: "idle" }
  | { mode: "rest"; zoneId: string; sliceId: string | null }
  | { mode: "live"; centerPlace: number; sliceId: string | null };

const DESKTOP_CARD_HEIGHT = 86;
const MOBILE_CARD_HEIGHT = 88;
const BRIDGE_HEIGHT = 38;
const BAR_HEIGHT = 32;
const CARD_GAP = 14;
const MIN_OVERVIEW_SLICE_PX = 2;
const MIN_MINI_SLICE_PX = 4;
const MIN_BRACKET_PX = 8;

interface CardLayout {
  x: number;
  width: number;
  sourceX0: number;
  sourceX1: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function getTrapezoidPoints(layout: CardLayout, cardH: number, barY: number, stageWidth: number) {
  // Align top corners with the exact flat bottom tangent of the `rounded-xl` (12px) card,
  // tucked 2px behind the solid white card so there is never a subpixel seam.
  const cornerInset = Math.min(12, Math.max(4, layout.width / 4));
  const topLeft = layout.x + cornerInset;
  const topRight = layout.x + layout.width - cornerInset;
  const topY = cardH - 2;

  // Tuck bottom corners 5px behind the `rounded-lg` (8px) overview bar (which sits at z-20 above
  // this z-10 connector SVG), keeping diagonal lines aligned with the amber bracket corners.
  const botLeft = clamp(layout.sourceX0, 2, Math.max(2, stageWidth - 4));
  const botRight = clamp(Math.max(layout.sourceX1, botLeft + 2), botLeft + 2, Math.max(4, stageWidth - 2));
  const botY = barY + 5;

  return {
    topLeft,
    topRight,
    topY,
    botLeft,
    botRight,
    botY,
    points: `${topLeft},${topY} ${topRight},${topY} ${botRight},${botY} ${botLeft},${botY}`,
  };
}

function getSourceBracket(zone: LoupeZone, containerWidth: number): { x0: number; x1: number } {
  const rawX0 = zone.startFrac * containerWidth;
  const rawX1 = zone.endFrac * containerWidth;
  if (rawX1 - rawX0 >= MIN_BRACKET_PX) {
    return { x0: rawX0, x1: rawX1 };
  }
  const center = (rawX0 + rawX1) / 2;
  const half = MIN_BRACKET_PX / 2;
  const x0 = clamp(center - half, 0, Math.max(0, containerWidth - MIN_BRACKET_PX));
  return { x0, x1: Math.min(containerWidth, x0 + MIN_BRACKET_PX) };
}

function computeRestingCardLayouts(zones: LoupeZone[], containerWidth: number): Map<string, CardLayout> {
  const map = new Map<string, CardLayout>();
  const n = zones.length;
  if (n === 0 || containerWidth <= 0) return map;

  const maxCardW = n === 1 ? Math.min(340, containerWidth) : Math.min(260, (containerWidth - (n - 1) * CARD_GAP) / n);
  const cardW = Math.max(120, Math.min(maxCardW, (containerWidth - (n - 1) * CARD_GAP) / n));
  const maxX = Math.max(0, containerWidth - cardW);

  const brackets = zones.map((zone) => getSourceBracket(zone, containerWidth));

  // Center each card directly over its source zone, then relax collisions left-to-right and right-to-left
  // so 1- and 2-plot wallets stay centered right above their plots while 3-zone wallets never overlap.
  const xs = brackets.map(({ x0, x1 }) => clamp((x0 + x1) / 2 - cardW / 2, 0, maxX));
  for (let i = 1; i < n; i += 1) {
    xs[i] = Math.max(xs[i], xs[i - 1] + cardW + CARD_GAP);
  }
  if (xs[n - 1] > maxX) {
    xs[n - 1] = maxX;
    for (let i = n - 2; i >= 0; i -= 1) {
      xs[i] = Math.min(xs[i], xs[i + 1] - cardW - CARD_GAP);
    }
  }

  zones.forEach((zone, idx) => {
    const { x0, x1 } = brackets[idx];
    map.set(zone.id, { x: clamp(xs[idx], 0, maxX), width: cardW, sourceX0: x0, sourceX1: x1 });
  });

  return map;
}

interface LoupeCardProps {
  zone: LoupeZone;
  podLineNum: number;
  isActive: boolean;
  isDimmed: boolean;
  activeSlice: LoupeMiniSlice | null;
  highlightedPlotKey: string | null;
  style: React.CSSProperties;
  onCardEnter: () => void;
  onCardLeave: () => void;
  onMiniBarMove: (slice: LoupeMiniSlice | null) => void;
  onMiniBarClick: (slice: LoupeMiniSlice | null) => void;
}

function LoupeCard({
  zone,
  podLineNum,
  isActive,
  isDimmed,
  activeSlice,
  highlightedPlotKey,
  style,
  onCardEnter,
  onCardLeave,
  onMiniBarMove,
  onMiniBarClick,
}: LoupeCardProps) {
  const miniBarRef = useRef<HTMLDivElement>(null);

  const handleMiniPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = miniBarRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100);
    onMiniBarMove(findNearestMiniSlice(zone.miniSlices, pct, 8));
  };

  const handleMiniClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = miniBarRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) {
      onMiniBarClick(activeSlice ?? zone.miniSlices[0] ?? null);
      return;
    }
    const pct = clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100);
    const nearest = findNearestMiniSlice(zone.miniSlices, pct, 12);
    onMiniBarClick(nearest ?? activeSlice ?? zone.miniSlices[0] ?? null);
  };

  // Resolve header & detail line (either inspected sub-slice or whole zone)
  const inspectedSlice =
    activeSlice ??
    (highlightedPlotKey ? zone.miniSlices.find((s) => s.plotKeys.includes(highlightedPlotKey)) ?? null : null);

  const hasPlots = zone.plots.length > 0;
  const rangeText = hasPlots
    ? formatRangeLabel(
        inspectedSlice ? inspectedSlice.startPlace : zone.dataStart,
        inspectedSlice ? inspectedSlice.endPlace : zone.dataEnd,
      )
    : formatRangeLabel(zone.windowStart, zone.windowEnd);

  const podsValue = inspectedSlice ? inspectedSlice.ownedPods : zone.ownedPods;
  const plotCount = inspectedSlice ? inspectedSlice.plots.length : zone.plots.length;

  const singlePlotTemp = useMemo(() => {
    if (inspectedSlice && inspectedSlice.plots.length === 1) {
      return getPlotEffectiveTemp(inspectedSlice.plots[0]);
    }
    if (!inspectedSlice && zone.plots.length === 1) {
      return getPlotEffectiveTemp(zone.plots[0]);
    }
    return null;
  }, [inspectedSlice, zone.plots]);

  const detailLine = useMemo(() => {
    if (!hasPlots) return "No owned plots in this window";
    const parts: string[] = [];
    parts.push(`${plotCount} ${plotCount === 1 ? "plot" : "plots"}`);
    parts.push(`${formatLineShare(podsValue, podLineNum)} of line`);
    if (singlePlotTemp !== null) {
      parts.push(`${formatter.number(singlePlotTemp, { minValue: 0.01 })}% Temp`);
    } else {
      parts.push(
        `${formatPositionPercent(inspectedSlice ? inspectedSlice.startPlace : zone.dataStart, podLineNum)} in line`,
      );
    }
    return parts.join(" · ");
  }, [hasPlots, plotCount, podsValue, podLineNum, singlePlotTemp, inspectedSlice, zone.dataStart]);

  return (
    <div
      className={cn(
        "absolute top-0 box-border rounded-xl bg-white px-3 py-2.5 transition-[border-color,box-shadow,opacity] duration-75 select-none cursor-pointer",
        isActive
          ? "border-[1.5px] border-pinto-warning-orange shadow-[0_6px_20px_-6px_rgba(237,122,0,0.28)] z-30"
          : "border border-pinto-gray-2/90 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.08)] hover:border-pinto-green-4/70 z-20",
        isDimmed && "opacity-30",
      )}
      style={style}
      onMouseEnter={onCardEnter}
      onMouseLeave={onCardLeave}
      onClick={() => onMiniBarClick(inspectedSlice ?? zone.miniSlices[0] ?? null)}
    >
      {/* Primary header line */}
      <div className="flex items-baseline justify-between gap-2 text-xs leading-tight truncate">
        <span className="font-semibold text-pinto-primary truncate">{rangeText}</span>
        <span className={cn("shrink-0 font-medium", isActive ? "text-pinto-warning-orange" : "text-pinto-gray-6")}>
          {hasPlots ? `${formatCompactPods(podsValue)} Pods` : "Empty"}
        </span>
      </div>

      {/* Magnified mini-bar */}
      <div
        ref={miniBarRef}
        className="relative mt-2 h-6 w-full rounded-[6px] bg-[#ECE8DF] overflow-hidden cursor-pointer"
        onPointerMove={handleMiniPointerMove}
        onPointerLeave={() => onMiniBarMove(null)}
        onClick={handleMiniClick}
      >
        {zone.miniSlices.map((slice) => {
          const sliceActive =
            isActive &&
            (inspectedSlice?.id === slice.id ||
              (highlightedPlotKey !== null && slice.plotKeys.includes(highlightedPlotKey)));
          return (
            <div
              key={`mini-${slice.id}`}
              data-loupe-mini-slice={slice.id}
              className={cn(
                "absolute inset-y-0 transition-colors duration-100",
                sliceActive ? "bg-pinto-warning-orange z-20" : "bg-pinto-green-3 hover:bg-pinto-green-4 z-10",
              )}
              style={{
                left: `clamp(0px, ${slice.leftPercent}%, calc(100% - max(${slice.widthPercent}%, ${MIN_MINI_SLICE_PX}px)))`,
                width: `${slice.widthPercent}%`,
                minWidth: `${MIN_MINI_SLICE_PX}px`,
              }}
            />
          );
        })}
      </div>

      {/* Extra details line (reserved height so card never shifts) */}
      <div
        className={cn(
          "mt-1.5 text-[11px] leading-tight truncate transition-colors duration-150",
          isActive ? "text-pinto-primary/85 font-medium" : "text-pinto-gray-4",
        )}
      >
        {detailLine}
      </div>
    </div>
  );
}

export default function MyPodsLineChart({
  plots,
  harvestableIndex,
  podLine,
  isLoading = false,
  hoveredPlotKey = null,
  onSegmentHover,
  onSegmentSelect,
  onHarvestableClick,
  className,
}: MyPodsLineChartProps) {
  const isMobile = useIsMobile();
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState(0);
  const [inspect, setInspect] = useState<InspectState>({ mode: "idle" });
  const [mobileSelectedZoneId, setMobileSelectedZoneId] = useState<string | null>(null);
  const lastHoveredKeysRef = useRef<string>("");

  const podLineNum = podLine.toNumber();

  // Measure shared responsive stage width whenever the stage node mounts (including after loading finishes)
  useEffect(() => {
    if (!stageEl) return;

    const update = () => {
      const next = stageEl.getBoundingClientRect().width;
      if (next > 0) setStageWidth(next);
    };
    update();

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(update);
      ro.observe(stageEl);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [stageEl]);

  const entries = useMemo(
    () => extractPodEntries(plots, harvestableIndex, podLineNum),
    [plots, harvestableIndex, podLineNum],
  );

  const overviewSegments = useMemo(
    () => buildPodLineSegments(plots, harvestableIndex, podLine),
    [plots, harvestableIndex, podLine],
  );

  const restingZones = useMemo(
    () => buildRestingLoupeZones(plots, harvestableIndex, podLine, 3),
    [plots, harvestableIndex, podLine],
  );

  const axisTicks = useMemo(() => buildPodLineAxisTicks(podLineNum), [podLineNum]);

  const { totalUnharvestablePods, totalHarvestablePods, unharvestablePlotCount } = useMemo(() => {
    let unharv = 0;
    let harv = 0;
    let count = 0;
    for (const p of plots) {
      const u = p.unharvestablePods?.toNumber() ?? 0;
      const h = p.harvestablePods?.toNumber() ?? 0;
      if (u > 0) {
        unharv += u;
        count += 1;
      }
      if (h > 0) harv += h;
    }
    return {
      totalUnharvestablePods: unharv,
      totalHarvestablePods: harv,
      unharvestablePlotCount: count,
    };
  }, [plots]);

  const emitHoverKeys = useCallback(
    (keys: string[] | null) => {
      const sig = keys ? keys.join(",") : "";
      if (sig === lastHoveredKeysRef.current) return;
      lastHoveredKeysRef.current = sig;
      startTransition(() => {
        onSegmentHover?.(keys);
      });
    },
    [onSegmentHover],
  );

  // Resolve reverse highlighting from PlotsTable row hover when chart itself is idle
  const effectiveInspect = useMemo<InspectState>(() => {
    if (inspect.mode !== "idle") return inspect;
    if (hoveredPlotKey) {
      const matchingZone = restingZones.find((z) => z.plotKeys.includes(hoveredPlotKey));
      if (matchingZone) {
        const matchingSlice = matchingZone.miniSlices.find((s) => s.plotKeys.includes(hoveredPlotKey));
        return { mode: "rest", zoneId: matchingZone.id, sliceId: matchingSlice?.id ?? null };
      }
      const entry = entries.find((e) => e.key === hoveredPlotKey);
      if (entry) {
        return { mode: "live", centerPlace: (entry.startPlace + entry.endPlace) / 2, sliceId: entry.key };
      }
    }
    return { mode: "idle" };
  }, [inspect, hoveredPlotKey, restingZones, entries]);

  // Build live loupe zone when scrubbing outside resting zones (or hovering an un-louped table row)
  const liveZone = useMemo<LoupeZone | null>(() => {
    if (effectiveInspect.mode !== "live" || podLineNum <= 0) return null;
    return buildLiveLoupeZone(entries, effectiveInspect.centerPlace, podLineNum);
  }, [effectiveInspect, entries, podLineNum]);

  const cardH = isMobile ? MOBILE_CARD_HEIGHT : DESKTOP_CARD_HEIGHT;
  const barY = cardH + BRIDGE_HEIGHT;
  const svgHeight = barY + BAR_HEIGHT;

  // Desktop resting card layouts
  const restingLayouts = useMemo(
    () => (isMobile ? new Map<string, CardLayout>() : computeRestingCardLayouts(restingZones, stageWidth)),
    [isMobile, restingZones, stageWidth],
  );

  // Live card layout on desktop (clamped within stageWidth)
  const liveLayout = useMemo<CardLayout | null>(() => {
    if (!liveZone || stageWidth <= 0) return null;
    const { x0, x1 } = getSourceBracket(liveZone, stageWidth);
    if (isMobile) {
      return { x: 0, width: stageWidth, sourceX0: x0, sourceX1: x1 };
    }
    const cardW = Math.min(280, Math.max(200, stageWidth * 0.34));
    const center = (x0 + x1) / 2;
    const x = clamp(center - cardW / 2, 0, Math.max(0, stageWidth - cardW));
    return { x, width: cardW, sourceX0: x0, sourceX1: x1 };
  }, [liveZone, stageWidth, isMobile]);

  // Determine which resting zones overlap the active live loupe so we cleanly hide colliding ones
  const hiddenRestingIds = useMemo(() => {
    const hidden = new Set<string>();
    if (!liveLayout || isMobile) return hidden;
    const liveLeft = liveLayout.x - 8;
    const liveRight = liveLayout.x + liveLayout.width + 8;
    const liveCenter = (liveLayout.sourceX0 + liveLayout.sourceX1) / 2;

    for (const zone of restingZones) {
      const layout = restingLayouts.get(zone.id);
      if (!layout) continue;
      const cardOverlaps = layout.x < liveRight && layout.x + layout.width > liveLeft;
      const restCenter = (layout.sourceX0 + layout.sourceX1) / 2;
      const restCardCenter = layout.x + layout.width / 2;
      const liveCardCenter = liveLayout.x + liveLayout.width / 2;
      const connectorsCross =
        (restCenter < liveCenter && restCardCenter > liveCardCenter) ||
        (restCenter > liveCenter && restCardCenter < liveCardCenter);
      if (cardOverlaps || connectorsCross) {
        hidden.add(zone.id);
      }
    }
    return hidden;
  }, [liveLayout, isMobile, restingZones, restingLayouts]);

  // Mobile active zone (defaults to earliest resting zone, or scrubbed live zone)
  const mobileActiveZone = useMemo<LoupeZone | null>(() => {
    if (!isMobile) return null;
    if (liveZone) return liveZone;
    if (effectiveInspect.mode === "rest") {
      return restingZones.find((z) => z.id === effectiveInspect.zoneId) ?? restingZones[0] ?? null;
    }
    if (mobileSelectedZoneId) {
      return restingZones.find((z) => z.id === mobileSelectedZoneId) ?? restingZones[0] ?? null;
    }
    return restingZones[0] ?? null;
  }, [isMobile, liveZone, effectiveInspect, restingZones, mobileSelectedZoneId]);

  // Resolve pointer position on the overview bar into either a matching resting zone or a live loupe
  const inspectOverviewAtClientX = useCallback(
    (clientX: number) => {
      const rect = barRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || podLineNum <= 0) return;
      const frac = clamp((clientX - rect.left) / rect.width, 0, 1);
      const pct = frac * 100;
      const place = frac * podLineNum;

      // Check if pointer is inside (or close to) a resting zone's source bracket
      let matchedZone: LoupeZone | null = null;
      let bestDist = Number.POSITIVE_INFINITY;
      for (const zone of restingZones) {
        const hitPad = 0.008; // ~0.8% generous bracket hit tolerance
        if (frac >= zone.startFrac - hitPad && frac <= zone.endFrac + hitPad) {
          const dist = Math.abs(frac - (zone.startFrac + zone.endFrac) / 2);
          if (dist < bestDist) {
            bestDist = dist;
            matchedZone = zone;
          }
        }
      }

      if (matchedZone) {
        const relPct = clamp(
          ((place - matchedZone.windowStart) / Math.max(1, matchedZone.windowEnd - matchedZone.windowStart)) * 100,
          0,
          100,
        );
        const nearestSlice = findNearestMiniSlice(matchedZone.miniSlices, relPct, 10);
        setInspect({ mode: "rest", zoneId: matchedZone.id, sliceId: nearestSlice?.id ?? null });
        if (isMobile) setMobileSelectedZoneId(matchedZone.id);
        emitHoverKeys(nearestSlice ? nearestSlice.plotKeys : matchedZone.plotKeys);
        return;
      }

      // Snap to nearest owned segment if close so tiny isolated plots (e.g. 99.2%) center neatly in the live loupe
      const nearestSeg = findNearestSegment(overviewSegments, pct, 2.5);
      const targetPlace = nearestSeg ? (nearestSeg.startPlace + nearestSeg.endPlace) / 2 : place;
      setInspect({ mode: "live", centerPlace: targetPlace, sliceId: nearestSeg?.id ?? null });
      emitHoverKeys(nearestSeg ? nearestSeg.plotKeys : null);
    },
    [podLineNum, restingZones, overviewSegments, isMobile, emitHoverKeys],
  );

  const handleBarPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (isMobile && e.buttons === 0) return;
      inspectOverviewAtClientX(e.clientX);
    },
    [isMobile, inspectOverviewAtClientX],
  );

  const handleBarClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = barRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || podLineNum <= 0) return;
      const frac = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      const pct = frac * 100;

      if (isMobile) {
        inspectOverviewAtClientX(e.clientX);
        return;
      }

      const nearestSeg = findNearestSegment(overviewSegments, pct, 2.5);
      if (nearestSeg) {
        onSegmentSelect?.(nearestSeg.plotKeys[0]);
      }
    },
    [podLineNum, isMobile, inspectOverviewAtClientX, overviewSegments, onSegmentSelect],
  );

  const handleStageLeave = useCallback(() => {
    if (isMobile) return;
    setInspect({ mode: "idle" });
    emitHoverKeys(null);
  }, [isMobile, emitHoverKeys]);

  const earliestEntry = entries[0] ?? null;
  const furthestEntry = entries[entries.length - 1] ?? null;

  if (isLoading || podLineNum <= 0) {
    return (
      <div className={cn("rounded-[1rem] border border-pinto-gray-2 bg-pinto-off-white p-4 sm:p-5 mb-4", className)}>
        <TextSkeleton loading height="body" className="w-48 mb-3" />
        <TextSkeleton loading height="h3" className="w-full h-36" />
      </div>
    );
  }

  const lineShareLabel = formatLineShare(totalUnharvestablePods, podLineNum);

  return (
    <div
      className={cn(
        "rounded-[1rem] border border-pinto-gray-2 bg-pinto-off-white p-4 sm:p-5 mb-4 select-none",
        className,
      )}
    >
      {/* Top header + legend */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <div className="pinto-sm-bold sm:pinto-body text-pinto-primary">My Position in the Pod Line</div>
          <span className="inline-flex items-center rounded-full bg-pinto-green-1 px-2.5 py-0.5 text-xs font-medium text-pinto-green-3">
            {lineShareLabel} of line · {unharvestablePlotCount} {unharvestablePlotCount === 1 ? "plot" : "plots"}
          </span>
          {totalHarvestablePods > 0 && (
            <button
              type="button"
              onClick={onHarvestableClick}
              className="inline-flex items-center gap-1 rounded-full bg-pinto-green-4 px-2.5 py-0.5 text-xs font-medium text-white hover:bg-pinto-green-3 transition-colors"
            >
              <span>{formatCompactPods(totalHarvestablePods)} Harvestable</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-4 text-xs text-pinto-gray-6">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-[3px] bg-[#ECE8DF]" />
            <span>Pod Line ({formatAxisPods(podLineNum)})</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-[3px] bg-pinto-green-3" />
            <span>Your Pods</span>
          </span>
        </div>
      </div>

      {/* Mobile quick zone selector pills when multiple resting zones exist */}
      {isMobile && restingZones.length > 1 && (
        <div className="flex items-center gap-1.5 mb-2.5 overflow-x-auto scrollbar-none">
          {restingZones.map((zone) => {
            const selected = mobileActiveZone?.id === zone.id && !liveZone;
            return (
              <button
                key={`mob-pill-${zone.id}`}
                type="button"
                onClick={() => {
                  setMobileSelectedZoneId(zone.id);
                  setInspect({ mode: "rest", zoneId: zone.id, sliceId: null });
                  emitHoverKeys(zone.plotKeys);
                }}
                className={cn(
                  "px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors border",
                  selected
                    ? "bg-pinto-orange-1 border-pinto-warning-orange text-pinto-warning-orange"
                    : "bg-white border-pinto-gray-2 text-pinto-gray-6",
                )}
              >
                {formatRangeLabel(zone.dataStart, zone.dataEnd)}
              </button>
            );
          })}
        </div>
      )}

      {/* Shared responsive coordinate stage (cards + SVG trapezoids + overview bar) */}
      <div
        ref={setStageEl}
        className="relative w-full"
        style={{ height: `${svgHeight}px` }}
        onMouseLeave={handleStageLeave}
      >
        {/* SVG Trapezoids & Source Brackets */}
        {stageWidth > 0 && (
          <svg
            className="absolute inset-0 pointer-events-none z-10"
            width={stageWidth}
            height={svgHeight}
            viewBox={`0 0 ${stageWidth} ${svgHeight}`}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="loupeMintGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#387F5C" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#387F5C" stopOpacity="0.06" />
              </linearGradient>
              <linearGradient id="loupeAmberGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ED7A00" stopOpacity="0.20" />
                <stop offset="100%" stopColor="#ED7A00" stopOpacity="0.08" />
              </linearGradient>
            </defs>

            {/* Desktop resting trapezoids */}
            {!isMobile &&
              restingZones.map((zone) => {
                if (hiddenRestingIds.has(zone.id)) return null;
                const layout = restingLayouts.get(zone.id);
                if (!layout) return null;

                const isActive = effectiveInspect.mode === "rest" && effectiveInspect.zoneId === zone.id;
                const isDimmed = effectiveInspect.mode !== "idle" && !isActive;
                const trap = getTrapezoidPoints(layout, cardH, barY, stageWidth);
                const strokeColor = isActive ? "#ED7A00" : "#387F5C";

                return (
                  <g key={`trap-${zone.id}`} opacity={isDimmed ? 0.28 : 1}>
                    <polygon points={trap.points} fill={isActive ? "url(#loupeAmberGrad)" : "url(#loupeMintGrad)"} />
                    <line
                      x1={trap.topLeft}
                      y1={trap.topY}
                      x2={trap.botLeft}
                      y2={trap.botY}
                      stroke={strokeColor}
                      strokeOpacity={isActive ? 0.45 : 0.22}
                      strokeWidth="1"
                    />
                    <line
                      x1={trap.topRight}
                      y1={trap.topY}
                      x2={trap.botRight}
                      y2={trap.botY}
                      stroke={strokeColor}
                      strokeOpacity={isActive ? 0.45 : 0.22}
                      strokeWidth="1"
                    />
                  </g>
                );
              })}

            {/* Desktop live scrub trapezoid */}
            {!isMobile &&
              liveZone &&
              liveLayout &&
              (() => {
                const trap = getTrapezoidPoints(liveLayout, cardH, barY, stageWidth);
                return (
                  <g>
                    <polygon points={trap.points} fill="url(#loupeAmberGrad)" />
                    <line
                      x1={trap.topLeft}
                      y1={trap.topY}
                      x2={trap.botLeft}
                      y2={trap.botY}
                      stroke="#ED7A00"
                      strokeOpacity={0.45}
                      strokeWidth="1"
                    />
                    <line
                      x1={trap.topRight}
                      y1={trap.topY}
                      x2={trap.botRight}
                      y2={trap.botY}
                      stroke="#ED7A00"
                      strokeOpacity={0.45}
                      strokeWidth="1"
                    />
                  </g>
                );
              })()}

            {/* Mobile single active trapezoid */}
            {isMobile &&
              mobileActiveZone &&
              (() => {
                const { x0, x1 } = getSourceBracket(mobileActiveZone, stageWidth);
                const trap = getTrapezoidPoints(
                  { x: 0, width: stageWidth, sourceX0: x0, sourceX1: x1 },
                  cardH,
                  barY,
                  stageWidth,
                );
                return (
                  <g>
                    <polygon points={trap.points} fill="url(#loupeAmberGrad)" />
                    <line
                      x1={trap.topLeft}
                      y1={trap.topY}
                      x2={trap.botLeft}
                      y2={trap.botY}
                      stroke="#ED7A00"
                      strokeOpacity={0.4}
                      strokeWidth="1"
                    />
                    <line
                      x1={trap.topRight}
                      y1={trap.topY}
                      x2={trap.botRight}
                      y2={trap.botY}
                      stroke="#ED7A00"
                      strokeOpacity={0.4}
                      strokeWidth="1"
                    />
                  </g>
                );
              })()}
          </svg>
        )}

        {/* Desktop resting Loupe cards */}
        {!isMobile &&
          stageWidth > 0 &&
          restingZones.map((zone) => {
            if (hiddenRestingIds.has(zone.id)) return null;
            const layout = restingLayouts.get(zone.id);
            if (!layout) return null;

            const isActive = effectiveInspect.mode === "rest" && effectiveInspect.zoneId === zone.id;
            const isDimmed = effectiveInspect.mode !== "idle" && !isActive;
            const activeSlice =
              isActive && effectiveInspect.mode === "rest" && effectiveInspect.sliceId
                ? zone.miniSlices.find((s) => s.id === effectiveInspect.sliceId) ?? null
                : null;

            return (
              <LoupeCard
                key={`card-${zone.id}`}
                zone={zone}
                podLineNum={podLineNum}
                isActive={isActive}
                isDimmed={isDimmed}
                activeSlice={activeSlice}
                highlightedPlotKey={hoveredPlotKey}
                style={{ left: `${layout.x}px`, width: `${layout.width}px`, height: `${cardH}px` }}
                onCardEnter={() => {
                  setInspect({ mode: "rest", zoneId: zone.id, sliceId: null });
                  emitHoverKeys(zone.plotKeys);
                }}
                onCardLeave={() => {
                  // Keep hover state managed by stage leave; clearing slice only when leaving mini-bar
                }}
                onMiniBarMove={(slice) => {
                  setInspect({ mode: "rest", zoneId: zone.id, sliceId: slice?.id ?? null });
                  emitHoverKeys(slice ? slice.plotKeys : zone.plotKeys);
                }}
                onMiniBarClick={(slice) => {
                  const key = slice?.plotKeys[0] ?? zone.plotKeys[0];
                  if (key) onSegmentSelect?.(key);
                }}
              />
            );
          })}

        {/* Desktop live interactive Amber Loupe when scrubbing uncovered regions */}
        {!isMobile && stageWidth > 0 && liveZone && liveLayout && (
          <LoupeCard
            zone={liveZone}
            podLineNum={podLineNum}
            isActive={true}
            isDimmed={false}
            activeSlice={
              effectiveInspect.mode === "live" && effectiveInspect.sliceId
                ? liveZone.miniSlices.find((s) => s.id === effectiveInspect.sliceId) ?? null
                : null
            }
            highlightedPlotKey={hoveredPlotKey}
            style={{ left: `${liveLayout.x}px`, width: `${liveLayout.width}px`, height: `${cardH}px` }}
            onCardEnter={() => {
              // Keep live loupe open while moving pointer into it
            }}
            onCardLeave={() => {
              // Stage leave restores resting cards
            }}
            onMiniBarMove={(slice) => {
              if (effectiveInspect.mode === "live") {
                setInspect({ ...effectiveInspect, sliceId: slice?.id ?? null });
                emitHoverKeys(slice ? slice.plotKeys : liveZone.plotKeys);
              }
            }}
            onMiniBarClick={(slice) => {
              const key = slice?.plotKeys[0] ?? liveZone.plotKeys[0];
              if (key) onSegmentSelect?.(key);
            }}
          />
        )}

        {/* Mobile single full-width Loupe card */}
        {isMobile && stageWidth > 0 && mobileActiveZone && (
          <LoupeCard
            zone={mobileActiveZone}
            podLineNum={podLineNum}
            isActive={true}
            isDimmed={false}
            activeSlice={
              effectiveInspect.mode !== "idle" && effectiveInspect.sliceId
                ? mobileActiveZone.miniSlices.find((s) => s.id === effectiveInspect.sliceId) ?? null
                : null
            }
            highlightedPlotKey={hoveredPlotKey}
            style={{ left: "0px", width: `${stageWidth}px`, height: `${cardH}px` }}
            onCardEnter={() => {}}
            onCardLeave={() => {}}
            onMiniBarMove={(slice) => {
              if (liveZone && effectiveInspect.mode === "live") {
                setInspect({ ...effectiveInspect, sliceId: slice?.id ?? null });
              } else {
                setInspect({ mode: "rest", zoneId: mobileActiveZone.id, sliceId: slice?.id ?? null });
              }
              emitHoverKeys(slice ? slice.plotKeys : mobileActiveZone.plotKeys);
            }}
            onMiniBarClick={(slice) => {
              const key = slice?.plotKeys[0] ?? mobileActiveZone.plotKeys[0];
              if (key) onSegmentSelect?.(key);
            }}
          />
        )}

        {/* Full Pod Line Overview Bar (borderless warm-stone capsule sitting above z-10 trapezoids) */}
        <div
          ref={barRef}
          className="absolute left-0 right-0 rounded-lg bg-[#ECE8DF] overflow-hidden cursor-crosshair touch-pan-y z-20"
          style={{ top: `${barY}px`, height: `${BAR_HEIGHT}px` }}
          role="img"
          aria-label={`Pod Line ownership chart showing ${formatCompactPods(totalUnharvestablePods)} Pods (${lineShareLabel} of the ${formatAxisPods(podLineNum)} Pod Line)`}
          onPointerDown={(e) => {
            if (isMobile) inspectOverviewAtClientX(e.clientX);
          }}
          onPointerMove={handleBarPointerMove}
          onClick={handleBarClick}
        >
          {/* Subtle interior axis gridlines */}
          {axisTicks.map((tick) => (
            <div
              key={`grid-${tick.value}`}
              className="absolute inset-y-0 w-px bg-pinto-gray-3/45 pointer-events-none"
              style={{ left: `${tick.percent}%` }}
            />
          ))}

          {/* Harvestable cap at front of line (position 0) */}
          {totalHarvestablePods > 0 && (
            <div
              className="absolute inset-y-0 left-0 w-1.5 bg-pinto-green-5 z-10 pointer-events-none"
              title={`${formatCompactPods(totalHarvestablePods)} Pods ready to Harvest`}
            />
          )}

          {/* True-scale owned Pod segments */}
          {overviewSegments.map((seg) => {
            const isHighlighted =
              (effectiveInspect.mode === "rest" &&
                restingZones
                  .find((z) => z.id === effectiveInspect.zoneId)
                  ?.plotKeys.some((k) => seg.plotKeys.includes(k))) ||
              (effectiveInspect.mode === "live" && liveZone?.plotKeys.some((k) => seg.plotKeys.includes(k))) ||
              (hoveredPlotKey !== null && seg.plotKeys.includes(hoveredPlotKey));

            return (
              <div
                key={`seg-${seg.id}`}
                data-podline-segment={seg.id}
                className={cn(
                  "absolute inset-y-0 transition-colors duration-100 pointer-events-none",
                  isHighlighted ? "bg-pinto-warning-orange z-20" : "bg-pinto-green-3 z-10",
                )}
                style={{
                  left: `clamp(0px, ${seg.leftPercent}%, calc(100% - max(${seg.widthPercent}%, ${MIN_OVERVIEW_SLICE_PX}px)))`,
                  width: `${seg.widthPercent}%`,
                  minWidth: `${MIN_OVERVIEW_SLICE_PX}px`,
                }}
              />
            );
          })}
        </div>

        {/* Crisp amber source bracket overlay rendered above the z-20 overview bar */}
        {stageWidth > 0 &&
          (() => {
            let bracket: { x0: number; x1: number } | null = null;
            if (!isMobile && effectiveInspect.mode === "rest") {
              const layout = restingLayouts.get(effectiveInspect.zoneId);
              if (layout) bracket = { x0: layout.sourceX0, x1: layout.sourceX1 };
            } else if (!isMobile && liveLayout) {
              bracket = { x0: liveLayout.sourceX0, x1: liveLayout.sourceX1 };
            } else if (isMobile && mobileActiveZone) {
              bracket = getSourceBracket(mobileActiveZone, stageWidth);
            }
            if (!bracket) return null;
            return (
              <div
                className="absolute pointer-events-none z-30 rounded-[4px] border-[1.75px] border-pinto-warning-orange"
                style={{
                  left: `${bracket.x0}px`,
                  top: `${barY - 1}px`,
                  width: `${Math.max(4, bracket.x1 - bracket.x0)}px`,
                  height: `${BAR_HEIGHT + 2}px`,
                }}
                aria-hidden="true"
              />
            );
          })()}
      </div>

      {/* Axis labels */}
      <div className="relative mt-2 h-4 text-[0.75rem] text-pinto-gray-4">
        <span className="absolute left-0">0 (Front)</span>
        {axisTicks.map((tick) => (
          <span key={`label-${tick.value}`} className="absolute -translate-x-1/2" style={{ left: `${tick.percent}%` }}>
            {tick.label}
          </span>
        ))}
        <span className="absolute right-0">{formatAxisPods(podLineNum)}</span>
      </div>

      {/* Footer summary */}
      {earliestEntry && furthestEntry && (
        <div className="mt-3 pt-2.5 border-t border-pinto-gray-2/70 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-pinto-gray-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              Earliest plot:{" "}
              <span className="font-medium text-pinto-primary">{formatCompactPods(earliestEntry.startPlace)}</span>{" "}
              <span className="text-pinto-gray-4">({formatPositionPercent(earliestEntry.startPlace, podLineNum)})</span>
            </span>
            {entries.length > 1 && (
              <span>
                Furthest plot:{" "}
                <span className="font-medium text-pinto-primary">{formatCompactPods(furthestEntry.startPlace)}</span>{" "}
                <span className="text-pinto-gray-4">
                  ({formatPositionPercent(furthestEntry.startPlace, podLineNum)})
                </span>
              </span>
            )}
          </div>
          {onSegmentSelect && (
            <span className="text-pinto-gray-4 hidden sm:inline">
              Scrub bar to magnify any zone · Click to jump to plot
            </span>
          )}
        </div>
      )}
    </div>
  );
}
