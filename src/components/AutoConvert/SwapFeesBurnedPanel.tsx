import TooltipSimple from "@/components/TooltipSimple";
import IconImage from "@/components/ui/IconImage";
import { usePriceData } from "@/state/usePriceData";
import { type FeeBurnTimeframe, summarizeSwapFeesBurned, useSwapFeesBurned } from "@/state/useSwapFeesBurned";
import useTokenData from "@/state/useTokenData";
import { truncateHex } from "@/utils/format";
import { findNearestSvgIndex, svgXToContainerPct, useResponsiveChartSize } from "@/utils/svgChartGeometry";
import { cn } from "@/utils/utils";
import { useMemo, useRef, useState } from "react";

const FALLBACK_WELL_COLORS = ["#246645", "#0EA5E9", "#8B5CF6", "#EC4899", "#14B8A6"];

function getWellColor(address: string, tokenName?: string, index = 0): string {
  const lower = address.toLowerCase();
  const name = (tokenName ?? "").toUpperCase();
  if (lower === "0x3e111115a82df6190e36adf0d552880663a4dbf1" || name.includes("ETH")) return "#627EEA";
  if (lower === "0x3e11226fe3d85142b734abce6e58918d5828d1b4" || name.includes("BTC")) return "#F7931A";
  if (lower === "0x3e1133ac082716ddc3114bbefeed8b1731ea9cb1" || name.includes("USDC")) return "#2775CA";
  if (name.includes("SOL")) return "#9945FF";
  return FALLBACK_WELL_COLORS[index % FALLBACK_WELL_COLORS.length];
}

export function formatCleanPct(pct: number, maxDecimals = 1): string {
  return `${Number(pct.toFixed(maxDecimals))}%`;
}

export function formatBurnedPinto(value: bigint): string {
  const num = Number(value) / 1e6;
  if (num === 0) return "0";
  if (num < 0.0001) return "<0.0001";
  if (num < 1) {
    return num.toLocaleString("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 4,
    });
  }
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function formatPinto6(value: bigint): string {
  return formatBurnedPinto(value);
}

function formatUsdFromPinto(value: bigint, pintoPriceUsd: number): string {
  if (!Number.isFinite(pintoPriceUsd) || pintoPriceUsd <= 0) return "";
  const usd = (Number(value) / 1e6) * pintoPriceUsd;
  return `$${usd.toLocaleString("en-US", {
    minimumFractionDigits: usd > 0 && usd < 1 ? 4 : 2,
    maximumFractionDigits: usd > 0 && usd < 1 ? 4 : 2,
  })}`;
}

export default function SwapFeesBurnedPanel() {
  const { data, isLoading, isError } = useSwapFeesBurned();
  const { lpTokens } = useTokenData();
  const { price } = usePriceData();
  const [timeframe, setTimeframe] = useState<FeeBurnTimeframe>("ALL");
  const [mode, setMode] = useState<"period" | "cumulative">("period");
  const [selectedWell, setSelectedWell] = useState<string | null>(null);
  const [activeBucketIndex, setActiveBucketIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { containerRef, width, height } = useResponsiveChartSize(920, 200);

  const pintoPriceUsd = price ? price.toNumber() : 0;

  const tokenByAddress = useMemo(() => {
    const map = new Map<string, (typeof lpTokens)[number]>();
    for (const t of lpTokens) {
      map.set(t.address.toLowerCase(), t);
    }
    return map;
  }, [lpTokens]);

  const allEvents = data?.events ?? [];
  const nowSec = data?.nowSec ?? Math.floor(Date.now() / 1000);

  const scopedEvents = useMemo(
    () => (selectedWell ? allEvents.filter((e) => e.well.toLowerCase() === selectedWell) : allEvents),
    [allEvents, selectedWell],
  );

  // Per-Well cards always reflect all tracked Wells for the chosen timeframe (plus all-time total).
  const allWellsTimeframeSummary = useMemo(
    () => summarizeSwapFeesBurned(allEvents, nowSec, timeframe),
    [allEvents, nowSec, timeframe],
  );
  const allWellsAllTimeSummary = useMemo(() => summarizeSwapFeesBurned(allEvents, nowSec, "ALL"), [allEvents, nowSec]);

  const summaries = useMemo(
    () => ({
      "1D": summarizeSwapFeesBurned(scopedEvents, nowSec, "1D"),
      "1W": summarizeSwapFeesBurned(scopedEvents, nowSec, "1W"),
      "1M": summarizeSwapFeesBurned(scopedEvents, nowSec, "1M"),
      "1Y": summarizeSwapFeesBurned(scopedEvents, nowSec, "1Y"),
      ALL: summarizeSwapFeesBurned(scopedEvents, nowSec, "ALL"),
    }),
    [scopedEvents, nowSec],
  );

  const activeSummary = summaries[timeframe];
  const hasFeeWells = Boolean(data && Object.keys(data.feeBpsByWell).length > 0);
  const selectedWellLabel = selectedWell
    ? tokenByAddress.get(selectedWell)?.name ?? truncateHex(selectedWell)
    : undefined;

  // Hide completely until at least one PintoFeeWell is confirmed (never flash during loading or RPC errors pre-upgrade).
  if (!hasFeeWells) {
    return null;
  }

  const buckets = activeSummary.buckets;
  const values = buckets.map((b) => Number(mode === "cumulative" ? b.cumulativeAmount : b.amount) / 1e6);
  const peakVal = values.reduce((m, v) => (v > m ? v : m), 0);
  const maxY = peakVal > 0 ? peakVal : 1;

  const padX = 56;
  const padY = 18;
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padY * 2);

  const toX = (i: number) => (buckets.length <= 1 ? padX + innerW / 2 : padX + (i / (buckets.length - 1)) * innerW);
  const toY = (v: number) => padY + innerH - (v / maxY) * innerH;
  const barWidth = buckets.length > 0 ? Math.max(1.5, Math.min(28, (innerW / Math.max(buckets.length, 1)) * 0.78)) : 12;

  const linePath =
    mode === "cumulative" && buckets.length > 0
      ? buckets.map((_, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(values[i]).toFixed(1)}`).join(" ")
      : "";

  const formatAxis = (val: number) => {
    if (val >= 1_000_000) return `${Number((val / 1_000_000).toFixed(1))}M`;
    if (val >= 1_000) return `${Number((val / 1_000).toFixed(1))}k`;
    if (val > 0 && val < 0.1) return String(Number(val.toFixed(4)));
    if (val > 0 && val < 10) return String(Number(val.toFixed(2)));
    return val.toFixed(0);
  };

  const wellEntries = Object.entries(data?.feeBpsByWell ?? {})
    .map(([addr, bps], idx) => {
      const token = tokenByAddress.get(addr);
      const burned = allWellsTimeframeSummary.byWell[addr] ?? { amount: 0n, count: 0 };
      const allTimeBurned = allWellsAllTimeSummary.byWell[addr] ?? { amount: 0n, count: 0 };
      const sharePct =
        allWellsTimeframeSummary.totalPinto > 0n
          ? Number((burned.amount * 10_000n) / allWellsTimeframeSummary.totalPinto) / 100
          : 0;
      return {
        address: addr,
        token,
        label: token?.name ?? truncateHex(addr),
        color: getWellColor(addr, token?.name, idx),
        bps,
        amount: burned.amount,
        allTimeAmount: allTimeBurned.amount,
        count: burned.count,
        allTimeCount: allTimeBurned.count,
        sharePct,
      };
    })
    .sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : a.label.localeCompare(b.label)));
  const selectedWellEntry = selectedWell ? wellEntries.find((w) => w.address === selectedWell) : undefined;
  const activeStrokeColor = selectedWellEntry?.color ?? "#246645";

  const handleChartPointer = (clientX: number) => {
    const idx = findNearestSvgIndex(clientX, svgRef.current, buckets.length, width, height, padX);
    if (idx !== null) {
      setActiveBucketIndex(idx);
    }
  };

  const activeBucket =
    activeBucketIndex !== null && activeBucketIndex < buckets.length ? buckets[activeBucketIndex] : null;
  const activeBucketX = activeBucketIndex !== null ? toX(activeBucketIndex) : 0;
  const activeBucketXPct =
    activeBucketIndex !== null
      ? svgXToContainerPct(activeBucketX, svgRef.current?.getBoundingClientRect() ?? null, width, height)
      : 0;
  const tooltipOnLeft = activeBucketXPct > 55;

  const renderBucketDetails = (b: (typeof buckets)[number]) => {
    const totalAmt = mode === "cumulative" ? b.cumulativeAmount : b.amount;
    const usd = formatUsdFromPinto(totalAmt, pintoPriceUsd);
    const wellBreakdown =
      !selectedWell && wellEntries.length > 1
        ? wellEntries
            .map((w) => {
              const amt = mode === "cumulative" ? b.cumulativeByWell[w.address] ?? 0n : b.byWell[w.address] ?? 0n;
              const sharePct = totalAmt > 0n ? Math.round(Number((amt * 1000n) / totalAmt)) / 10 : 0;
              return {
                ...w,
                amt,
                usd: formatUsdFromPinto(amt, pintoPriceUsd),
                sharePct,
              };
            })
            .filter((w) => w.amt > 0n)
            .sort((a, bItem) => (bItem.amt > a.amt ? 1 : bItem.amt < a.amt ? -1 : 0))
        : [];

    return (
      <>
        <div className="flex items-center justify-between gap-4">
          <span className="font-medium text-pinto-primary">{b.label}</span>
          {mode === "period" && (
            <span className="text-[11px] text-pinto-gray-4">
              {b.count} {b.count === 1 ? "burn" : "burns"}
            </span>
          )}
        </div>
        <div className="text-pinto-green-4 font-medium">
          {formatPinto6(totalAmt)} PINTO{mode === "cumulative" ? " total" : ""}
          {usd ? ` (${usd})` : ""}
        </div>
        {wellBreakdown.length > 0 && (
          <div className="flex flex-col gap-1 pt-1 border-t border-pinto-gray-2/70 mt-0.5">
            {wellBreakdown.map((w) => (
              <div
                key={`tip:${w.address}`}
                className="flex items-center justify-between gap-4 text-[11px] text-pinto-gray-5"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: w.color }} />
                  <span className="text-pinto-primary">{w.label.replace(" LP", "")}</span>
                </span>
                <span className="tabular-nums">
                  {formatPinto6(w.amt)} PINTO{w.usd ? ` · ${w.usd}` : ""} ({w.sharePct.toFixed(0)}%)
                </span>
              </div>
            ))}
          </div>
        )}
      </>
    );
  };

  return (
    <section
      data-testid="swap-fees-burned-panel"
      className="w-full rounded-[1rem] border border-pinto-gray-2 bg-white p-4 sm:p-6 flex flex-col gap-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="pinto-body sm:pinto-h4 font-medium text-pinto-primary">Swap Fees Burned</span>
            <TooltipSimple content="PintoFeeWell pools settle swap and single-sided liquidity fees by permanently burning PINTO from the pool curve. Fee-free Silo Redemptions and AutoConvert batches do not pay this fee." />
            {selectedWellLabel && (
              <button
                type="button"
                onClick={() => setSelectedWell(null)}
                className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full bg-pinto-green-1 border border-pinto-green-2 text-xs font-medium text-pinto-green-4 hover:bg-pinto-green-2/50 transition-colors"
              >
                <span>{selectedWellLabel}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
          </div>
          <div className="pinto-xs sm:pinto-sm text-pinto-gray-4">
            {selectedWellLabel
              ? `PINTO permanently burned from swap fees in ${selectedWellLabel}`
              : "PINTO permanently burned from swap fees across all tracked PintoFeeWells"}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {(
            [
              ["period", "Period"],
              ["cumulative", "Cumulative"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setMode(key);
                setActiveBucketIndex(null);
              }}
              className={cn(
                "h-7 px-3 rounded-full text-xs border transition-colors whitespace-nowrap",
                mode === key
                  ? "bg-pinto-primary text-white border-pinto-primary"
                  : "bg-white text-pinto-secondary border-pinto-gray-2 hover:bg-pinto-gray-1",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {(isError || data?.logError) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900">
          Unable to load complete PintoFeeBurned logs from the RPC. Showing any available cached burn history.
        </div>
      )}

      {/* Multi-timeframe summary strip (acts as the timeframe selector) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {(
          [
            ["1D", "Past 24 Hours"],
            ["1W", "Past 7 Days"],
            ["1M", "Past 30 Days"],
            ["1Y", "Past Year"],
            ["ALL", "Total Burned"],
          ] as [FeeBurnTimeframe, string][]
        ).map(([tf, label]) => {
          const item = summaries[tf];
          const usdStr = formatUsdFromPinto(item.totalPinto, pintoPriceUsd);
          const isSelected = timeframe === tf;
          return (
            <button
              key={tf}
              type="button"
              onClick={() => {
                setTimeframe(tf);
                setActiveBucketIndex(null);
              }}
              className={cn(
                "text-left rounded-xl border p-3 transition-colors flex flex-col gap-0.5 last:col-span-2 sm:last:col-span-1",
                isSelected
                  ? "border-pinto-green-4 bg-pinto-green-1/40"
                  : "border-pinto-gray-2 bg-pinto-off-white/60 hover:bg-pinto-gray-1/60",
              )}
            >
              <div className="pinto-xs text-pinto-gray-4">{label}</div>
              <div className="pinto-body font-medium text-pinto-primary">
                {isLoading ? "…" : `${formatPinto6(item.totalPinto)} PINTO`}
              </div>
              <div className="pinto-xs text-pinto-gray-4">
                {usdStr ? `${usdStr} · ` : ""}
                {item.eventCount} {item.eventCount === 1 ? "burn" : "burns"}
              </div>
            </button>
          );
        })}
      </div>

      {/* Chart */}
      {isLoading ? (
        <div className="py-8 text-center pinto-sm text-pinto-gray-4">Loading swap fee burn history…</div>
      ) : buckets.length > 0 && activeSummary.totalPinto > 0n ? (
        <div className="flex flex-col gap-2">
          {!selectedWell && wellEntries.length > 1 && (
            <div className="flex flex-wrap items-center justify-end gap-3 text-xs text-pinto-secondary">
              {mode === "cumulative" && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-0.5 rounded bg-[#246645]" />
                  <span>Total</span>
                </span>
              )}
              {wellEntries.map((entry) => (
                <span key={`leg:${entry.address}`} className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: entry.color }}
                  />
                  <span>{entry.label}</span>
                </span>
              ))}
            </div>
          )}
          {activeBucket && (
            <div
              data-testid="swap-fees-chart-mobile-readout"
              className="sm:hidden rounded-lg border border-pinto-gray-2 bg-pinto-off-white/80 px-3 py-2 text-xs flex items-start justify-between gap-2"
            >
              <div className="flex flex-col gap-0.5 flex-1 min-w-0">{renderBucketDetails(activeBucket)}</div>
              <button
                type="button"
                onClick={() => setActiveBucketIndex(null)}
                className="text-pinto-gray-4 hover:text-pinto-primary text-xs px-1"
                aria-label="Clear selected bucket"
              >
                ×
              </button>
            </div>
          )}
          <div ref={containerRef} className="relative w-full h-[185px] sm:h-[200px]">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-full select-none touch-pan-y cursor-crosshair"
              role="img"
              aria-label="Swap Fees Burned Chart"
              onMouseMove={(e) => handleChartPointer(e.clientX)}
              onMouseLeave={() => setActiveBucketIndex(null)}
              onTouchStart={(e) => {
                if (e.touches[0]) handleChartPointer(e.touches[0].clientX);
              }}
              onTouchMove={(e) => {
                if (e.touches[0]) handleChartPointer(e.touches[0].clientX);
              }}
            >
              {[0, 0.5, 1].map((frac) => {
                const val = maxY * frac;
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

              {mode === "period" ? (
                buckets.map((b, i) => {
                  const x = toX(i) - barWidth / 2;
                  const totalVal = values[i];
                  if (selectedWell || wellEntries.length <= 1) {
                    const y = toY(totalVal);
                    const h = Math.max(0, padY + innerH - y);
                    return (
                      <rect
                        key={`${b.startSec}:${i}`}
                        x={x}
                        y={y}
                        width={barWidth}
                        height={Math.max(h, totalVal > 0 ? 2 : 0)}
                        fill={activeStrokeColor}
                        opacity={activeBucketIndex !== null && activeBucketIndex !== i ? 0.45 : 1}
                        rx={2}
                      />
                    );
                  }

                  // Stacked color-coded bar segments by LP Well when viewing All Wells.
                  let cumulativeVal = 0;
                  const activeSegments = wellEntries.filter((w) => (b.byWell[w.address] ?? 0n) > 0n);
                  return (
                    <g key={`stack:${b.startSec}:${i}`}>
                      {activeSegments.map((entry, segIdx) => {
                        const segBig = b.byWell[entry.address] ?? 0n;
                        const segVal = Number(segBig) / 1e6;
                        const yBottom = toY(cumulativeVal);
                        cumulativeVal += segVal;
                        const yTop = toY(cumulativeVal);
                        const h = Math.max(segVal > 0 ? 1.5 : 0, yBottom - yTop);
                        const isTop = segIdx === activeSegments.length - 1;
                        return (
                          <rect
                            key={`${b.startSec}:${i}:${entry.address}`}
                            x={x}
                            y={yBottom - h}
                            width={barWidth}
                            height={h}
                            fill={entry.color}
                            opacity={activeBucketIndex !== null && activeBucketIndex !== i ? 0.45 : 1}
                            rx={isTop ? 2 : 0}
                          />
                        );
                      })}
                    </g>
                  );
                })
              ) : (
                <>
                  {/* Per-Well colored cumulative curves when viewing All Wells */}
                  {!selectedWell &&
                    wellEntries.length > 1 &&
                    wellEntries.map((entry) => {
                      const wellPath = buckets
                        .map((b, i) => {
                          const v = Number(b.cumulativeByWell[entry.address] ?? 0n) / 1e6;
                          return `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`;
                        })
                        .join(" ");
                      const activeWellVal =
                        activeBucket !== null ? Number(activeBucket.cumulativeByWell[entry.address] ?? 0n) / 1e6 : null;
                      return (
                        <g key={`cumline:${entry.address}`}>
                          <path
                            d={wellPath}
                            fill="none"
                            stroke={entry.color}
                            strokeWidth="1.5"
                            strokeOpacity="0.8"
                            strokeDasharray="4 3"
                          />
                          {activeBucketIndex !== null && activeWellVal !== null && activeWellVal > 0 && (
                            <circle
                              cx={toX(activeBucketIndex)}
                              cy={toY(activeWellVal)}
                              r={4}
                              fill={entry.color}
                              stroke="#ffffff"
                              strokeWidth={1.5}
                            />
                          )}
                        </g>
                      );
                    })}
                  {linePath && <path d={linePath} fill="none" stroke={activeStrokeColor} strokeWidth="2.5" />}
                  {buckets.map((b, i) => (
                    <circle
                      key={`cum:${b.startSec}:${i}`}
                      cx={toX(i)}
                      cy={toY(values[i])}
                      r={activeBucketIndex === i ? 5 : buckets.length > 20 ? 2.5 : 3.5}
                      fill={activeStrokeColor}
                      stroke={activeBucketIndex === i ? "#ffffff" : "none"}
                      strokeWidth={activeBucketIndex === i ? 2 : 0}
                    />
                  ))}
                </>
              )}

              {activeBucket && (
                <line
                  x1={activeBucketX}
                  y1={padY}
                  x2={activeBucketX}
                  y2={padY + innerH}
                  stroke="#9CA3AF"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  pointerEvents="none"
                />
              )}

              {[0, Math.floor((buckets.length - 1) / 2), buckets.length - 1]
                .filter((idx, pos, arr) => idx >= 0 && arr.indexOf(idx) === pos)
                .map((idx) => (
                  <text key={idx} x={toX(idx)} y={height - 3} textAnchor="middle" fontSize="11" fill="#6B7280">
                    {buckets[idx].label}
                  </text>
                ))}
            </svg>

            {activeBucket && (
              <div
                data-testid="swap-fees-chart-tooltip"
                className="hidden sm:flex flex-col gap-0.5 pointer-events-none absolute top-2 z-20 rounded-lg border border-pinto-gray-2 bg-white/95 shadow-md px-3 py-2 text-xs whitespace-nowrap"
                style={{
                  left: tooltipOnLeft ? undefined : `${Math.min(72, Math.max(2, activeBucketXPct + 1.5))}%`,
                  right: tooltipOnLeft ? `${Math.min(72, Math.max(2, 100 - activeBucketXPct + 1.5))}%` : undefined,
                }}
              >
                {renderBucketDetails(activeBucket)}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="py-8 text-center pinto-sm text-pinto-gray-4">
          No swap fees burned{selectedWellLabel ? ` in ${selectedWellLabel}` : ""} in this timeframe yet.
        </div>
      )}

      {/* Per-Well Breakdown & Filter */}
      {wellEntries.length > 0 && (
        <div className="pt-5 mt-1 border-t border-pinto-gray-2/70 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="pinto-xs font-medium text-pinto-gray-4">
              PINTO Burned by Well (click a Well to filter)
            </span>
            <div className="flex items-center gap-3">
              {data && data.scannedToBlock >= data.scannedFromBlock && (
                <span className="text-[11px] text-pinto-gray-4">
                  Onchain logs · Blocks {data.scannedFromBlock.toLocaleString("en-US")}–
                  {data.scannedToBlock.toLocaleString("en-US")}
                </span>
              )}
              {selectedWell && (
                <button
                  type="button"
                  onClick={() => setSelectedWell(null)}
                  className="pinto-xs text-pinto-green-4 hover:underline"
                >
                  Show all Wells
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {wellEntries.map((entry) => {
              const label = entry.token?.name ?? truncateHex(entry.address);
              const usd = formatUsdFromPinto(entry.amount, pintoPriceUsd);
              const isWellSelected = selectedWell === entry.address;
              return (
                <button
                  key={entry.address}
                  type="button"
                  aria-pressed={isWellSelected}
                  onClick={() => setSelectedWell((prev) => (prev === entry.address ? null : entry.address))}
                  className={cn(
                    "text-left rounded-xl border px-3.5 py-3 flex flex-col gap-2 transition-colors",
                    isWellSelected
                      ? "border-pinto-green-4 bg-pinto-green-1/40"
                      : "border-pinto-gray-2 bg-pinto-off-white/40 hover:bg-pinto-gray-1/60",
                  )}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: entry.color }}
                      />
                      {entry.token?.logoURI && <IconImage src={entry.token.logoURI} size={5} alt={label} />}
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-medium text-pinto-primary truncate">{label}</div>
                        <div className="text-[11px] text-pinto-gray-4">
                          {formatCleanPct(entry.bps / 100, 2)} fee · {entry.count}{" "}
                          {entry.count === 1 ? "burn" : "burns"}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs sm:text-sm font-medium text-pinto-green-4">
                        {formatPinto6(entry.amount)} PINTO
                      </div>
                      <div className="text-[11px] text-pinto-gray-4">
                        {usd ? `${usd} · ` : ""}
                        {formatCleanPct(entry.sharePct, 1)}
                      </div>
                    </div>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-pinto-gray-2/70 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, Math.max(entry.amount > 0n ? 3 : 0, entry.sharePct))}%`,
                        backgroundColor: entry.color,
                      }}
                    />
                  </div>
                  {timeframe !== "ALL" && entry.allTimeAmount !== entry.amount && (
                    <div className="text-[11px] text-pinto-gray-4 flex items-center justify-between">
                      <span>Total burned so far</span>
                      <span className="font-medium text-pinto-secondary">
                        {formatPinto6(entry.allTimeAmount)} PINTO ({entry.allTimeCount})
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
