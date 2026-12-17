import { type Address, zeroHash } from "viem";

export const AUTO_CONVERT_OUTCOME = {
  0: "Skipped",
  1: "Precheck Failed",
  2: "Execution Failed",
  3: "Executed",
} as const;

export const AUTO_CONVERT_REASON = {
  0: "None",
  1: "Inactive",
  2: "Policy Missing",
  3: "Governance Pause",
  4: "Reset Pause",
  5: "Outflow Pause",
  6: "Qualifying (Chill Factor)",
  7: "Invalid Basket",
  8: "Already Ran This Season",
  9: "Awaiting Schedule",
  10: "Well Unconfigured",
  11: "Incomplete Index",
  12: "Invalid Oracle",
  13: "Execution Gas Window Unavailable",
  14: "No Well Below Peg",
  15: "No Positions Selected",
} as const;

export const AUTO_CONVERT_FLOW_STATUS = {
  0: "Already Qualified",
  1: "Missing Data",
  2: "Invalid Interval",
  3: "Acceptable Flow",
  4: "Excessive Outflow",
  5: "Qualified",
  6: "At or Above Peg",
  7: "Cycle Completed",
} as const;

export const AUTO_CONVERT_PRICE_AGGREGATION = {
  0: "Unselected",
  1: "Quote Liquidity Weighted",
  2: "Highest Price",
} as const;

export type AutoConvertPhase =
  | "not_configured"
  | "ready_to_activate"
  | "ended"
  | "protocol_paused"
  | "governance_paused"
  | "reset_paused"
  | "outflow_paused"
  | "backfill_pending"
  | "warming_up"
  | "completed"
  | "qualifying"
  | "about_to_start"
  | "active";

export type AutoConvertTone = "green" | "amber" | "red" | "blue" | "neutral";
export type AutoConvertCategory = "active" | "about_to_start" | "stopped" | "completed" | "inactive";

export interface AutoConvertStateData {
  configured: boolean;
  active: boolean;
  paused: boolean;
  autoConvertCycleId: number;
  configVersion: number;
  activationSeason: number;
  lastUsedObservationSeason: number;
  totalBdvConverted: bigint;
  wells: readonly Address[];
}

export interface AutoConvertFlowCounterData {
  eligibility: bigint;
  lastConsumedSeason: bigint;
  lastClosedAt: number;
  initialized: boolean;
  activated: boolean;
}

export interface AutoConvertOpeningWellRef {
  well: Address;
  configuration: `0x${string}`;
  cumulative: bigint;
  invalidity: bigint;
  quotePriceUsd: bigint;
  tokenUnit: bigint;
  completedQuoteReserve: bigint;
}

export interface AutoConvertFlowStateData {
  enabled: boolean;
  priceAggregation: number;
  counter: AutoConvertFlowCounterData;
  opening: {
    valid: boolean;
    season: number;
    configVersion: number;
    timestamp: number;
    pintoPriceUsd: bigint;
    wells: readonly AutoConvertOpeningWellRef[];
  };
  values: {
    status: number;
    liquidityUsd: bigint;
    supplyUsd: bigint;
    minimumUsd: bigint;
    allowanceUsd: bigint;
  };
  pintoSupply: bigint;
  unharvestablePods: bigint;
  requiredChillFactor: bigint;
  outflowPaused: boolean;
  outflowMeasurementValid: boolean;
  outflowObservedAt: number;
  outflowAverageUsd: bigint;
  outflowAllowanceUsd: bigint;
  launchCreditPending: boolean;
}

export interface AutoConvertFlowWindowData {
  ready: boolean;
  samples: number;
  openedAt: number;
  closedAt: number;
  netFlowUsd: bigint;
  averageHourlyFlowUsd: bigint;
}

export interface AutoConvertScheduleData {
  referenceSeason: number;
  referencePriceUsd: bigint;
  durationSeasons: bigint;
  hourlyPriceFactor: bigint;
}

export interface AutoConvertLimitsData {
  maxWells: number;
  maxPositions: number;
  maxPositionsPerWell: number;
  maxPriceImpactBps: number;
  observationIntervalTolerance: number;
  maxObservationAge: number;
  hourlyPriceFactor: bigint;
}

export interface AutoConvertResetPauseData {
  paused: boolean;
  pauseUntilSeason: number;
  durationSunrises: number;
  durationConfigured: boolean;
}

export interface AutoConvertResetPolicyData {
  configured: boolean;
  bufferBps: number;
  cycleResetEnabled: boolean;
  cycleBufferBps: number;
}

export interface AutoConvertWellPlanData {
  well: Address;
  lpAmount: bigint;
  beanAmount: bigint;
  valueUsd: bigint;
  lossUsd: bigint;
  currentPriceWad: bigint;
  postPriceWad: bigint;
  targetAlreadyMet: boolean;
  sourceExhausted: boolean;
}

export interface AutoConvertWellSnapshot {
  well: Address;
  priority: {
    newestFirst: boolean;
    pintoRate: number;
    lpRate: number;
    minPositionLp: bigint;
    indexedCount: bigint;
    complete: boolean;
  };
  nextCandidate: {
    available: boolean;
    account: Address;
    well: Address;
    stem: bigint;
    amount: bigint;
    ready: boolean;
    nextNode?: `0x${string}`;
  };
  observation: {
    valid: boolean;
    season: number;
    configVersion: number;
    timestamp: number;
    reserve0: bigint;
    reserve1: bigint;
    twaDeltaB: bigint;
    beanUsdPrice: bigint;
  };
  orderedDeposits: {
    enabled: boolean;
    complete: boolean;
    count: bigint;
    indexedAmount: bigint;
    depositedAmount: bigint;
  };
  migration: {
    operator: Address;
    configured: boolean;
    verified: boolean;
  };
  plan?: AutoConvertWellPlanData;
  redemptionEnabled: boolean;
  flowInvalidated?: boolean;
  flowGuardVerified?: boolean;
}

export interface SiloRedemptionSummary {
  minGrownStalkPerBdv: bigint;
  initializedSeason: number;
  meanScaled: bigint;
  activeSeasons: number;
  configuredSeasons: number;
  lastSeason: number;
  warmingUp: boolean;
}

export interface AutoConvertFlowTransitionMeta {
  cycleId: number;
  season: number;
  status: number;
}

export interface AutoConvertInvalidOracleWell {
  well: Address;
  reason: number;
}

export interface AutoConvertFlowResetMeta {
  cycleId: number;
  season: number;
  kind: "sunrise_interval" | "well_oracle" | "missing_data";
  oracleLookbackSec?: number;
  invalidWells?: AutoConvertInvalidOracleWell[];
}

export interface AutoConvertSeasonHistoryRow {
  season: number;
  blockNumber: bigint;
  txHash?: string;
  autoConvertCycleId?: number;
  outcome?: number;
  reason?: number;
  bdvConverted: bigint;
  valueUsd?: bigint;
  cumulativeBdvConverted?: bigint;
  wellCount?: number;
  targetPriceWad?: bigint;
  marketTargetWad?: bigint;
  inventoryLimited?: boolean;
  flowStatus?: number;
  chillFactor?: bigint;
  requiredChillFactor?: bigint;
  adverseUsd?: bigint;
  allowanceUsd?: bigint;
  measurementValid?: boolean;
  outflowPaused?: boolean;
  qualified?: boolean;
  pintoPriceUsd?: bigint;
  postConvertPriceWad?: bigint;
  priceDeltaPct?: number;
  gasUsed?: bigint;
  eventLabel?: string;
  oracleLookbackSec?: number;
  invalidOracleWells?: AutoConvertInvalidOracleWell[];
}

export interface AutoConvertDerivedStatus {
  phase: AutoConvertPhase;
  category: AutoConvertCategory;
  tone: AutoConvertTone;
  badgeLabel: string;
  shortLabel: string;
  headline: string;
  detail: string;
  effectiveRequiredChillFactor: bigint;
  remainingChillFactor: bigint;
  chillFactorProgressPct: number;
  windowElapsedHours: number;
  remainingResetPauseSeasons: number;
  outflowPauseThresholdUsd: bigint;
  effectiveOutflowPaused: boolean;
  anyWellFlowInvalidated: boolean;
  invalidObservationWells: Address[];
  isRefillingAfterReset: boolean;
  unverifiedFlowGuardWells: Address[];
  incompleteIndexWells: Address[];
  allTargetsMet: boolean;
  anySourceExhausted: boolean;
  plannedTotalValueUsd: bigint;
  plannedTotalBeanAmount: bigint;
  isActive: boolean;
  isStopped: boolean;
  isAboutToStart: boolean;
  isCompleted: boolean;
}

export interface AutoConvertSnapshot {
  supported: boolean;
  blockNumber: bigint;
  timestamp: bigint;
  currentSeason: number;
  protocolPaused: boolean;
  state: AutoConvertStateData;
  flow: AutoConvertFlowStateData;
  window: AutoConvertFlowWindowData;
  schedule: AutoConvertScheduleData;
  limits: AutoConvertLimitsData;
  resetPause: AutoConvertResetPauseData;
  resetPolicy: AutoConvertResetPolicyData;
  minPositionValueUsd: bigint;
  minPositionValueConfigured: boolean;
  outflowMultiplierBps: number;
  pricePolicy: { maxStepBps: number; minimumFeeBps: number };
  basketPlan?: {
    targetPriceWad: bigint;
    wells: AutoConvertWellPlanData[];
  };
  wells: AutoConvertWellSnapshot[];
  redemption: SiloRedemptionSummary;
  latestFlowTransition?: AutoConvertFlowTransitionMeta;
  latestDecision?: { cycleId: number; season: number; outcome: number; reason: number };
  lastKnownRequiredChillFactor?: bigint;
  latestFlowReset?: AutoConvertFlowResetMeta;
  status: AutoConvertDerivedStatus;
}

export interface DeriveAutoConvertStatusInput {
  currentSeason: number;
  protocolPaused: boolean;
  state: AutoConvertStateData;
  flow: AutoConvertFlowStateData;
  window: AutoConvertFlowWindowData;
  schedule: AutoConvertScheduleData;
  limits: AutoConvertLimitsData;
  resetPause: AutoConvertResetPauseData;
  outflowMultiplierBps: number;
  pricePolicy?: { maxStepBps: number; minimumFeeBps: number };
  wells: readonly AutoConvertWellSnapshot[];
  basketPlan?: {
    targetPriceWad: bigint;
    wells: readonly AutoConvertWellPlanData[];
  };
  latestFlowTransition?: AutoConvertFlowTransitionMeta;
  latestDecision?: { cycleId: number; season: number; outcome: number; reason: number };
  lastKnownRequiredChillFactor?: bigint;
  latestFlowReset?: AutoConvertFlowResetMeta;
}

export const AUTO_CONVERT_PRIORITY_ADVANCE_STEPS = 64n;

/**
 * Returns true when an active AutoConvert Well has more than one bounded preview scan (64 steps)
 * of ineligible/dust deposits ahead of its next eligible candidate, meaning calling
 * `advanceAutoConvertPriority(well, 64)` will persist cursor progress and help avoid skipped Sunrises.
 */
export function wellNeedsPriorityAdvance(well: AutoConvertWellSnapshot, isAutoConvertActive: boolean): boolean {
  return Boolean(
    isAutoConvertActive &&
      !well.flowInvalidated &&
      well.priority.complete &&
      well.priority.minPositionLp > 0n &&
      well.nextCandidate.available &&
      !well.nextCandidate.ready &&
      well.nextCandidate.nextNode !== undefined &&
      well.nextCandidate.nextNode !== zeroHash,
  );
}

export function getWellsNeedingPriorityAdvance(
  snapshot: Pick<AutoConvertSnapshot, "wells" | "status">,
): AutoConvertWellSnapshot[] {
  if (!snapshot.status.isActive) return [];
  return snapshot.wells.filter((w) => wellNeedsPriorityAdvance(w, snapshot.status.isActive));
}

export function formatUsd6(value: bigint, decimals = 2): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const num = Number(abs) / 1e6;
  const formatted = num.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${negative ? "-" : ""}$${formatted}`;
}

export function formatPriceUsd6(value: bigint): string {
  const num = Number(value) / 1e6;
  return `$${num.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
}

export function formatPriceWad(value: bigint): string {
  const num = Number(value) / 1e18;
  return `$${num.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
}

export function formatPdv6(value: bigint): string {
  const num = Number(value) / 1e6;
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: num >= 1000 ? 0 : 2,
  });
}

export function formatBps(bps: number): string {
  return `${Number((bps / 100).toFixed(2))}%`;
}

export function formatSignedPct(pct: number): string {
  const rounded = Math.abs(pct) < 0.005 ? 0 : pct;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "-" : "";
  return `${sign}${Math.abs(rounded).toFixed(2)}%`;
}

/**
 * Formats SiloRedemption's `minGrownStalkPerBdv` threshold.
 * STALK has 16 decimals and PDV (BDV) has 6 decimals, so `grownStalk / bdv`
 * is denominated in 1e10 units per 1.0000 Stalk/PDV.
 */
export function formatGrownStalkPerBdv(threshold: bigint): string {
  const num = Number(threshold) / 1e10;
  return num.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
}

/**
 * Formats SiloRedemption's threshold in human-friendly growth terms, e.g.
 * "1 day of growth at 4.95 Seeds". On-chain, `meanScaled` is scaled by 1e18
 * over `stalkEarnedPerSeason` (1e6 = 1 Seed), so `meanScaled / 1e24` = Seeds.
 */
export function formatFeeFreeExitThreshold(redemption: SiloRedemptionSummary): string {
  const seasons = redemption.activeSeasons > 0 ? redemption.activeSeasons : redemption.configuredSeasons;
  let seeds = 0;
  if (redemption.meanScaled > 0n) {
    seeds = Number(redemption.meanScaled) / 1e24;
  } else if (redemption.minGrownStalkPerBdv > 0n && seasons > 0) {
    seeds = Number(redemption.minGrownStalkPerBdv) / (1e6 * seasons);
  }
  if (seasons > 0 && seeds >= 0.005) {
    let durationLabel: string;
    if (seasons % 24 === 0) {
      const days = seasons / 24;
      durationLabel = days === 1 ? "1 day" : `${days} days`;
    } else {
      durationLabel = seasons === 1 ? "1 Season" : `${seasons} Seasons`;
    }
    const seedsFormatted = seeds.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${durationLabel} of growth at ${seedsFormatted} Seeds`;
  }
  return `${formatGrownStalkPerBdv(redemption.minGrownStalkPerBdv)} Stalk/PDV`;
}

export function getAutoConvertOutcomeLabel(outcome: number | undefined): string {
  if (outcome === undefined) return "—";
  return AUTO_CONVERT_OUTCOME[outcome as keyof typeof AUTO_CONVERT_OUTCOME] ?? `Outcome ${outcome}`;
}

export function getAutoConvertReasonLabel(reason: number | undefined): string {
  if (reason === undefined) return "—";
  return AUTO_CONVERT_REASON[reason as keyof typeof AUTO_CONVERT_REASON] ?? `Reason ${reason}`;
}

export function getAutoConvertFlowStatusLabel(status: number | undefined): string {
  if (status === undefined) return "—";
  return AUTO_CONVERT_FLOW_STATUS[status as keyof typeof AUTO_CONVERT_FLOW_STATUS] ?? `Status ${status}`;
}

export const AUTO_CONVERT_ORACLE_REASON_LABELS: Record<number, string> = {
  0: "Valid",
  1: "pump or USD price unavailable",
  2: "long-window lookback unavailable",
  3: "incomplete TWA reserves",
  4: "price quote unavailable",
  5: "hit capture gas cap on 2h fallback",
};

export function getAutoConvertOracleReasonLabel(reason: number | undefined): string {
  if (reason === undefined) return "Invalid oracle";
  return AUTO_CONVERT_ORACLE_REASON_LABELS[reason] ?? `Oracle reason ${reason}`;
}

export function formatElapsedDurationSec(totalSeconds: number): string {
  const secs = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(secs / 3600);
  const minutes = Math.floor((secs % 3600) / 60);
  const remSeconds = secs % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0 || (hours > 0 && remSeconds > 0)) parts.push(`${minutes}m`);
  if (remSeconds > 0 || parts.length === 0) parts.push(`${remSeconds}s`);
  return parts.join(" ");
}

/**
 * Derives the canonical UI lifecycle status for AutoConvert from live on-chain state,
 * strictly respecting the protocol's `_skipReason()` priority order and audit fixes
 * (including live Well flow-meter invalidation from audit #95).
 */
export function deriveAutoConvertStatus(input: DeriveAutoConvertStatusInput): AutoConvertDerivedStatus {
  const {
    currentSeason,
    protocolPaused,
    state,
    flow,
    window: flowWindow,
    schedule,
    limits,
    resetPause,
    outflowMultiplierBps,
    pricePolicy,
    wells,
    basketPlan,
    latestFlowTransition,
    lastKnownRequiredChillFactor,
    latestFlowReset,
  } = input;

  const required = flow.requiredChillFactor;
  const effectiveRequiredChillFactor =
    required > 0n
      ? required
      : lastKnownRequiredChillFactor && lastKnownRequiredChillFactor > 0n
        ? lastKnownRequiredChillFactor
        : 0n;
  const eligibility = flow.counter.eligibility;
  const remainingChillFactor =
    effectiveRequiredChillFactor > eligibility ? effectiveRequiredChillFactor - eligibility : 0n;
  const chillFactorProgressPct = flow.counter.activated
    ? 100
    : effectiveRequiredChillFactor > 0n
      ? Math.min(100, Math.round((Number(eligibility) / Number(effectiveRequiredChillFactor)) * 100))
      : 0;

  const windowElapsedSeconds =
    flowWindow.closedAt > flowWindow.openedAt ? flowWindow.closedAt - flowWindow.openedAt : 0;
  const windowElapsedHours = Math.min(24, Math.round(windowElapsedSeconds / 3600));

  const effectiveResetPaused =
    state.active &&
    (resetPause.paused || (resetPause.pauseUntilSeason > 0 && currentSeason < resetPause.pauseUntilSeason));
  const remainingResetPauseSeasons =
    effectiveResetPaused && resetPause.pauseUntilSeason > currentSeason
      ? resetPause.pauseUntilSeason - currentSeason
      : 0;

  const multiplier = BigInt(outflowMultiplierBps || 30_000);
  const effectiveAllowance = flow.outflowAllowanceUsd > 0n ? flow.outflowAllowanceUsd : flow.values.allowanceUsd;
  const outflowPauseThresholdUsd = (effectiveAllowance * multiplier) / 10_000n;

  const anyWellFlowInvalidated = wells.some((w) => w.flowInvalidated === true);
  const invalidObservationWells = wells
    .filter((w) => w.observation.season > 0 && w.observation.season === currentSeason && !w.observation.valid)
    .map((w) => w.well);
  const isRefillingAfterReset = Boolean(
    !flow.counter.activated && flow.counter.initialized && !flowWindow.ready && eligibility > 0n,
  );
  const unverifiedFlowGuardWells = wells
    .filter((w) => flow.enabled && w.flowGuardVerified === false)
    .map((w) => w.well);
  const effectiveOutflowPaused = flow.enabled && (flow.outflowPaused || anyWellFlowInvalidated);

  const incompleteIndexWells = wells.filter((w) => !w.priority.complete).map((w) => w.well);

  const planWells = basketPlan?.wells ?? [];
  const plannedTotalValueUsd = planWells.reduce((acc, w) => acc + w.valueUsd, 0n);
  const plannedTotalBeanAmount = planWells.reduce((acc, w) => acc + w.beanAmount, 0n);
  const allTargetsMet = planWells.length > 0 && planWells.every((w) => w.targetAlreadyMet);
  const anySourceExhausted = planWells.some((w) => w.sourceExhausted);

  const currentCycleFlowStatus =
    latestFlowTransition && latestFlowTransition.cycleId === state.autoConvertCycleId
      ? latestFlowTransition.status
      : undefined;
  const currentCycleFlowReset =
    latestFlowReset && latestFlowReset.cycleId === state.autoConvertCycleId ? latestFlowReset : undefined;

  const base = {
    effectiveRequiredChillFactor,
    remainingChillFactor,
    chillFactorProgressPct,
    windowElapsedHours,
    remainingResetPauseSeasons,
    outflowPauseThresholdUsd,
    effectiveOutflowPaused,
    anyWellFlowInvalidated,
    invalidObservationWells,
    isRefillingAfterReset,
    unverifiedFlowGuardWells,
    incompleteIndexWells,
    allTargetsMet,
    anySourceExhausted,
    plannedTotalValueUsd,
    plannedTotalBeanAmount,
  };

  // 1. Not configured
  if (!state.configured) {
    return {
      ...base,
      phase: "not_configured",
      category: "inactive",
      tone: "neutral",
      badgeLabel: "Not Configured",
      shortLabel: "Not Configured",
      headline: "AutoConvert is not configured",
      detail: "AutoConvert has not been initialized on this deployment yet.",
      isActive: false,
      isStopped: false,
      isAboutToStart: false,
      isCompleted: false,
    };
  }

  // 2. Ended (administratively stopped via endAutoConvert)
  if (!state.active && state.activationSeason > 0) {
    return {
      ...base,
      phase: "ended",
      category: "stopped",
      tone: "red",
      badgeLabel: "Stopped — Ended",
      shortLabel: "Stopped (Ended)",
      headline: `AutoConvert Cycle #${state.autoConvertCycleId} has ended`,
      detail:
        state.totalBdvConverted > 0n
          ? `Administratively stopped after converting ${formatPdv6(state.totalBdvConverted)} PDV. A new cycle configuration is required to restart.`
          : "Administratively stopped via endAutoConvert. A new cycle configuration is required to restart.",
      isActive: false,
      isStopped: true,
      isAboutToStart: false,
      isCompleted: false,
    };
  }

  // 3. Configured, inactive (never activated yet)
  if (!state.active) {
    return {
      ...base,
      phase: "ready_to_activate",
      category: "inactive",
      tone: "neutral",
      badgeLabel: flow.enabled ? "Ready to Activate" : "Configured (Inactive)",
      shortLabel: "Inactive",
      headline: flow.enabled
        ? `AutoConvert Cycle #${state.autoConvertCycleId} is ready to activate`
        : `AutoConvert Cycle #${state.autoConvertCycleId} is configured but inactive`,
      detail: flow.enabled
        ? "Flow activation is enabled. Awaiting governance activation to begin monitoring."
        : "Flow activation must be enabled before this AutoConvert cycle can be activated.",
      isActive: false,
      isStopped: false,
      isAboutToStart: false,
      isCompleted: false,
    };
  }

  // 4. Protocol paused
  if (protocolPaused) {
    return {
      ...base,
      phase: "protocol_paused",
      category: "stopped",
      tone: "red",
      badgeLabel: "Stopped — Protocol Paused",
      shortLabel: "Protocol Paused",
      headline: "AutoConvert is stopped while the protocol is paused",
      detail: "Sunrise and automatic conversions are halted until the global protocol pause is lifted.",
      isActive: false,
      isStopped: true,
      isAboutToStart: false,
      isCompleted: false,
    };
  }

  // 5. Governance paused
  if (state.paused) {
    return {
      ...base,
      phase: "governance_paused",
      category: "stopped",
      tone: "red",
      badgeLabel: "Stopped — Governance Paused",
      shortLabel: "Governance Paused",
      headline: "AutoConvert is paused by governance",
      detail:
        "Automatic conversions, oracle capture, and Chill Factor progression are frozen until governance unpauses AutoConvert.",
      isActive: false,
      isStopped: true,
      isAboutToStart: false,
      isCompleted: false,
    };
  }

  // 6. Reset pause (checked before OutflowPause in LibAutoConvertSunrise._skipReason)
  if (effectiveResetPaused) {
    return {
      ...base,
      phase: "reset_paused",
      category: "stopped",
      tone: "red",
      badgeLabel: "Stopped — Reset Pause",
      shortLabel: `Reset Pause (${remainingResetPauseSeasons}s)`,
      headline: `AutoConvert is paused for ${remainingResetPauseSeasons} more ${remainingResetPauseSeasons === 1 ? "Season" : "Seasons"}`,
      detail: `A price drop triggered a schedule reset. AutoConvert is paused until Season ${resetPause.pauseUntilSeason} (or earlier if Pinto returns to peg).`,
      isActive: false,
      isStopped: true,
      isAboutToStart: false,
      isCompleted: false,
    };
  }

  // 7. Outflow pause (stored flag OR live Well flow-meter invalidation from audit #95)
  if (effectiveOutflowPaused) {
    const detail = anyWellFlowInvalidated
      ? "A tracked Well's flow meter was invalidated this Season (drain/reseed guard). AutoConvert fails closed until the next valid 24-hour flow observation clears the pause."
      : flow.outflowMeasurementValid
        ? `Rolling 24-hour adverse outflow (${formatUsd6(flow.outflowAverageUsd)}/hr) exceeded the pause threshold (${formatUsd6(outflowPauseThresholdUsd)}/hr). Clears automatically on the next healthy Sunrise.`
        : "Outflow pause is active and waiting for a valid 24-hour flow measurement to clear automatically at Sunrise.";
    return {
      ...base,
      phase: "outflow_paused",
      category: "stopped",
      tone: "red",
      badgeLabel: "Stopped — Outflow Pause",
      shortLabel: "Outflow Paused",
      headline: anyWellFlowInvalidated
        ? "AutoConvert paused by Well flow-meter guard"
        : "AutoConvert paused due to excessive outflow",
      detail,
      isActive: false,
      isStopped: true,
      isAboutToStart: false,
      isCompleted: false,
    };
  }

  // 8. Backfill / ordered deposit index incomplete
  if (incompleteIndexWells.length > 0) {
    return {
      ...base,
      phase: "backfill_pending",
      category: "about_to_start",
      tone: "amber",
      badgeLabel: "Indexing Deposits",
      shortLabel: "Indexing",
      headline: `Ordered deposit indexing in progress (${incompleteIndexWells.length} ${incompleteIndexWells.length === 1 ? "Well" : "Wells"} pending)`,
      detail:
        "Flow monitoring is active, but automatic conversions cannot execute until ordered deposit backfill is completed and verified.",
      isActive: false,
      isStopped: false,
      isAboutToStart: true,
      isCompleted: false,
    };
  }

  // 9. Peg-cycle completed — strictly tied to a current-cycle CycleCompleted (status=7) observation
  // so an adverse ExcessiveOutflow observation at eligibility 0 or a prior cycle's event is never misclassified.
  const isCompletedCycle =
    !flow.counter.activated && schedule.hourlyPriceFactor === 0n && eligibility === 0n && currentCycleFlowStatus === 7;

  if (isCompletedCycle) {
    return {
      ...base,
      phase: "completed",
      category: "completed",
      tone: "blue",
      badgeLabel: "Completed — Peg Restored",
      shortLabel: "Completed",
      headline: "AutoConvert completed its peg-recovery cycle",
      detail:
        state.totalBdvConverted > 0n
          ? `Pinto returned to peg after ${formatPdv6(state.totalBdvConverted)} PDV converted in Cycle #${state.autoConvertCycleId} (last executed Season ${state.lastUsedObservationSeason}). Chill Factor reset to 0 and will automatically requalify if Pinto trades below $1.`
          : "Pinto returned to peg and cleared the active AutoConvert schedule. AutoConvert remains armed and will automatically requalify if Pinto trades below $1.",
      isActive: false,
      isStopped: false,
      isAboutToStart: false,
      isCompleted: true,
    };
  }

  // 10. Flow not enabled (defensive check)
  if (!flow.enabled) {
    return {
      ...base,
      phase: "ready_to_activate",
      category: "inactive",
      tone: "neutral",
      badgeLabel: "Flow Disabled",
      shortLabel: "Flow Disabled",
      headline: "AutoConvert flow qualification is not enabled",
      detail: "AutoConvert requires flow activation to be enabled before qualifying.",
      isActive: false,
      isStopped: false,
      isAboutToStart: false,
      isCompleted: false,
    };
  }

  // 11. Flow warming up (baseline not initialized, opening missed, or 24-hour rolling window not yet ready)
  if (!flow.counter.activated && (!flow.counter.initialized || !flowWindow.ready)) {
    const chillLabel =
      effectiveRequiredChillFactor > 0n
        ? `${eligibility.toString()} / ${effectiveRequiredChillFactor.toString()}`
        : eligibility.toString();

    if (!flow.counter.initialized) {
      return {
        ...base,
        phase: "warming_up",
        category: "about_to_start",
        tone: "amber",
        badgeLabel: "Warming Up",
        shortLabel: `Warming Up (${flowWindow.samples}/24)`,
        headline: "AutoConvert is initializing its flow baseline",
        detail: flow.launchCreditPending
          ? "Waiting for the first valid Sunrise opening snapshot to initialize the flow baseline (launch credit pending)."
          : "Waiting for the first valid Sunrise opening snapshot to initialize the flow baseline.",
        isActive: false,
        isStopped: false,
        isAboutToStart: true,
        isCompleted: false,
      };
    }

    const openingMissing = !flow.opening.valid;
    const invalidCount = invalidObservationWells.length;

    let resetCauseSentence =
      "Inconsistent Sunrise timing (outside the required 45m–75m interval) or an incomplete opening snapshot reset the 24-hour flow measurement.";
    if (invalidCount > 0) {
      resetCauseSentence = `Season ${currentSeason} skipped an opening snapshot for ${invalidCount} tracked ${invalidCount === 1 ? "Well" : "Wells"} (for example, during a <45m catch-up Sunrise after a late Sunrise), resetting the 24-hour flow measurement.`;
    } else if (currentCycleFlowReset?.kind === "well_oracle") {
      if (currentCycleFlowReset.oracleLookbackSec && currentCycleFlowReset.oracleLookbackSec > 4500) {
        resetCauseSentence = `Inconsistent Sunrise timing (a late Sunrise followed by a <45m catch-up Sunrise in Season ${currentCycleFlowReset.season}) skipped a Well snapshot and reset the 24-hour flow measurement.`;
      } else {
        const wellCount = currentCycleFlowReset.invalidWells?.length ?? 1;
        resetCauseSentence = `Season ${currentCycleFlowReset.season} skipped an opening snapshot for ${wellCount} tracked ${wellCount === 1 ? "Well" : "Wells"} (for example, after an inconsistent Sunrise interval), resetting the 24-hour flow measurement.`;
      }
    } else if (
      currentCycleFlowReset?.kind === "sunrise_interval" &&
      currentCycleFlowReset.oracleLookbackSec &&
      currentCycleFlowReset.oracleLookbackSec > 4500 &&
      currentCycleFlowReset.oracleLookbackSec <= 5400
    ) {
      const overSec = currentCycleFlowReset.oracleLookbackSec - 4500;
      resetCauseSentence = `Inconsistent Sunrise timing reset the 24-hour flow measurement (Season ${currentCycleFlowReset.season} ran ${formatElapsedDurationSec(currentCycleFlowReset.oracleLookbackSec)} after the prior Sunrise, ${formatElapsedDurationSec(overSec)} over the 75m limit).`;
    } else if (currentCycleFlowReset?.kind === "sunrise_interval") {
      resetCauseSentence = `Inconsistent Sunrise timing in Season ${currentCycleFlowReset.season} (outside the required 45m–75m interval) reset the 24-hour flow measurement.`;
    }

    if (isRefillingAfterReset) {
      const headline = openingMissing
        ? `AutoConvert flow window reset (${windowElapsedHours}h / 24h) — Chill Factor preserved at ${chillLabel}`
        : `AutoConvert flow window refilling (${windowElapsedHours}h / 24h) — Chill Factor preserved at ${chillLabel}`;
      const detail = openingMissing
        ? `${resetCauseSentence} The Chill Factor (${chillLabel}) is preserved — normal ~1-hour Sunrises will automatically re-establish the baseline next Season and refill the 24-hour flow window.`
        : `${resetCauseSentence} Refilling now (${flowWindow.samples} ${flowWindow.samples === 1 ? "sample" : "samples"}, ${windowElapsedHours}h / 24h elapsed). The Chill Factor (${chillLabel}) is preserved and will resume advancing once the 24-hour window completes.`;
      return {
        ...base,
        phase: "warming_up",
        category: "about_to_start",
        tone: "amber",
        badgeLabel: "Re-warming Up",
        shortLabel: `Re-warming (${flowWindow.samples}/24)`,
        headline,
        detail,
        isActive: false,
        isStopped: false,
        isAboutToStart: true,
        isCompleted: false,
      };
    }

    const detail = openingMissing
      ? `${resetCauseSentence} The next normal ~1-hour Sunrise will establish a fresh opening baseline and begin accumulating the 24-hour flow window.`
      : `Accumulating the 24-hour rolling flow window (${flowWindow.samples} ${flowWindow.samples === 1 ? "sample" : "samples"}, ${windowElapsedHours}h / 24h elapsed). Chill Factor begins counting once the 24-hour window is ready.`;
    return {
      ...base,
      phase: "warming_up",
      category: "about_to_start",
      tone: "amber",
      badgeLabel: "Warming Up",
      shortLabel: `Warming Up (${flowWindow.samples}/24)`,
      headline: openingMissing
        ? "AutoConvert awaiting valid Sunrise to open flow baseline"
        : `AutoConvert flow window warming up (${windowElapsedHours}h / 24h)`,
      detail,
      isActive: false,
      isStopped: false,
      isAboutToStart: true,
      isCompleted: false,
    };
  }

  // 12. Qualifying / About to start (counting Chill Factor below peg)
  if (!flow.counter.activated) {
    const atOrAbovePeg = currentCycleFlowStatus === 6 || flow.opening.pintoPriceUsd >= 1_000_000n;
    const closeToStarting = required > 0n && (remainingChillFactor <= 6n || chillFactorProgressPct >= 75);
    const phase: AutoConvertPhase = closeToStarting ? "about_to_start" : "qualifying";
    const remainingText = `${remainingChillFactor.toString()} ${remainingChillFactor === 1n ? "Season" : "Seasons"} remaining`;

    return {
      ...base,
      phase,
      category: "about_to_start",
      tone: "amber",
      badgeLabel: closeToStarting ? "About to Start" : "Qualifying",
      shortLabel: closeToStarting
        ? `Starting Soon (${remainingChillFactor.toString()}s)`
        : `Qualifying (${eligibility.toString()}/${required.toString()})`,
      headline: closeToStarting
        ? `AutoConvert is about to start (${eligibility.toString()} / ${required.toString()} Chill Factor)`
        : `Qualifying below peg: ${eligibility.toString()} / ${required.toString()} Chill Factor`,
      detail: atOrAbovePeg
        ? `Chill Factor is currently frozen while Pinto is at or above $1 (${remainingText} once below peg with acceptable outflow).`
        : `${remainingText} below $1 with rolling outflow within ${formatUsd6(effectiveAllowance)}/hr allowance before automatic conversions begin.`,
      isActive: false,
      isStopped: false,
      isAboutToStart: true,
      isCompleted: false,
    };
  }

  // 13. Qualified, waiting for schedule capture on next below-peg Sunrise
  if (schedule.hourlyPriceFactor === 0n) {
    return {
      ...base,
      phase: "about_to_start",
      category: "about_to_start",
      tone: "amber",
      badgeLabel: "About to Start — Qualified",
      shortLabel: "Qualified (Next Sunrise)",
      headline: "AutoConvert is qualified and ready to initialize its schedule",
      detail:
        "Chill Factor qualification is complete. AutoConvert will capture its target price schedule and begin converting on the next eligible below-peg Sunrise.",
      isActive: false,
      isStopped: false,
      isAboutToStart: true,
      isCompleted: false,
    };
  }

  // 14. Active & Running!
  // `pricePolicy.maxStepBps` is the protocol's per-Season cap (e.g., 25 bps = 0.25%), while
  // `schedule.hourlyPriceFactor` / `limits.maxPriceImpactBps` is this cycle's scheduled step (e.g., 24 bps = 0.24%).
  const policyMaxBps = pricePolicy?.maxStepBps && pricePolicy.maxStepBps > 0 ? pricePolicy.maxStepBps : 0;
  const scheduledStepBps =
    schedule.hourlyPriceFactor > 1_000_000_000_000_000_000n
      ? Number(
          ((schedule.hourlyPriceFactor - 1_000_000_000_000_000_000n) * 10_000n + 500_000_000_000_000_000n) /
            1_000_000_000_000_000_000n,
        )
      : limits.maxPriceImpactBps;
  const effectiveMaxBps = policyMaxBps > 0 ? policyMaxBps : limits.maxPriceImpactBps;
  const maxStepLabel = effectiveMaxBps > 0 ? formatBps(effectiveMaxBps) : "0%";
  const scheduleStepLabel = scheduledStepBps > 0 ? formatBps(scheduledStepBps) : maxStepLabel;
  const stepPhrase =
    policyMaxBps > 0 && scheduledStepBps > 0 && scheduledStepBps < policyMaxBps
      ? `schedule ${scheduleStepLabel}/Season, max ${maxStepLabel}/Season`
      : `max step ${maxStepLabel}/Season`;
  const basketTargetPriceWad = basketPlan && basketPlan.targetPriceWad > 0n ? basketPlan.targetPriceWad : null;
  const hasBasketPlan = basketTargetPriceWad !== null;

  let headline =
    basketTargetPriceWad !== null
      ? `AutoConvert is active — targeting ${formatPriceWad(basketTargetPriceWad)} next Sunrise`
      : `AutoConvert is active — next Sunrise target unavailable (schedule ref ${formatPriceUsd6(schedule.referencePriceUsd)})`;

  let detail =
    policyMaxBps > 0 && scheduledStepBps > 0 && scheduledStepBps < policyMaxBps
      ? `Scheduled ${scheduleStepLabel}/Season (max ${maxStepLabel}/Season) over ${schedule.durationSeasons.toString()}-Season schedule. Total converted in Cycle #${state.autoConvertCycleId}: ${formatPdv6(state.totalBdvConverted)} PDV.`
      : `Max step ${maxStepLabel}/Season over ${schedule.durationSeasons.toString()}-Season schedule. Total converted in Cycle #${state.autoConvertCycleId}: ${formatPdv6(state.totalBdvConverted)} PDV.`;

  if (basketTargetPriceWad !== null && allTargetsMet) {
    headline = `AutoConvert is active — current Well prices meet target (${formatPriceWad(basketTargetPriceWad)})`;
    detail = `No conversion is needed at current pool prices. ${formatPdv6(state.totalBdvConverted)} PDV converted so far in Cycle #${state.autoConvertCycleId}.`;
  } else if (hasBasketPlan && plannedTotalValueUsd > 0n) {
    const activeWellCount = planWells.filter((w) => w.lpAmount > 0n).length;
    detail = `Next Sunrise plan: ~${formatUsd6(plannedTotalValueUsd)} across ${activeWellCount} ${activeWellCount === 1 ? "Well" : "Wells"} (${stepPhrase}). Total converted: ${formatPdv6(state.totalBdvConverted)} PDV.`;
  } else if (hasBasketPlan && anySourceExhausted) {
    detail = `Eligible LP inventory above the minimum position floor is currently exhausted. Total converted: ${formatPdv6(state.totalBdvConverted)} PDV.`;
  }

  if (unverifiedFlowGuardWells.length > 0) {
    detail += ` Live mid-Season flow-meter check could not be verified for ${unverifiedFlowGuardWells.length} ${unverifiedFlowGuardWells.length === 1 ? "Well" : "Wells"}.`;
  }

  return {
    ...base,
    phase: "active",
    category: "active",
    tone: "green",
    badgeLabel: "Active",
    shortLabel: "Active",
    headline,
    detail,
    isActive: true,
    isStopped: false,
    isAboutToStart: false,
    isCompleted: false,
  };
}
