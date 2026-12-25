// @vitest-environment jsdom

import AutoConvertStatusPanel from "@/components/AutoConvert/AutoConvertStatusPanel";
import { type AutoConvertSnapshot, deriveAutoConvertStatus } from "@/utils/autoConvertStatus";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import type { Address } from "viem";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const WELL_A: Address = "0x3e111115A82dF6190e36ADf0d552880663A4dBF1";
const USER_A: Address = "0x00000000000000000000000000000000000000aa";
const ZERO: Address = "0x0000000000000000000000000000000000000000";

vi.mock("@/state/useAutoConvertData", () => ({
  useAutoConvertData: () => ({ data: null, history: [], isLoading: false, isError: false }),
}));
vi.mock("@/state/useTokenData", () => ({
  default: () => ({
    lpTokens: [
      {
        address: WELL_A,
        name: "PINTOUSDC LP",
        symbol: "PINTOUSDC",
        decimals: 18,
        logoURI: "",
        isLP: true,
        isWhitelisted: true,
      },
    ],
  }),
}));
vi.mock("wagmi", () => ({
  useAccount: () => ({ address: USER_A }),
  useChainId: () => 8453,
  useConfig: () => ({}),
  useWriteContract: () => ({ writeContractAsync: vi.fn(), data: undefined }),
  useWaitForTransactionReceipt: () => ({ isLoading: false, isSuccess: false, isError: false }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("@/hooks/pinto/useProtocolAddress", () => ({
  useProtocolAddress: () => "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f",
}));
vi.mock("@/components/TooltipSimple", () => ({
  default: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));

function makeSnapshot(overrides: Partial<AutoConvertSnapshot> = {}): AutoConvertSnapshot {
  const base: Omit<AutoConvertSnapshot, "status"> = {
    supported: true,
    blockNumber: 100n,
    timestamp: 1_700_000_000n,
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
      totalBdvConverted: 50_000_000_000n,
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
      outflowAverageUsd: 100_000_000n,
      outflowAllowanceUsd: 1_000_000_000n,
      launchCreditPending: false,
    },
    window: {
      ready: true,
      samples: 24,
      openedAt: 1_699_913_600,
      closedAt: 1_700_000_000,
      netFlowUsd: -2_400_000_000n,
      averageHourlyFlowUsd: -100_000_000n,
    },
    schedule: {
      referenceSeason: 960,
      referencePriceUsd: 960_000n,
      durationSeasons: 1641n,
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
    resetPolicy: {
      configured: true,
      bufferBps: 500,
      cycleResetEnabled: true,
      cycleBufferBps: 500,
    },
    minPositionValueUsd: 10_000_000n,
    minPositionValueConfigured: true,
    outflowMultiplierBps: 30_000,
    pricePolicy: { maxStepBps: 25, minimumFeeBps: 25 },
    basketPlan: {
      targetPriceWad: 975_000_000_000_000_000n,
      wells: [
        {
          well: WELL_A,
          lpAmount: 50n * 10n ** 18n,
          beanAmount: 1_000_000_000n,
          valueUsd: 975_000_000n,
          lossUsd: 0n,
          currentPriceWad: 970_000_000_000_000_000n,
          postPriceWad: 975_000_000_000_000_000n,
          targetAlreadyMet: false,
          sourceExhausted: false,
        },
      ],
    },
    wells: [
      {
        well: WELL_A,
        priority: {
          newestFirst: true,
          pintoRate: 200,
          lpRate: 400,
          minPositionLp: 10n * 10n ** 18n,
          indexedCount: 25n,
          complete: true,
        },
        nextCandidate: {
          available: true,
          account: USER_A,
          well: WELL_A,
          stem: 50n,
          amount: 100n * 10n ** 18n,
          ready: true,
        },
        observation: {
          valid: true,
          season: 1000,
          configVersion: 1,
          timestamp: 1_700_000_000,
          reserve0: 1_000_000_000_000n,
          reserve1: 1_000_000_000_000n,
          twaDeltaB: -10_000_000_000n,
          beanUsdPrice: 970_000n,
        },
        orderedDeposits: {
          enabled: true,
          complete: true,
          count: 25n,
          indexedAmount: 100n,
          depositedAmount: 100n,
        },
        migration: {
          operator: ZERO,
          configured: true,
          verified: true,
        },
        plan: {
          well: WELL_A,
          lpAmount: 50n * 10n ** 18n,
          beanAmount: 1_000_000_000n,
          valueUsd: 975_000_000n,
          lossUsd: 0n,
          currentPriceWad: 970_000_000_000_000_000n,
          postPriceWad: 975_000_000_000_000_000n,
          targetAlreadyMet: false,
          sourceExhausted: false,
        },
        redemptionEnabled: true,
        flowInvalidated: false,
        flowGuardVerified: true,
      },
    ],
    redemption: {
      minGrownStalkPerBdv: 96_000_000n,
      initializedSeason: 900,
      meanScaled: 4_000_000_000_000_000_000_000_000n,
      activeSeasons: 24,
      configuredSeasons: 24,
      lastSeason: 1000,
      warmingUp: false,
    },
    ...overrides,
  };

  return {
    ...base,
    status: deriveAutoConvertStatus({
      currentSeason: base.currentSeason,
      protocolPaused: base.protocolPaused,
      state: base.state,
      flow: base.flow,
      window: base.window,
      schedule: base.schedule,
      limits: base.limits,
      resetPause: base.resetPause,
      outflowMultiplierBps: base.outflowMultiplierBps,
      wells: base.wells,
      basketPlan: base.basketPlan,
      latestFlowTransition: base.latestFlowTransition,
      lastKnownRequiredChillFactor: base.lastKnownRequiredChillFactor,
      latestFlowReset: base.latestFlowReset,
    }),
  };
}

describe("AutoConvertStatusPanel", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("renders Active state, Cycle #, queue alert, and per-Well breakdown in explorer mode", () => {
    const snap = makeSnapshot();
    act(() => {
      root.render(
        <MemoryRouter>
          <AutoConvertStatusPanel variant="explorer" snapshotOverride={snap} />
        </MemoryRouter>,
      );
    });
    expect(container.textContent).toContain("Active");
    expect(container.textContent).toContain("Cycle #1");
    expect(container.textContent).toContain("Your deposit is next in queue");
    expect(container.textContent).toContain("PINTOUSDC LP");
    expect(container.textContent).toContain("Newest First");
    expect(container.textContent).toContain("24 / 24");
    expect(container.textContent).toContain("Qualified");
    expect(container.textContent).toContain("1 day of growth at 4.00 Seeds");
    // The contract's general 16-position limit is larger than the automatic Sunrise batch.
    expect(container.textContent).toContain("Up to 12 positions per Sunrise");
    expect(container.textContent).toContain("Target duration of 1,641 Seasons");
    expect(container.textContent).not.toContain("1641s duration");
    expect(container.textContent).not.toContain("Fee-Free Exit Disabled");
  });

  it("surfaces a warning pill only when a Well has Fee-Free Exit disabled", () => {
    const base = makeSnapshot();
    const disabledWellSnap = makeSnapshot({
      wells: [{ ...base.wells[0], redemptionEnabled: false }],
    });
    act(() => {
      root.render(
        <MemoryRouter>
          <AutoConvertStatusPanel variant="explorer" snapshotOverride={disabledWellSnap} />
        </MemoryRouter>,
      );
    });
    expect(container.textContent).toContain("Fee-Free Exit Disabled");
  });

  it("renders Stopped (Reset Pause), About to Start, and Completed (Minting Resumed) states clearly", () => {
    const base = makeSnapshot();

    const resetPaused = makeSnapshot({
      currentSeason: 1005,
      resetPause: { paused: true, pauseUntilSeason: 1020, durationSunrises: 24, durationConfigured: true },
    });
    act(() => {
      root.render(
        <MemoryRouter>
          <AutoConvertStatusPanel variant="explorer" snapshotOverride={resetPaused} />
        </MemoryRouter>,
      );
    });
    expect(container.textContent).toContain("Stopped — Reset Pause");
    expect(container.textContent).toContain("15 more Seasons");
    expect(container.textContent).toContain("ordinary Sunrise minting");
    // Suppresses hypothetical positive Next Sunrise Plan USD and queue alerts while paused
    expect(container.textContent).not.toContain("~$975.00");
    expect(container.textContent).not.toContain("Your deposit is next in queue");

    const aboutToStart = makeSnapshot({
      state: { ...base.state, totalBdvConverted: 0n, lastUsedObservationSeason: 0 },
      flow: { ...base.flow, counter: { ...base.flow.counter, activated: false, eligibility: 22n } },
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
    });
    act(() => {
      root.render(
        <MemoryRouter>
          <AutoConvertStatusPanel variant="silo" snapshotOverride={aboutToStart} />
        </MemoryRouter>,
      );
    });
    expect(container.textContent).toContain("About to Start");
    expect(container.textContent).toContain("22 / 24");
    expect(container.textContent).not.toContain("Your deposit is next in queue");

    const completed = makeSnapshot({
      flow: { ...base.flow, counter: { ...base.flow.counter, activated: false, eligibility: 0n } },
      schedule: { ...base.schedule, hourlyPriceFactor: 0n },
      latestFlowTransition: { cycleId: 1, season: 1000, status: 7 },
    });
    act(() => {
      root.render(
        <MemoryRouter>
          <AutoConvertStatusPanel variant="silo" snapshotOverride={completed} />
        </MemoryRouter>,
      );
    });
    expect(container.textContent).toContain("Completed — Minting Resumed");
    expect(container.textContent).toContain("50,000 PDV");
    expect(container.textContent).not.toContain("Your deposit is next in queue");
  });

  it("displays preserved Chill Factor and invalid-oracle badge when a Well oracle failed during re-warmup", () => {
    const base = makeSnapshot();
    const invalidWell = {
      ...base.wells[0],
      observation: {
        ...base.wells[0].observation,
        valid: false,
        season: 18125,
      },
    };
    const rewarming = makeSnapshot({
      currentSeason: 18125,
      flow: {
        ...base.flow,
        counter: { ...base.flow.counter, initialized: true, activated: false, eligibility: 287n },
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
      wells: [invalidWell],
      lastKnownRequiredChillFactor: 288n,
    });

    act(() => {
      root.render(
        <MemoryRouter>
          <AutoConvertStatusPanel variant="explorer" snapshotOverride={rewarming} />
        </MemoryRouter>,
      );
    });

    expect(container.textContent).toContain("Re-warming Up");
    expect(container.textContent).toContain("287 / 288");
    expect(container.textContent).not.toContain("Initializing");
    expect(container.textContent).toContain("Preserved · target refreshes next Sunrise");
    expect(container.textContent).toContain("Awaiting valid Sunrise");
    expect(container.textContent).toContain("Snapshot Skipped (S18125)");
  });

  it("shows the Advance Queue button next to Active only when a Well needs priority scanning", () => {
    const base = makeSnapshot();

    // When ready=true, Advance Queue button must NOT appear
    act(() => {
      root.render(
        <MemoryRouter>
          <AutoConvertStatusPanel variant="silo" snapshotOverride={base} />
        </MemoryRouter>,
      );
    });
    expect(container.querySelector("[data-testid='advance-autoconvert-queue-button']")).toBeNull();

    // When ready=false and nextNode!=0x0, Advance Queue button MUST appear next to Active
    const needsScan = makeSnapshot({
      wells: [
        {
          ...base.wells[0],
          nextCandidate: {
            available: true,
            account: ZERO,
            well: WELL_A,
            stem: 0n,
            amount: 0n,
            ready: false,
            nextNode: "0x0000000000000000000000000000000000000000000000000000000000000001",
          },
        },
      ],
    });
    act(() => {
      root.render(
        <MemoryRouter>
          <AutoConvertStatusPanel variant="silo" snapshotOverride={needsScan} />
        </MemoryRouter>,
      );
    });
    const btn = container.querySelector("[data-testid='advance-autoconvert-queue-button']");
    expect(btn).not.toBeNull();
    expect(btn?.textContent).toContain("Advance Queue");
    expect(btn?.className).toContain("pinto-orbit-pill");
  });
});
