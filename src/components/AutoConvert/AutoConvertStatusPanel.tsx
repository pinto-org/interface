import TooltipSimple from "@/components/TooltipSimple";
import IconImage from "@/components/ui/IconImage";
import { Separator } from "@/components/ui/Separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { useAutoConvertData } from "@/state/useAutoConvertData";
import useTokenData from "@/state/useTokenData";
import {
  AUTO_CONVERT_PRICE_AGGREGATION,
  type AutoConvertSnapshot,
  type AutoConvertTone,
  formatBps,
  formatFeeFreeExitThreshold,
  formatGrownStalkPerBdv,
  formatPdv6,
  formatPriceUsd6,
  formatPriceWad,
  formatUsd6,
  getWellsNeedingPriorityAdvance,
} from "@/utils/autoConvertStatus";
import { truncateHex } from "@/utils/format";
import { cn } from "@/utils/utils";
import { ChevronDownIcon, ChevronUpIcon } from "@radix-ui/react-icons";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { formatUnits, zeroAddress } from "viem";
import { useAccount } from "wagmi";
import AdvanceAutoConvertQueueButton from "./AdvanceAutoConvertQueueButton";
import AutoConvertStatusBadge from "./AutoConvertStatusBadge";

// PI-17 AutoConvertConstants.sol caps automatic execution separately from the general maxPositions getter.
const MAX_AUTOMATIC_POSITIONS = 12;

const CALLOUT_STYLES: Record<AutoConvertTone, string> = {
  green: "bg-pinto-green-1/50 border-pinto-green-2 text-pinto-primary",
  amber: "bg-amber-50/70 border-amber-200 text-amber-950",
  red: "bg-pinto-gray-1/70 border-pinto-gray-3 text-pinto-primary",
  blue: "bg-sky-50/70 border-sky-200 text-sky-950",
  neutral: "bg-pinto-gray-1 border-pinto-gray-2 text-pinto-primary",
};

interface AutoConvertStatusPanelProps {
  variant?: "silo" | "explorer";
  snapshotOverride?: AutoConvertSnapshot | null;
}

export default function AutoConvertStatusPanel({ variant = "silo", snapshotOverride }: AutoConvertStatusPanelProps) {
  const live = useAutoConvertData();
  const snapshot = snapshotOverride !== undefined ? snapshotOverride : live.data;
  const { address } = useAccount();
  const { lpTokens } = useTokenData();
  const [expanded, setExpanded] = useState(variant === "explorer");

  const tokenByAddress = useMemo(() => new Map(lpTokens.map((t) => [t.address.toLowerCase(), t])), [lpTokens]);
  const wellLabelMap = useMemo(() => new Map(lpTokens.map((t) => [t.address.toLowerCase(), t.name])), [lpTokens]);

  if (snapshotOverride === undefined && live.isError) {
    if (variant === "explorer") {
      return (
        <div className="w-full rounded-[1rem] border border-red-200 bg-red-50/70 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="pinto-h4 text-red-900">Unable to load AutoConvert status</div>
            <p className="pinto-sm-light text-red-800 mt-1">
              An RPC error prevented reading the latest on-chain AutoConvert state.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void live.refetch()}
            className="px-4 py-1.5 rounded-full border border-red-300 bg-white text-sm font-medium text-red-900 hover:bg-red-100 transition-colors self-start sm:self-auto"
          >
            Retry
          </button>
        </div>
      );
    }
    return null;
  }

  if (!snapshot || !snapshot.supported) {
    if (variant === "explorer" && !live.isLoading) {
      return (
        <div className="w-full rounded-[1rem] border border-pinto-gray-2 bg-white p-6">
          <div className="pinto-h4 text-pinto-primary">AutoConvert Not Deployed</div>
          <p className="pinto-sm-light text-pinto-light mt-2">
            This network deployment does not expose the AutoConvert facet yet.
          </p>
        </div>
      );
    }
    return null;
  }

  const {
    state,
    flow,
    window: flowWindow,
    schedule,
    limits,
    resetPause,
    resetPolicy,
    redemption,
    status,
    wells,
  } = snapshot;
  const effectiveAllowance = flow.outflowAllowanceUsd > 0n ? flow.outflowAllowanceUsd : flow.values.allowanceUsd;
  const showProgressBar =
    status.phase === "qualifying" || status.phase === "about_to_start" || status.phase === "warming_up";
  const progressPct =
    status.phase === "warming_up"
      ? Math.min(100, Math.round((status.windowElapsedHours / 24) * 100))
      : status.chillFactorProgressPct;

  const wellsNeedingAdvance = getWellsNeedingPriorityAdvance(snapshot);

  const userIsNextSomewhere = Boolean(
    address &&
      status.isActive &&
      wells.some(
        (w) =>
          !w.flowInvalidated &&
          w.nextCandidate.available &&
          w.nextCandidate.ready &&
          w.nextCandidate.account !== zeroAddress &&
          w.nextCandidate.account.toLowerCase() === address.toLowerCase(),
      ),
  );

  return (
    <section
      data-testid="auto-convert-status-panel"
      data-phase={status.phase}
      className="w-full rounded-[1rem] border border-pinto-gray-2 bg-white overflow-hidden"
    >
      <div className="p-4 sm:p-6 flex flex-col gap-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="pinto-body sm:pinto-h4 font-medium text-pinto-primary">AutoConvert</div>
            {state.autoConvertCycleId > 0 && (
              <span className="inline-flex items-center h-7 px-3 rounded-full bg-pinto-gray-1 border border-pinto-gray-2 text-xs sm:text-sm leading-none text-pinto-gray-5 whitespace-nowrap">
                Cycle #{state.autoConvertCycleId}
              </span>
            )}
            <AutoConvertStatusBadge status={status} />
            {wellsNeedingAdvance.length > 0 && (
              <AdvanceAutoConvertQueueButton wells={wellsNeedingAdvance} wellLabels={wellLabelMap} />
            )}
            {userIsNextSomewhere && (
              <span className="inline-flex items-center h-7 px-3 rounded-full bg-amber-100 border border-amber-300 text-xs sm:text-sm leading-none font-medium text-amber-900 whitespace-nowrap">
                Your deposit is next in queue
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {variant === "silo" && (
              <Link
                to="/explorer/auto-convert"
                className="pinto-sm text-pinto-green-4 hover:underline whitespace-nowrap"
              >
                View history →
              </Link>
            )}
            {variant === "silo" && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full border border-pinto-gray-2 bg-pinto-gray-1 hover:bg-pinto-gray-2/50 text-xs sm:text-sm leading-none text-pinto-secondary transition-colors whitespace-nowrap"
              >
                <span>{expanded ? "Hide details" : "Details & Wells"}</span>
                {expanded ? (
                  <ChevronUpIcon className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronDownIcon className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Status Callout */}
        <div className={cn("rounded-xl border px-4 py-3 flex flex-col gap-2", CALLOUT_STYLES[status.tone])}>
          <div className="pinto-sm sm:pinto-body font-medium">{status.headline}</div>
          <div className="pinto-xs sm:pinto-sm opacity-85">{status.detail}</div>

          {showProgressBar && (
            <div className="mt-1 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs font-medium">
                <span>
                  {status.phase === "warming_up"
                    ? !flow.opening.valid && flow.counter.initialized
                      ? `24h Flow Window: awaiting next valid Sunrise (${Math.round(status.windowElapsedHours)}h / 24h)`
                      : `24h Flow Window: ${Math.round(status.windowElapsedHours)}h / 24h (${flowWindow.samples} ${flowWindow.samples === 1 ? "sample" : "samples"})`
                    : flow.counter.activated
                      ? "Qualification Complete — Awaiting Schedule Capture"
                      : `Chill Factor: ${flow.counter.eligibility.toString()} / ${status.effectiveRequiredChillFactor.toString()} Seasons`}
                </span>
                <span>{progressPct}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/80 border border-amber-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Key Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-xl border border-pinto-gray-2 bg-pinto-off-white/60 p-3 flex flex-col gap-1">
            <div className="pinto-xs text-pinto-gray-4 flex items-center gap-1">
              <span>Converted This Cycle</span>
              <TooltipSimple content="Total Pinto Denominated Value automatically converted from LP to Pinto during the current AutoConvert cycle." />
            </div>
            <div className="pinto-body font-medium text-pinto-primary">{formatPdv6(state.totalBdvConverted)} PDV</div>
            <div className="pinto-xs text-pinto-gray-4">
              {state.lastUsedObservationSeason > 0
                ? `Last ran Season ${state.lastUsedObservationSeason}`
                : state.activationSeason > 0
                  ? `Activated Season ${state.activationSeason}`
                  : "Not yet executed"}
            </div>
          </div>

          <div className="rounded-xl border border-pinto-gray-2 bg-pinto-off-white/60 p-3 flex flex-col gap-1">
            <div className="pinto-xs text-pinto-gray-4 flex items-center gap-1">
              <span>Chill Factor</span>
              <TooltipSimple content="Before a Cycle, each valid below-peg Sunrise adds one if outflow is within the limit or subtracts one if it exceeds the limit, down to zero. At or above peg or with invalid data, the count holds. Reaching the threshold starts a Cycle. Ordinary Sunrise minting ends it and resets the count." />
            </div>
            <div className="pinto-body font-medium text-pinto-primary">
              {status.effectiveRequiredChillFactor > 0n
                ? `${flow.counter.eligibility.toString()} / ${status.effectiveRequiredChillFactor.toString()}`
                : flow.counter.activated
                  ? "Qualified"
                  : flow.counter.eligibility > 0n
                    ? flow.counter.eligibility.toString()
                    : "Initializing"}
            </div>
            <div className="pinto-xs text-pinto-gray-4">
              {flow.counter.activated ? "Qualified · " : ""}
              {flow.requiredChillFactor === 0n && flow.counter.eligibility > 0n
                ? "Preserved · target refreshes next Sunrise"
                : flowWindow.ready
                  ? `24h window ready (${flowWindow.samples} samples)`
                  : status.isRefillingAfterReset
                    ? `Preserved · 24h window refilling (${flowWindow.samples}/24)`
                    : `24h window: ${flowWindow.samples} samples`}
            </div>
          </div>

          <div className="rounded-xl border border-pinto-gray-2 bg-pinto-off-white/60 p-3 flex flex-col gap-1">
            <div className="pinto-xs text-pinto-gray-4 flex items-center gap-1">
              <span>24h Avg Flow vs Limit</span>
              <TooltipSimple content="Rolling 24-hour average hourly USD flow across tracked Wells compared against the hourly allowance and outflow pause threshold." />
            </div>
            <div className="pinto-body font-medium text-pinto-primary">
              {flowWindow.ready ? `${formatUsd6(flowWindow.averageHourlyFlowUsd)}/hr` : "Warming up"}
            </div>
            <div className="pinto-xs text-pinto-gray-4">
              Allow {formatUsd6(effectiveAllowance)}/hr · Pause {formatUsd6(status.outflowPauseThresholdUsd)}/hr
            </div>
          </div>

          <div className="rounded-xl border border-pinto-gray-2 bg-pinto-off-white/60 p-3 flex flex-col gap-1">
            <div className="pinto-xs text-pinto-gray-4 flex items-center gap-1">
              <span>Fee-Free Exit Threshold</span>
              <TooltipSimple
                content={
                  redemption.warmingUp
                    ? "Minimum Grown Stalk per PDV each mature Deposit needs for a Well fee exemption on an eligible route."
                    : `Minimum Grown Stalk per PDV each mature Deposit needs for a Well fee exemption on an eligible route (${formatGrownStalkPerBdv(redemption.minGrownStalkPerBdv)} Stalk/PDV).`
                }
              />
            </div>
            <div
              className="pinto-sm sm:pinto-body font-medium text-pinto-primary leading-snug"
              title={
                redemption.warmingUp ? undefined : `${formatGrownStalkPerBdv(redemption.minGrownStalkPerBdv)} Stalk/PDV`
              }
            >
              {redemption.warmingUp ? "Warming up" : formatFeeFreeExitThreshold(redemption)}
            </div>
            <div className="pinto-xs text-pinto-gray-4">
              {redemption.activeSeasons > 0
                ? `${redemption.activeSeasons}-Season EMA (S${redemption.lastSeason})`
                : `${redemption.configuredSeasons}-Season EMA configured`}
            </div>
          </div>
        </div>
      </div>

      {/* Expandable Details & Per-Well Breakdown */}
      {expanded && (
        <>
          <Separator />
          <div className="p-4 sm:p-6 flex flex-col gap-5 bg-pinto-off-white/30">
            {/* Schedule & Policy Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs sm:text-sm">
              <div>
                <div className="text-pinto-gray-4">Schedule Target</div>
                <div className="font-medium text-pinto-primary mt-0.5">
                  {snapshot.basketPlan?.targetPriceWad
                    ? formatPriceWad(snapshot.basketPlan.targetPriceWad)
                    : schedule.hourlyPriceFactor > 0n
                      ? `${formatPriceUsd6(schedule.referencePriceUsd)} ref`
                      : "Not initialized"}
                </div>
                {schedule.hourlyPriceFactor > 0n && (
                  <div className="text-xs text-pinto-gray-4">
                    Target duration of {schedule.durationSeasons.toLocaleString("en-US")}{" "}
                    {schedule.durationSeasons === 1n ? "Season" : "Seasons"} ·{" "}
                    {snapshot.pricePolicy.maxStepBps > 0 &&
                    limits.maxPriceImpactBps > 0 &&
                    limits.maxPriceImpactBps < snapshot.pricePolicy.maxStepBps
                      ? `${formatBps(limits.maxPriceImpactBps)}/Season (max ${formatBps(snapshot.pricePolicy.maxStepBps)})`
                      : `max ${formatBps(snapshot.pricePolicy.maxStepBps || limits.maxPriceImpactBps)}/Season`}
                  </div>
                )}
              </div>

              <div>
                <div className="text-pinto-gray-4">Reset Policy</div>
                <div className="font-medium text-pinto-primary mt-0.5">
                  {resetPolicy.configured ? `${formatBps(resetPolicy.bufferBps)} drop buffer` : "Not configured"}
                </div>
                <div className="text-xs text-pinto-gray-4">
                  Pause duration: {resetPause.durationSunrises}{" "}
                  {resetPause.durationSunrises === 1 ? "Sunrise" : "Sunrises"}
                  {resetPause.paused ? ` (until S${resetPause.pauseUntilSeason})` : ""}
                </div>
              </div>

              <div>
                <div className="text-pinto-gray-4">Min Position Floor</div>
                <div className="font-medium text-pinto-primary mt-0.5">{formatUsd6(snapshot.minPositionValueUsd)}</div>
                <div className="text-xs text-pinto-gray-4">Up to {MAX_AUTOMATIC_POSITIONS} positions per Sunrise</div>
              </div>

              <div>
                <div className="text-pinto-gray-4">Price Aggregation</div>
                <div className="font-medium text-pinto-primary mt-0.5">
                  {AUTO_CONVERT_PRICE_AGGREGATION[
                    flow.priceAggregation as keyof typeof AUTO_CONVERT_PRICE_AGGREGATION
                  ] ?? `Mode ${flow.priceAggregation}`}
                </div>
                <div className="text-xs text-pinto-gray-4">
                  Opening price:{" "}
                  {flow.opening.valid
                    ? formatPriceUsd6(flow.opening.pintoPriceUsd)
                    : flow.counter.initialized
                      ? "Awaiting valid Sunrise"
                      : "—"}
                </div>
              </div>
            </div>

            {/* Per-Well Breakdown Table */}
            {wells.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="pinto-sm font-medium text-pinto-secondary">Tracked Liquidity Wells</div>
                <div className="w-full border border-pinto-gray-2 rounded-xl overflow-x-auto overscroll-auto bg-white">
                  <Table noOverflow className="w-full">
                    <TableHeader className="bg-pinto-gray-1">
                      <TableRow className="hover:bg-pinto-gray-1">
                        <TableHead className="text-black font-normal text-xs sm:text-sm">Well</TableHead>
                        <TableHead className="text-black font-normal text-xs sm:text-sm">Queue Order</TableHead>
                        <TableHead className="text-black font-normal text-xs sm:text-sm">Index</TableHead>
                        <TableHead className="text-black font-normal text-xs sm:text-sm text-right">
                          Next Sunrise Plan
                        </TableHead>
                        <TableHead className="text-black font-normal text-xs sm:text-sm text-right">
                          Next Candidate
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {wells.map((w) => {
                        const token = tokenByAddress.get(w.well.toLowerCase());
                        const label = token?.name ?? truncateHex(w.well);
                        const decimals = token?.decimals ?? 18;
                        const minLpNum = Number(formatUnits(w.priority.minPositionLp, decimals));
                        const isUserNext = Boolean(
                          address &&
                            w.nextCandidate.available &&
                            w.nextCandidate.ready &&
                            w.nextCandidate.account !== zeroAddress &&
                            w.nextCandidate.account.toLowerCase() === address.toLowerCase(),
                        );

                        let planDisplay = "—";
                        if (w.flowInvalidated) {
                          planDisplay = "Flow Guard Tripped";
                        } else if (!status.isActive) {
                          planDisplay = status.shortLabel;
                        } else if (w.plan) {
                          if (w.plan.lpAmount > 0n) {
                            planDisplay = `~${formatUsd6(w.plan.valueUsd)}`;
                          } else if (w.plan.targetAlreadyMet) {
                            planDisplay = "Target Met";
                          } else if (w.plan.sourceExhausted) {
                            planDisplay = "Source Exhausted";
                          } else {
                            planDisplay = "$0.00";
                          }
                        } else {
                          planDisplay = "Unavailable";
                        }

                        return (
                          <TableRow key={w.well} className="bg-white hover:bg-pinto-green-1/30">
                            <TableCell className="py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link
                                  to={`/silo/${w.well}`}
                                  className="inline-flex items-center gap-2 hover:underline font-medium text-pinto-primary text-xs sm:text-sm"
                                >
                                  {token?.logoURI && <IconImage src={token.logoURI} size={5} alt={label} />}
                                  <span>{label}</span>
                                </Link>
                                {!w.redemptionEnabled && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border border-amber-300 bg-amber-50 text-amber-900">
                                    Fee-Free Exit Disabled
                                  </span>
                                )}
                                {w.observation.season > 0 &&
                                  w.observation.season === snapshot.currentSeason &&
                                  !w.observation.valid && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border border-amber-300 bg-amber-50 text-amber-900">
                                      <span>Snapshot Skipped (S{w.observation.season})</span>
                                      <TooltipSimple
                                        content={`Season ${w.observation.season} skipped capturing an opening snapshot for ${label} (typically caused by an inconsistent Sunrise interval, such as a <45m catch-up Sunrise after a late Sunrise). This clears automatically on the next normal ~1-hour Sunrise.`}
                                      />
                                    </span>
                                  )}
                              </div>
                              <div className="text-[11px] text-pinto-gray-4">
                                Min{" "}
                                {minLpNum > 0 ? minLpNum.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "0"} LP
                                · {w.priority.indexedCount.toString()} crates
                              </div>
                            </TableCell>
                            <TableCell className="text-xs sm:text-sm text-pinto-secondary">
                              {w.priority.newestFirst ? "Newest First" : "Oldest First"}
                            </TableCell>
                            <TableCell className="text-xs sm:text-sm">
                              {w.flowInvalidated ? (
                                <span className="text-pinto-primary font-medium">Meter Invalidated</span>
                              ) : w.priority.complete ? (
                                <span className="text-pinto-green-4 font-medium">
                                  Verified{flow.enabled && w.flowGuardVerified === false ? " · Guard Unverified" : ""}
                                </span>
                              ) : (
                                <span className="text-amber-700 font-medium">Indexing</span>
                              )}
                            </TableCell>
                            <TableCell className="text-xs sm:text-sm text-right">
                              <span
                                className={cn(
                                  "font-medium",
                                  w.flowInvalidated
                                    ? "text-pinto-primary font-medium"
                                    : status.isActive && w.plan && w.plan.lpAmount > 0n
                                      ? "text-pinto-green-4"
                                      : "text-pinto-secondary",
                                )}
                              >
                                {planDisplay}
                              </span>
                            </TableCell>
                            <TableCell className="text-xs sm:text-sm text-right">
                              {!w.nextCandidate.available ? (
                                <span className="text-pinto-gray-4">Unavailable</span>
                              ) : w.nextCandidate.ready && w.nextCandidate.account !== zeroAddress ? (
                                <span className="inline-flex items-center gap-1">
                                  <span>{truncateHex(w.nextCandidate.account)}</span>
                                  {isUserNext && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-medium">
                                      You
                                    </span>
                                  )}
                                </span>
                              ) : w.nextCandidate.ready ? (
                                <span className="text-pinto-gray-4">None eligible</span>
                              ) : (
                                <span className="text-pinto-gray-4">Scanning</span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
