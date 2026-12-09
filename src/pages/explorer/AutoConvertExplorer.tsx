import AutoConvertStatusPanel from "@/components/AutoConvert/AutoConvertStatusPanel";
import SwapFeesBurnedPanel from "@/components/AutoConvert/SwapFeesBurnedPanel";
import { Button } from "@/components/ui/Button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { useAutoConvertData } from "@/state/useAutoConvertData";
import {
  type AutoConvertSeasonHistoryRow,
  formatPdv6,
  formatPriceUsd6,
  formatSignedPct,
  formatUsd6,
  getAutoConvertFlowStatusLabel,
  getAutoConvertOutcomeLabel,
  getAutoConvertReasonLabel,
} from "@/utils/autoConvertStatus";
import { cn } from "@/utils/utils";
import { useMemo, useState } from "react";

type HistoryFilter = "all" | "executed" | "stopped" | "qualifying" | "completed" | "other";
type ChartMetric = "seasonalBdv" | "cumulativeBdv" | "price";

const PAGE_SIZE = 25;

export function classifyAutoConvertHistoryRow(row: AutoConvertSeasonHistoryRow): Exclude<HistoryFilter, "all"> {
  if (row.flowStatus === 7 || row.eventLabel?.includes("Peg Restored")) return "completed";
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
  const ascending = useMemo(
    () =>
      [...rows].sort(
        (a, b) => a.season - b.season || (a.autoConvertCycleId ?? 0) - (b.autoConvertCycleId ?? 0),
      ),
    [rows],
  );
  const distinctSeasonCount = useMemo(() => new Set(rows.map((r) => r.season)).size, [rows]);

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

  const width = 920;
  const height = 220;
  const padX = 52;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const observedValues = points.map((p) => p.y).filter((v): v is number => v !== null && Number.isFinite(v));
  const rawMin = metric === "price" ? Math.min(...observedValues, 0.95) : 0;
  const rawMax = Math.max(...observedValues, metric === "price" ? 1.02 : 1);
  const minY = Number.isFinite(rawMin) ? rawMin : 0;
  const maxY = rawMax > minY ? rawMax : minY + 1;

  const toX = (i: number) =>
    points.length <= 1 ? padX + innerW / 2 : padX + (i / (points.length - 1)) * innerW;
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
  }, [points, minY, maxY]);

  const barWidth = points.length > 0 ? Math.max(2, Math.min(12, innerW / Math.max(points.length, 1) - 1.5)) : 4;

  const formatAxis = (val: number) => {
    if (metric === "price") return `$${val.toFixed(3)}`;
    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `${(val / 1_000).toFixed(1)}k`;
    return val.toFixed(0);
  };

  return (
    <div className="w-full rounded-[1rem] border border-pinto-gray-2 bg-white p-4 sm:p-6 flex flex-col gap-4">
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
              onClick={() => onMetricChange(key)}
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

      {points.length > 0 && observedValues.length > 0 ? (
        <div className="w-full overflow-x-auto md:overflow-x-visible overscroll-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-[220px] min-w-[540px]"
            role="img"
            aria-label="AutoConvert Season Timeline Chart"
          >
            {/* Horizontal grid lines */}
            {[0, 0.5, 1].map((frac) => {
              const val = minY + (maxY - minY) * frac;
              const y = toY(val);
              return (
                <g key={frac}>
                  <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#E5E7EB" strokeDasharray="3 3" />
                  <text x={padX - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#6B7280">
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

            {/* Bars for seasonal BDV, segmented line for cumulative / chill factor / price */}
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
                      ? "#DC2626"
                      : cat === "completed"
                        ? "#0284C7"
                        : cat === "qualifying"
                          ? "#D97706"
                          : "#9CA3AF";
                return (
                  <rect
                    key={`${p.row.autoConvertCycleId ?? 0}:${p.season}`}
                    x={x}
                    y={y}
                    width={barWidth}
                    height={Math.max(h, p.y > 0 ? 2 : 0)}
                    fill={fill}
                    rx={1.5}
                  >
                    <title>{`Season ${p.season}: ${p.y.toFixed(2)} PDV`}</title>
                  </rect>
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
                      r={points.length > 60 ? 2 : 3}
                      fill={metric === "price" ? "#0284C7" : "#246645"}
                    >
                      <title>
                        {metric === "price" && p.row.priceDeltaPct !== undefined
                          ? `Season ${p.season}: ${formatPriceUsd6(p.row.pintoPriceUsd ?? 0n)} (${formatSignedPct(p.row.priceDeltaPct)} after convert)`
                          : `Season ${p.season}: ${formatAxis(p.y)}`}
                      </title>
                    </circle>
                  ),
                )}
              </>
            )}

            {/* X-axis start/mid/end season labels */}
            {[0, Math.floor((points.length - 1) / 2), points.length - 1]
              .filter((idx, pos, arr) => idx >= 0 && arr.indexOf(idx) === pos)
              .map((idx) => (
                <text key={idx} x={toX(idx)} y={height - 3} textAnchor="middle" fontSize="11" fill="#6B7280">
                  S{points[idx].season}
                </text>
              ))}
          </svg>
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
  const ascending = useMemo(
    () =>
      [...rows].sort(
        (a, b) => a.season - b.season || (a.autoConvertCycleId ?? 0) - (b.autoConvertCycleId ?? 0),
      ),
    [rows],
  );

  const points = useMemo(
    () =>
      ascending.map((r) => ({
        season: r.season,
        chill: r.chillFactor !== undefined ? Number(r.chillFactor) : null,
        required: r.requiredChillFactor !== undefined && r.requiredChillFactor > 0n ? Number(r.requiredChillFactor) : null,
        qualified: Boolean(r.qualified),
        row: r,
      })),
    [ascending],
  );

  const observedChill = points.map((p) => p.chill).filter((v): v is number => v !== null && Number.isFinite(v));
  const observedReq = points.map((p) => p.required).filter((v): v is number => v !== null && Number.isFinite(v));
  const latestWithChill = [...points].reverse().find((p) => p.chill !== null);

  const width = 920;
  const height = 210;
  const padX = 52;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const maxY = Math.max(...observedChill, ...observedReq, 1);
  const toX = (i: number) =>
    points.length <= 1 ? padX + innerW / 2 : padX + (i / (points.length - 1)) * innerW;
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

  const chillPath = useMemo(() => buildPath((p) => p.chill), [points, maxY]);
  const reqPath = useMemo(() => buildPath((p) => p.required), [points, maxY]);

  return (
    <div className="w-full rounded-[1rem] border border-pinto-gray-2 bg-white p-4 sm:p-6 flex flex-col gap-4">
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

      {points.length > 0 && observedChill.length > 0 ? (
        <div className="w-full overflow-x-auto md:overflow-x-visible overscroll-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-[210px] min-w-[540px]"
            role="img"
            aria-label="Chill Factor Over Time Chart"
          >
            {[0, 0.5, 1].map((frac) => {
              const val = maxY * frac;
              const y = toY(val);
              return (
                <g key={frac}>
                  <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#E5E7EB" strokeDasharray="3 3" />
                  <text x={padX - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#6B7280">
                    {Math.round(val)}
                  </text>
                </g>
              );
            })}

            {reqPath && (
              <path
                d={reqPath}
                fill="none"
                stroke="#246645"
                strokeWidth="1.75"
                strokeDasharray="5 4"
              />
            )}

            {chillPath && (
              <path d={chillPath} fill="none" stroke="#D97706" strokeWidth="2.25" />
            )}

            {points.map((p, i) =>
              p.chill === null ? null : (
                <circle
                  key={`cf:${p.row.autoConvertCycleId ?? 0}:${p.season}`}
                  cx={toX(i)}
                  cy={toY(p.chill)}
                  r={points.length > 60 ? 2 : 3}
                  fill={p.qualified ? "#246645" : "#D97706"}
                >
                  <title>
                    {`Season ${p.season}: Chill Factor ${p.chill}${p.required !== null ? ` / ${p.required}` : ""}${
                      p.qualified ? " (Qualified)" : ""
                    }`}
                  </title>
                </circle>
              ),
            )}

            {[0, Math.floor((points.length - 1) / 2), points.length - 1]
              .filter((idx, pos, arr) => idx >= 0 && arr.indexOf(idx) === pos)
              .map((idx) => (
                <text key={idx} x={toX(idx)} y={height - 3} textAnchor="middle" fontSize="11" fill="#6B7280">
                  S{points[idx].season}
                </text>
              ))}
          </svg>
        </div>
      ) : (
        <div className="py-8 text-center pinto-sm text-pinto-gray-4">
          No Chill Factor observations recorded in the scanned block window yet.
        </div>
      )}
    </div>
  );
}

export default function AutoConvertExplorer() {
  const { history, isHistoryLoading, isHistoryError, isFacetProbeError } = useAutoConvertData({ includeHistory: true });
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
          <div className="pinto-xs text-pinto-gray-4">Peg Completions</div>
          <div className="pinto-h4 font-medium text-sky-700 mt-0.5">{summary.completedCount}</div>
        </div>
        <div className="rounded-xl border border-pinto-gray-2 bg-white p-3.5 col-span-2 sm:col-span-1">
          <div className="pinto-xs text-pinto-gray-4">Logged Volume (Window)</div>
          <div className="pinto-h4 font-medium text-pinto-primary mt-0.5">
            {formatPdv6(summary.totalBdv)} PDV
          </div>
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
                ...(summary.otherCount > 0 ? ([["other", `Other (${summary.otherCount})`]] as [HistoryFilter, string][]) : []),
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
                <TableHead className="text-black font-normal text-xs sm:text-sm">Flow / Allowance</TableHead>
                <TableHead className="text-black font-normal text-xs sm:text-sm text-right">Opening Price</TableHead>
                <TableHead className="text-black font-normal text-xs sm:text-sm text-right">Converted PDV</TableHead>
                <TableHead className="text-black font-normal text-xs sm:text-sm text-right">Cumulative PDV</TableHead>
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
                      {row.chillFactor !== undefined && row.requiredChillFactor !== undefined ? (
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
                        <span className="font-medium text-pinto-primary">{row.chillFactor.toString()}</span>
                      ) : row.qualified ? (
                        "Qualified"
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-xs sm:text-sm text-pinto-secondary whitespace-nowrap">
                      {row.adverseUsd !== undefined ? (
                        <div>Adverse {formatUsd6(row.adverseUsd)}/hr</div>
                      ) : row.measurementValid === false ? (
                        <span className="text-pinto-gray-4">Measurement invalid</span>
                      ) : (
                        "—"
                      )}
                      {row.allowanceUsd !== undefined && row.allowanceUsd > 0n && (
                        <div className="text-[11px] text-pinto-gray-4">
                          Allow {formatUsd6(row.allowanceUsd)}/hr
                        </div>
                      )}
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
          <div className="px-4 py-3 border-t border-pinto-gray-2 flex items-center justify-between text-xs sm:text-sm">
            <span className="text-pinto-gray-4">
              Page {clampedPage + 1} of {totalPages} ({filtered.length} Seasons)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline-secondary"
                size="sm"
                disabled={clampedPage <= 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline-secondary"
                size="sm"
                disabled={clampedPage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
