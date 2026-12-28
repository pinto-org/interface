// @vitest-environment jsdom

import { TokenValue } from "@/classes/TokenValue";
import { Plow } from "@/components/Tractor/Plow";
import { diamondABI } from "@/constants/abi/diamondABI";
import type { TractorRequisitionEvent } from "@/lib/Tractor/core";
import type { SowBlueprintData } from "@/lib/Tractor/sowOrder/tractor-sow-types";
import { FarmFromMode } from "@/utils/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { type Address, encodeFunctionData, maxUint256 } from "viem";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const LEGACY_SOW = "0xbb0a41927895F8ca2b4ECCc659ba158735fCF28B" as Address;
const RETIRED_SOW = "0xEAa2412af3E79Ab1f26D0D633755BA975292D7D9" as Address;
const RELEASE_SOW = "0x0d5ce2b3bC4518a3bB1d87bf082Ea2e9Cb836b99" as Address;
const HASH_FULFILLED_MAX = "0x1111111111111111111111111111111111111111111111111111111111111111" as const;
const HASH_FULFILLED_DUST = "0x2222222222222222222222222222222222222222222222222222222222222222" as const;
const HASH_ACTIVE_RELEASE = "0x3333333333333333333333333333333333333333333333333333333333333333" as const;
const HASH_NEW_ACTIVE = "0x4444444444444444444444444444444444444444444444444444444444444444" as const;

const fixture = vi.hoisted(() => ({
  chainId: 8453,
  loadingTemperature: false,
  currentTemperature: 6000,
  hasPublicClient: true,
  requisitionsFetching: false,
  orders: [] as TractorRequisitionEvent<SowBlueprintData>[],
  multicall: vi.fn(),
  call: vi.fn(),
  simulateContract: vi.fn(),
  estimateContractGas: vi.fn(),
  refetchRequisitions: vi.fn(),
  txSuccessCallback: undefined as ((receipt: { logs: unknown[] }) => void) | undefined,
  writeWithEstimateGas: vi.fn(),
}));

vi.mock("wagmi", () => ({
  useAccount: () => ({ address: "0x0000000000000000000000000000000000000099" }),
  useChainId: () => fixture.chainId,
  usePublicClient: () =>
    fixture.hasPublicClient
      ? {
          multicall: (...args: unknown[]) => fixture.multicall(...args),
          call: (...args: unknown[]) => fixture.call(...args),
          simulateContract: (...args: unknown[]) => fixture.simulateContract(...args),
          estimateContractGas: (...args: unknown[]) => fixture.estimateContractGas(...args),
        }
      : undefined,
}));

vi.mock("@/hooks/pinto/useProtocolAddress", () => ({
  useProtocolAddress: () => "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f",
}));

vi.mock("@/hooks/useGasPrice", () => ({
  useGasPrice: () => ({ data: 1_000_000n }),
}));

vi.mock("@/hooks/useTransaction", () => ({
  default: (opts: { successCallback?: (receipt: { logs: unknown[] }) => void }) => {
    fixture.txSuccessCallback = opts.successCallback;
    return { writeWithEstimateGas: fixture.writeWithEstimateGas, setSubmitting: vi.fn() };
  },
}));

vi.mock("@/hooks/display/useDelayedLoading", () => ({
  default: (_delay: number, initial: boolean) => {
    const [loading, setLoading] = React.useState(initial);
    return { loading, setLoading };
  },
}));

vi.mock("@/hooks/useContinuousMorningTime", () => ({
  useScaledTemperature: () => ({
    scaled: TokenValue.fromHuman(fixture.currentTemperature, 6),
    isLoading: fixture.loadingTemperature,
  }),
}));

vi.mock("@/state/tractor/useTractorPublishedRequisitions", () => ({
  default: () => ({
    isLoading: false,
    isFetching: fixture.requisitionsFetching,
    data: { sowBlueprintv0: fixture.orders },
    refetch: fixture.refetchRequisitions,
  }),
}));

vi.mock("@/state/usePriceData", () => ({
  usePriceData: () => ({ tokenPrices: new Map() }),
}));

vi.mock("@/state/useTokenData", () => ({
  default: () => ({
    mainToken: { address: "0xb170000aeefa790fa61d6e837d1035906839a3c8", symbol: "PINTO", decimals: 6 },
    nativeToken: { address: "0x0000000000000000000000000000000000000000", symbol: "ETH", decimals: 18 },
  }),
}));

vi.mock("@/components/Tractor/PlowDetails", () => ({
  PlowDetails: () => null,
}));

vi.mock("@/components/TooltipSimple", () => ({
  default: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/LoadingSpinner", () => ({
  default: () => <span>spinner</span>,
}));

function encodeTarget(target: Address): `0x${string}` {
  const pipe = encodeFunctionData({
    abi: diamondABI,
    functionName: "advancedPipe",
    args: [[{ target, callData: "0x271ecf12", clipboard: "0x0000" }], 0n],
  });
  return encodeFunctionData({
    abi: diamondABI,
    functionName: "advancedFarm",
    args: [[{ callData: pipe, clipboard: "0x" }]],
  });
}

function makeOrder(hash: `0x${string}`, target: Address): TractorRequisitionEvent<SowBlueprintData> {
  return {
    requisition: {
      blueprint: {
        publisher: "0x3C43674dfa916d791614827a50353fe65227B7f3",
        data: encodeTarget(target),
        operatorPasteInstrs: [],
        maxNonce: maxUint256,
        startTime: 0n,
        endTime: maxUint256,
      },
      blueprintHash: hash,
      signature: "0x",
    },
    blockNumber: 71_447_684,
    timestamp: 1_797_393_489_000,
    isCancelled: false,
    requisitionType: "sowBlueprintv0",
    decodedData: {
      sourceTokenIndices: [0],
      sowAmounts: {
        totalAmountToSow: 53_498_016_508n,
        totalAmountToSowAsString: "53498.016508",
        minAmountToSowPerSeason: 25_000_000n,
        minAmountToSowPerSeasonAsString: "25",
        maxAmountToSowPerSeason: 53_498_016_508n,
        maxAmountToSowPerSeasonAsString: "53498.016508",
      },
      minTemp: 5_312_000_000n,
      minTempAsString: "5312",
      maxPodlineLength: 86_712_993_900_000n,
      maxPodlineLengthAsString: "86712993.9",
      maxGrownStalkPerBdv: 10n ** 22n,
      maxGrownStalkPerBdvAsString: "10000000000000000",
      runBlocksAfterSunrise: 300n,
      runBlocksAfterSunriseAsString: "300",
      slippageRatio: 10n ** 18n,
      slippageRatioAsString: "1",
      operatorParams: {
        whitelistedOperators: [],
        tipAddress: "0x0000000000000000000000000000000000000000",
        operatorTipAmount: 6_000_000n,
        operatorTipAmountAsString: "6",
      },
      fromMode: FarmFromMode.INTERNAL,
    },
  };
}

let root: Root;
let container: HTMLDivElement;
let queryClient: QueryClient;

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
}

function renderPlow() {
  act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <Plow />
      </QueryClientProvider>,
    );
  });
}

function findButton(label: string): HTMLButtonElement {
  const btn = Array.from(container.querySelectorAll("button")).find((el) => el.textContent?.includes(label));
  if (!btn) throw new Error(`Expected button containing "${label}"`);
  return btn;
}

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  fixture.chainId = 8453;
  fixture.loadingTemperature = false;
  fixture.currentTemperature = 6000;
  fixture.hasPublicClient = true;
  fixture.requisitionsFetching = false;
  fixture.orders = [
    makeOrder(HASH_FULFILLED_MAX, LEGACY_SOW),
    makeOrder(HASH_FULFILLED_DUST, LEGACY_SOW),
    makeOrder(HASH_ACTIVE_RELEASE, RELEASE_SOW),
  ];
  fixture.multicall.mockReset().mockResolvedValue([
    { status: "success", result: maxUint256 },
    { status: "success", result: 10_000_000n }, // < 25 PINTO min
    { status: "success", result: 53_228_818_444n }, // active partial fill on new release
  ]);
  fixture.call.mockReset().mockRejectedValue(new Error("rpc unavailable"));
  fixture.simulateContract.mockReset().mockResolvedValue({});
  fixture.estimateContractGas.mockReset().mockResolvedValue(500_000n);
  fixture.refetchRequisitions.mockReset().mockResolvedValue({});
  fixture.writeWithEstimateGas.mockReset().mockResolvedValue(undefined);
  fixture.txSuccessCallback = undefined;
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  queryClient.clear();
  container.remove();
});

test("Plow excludes fulfilled Sow orders (maxUint256 and sub-min dust) from table and Simulate All", async () => {
  renderPlow();
  await settle();

  // Only the active release order should be visible in the table
  expect(container.textContent).toContain("0x3333...3333");
  expect(container.textContent).not.toContain("0x1111...1111");
  expect(container.textContent).not.toContain("0x2222...2222");

  // Clicking Simulate all transactions must ONLY simulate the active unfulfilled order
  const simulateAllBtn = findButton("Simulate all transactions");
  await act(async () => {
    simulateAllBtn.click();
  });
  await settle();

  expect(fixture.simulateContract).toHaveBeenCalledOnce();
  const simulatedArg = fixture.simulateContract.mock.calls[0][0].args[0];
  expect(simulatedArg.blueprintHash).toBe(HASH_ACTIVE_RELEASE);
});

test("Plow keeps ExecuteOrdersTab in loading state until initial fulfillment check completes", async () => {
  let resolveMulticall!: (value: unknown) => void;
  fixture.multicall.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveMulticall = resolve;
      }),
  );

  renderPlow();
  await settle();

  // While multicall is pending, fulfilled orders must not flash in the table
  expect(container.textContent).toContain("Loading orders...");
  expect(container.textContent).not.toContain("0x1111...1111");

  await act(async () => {
    resolveMulticall([
      { status: "success", result: maxUint256 },
      { status: "success", result: 10_000_000n },
      { status: "success", result: 0n },
    ]);
  });
  await settle();

  expect(container.textContent).toContain("0x3333...3333");
  expect(container.textContent).not.toContain("0x1111...1111");
  expect(container.textContent).not.toContain("0x2222...2222");
});

test("Plow disables simulation during post-execution refresh, avoids duplicate refetch, and removes newly fulfilled order", async () => {
  renderPlow();
  await settle();

  // Simulate all -> enables Execute button on the active order
  await act(async () => {
    findButton("Simulate all transactions").click();
  });
  await settle();
  expect(fixture.simulateContract).toHaveBeenCalledTimes(1);

  // Defer the post-execution fulfillment refetch
  let resolveRefresh!: (value: unknown) => void;
  fixture.multicall.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveRefresh = resolve;
      }),
  );

  // Execute the active order and trigger confirmed receipt callback
  await act(async () => {
    findButton("Execute").click();
  });
  await act(async () => {
    fixture.txSuccessCallback?.({ logs: [] });
  });
  await settle();

  // Exactly 1 initial multicall + 1 refresh multicall (no duplicate refetch)
  // and no direct refetchRequisitions call (refreshAfterTractorExecution handles invalidation)
  expect(fixture.multicall).toHaveBeenCalledTimes(2);
  expect(fixture.refetchRequisitions).not.toHaveBeenCalled();

  // During the in-flight refresh, Resimulate All is disabled and cannot simulate the just-fulfilled order
  const resimulateAllBtn = findButton("Resimulate All");
  expect(resimulateAllBtn.disabled).toBe(true);
  await act(async () => {
    resimulateAllBtn.click();
  });
  expect(fixture.simulateContract).toHaveBeenCalledTimes(1);

  // Resolve refresh with the executed order now marked maxUint256 (fulfilled)
  await act(async () => {
    resolveRefresh([
      { status: "success", result: maxUint256 },
      { status: "success", result: 10_000_000n },
      { status: "success", result: maxUint256 },
    ]);
  });
  await settle();

  // Newly fulfilled order is now excluded from the table
  expect(container.textContent).not.toContain("0x3333...3333");
  expect(container.textContent).toContain("No active requisitions found");
});

test("Plow avoids spinner flash on candidate changes and never resurrects previously confirmed fulfilled orders on RPC failure", async () => {
  renderPlow();
  await settle();
  expect(container.textContent).toContain("0x3333...3333");
  expect(container.textContent).not.toContain("0x1111...1111");

  // A new order is published (candidateKey changes) and the new fulfillment read is pending
  let resolveCandidateRefresh!: (value: unknown) => void;
  fixture.multicall.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveCandidateRefresh = resolve;
      }),
  );
  fixture.orders = [...fixture.orders, makeOrder(HASH_NEW_ACTIVE, RELEASE_SOW)];
  renderPlow();
  await settle();

  // Table remains rendered (no "Loading orders..." flash) while simulation is disabled during fetch
  expect(container.textContent).not.toContain("Loading orders...");
  expect(container.textContent).toContain("0x3333...3333");
  expect(container.textContent).not.toContain("0x1111...1111");
  expect(findButton("Simulate all transactions").disabled).toBe(true);

  // Even if the new multicall fails completely (and fallback eth_call rejects), confirmed fulfilled orders stay excluded
  await act(async () => {
    resolveCandidateRefresh([
      { status: "failure", error: new Error("rpc down") },
      { status: "failure", error: new Error("rpc down") },
      { status: "failure", error: new Error("rpc down") },
      { status: "failure", error: new Error("rpc down") },
    ]);
  });
  await settle();

  expect(container.textContent).not.toContain("0x1111...1111");
  expect(container.textContent).not.toContain("0x2222...2222");
  expect(container.textContent).toContain("0x3333...3333");
  expect(container.textContent).toContain("0x4444...4444");
  expect(findButton("Simulate all transactions").disabled).toBe(false);
});

test("Plow does not stick in loading when publicClient is unavailable and isolates fulfillment across chain switches", async () => {
  fixture.hasPublicClient = false;
  renderPlow();
  await settle();

  // Without publicClient, query is disabled (not stuck in loading) and fails open
  expect(container.textContent).not.toContain("Loading orders...");
  expect(container.textContent).toContain("0x1111...1111");

  // Re-enable publicClient on chain 8453 -> confirms 0x1111 and 0x2222 fulfilled
  fixture.hasPublicClient = true;
  renderPlow();
  await settle();
  expect(container.textContent).not.toContain("0x1111...1111");

  // Switch to another chainId where 0x1111 is NOT fulfilled -> prior chain's fulfilled set must not leak
  fixture.chainId = 1337;
  fixture.multicall.mockResolvedValueOnce([
    { status: "success", result: 0n },
    { status: "success", result: 0n },
    { status: "success", result: 0n },
  ]);
  renderPlow();
  await settle();

  expect(container.textContent).toContain("0x1111...1111");
  expect(container.textContent).toContain("0x2222...2222");
  expect(container.textContent).toContain("0x3333...3333");
});

test("Simulate All skips orders removed by a concurrent fulfillment refresh mid-pass", async () => {
  fixture.orders = [makeOrder(HASH_ACTIVE_RELEASE, RELEASE_SOW), makeOrder(HASH_NEW_ACTIVE, RELEASE_SOW)];
  fixture.multicall.mockReset().mockResolvedValue([
    { status: "success", result: 0n },
    { status: "success", result: 0n },
  ]);

  renderPlow();
  await settle();

  let resolveFirstSim!: (value: unknown) => void;
  fixture.simulateContract
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirstSim = resolve;
        }),
    )
    .mockResolvedValue({});

  // Start Simulate All; first order's simulation is suspended
  await act(async () => {
    findButton("Simulate all transactions").click();
  });
  await settle();
  expect(fixture.simulateContract).toHaveBeenCalledTimes(1);

  // While first simulation is in flight, second order becomes fulfilled on-chain
  fixture.multicall.mockResolvedValueOnce([
    { status: "success", result: 0n },
    { status: "success", result: maxUint256 },
  ]);
  await act(async () => {
    await queryClient.invalidateQueries();
  });
  await settle();
  expect(container.textContent).not.toContain("0x4444...4444");

  // Resume first simulation -> loop must skip the now-fulfilled second order
  await act(async () => {
    resolveFirstSim({});
  });
  await settle();

  expect(fixture.simulateContract).toHaveBeenCalledTimes(1);
  expect(fixture.simulateContract.mock.calls[0][0].args[0].blueprintHash).toBe(HASH_ACTIVE_RELEASE);
});

test("post-execution receipt cancels an in-flight pre-confirmation initial fetch on a new candidate key", async () => {
  renderPlow();
  await settle();

  await act(async () => {
    findButton("Simulate all transactions").click();
  });
  await settle();
  await act(async () => {
    findButton("Execute").click();
  });

  // Candidate set changes while execution is pending -> starts uncached initial fetch F1
  let resolveStaleInitialFetch!: (value: unknown) => void;
  fixture.multicall.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveStaleInitialFetch = resolve;
      }),
  );
  fixture.orders = [...fixture.orders, makeOrder(HASH_NEW_ACTIVE, RELEASE_SOW)];
  renderPlow();
  await settle();
  expect(fixture.multicall).toHaveBeenCalledTimes(2);

  // Execution confirms before F1 resolves -> must cancel F1 and start fresh post-confirmation read F2
  fixture.multicall.mockResolvedValue([
    { status: "success", result: maxUint256 },
    { status: "success", result: 10_000_000n },
    { status: "success", result: maxUint256 }, // HASH_ACTIVE_RELEASE is now fulfilled
    { status: "success", result: 0n }, // HASH_NEW_ACTIVE remains active
  ]);
  await act(async () => {
    fixture.txSuccessCallback?.({ logs: [] });
  });
  await settle();

  // Even if stale F1 resolves later with pre-confirmation data (0n for HASH_ACTIVE_RELEASE), it is ignored
  await act(async () => {
    resolveStaleInitialFetch([
      { status: "success", result: maxUint256 },
      { status: "success", result: 10_000_000n },
      { status: "success", result: 0n },
      { status: "success", result: 0n },
    ]);
  });
  await settle();

  expect(fixture.multicall).toHaveBeenCalledTimes(3);
  await act(async () => {
    findButton("Resimulate All").click();
  });
  await settle();

  const rerunHashes = fixture.simulateContract.mock.calls.slice(1).map(([arg]) => arg.args[0].blueprintHash);
  expect(rerunHashes).toEqual([HASH_NEW_ACTIVE]);
});

test("confirmed fulfillment persists across Plow unmount/remount even after a failed refresh", async () => {
  renderPlow();
  await settle();
  expect(container.textContent).not.toContain("0x1111...1111");
  expect(container.textContent).not.toContain("0x2222...2222");

  // Subsequent refresh fails completely (both multicall and unbatched eth_call fail)
  fixture.multicall.mockResolvedValueOnce([
    { status: "failure", error: new Error("rpc down") },
    { status: "failure", error: new Error("rpc down") },
    { status: "failure", error: new Error("rpc down") },
  ]);
  await act(async () => {
    await queryClient.invalidateQueries();
  });
  await settle();

  // Unmount (e.g. switching to View Orders tab) and remount Plow with the same QueryClient
  act(() => root.unmount());
  root = createRoot(container);
  renderPlow();
  await settle();

  expect(container.textContent).not.toContain("0x1111...1111");
  expect(container.textContent).not.toContain("0x2222...2222");
  expect(container.textContent).toContain("0x3333...3333");
});

test("background requisitions log refetch alone does not disable Simulate All", async () => {
  fixture.requisitionsFetching = true;
  renderPlow();
  await settle();

  expect(findButton("Simulate all transactions").disabled).toBe(false);
});

test("confirmed fulfillment cache survives beyond 5-minute default GC window", async () => {
  vi.useFakeTimers();
  try {
    renderPlow();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(container.textContent).not.toContain("0x1111...1111");
    expect(container.textContent).not.toContain("0x2222...2222");

    // Advance past TanStack Query's default 5-minute gcTime while failing all subsequent reads
    fixture.multicall.mockResolvedValue([
      { status: "failure", error: new Error("rpc down") },
      { status: "failure", error: new Error("rpc down") },
      { status: "failure", error: new Error("rpc down") },
    ]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6 * 60_000);
    });

    // Previously confirmed fulfilled orders must still be hidden (cache was not GC'd)
    expect(container.textContent).not.toContain("0x1111...1111");
    expect(container.textContent).not.toContain("0x2222...2222");
    expect(container.textContent).toContain("0x3333...3333");
  } finally {
    vi.useRealTimers();
  }
});

test("late resolution of a cancelled pre-confirmation read does not overwrite newer confirmations", async () => {
  renderPlow();
  await settle();

  await act(async () => {
    findButton("Simulate all transactions").click();
  });
  await settle();
  await act(async () => {
    findButton("Execute").click();
  });

  // Candidate change starts an in-flight pre-confirmation fetch F1
  let resolveStale!: (value: unknown) => void;
  fixture.multicall.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveStale = resolve;
      }),
  );
  fixture.orders = [...fixture.orders, makeOrder(HASH_NEW_ACTIVE, RELEASE_SOW)];
  renderPlow();
  await settle();

  // Receipt confirms -> cancels F1 and runs F2 confirming HASH_ACTIVE_RELEASE is fulfilled
  fixture.multicall.mockResolvedValueOnce([
    { status: "success", result: maxUint256 },
    { status: "success", result: 10_000_000n },
    { status: "success", result: maxUint256 },
    { status: "success", result: 0n },
  ]);
  await act(async () => {
    fixture.txSuccessCallback?.({ logs: [] });
  });
  await settle();

  // Late F1 resolves with stale pre-confirmation snapshot (HASH_ACTIVE_RELEASE = 0n)
  await act(async () => {
    resolveStale([
      { status: "success", result: maxUint256 },
      { status: "success", result: 10_000_000n },
      { status: "success", result: 0n },
      { status: "success", result: 0n },
    ]);
  });
  await settle();

  // Subsequent failed refresh must still keep HASH_ACTIVE_RELEASE confirmed fulfilled
  fixture.multicall.mockResolvedValueOnce([
    { status: "failure", error: new Error("rpc down") },
    { status: "failure", error: new Error("rpc down") },
    { status: "failure", error: new Error("rpc down") },
    { status: "failure", error: new Error("rpc down") },
  ]);
  await act(async () => {
    await queryClient.invalidateQueries();
  });
  await settle();

  expect(container.textContent).not.toContain("0x3333...3333");
  expect(container.textContent).toContain("0x4444...4444");
});

test("switching chains mid-Simulate All clears prior successful simulations and skips follow-up gas estimation", async () => {
  fixture.orders = [makeOrder(HASH_ACTIVE_RELEASE, RELEASE_SOW), makeOrder(HASH_NEW_ACTIVE, RELEASE_SOW)];
  fixture.multicall.mockReset().mockResolvedValue([
    { status: "success", result: 0n },
    { status: "success", result: 0n },
  ]);

  renderPlow();
  await settle();

  let resolveSecondSim!: (value: unknown) => void;
  fixture.simulateContract.mockResolvedValueOnce({}).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveSecondSim = resolve;
      }),
  );

  // Start Simulate All: order 1 finishes (sim + gas), order 2 suspends in simulateContract
  await act(async () => {
    findButton("Simulate all transactions").click();
  });
  await settle();
  expect(fixture.simulateContract).toHaveBeenCalledTimes(2);
  expect(fixture.estimateContractGas).toHaveBeenCalledTimes(1);

  // Switch chain from 8453 to 1337 while order 2 is mid-simulation
  fixture.chainId = 1337;
  renderPlow();
  await settle();

  // Resolve order 2's stale simulateContract -> must NOT call estimateContractGas for order 2
  await act(async () => {
    resolveSecondSim({});
  });
  await settle();

  expect(fixture.estimateContractGas).toHaveBeenCalledTimes(1);
  // Prior successful simulation from chain 8453 must be cleared (no Execute button on chain 1337)
  const executeButtons = Array.from(container.querySelectorAll("button")).filter(
    (btn) => btn.textContent?.trim() === "Execute",
  );
  expect(executeButtons).toHaveLength(0);
});

test("unmounting Plow mid-Simulate All aborts follow-up gas estimation and remaining orders", async () => {
  fixture.orders = [makeOrder(HASH_ACTIVE_RELEASE, RELEASE_SOW), makeOrder(HASH_NEW_ACTIVE, RELEASE_SOW)];
  fixture.multicall.mockReset().mockResolvedValue([
    { status: "success", result: 0n },
    { status: "success", result: 0n },
  ]);

  renderPlow();
  await settle();

  let resolveFirstSim!: (value: unknown) => void;
  fixture.simulateContract.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveFirstSim = resolve;
      }),
  );

  await act(async () => {
    findButton("Simulate all transactions").click();
  });
  await settle();
  expect(fixture.simulateContract).toHaveBeenCalledTimes(1);

  // Unmount Plow while order 1's simulateContract is still pending
  act(() => root.unmount());
  await act(async () => {
    resolveFirstSim({});
  });
  await settle();

  expect(fixture.estimateContractGas).not.toHaveBeenCalled();
  expect(fixture.simulateContract).toHaveBeenCalledTimes(1);
  // Recreate root so afterEach cleanup succeeds cleanly
  root = createRoot(container);
});

test("switching chains A -> B -> A mid-simulation does not revive an invalidated simulation", async () => {
  fixture.orders = [makeOrder(HASH_ACTIVE_RELEASE, RELEASE_SOW)];
  fixture.multicall.mockReset().mockResolvedValue([{ status: "success", result: 0n }]);

  renderPlow();
  await settle();

  let resolveSim!: (value: unknown) => void;
  fixture.simulateContract.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveSim = resolve;
      }),
  );

  // Start simulation on chain 8453
  await act(async () => {
    findButton("Simulate").click();
  });
  await settle();
  expect(fixture.simulateContract).toHaveBeenCalledTimes(1);

  // Switch 8453 -> 1337 -> 8453 before the original simulateContract resolves
  fixture.chainId = 1337;
  renderPlow();
  await settle();
  fixture.chainId = 8453;
  renderPlow();
  await settle();

  // Resolve the stale chain-8453 promise -> must NOT estimate gas or enable Execute
  await act(async () => {
    resolveSim({});
  });
  await settle();

  expect(fixture.estimateContractGas).not.toHaveBeenCalled();
  const executeButtons = Array.from(container.querySelectorAll("button")).filter(
    (btn) => btn.textContent?.trim() === "Execute",
  );
  expect(executeButtons).toHaveLength(0);
});

test("Plow waits for a fresh Temperature and includes an order at its exact minimum", async () => {
  fixture.loadingTemperature = true;
  fixture.currentTemperature = 0;
  renderPlow();
  await settle();
  expect(container.textContent).toContain("Loading orders...");
  expect(container.textContent).not.toContain("0x3333...3333");
  fixture.loadingTemperature = false;
  fixture.currentTemperature = 5311.999999;
  renderPlow();
  await settle();
  expect(container.textContent).not.toContain("0x3333...3333");
  fixture.currentTemperature = 5312;
  renderPlow();
  await settle();
  expect(container.textContent).toContain("0x3333...3333");
  expect(fixture.simulateContract).not.toHaveBeenCalled();
});

test("Plow excludes retired orders even with valid counters and never simulates them", async () => {
  fixture.orders = [makeOrder(HASH_ACTIVE_RELEASE, RETIRED_SOW), makeOrder(HASH_NEW_ACTIVE, RELEASE_SOW)];
  fixture.multicall.mockResolvedValue([
    { status: "success", result: 250_000000n },
    { status: "success", result: 250_000000n },
  ]);
  renderPlow();
  await settle();
  expect(container.textContent).not.toContain("0x3333...3333");
  expect(container.textContent).toContain("0x4444...4444");
  await act(async () => findButton("Simulate all transactions").click());
  await settle();
  expect(fixture.simulateContract).toHaveBeenCalledTimes(1);
  expect(fixture.simulateContract.mock.calls[0][0].args[0].blueprintHash).toBe(HASH_NEW_ACTIVE);
  expect(fixture.writeWithEstimateGas).not.toHaveBeenCalled();
});
