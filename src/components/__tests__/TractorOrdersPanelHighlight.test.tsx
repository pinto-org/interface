// @vitest-environment jsdom

import { TractorMixedOrdersPanel, TractorSowOrdersPanel } from "@/components/Tractor/farmer-orders/TractorOrdersPanel";
import { diamondABI } from "@/constants/abi/diamondABI";
import {
  reserveOrderModification,
  resetPendingOrderModificationsForTests,
  trackPendingOrderModification,
} from "@/state/tractor/pendingOrderModifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { type Log, encodeAbiParameters, encodeEventTopics, encodeFunctionData } from "viem";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const USER_ADDRESS = "0x0000000000000000000000000000000000000001" as `0x${string}`;
const OLD_HASH = `0x${"aa".repeat(32)}` as `0x${string}`;
const NEW_HASH = `0x${"bb".repeat(32)}` as `0x${string}`;

function makeSowOrder(hash: `0x${string}`) {
  return {
    requisitionType: "sowBlueprintv0" as const,
    timestamp: 1_700_000_000_000,
    isCancelled: false,
    requisition: {
      blueprint: {
        publisher: USER_ADDRESS,
        data: "0x1234" as `0x${string}`,
        operatorPasteInstrs: [] as `0x${string}`[],
        maxNonce: 1n,
        startTime: 0n,
        endTime: 1n,
      },
      blueprintHash: hash,
      signature: `0x${"22".repeat(65)}` as `0x${string}`,
    },
    decodedData: {
      sourceTokenIndices: [255],
      sowAmounts: {
        totalAmountToSow: 1000_000000n,
        totalAmountToSowAsString: "1000",
        minAmountToSowPerSeason: 100_000000n,
        minAmountToSowPerSeasonAsString: "100",
        maxAmountToSowPerSeason: 1000_000000n,
        maxAmountToSowPerSeasonAsString: "1000",
      },
      minTemp: 100_000000n,
      minTempAsString: "100",
      maxPodlineLength: 1000000_000000n,
      maxPodlineLengthAsString: "1000000",
      maxGrownStalkPerBdv: 10_000000n,
      maxGrownStalkPerBdvAsString: "10",
      runBlocksAfterSunrise: 0n,
      runBlocksAfterSunriseAsString: "0",
      operatorParams: {
        whitelistedOperators: [],
        tipAddress: "0x0000000000000000000000000000000000000000",
        operatorTipAmount: 2_000000n,
        operatorTipAmountAsString: "2",
      },
    },
  };
}

const panelFixture = vi.hoisted(() => ({
  sowOrders: [] as ReturnType<typeof makeSowOrder>[],
  isLoading: false,
  modifyMountCount: 0,
  modifyUnmountCount: 0,
  latestOnOrderModified: undefined as ((hash?: `0x${string}`) => void) | undefined,
  latestOnOpenChange: undefined as ((open: boolean) => void) | undefined,
  waitForReceiptDeferred: undefined as
    | {
        resolve: (receipt: { status: "success" | "reverted"; transactionHash: `0x${string}`; logs: Log[] }) => void;
        reject: (err: Error) => void;
      }
    | undefined,
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastDismiss: vi.fn(),
  refetchSowOrders: vi.fn(),
  refetchExecutions: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => panelFixture.toastSuccess(...args),
    error: (...args: unknown[]) => panelFixture.toastError(...args),
    dismiss: (...args: unknown[]) => panelFixture.toastDismiss(...args),
  },
}));

vi.mock("viem/actions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem/actions")>();
  return {
    ...actual,
    getBlockNumber: async () => 100n,
    getTransactionReceipt: () =>
      new Promise<{ status: "success" | "reverted"; transactionHash: `0x${string}`; blockNumber: bigint; logs: Log[] }>(
        (resolve, reject) => {
          panelFixture.waitForReceiptDeferred = {
            resolve: (receipt) => resolve({ blockNumber: 1n, ...receipt }),
            reject,
          };
        },
      ),
  };
});

vi.mock("wagmi", () => ({
  useAccount: () => ({ address: USER_ADDRESS }),
  useChainId: () => 8453,
}));

vi.mock("@/hooks/pinto/useProtocolAddress", () => ({
  useProtocolAddress: () => "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f",
}));

vi.mock("@/hooks/tractor/useGetTractorTokenStrategy", () => ({
  useGetTractorTokenStrategyWithBlueprint: () => ({
    isLoading: false,
    getTokenStrategy: () => ({ type: "LOWEST_SEEDS" }),
  }),
}));

vi.mock("@/hooks/useTransaction", () => ({
  default: () => ({
    writeWithEstimateGas: vi.fn(),
    submitting: false,
    isConfirming: false,
    setSubmitting: vi.fn(),
  }),
}));

vi.mock("@/state/tractor/useTractorExecutions", () => ({
  useMowPlantHarvestHistory: () => ({
    data: {
      executions: [{ blueprintHash: NEW_HASH, transactionHash: OLD_HASH, nonce: "1", blockNumber: 74_700_000 }],
      incomplete: false,
    },
  }),
  default: () => ({
    data: [],
    isLoading: false,
    error: null,
    refetch: panelFixture.refetchExecutions,
  }),
}));

vi.mock("@/state/tractor/useTractorSowOrders", () => ({
  useTractorSowOrderbook: () => ({
    data: panelFixture.sowOrders,
    isLoading: panelFixture.isLoading,
    error: null,
    refetch: panelFixture.refetchSowOrders,
  }),
}));

vi.mock("@/state/tractor/useTractorConvertUpOrders", () => ({
  useTractorConvertUpOrderbook: () => ({
    data: [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/state/tractor/useMowPlantHarvestOrders", () => ({
  useMowPlantHarvestOrders: () => ({
    data: undefined,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/lib/Tractor", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/Tractor")>();
  return {
    ...actual,
    decodeSowTractorData: () => makeSowOrder(OLD_HASH).decodedData,
    prepareRequisitionForTxn: (req: unknown) => req,
  };
});

vi.mock("@/components/ReviewTractorOrderDialog", () => ({
  default: () => null,
}));

vi.mock("@/components/Tractor/ModifyConvertUpOrderDialog", () => ({
  default: () => null,
}));

vi.mock("@/components/Tractor/ModifySowOrderDialog", () => ({
  default: ({
    onOrderModified,
    onOpenChange,
  }: {
    onOrderModified?: (hash?: `0x${string}`) => void;
    onOpenChange?: (open: boolean) => void;
  }) => {
    panelFixture.latestOnOrderModified = onOrderModified;
    panelFixture.latestOnOpenChange = onOpenChange;
    React.useEffect(() => {
      panelFixture.modifyMountCount += 1;
      return () => {
        panelFixture.modifyUnmountCount += 1;
      };
    }, []);
    return <div data-testid="mock-modify-sow-dialog">Modify Dialog Open</div>;
  },
}));

let root: Root;
let container: HTMLDivElement;
let queryClient: QueryClient;

beforeEach(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  panelFixture.sowOrders = [makeSowOrder(OLD_HASH)];
  panelFixture.isLoading = false;
  panelFixture.modifyMountCount = 0;
  panelFixture.modifyUnmountCount = 0;
  resetPendingOrderModificationsForTests();
  panelFixture.latestOnOrderModified = undefined;
  panelFixture.latestOnOpenChange = undefined;
  panelFixture.waitForReceiptDeferred = undefined;
  panelFixture.toastSuccess.mockReset();
  panelFixture.toastError.mockReset();
  panelFixture.toastDismiss.mockReset();
  panelFixture.refetchSowOrders.mockReset();
  panelFixture.refetchExecutions.mockReset();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  resetPendingOrderModificationsForTests();
  act(() => root.unmount());
  queryClient.clear();
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const renderPanel = () =>
  act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <TractorSowOrdersPanel />
      </QueryClientProvider>,
    );
  });

describe("TractorOrdersPanel dialog lifecycle and highlight behavior", () => {
  test("shows read-only Mow, Plant and Harvest history only in the combined Overview panel", () => {
    renderPanel();
    expect(container.textContent).not.toContain("Mow, Plant and Harvest");
    panelFixture.sowOrders = [];
    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <TractorMixedOrdersPanel orderTypes={["sow", "convertUp"]} />
        </QueryClientProvider>,
      );
    });
    expect(container.textContent).toContain("Mow, Plant and Harvest");
    expect(container.querySelector("a")?.href).toBe(`https://basescan.org/tx/${OLD_HASH}`);
    expect(container.querySelector("button")).toBeNull();
  });

  test("keeps Modify dialog mounted across background loading refreshes", () => {
    renderPanel();

    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Modify"));
    if (!modifyBtn) throw new Error("Expected Modify button");

    act(() => {
      modifyBtn.click();
    });

    expect(container.querySelector('[data-testid="mock-modify-sow-dialog"]')).not.toBeNull();
    expect(panelFixture.modifyMountCount).toBe(1);
    expect(panelFixture.modifyUnmountCount).toBe(0);

    // Flip loading=true during background refresh — dialog must stay mounted
    panelFixture.isLoading = true;
    renderPanel();
    expect(container.textContent).toContain("Loading Tractor Orders...");
    expect(container.querySelector('[data-testid="mock-modify-sow-dialog"]')).not.toBeNull();
    expect(panelFixture.modifyMountCount).toBe(1);
    expect(panelFixture.modifyUnmountCount).toBe(0);

    // Flip loading=false — still the exact same mounted dialog instance
    panelFixture.isLoading = false;
    renderPanel();
    expect(panelFixture.modifyMountCount).toBe(1);
    expect(panelFixture.modifyUnmountCount).toBe(0);
  });

  test("waits for delayed replacement card (>5s), highlights only the Card, resists refetch resets, and cleans up rAF", async () => {
    vi.useFakeTimers();

    const scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;

    const rafCallbacks: FrameRequestCallback[] = [];
    const cancelRafSpy = vi.fn();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(cancelRafSpy);

    renderPanel();

    // Open modify dialog and fire onOrderModified(NEW_HASH) while NEW_HASH isn't in the list yet
    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Modify"));
    if (!modifyBtn) throw new Error("Expected Modify button");
    act(() => modifyBtn.click());

    act(() => {
      panelFixture.latestOnOrderModified?.(NEW_HASH);
    });

    // Simulate slow API/indexer taking 6 seconds (> 5s highlight duration!)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(container.querySelector('[data-order-highlight-ring="true"]')).toBeNull();

    // Replacement order arrives after 6s
    panelFixture.sowOrders = [makeSowOrder(NEW_HASH)];
    renderPanel();

    const ring = container.querySelector('[data-order-highlight-ring="true"]');
    expect(ring).not.toBeNull();
    expect(ring?.getAttribute("data-fading")).toBe("false");

    // Highlight ring must be inside the Card wrapper, NOT enclosing the external Modify/Cancel row
    const ringWrapper = ring?.parentElement;
    expect(ringWrapper?.textContent).not.toContain("Modify");
    expect(ringWrapper?.textContent).not.toContain("Published");

    // Flush rAF -> scrolls exactly once
    expect(rafCallbacks.length).toBe(1);
    act(() => rafCallbacks[0](16));
    expect(scrollSpy).toHaveBeenCalledOnce();

    // Advance into fade-out window (3.9s)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_900);
    });
    expect(container.querySelector('[data-order-highlight-ring="true"]')?.getAttribute("data-fading")).toBe("true");

    // Trigger another list refetch during fade-out — must NOT restart timers or snap fading back to false
    panelFixture.sowOrders = [makeSowOrder(NEW_HASH), makeSowOrder(OLD_HASH)];
    renderPanel();
    expect(container.querySelector('[data-order-highlight-ring="true"]')?.getAttribute("data-fading")).toBe("true");
    expect(scrollSpy).toHaveBeenCalledOnce();

    // Finishes fading out at 5.0s total (1.1s remaining)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_100);
    });
    expect(container.querySelector('[data-order-highlight-ring="true"]')).toBeNull();

    // Verify rAF cancellation when unmounting while an rAF is pending
    const modifyBtn2 = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Modify"));
    if (!modifyBtn2) throw new Error("Expected Modify button");
    act(() => modifyBtn2.click());
    act(() => panelFixture.latestOnOrderModified?.(NEW_HASH));
    expect(rafCallbacks.length).toBe(2);

    act(() => root.unmount());
    expect(cancelRafSpy).toHaveBeenCalledWith(2);
  });

  test("preserves scroll and highlight if a 5.5s background reload interrupts before rAF executes", async () => {
    vi.useFakeTimers();

    const scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;

    const rafCallbacks: FrameRequestCallback[] = [];
    const cancelRafSpy = vi.fn();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(cancelRafSpy);

    panelFixture.sowOrders = [makeSowOrder(OLD_HASH), makeSowOrder(NEW_HASH)];
    renderPanel();

    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Modify"));
    if (!modifyBtn) throw new Error("Expected Modify button");
    act(() => modifyBtn.click());
    act(() => panelFixture.latestOnOrderModified?.(NEW_HASH));

    // Card matched immediately, rAF queued but NOT executed yet.
    expect(rafCallbacks.length).toBe(1);

    // Background reload starts for 5.5s BEFORE rAF runs, unmounting the list.
    panelFixture.isLoading = true;
    renderPanel();
    expect(cancelRafSpy).toHaveBeenCalledWith(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_500);
    });

    // Reload finishes -> card returns and STILL gets scrolled into view and highlighted!
    panelFixture.isLoading = false;
    renderPanel();

    expect(container.querySelector('[data-order-highlight-ring="true"]')).not.toBeNull();
    expect(rafCallbacks.length).toBe(2);
    act(() => rafCallbacks[1](16));
    expect(scrollSpy).toHaveBeenCalledOnce();
  });

  test("tracks a handed-off modification across panel unmount/remount, closes open Modify dialog, uses replacement txHash, and highlights", async () => {
    const protocolAddress = "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f" as `0x${string}`;
    const originalTxHash = `0x${"cc".repeat(32)}` as `0x${string}`;
    const speedupTxHash = `0x${"dd".repeat(32)}` as `0x${string}`;
    const publishEvent = diamondABI.find((item) => item.type === "event" && item.name === "PublishRequisition");
    if (!publishEvent || publishEvent.type !== "event") throw new Error("Missing PublishRequisition ABI");

    const cancelLog = {
      address: protocolAddress,
      topics: encodeEventTopics({ abi: diamondABI, eventName: "CancelBlueprint", args: { blueprintHash: OLD_HASH } }),
      data: "0x",
    } as unknown as Log;
    const publishLog = {
      address: protocolAddress,
      topics: encodeEventTopics({ abi: diamondABI, eventName: "PublishRequisition" }),
      data: encodeAbiParameters(publishEvent.inputs, [
        {
          blueprint: makeSowOrder(NEW_HASH).requisition.blueprint,
          blueprintHash: NEW_HASH,
          signature: `0x${"22".repeat(65)}`,
        },
      ]),
    } as unknown as Log;

    renderPanel();

    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Modify"));
    if (!modifyBtn) throw new Error("Expected Modify button");
    act(() => modifyBtn.click());

    // Hand off pending modification in background (e.g. Back clicked in ConvertUp) -> immediately closes Modify dialog
    act(() => {
      trackPendingOrderModification(
        {
          txHash: originalTxHash,
          chainId: 8453,
          protocolAddress,
          oldBlueprintHash: OLD_HASH,
          newBlueprintHash: NEW_HASH,
          orderType: "sow",
          loadingToastId: "toast-bg-1",
        },
        { config: { getClient: () => ({}) } as never, queryClient, inBackground: true },
      );
    });

    // Matching Modify dialog is closed immediately without requiring outer onOpenChange
    expect(container.querySelector('[data-testid="mock-modify-sow-dialog"]')).toBeNull();
    const disabledModifyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Modify"),
    );
    expect(disabledModifyBtn?.disabled).toBe(true);

    // Unmount panel (user switches away from My Orders tab) and remount -> Modify button MUST remain disabled!
    act(() => root.unmount());
    root = createRoot(container);
    renderPanel();
    const disabledAfterReturn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Modify"),
    );
    expect(disabledAfterReturn?.disabled).toBe(true);

    // Speed-up replacement receipt confirms -> dismisses only scoped toast, links speedupTxHash, refetches, and highlights!
    panelFixture.sowOrders = [makeSowOrder(NEW_HASH)];
    await act(async () => {
      panelFixture.waitForReceiptDeferred?.resolve({
        status: "success",
        transactionHash: speedupTxHash,
        logs: [cancelLog, publishLog],
      });
      await Promise.resolve();
    });
    renderPanel();

    expect(panelFixture.toastDismiss).toHaveBeenCalledWith("toast-bg-1");
    expect(panelFixture.toastDismiss).not.toHaveBeenCalledWith();
    expect(panelFixture.toastSuccess).toHaveBeenCalledOnce();
    const toastElement = panelFixture.toastSuccess.mock.calls[0][0] as React.ReactElement;
    const anchor = (toastElement.props.children as React.ReactElement[])[1];
    expect(anchor.props.href).toContain(speedupTxHash);
    expect(anchor.props.href).not.toContain(originalTxHash);
    expect(panelFixture.refetchSowOrders).toHaveBeenCalledOnce();
    expect(panelFixture.refetchExecutions).toHaveBeenCalledOnce();
    expect(container.querySelector('[data-order-highlight-ring="true"]')).not.toBeNull();
  });

  test("retries transient RPC errors while keeping Modify locked, then succeeds on retry", async () => {
    vi.useFakeTimers();
    const protocolAddress = "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f" as `0x${string}`;
    const publishEvent = diamondABI.find((item) => item.type === "event" && item.name === "PublishRequisition");
    if (!publishEvent || publishEvent.type !== "event") throw new Error("Missing PublishRequisition ABI");

    const cancelLog = {
      address: protocolAddress,
      topics: encodeEventTopics({ abi: diamondABI, eventName: "CancelBlueprint", args: { blueprintHash: OLD_HASH } }),
      data: "0x",
    } as unknown as Log;
    const publishLog = {
      address: protocolAddress,
      topics: encodeEventTopics({ abi: diamondABI, eventName: "PublishRequisition" }),
      data: encodeAbiParameters(publishEvent.inputs, [
        {
          blueprint: makeSowOrder(NEW_HASH).requisition.blueprint,
          blueprintHash: NEW_HASH,
          signature: `0x${"22".repeat(65)}`,
        },
      ]),
    } as unknown as Log;

    renderPanel();
    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Modify"));
    if (!modifyBtn) throw new Error("Expected Modify button");
    act(() => modifyBtn.click());

    act(() => {
      trackPendingOrderModification(
        {
          txHash: `0x${"ef".repeat(32)}`,
          chainId: 8453,
          protocolAddress,
          oldBlueprintHash: OLD_HASH,
          newBlueprintHash: NEW_HASH,
          orderType: "sow",
          loadingToastId: "toast-retry-1",
        },
        { config: { getClient: () => ({}) } as never, queryClient, inBackground: true },
      );
    });

    // First attempt hits transient RPC timeout -> order stays locked and toast is NOT prematurely dismissed
    await act(async () => {
      panelFixture.waitForReceiptDeferred?.reject(new Error("RPC timeout"));
      await Promise.resolve();
    });
    expect(panelFixture.toastDismiss).not.toHaveBeenCalled();
    expect(panelFixture.toastError).not.toHaveBeenCalled();
    const stillDisabledBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Modify"),
    );
    expect(stillDisabledBtn?.disabled).toBe(true);

    // Advance backoff timer (1s) -> retry fires and succeeds
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    panelFixture.sowOrders = [makeSowOrder(NEW_HASH)];
    await act(async () => {
      panelFixture.waitForReceiptDeferred?.resolve({
        status: "success",
        transactionHash: `0x${"ef".repeat(32)}`,
        logs: [cancelLog, publishLog],
      });
      await Promise.resolve();
    });
    renderPanel();

    expect(panelFixture.toastDismiss).toHaveBeenCalledWith("toast-retry-1");
    expect(panelFixture.toastSuccess).toHaveBeenCalledOnce();
    expect(container.querySelector('[data-order-highlight-ring="true"]')).not.toBeNull();
  });

  test("reserves order pre-broadcast and closes an already-open Modify dialog if a late handoff arrives from another panel", () => {
    const protocolAddress = "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f" as `0x${string}`;
    renderPanel();

    // Pre-broadcast reservation locks Modify immediately before wallet returns a txHash
    const release = reserveOrderModification(OLD_HASH);
    renderPanel();
    const lockedBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Modify"));
    expect(lockedBtn?.disabled).toBe(true);
    act(() => release());
    renderPanel();

    // Open Modify dialog on the currently mounted panel
    const openBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Modify"));
    if (!openBtn) throw new Error("Expected Modify button");
    act(() => openBtn.click());
    expect(container.querySelector('[data-testid="mock-modify-sow-dialog"]')).not.toBeNull();

    // Late handoff directly into shared store (simulating an unmounted panel's wallet promise resolving)
    act(() => {
      trackPendingOrderModification(
        {
          txHash: `0x${"ab".repeat(32)}`,
          chainId: 8453,
          protocolAddress,
          oldBlueprintHash: OLD_HASH,
          newBlueprintHash: NEW_HASH,
          orderType: "sow",
        },
        { config: { getClient: () => ({}) } as never, queryClient, inBackground: true },
      );
    });

    // Mounted panel reactively closes the matching Modify dialog
    expect(container.querySelector('[data-testid="mock-modify-sow-dialog"]')).toBeNull();
  });

  test("dismisses scoped loading toast even if confirmation reverts while My Orders panel is unmounted", async () => {
    const protocolAddress = "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f" as `0x${string}`;
    renderPanel();

    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Modify"));
    if (!modifyBtn) throw new Error("Expected Modify button");
    act(() => modifyBtn.click());

    act(() => {
      trackPendingOrderModification(
        {
          txHash: `0x${"ee".repeat(32)}`,
          chainId: 8453,
          protocolAddress,
          oldBlueprintHash: OLD_HASH,
          newBlueprintHash: NEW_HASH,
          orderType: "sow",
          loadingToastId: "toast-unmounted-1",
        },
        { config: { getClient: () => ({}) } as never, queryClient, inBackground: true },
      );
    });

    // User switches away from My Orders tab -> panel unmounts completely
    act(() => root.unmount());

    // Transaction reverts structurally (receipt.status === "reverted") while unmounted
    await act(async () => {
      panelFixture.waitForReceiptDeferred?.resolve({
        status: "reverted",
        transactionHash: `0x${"ee".repeat(32)}`,
        logs: [],
      });
      await Promise.resolve();
    });

    expect(panelFixture.toastDismiss).toHaveBeenCalledWith("toast-unmounted-1");
    expect(panelFixture.toastError).toHaveBeenCalledWith("Order modification transaction reverted onchain");
  });
});

test("an unfilled retired order remains readable and cancellable", () => {
  const pipe = encodeFunctionData({
    abi: diamondABI,
    functionName: "advancedPipe",
    args: [[{ target: "0xbb0a41927895F8ca2b4ECCc659ba158735fCF28B", callData: "0x3ca8e1b2", clipboard: "0x0000" }], 0n],
  });
  panelFixture.sowOrders[0].requisition.blueprint.data = encodeFunctionData({
    abi: diamondABI,
    functionName: "advancedFarm",
    args: [[{ callData: pipe, clipboard: "0x" }]],
  });
  renderPanel();
  const buttons = Array.from(container.querySelectorAll("button"));
  expect(container.textContent).toContain("Retired route");
  expect(buttons.find((b) => b.textContent?.includes("Cancel"))?.disabled).toBe(false);
  expect(buttons.find((b) => b.textContent?.includes("Modify"))?.disabled).toBe(true);
});
