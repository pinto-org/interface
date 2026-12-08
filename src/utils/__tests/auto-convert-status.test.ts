import {
  type AutoConvertWellSnapshot,
  type DeriveAutoConvertStatusInput,
  deriveAutoConvertStatus,
} from "@/utils/autoConvertStatus";
import type { Address } from "viem";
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
      wells: [well.plan!],
    },
    ...overrides,
  };
}

describe("deriveAutoConvertStatus", () => {
  it("classifies active converting state with planned USD and target price", () => {
    const status = deriveAutoConvertStatus(makeInput());
    expect(status.phase).toBe("active");
    expect(status.isActive).toBe(true);
    expect(status.isStopped).toBe(false);
    expect(status.badgeLabel).toBe("Active");
    expect(status.headline).toContain("$0.9724");
    expect(status.detail).toContain("$2,450.00");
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

  it("detects audit #95 live Well flow-meter invalidation as fail-closed Outflow Pause immediately", () => {
    const base = makeInput();
    const status = deriveAutoConvertStatus({
      ...base,
      wells: [makeWell({ flowInvalidated: true })],
    });
    expect(status.phase).toBe("outflow_paused");
    expect(status.anyWellFlowInvalidated).toBe(true);
    expect(status.isStopped).toBe(true);
    expect(status.headline).toContain("flow-meter guard");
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
      window: { ready: false, samples: 12, openedAt: 1_699_956_800, closedAt: 1_700_000_000, netFlowUsd: 0n, averageHourlyFlowUsd: 0n },
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
    });
    expect(warmingUp.phase).toBe("warming_up");
    expect(warmingUp.isAboutToStart).toBe(true);
    expect(warmingUp.windowElapsedHours).toBe(12);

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

  it("classifies completed peg-recovery cycle both from CycleCompleted event and state inference", () => {
    const base = makeInput();
    const completed = deriveAutoConvertStatus({
      ...base,
      flow: {
        ...base.flow,
        counter: { ...base.flow.counter, activated: false, eligibility: 0n },
      },
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
      latestFlowStatus: 7,
    });
    expect(completed.phase).toBe("completed");
    expect(completed.isCompleted).toBe(true);
    expect(completed.badgeLabel).toBe("Completed — Peg Restored");
    expect(completed.detail).toContain("125,000 PDV");
  });
});
