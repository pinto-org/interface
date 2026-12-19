import { TokenValue } from "@/classes/TokenValue";
import TextSkeleton from "@/components/TextSkeleton";
import { formatter } from "@/utils/format";
import { Plot } from "@/utils/types";
import { cn } from "@/utils/utils";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  type PodLineSegment,
  buildPodLineAxisTicks,
  buildPodLineSegments,
  findNearestSegment,
  formatAxisPods,
  formatCompactPods,
  formatLineShare,
  formatPositionPercent,
  selectIndicatorLineSegments,
} from "./MyPodsLineChart.utils";

interface MyPodsLineChartProps {
  plots: Plot[];
  harvestableIndex: TokenValue;
  podLine: TokenValue;
  isLoading?: boolean;
  /** Plot index key (`plot.index.toHuman()`) currently hovered in PlotsTable */
  hoveredPlotKey?: string | null;
  /** Called when a user hovers/leaves a segment in the chart */
  onSegmentHover?: (plotKeys: string[] | null) => void;
  /** Called when a user clicks a segment in the chart (passes first plot key to scroll/highlight) */
  onSegmentSelect?: (plotKey: string) => void;
  /** Called when the harvestable pill is clicked */
  onHarvestableClick?: () => void;
  className?: string;
}

const MIN_SEGMENT_WIDTH_PX = 3;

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
  const trackRef = useRef<HTMLDivElement>(null);
  const [hoveredSegmentId, setHoveredSegmentId] = useState<string | null>(null);

  const podLineNum = podLine.toNumber();

  const segments = useMemo(
    () => buildPodLineSegments(plots, harvestableIndex, podLine),
    [plots, harvestableIndex, podLine],
  );

  const indicatorSegments = useMemo(() => selectIndicatorLineSegments(segments), [segments]);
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

  // Resolve active segment from either direct chart hover or table-row hover
  const activeSegment: PodLineSegment | null = useMemo(() => {
    if (hoveredSegmentId) {
      return segments.find((s) => s.id === hoveredSegmentId) ?? null;
    }
    if (hoveredPlotKey) {
      return segments.find((s) => s.plotKeys.includes(hoveredPlotKey)) ?? null;
    }
    return null;
  }, [hoveredSegmentId, hoveredPlotKey, segments]);

  const earliestSegment = segments[0] ?? null;
  const furthestSegment = segments[segments.length - 1] ?? null;

  const updateHoverFromClientX = useCallback(
    (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const pct = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
      const nearest = findNearestSegment(segments, pct, 2.5);
      const nextId = nearest?.id ?? null;
      setHoveredSegmentId((prev) => {
        if (prev !== nextId) {
          onSegmentHover?.(nearest ? nearest.plotKeys : null);
        }
        return nextId;
      });
    },
    [segments, onSegmentHover],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      updateHoverFromClientX(e.clientX);
    },
    [updateHoverFromClientX],
  );

  const handlePointerLeave = useCallback(() => {
    setHoveredSegmentId(null);
    onSegmentHover?.(null);
  }, [onSegmentHover]);

  const handleTrackClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const pct = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
      const nearest = findNearestSegment(segments, pct, 2.5);
      if (nearest) {
        setHoveredSegmentId(nearest.id);
        onSegmentHover?.(nearest.plotKeys);
        onSegmentSelect?.(nearest.plotKeys[0]);
      }
    },
    [segments, onSegmentHover, onSegmentSelect],
  );

  // Compute tooltip alignment so it stays comfortably inside the card on both left and right edges
  const tooltipStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!activeSegment) return undefined;
    const x = activeSegment.centerPercent;
    if (x < 22) {
      return { left: `${Math.max(0, x)}%`, transform: "translateX(0%)" };
    }
    if (x > 78) {
      return { left: `${Math.min(100, x)}%`, transform: "translateX(-100%)" };
    }
    return { left: `${x}%`, transform: "translateX(-50%)" };
  }, [activeSegment]);

  // Effective temp when hovering a single plot that has beansPerPod
  const activeSinglePlotTemp = useMemo(() => {
    if (!activeSegment || activeSegment.plots.length !== 1) return null;
    const bpp = activeSegment.plots[0].beansPerPod?.toNumber();
    if (!bpp || bpp <= 0) return null;
    return (1 / bpp) * 100 - 100;
  }, [activeSegment]);

  if (isLoading || podLineNum <= 0) {
    return (
      <div className={cn("rounded-[1rem] border border-pinto-gray-2 bg-pinto-off-white p-4 sm:p-5 mb-4", className)}>
        <TextSkeleton loading height="body" className="w-48 mb-3" />
        <TextSkeleton loading height="h3" className="w-full h-10" />
      </div>
    );
  }

  const lineShareLabel = formatLineShare(totalUnharvestablePods, podLineNum);
  const activeIndicatorAlreadyInStatic = activeSegment
    ? indicatorSegments.some((seg) => seg.id === activeSegment.id)
    : false;

  return (
    <div
      className={cn(
        "rounded-[1rem] border border-pinto-gray-2 bg-pinto-off-white p-4 sm:p-5 mb-4 select-none",
        className,
      )}
    >
      {/* Top header + legend */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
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
            <span className="inline-block h-2.5 w-3.5 rounded-[3px] bg-[#E8E4DA] border border-pinto-gray-2" />
            <span>Pod Line ({formatAxisPods(podLineNum)})</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="relative inline-flex items-center justify-center h-3 w-3.5">
              <span className="absolute -top-1 w-[2px] h-1.5 bg-pinto-green-3 rounded-full" />
              <span className="inline-block h-2.5 w-3.5 rounded-[3px] bg-pinto-green-4" />
            </span>
            <span>Your Pods</span>
          </span>
        </div>
      </div>

      {/* Interactive Chart Area */}
      <div
        ref={trackRef}
        className="relative pt-5 pb-1 cursor-crosshair touch-pan-y"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleTrackClick}
      >
        {/* Floating hover tooltip */}
        {activeSegment && tooltipStyle && (
          <div
            className="absolute bottom-[calc(100%-0.35rem)] z-30 pointer-events-none transition-[left] duration-75"
            style={tooltipStyle}
          >
            <div className="rounded-lg border border-pinto-gray-2 bg-white px-3 py-2 shadow-md whitespace-nowrap text-xs">
              <div className="flex items-center gap-1.5 font-medium text-pinto-primary">
                <span className="inline-block h-2 w-2 rounded-full bg-pinto-warning-orange" />
                <span>{formatter.number(activeSegment.ownedPods, { minValue: 0.01 })} Pods</span>
                {activeSegment.plots.length > 1 && (
                  <span className="text-pinto-gray-4 font-normal">({activeSegment.plots.length} plots)</span>
                )}
              </div>
              <div className="mt-0.5 text-pinto-gray-6">
                Place:{" "}
                <span className="text-pinto-primary font-medium">
                  {formatCompactPods(activeSegment.startPlace)}
                  {activeSegment.endPlace - activeSegment.startPlace >= 1_000
                    ? ` – ${formatCompactPods(activeSegment.endPlace)}`
                    : ""}
                </span>{" "}
                <span className="text-pinto-gray-4">
                  ({formatPositionPercent(activeSegment.startPlace, podLineNum)} in line)
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-pinto-gray-4">
                <span>{formatLineShare(activeSegment.ownedPods, podLineNum)} of Pod Line</span>
                {activeSinglePlotTemp !== null && (
                  <>
                    <span>·</span>
                    <span>{formatter.number(activeSinglePlotTemp, { minValue: 0.01 })}% Temp</span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Little vertical indicator lines above the Pod Line bar */}
        <div className="relative h-4 w-full pointer-events-none" aria-hidden="true">
          {indicatorSegments.map((seg) => {
            const isActive = activeSegment?.id === seg.id;
            return (
              <div
                key={`tick-${seg.id}`}
                className="absolute bottom-0 flex flex-col items-center transition-all duration-100"
                style={{
                  left: `${seg.centerPercent}%`,
                  transform: "translateX(-50%)",
                  zIndex: isActive ? 20 : 10,
                }}
              >
                <span
                  className={cn(
                    "rounded-full transition-all duration-100",
                    isActive ? "h-1.5 w-1.5 bg-pinto-warning-orange" : "h-1 w-1 bg-pinto-green-3",
                  )}
                />
                <span
                  className={cn(
                    "w-[1.5px] transition-all duration-100",
                    isActive ? "h-3.5 bg-pinto-warning-orange w-[2px]" : "h-2.5 bg-pinto-green-3/85",
                  )}
                />
              </div>
            );
          })}

          {/* Always show an indicator line for the active segment even if deduped from static ticks */}
          {activeSegment && !activeIndicatorAlreadyInStatic && (
            <div
              className="absolute bottom-0 flex flex-col items-center z-20"
              style={{
                left: `${activeSegment.centerPercent}%`,
                transform: "translateX(-50%)",
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-pinto-warning-orange" />
              <span className="h-3.5 w-[2px] bg-pinto-warning-orange" />
            </div>
          )}
        </div>

        {/* Full Pod Line Bar */}
        <div
          className="relative h-9 sm:h-10 w-full rounded-lg border border-pinto-gray-2 bg-[#ECE8DF] overflow-hidden"
          role="img"
          aria-label={`Pod Line ownership chart showing ${formatCompactPods(totalUnharvestablePods)} Pods (${lineShareLabel} of the ${formatAxisPods(podLineNum)} Pod Line)`}
        >
          {/* Subtle interior axis gridlines */}
          {axisTicks.map((tick) => (
            <div
              key={`grid-${tick.value}`}
              className="absolute inset-y-0 w-px bg-pinto-gray-3/55 pointer-events-none"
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

          {/* Owned Pod segments */}
          {segments.map((seg) => {
            const isActive = activeSegment?.id === seg.id;
            return (
              <div
                key={`seg-${seg.id}`}
                data-podline-segment={seg.id}
                className={cn(
                  "absolute inset-y-0 transition-colors duration-100",
                  isActive
                    ? "bg-pinto-warning-orange z-20 shadow-[0_0_0_1px_rgba(237,122,0,0.45)]"
                    : "bg-pinto-green-4 hover:bg-pinto-green-3 z-10",
                )}
                style={{
                  left: `clamp(0px, ${seg.leftPercent}%, calc(100% - max(${seg.widthPercent}%, ${MIN_SEGMENT_WIDTH_PX}px)))`,
                  width: `${seg.widthPercent}%`,
                  minWidth: `${MIN_SEGMENT_WIDTH_PX}px`,
                }}
              />
            );
          })}
        </div>

        {/* Axis labels */}
        <div className="relative mt-1.5 h-4 text-[0.75rem] text-pinto-gray-4">
          <span className="absolute left-0">0 (Front)</span>
          {axisTicks.map((tick) => (
            <span
              key={`label-${tick.value}`}
              className="absolute -translate-x-1/2"
              style={{ left: `${tick.percent}%` }}
            >
              {tick.label}
            </span>
          ))}
          <span className="absolute right-0">{formatAxisPods(podLineNum)}</span>
        </div>
      </div>

      {/* Footer summary */}
      {earliestSegment && furthestSegment && (
        <div className="mt-2.5 pt-2.5 border-t border-pinto-gray-2/70 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-pinto-gray-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              Earliest plot:{" "}
              <span className="font-medium text-pinto-primary">{formatCompactPods(earliestSegment.startPlace)}</span>{" "}
              <span className="text-pinto-gray-4">
                ({formatPositionPercent(earliestSegment.startPlace, podLineNum)})
              </span>
            </span>
            {segments.length > 1 && (
              <span>
                Furthest plot:{" "}
                <span className="font-medium text-pinto-primary">{formatCompactPods(furthestSegment.startPlace)}</span>{" "}
                <span className="text-pinto-gray-4">
                  ({formatPositionPercent(furthestSegment.startPlace, podLineNum)})
                </span>
              </span>
            )}
          </div>
          {onSegmentSelect && (
            <span className="text-pinto-gray-4 hidden sm:inline">
              Hover to inspect · Click a segment to jump to plot
            </span>
          )}
        </div>
      )}
    </div>
  );
}
