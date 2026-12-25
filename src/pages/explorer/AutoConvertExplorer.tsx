import AutoConvertStatusPanel from "@/components/AutoConvert/AutoConvertStatusPanel";
import SwapFeesBurnedPanel from "@/components/AutoConvert/SwapFeesBurnedPanel";
import TooltipSimple from "@/components/TooltipSimple";
import { Button } from "@/components/ui/Button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { useAutoConvertData } from "@/state/useAutoConvertData";
import useTokenData from "@/state/useTokenData";
import {
  type AutoConvertSeasonHistoryRow,
  formatElapsedDurationSec,
  formatPdv6,
  formatPriceUsd6,
  formatSignedPct,
  formatUsd6,
  getAutoConvertFlowStatusLabel,
  getAutoConvertOracleReasonLabel,
  getAutoConvertOutcomeLabel,
  getAutoConvertReasonLabel,
} from "@/utils/autoConvertStatus";
import { findNearestObservedSvgIndex, svgXToContainerPct, useResponsiveChartSize } from "@/utils/svgChartGeometry";
import { cn } from "@/utils/utils";
import { useMemo, useRef, useState } from "react";

type HistoryFilter = "all" | "executed" | "stopped" | "qualifying" | "completed" | "other";
type ChartMetric = "seasonalBdv" | "cumulativeBdv" | "price";
export type SeasonChartTimeframe = "24H" | "7D" | "30D" | "3M" | "1Y" | "ALL";

export const SEASON_CHART_TIMEFRAMES: readonly {
  key: SeasonChartTimeframe;
  label: string;
  seasons: number | null;
}[] = [
  { key: "24H", label: "24H", seasons: 24 },
  { key: "7D", label: "7D", seasons: 24 * 7 },
  { key: "30D", label: "30D", seasons: 24 * 30 },
  { key: "3M", label: "3M", seasons: 24 * 90 },
  { key: "1Y", label: "1Y", seasons: 24 * 365 },
  { key: "ALL", label: "All", seasons: null },
];

export function filterHistoryByTimeframe(
  rows: readonly AutoConvertSeasonHistoryRow[],
  timeframe: SeasonChartTimeframe,
): AutoConvertSeasonHistoryRow[] {
  const tf = SEASON_CHART_TIMEFRAMES.find((t) => t.key === timeframe);
  if (!tf || tf.seasons === null || rows.length === 0) return [...rows];
  let latestSeason = 0;
  for (const r of rows) {
    if (r.season > latestSeason) latestSeason = r.season;
  }
  const minSeason = latestSeason - tf.seasons + 1;
  return rows.filter((r) => r.season >= minSeason);
}

function TimeframePills({
  value,
  onChange,
  ariaLabel,
}: {
  value: SeasonChartTimeframe;
  onChange: (tf: SeasonChartTimeframe) => void;
  ariaLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={ariaLabel}>
      {SEASON_CHART_TIMEFRAMES.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          className={cn(
            "px-2.5 py-1 rounded-full text-xs border transition-colors whitespace-nowrap",
            value === key
              ? "bg-pinto-primary text-white border-pinto-primary"
              : "bg-white text-pinto-secondary border-pinto-gray-2 hover:bg-pinto-gray-1",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

const PAGE_SIZE = 25;

export function buildPaginationItems(currentPage: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 0) return [];
  if (totalPages <= 11) {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  const clamped = Math.max(0, Math.min(currentPage, totalPages - 1));
  const start = Math.max(1, Math.min(clamped - 4, totalPages - 9));
  const end = Math.min(totalPages - 2, Math.max(clamped + 4, 8));

  const items: Array<number | "ellipsis"> = [0];
  if (start > 1) items.push("ellipsis");
  for (let p = start; p <= end; p++) {
    items.push(p);
  }
  if (end < totalPages - 2) items.push("ellipsis");
  items.push(totalPages - 1);
  return items;
}

export function classifyAutoConvertHistoryRow(row: AutoConvertSeasonHistoryRow): Exclude<HistoryFilter, "all"> {
  if (row.flowStatus === 7 || row.eventLabel?.includes("Minting Resumed")) return "completed";
  if (row.outcome === 3 || row.bdvConverted > 0n) return "executed";
  if (
    row.reason === 1 || // Inactive
    row.reason === 3 || // GovernancePause
    row.reason === 4 || // ResetPause
    row.reason === 5 || // OutflowPause
    row.outflowPaused ||
    row.eventLabel?.includes("Pause") ||
    row.eventLabel === "Ended"
  ) {
    return "stopped";
  }
  if (
    row.reason === 6 || // Qualification
    row.reason === 9 || // NoSchedule
    row.reason === 11 || // IncompleteIndex
    row.flowStatus === 3 || // AcceptableFlow
    row.flowStatus === 4 || // ExcessiveOutflow
    row.flowStatus === 5 || // Activated
    row.flowStatus === 6 // AtOrAbovePeg
  ) {
    return "qualifying";
  }
  return "other";
}

function outcomePillClass(row: AutoConvertSeasonHistoryRow): string {
  const cat = classifyAutoConvertHistoryRow(row);
  if (cat === "executed") return "bg-pinto-green-1 text-pinto-green-4 border-pinto-green-2";
  if (cat === "completed") return "bg-sky-50 text-sky-800 border-sky-200";
  if (cat === "stopped") return "bg-pinto-gray-1 text-pinto-primary border-pinto-gray-3";
  if (cat === "qualifying") return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-pinto-gray-1 text-pinto-gray-5 border-pinto-gray-2";
}

function AutoConvertHistoryChart({
  rows,
  metric,
  onMetricChange,
}: {
  rows: AutoConvertSeasonHistoryRow[];
  metric: ChartMetric;
  onMetricChange: (m: ChartMetric) => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { containerRef, width, height } = useResponsiveChartSize(760, 220);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [timeframe, setTimeframe] = useState<SeasonChartTimeframe>("ALL");

  const filteredRows = useMemo(() => filterHistoryByTimeframe(rows, timeframe), [rows, timeframe]);

  const ascending = useMemo(
    () =>
      [...filteredRows].sort(
        (a, b) => a.season - b.season || (a.autoConvertCycleId ?? 0) - (b.autoConvertCycleId ?? 0),
      ),
    [filteredRows],
  );
  const distinctSeasonCount = useMemo(() => new Set(filteredRows.map((r) => r.season)).size, [filteredRows]);

  const points = useMemo(() => {
    return ascending.map((r) => {
      let y: number | null = null;
      if (metric === "seasonalBdv") {
        y = Number(r.bdvConverted) / 1e6;
      } else if (metric === "cumulativeBdv") {
        y = Number(r.cumulativeBdvConverted ?? 0n) / 1e6;
      } else if (metric === "price") {
        y = r.pintoPriceUsd && r.pintoPriceUsd > 0n ? Number(r.pintoPriceUsd) / 1e6 : null;
      }
      return { season: r.season, y, row: r };
    });
  }, [ascending, metric]);

  const padX = 56;
  const padY = 20;
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padY * 2);

  const observedValues = points.map((p) => p.y).filter((v): v is number => v !== null && Number.isFinite(v));
  const minObserved = observedValues.length > 0 ? Math.min(...observedValues) : 0;
  const maxObserved = observedValues.length > 0 ? Math.max(...observedValues) : 1;
  let minY = 0;
  let maxY = Math.max(maxObserved, 1);
  if (metric === "price" && observedValues.length > 0) {
    const span = Math.max(maxObserved - minObserved, maxObserved * 0.04, 0.0005);
    const showPegLine = maxObserved >= 0.7;
    minY = Math.max(0, Math.min(minObserved - span * 0.2, showPegLine ? 0.95 : minObserved - span * 0.2));
    maxY = Math.max(maxObserved + span * 0.2, showPegLine ? 1.02 : maxObserved + span * 0.2);
  }
  if (maxY <= minY) maxY = minY + 1;

  const toX = (i: number) => (points.length <= 1 ? padX + innerW / 2 : padX + (i / (points.length - 1)) * innerW);
  const toY = (y: number) => padY + innerH - ((y - minY) / (maxY - minY)) * innerH;

  // Build segmented SVG path so missing observations (null) render as clean gaps rather than dropping to 0.
  const linePath = useMemo(() => {
    const parts: string[] = [];
    let drawing = false;
    points.forEach((p, i) => {
      if (p.y === null || !Number.isFinite(p.y)) {
        drawing = false;
        return;
      }
      parts.push(`${drawing ? "L" : "M"}${toX(i).toFixed(1)},${toY(p.y).toFixed(1)}`);
      drawing = true;
    });
    return parts.join(" ");
  }, [points, minY, maxY, width, height]);

  const barWidth = points.length > 0 ? Math.max(1, Math.min(14, (innerW / Math.max(points.length, 1)) * 0.8)) : 4;

  const formatAxis = (val: number) => {
    if (metric === "price") {
      const decimals = val < 0.1 ? 4 : 3;
      return `$${val.toFixed(decimals)}`;
    }
    if (val >= 1_000_000) return `${Number((val / 1_000_000).toFixed(1))}M`;
    if (val >= 1_000) return `${Number((val / 1_000).toFixed(1))}k`;
    return val.toFixed(0);
  };

  const handlePointer = (clientX: number) => {
    const idx = findNearestObservedSvgIndex(
      clientX,
      svgRef.current,
      points.length,
      width,
      height,
      padX,
      (i) => points[i]?.y !== null,
    );
    if (idx !== null) setActiveIndex(idx);
  };

  const activePoint = activeIndex !== null && activeIndex < points.length ? points[activeIndex] : null;
  const activeX = activeIndex !== null ? toX(activeIndex) : 0;
  const activeXPct =
    activeIndex !== null
      ? svgXToContainerPct(activeX, svgRef.current?.getBoundingClientRect() ?? null, width, height)
      : 0;
  const tooltipOnLeft = activeXPct > 55;

  const renderActiveDetails = (p: (typeof points)[number]) => {
    if (metric === "price") {
      const openPrice = p.row.pintoPriceUsd && p.row.pintoPriceUsd > 0n ? formatPriceUsd6(p.row.pintoPriceUsd) : "—";
      const delta = p.row.priceDeltaPct;
      return (
        <>
          <div className="font-medium text-pinto-primary">Season {p.season}</div>
          <div className="text-sky-700 font-medium">Opening: {openPrice}</div>
          {delta !== undefined && (
            <div className="text-pinto-gray-5">
              Post-convert:{" "}
              <span className={delta > 0.005 ? "text-pinto-green-4 font-medium" : "text-pinto-primary"}>
                {formatSignedPct(delta)}
              </span>
            </div>
          )}
          {p.row.bdvConverted > 0n && (
            <div className="text-pinto-gray-5">Converted: {formatPdv6(p.row.bdvConverted)} PDV</div>
          )}
        </>
      );
    }
    if (metric === "seasonalBdv") {
      const usd =
        p.row.valueUsd && p.row.valueUsd > 0n
          ? formatUsd6(p.row.valueUsd)
          : p.row.bdvConverted > 0n && p.row.pintoPriceUsd && p.row.pintoPriceUsd > 0n
            ? formatUsd6((p.row.bdvConverted * p.row.pintoPriceUsd) / 1_000_000n)
            : undefined;
      return (
        <>
          <div className="font-medium text-pinto-primary">Season {p.season}</div>
          <div className="text-pinto-green-4 font-medium">
            {formatPdv6(p.row.bdvConverted)} PDV{usd ? ` (${usd})` : ""}
          </div>
          {p.row.priceDeltaPct !== undefined && (
            <div className="text-pinto-gray-5">Price impact: {formatSignedPct(p.row.priceDeltaPct)}</div>
          )}
          {p.row.eventLabel && <div className="text-pinto-gray-5">{p.row.eventLabel}</div>}
        </>
      );
    }
    return (
      <>
        <div className="font-medium text-pinto-primary">Season {p.season}</div>
        <div className="text-pinto-green-4 font-medium">
          Cumulative: {formatPdv6(p.row.cumulativeBdvConverted ?? 0n)} PDV
        </div>
        {p.row.bdvConverted > 0n && (
          <div className="text-pinto-gray-5">This Season: +{formatPdv6(p.row.bdvConverted)} PDV</div>
        )}
      </>
    );
  };

  return (
    <div className="w-full rounded-[1rem] border border-pinto-gray-2 bg-white p-4 sm:p-6 flex flex-col gap-3 sm:gap-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="pinto-body sm:pinto-h4 font-medium text-pinto-primary">AutoConvert Season Timeline</div>
            <div className="pinto-xs sm:pinto-sm text-pinto-gray-4">
              {points.length > 0
                ? `Seasons ${points[0].season} – ${points[points.length - 1].season} (${distinctSeasonCount} observed ${distinctSeasonCount === 1 ? "Season" : "Seasons"})`
                : "No on-chain AutoConvert Season logs found in recent blocks"}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["seasonalBdv", "Seasonal PDV"],
                ["cumulativeBdv", "Cumulative PDV"],
                ["price", "Opening Price"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  onMetricChange(key);
                  setActiveIndex(null);
                }}
                className={cn(
                  "px-3 py-1 rounded-full text-xs border transition-colors",
                  metric === key
                    ? "bg-pinto-green-4 text-white border-pinto-green-4"
                    : "bg-pinto-gray-1 text-pinto-secondary border-pinto-gray-2 hover:bg-pinto-gray-2/60",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TimeframePills
            value={timeframe}
            onChange={(tf) => {
              setTimeframe(tf);
              setActiveIndex(null);
            }}
            ariaLabel="AutoConvert Season Timeline timeframe"
          />
        </div>
      </div>

      {/* Mobile tap/scrub readout strip so fingers never cover tooltip */}
      {activePoint && (
        <div
          data-testid="autoconvert-chart-mobile-readout"
          className="sm:hidden rounded-lg border border-pinto-gray-2 bg-pinto-off-white/80 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">{renderActiveDetails(activePoint)}</div>
          <button
            type="button"
            onClick={() => setActiveIndex(null)}
            className="text-pinto-gray-4 hover:text-pinto-primary text-xs px-1"
            aria-label="Clear selected point"
          >
            ×
          </button>
        </div>
      )}

      {points.length > 0 && observedValues.length > 0 ? (
        <div ref={containerRef} className="relative w-full h-[190px] sm:h-[220px]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-full select-none touch-pan-y cursor-crosshair"
            role="img"
            aria-label="AutoConvert Season Timeline Chart"
            onMouseMove={(e) => handlePointer(e.clientX)}
            onMouseLeave={() => setActiveIndex(null)}
            onTouchStart={(e) => {
              if (e.touches[0]) handlePointer(e.touches[0].clientX);
            }}
            onTouchMove={(e) => {
              if (e.touches[0]) handlePointer(e.touches[0].clientX);
            }}
          >
            {/* Horizontal grid lines */}
            {[0, 0.5, 1].map((frac) => {
              const val = minY + (maxY - minY) * frac;
              const y = toY(val);
              return (
                <g key={frac}>
                  <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#E5E7EB" strokeDasharray="3 3" />
                  <text x={padX - 8} y={y + 4} textAnchor="end" fontSize="11.5" fill="#6B7280">
                    {formatAxis(val)}
                  </text>
                </g>
              );
            })}

            {/* $1 peg line on price chart */}
            {metric === "price" && minY <= 1 && maxY >= 1 && (
              <line
                x1={padX}
                y1={toY(1)}
                x2={width - padX}
                y2={toY(1)}
                stroke="#0284C7"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
            )}

            {/* Bars for seasonal BDV, segmented line for cumulative / price */}
            {metric === "seasonalBdv" ? (
              points.map((p, i) => {
                if (p.y === null) return null;
                const x = toX(i) - barWidth / 2;
                const y = toY(p.y);
                const h = Math.max(0, padY + innerH - y);
                const cat = classifyAutoConvertHistoryRow(p.row);
                const fill =
                  cat === "executed"
                    ? "#246645"
                    : cat === "stopped"
                      ? "#1F2937"
                      : cat === "completed"
                        ? "#0284C7"
                        : cat === "qualifying"
                          ? "#D97706"
                          : "#9CA3AF";
                const isActive = activeIndex === i;
                return (
                  <rect
                    key={`${p.row.autoConvertCycleId ?? 0}:${p.season}`}
                    x={x}
                    y={y}
                    width={barWidth}
                    height={Math.max(h, p.y > 0 ? 2 : 0)}
                    fill={fill}
                    opacity={activeIndex !== null && !isActive ? 0.45 : 1}
                    rx={1.5}
                  />
                );
              })
            ) : (
              <>
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke={metric === "price" ? "#0284C7" : "#246645"}
                    strokeWidth="2.25"
                  />
                )}
                {points.map((p, i) =>
                  p.y === null ? null : (
                    <circle
                      key={`${p.row.autoConvertCycleId ?? 0}:${p.season}`}
                      cx={toX(i)}
                      cy={toY(p.y)}
                      r={activeIndex === i ? 5 : points.length > 60 ? 2 : 3}
                      fill={metric === "price" ? "#0284C7" : "#246645"}
                      stroke={activeIndex === i ? "#ffffff" : "none"}
                      strokeWidth={activeIndex === i ? 2 : 0}
                    />
                  ),
                )}
              </>
            )}

            {/* Vertical crosshair on hover / touch */}
            {activePoint && activePoint.y !== null && (
              <line
                x1={activeX}
                y1={padY}
                x2={activeX}
                y2={padY + innerH}
                stroke="#9CA3AF"
                strokeWidth="1"
                strokeDasharray="3 3"
                pointerEvents="none"
              />
            )}

            {/* X-axis start/mid/end season labels */}
            {[0, Math.floor((points.length - 1) / 2), points.length - 1]
              .filter((idx, pos, arr) => idx >= 0 && arr.indexOf(idx) === pos)
              .map((idx) => (
                <text key={idx} x={toX(idx)} y={height - 3} textAnchor="middle" fontSize="11.5" fill="#6B7280">
                  S{points[idx].season}
                </text>
              ))}
          </svg>

          {/* Desktop floating tooltip */}
          {activePoint && (
            <div
              data-testid="autoconvert-chart-tooltip"
              className="hidden sm:flex flex-col gap-0.5 pointer-events-none absolute top-2 z-20 rounded-lg border border-pinto-gray-2 bg-white/95 shadow-md px-3 py-2 text-xs whitespace-nowrap"
              style={{
                left: tooltipOnLeft ? undefined : `${Math.min(72, Math.max(2, activeXPct + 1.5))}%`,
                right: tooltipOnLeft ? `${Math.min(72, Math.max(2, 100 - activeXPct + 1.5))}%` : undefined,
              }}
            >
              {renderActiveDetails(activePoint)}
            </div>
          )}
        </div>
      ) : (
        <div className="py-10 text-center pinto-sm text-pinto-gray-4">
          No observations recorded for this metric in the scanned block window yet.
        </div>
      )}
    </div>
  );
}

function ChillFactorChart({ rows }: { rows: AutoConvertSeasonHistoryRow[] }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { containerRef, width, height } = useResponsiveChartSize(760, 210);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [timeframe, setTimeframe] = useState<SeasonChartTimeframe>("ALL");

  const filteredRows = useMemo(() => filterHistoryByTimeframe(rows, timeframe), [rows, timeframe]);

  const ascending = useMemo(
    () =>
      [...filteredRows].sort(
        (a, b) => a.season - b.season || (a.autoConvertCycleId ?? 0) - (b.autoConvertCycleId ?? 0),
      ),
    [filteredRows],
  );

  const points = useMemo(
    () =>
      ascending.map((r) => ({
        season: r.season,
        chill: r.chillFactor !== undefined ? Number(r.chillFactor) : null,
        required:
          r.requiredChillFactor !== undefined && r.requiredChillFactor > 0n ? Number(r.requiredChillFactor) : null,
        qualified: Boolean(r.qualified),
        row: r,
      })),
    [ascending],
  );

  const observedChill = points.map((p) => p.chill).filter((v): v is number => v !== null && Number.isFinite(v));
  const observedReq = points.map((p) => p.required).filter((v): v is number => v !== null && Number.isFinite(v));
  const latestWithChill = [...points].reverse().find((p) => p.chill !== null);

  const padX = 56;
  const padY = 20;
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padY * 2);

  const maxY = Math.max(...observedChill, ...observedReq, 1);
  const toX = (i: number) => (points.length <= 1 ? padX + innerW / 2 : padX + (i / (points.length - 1)) * innerW);
  const toY = (y: number) => padY + innerH - (y / maxY) * innerH;

  const buildPath = (getter: (p: (typeof points)[number]) => number | null) => {
    const parts: string[] = [];
    let drawing = false;
    points.forEach((p, i) => {
      const v = getter(p);
      if (v === null || !Number.isFinite(v)) {
        drawing = false;
        return;
      }
      parts.push(`${drawing ? "L" : "M"}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`);
      drawing = true;
    });
    return parts.join(" ");
  };

  const chillPath = useMemo(() => buildPath((p) => p.chill), [points, maxY, width, height]);
  const reqPath = useMemo(() => buildPath((p) => p.required), [points, maxY, width, height]);

  const handlePointer = (clientX: number) => {
    const idx = findNearestObservedSvgIndex(
      clientX,
      svgRef.current,
      points.length,
      width,
      height,
      padX,
      (i) => points[i]?.chill !== null,
    );
    if (idx !== null) setActiveIndex(idx);
  };

  const activePoint = activeIndex !== null && activeIndex < points.length ? points[activeIndex] : null;
  const activeX = activeIndex !== null ? toX(activeIndex) : 0;
  const activeXPct =
    activeIndex !== null
      ? svgXToContainerPct(activeX, svgRef.current?.getBoundingClientRect() ?? null, width, height)
      : 0;
  const tooltipOnLeft = activeXPct > 55;

  return (
    <div className="w-full rounded-[1rem] border border-pinto-gray-2 bg-white p-4 sm:p-6 flex flex-col gap-3 sm:gap-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <div className="pinto-body sm:pinto-h4 font-medium text-pinto-primary">Chill Factor Over Time</div>
            <div className="pinto-xs sm:pinto-sm text-pinto-gray-4">
              {latestWithChill
                ? `Latest (Season ${latestWithChill.season}): ${latestWithChill.chill}${
                    latestWithChill.required !== null ? ` / ${latestWithChill.required}` : ""
                  }${latestWithChill.qualified ? " · Qualified" : ""}`
                : "No Chill Factor observations recorded in recent blocks"}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-pinto-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-0.5 bg-amber-600 rounded" />
              <span>Chill Factor</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 border-t-2 border-dashed border-pinto-green-4" />
              <span>Required Threshold</span>
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TimeframePills
            value={timeframe}
            onChange={(tf) => {
              setTimeframe(tf);
              setActiveIndex(null);
            }}
            ariaLabel="Chill Factor Over Time timeframe"
          />
        </div>
      </div>

      {activePoint && activePoint.chill !== null && (
        <div className="sm:hidden rounded-lg border border-pinto-gray-2 bg-pinto-off-white/80 px-3 py-2 text-xs flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="font-medium text-pinto-primary">Season {activePoint.season}</span>
            <span className={activePoint.qualified ? "text-pinto-green-4 font-medium" : "text-amber-700 font-medium"}>
              {activePoint.chill}
              {activePoint.required !== null ? ` / ${activePoint.required}` : ""}
              {activePoint.qualified ? " (Qualified)" : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveIndex(null)}
            className="text-pinto-gray-4 hover:text-pinto-primary text-xs px-1"
            aria-label="Clear selected point"
          >
            ×
          </button>
        </div>
      )}

      {points.length > 0 && observedChill.length > 0 ? (
        <div ref={containerRef} className="relative w-full h-[185px] sm:h-[210px]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-full select-none touch-pan-y cursor-crosshair"
            role="img"
            aria-label="Chill Factor Over Time Chart"
            onMouseMove={(e) => handlePointer(e.clientX)}
            onMouseLeave={() => setActiveIndex(null)}
            onTouchStart={(e) => {
              if (e.touches[0]) handlePointer(e.touches[0].clientX);
            }}
            onTouchMove={(e) => {
              if (e.touches[0]) handlePointer(e.touches[0].clientX);
            }}
          >
            {[0, 0.5, 1].map((frac) => {
              const val = maxY * frac;
              const y = toY(val);
              return (
                <g key={frac}>
                  <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#E5E7EB" strokeDasharray="3 3" />
                  <text x={padX - 8} y={y + 4} textAnchor="end" fontSize="11.5" fill="#6B7280">
                    {Math.round(val)}
                  </text>
                </g>
              );
            })}

            {reqPath && <path d={reqPath} fill="none" stroke="#246645" strokeWidth="1.75" strokeDasharray="5 4" />}

            {chillPath && <path d={chillPath} fill="none" stroke="#D97706" strokeWidth="2.25" />}

            {points.map((p, i) =>
              p.chill === null ? null : (
                <circle
                  key={`cf:${p.row.autoConvertCycleId ?? 0}:${p.season}`}
                  cx={toX(i)}
                  cy={toY(p.chill)}
                  r={activeIndex === i ? 5 : points.length > 60 ? 2 : 3}
                  fill={p.qualified ? "#246645" : "#D97706"}
                  stroke={activeIndex === i ? "#ffffff" : "none"}
                  strokeWidth={activeIndex === i ? 2 : 0}
                />
              ),
            )}

            {activePoint && activePoint.chill !== null && (
              <line
                x1={activeX}
                y1={padY}
                x2={activeX}
                y2={padY + innerH}
                stroke="#9CA3AF"
                strokeWidth="1"
                strokeDasharray="3 3"
                pointerEvents="none"
              />
            )}

            {[0, Math.floor((points.length - 1) / 2), points.length - 1]
              .filter((idx, pos, arr) => idx >= 0 && arr.indexOf(idx) === pos)
              .map((idx) => (
                <text key={idx} x={toX(idx)} y={height - 3} textAnchor="middle" fontSize="11.5" fill="#6B7280">
                  S{points[idx].season}
                </text>
              ))}
          </svg>

          {activePoint && activePoint.chill !== null && (
            <div
              className="hidden sm:flex flex-col gap-0.5 pointer-events-none absolute top-2 z-20 rounded-lg border border-pinto-gray-2 bg-white/95 shadow-md px-3 py-2 text-xs whitespace-nowrap"
              style={{
                left: tooltipOnLeft ? undefined : `${Math.min(72, Math.max(2, activeXPct + 1.5))}%`,
                right: tooltipOnLeft ? `${Math.min(72, Math.max(2, 100 - activeXPct + 1.5))}%` : undefined,
              }}
            >
              <div className="font-medium text-pinto-primary">Season {activePoint.season}</div>
              <div className={activePoint.qualified ? "text-pinto-green-4 font-medium" : "text-amber-700 font-medium"}>
                Chill Factor: {activePoint.chill}
                {activePoint.required !== null ? ` / ${activePoint.required}` : ""}
              </div>
              {activePoint.qualified && <div className="text-pinto-green-4">Qualified</div>}
            </div>
          )}
        </div>
      ) : (
        <div className="py-8 text-center pinto-sm text-pinto-gray-4">
          No Chill Factor observations recorded in the scanned block window yet.
        </div>
      )}
    </div>
  );
}

export interface FlowAllowanceExplanation {
  title: string;
  explanation: string;
  crossedThreshold: boolean;
  allowanceUsd?: bigint;
  pauseThresholdUsd?: bigint;
  multiplierLabel: string;
  allowanceDiffText?: string;
  pauseDiffText?: string;
}

export function describeFlowAllowance(
  row: AutoConvertSeasonHistoryRow,
  outflowMultiplierBps = 30_000,
  wellNameByAddress?: ReadonlyMap<string, string>,
): FlowAllowanceExplanation {
  const multBps = outflowMultiplierBps > 0 ? outflowMultiplierBps : 30_000;
  const multFactor = multBps / 10_000;
  const multiplierLabel = `${Number(multFactor.toFixed(2))}×`;
  const allowanceUsd = row.allowanceUsd && row.allowanceUsd > 0n ? row.allowanceUsd : undefined;
  const pauseThresholdUsd = allowanceUsd ? (allowanceUsd * BigInt(multBps)) / 10_000n : undefined;

  if (row.adverseUsd !== undefined) {
    const crossedAllowance = allowanceUsd !== undefined && row.adverseUsd > allowanceUsd;
    const crossedPause = pauseThresholdUsd !== undefined && row.adverseUsd > pauseThresholdUsd;

    const allowanceDiffText =
      allowanceUsd !== undefined
        ? crossedAllowance
          ? `Over allowance by ${formatUsd6(row.adverseUsd - allowanceUsd)}/hr`
          : `Within allowance (${formatUsd6(allowanceUsd - row.adverseUsd)}/hr headroom)`
        : undefined;

    const pauseDiffText =
      pauseThresholdUsd !== undefined
        ? crossedPause
          ? `Crossed pause threshold by ${formatUsd6(row.adverseUsd - pauseThresholdUsd)}/hr`
          : `Within pause limit (${formatUsd6(pauseThresholdUsd - row.adverseUsd)}/hr headroom)`
        : undefined;

    return {
      title: crossedPause
        ? "Outflow Pause Threshold Crossed"
        : crossedAllowance
          ? "Above Qualification Allowance"
          : "Valid 24h Flow Measurement",
      explanation: crossedPause
        ? "Rolling 24-hour average adverse outflow exceeded the outflow pause threshold, pausing AutoConvert until flow recovers."
        : crossedAllowance
          ? "Rolling outflow exceeded the qualification allowance but stayed within the pause limit. Before a Cycle, this lowers the Chill Factor by one at a valid below-peg Sunrise, down to zero."
          : row.adverseUsd === 0n
            ? "Rolling 24-hour net trading flow was flat or net inflow ($0.00/hr adverse outflow). No threshold was crossed."
            : "Rolling 24-hour average adverse outflow stayed within both the qualification allowance and pause threshold.",
      crossedThreshold: crossedPause || crossedAllowance,
      allowanceUsd,
      pauseThresholdUsd,
      multiplierLabel,
      allowanceDiffText,
      pauseDiffText,
    };
  }

  if (row.measurementValid === false) {
    if (row.outflowPaused) {
      return {
        title: "Flow Meter Invalidated (Fail-Closed Pause)",
        explanation:
          "A tracked Well's trading-flow meter was invalidated (for example, LP was drained to zero and reseeded). AutoConvert paused fail-closed until a clean 24-hour rolling flow window completes — this was a meter invalidation rather than an outflow-volume threshold breach.",
        crossedThreshold: false,
        allowanceUsd,
        pauseThresholdUsd,
        multiplierLabel,
      };
    }
    if (row.invalidOracleWells && row.invalidOracleWells.length > 0) {
      const wellDetails = row.invalidOracleWells.map((item) => {
        const name =
          wellNameByAddress?.get(item.well.toLowerCase()) ?? `${item.well.slice(0, 6)}…${item.well.slice(-4)}`;
        return `${name} (${getAutoConvertOracleReasonLabel(item.reason)})`;
      });
      const isShortCatchupSunrise = row.oracleLookbackSec !== undefined && row.oracleLookbackSec > 4500;
      return {
        title: isShortCatchupSunrise ? "Short Catch-Up Sunrise (Snapshot Skipped)" : "Opening Snapshot Skipped",
        explanation: isShortCatchupSunrise
          ? `This Season was a short (<45m) catch-up Sunrise following a late Sunrise, which triggered the 2-hour fallback window and skipped the snapshot for ${wellDetails.join(", ")}. Because Sunrises must stay within 45m–75m for a continuous 24-hour flow measurement, the 24h window reset while preserving the Chill Factor. No outflow threshold was crossed.`
          : `An opening snapshot was skipped for ${wellDetails.join(", ")}, so no flow baseline was opened for this Season and the 24-hour flow measurement must refill on consistent ~1-hour Sunrises. The Chill Factor is preserved and no outflow threshold was crossed.`,
        crossedThreshold: false,
        allowanceUsd,
        pauseThresholdUsd,
        multiplierLabel,
      };
    }
    if (row.oracleLookbackSec !== undefined && (row.oracleLookbackSec > 4500 || row.oracleLookbackSec < 2700)) {
      if (row.oracleLookbackSec > 4500 && row.oracleLookbackSec <= 5400) {
        const overSec = row.oracleLookbackSec - 4500;
        return {
          title: "Late Sunrise (Over 75m Limit)",
          explanation: `Elapsed time since the prior Sunrise was ${formatElapsedDurationSec(row.oracleLookbackSec)} (${formatElapsedDurationSec(overSec)} over the 75m maximum). AutoConvert requires consistent 45m–75m Sunrise intervals for a continuous 24-hour flow measurement, so the 24h window reset to 0h / 24h while preserving the Chill Factor. No outflow threshold was crossed.`,
          crossedThreshold: false,
          allowanceUsd,
          pauseThresholdUsd,
          multiplierLabel,
        };
      }
      return {
        title: "Inconsistent Sunrise Interval",
        explanation: `This Sunrise fell outside the required 45m–75m interval tolerance (lookback ${formatElapsedDurationSec(row.oracleLookbackSec)}), resetting the 24-hour flow measurement while preserving the Chill Factor. No outflow threshold was crossed.`,
        crossedThreshold: false,
        allowanceUsd,
        pauseThresholdUsd,
        multiplierLabel,
      };
    }
    if (row.flowStatus === 2) {
      return {
        title: "Inconsistent Sunrise Interval",
        explanation:
          "The time elapsed between the previous Sunrise opening and this Sunrise fell outside the allowed 45m–75m interval tolerance, resetting the 24-hour flow measurement while preserving the Chill Factor. No outflow threshold was crossed.",
        crossedThreshold: false,
        allowanceUsd,
        pauseThresholdUsd,
        multiplierLabel,
      };
    }
    if (row.flowStatus === 1) {
      return {
        title: "Flow Window Refilling / Reset",
        explanation:
          "No complete 24-hour flow measurement was available for this Season — either a recent Sunrise fell outside the consistent 45m–75m window or the 24-hour window is refilling. The Chill Factor is preserved and no outflow threshold was crossed.",
        crossedThreshold: false,
        allowanceUsd,
        pauseThresholdUsd,
        multiplierLabel,
      };
    }
    return {
      title: "24h Flow Window Warming Up / Incomplete",
      explanation:
        "No valid 24-hour rolling flow average was available yet for this Season (typically while the window refills 24 consecutive hourly samples after a Sunrise gap, reset, or configuration change). No outflow threshold was crossed.",
      crossedThreshold: false,
      allowanceUsd,
      pauseThresholdUsd,
      multiplierLabel,
    };
  }

  return {
    title: "Flow Observation Unavailable",
    explanation: "No closed-interval flow observation was emitted in this Season's event log.",
    crossedThreshold: false,
    allowanceUsd,
    pauseThresholdUsd,
    multiplierLabel,
  };
}

export default function AutoConvertExplorer() {
  const {
    data: snapshot,
    history,
    isHistoryLoading,
    isHistoryError,
    isFacetProbeError,
  } = useAutoConvertData({
    includeHistory: true,
  });
  const outflowMultiplierBps = snapshot?.outflowMultiplierBps ?? 30_000;
  const { lpTokens } = useTokenData();
  const wellNameByAddress = useMemo(() => new Map(lpTokens.map((t) => [t.address.toLowerCase(), t.name])), [lpTokens]);
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [metric, setMetric] = useState<ChartMetric>("seasonalBdv");
  const [page, setPage] = useState(0);

  const summary = useMemo(() => {
    let executedCount = 0;
    let stoppedCount = 0;
    let qualifyingCount = 0;
    let completedCount = 0;
    let otherCount = 0;
    let totalBdv = 0n;
    const distinctSeasons = new Set<number>();
    for (const row of history) {
      distinctSeasons.add(row.season);
      const cat = classifyAutoConvertHistoryRow(row);
      if (cat === "executed") executedCount += 1;
      else if (cat === "stopped") stoppedCount += 1;
      else if (cat === "qualifying") qualifyingCount += 1;
      else if (cat === "completed") completedCount += 1;
      else otherCount += 1;
      totalBdv += row.bdvConverted;
    }
    return {
      totalSeasons: distinctSeasons.size,
      executedCount,
      stoppedCount,
      qualifyingCount,
      completedCount,
      otherCount,
      totalBdv,
    };
  }, [history]);

  const filtered = useMemo(() => {
    if (filter === "all") return history;
    return history.filter((r) => classifyAutoConvertHistoryRow(r) === filter);
  }, [history, filter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const clampedPage = Math.min(page, totalPages - 1);
  const pageRows = filtered.slice(clampedPage * PAGE_SIZE, (clampedPage + 1) * PAGE_SIZE);
  const showExplorerDetails = Boolean(snapshot?.supported || history.length > 0 || isHistoryLoading);

  return (
    <div className="flex flex-col gap-6 w-full pb-10">
      <AutoConvertStatusPanel variant="explorer" />

      {isFacetProbeError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900">
          Unable to verify AutoConvert facet deployment on the connected RPC. History polling will begin automatically
          once the RPC responds.
        </div>
      ) : isHistoryError ? (
        <div className="rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 text-sm text-red-900">
          Unable to load AutoConvert event logs from the RPC. Live on-chain status above remains active; retry or check
          RPC log limits.
        </div>
      ) : null}

      {showExplorerDetails && (
        <>
          {/* History summary counters (strictly scoped to the scanned log window) */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-xl border border-pinto-gray-2 bg-white p-3.5">
              <div className="pinto-xs text-pinto-gray-4">Observed Seasons</div>
              <div className="pinto-h4 font-medium text-pinto-primary mt-0.5">{summary.totalSeasons}</div>
            </div>
            <div className="rounded-xl border border-pinto-gray-2 bg-white p-3.5">
              <div className="pinto-xs text-pinto-gray-4">Conversions Executed</div>
              <div className="pinto-h4 font-medium text-pinto-green-4 mt-0.5">{summary.executedCount}</div>
            </div>
            <div className="rounded-xl border border-pinto-gray-2 bg-white p-3.5">
              <div className="pinto-xs text-pinto-gray-4">Paused / Stopped</div>
              <div className="pinto-h4 font-medium text-pinto-primary mt-0.5">{summary.stoppedCount}</div>
            </div>
            <div className="rounded-xl border border-pinto-gray-2 bg-white p-3.5">
              <div className="pinto-xs text-pinto-gray-4">Completed Cycles</div>
              <div className="pinto-h4 font-medium text-sky-700 mt-0.5">{summary.completedCount}</div>
            </div>
            <div className="rounded-xl border border-pinto-gray-2 bg-white p-3.5 col-span-2 sm:col-span-1">
              <div className="pinto-xs text-pinto-gray-4">Logged Volume (Window)</div>
              <div className="pinto-h4 font-medium text-pinto-primary mt-0.5">{formatPdv6(summary.totalBdv)} PDV</div>
            </div>
          </div>

          {/* Season timeline chart */}
          <AutoConvertHistoryChart rows={history} metric={metric} onMetricChange={setMetric} />

          {/* Dedicated Chill Factor chart */}
          <ChillFactorChart rows={history} />

          {/* Swap Fees Burned across PintoFeeWells */}
          <SwapFeesBurnedPanel />

          {/* Season-by-season table */}
          <div className="w-full rounded-[1rem] border border-pinto-gray-2 bg-white overflow-hidden">
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-pinto-gray-2">
              <div>
                <div className="pinto-body sm:pinto-h4 font-medium text-pinto-primary">Season Activity Log</div>
                <div className="pinto-xs sm:pinto-sm text-pinto-gray-4">
                  Live on-chain Sunrise decisions, flow observations, and AutoConvert batches
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["all", `All (${history.length})`],
                    ["executed", `Executed (${summary.executedCount})`],
                    ["stopped", `Paused/Stopped (${summary.stoppedCount})`],
                    ["qualifying", `Qualifying (${summary.qualifyingCount})`],
                    ["completed", `Completed (${summary.completedCount})`],
                    ...(summary.otherCount > 0
                      ? ([["other", `Other (${summary.otherCount})`]] as [HistoryFilter, string][])
                      : []),
                  ] as [HistoryFilter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setFilter(key);
                      setPage(0);
                    }}
                    className={cn(
                      "px-3 py-1 rounded-full text-xs border transition-colors",
                      filter === key
                        ? "bg-pinto-green-4 text-white border-pinto-green-4"
                        : "bg-pinto-gray-1 text-pinto-secondary border-pinto-gray-2 hover:bg-pinto-gray-2/60",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto overscroll-auto">
              <Table noOverflow className="w-full">
                <TableHeader className="bg-pinto-gray-1">
                  <TableRow className="hover:bg-pinto-gray-1">
                    <TableHead className="text-black font-normal text-xs sm:text-sm">Season</TableHead>
                    <TableHead className="text-black font-normal text-xs sm:text-sm">Status / Event</TableHead>
                    <TableHead className="text-black font-normal text-xs sm:text-sm">Decision / Reason</TableHead>
                    <TableHead className="text-black font-normal text-xs sm:text-sm">Chill Factor</TableHead>
                    <TableHead className="text-black font-normal text-xs sm:text-sm">
                      <span className="inline-flex items-center gap-1">
                        <span>Flow / Allowance</span>
                        <TooltipSimple
                          showOnMobile
                          content={
                            <div className="flex flex-col gap-1 text-xs max-w-[280px] text-left font-normal">
                              <div className="font-medium text-pinto-primary">Rolling 24h Outflow vs. Thresholds</div>
                              <div>
                                Measures rolling 24-hour average hourly net PINTO selling (adverse outflow) across
                                tracked Wells.
                              </div>
                              <div>
                                <span className="font-medium text-pinto-primary">Allowance (1×):</span> Max outflow
                                allowed while advancing Chill Factor qualification.
                              </div>
                              <div>
                                <span className="font-medium text-pinto-primary">
                                  Pause Threshold ({outflowMultiplierBps / 10_000}×):
                                </span>{" "}
                                Exceeding this pauses AutoConvert until flow recovers.
                              </div>
                            </div>
                          }
                        />
                      </span>
                    </TableHead>
                    <TableHead className="text-black font-normal text-xs sm:text-sm text-right">
                      Opening Price
                    </TableHead>
                    <TableHead className="text-black font-normal text-xs sm:text-sm text-right">
                      Converted PDV
                    </TableHead>
                    <TableHead className="text-black font-normal text-xs sm:text-sm text-right">
                      Cumulative PDV
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isHistoryLoading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-pinto-gray-4 text-sm">
                        Loading AutoConvert Season logs…
                      </TableCell>
                    </TableRow>
                  ) : pageRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-pinto-gray-4 text-sm">
                        {isFacetProbeError
                          ? "Unable to verify AutoConvert deployment on the connected RPC."
                          : isHistoryError
                            ? "Failed to load AutoConvert Season logs."
                            : "No matching AutoConvert Seasons found."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    pageRows.map((row) => (
                      <TableRow
                        key={`${row.autoConvertCycleId ?? 0}:${row.season}`}
                        className="bg-white hover:bg-pinto-gray-1/60"
                      >
                        <TableCell className="font-medium text-xs sm:text-sm whitespace-nowrap">
                          Season {row.season}
                          {row.autoConvertCycleId ? (
                            <span className="ml-1.5 text-[11px] text-pinto-gray-4">C{row.autoConvertCycleId}</span>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-xs sm:text-sm">
                          <span
                            className={cn(
                              "inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-medium whitespace-nowrap",
                              outcomePillClass(row),
                            )}
                          >
                            {row.eventLabel ??
                              (row.outcome === 3
                                ? "Converted"
                                : row.flowStatus !== undefined
                                  ? getAutoConvertFlowStatusLabel(row.flowStatus)
                                  : getAutoConvertOutcomeLabel(row.outcome))}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs sm:text-sm text-pinto-secondary">
                          {row.outcome !== undefined ? (
                            <span>
                              {getAutoConvertOutcomeLabel(row.outcome)}
                              {row.reason !== undefined && row.reason !== 0
                                ? ` · ${getAutoConvertReasonLabel(row.reason)}`
                                : ""}
                            </span>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="text-xs sm:text-sm text-pinto-secondary whitespace-nowrap">
                          {row.chillFactor !== undefined &&
                          row.requiredChillFactor !== undefined &&
                          row.requiredChillFactor > 0n ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="font-medium text-pinto-primary">
                                {row.chillFactor.toString()} / {row.requiredChillFactor.toString()}
                              </span>
                              {row.qualified && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-pinto-green-1 text-pinto-green-4 border border-pinto-green-2">
                                  Qualified
                                </span>
                              )}
                            </span>
                          ) : row.chillFactor !== undefined ? (
                            <span className="inline-flex items-center gap-1">
                              <span className="font-medium text-pinto-primary">{row.chillFactor.toString()}</span>
                              {row.requiredChillFactor === 0n && (
                                <TooltipSimple
                                  showOnMobile
                                  content={`The Chill Factor stayed preserved at ${row.chillFactor.toString()}. The required target wasn't recalculated this Season because an opening Well snapshot was skipped (for example, during a <45m catch-up Sunrise after a late Sunrise) — it resumes on the next normal Sunrise.`}
                                />
                              )}
                            </span>
                          ) : row.qualified ? (
                            "Qualified"
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="text-xs sm:text-sm text-pinto-secondary whitespace-nowrap">
                          {(() => {
                            const flowInfo = describeFlowAllowance(row, outflowMultiplierBps, wellNameByAddress);
                            const hasTooltip = row.adverseUsd !== undefined || row.measurementValid === false;
                            return (
                              <>
                                <div className="inline-flex items-center gap-1">
                                  {row.adverseUsd !== undefined ? (
                                    <span>Adverse {formatUsd6(row.adverseUsd)}/hr</span>
                                  ) : row.measurementValid === false ? (
                                    <span className="text-pinto-gray-4">Measurement invalid</span>
                                  ) : (
                                    "—"
                                  )}
                                  {hasTooltip && (
                                    <TooltipSimple
                                      showOnMobile
                                      content={
                                        <div className="flex flex-col gap-1 text-xs max-w-[290px] whitespace-normal text-left">
                                          <div className="font-medium text-pinto-primary">{flowInfo.title}</div>
                                          <div className="text-pinto-gray-5">{flowInfo.explanation}</div>
                                          {row.adverseUsd !== undefined && (
                                            <div>
                                              24h Avg Adverse Outflow:{" "}
                                              <span className="font-medium text-pinto-primary">
                                                {formatUsd6(row.adverseUsd)}/hr
                                              </span>
                                            </div>
                                          )}
                                          {flowInfo.allowanceUsd !== undefined && (
                                            <div>
                                              Qualification Allowance:{" "}
                                              <span className="font-medium text-pinto-primary">
                                                {formatUsd6(flowInfo.allowanceUsd)}/hr
                                              </span>
                                              {flowInfo.allowanceDiffText ? ` · ${flowInfo.allowanceDiffText}` : ""}
                                            </div>
                                          )}
                                          {flowInfo.pauseThresholdUsd !== undefined && (
                                            <div>
                                              Pause Threshold ({flowInfo.multiplierLabel}):{" "}
                                              <span className="font-medium text-pinto-primary">
                                                {formatUsd6(flowInfo.pauseThresholdUsd)}/hr
                                              </span>
                                              {flowInfo.pauseDiffText ? ` · ${flowInfo.pauseDiffText}` : ""}
                                            </div>
                                          )}
                                          {row.flowStatus !== undefined && (
                                            <div className="text-pinto-gray-4">
                                              Flow status: {getAutoConvertFlowStatusLabel(row.flowStatus)}
                                            </div>
                                          )}
                                        </div>
                                      }
                                    />
                                  )}
                                </div>
                                {row.allowanceUsd !== undefined && row.allowanceUsd > 0n && (
                                  <div className="text-[11px] text-pinto-gray-4">
                                    Allow {formatUsd6(row.allowanceUsd)}/hr
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </TableCell>
                        <TableCell className="text-xs sm:text-sm text-right whitespace-nowrap">
                          {row.pintoPriceUsd ? (
                            <span>
                              <span>{formatPriceUsd6(row.pintoPriceUsd)}</span>
                              {row.priceDeltaPct !== undefined && (
                                <span
                                  className={cn(
                                    "ml-1 text-xs",
                                    row.priceDeltaPct > 0.005
                                      ? "text-pinto-green-4"
                                      : row.priceDeltaPct < -0.005
                                        ? "text-red-700"
                                        : "text-pinto-gray-4",
                                  )}
                                >
                                  ({formatSignedPct(row.priceDeltaPct)})
                                </span>
                              )}
                            </span>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="text-xs sm:text-sm text-right font-medium whitespace-nowrap">
                          {row.bdvConverted > 0n ? (
                            <span className="text-pinto-green-4">+{formatPdv6(row.bdvConverted)}</span>
                          ) : (
                            <span className="text-pinto-gray-4">0</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs sm:text-sm text-right whitespace-nowrap">
                          {row.cumulativeBdvConverted !== undefined ? formatPdv6(row.cumulativeBdvConverted) : "—"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-pinto-gray-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs sm:text-sm">
                <span className="text-pinto-gray-4">
                  Page {clampedPage + 1} of {totalPages} ({filtered.length} Seasons)
                </span>
                <nav aria-label="Season Activity Log pagination" className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="outline-secondary"
                    size="sm"
                    disabled={clampedPage <= 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    Previous
                  </Button>
                  <div className="flex flex-wrap items-center gap-1">
                    {buildPaginationItems(clampedPage, totalPages).map((item, idx) =>
                      item === "ellipsis" ? (
                        <span
                          key={`ellipsis-${idx}`}
                          className="px-1.5 text-pinto-gray-4 select-none"
                          aria-hidden="true"
                        >
                          …
                        </span>
                      ) : (
                        <button
                          key={`page-${item}`}
                          type="button"
                          onClick={() => setPage(item)}
                          aria-current={item === clampedPage ? "page" : undefined}
                          className={cn(
                            "min-w-[2rem] h-8 px-2 rounded-lg text-xs border transition-colors",
                            item === clampedPage
                              ? "bg-pinto-green-4 text-white border-pinto-green-4 font-medium"
                              : "bg-white text-pinto-secondary border-pinto-gray-2 hover:bg-pinto-gray-1",
                          )}
                        >
                          {item + 1}
                        </button>
                      ),
                    )}
                  </div>
                  <Button
                    variant="outline-secondary"
                    size="sm"
                    disabled={clampedPage >= totalPages - 1}
                    onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  >
                    Next
                  </Button>
                </nav>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
