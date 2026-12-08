import AutoConvertStatusPanel from "@/components/AutoConvert/AutoConvertStatusPanel";
import { Button } from "@/components/ui/Button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { useAutoConvertData } from "@/state/useAutoConvertData";
import {
  type AutoConvertSeasonHistoryRow,
  formatPdv6,
  formatPriceUsd6,
  formatUsd6,
  getAutoConvertFlowStatusLabel,
  getAutoConvertOutcomeLabel,
  getAutoConvertReasonLabel,
} from "@/utils/autoConvertStatus";
import { cn } from "@/utils/utils";
import { useMemo, useState } from "react";

type HistoryFilter = "all" | "executed" | "stopped" | "qualifying" | "completed";
type ChartMetric = "seasonalBdv" | "cumulativeBdv" | "chillFactor" | "price";

const PAGE_SIZE = 25;

function rowCategory(row: AutoConvertSeasonHistoryRow): HistoryFilter {
  if (row.flowStatus === 7 || row.eventLabel?.includes("Peg Restored")) return "completed";
  if (row.outcome === 3 || row.bdvConverted > 0n) return "executed";
  if (
    row.reason === 3 ||
    row.reason === 4 ||
    row.reason === 5 ||
    row.outflowPaused ||
    row.eventLabel?.includes("Pause") ||
    row.eventLabel === "Ended"
  ) {
    return "stopped";
  }
  return "qualifying";
}

function outcomePillClass(row: AutoConvertSeasonHistoryRow): string {
  const cat = rowCategory(row);
  if (cat === "executed") return "bg-pinto-green-1 text-pinto-green-4 border-pinto-green-2";
  if (cat === "completed") return "bg-sky-50 text-sky-800 border-sky-200";
  if (cat === "stopped") return "bg-red-50 text-red-700 border-red-200";
  return "bg-amber-50 text-amber-800 border-amber-200";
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
  const ascending = useMemo(() => [...rows].sort((a, b) => a.season - b.season), [rows]);

  const points = useMemo(() => {
    return ascending.map((r) => {
      let y = 0;
      if (metric === "seasonalBdv") y = Number(r.bdvConverted) / 1e6;
      else if (metric === "cumulativeBdv") y = Number(r.cumulativeBdvConverted ?? 0n) / 1e6;
      else if (metric === "chillFactor") y = Number(r.chillFactor ?? 0n);
      else if (metric === "price") y = r.pintoPriceUsd ? Number(r.pintoPriceUsd) / 1e6 : 0;
      return { season: r.season, y, row: r };
    });
  }, [ascending, metric]);

  const width = 920;
  const height = 220;
  const padX = 52;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const validY = points.map((p) => p.y).filter((v) => Number.isFinite(v));
  const rawMin = metric === "price" ? Math.min(...validY.filter((v) => v > 0), 0.95) : 0;
  const rawMax = Math.max(...validY, metric === "price" ? 1.02 : 1);
  const minY = Number.isFinite(rawMin) ? rawMin : 0;
  const maxY = rawMax > minY ? rawMax : minY + 1;

  const toX = (i: number) =>
    points.length <= 1 ? padX + innerW / 2 : padX + (i / (points.length - 1)) * innerW;
  const toY = (y: number) => padY + innerH - ((y - minY) / (maxY - minY)) * innerH;

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.y).toFixed(1)}`)
    .join(" ");

  const barWidth = points.length > 0 ? Math.max(2, Math.min(12, innerW / Math.max(points.length, 1) - 1.5)) : 4;

  const formatAxis = (val: number) => {
    if (metric === "price") return `$${val.toFixed(3)}`;
    if (metric === "chillFactor") return Math.round(val).toString();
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
              ? `Seasons ${points[0].season} – ${points[points.length - 1].season} (${points.length} observed Seasons)`
              : "No on-chain AutoConvert Season logs found in recent blocks"}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["seasonalBdv", "Seasonal PDV"],
              ["cumulativeBdv", "Cumulative PDV"],
              ["chillFactor", "Chill Factor"],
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

      {points.length > 0 ? (
        <div className="w-full overflow-x-auto">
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

            {/* Bars for seasonal BDV, line for cumulative / chill factor / price */}
            {metric === "seasonalBdv" ? (
              points.map((p, i) => {
                const x = toX(i) - barWidth / 2;
                const y = toY(p.y);
                const h = Math.max(0, padY + innerH - y);
                const cat = rowCategory(p.row);
                const fill =
                  cat === "executed"
                    ? "#246645"
                    : cat === "stopped"
                      ? "#DC2626"
                      : cat === "completed"
                        ? "#0284C7"
                        : "#D97706";
                return (
                  <rect key={p.season} x={x} y={y} width={barWidth} height={Math.max(h, p.y > 0 ? 2 : 0)} fill={fill} rx={1.5}>
                    <title>{`Season ${p.season}: ${p.y.toFixed(2)} PDV`}</title>
                  </rect>
                );
              })
            ) : (
              <>
                <path
                  d={linePath}
                  fill="none"
                  stroke={metric === "chillFactor" ? "#D97706" : metric === "price" ? "#0284C7" : "#246645"}
                  strokeWidth="2.25"
                />
                {points.map((p, i) => (
                  <circle
                    key={p.season}
                    cx={toX(i)}
                    cy={toY(p.y)}
                    r={points.length > 60 ? 2 : 3}
                    fill={metric === "chillFactor" ? "#D97706" : metric === "price" ? "#0284C7" : "#246645"}
                  >
                    <title>{`Season ${p.season}: ${formatAxis(p.y)}`}</title>
                  </circle>
                ))}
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
          No AutoConvert Season events recorded in the scanned block window yet.
        </div>
      )}
    </div>
  );
}

export default function AutoConvertExplorer() {
  const { data, history, isHistoryLoading } = useAutoConvertData();
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [metric, setMetric] = useState<ChartMetric>("seasonalBdv");
  const [page, setPage] = useState(0);

  const summary = useMemo(() => {
    let executedCount = 0;
    let stoppedCount = 0;
    let completedCount = 0;
    let totalBdv = 0n;
    for (const row of history) {
      const cat = rowCategory(row);
      if (cat === "executed") executedCount += 1;
      else if (cat === "stopped") stoppedCount += 1;
      else if (cat === "completed") completedCount += 1;
      totalBdv += row.bdvConverted;
    }
    return {
      totalSeasons: history.length,
      executedCount,
      stoppedCount,
      completedCount,
      totalBdv,
    };
  }, [history]);

  const filtered = useMemo(() => {
    if (filter === "all") return history;
    return history.filter((r) => rowCategory(r) === filter);
  }, [history, filter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const clampedPage = Math.min(page, totalPages - 1);
  const pageRows = filtered.slice(clampedPage * PAGE_SIZE, (clampedPage + 1) * PAGE_SIZE);

  return (
    <div className="flex flex-col gap-6 w-full pb-10">
      <AutoConvertStatusPanel variant="explorer" />

      {/* History summary counters */}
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
          <div className="pinto-h4 font-medium text-red-700 mt-0.5">{summary.stoppedCount}</div>
        </div>
        <div className="rounded-xl border border-pinto-gray-2 bg-white p-3.5">
          <div className="pinto-xs text-pinto-gray-4">Peg Completions</div>
          <div className="pinto-h4 font-medium text-sky-700 mt-0.5">{summary.completedCount}</div>
        </div>
        <div className="rounded-xl border border-pinto-gray-2 bg-white p-3.5 col-span-2 sm:col-span-1">
          <div className="pinto-xs text-pinto-gray-4">Logged Volume</div>
          <div className="pinto-h4 font-medium text-pinto-primary mt-0.5">
            {formatPdv6(data?.state.totalBdvConverted ?? summary.totalBdv)} PDV
          </div>
        </div>
      </div>

      {/* Season timeline chart */}
      <AutoConvertHistoryChart rows={history} metric={metric} onMetricChange={setMetric} />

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
                ["qualifying", "Qualifying/Warm-up"],
                ["completed", `Completed (${summary.completedCount})`],
              ] as const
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

        <div className="overflow-x-auto">
          <Table className="w-full">
            <TableHeader className="bg-pinto-gray-1">
              <TableRow className="hover:bg-pinto-gray-1">
                <TableHead className="text-black font-normal text-xs sm:text-sm">Season</TableHead>
                <TableHead className="text-black font-normal text-xs sm:text-sm">Status / Event</TableHead>
                <TableHead className="text-black font-normal text-xs sm:text-sm">Decision / Reason</TableHead>
                <TableHead className="text-black font-normal text-xs sm:text-sm">Chill Factor</TableHead>
                <TableHead className="text-black font-normal text-xs sm:text-sm">24h Window</TableHead>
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
                    No matching AutoConvert Seasons found.
                  </TableCell>
                </TableRow>
              ) : (
                pageRows.map((row) => (
                  <TableRow key={row.season} className="bg-white hover:bg-pinto-gray-1/60">
                    <TableCell className="font-medium text-xs sm:text-sm whitespace-nowrap">
                      Season {row.season}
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
                      {row.qualified
                        ? "Qualified"
                        : row.chillFactor !== undefined && row.requiredChillFactor !== undefined
                          ? `${row.chillFactor.toString()} / ${row.requiredChillFactor.toString()}`
                          : "—"}
                    </TableCell>
                    <TableCell className="text-xs sm:text-sm text-pinto-secondary whitespace-nowrap">
                      {row.windowSamples !== undefined
                        ? `${row.windowSamples} samples${row.windowReady ? " (ready)" : ""}`
                        : "—"}
                      {row.adverseUsd !== undefined && row.adverseUsd > 0n && (
                        <div className="text-[11px] text-pinto-gray-4">
                          Adverse {formatUsd6(row.adverseUsd)}/hr
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs sm:text-sm text-right whitespace-nowrap">
                      {row.pintoPriceUsd ? formatPriceUsd6(row.pintoPriceUsd) : "—"}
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
