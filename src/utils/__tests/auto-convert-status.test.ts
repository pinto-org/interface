import { autoConvertABI } from "@/constants/abi/autoConvertABI";
import { classifyAutoConvertHistoryRow } from "@/pages/explorer/AutoConvertExplorer";
import { decodeAutoConvertHistoryLogs, reduceAutoConvertHistoryEntries } from "@/state/useAutoConvertData";
import {
  type AutoConvertWellSnapshot,
  type DeriveAutoConvertStatusInput,
  deriveAutoConvertStatus,
  formatBps,
  formatElapsedDurationSec,
  formatFeeFreeExitThreshold,
  formatGrownStalkPerBdv,
  formatPdv6,
  getAutoConvertReasonLabel,
  getWellsNeedingPriorityAdvance,
  wellNeedsPriorityAdvance,
} from "@/utils/autoConvertStatus";
import { type Address, type Log, encodeAbiParameters, encodeEventTopics, zeroHash } from "viem";
import { describe, expect, it } from "vitest";

const WELL_A: Address = "0x3e111115A82dF6190e36ADf0d552880663A4dBF1";
const USER_A: Address = "0x00000000000000000000000000000000000000aa";
const ZERO: Address = "0x0000000000000000000000000000000000000000";

function makeWell(overrides: Partial<AutoConvertWellSnapshot> = {}): AutoConvertWellSnapshot {
  return {
    well: WELL_A,
    priority: {
      newestFirst: true,
      pintoRate: 200,
      lpRate: 400,
      minPositionLp: 10n * 10n ** 18n,
      indexedCount: 42n,
      complete: true,
    },
    nextCandidate: {
      available: true,
      account: USER_A,
      well: WELL_A,
      stem: 100n,
      amount: 50n * 10n ** 18n,
      ready: true,
    },
    observation: {
      valid: true,
      season: 1000,
      configVersion: 1,
      timestamp: 1_700_000_000,
      reserve0: 1_000_000_000_000n,
      reserve1: 1_000_000_000_000n,
      twaDeltaB: -50_000_000_000n,
      beanUsdPrice: 970_000n,
    },
    orderedDeposits: {
      enabled: true,
      complete: true,
      count: 42n,
      indexedAmount: 1000n,
      depositedAmount: 1000n,
    },
    migration: {
      operator: ZERO,
      configured: true,
      verified: true,
    },
    plan: {
      well: WELL_A,
      lpAmount: 50n * 10n ** 18n,
      beanAmount: 2_500_000_000n,
      valueUsd: 2_450_000_000n,
      lossUsd: 0n,
      currentPriceWad: 970_000_000_000_000_000n,
      postPriceWad: 972_425_000_000_000_000n,
      targetAlreadyMet: false,
      sourceExhausted: false,
    },
    redemptionEnabled: true,
    flowInvalidated: false,
    flowGuardVerified: true,
    ...overrides,
  };
}

function makeInput(overrides: Partial<DeriveAutoConvertStatusInput> = {}): DeriveAutoConvertStatusInput {
  const well = makeWell();
  return {
    currentSeason: 1000,
    protocolPaused: false,
    state: {
      configured: true,
      active: true,
      paused: false,
      autoConvertCycleId: 1,
      configVersion: 1,
      activationSeason: 900,
      lastUsedObservationSeason: 999,
      totalBdvConverted: 125_000_000_000n,
      wells: [WELL_A],
    },
    flow: {
      enabled: true,
      priceAggregation: 1,
      counter: {
        eligibility: 24n,
        lastConsumedSeason: 1000n,
        lastClosedAt: 1_700_000_000,
        initialized: true,
        activated: true,
      },
      opening: {
        valid: true,
        season: 1000,
        configVersion: 1,
        timestamp: 1_700_000_000,
        pintoPriceUsd: 970_000n,
        wells: [],
      },
      values: {
        status: 1,
        liquidityUsd: 10_000_000_000_000n,
        supplyUsd: 10_000_000_000_000n,
        minimumUsd: 100_000_000n,
        allowanceUsd: 1_000_000_000n,
      },
      pintoSupply: 10_000_000_000_000n,
      unharvestablePods: 5_000_000_000_000n,
      requiredChillFactor: 24n,
      outflowPaused: false,
      outflowMeasurementValid: true,
      outflowObservedAt: 1_700_000_000,
      outflowAverageUsd: 200_000_000n,
      outflowAllowanceUsd: 1_000_000_000n,
      launchCreditPending: false,
    },
    window: {
      ready: true,
      samples: 24,
      openedAt: 1_699_913_600,
      closedAt: 1_700_000_000,
      netFlowUsd: -4_800_000_000n,
      averageHourlyFlowUsd: -200_000_000n,
    },
    schedule: {
      referenceSeason: 950,
      referencePriceUsd: 950_000n,
      durationSeasons: 360n,
      hourlyPriceFactor: 1_002_500_000_000_000_000n,
    },
    limits: {
      maxWells: 5,
      maxPositions: 16,
      maxPositionsPerWell: 16,
      maxPriceImpactBps: 25,
      observationIntervalTolerance: 900,
      maxObservationAge: 4500,
      hourlyPriceFactor: 1_002_500_000_000_000_000n,
    },
    resetPause: {
      paused: false,
      pauseUntilSeason: 0,
      durationSunrises: 24,
      durationConfigured: true,
    },
    outflowMultiplierBps: 30_000,
    wells: [well],
    basketPlan: {
      targetPriceWad: 972_425_000_000_000_000n,
      wells: well.plan ? [well.plan] : [],
    },
    ...overrides,
  };
}

describe("deriveAutoConvertStatus", () => {
  it("formats Grown Stalk/PDV threshold using 1e10 precision (16-dec Stalk / 6-dec PDV) and labels reason 13 accurately", () => {
    expect(formatGrownStalkPerBdv(10_000_000_000n)).toBe("1.0000");
    expect(formatGrownStalkPerBdv(2_500_000_000n)).toBe("0.2500");
    expect(
      formatFeeFreeExitThreshold({
        minGrownStalkPerBdv: 118_720_200n,
        initializedSeason: 17186,
        meanScaled: 4_946_674_985_384_638_027_191_886n,
        activeSeasons: 24,
        configuredSeasons: 24,
        lastSeason: 17306,
        warmingUp: false,
      }),
    ).toBe("1 day of growth at 4.95 Seeds");
    expect(
      formatFeeFreeExitThreshold({
        minGrownStalkPerBdv: 41_160_000n,
        initializedSeason: 17186,
        meanScaled: 3_430_000_000_000_000_000_000_000n,
        activeSeasons: 12,
        configuredSeasons: 12,
        lastSeason: 17306,
        warmingUp: false,
      }),
    ).toBe("12 Seasons of growth at 3.43 Seeds");
    expect(getAutoConvertReasonLabel(13)).toBe("Execution Gas Window Unavailable");
  });

  it("classifies active converting state with planned USD and target price, and distinguishes missing basketPlan", () => {
    const status = deriveAutoConvertStatus(makeInput());
    expect(status.phase).toBe("active");
    expect(status.isActive).toBe(true);
    expect(status.isStopped).toBe(false);
    expect(status.badgeLabel).toBe("Active");
    expect(status.headline).toContain("$0.9724");
    expect(status.detail).toContain("$2,450.00");

    const noPlan = deriveAutoConvertStatus(makeInput({ basketPlan: undefined }));
    expect(noPlan.phase).toBe("active");
    expect(noPlan.headline).toContain("target unavailable");
    expect(noPlan.headline).toContain("schedule ref $0.9500");
  });

  it("classifies all stopped states: ended, protocol paused, governance paused, reset paused, outflow paused", () => {
    const base = makeInput();

    const ended = deriveAutoConvertStatus({
      ...base,
      state: { ...base.state, active: false, activationSeason: 900 },
    });
    expect(ended.phase).toBe("ended");
    expect(ended.isStopped).toBe(true);
    expect(ended.badgeLabel).toContain("Ended");

    const protocolPaused = deriveAutoConvertStatus({ ...base, protocolPaused: true });
    expect(protocolPaused.phase).toBe("protocol_paused");
    expect(protocolPaused.isStopped).toBe(true);

    const govPaused = deriveAutoConvertStatus({
      ...base,
      state: { ...base.state, paused: true },
    });
    expect(govPaused.phase).toBe("governance_paused");
    expect(govPaused.isStopped).toBe(true);

    const resetPaused = deriveAutoConvertStatus({
      ...base,
      currentSeason: 1005,
      resetPause: { paused: true, pauseUntilSeason: 1024, durationSunrises: 24, durationConfigured: true },
    });
    expect(resetPaused.phase).toBe("reset_paused");
    expect(resetPaused.isStopped).toBe(true);
    expect(resetPaused.remainingResetPauseSeasons).toBe(19);
    expect(resetPaused.headline).toContain("19 more Seasons");

    const outflowPaused = deriveAutoConvertStatus({
      ...base,
      flow: { ...base.flow, outflowPaused: true, outflowAverageUsd: 4_000_000_000n },
    });
    expect(outflowPaused.phase).toBe("outflow_paused");
    expect(outflowPaused.isStopped).toBe(true);
    expect(outflowPaused.outflowPauseThresholdUsd).toBe(3_000_000_000n);
  });

  it("detects audit #95 live Well flow-meter invalidation and flags unverified flow guards", () => {
    const base = makeInput();
    const status = deriveAutoConvertStatus({
      ...base,
      wells: [makeWell({ flowInvalidated: true, flowGuardVerified: true })],
    });
    expect(status.phase).toBe("outflow_paused");
    expect(status.anyWellFlowInvalidated).toBe(true);
    expect(status.isStopped).toBe(true);
    expect(status.headline).toContain("flow-meter guard");

    const unverified = deriveAutoConvertStatus({
      ...base,
      wells: [makeWell({ flowInvalidated: false, flowGuardVerified: false })],
    });
    expect(unverified.unverifiedFlowGuardWells).toEqual([WELL_A]);
    expect(unverified.detail).toContain("flow-meter check could not be verified");
  });

  it("enforces Solidity _skipReason priority: ResetPause before OutflowPause before Qualification", () => {
    const base = makeInput();
    const status = deriveAutoConvertStatus({
      ...base,
      resetPause: { paused: true, pauseUntilSeason: 1010, durationSunrises: 24, durationConfigured: true },
      flow: {
        ...base.flow,
        outflowPaused: true,
        counter: { ...base.flow.counter, activated: false, eligibility: 20n },
      },
    });
    expect(status.phase).toBe("reset_paused");
  });

  it("classifies warming up, qualifying, about to start, and qualified awaiting schedule", () => {
    const base = makeInput();

    const warmingUp = deriveAutoConvertStatus({
      ...base,
      state: { ...base.state, totalBdvConverted: 0n, lastUsedObservationSeason: 0 },
      flow: {
        ...base.flow,
        counter: { ...base.flow.counter, activated: false, eligibility: 0n },
      },
      window: {
        ready: false,
        samples: 12,
        openedAt: 1_699_956_800,
        closedAt: 1_700_000_000,
        netFlowUsd: 0n,
        averageHourlyFlowUsd: 0n,
      },
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
    });
    expect(warmingUp.phase).toBe("warming_up");
    expect(warmingUp.isAboutToStart).toBe(true);
    expect(warmingUp.windowElapsedHours).toBe(12);
    expect(warmingUp.headline).toContain("(12h / 24h)");
    expect(warmingUp.headline).not.toContain("12.0h");
    expect(warmingUp.detail).toContain("12h / 24h elapsed");
    expect(formatBps(500)).toBe("5%");
    expect(formatBps(25)).toBe("0.25%");
    expect(formatBps(150)).toBe("1.5%");
    expect(formatPdv6(0n)).toBe("0");
    expect(formatPdv6(12_500_000n)).toBe("12.5");
    expect(formatPdv6(12_340_000n)).toBe("12.34");

    const qualifying = deriveAutoConvertStatus({
      ...base,
      state: { ...base.state, totalBdvConverted: 0n, lastUsedObservationSeason: 0 },
      flow: {
        ...base.flow,
        requiredChillFactor: 48n,
        counter: { ...base.flow.counter, activated: false, eligibility: 10n },
      },
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
    });
    expect(qualifying.phase).toBe("qualifying");
    expect(qualifying.isAboutToStart).toBe(true);
    expect(qualifying.remainingChillFactor).toBe(38n);

    const aboutToStart = deriveAutoConvertStatus({
      ...base,
      state: { ...base.state, totalBdvConverted: 0n, lastUsedObservationSeason: 0 },
      flow: {
        ...base.flow,
        requiredChillFactor: 24n,
        counter: { ...base.flow.counter, activated: false, eligibility: 22n },
      },
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
    });
    expect(aboutToStart.phase).toBe("about_to_start");
    expect(aboutToStart.badgeLabel).toBe("About to Start");
    expect(aboutToStart.remainingChillFactor).toBe(2n);

    const qualifiedNoSchedule = deriveAutoConvertStatus({
      ...base,
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
    });
    expect(qualifiedNoSchedule.phase).toBe("about_to_start");
    expect(qualifiedNoSchedule.badgeLabel).toContain("Qualified");
  });

  it("ties peg completion strictly to a current-cycle CycleCompleted (status 7) observation", () => {
    const base = makeInput();

    const completed = deriveAutoConvertStatus({
      ...base,
      flow: {
        ...base.flow,
        counter: { ...base.flow.counter, activated: false, eligibility: 0n },
      },
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
      latestFlowTransition: { cycleId: 1, season: 1000, status: 7 },
    });
    expect(completed.phase).toBe("completed");
    expect(completed.isCompleted).toBe(true);
    expect(completed.badgeLabel).toBe("Completed — Minting Resumed");
    expect(completed.detail).toContain("125,000 PDV");

    // Adverse ExcessiveOutflow (status 4) at eligibility 0 with prior converted PDV must NOT be called Completed
    const adverseZero = deriveAutoConvertStatus({
      ...base,
      flow: {
        ...base.flow,
        counter: { ...base.flow.counter, activated: false, eligibility: 0n },
      },
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
      latestFlowTransition: { cycleId: 1, season: 1000, status: 4 },
    });
    expect(adverseZero.phase).toBe("qualifying");
    expect(adverseZero.isCompleted).toBe(false);

    // CycleCompleted from a prior cycleId must NOT mark Cycle #2 as Completed
    const staleCycle = deriveAutoConvertStatus({
      ...base,
      state: { ...base.state, autoConvertCycleId: 2 },
      flow: {
        ...base.flow,
        counter: { ...base.flow.counter, activated: false, eligibility: 0n },
      },
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
      latestFlowTransition: { cycleId: 1, season: 999, status: 7 },
    });
    expect(staleCycle.phase).toBe("qualifying");
  });

  it("distinguishes the cycle scheduled step (e.g. 0.24%) from the protocol policy max step cap (0.25%)", () => {
    const base = makeInput();
    const belowCap = deriveAutoConvertStatus({
      ...base,
      schedule: { ...base.schedule, hourlyPriceFactor: 1_002_380_902_822_006_087n },
      limits: { ...base.limits, maxPriceImpactBps: 24, hourlyPriceFactor: 1_002_380_902_822_006_087n },
      pricePolicy: { maxStepBps: 25, minimumFeeBps: 25 },
    });
    expect(belowCap.detail).toContain("schedule 0.24%/Season, max 0.25%/Season");
    expect(belowCap.detail).not.toContain("max step 0.24%");

    const atCap = deriveAutoConvertStatus({
      ...base,
      schedule: { ...base.schedule, hourlyPriceFactor: 1_002_500_000_000_000_000n },
      limits: { ...base.limits, maxPriceImpactBps: 25, hourlyPriceFactor: 1_002_500_000_000_000_000n },
      pricePolicy: { maxStepBps: 25, minimumFeeBps: 25 },
    });
    expect(atCap.detail).toContain("max step 0.25%/Season");
  });
});

describe("AutoConvert history decoding and classification", () => {
  it("decodes ABI-exact AutoConvertFlowState, ScheduleStarted, Activated, and tx-correlated lifecycle logs", () => {
    const tx1 = "0x1111111111111111111111111111111111111111111111111111111111111111" as const;
    const requireEvent = (name: string) => {
      const ev = autoConvertABI.find((e) => e.type === "event" && e.name === name);
      if (!ev || ev.type !== "event") throw new Error(`Missing event ${name} in autoConvertABI`);
      return ev;
    };
    const flowEv = requireEvent("AutoConvertFlowState");
    const schedEv = requireEvent("AutoConvertScheduleStarted");
    const actEv = requireEvent("AutoConvertActivated");
    const clearedEv = requireEvent("AutoConvertResetPauseClearedByCompletion");

    const flowLog = {
      address: ZERO,
      blockNumber: 100n,
      logIndex: 1,
      transactionHash: tx1,
      topics: encodeEventTopics({
        abi: [flowEv],
        eventName: "AutoConvertFlowState",
        args: { autoConvertCycleId: 1, season: 500 },
      }),
      data: encodeAbiParameters(flowEv.inputs.filter((i) => !i.indexed) as any, [
        1,
        0,
        {
          requiredChillFactor: 24n,
          chillFactor: 22n,
          qualified: false,
          measurementValid: true,
          outflowPaused: false,
          liquidityUsd: 5_000_000_000_000n,
          supplyUsd: 6_000_000_000_000n,
          observationProcessed: true,
          status: 3,
          observationAllowanceUsd: 1_500_000_000n,
          adverseUsd: 250_000_000n,
          openingValid: true,
          pintoPriceUsd: 985_000n,
          openingAllowanceUsd: 1_600_000_000n,
        },
      ]),
    } as unknown as Log;

    const schedLog = {
      address: ZERO,
      blockNumber: 101n,
      logIndex: 0,
      transactionHash: "0x2222222222222222222222222222222222222222222222222222222222222222",
      topics: encodeEventTopics({
        abi: [schedEv],
        eventName: "AutoConvertScheduleStarted",
        args: { autoConvertCycleId: 1, season: 501 },
      }),
      data: encodeAbiParameters(schedEv.inputs.filter((i) => !i.indexed) as any, [
        980_000n,
        360n,
        1_002_500_000_000_000_000n,
      ]),
    } as unknown as Log;

    const actLog = {
      address: ZERO,
      blockNumber: 99n,
      logIndex: 0,
      transactionHash: "0x3333333333333333333333333333333333333333333333333333333333333333",
      topics: encodeEventTopics({
        abi: [actEv],
        eventName: "AutoConvertActivated",
        args: { autoConvertCycleId: 1, activationSeason: 499 },
      }),
      data: "0x",
    } as unknown as Log;

    const clearedLog = {
      address: ZERO,
      blockNumber: 100n,
      logIndex: 2,
      transactionHash: tx1,
      topics: encodeEventTopics({
        abi: [clearedEv],
        eventName: "AutoConvertResetPauseClearedByCompletion",
        args: { autoConvertCycleId: 1 },
      }),
      data: encodeAbiParameters(clearedEv.inputs.filter((i) => !i.indexed) as any, [524]),
    } as unknown as Log;

    const decoded = decodeAutoConvertHistoryLogs([flowLog, schedLog, actLog, clearedLog]);
    const s499 = decoded.rows.find((r) => r.season === 499);
    const s500 = decoded.rows.find((r) => r.season === 500);
    const s501 = decoded.rows.find((r) => r.season === 501);

    expect(s499?.eventLabel).toBe("Activated");
    expect(s500?.chillFactor).toBe(22n);
    expect(s500?.requiredChillFactor).toBe(24n);
    expect(s500?.qualified).toBe(false);
    expect(s500?.adverseUsd).toBe(250_000_000n);
    expect(s500?.allowanceUsd).toBe(1_500_000_000n);
    expect(s500?.pintoPriceUsd).toBe(985_000n);
    expect(s500?.eventLabel).toBe("Minting Resumed (Pause Cleared)");
    expect(s501?.eventLabel).toBe("Schedule Started");
    expect(decoded.latestFlowTransition).toEqual({ cycleId: 1, season: 500, status: 3 });
  });

  it("keeps Inactive and failed decisions out of the qualifying filter", () => {
    expect(classifyAutoConvertHistoryRow({ season: 1, blockNumber: 1n, bdvConverted: 0n, outcome: 0, reason: 1 })).toBe(
      "stopped",
    );
    expect(
      classifyAutoConvertHistoryRow({ season: 2, blockNumber: 2n, bdvConverted: 0n, outcome: 2, reason: 12 }),
    ).toBe("other");
    expect(classifyAutoConvertHistoryRow({ season: 3, blockNumber: 3n, bdvConverted: 0n, outcome: 0, reason: 6 })).toBe(
      "qualifying",
    );
  });

  it("explains preserved Chill Factor when flow window resets due to invalid Well oracle or late Sunrise", () => {
    const base = makeInput();

    // Case 1: Live Season 18125 state — invalid Well oracle cleared opening + requiredChillFactor = 0, eligibility = 287
    const invalidOracleWell = makeWell({
      well: WELL_A,
      observation: {
        valid: false,
        season: 18125,
        configVersion: 1,
        timestamp: 1797364861,
        reserve0: 0n,
        reserve1: 0n,
        twaDeltaB: 0n,
        beanUsdPrice: 0n,
      },
    });
    const resetStatus = deriveAutoConvertStatus({
      ...base,
      currentSeason: 18125,
      flow: {
        ...base.flow,
        counter: {
          ...base.flow.counter,
          initialized: true,
          activated: false,
          eligibility: 287n,
          lastConsumedSeason: 18125n,
        },
        opening: { ...base.flow.opening, valid: false, season: 0, pintoPriceUsd: 0n },
        requiredChillFactor: 0n,
      },
      window: {
        ready: false,
        samples: 0,
        openedAt: 0,
        closedAt: 0,
        netFlowUsd: 0n,
        averageHourlyFlowUsd: 0n,
      },
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
      wells: [invalidOracleWell],
      lastKnownRequiredChillFactor: 288n,
    });

    expect(resetStatus.phase).toBe("warming_up");
    expect(resetStatus.badgeLabel).toBe("Re-warming Up");
    expect(resetStatus.isRefillingAfterReset).toBe(true);
    expect(resetStatus.effectiveRequiredChillFactor).toBe(288n);
    expect(resetStatus.invalidObservationWells).toEqual([WELL_A]);
    expect(resetStatus.headline).toContain("flow window reset (0h / 24h)");
    expect(resetStatus.headline).toContain("Chill Factor preserved at 287 / 288");
    expect(resetStatus.detail).toContain("Season 18125 skipped an opening snapshot");
    expect(resetStatus.detail).toContain("automatically re-establish the baseline next Season");

    // Case 2: Refilling state after late Sunrise (4506s = 1h 15m 6s, 6s over 75m limit)
    const refillingStatus = deriveAutoConvertStatus({
      ...base,
      currentSeason: 18129,
      flow: {
        ...base.flow,
        counter: {
          ...base.flow.counter,
          initialized: true,
          activated: false,
          eligibility: 287n,
          lastConsumedSeason: 18129n,
        },
        opening: { ...base.flow.opening, valid: true, season: 18129 },
        requiredChillFactor: 288n,
      },
      window: {
        ready: false,
        samples: 3,
        openedAt: 1000,
        closedAt: 1000 + 3 * 3600,
        netFlowUsd: 0n,
        averageHourlyFlowUsd: 0n,
      },
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
      latestFlowReset: {
        cycleId: 1,
        season: 18124,
        kind: "sunrise_interval",
        oracleLookbackSec: 4506,
      },
    });

    expect(refillingStatus.badgeLabel).toBe("Re-warming Up");
    expect(refillingStatus.headline).toBe(
      "AutoConvert flow window refilling (3h / 24h) — Chill Factor preserved at 287 / 288",
    );
    expect(refillingStatus.detail).toContain("1h 15m 6s");
    expect(refillingStatus.detail).toContain("6s over the 75m limit");
    expect(refillingStatus.detail).toContain("The Chill Factor (287 / 288) is preserved");
  });

  it("merges AutoConvertWellOracle events onto cycle rows and tracks lastKnownRequiredChillFactor and latestFlowReset", () => {
    expect(formatElapsedDurationSec(4506)).toBe("1h 15m 6s");
    expect(formatElapsedDurationSec(6)).toBe("6s");

    const reduced = reduceAutoConvertHistoryEntries([
      {
        eventName: "AutoConvertWellOracle",
        blockNumber: 100n,
        logIndex: 0,
        args: {
          season: 18124,
          well: WELL_A,
          valid: true,
          details: { reason: 0, lookback: 4506n },
        },
      },
      {
        eventName: "AutoConvertFlowState",
        blockNumber: 100n,
        logIndex: 1,
        args: {
          autoConvertCycleId: 1,
          season: 18124,
          phase: 0,
          state: {
            requiredChillFactor: 288n,
            chillFactor: 287n,
            qualified: false,
            measurementValid: false,
            outflowPaused: false,
            observationProcessed: true,
            status: 1,
            observationAllowanceUsd: 0n,
            adverseUsd: 0n,
            openingValid: false,
            pintoPriceUsd: 0n,
            openingAllowanceUsd: 0n,
          },
        },
      },
      {
        eventName: "AutoConvertWellOracle",
        blockNumber: 200n,
        logIndex: 0,
        args: {
          season: 18125,
          well: WELL_A,
          valid: false,
          details: { reason: 5, lookback: 0n },
        },
      },
      {
        eventName: "AutoConvertFlowState",
        blockNumber: 200n,
        logIndex: 1,
        args: {
          autoConvertCycleId: 1,
          season: 18125,
          phase: 0,
          state: {
            requiredChillFactor: 0n,
            chillFactor: 287n,
            qualified: false,
            measurementValid: false,
            outflowPaused: false,
            observationProcessed: true,
            status: 1,
            observationAllowanceUsd: 0n,
            adverseUsd: 0n,
            openingValid: false,
            pintoPriceUsd: 0n,
            openingAllowanceUsd: 0n,
          },
        },
      },
      // Subsequent normal ~1h refilling Season (18126) must NOT overwrite Season 18125's specific root cause
      {
        eventName: "AutoConvertWellOracle",
        blockNumber: 300n,
        logIndex: 0,
        args: {
          season: 18126,
          well: WELL_A,
          valid: true,
          details: { reason: 0, lookback: 3600n },
        },
      },
      {
        eventName: "AutoConvertFlowState",
        blockNumber: 300n,
        logIndex: 1,
        args: {
          autoConvertCycleId: 1,
          season: 18126,
          phase: 0,
          state: {
            requiredChillFactor: 288n,
            chillFactor: 287n,
            qualified: false,
            measurementValid: false,
            outflowPaused: false,
            observationProcessed: true,
            status: 1,
            observationAllowanceUsd: 0n,
            adverseUsd: 0n,
            openingValid: false,
            pintoPriceUsd: 0n,
            openingAllowanceUsd: 0n,
          },
        },
      },
    ]);

    // Must not create duplicate cycle-0 rows for AutoConvertWellOracle events
    expect(reduced.rows).toHaveLength(3);
    const s18124 = reduced.rows.find((r) => r.season === 18124);
    const s18125 = reduced.rows.find((r) => r.season === 18125);
    expect(s18124?.oracleLookbackSec).toBe(4506);
    expect(s18125?.invalidOracleWells).toEqual([{ well: WELL_A, reason: 5 }]);
    expect(reduced.lastKnownRequiredChillFactor).toBe(288n);
    expect(reduced.latestFlowReset).toEqual({
      cycleId: 1,
      season: 18125,
      kind: "well_oracle",
      oracleLookbackSec: undefined,
      invalidWells: [{ well: WELL_A, reason: 5 }],
    });
  });

  it("identifies active Wells needing advanceAutoConvertPriority strictly when ready=false and nextNode!=0x0", () => {
    const nonZeroNode = "0x0000000000000000000000000000000000000000000000000000000000000001" as const;

    const readyWell = makeWell({
      nextCandidate: {
        available: true,
        account: USER_A,
        well: WELL_A,
        stem: 1n,
        amount: 100n,
        ready: true,
        nextNode: nonZeroNode,
      },
    });
    expect(wellNeedsPriorityAdvance(readyWell, true)).toBe(false);

    const needsScanWell = makeWell({
      nextCandidate: {
        available: true,
        account: ZERO,
        well: WELL_A,
        stem: 0n,
        amount: 0n,
        ready: false,
        nextNode: nonZeroNode,
      },
    });
    expect(wellNeedsPriorityAdvance(needsScanWell, true)).toBe(true);
    expect(wellNeedsPriorityAdvance(needsScanWell, false)).toBe(false);

    // Exhausted / unquoted positionFloor (nextNode === zeroHash) must NOT prompt users to advance
    const noNextNodeWell = makeWell({
      nextCandidate: {
        ...needsScanWell.nextCandidate,
        nextNode: zeroHash,
      },
    });
    expect(wellNeedsPriorityAdvance(noNextNodeWell, true)).toBe(false);

    // Invalidated flow meter or zero minPositionLp must NOT prompt users to advance
    expect(wellNeedsPriorityAdvance({ ...needsScanWell, flowInvalidated: true }, true)).toBe(false);
    expect(
      wellNeedsPriorityAdvance({ ...needsScanWell, priority: { ...needsScanWell.priority, minPositionLp: 0n } }, true),
    ).toBe(false);

    const activeStatus = deriveAutoConvertStatus(makeInput());
    expect(getWellsNeedingPriorityAdvance({ wells: [readyWell, needsScanWell], status: activeStatus })).toEqual([
      needsScanWell,
    ]);
  });
});
