import { TokenValue } from "@/classes/TokenValue";
import TextSkeleton from "@/components/TextSkeleton";
import useIsMobile from "@/hooks/display/useIsMobile";
import { formatter } from "@/utils/format";
import { Plot } from "@/utils/types";
import { cn } from "@/utils/utils";
import React, { startTransition, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  type CardLayout,
  type LoupeMiniSlice,
  type LoupeZone,
  type RawPodEntry,
  buildLiveLoupeZone,
  buildPodLineAxisTicks,
  buildPodLineSegments,
  buildRestingLoupeZones,
  clamp,
  computeRestingCardLayouts,
  computeVisualBarSlices,
  extractPodEntries,
  findEntryAtPlace,
  findNearestMiniSlice,
  formatAxisPods,
  formatCompactPods,
  formatLineShare,
  formatPositionPercent,
  formatRangeLabel,
  getPlotEffectiveTemp,
  getSourceBracket,
  resolveEffectivePodLine,
  resolveOverviewPointer,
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
  | { mode: "rest"; zoneId: string; sliceId: string | null; plotKey: string }
  | { mode: "live"; centerPlace: number; sliceId: string | null; plotKey: string | null };

const DESKTOP_CARD_HEIGHT = 92;
const MOBILE_CARD_HEIGHT = 94;
const BRIDGE_HEIGHT = 38;
const BAR_HEIGHT = 32;
const MIN_OVERVIEW_SLICE_PX = 2;
const MIN_MINI_SLICE_PX = 4;

/**
 * Computes exact trapezoid polygon + diagonal edge endpoints.
 * The visible diagonal edges connect `(topLeft, cardH)` -> `(sourceX0, barY)` and
 * `(topRight, cardH)` -> `(sourceX1, barY)` with 0.0px drift at the bar's top edge,
 * while vertical tuck tabs extend behind the z-20 card and z-20 overview bar so seams never gap.
 */
function getTrapezoidGeometry(layout: CardLayout, cardH: number, barY: number, stageWidth: number) {
  const cornerInset = Math.min(12, Math.max(4, layout.width / 4));
  const topLeft = layout.x + cornerInset;
  const topRight = layout.x + layout.width - cornerInset;
  const topTuckY = cardH - 2;

  const botLeft = clamp(layout.sourceX0, 0, stageWidth);
  const botRight = clamp(Math.max(layout.sourceX1, botLeft), botLeft, stageWidth);
  const botTuckY = barY + 5;

  const points = [
    `${topLeft},${topTuckY}`,
    `${topRight},${topTuckY}`,
    `${topRight},${cardH}`,
    `${botRight},${barY}`,
    `${botRight},${botTuckY}`,
    `${botLeft},${botTuckY}`,
    `${botLeft},${barY}`,
    `${topLeft},${cardH}`,
  ].join(" ");

  return {
    topLeft,
    topRight,
    cardH,
    botLeft,
    botRight,
    barY,
    points,
  };
}

interface LoupeCardProps {
  zone: LoupeZone;
  entries: RawPodEntry[];
  cardWidthPx: number;
  podLineNum: number;
  isActive: boolean;
  isDimmed: boolean;
  activeSlice: LoupeMiniSlice | null;
  highlightedPlotKey: string | null;
  style: React.CSSProperties;
  onCardEnter: () => void;
  onCardFocus: () => void;
  onCardBlur: (e: React.FocusEvent<HTMLDivElement>) => void;
  onMiniBarMove: (slice: LoupeMiniSlice | null, plotKey: string | null) => void;
  onMiniBarCancel: () => void;
  onMiniBarClick: (slice: LoupeMiniSlice | null, plotKey: string | null) => void;
  onCardActivate: () => void;
  onEscape: () => void;
}

function LoupeCard({
  zone,
  entries,
  cardWidthPx,
  podLineNum,
  isActive,
  isDimmed,
  activeSlice,
  highlightedPlotKey,
  style,
  onCardEnter,
  onCardFocus,
  onCardBlur,
  onMiniBarMove,
  onMiniBarCancel,
  onMiniBarClick,
  onCardActivate,
  onEscape,
}: LoupeCardProps) {
  const miniBarRef = useRef<HTMLDivElement>(null);
  const cancelledRef = useRef(false);

  const visualMiniSlices = useMemo(
    () =>
      computeVisualBarSlices(
        zone.miniSlices,
        Math.max(1e-6, zone.windowEnd - zone.windowStart),
        Math.max(80, cardWidthPx - 24),
        MIN_MINI_SLICE_PX,
      ),
    [zone.miniSlices, zone.windowEnd, zone.windowStart, cardWidthPx],
  );

  const resolveMiniPointer = (clientX: number, snapRadius: number) => {
    const rect = miniBarRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return { slice: null, plotKey: null };
    const pct = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
    const place = zone.windowStart + (pct / 100) * (zone.windowEnd - zone.windowStart);
    const slice = findNearestMiniSlice(zone.miniSlices, pct, snapRadius);
    const exactEntry = slice ? findEntryAtPlace(entries, slice.plotKeys, place) : null;
    return {
      slice,
      plotKey: exactEntry?.key ?? slice?.plotKeys[0] ?? null,
    };
  };

  const handleMiniPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    cancelledRef.current = false;
    const { slice, plotKey } = resolveMiniPointer(e.clientX, 8);
    onMiniBarMove(slice, plotKey);
  };

  const handleMiniPointerCancel = () => {
    cancelledRef.current = true;
    onMiniBarCancel();
  };

  const handleMiniPointerLeave = () => {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      return;
    }
    if (isActive) {
      onMiniBarMove(null, null);
    }
  };

  const handleMiniClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const { slice, plotKey } = resolveMiniPointer(e.clientX, 12);
    const fallbackSlice = slice ?? activeSlice ?? zone.miniSlices[0] ?? null;
    const fallbackKey = plotKey ?? fallbackSlice?.plotKeys[0] ?? zone.plotKeys[0] ?? null;
    onMiniBarClick(fallbackSlice, fallbackKey);
  };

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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onCardActivate();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onEscape();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={
        hasPlots
          ? `Inspect Pod Line zone ${rangeText}: ${formatCompactPods(podsValue)} Pods, ${detailLine}. Press Enter to jump to plot.`
          : `Pod Line window ${rangeText}: no owned plots`
      }
      className={cn(
        "absolute top-0 box-border overflow-hidden rounded-xl bg-white px-3 py-2 transition-[border-color,box-shadow,opacity] duration-75 select-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-pinto-warning-orange",
        isActive
          ? "border-[1.5px] border-pinto-warning-orange shadow-[0_6px_20px_-6px_rgba(237,122,0,0.28)] z-30"
          : "border border-pinto-gray-2/90 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.08)] hover:border-pinto-green-4/70 z-20",
        isDimmed && "opacity-30",
      )}
      style={style}
      onMouseEnter={onCardEnter}
      onFocus={onCardFocus}
      onBlur={onCardBlur}
      onKeyDown={handleKeyDown}
      onClick={onCardActivate}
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
        className="relative mt-1.5 h-6 w-full rounded-[6px] bg-[#ECE8DF] overflow-hidden cursor-pointer touch-pan-y"
        onPointerDown={() => {
          cancelledRef.current = false;
        }}
        onPointerMove={handleMiniPointerMove}
        onPointerLeave={handleMiniPointerLeave}
        onPointerCancel={handleMiniPointerCancel}
        onClick={handleMiniClick}
      >
        {visualMiniSlices.map((slice) => {
          const sliceActive =
            isActive &&
            ((inspectedSlice !== null && slice.plotKeys.some((k) => inspectedSlice.plotKeys.includes(k))) ||
              (highlightedPlotKey !== null && slice.plotKeys.includes(highlightedPlotKey)));
          return (
            <div
              key={`mini-${slice.id}`}
              data-loupe-mini-slice={slice.id}
              data-slice-opacity={slice.opacity.toFixed(2)}
              className={cn(
                "absolute inset-y-0 transition-colors duration-100",
                sliceActive ? "bg-pinto-warning-orange z-20" : "bg-pinto-green-3 hover:bg-pinto-green-4 z-10",
              )}
              style={{
                left: `clamp(0px, ${slice.leftPercent}%, calc(100% - max(${slice.widthPercent}%, ${slice.minWidthPx}px)))`,
                width: `${slice.widthPercent}%`,
                minWidth: `${slice.minWidthPx}px`,
                opacity: sliceActive ? 1 : slice.opacity,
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
  const instanceId = useId();
  const mintGradId = `loupeMintGrad-${instanceId}`;
  const amberGradId = `loupeAmberGrad-${instanceId}`;

  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState(0);
  const [inspect, setInspect] = useState<InspectState>({ mode: "idle" });
  const [mobileSelectedZoneId, setMobileSelectedZoneId] = useState<string | null>(null);
  const [keyboardEntryIdx, setKeyboardEntryIdx] = useState<number>(-1);
  const lastHoveredKeysRef = useRef<string>("");

  const effectivePodLine = useMemo(
    () => resolveEffectivePodLine(plots, harvestableIndex, podLine),
    [plots, harvestableIndex, podLine],
  );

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
    () => extractPodEntries(plots, harvestableIndex, effectivePodLine),
    [plots, harvestableIndex, effectivePodLine],
  );

  const overviewSegments = useMemo(
    () => buildPodLineSegments(plots, harvestableIndex, podLine, stageWidth > 0 ? stageWidth : undefined),
    [plots, harvestableIndex, podLine, stageWidth],
  );

  const visualOverviewSlices = useMemo(
    () =>
      computeVisualBarSlices(
        overviewSegments,
        Math.max(1e-6, effectivePodLine),
        stageWidth > 0 ? stageWidth : 720,
        MIN_OVERVIEW_SLICE_PX,
      ),
    [overviewSegments, effectivePodLine, stageWidth],
  );

  const restingZones = useMemo(
    () => buildRestingLoupeZones(plots, harvestableIndex, podLine, 3),
    [plots, harvestableIndex, podLine],
  );

  const axisTicks = useMemo(() => buildPodLineAxisTicks(effectivePodLine), [effectivePodLine]);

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

  // Pure reconciliation of inspection, keyboard index, and parent hover highlights whenever portfolio/loading changes
  useEffect(() => {
    if (isLoading || entries.length === 0) {
      if (inspect.mode !== "idle") setInspect({ mode: "idle" });
      if (mobileSelectedZoneId !== null) setMobileSelectedZoneId(null);
      if (keyboardEntryIdx !== -1) setKeyboardEntryIdx(-1);
      emitHoverKeys(null);
      return;
    }

    const validEntryKeys = new Set(entries.map((e) => e.key));
    const zoneById = new Map(restingZones.map((z) => [z.id, z]));

    if (keyboardEntryIdx >= entries.length) {
      setKeyboardEntryIdx(entries.length - 1);
    }

    let invalidInspect = false;
    if (inspect.mode === "rest") {
      const zone = zoneById.get(inspect.zoneId);
      const validPlot = validEntryKeys.has(inspect.plotKey);
      const validSlice = !inspect.sliceId || Boolean(zone?.miniSlices.some((s) => s.id === inspect.sliceId));
      if (!zone || !validPlot || !validSlice) {
        invalidInspect = true;
      }
    } else if (inspect.mode === "live" && inspect.plotKey && !validEntryKeys.has(inspect.plotKey)) {
      invalidInspect = true;
    }

    if (invalidInspect) {
      setInspect({ mode: "idle" });
      setKeyboardEntryIdx(-1);
      emitHoverKeys(null);
    }

    if (mobileSelectedZoneId && !zoneById.has(mobileSelectedZoneId)) {
      setMobileSelectedZoneId(null);
      emitHoverKeys(null);
    }
  }, [isLoading, entries, restingZones, inspect, mobileSelectedZoneId, keyboardEntryIdx, emitHoverKeys]);

  // Clear sticky mobile inspection when resizing back to desktop so reverse table hover works cleanly
  useEffect(() => {
    if (!isMobile) {
      setInspect({ mode: "idle" });
      emitHoverKeys(null);
    }
  }, [isMobile, emitHoverKeys]);

  // Clear emitted parent hover keys on unmount
  useEffect(() => {
    return () => {
      onSegmentHover?.(null);
    };
  }, [onSegmentHover]);

  // Resolve reverse highlighting from PlotsTable row hover when chart itself is idle
  const effectiveInspect = useMemo<InspectState>(() => {
    if (inspect.mode !== "idle") return inspect;
    if (hoveredPlotKey) {
      const matchingZone = restingZones.find((z) => z.plotKeys.includes(hoveredPlotKey));
      if (matchingZone) {
        const matchingSlice = matchingZone.miniSlices.find((s) => s.plotKeys.includes(hoveredPlotKey));
        return {
          mode: "rest",
          zoneId: matchingZone.id,
          sliceId: matchingSlice?.id ?? null,
          plotKey: hoveredPlotKey,
        };
      }
      const entry = entries.find((e) => e.key === hoveredPlotKey);
      if (entry) {
        return {
          mode: "live",
          centerPlace: (entry.startPlace + entry.endPlace) / 2,
          sliceId: entry.key,
          plotKey: entry.key,
        };
      }
    }
    return { mode: "idle" };
  }, [inspect, hoveredPlotKey, restingZones, entries]);

  // Build live loupe zone when scrubbing outside resting zones (or hovering an un-louped table row)
  const liveZone = useMemo<LoupeZone | null>(() => {
    if (effectiveInspect.mode !== "live" || effectivePodLine <= 0) return null;
    return buildLiveLoupeZone(entries, effectiveInspect.centerPlace, effectivePodLine);
  }, [effectiveInspect, entries, effectivePodLine]);

  // Precompute O(1) active plot key set for overview segment highlighting
  const activePlotKeySet = useMemo(() => {
    const set = new Set<string>();
    if (effectiveInspect.mode === "rest") {
      const zone = restingZones.find((z) => z.id === effectiveInspect.zoneId);
      if (zone) {
        for (const k of zone.plotKeys) set.add(k);
      }
    } else if (effectiveInspect.mode === "live" && liveZone) {
      for (const k of liveZone.plotKeys) set.add(k);
    }
    if (hoveredPlotKey) set.add(hoveredPlotKey);
    return set;
  }, [effectiveInspect, restingZones, liveZone, hoveredPlotKey]);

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

  const clearInspection = useCallback(() => {
    setInspect({ mode: "idle" });
    setKeyboardEntryIdx(-1);
    emitHoverKeys(null);
  }, [emitHoverKeys]);

  // Shared pointer resolution for BOTH hover and click on the overview bar
  const resolveBarClientX = useCallback(
    (clientX: number) => {
      const rect = barRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || effectivePodLine <= 0) return null;
      const frac = clamp((clientX - rect.left) / rect.width, 0, 1);
      const place = frac * effectivePodLine;
      return resolveOverviewPointer(place, effectivePodLine, entries, restingZones);
    },
    [effectivePodLine, entries, restingZones],
  );

  const inspectOverviewAtClientX = useCallback(
    (clientX: number) => {
      const resolved = resolveBarClientX(clientX);
      if (!resolved) return;

      if (resolved.kind === "rest") {
        setInspect({
          mode: "rest",
          zoneId: resolved.zone.id,
          sliceId: resolved.slice?.id ?? null,
          plotKey: resolved.plotKey,
        });
        if (isMobile) setMobileSelectedZoneId(resolved.zone.id);
        // Emit the exact resolved plot key so hover highlight and click target always match 1:1
        emitHoverKeys([resolved.plotKey]);
        return;
      }

      setInspect({
        mode: "live",
        centerPlace: resolved.centerPlace,
        sliceId: resolved.entry?.key ?? null,
        plotKey: resolved.plotKey,
      });
      emitHoverKeys(resolved.plotKey ? [resolved.plotKey] : null);
    },
    [resolveBarClientX, isMobile, emitHoverKeys],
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
      if (isMobile) {
        inspectOverviewAtClientX(e.clientX);
        return;
      }
      const resolved = resolveBarClientX(e.clientX);
      if (!resolved) return;
      if (resolved.kind === "rest") {
        onSegmentSelect?.(resolved.plotKey);
      } else if (resolved.plotKey) {
        onSegmentSelect?.(resolved.plotKey);
      }
    },
    [isMobile, inspectOverviewAtClientX, resolveBarClientX, onSegmentSelect],
  );

  const handleStageLeave = useCallback(() => {
    if (isMobile) return;
    clearInspection();
  }, [isMobile, clearInspection]);

  const handleStageBlur = useCallback(
    (e: React.FocusEvent<HTMLDivElement>) => {
      if (isMobile) return;
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
        clearInspection();
      }
    },
    [isMobile, clearInspection],
  );

  // Keyboard navigation across owned plots on the overview bar (ArrowLeft / ArrowRight / Enter / Space / Escape)
  const focusEntryByIndex = useCallback(
    (nextIdx: number) => {
      if (entries.length === 0) return;
      const clampedIdx = clamp(nextIdx, 0, entries.length - 1);
      const entry = entries[clampedIdx];
      setKeyboardEntryIdx(clampedIdx);

      const matchingZone = restingZones.find((z) => z.plotKeys.includes(entry.key));
      if (matchingZone) {
        const matchingSlice = matchingZone.miniSlices.find((s) => s.plotKeys.includes(entry.key));
        setInspect({
          mode: "rest",
          zoneId: matchingZone.id,
          sliceId: matchingSlice?.id ?? null,
          plotKey: entry.key,
        });
      } else {
        setInspect({
          mode: "live",
          centerPlace: (entry.startPlace + entry.endPlace) / 2,
          sliceId: entry.key,
          plotKey: entry.key,
        });
      }
      emitHoverKeys([entry.key]);
    },
    [entries, restingZones, emitHoverKeys],
  );

  const handleBarKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (entries.length === 0) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        focusEntryByIndex(keyboardEntryIdx < 0 ? 0 : keyboardEntryIdx + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        focusEntryByIndex(keyboardEntryIdx <= 0 ? 0 : keyboardEntryIdx - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        focusEntryByIndex(0);
      } else if (e.key === "End") {
        e.preventDefault();
        focusEntryByIndex(entries.length - 1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const activeKey =
          effectiveInspect.mode === "rest"
            ? effectiveInspect.plotKey
            : effectiveInspect.mode === "live"
              ? effectiveInspect.plotKey
              : entries[0]?.key;
        if (activeKey) onSegmentSelect?.(activeKey);
      } else if (e.key === "Escape") {
        e.preventDefault();
        clearInspection();
      }
    },
    [entries, keyboardEntryIdx, focusEntryByIndex, effectiveInspect, onSegmentSelect, clearInspection],
  );

  const earliestEntry = entries[0] ?? null;
  const furthestEntry = entries[entries.length - 1] ?? null;

  // Screen-reader announcement for active inspection
  const liveAnnouncement = useMemo(() => {
    if (effectiveInspect.mode === "rest") {
      const zone = restingZones.find((z) => z.id === effectiveInspect.zoneId);
      if (!zone) return "";
      const slice = effectiveInspect.sliceId
        ? zone.miniSlices.find((s) => s.id === effectiveInspect.sliceId) ?? null
        : null;
      const start = slice ? slice.startPlace : zone.dataStart;
      const end = slice ? slice.endPlace : zone.dataEnd;
      const pods = slice ? slice.ownedPods : zone.ownedPods;
      return `Inspecting ${formatRangeLabel(start, end)}: ${formatCompactPods(pods)} Pods`;
    }
    if (effectiveInspect.mode === "live" && liveZone) {
      if (liveZone.plots.length === 0) {
        return `No owned plots in ${formatRangeLabel(liveZone.windowStart, liveZone.windowEnd)}`;
      }
      return `Inspecting ${formatRangeLabel(liveZone.dataStart, liveZone.dataEnd)}: ${formatCompactPods(liveZone.ownedPods)} Pods`;
    }
    return "";
  }, [effectiveInspect, restingZones, liveZone]);

  if (isLoading) {
    return (
      <div
        className={cn(
          "isolate rounded-[1rem] border border-pinto-gray-2 bg-pinto-off-white p-4 sm:p-5 mb-4",
          className,
        )}
      >
        <TextSkeleton loading height="body" className="w-48 mb-3" />
        <TextSkeleton loading height="h3" className="w-full h-36" />
      </div>
    );
  }

  // Loaded state when Pod Line is 0 or all plots are already Harvestable (never hang on an infinite skeleton,
  // and never claim all Pods are Harvestable if unharvestable Pods still exist during a stale zero-line snapshot)
  if (effectivePodLine <= 0 || entries.length === 0) {
    if (totalHarvestablePods > 0 && totalUnharvestablePods <= 0) {
      return (
        <div
          className={cn(
            "isolate rounded-[1rem] border border-pinto-gray-2 bg-pinto-off-white p-4 sm:p-5 mb-4 flex flex-wrap items-center justify-between gap-3",
            className,
          )}
        >
          <div className="flex flex-col gap-0.5">
            <div className="pinto-sm-bold sm:pinto-body text-pinto-primary">My Position in the Pod Line</div>
            <div className="text-xs text-pinto-gray-6">All of your Pods are Harvestable and ready to claim.</div>
          </div>
          <button
            type="button"
            onClick={onHarvestableClick}
            className="inline-flex items-center gap-1 rounded-full bg-pinto-green-4 px-3 py-1 text-xs font-medium text-white hover:bg-pinto-green-3 transition-colors"
          >
            <span>{formatCompactPods(totalHarvestablePods)} Harvestable</span>
          </button>
        </div>
      );
    }
    return null;
  }

  const lineShareLabel = formatLineShare(totalUnharvestablePods, effectivePodLine);

  return (
    <div
      className={cn(
        "isolate rounded-[1rem] border border-pinto-gray-2 bg-pinto-off-white p-4 sm:p-5 mb-4 select-none",
        className,
      )}
    >
      {/* Screen-reader live region for keyboard inspection */}
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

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
            <span>Pod Line ({formatAxisPods(effectivePodLine)})</span>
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
                  setInspect({ mode: "rest", zoneId: zone.id, sliceId: null, plotKey: zone.plotKeys[0] });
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
        onBlur={handleStageBlur}
      >
        {/* SVG Trapezoids (z-10 behind z-20 cards & z-20 overview bar) */}
        {stageWidth > 0 && (
          <svg
            className="absolute inset-0 pointer-events-none z-10"
            width={stageWidth}
            height={svgHeight}
            viewBox={`0 0 ${stageWidth} ${svgHeight}`}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={mintGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#387F5C" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#387F5C" stopOpacity="0.06" />
              </linearGradient>
              <linearGradient id={amberGradId} x1="0" y1="0" x2="0" y2="1">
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
                const trap = getTrapezoidGeometry(layout, cardH, barY, stageWidth);
                const strokeColor = isActive ? "#ED7A00" : "#387F5C";

                return (
                  <g key={`trap-${zone.id}`} opacity={isDimmed ? 0.28 : 1}>
                    <polygon points={trap.points} fill={`url(#${isActive ? amberGradId : mintGradId})`} />
                    <line
                      x1={trap.topLeft}
                      y1={trap.cardH}
                      x2={trap.botLeft}
                      y2={trap.barY}
                      stroke={strokeColor}
                      strokeOpacity={isActive ? 0.45 : 0.22}
                      strokeWidth="1"
                    />
                    <line
                      x1={trap.topRight}
                      y1={trap.cardH}
                      x2={trap.botRight}
                      y2={trap.barY}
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
                const trap = getTrapezoidGeometry(liveLayout, cardH, barY, stageWidth);
                return (
                  <g>
                    <polygon points={trap.points} fill={`url(#${amberGradId})`} />
                    <line
                      x1={trap.topLeft}
                      y1={trap.cardH}
                      x2={trap.botLeft}
                      y2={trap.barY}
                      stroke="#ED7A00"
                      strokeOpacity={0.45}
                      strokeWidth="1"
                    />
                    <line
                      x1={trap.topRight}
                      y1={trap.cardH}
                      x2={trap.botRight}
                      y2={trap.barY}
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
                const trap = getTrapezoidGeometry(
                  { x: 0, width: stageWidth, sourceX0: x0, sourceX1: x1 },
                  cardH,
                  barY,
                  stageWidth,
                );
                return (
                  <g>
                    <polygon points={trap.points} fill={`url(#${amberGradId})`} />
                    <line
                      x1={trap.topLeft}
                      y1={trap.cardH}
                      x2={trap.botLeft}
                      y2={trap.barY}
                      stroke="#ED7A00"
                      strokeOpacity={0.4}
                      strokeWidth="1"
                    />
                    <line
                      x1={trap.topRight}
                      y1={trap.cardH}
                      x2={trap.botRight}
                      y2={trap.barY}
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
                entries={entries}
                cardWidthPx={layout.width}
                podLineNum={effectivePodLine}
                isActive={isActive}
                isDimmed={isDimmed}
                activeSlice={activeSlice}
                highlightedPlotKey={hoveredPlotKey}
                style={{ left: `${layout.x}px`, width: `${layout.width}px`, height: `${cardH}px` }}
                onCardEnter={() => {
                  setInspect({ mode: "rest", zoneId: zone.id, sliceId: null, plotKey: zone.plotKeys[0] });
                  emitHoverKeys(zone.plotKeys);
                }}
                onCardFocus={() => {
                  setInspect({ mode: "rest", zoneId: zone.id, sliceId: null, plotKey: zone.plotKeys[0] });
                  emitHoverKeys(zone.plotKeys);
                }}
                onCardBlur={handleStageBlur}
                onMiniBarMove={(slice, plotKey) => {
                  const nextKey = plotKey ?? slice?.plotKeys[0] ?? zone.plotKeys[0];
                  setInspect({
                    mode: "rest",
                    zoneId: zone.id,
                    sliceId: slice?.id ?? null,
                    plotKey: nextKey,
                  });
                  emitHoverKeys(plotKey ? [plotKey] : slice ? slice.plotKeys : zone.plotKeys);
                }}
                onMiniBarCancel={clearInspection}
                onMiniBarClick={(slice, plotKey) => {
                  const key = plotKey ?? slice?.plotKeys[0] ?? zone.plotKeys[0];
                  if (key) onSegmentSelect?.(key);
                }}
                onCardActivate={() => {
                  const key =
                    (isActive && effectiveInspect.mode === "rest" ? effectiveInspect.plotKey : null) ??
                    activeSlice?.plotKeys[0] ??
                    zone.plotKeys[0];
                  if (key) onSegmentSelect?.(key);
                }}
                onEscape={clearInspection}
              />
            );
          })}

        {/* Desktop live interactive Amber Loupe when scrubbing uncovered regions */}
        {!isMobile && stageWidth > 0 && liveZone && liveLayout && (
          <LoupeCard
            zone={liveZone}
            entries={entries}
            cardWidthPx={liveLayout.width}
            podLineNum={effectivePodLine}
            isActive={true}
            isDimmed={false}
            activeSlice={
              effectiveInspect.mode === "live" && effectiveInspect.sliceId
                ? liveZone.miniSlices.find((s) => s.id === effectiveInspect.sliceId) ?? null
                : null
            }
            highlightedPlotKey={hoveredPlotKey}
            style={{ left: `${liveLayout.x}px`, width: `${liveLayout.width}px`, height: `${cardH}px` }}
            onCardEnter={() => {}}
            onCardFocus={() => {}}
            onCardBlur={handleStageBlur}
            onMiniBarMove={(slice, plotKey) => {
              if (effectiveInspect.mode === "live") {
                const nextKey = plotKey ?? slice?.plotKeys[0] ?? liveZone.plotKeys[0] ?? null;
                setInspect({
                  ...effectiveInspect,
                  sliceId: slice?.id ?? null,
                  plotKey: nextKey,
                });
                emitHoverKeys(plotKey ? [plotKey] : slice ? slice.plotKeys : liveZone.plotKeys);
              }
            }}
            onMiniBarCancel={clearInspection}
            onMiniBarClick={(slice, plotKey) => {
              const key = plotKey ?? slice?.plotKeys[0] ?? liveZone.plotKeys[0];
              if (key) onSegmentSelect?.(key);
            }}
            onCardActivate={() => {
              const key = (effectiveInspect.mode === "live" ? effectiveInspect.plotKey : null) ?? liveZone.plotKeys[0];
              if (key) onSegmentSelect?.(key);
            }}
            onEscape={clearInspection}
          />
        )}

        {/* Mobile single full-width Loupe card */}
        {isMobile && stageWidth > 0 && mobileActiveZone && (
          <LoupeCard
            zone={mobileActiveZone}
            entries={entries}
            cardWidthPx={stageWidth}
            podLineNum={effectivePodLine}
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
            onCardFocus={() => {}}
            onCardBlur={() => {}}
            onMiniBarMove={(slice, plotKey) => {
              const nextKey = plotKey ?? slice?.plotKeys[0] ?? mobileActiveZone.plotKeys[0] ?? null;
              if (liveZone && effectiveInspect.mode === "live") {
                setInspect({
                  ...effectiveInspect,
                  sliceId: slice?.id ?? null,
                  plotKey: nextKey,
                });
              } else {
                setInspect({
                  mode: "rest",
                  zoneId: mobileActiveZone.id,
                  sliceId: slice?.id ?? null,
                  plotKey: nextKey ?? mobileActiveZone.plotKeys[0],
                });
              }
              emitHoverKeys(plotKey ? [plotKey] : slice ? slice.plotKeys : mobileActiveZone.plotKeys);
            }}
            onMiniBarCancel={clearInspection}
            onMiniBarClick={(slice, plotKey) => {
              const key = plotKey ?? slice?.plotKeys[0] ?? mobileActiveZone.plotKeys[0];
              if (key) onSegmentSelect?.(key);
            }}
            onCardActivate={() => {
              const inspectedKey =
                effectiveInspect.mode === "rest"
                  ? effectiveInspect.plotKey
                  : effectiveInspect.mode === "live"
                    ? effectiveInspect.plotKey
                    : null;
              const key = inspectedKey ?? mobileActiveZone.plotKeys[0];
              if (key) onSegmentSelect?.(key);
            }}
            onEscape={clearInspection}
          />
        )}

        {/* Full Pod Line Overview Bar (borderless warm-stone capsule sitting above z-10 trapezoids) */}
        <div
          ref={barRef}
          role="slider"
          tabIndex={0}
          aria-label={`Pod Line ownership bar: ${formatCompactPods(totalUnharvestablePods)} Pods (${lineShareLabel} of the ${formatAxisPods(effectivePodLine)} Pod Line). Use Left and Right arrow keys to step through owned plots and Enter to jump.`}
          aria-valuemin={0}
          aria-valuemax={Math.max(0, entries.length - 1)}
          aria-valuenow={Math.max(0, keyboardEntryIdx)}
          aria-valuetext={liveAnnouncement || `${unharvestablePlotCount} owned plots`}
          className="absolute left-0 right-0 rounded-lg bg-[#ECE8DF] overflow-hidden cursor-crosshair touch-pan-y z-20 focus:outline-none focus-visible:ring-2 focus-visible:ring-pinto-warning-orange"
          style={{ top: `${barY}px`, height: `${BAR_HEIGHT}px` }}
          onPointerDown={(e) => {
            if (isMobile) inspectOverviewAtClientX(e.clientX);
          }}
          onPointerMove={handleBarPointerMove}
          onPointerCancel={clearInspection}
          onKeyDown={handleBarKeyDown}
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

          {/* True-scale owned Pod segments (density-encoded when sub-pixel micro-plots crowd together) */}
          {visualOverviewSlices.map((seg) => {
            const isHighlighted = seg.plotKeys.some((k) => activePlotKeySet.has(k));

            return (
              <div
                key={`seg-${seg.id}`}
                data-podline-segment={seg.id}
                data-slice-opacity={seg.opacity.toFixed(2)}
                className={cn(
                  "absolute inset-y-0 transition-colors duration-100 pointer-events-none",
                  isHighlighted ? "bg-pinto-warning-orange z-20" : "bg-pinto-green-3 z-10",
                )}
                style={{
                  left: `clamp(0px, ${seg.leftPercent}%, calc(100% - max(${seg.widthPercent}%, ${seg.minWidthPx}px)))`,
                  width: `${seg.widthPercent}%`,
                  minWidth: `${seg.minWidthPx}px`,
                  opacity: isHighlighted ? 1 : seg.opacity,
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
        <span className="absolute right-0">{formatAxisPods(effectivePodLine)}</span>
      </div>

      {/* Footer summary */}
      {earliestEntry && furthestEntry && (
        <div className="mt-3 pt-2.5 border-t border-pinto-gray-2/70 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-pinto-gray-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              Earliest plot:{" "}
              <span className="font-medium text-pinto-primary">{formatCompactPods(earliestEntry.startPlace)}</span>{" "}
              <span className="text-pinto-gray-4">
                ({formatPositionPercent(earliestEntry.startPlace, effectivePodLine)})
              </span>
            </span>
            {entries.length > 1 && (
              <span>
                Furthest plot:{" "}
                <span className="font-medium text-pinto-primary">{formatCompactPods(furthestEntry.startPlace)}</span>{" "}
                <span className="text-pinto-gray-4">
                  ({formatPositionPercent(furthestEntry.startPlace, effectivePodLine)})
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
