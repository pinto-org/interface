// @vitest-environment jsdom

import { TokenValue as TV } from "@/classes/TokenValue";
import ModifyConvertUpOrderReviewDialog from "@/components/Tractor/ConvertUp/ConvertUpModifyOrderReviewDialog";
import { ModifyTractorOrderReviewDialog } from "@/components/Tractor/ModifySowOrderDialog";
import {
  MODIFY_ORDER_AUTO_CLOSE_MS,
  OrderModificationStepper,
  OrderModificationSuccessState,
  validateOrderModificationReceipt,
} from "@/components/Tractor/OrderModificationSuccessState";
import { diamondABI } from "@/constants/abi/diamondABI";
import type { RequisitionEvent, SowBlueprintData } from "@/lib/Tractor";
import type { ConvertUpOrderbookEntry } from "@/lib/Tractor/convertUp/tractor-convert-up-types";
import { resetPendingOrderModificationsForTests } from "@/state/tractor/pendingOrderModifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { type Log, encodeAbiParameters, encodeEventTopics } from "viem";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const PROTOCOL_ADDRESS = "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f" as `0x${string}`;
const OTHER_ADDRESS = "0x000000000000000000000000000000000000dEaD" as `0x${string}`;
const OLD_BLUEPRINT_HASH = `0x${"33".repeat(32)}` as `0x${string}`;
const NEW_BLUEPRINT_HASH = `0x${"11".repeat(32)}` as `0x${string}`;

const fixture = vi.hoisted(() => ({
  writeWithEstimateGas: vi.fn(),
  setSubmitting: vi.fn(),
  submitting: false,
  isConfirming: false,
  waitForReceiptDeferred: undefined as
    | {
        resolve: (receipt: { status: "success" | "reverted"; transactionHash: `0x${string}`; logs: Log[] }) => void;
        reject: (err: Error) => void;
      }
    | undefined,
  txOptions: {} as {
    skipReceiptTracking?: boolean;
    onError?: (error: unknown) => boolean | undefined;
  },
  existingRequisition: {
    blueprint: {
      publisher: "0x0000000000000000000000000000000000000001" as `0x${string}`,
      data: "0x" as `0x${string}`,
      operatorPasteInstrs: [] as `0x${string}`[],
      maxNonce: 1n,
      startTime: 0n,
      endTime: 1n,
    },
    blueprintHash: `0x${"33".repeat(32)}` as `0x${string}`,
    signature: `0x${"44".repeat(65)}` as `0x${string}`,
  },
  signedRequisition: {
    blueprint: {
      publisher: "0x0000000000000000000000000000000000000001" as `0x${string}`,
      data: "0x" as `0x${string}`,
      operatorPasteInstrs: [] as `0x${string}`[],
      maxNonce: 2n,
      startTime: 0n,
      endTime: 1n,
    },
    blueprintHash: `0x${"11".repeat(32)}` as `0x${string}`,
    signature: `0x${"22".repeat(65)}` as `0x${string}`,
  },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastLoading: vi.fn(),
  toastDismiss: vi.fn(),
  refetchFarmerOrders: vi.fn(),
  refreshTractorOrders: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => fixture.toastSuccess(...args),
    error: (...args: unknown[]) => fixture.toastError(...args),
    loading: (...args: unknown[]) => fixture.toastLoading(...args),
    dismiss: (...args: unknown[]) => fixture.toastDismiss(...args),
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
          fixture.waitForReceiptDeferred = {
            resolve: (receipt) => resolve({ blockNumber: 1n, ...receipt }),
            reject,
          };
        },
      ),
  };
});

vi.mock("wagmi", () => ({
  useAccount: () => ({ address: "0x0000000000000000000000000000000000000001" }),
  useChainId: () => 8453,
  useConfig: () => ({ getClient: () => ({}) }),
}));

vi.mock("@/hooks/pinto/useProtocolAddress", () => ({
  useProtocolAddress: () => "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f",
}));

vi.mock("@/hooks/pinto/useTokenMap", () => ({
  useTokenMap: () => ({}),
}));

vi.mock("@/hooks/useTransaction", () => ({
  default: (opts: typeof fixture.txOptions) => {
    fixture.txOptions = opts;
    return {
      writeWithEstimateGas: fixture.writeWithEstimateGas,
      submitting: fixture.submitting,
      isConfirming: fixture.isConfirming,
      setSubmitting: fixture.setSubmitting,
    };
  },
}));

vi.mock("@/hooks/tractor/useSignTractorBlueprint", () => ({
  default: () => ({
    signBlueprint: vi.fn(),
    signedRequisition: fixture.signedRequisition,
    isSigning: false,
  }),
}));

vi.mock("@/lib/Tractor/blueprint", () => ({
  useGetBlueprintHash: () => ({ data: `0x${"11".repeat(32)}` }),
}));

vi.mock("@/state/tractor/useTractorConvertUpOrders", () => ({
  useTractorConvertUpOrderbook: () => ({ refetch: fixture.refetchFarmerOrders }),
}));

vi.mock("@/utils/tractorQueryRefresh", () => ({
  refreshTractorOrders: (...args: unknown[]) => fixture.refreshTractorOrders(...args),
}));

vi.mock("@/lib/Tractor", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/Tractor")>();
  return {
    ...actual,
    prepareRequisitionForTxn: (req: unknown) => req,
  };
});

vi.mock("@/components/ui/Dialog", () => {
  const Dialog = ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div>{children}</div> : null;
  const Wrapper = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    Dialog,
    DialogContent: Wrapper,
    DialogDescription: Wrapper,
    DialogHeader: Wrapper,
    DialogOverlay: Wrapper,
    DialogPortal: Wrapper,
    DialogTitle: Wrapper,
  };
});

vi.mock("@/components/ui/Accordion", () => {
  const Wrapper = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    Accordion: Wrapper,
    AccordionContent: Wrapper,
    AccordionItem: Wrapper,
    AccordionTrigger: Wrapper,
  };
});

function makeCancelBlueprintLog(blueprintHash: `0x${string}`, address: `0x${string}` = PROTOCOL_ADDRESS): Log {
  const topics = encodeEventTopics({
    abi: diamondABI,
    eventName: "CancelBlueprint",
    args: { blueprintHash },
  });
  return {
    address,
    topics,
    data: "0x",
    blockHash: `0x${"00".repeat(32)}`,
    blockNumber: 1n,
    logIndex: 0,
    removed: false,
    transactionHash: `0x${"dd".repeat(32)}`,
    transactionIndex: 0,
  } as unknown as Log;
}

function makePublishRequisitionLog(blueprintHash: `0x${string}`, address: `0x${string}` = PROTOCOL_ADDRESS): Log {
  const publishEvent = diamondABI.find((item) => item.type === "event" && item.name === "PublishRequisition");
  if (!publishEvent || publishEvent.type !== "event") {
    throw new Error("PublishRequisition event missing from diamondABI");
  }
  const topics = encodeEventTopics({
    abi: diamondABI,
    eventName: "PublishRequisition",
  });
  const data = encodeAbiParameters(publishEvent.inputs, [
    {
      blueprint: {
        publisher: "0x0000000000000000000000000000000000000001",
        data: "0x",
        operatorPasteInstrs: [],
        maxNonce: 2n,
        startTime: 0n,
        endTime: 1n,
      },
      blueprintHash,
      signature: `0x${"22".repeat(65)}`,
    },
  ]);
  return {
    address,
    topics,
    data,
    blockHash: `0x${"00".repeat(32)}`,
    blockNumber: 1n,
    logIndex: 1,
    removed: false,
    transactionHash: `0x${"dd".repeat(32)}`,
    transactionIndex: 0,
  } as unknown as Log;
}

const existingConvertUpOrder = {
  requisition: fixture.existingRequisition,
  decodedData: {
    convertUpParams: {
      totalBeanAmountToConvert: TV.fromHuman("1000", 6),
      minBeansConvertPerExecution: TV.fromHuman("100", 6),
      maxBeansConvertPerExecution: TV.fromHuman("500", 6),
      minTimeBetweenConverts: TV.fromHuman("3600", 0),
      minConvertBonusCapacity: TV.fromHuman("0", 6),
      maxGrownStalkPerBdv: TV.fromHuman("10", 6),
      grownStalkPerBdvBonusBid: TV.fromHuman("0", 6),
      maxPriceToConvertUp: TV.fromHuman("1", 6),
      minPriceToConvertUp: TV.fromHuman("0.5", 6),
      maxGrownStalkPerBdvPenalty: TV.fromHuman("1", 6),
      slippageRatio: TV.fromHuman("0.001", 18),
      seedDifference: TV.fromHuman("0", 6),
      lowStalkDeposits: 2,
      sourceTokenIndices: [0],
    },
    opParams: {
      operatorTipAmount: TV.fromHuman("2", 6),
    },
  },
} as unknown as ConvertUpOrderbookEntry;

const updatedConvertUpOrderData = {
  totalBeanAmountToConvert: "1000",
  minBeansConvertPerExecution: "100",
  maxBeansConvertPerExecution: "500",
  minTimeBetweenConverts: "3600",
  minConvertBonusCapacity: "0",
  maxGrownStalkPerBdv: "10",
  grownStalkPerBdvBonusBid: "0",
  maxPriceToConvertUp: "1",
  minPriceToConvertUp: "0.5",
  maxGrownStalkPerBdvPenalty: "1",
  slippageRatio: "0.1",
  seedDifference: "0",
  lowStalkDeposits: 2,
  sourceTokenIndices: [0],
  operatorTip: "6", // modified tip
} as never;

const existingSowOrder = {
  requisition: fixture.existingRequisition,
  requisitionType: "sowBlueprintv0",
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
} as unknown as RequisitionEvent<SowBlueprintData>;

const updatedSowOrderData = {
  totalAmount: "1000",
  minSoil: "100",
  maxPerSeason: "1000",
  temperature: "100",
  podLineLength: "1000000",
  morningAuction: true,
  operatorTip: "6", // modified tip
  tokenStrategy: { type: "LOWEST_SEEDS" as const },
} as never;

const getStrategyProps = {
  getTokenStrategy: () => ({ type: "LOWEST_SEEDS" }),
} as never;

let root: Root;
let container: HTMLDivElement;
let queryClient: QueryClient;

beforeEach(() => {
  resetPendingOrderModificationsForTests();
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  fixture.writeWithEstimateGas.mockReset().mockResolvedValue(`0x${"aa".repeat(32)}`);
  fixture.setSubmitting.mockReset();
  fixture.submitting = false;
  fixture.isConfirming = false;
  fixture.waitForReceiptDeferred = undefined;
  fixture.toastSuccess.mockReset();
  fixture.toastError.mockReset();
  fixture.toastLoading.mockReset().mockReturnValue("loading-toast-1");
  fixture.toastDismiss.mockReset();
  fixture.refetchFarmerOrders.mockReset();
  fixture.refreshTractorOrders.mockReset();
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
});

describe("validateOrderModificationReceipt", () => {
  const expected = {
    protocolAddress: PROTOCOL_ADDRESS,
    oldBlueprintHash: OLD_BLUEPRINT_HASH,
    newBlueprintHash: NEW_BLUEPRINT_HASH,
  };

  test("accepts a receipt with matching CancelBlueprint and PublishRequisition logs from the protocol diamond", () => {
    expect(() =>
      validateOrderModificationReceipt(
        {
          status: "success",
          logs: [makeCancelBlueprintLog(OLD_BLUEPRINT_HASH), makePublishRequisitionLog(NEW_BLUEPRINT_HASH)],
        },
        expected,
      ),
    ).not.toThrow();
  });

  test("rejects a reverted receipt", () => {
    expect(() => validateOrderModificationReceipt({ status: "reverted", logs: [] }, expected)).toThrow(/reverted/i);
  });

  test("rejects a wallet-cancelled or replacement tx that succeeded without protocol events", () => {
    expect(() => validateOrderModificationReceipt({ status: "success", logs: [] }, expected)).toThrow(
      /without replacing your order/i,
    );
  });

  test("rejects when events come from a different contract or have mismatched hashes", () => {
    expect(() =>
      validateOrderModificationReceipt(
        {
          status: "success",
          logs: [
            makeCancelBlueprintLog(OLD_BLUEPRINT_HASH, OTHER_ADDRESS),
            makePublishRequisitionLog(NEW_BLUEPRINT_HASH),
          ],
        },
        expected,
      ),
    ).toThrow(/without replacing your order/i);

    expect(() =>
      validateOrderModificationReceipt(
        {
          status: "success",
          logs: [makeCancelBlueprintLog(NEW_BLUEPRINT_HASH), makePublishRequisitionLog(NEW_BLUEPRINT_HASH)],
        },
        expected,
      ),
    ).toThrow(/without replacing your order/i);
  });
});

describe("OrderModificationStepper", () => {
  test("shows Step 1 of 2 before signing and Step 2 of 2 after signing", () => {
    act(() => {
      root.render(<OrderModificationStepper isSigned={false} />);
    });
    expect(container.textContent).toContain("Step 1 of 2: Sign blueprint");
    expect(container.textContent).toContain("Step 2 of 2: Modify order");

    act(() => {
      root.render(<OrderModificationStepper isSigned={true} />);
    });
    expect(container.textContent).toContain("1. Blueprint signed");
    expect(container.textContent).toContain("Step 2 of 2: Modify order");
  });
});

describe("OrderModificationSuccessState", () => {
  test("counts down and calls onDone automatically after autoCloseMs", async () => {
    vi.useFakeTimers();
    const onDone = vi.fn();

    act(() => {
      root.render(
        <OrderModificationSuccessState
          orderLabel="Tractor Order"
          txHash={`0x${"ab".repeat(32)}`}
          chainId={8453}
          onDone={onDone}
        />,
      );
    });

    expect(container.textContent).toContain("Order Modified Onchain");
    expect(container.textContent).toContain("View transaction on Basescan");
    expect(container.textContent).toContain("Closing automatically in 3s...");
    expect(onDone).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MODIFY_ORDER_AUTO_CLOSE_MS);
    });

    expect(onDone).toHaveBeenCalledOnce();
  });
});

describe("ModifyConvertUpOrderReviewDialog on-chain confirmation & auto-close", () => {
  test("validates replacement logs, updates loading toast staged by phase, and auto-closes passing new hash", async () => {
    vi.useFakeTimers();
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();

    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ModifyConvertUpOrderReviewDialog
            open={true}
            onOpenChange={onOpenChange}
            onSuccess={onSuccess}
            existingOrder={existingConvertUpOrder}
            orderData={updatedConvertUpOrderData}
            encodedData="0x"
            operatorPasteInstrs={[]}
            blueprint={fixture.signedRequisition.blueprint}
            getStrategyProps={getStrategyProps}
          />
        </QueryClientProvider>,
      );
    });

    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Step 2 of 2: Modify Order"),
    );
    if (!modifyBtn) throw new Error("Expected Step 2 of 2: Modify Order button");

    await act(async () => {
      modifyBtn.click();
    });

    expect(fixture.writeWithEstimateGas).toHaveBeenCalledOnce();
    expect(fixture.txOptions.skipReceiptTracking).toBe(true);
    expect(fixture.toastLoading).toHaveBeenNthCalledWith(1, "Submitting order modification...");
    expect(fixture.toastLoading).toHaveBeenNthCalledWith(2, "Confirming order modification onchain...", {
      id: "loading-toast-1",
    });
    expect(fixture.toastSuccess).not.toHaveBeenCalled();

    // Matching CancelBlueprint(OLD) + PublishRequisition(NEW) receipt confirms through single-owner tracker
    await act(async () => {
      fixture.waitForReceiptDeferred?.resolve({
        status: "success",
        transactionHash: `0x${"dd".repeat(32)}`,
        logs: [makeCancelBlueprintLog(OLD_BLUEPRINT_HASH), makePublishRequisitionLog(NEW_BLUEPRINT_HASH)],
      });
      await Promise.resolve();
    });

    expect(fixture.refreshTractorOrders).toHaveBeenCalledOnce();
    expect(fixture.refetchFarmerOrders).toHaveBeenCalledOnce();
    expect(container.textContent).toContain("Order Modified Onchain");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MODIFY_ORDER_AUTO_CLOSE_MS);
    });

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSuccess).toHaveBeenCalledWith(NEW_BLUEPRINT_HASH);
  });

  test("rejects a wallet-cancelled empty-log replacement receipt without showing success screen", async () => {
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();

    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ModifyConvertUpOrderReviewDialog
            open={true}
            onOpenChange={onOpenChange}
            onSuccess={onSuccess}
            existingOrder={existingConvertUpOrder}
            orderData={updatedConvertUpOrderData}
            encodedData="0x"
            operatorPasteInstrs={[]}
            blueprint={fixture.signedRequisition.blueprint}
            getStrategyProps={getStrategyProps}
          />
        </QueryClientProvider>,
      );
    });

    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Step 2 of 2: Modify Order"),
    );
    if (!modifyBtn) throw new Error("Expected Step 2 of 2: Modify Order button");
    await act(async () => modifyBtn.click());

    await act(async () => {
      fixture.waitForReceiptDeferred?.resolve({
        status: "success",
        transactionHash: `0x${"cc".repeat(32)}`,
        logs: [],
      });
      await Promise.resolve();
    });

    expect(container.textContent).not.toContain("Order Modified Onchain");
    expect(fixture.toastError).toHaveBeenCalledWith(expect.stringMatching(/without replacing your order/i));
    expect(onSuccess).not.toHaveBeenCalled();
  });

  test("wallet rejection dismisses only the scoped loading toast and does not clobber useTransaction error toast", async () => {
    fixture.writeWithEstimateGas.mockRejectedValueOnce(new Error("User rejected the request"));

    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ModifyConvertUpOrderReviewDialog
            open={true}
            onOpenChange={vi.fn()}
            onSuccess={vi.fn()}
            existingOrder={existingConvertUpOrder}
            orderData={updatedConvertUpOrderData}
            encodedData="0x"
            operatorPasteInstrs={[]}
            blueprint={fixture.signedRequisition.blueprint}
            getStrategyProps={getStrategyProps}
          />
        </QueryClientProvider>,
      );
    });

    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Step 2 of 2: Modify Order"),
    );
    if (!modifyBtn) throw new Error("Expected Step 2 of 2: Modify Order button");

    await act(async () => {
      modifyBtn.click();
    });

    expect(fixture.toastDismiss).toHaveBeenCalledWith("loading-toast-1");
    expect(fixture.toastDismiss).not.toHaveBeenCalledWith();
    expect(fixture.toastError).not.toHaveBeenCalled();
    expect(fixture.setSubmitting).toHaveBeenLastCalledWith(false);
  });

  test("allows closing while confirming without losing transaction tracking when receipt arrives while closed", async () => {
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();

    const renderReview = (open: boolean) =>
      act(() => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <ModifyConvertUpOrderReviewDialog
              open={open}
              onOpenChange={onOpenChange}
              onSuccess={onSuccess}
              existingOrder={existingConvertUpOrder}
              orderData={updatedConvertUpOrderData}
              encodedData="0x"
              operatorPasteInstrs={[]}
              blueprint={fixture.signedRequisition.blueprint}
              getStrategyProps={getStrategyProps}
            />
          </QueryClientProvider>,
        );
      });

    renderReview(true);

    // Submit the modification tx so pendingModificationRef is populated
    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Modify Order"),
    );
    if (!modifyBtn) throw new Error("Expected Modify Order button");
    await act(async () => {
      modifyBtn.click();
    });

    // Enter confirming state (already confirming via single-owner tracker) and click Close while mounted
    const closeBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Close");
    if (!closeBtn) throw new Error("Expected Close button while confirming");
    expect(closeBtn.disabled).toBe(false);
    act(() => closeBtn.click());
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // Re-render with open=false while tx is still confirming
    renderReview(false);

    // Receipt arrives while review modal is closed -> completes parent close + highlight
    await act(async () => {
      fixture.waitForReceiptDeferred?.resolve({
        status: "success",
        transactionHash: `0x${"dd".repeat(32)}`,
        logs: [makeCancelBlueprintLog(OLD_BLUEPRINT_HASH), makePublishRequisitionLog(NEW_BLUEPRINT_HASH)],
      });
      await Promise.resolve();
    });

    expect(fixture.refreshTractorOrders).toHaveBeenCalledOnce();
    expect(onSuccess).toHaveBeenCalledWith(NEW_BLUEPRINT_HASH);
  });

  test("preserves submitted parameters if draft changes while pending and keeps tracking in background on unmount", async () => {
    const renderReview = (open: boolean, orderData: typeof updatedConvertUpOrderData) =>
      act(() => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <ModifyConvertUpOrderReviewDialog
              open={open}
              onOpenChange={vi.fn()}
              onSuccess={vi.fn()}
              existingOrder={existingConvertUpOrder}
              orderData={orderData}
              encodedData="0x"
              operatorPasteInstrs={[]}
              blueprint={fixture.signedRequisition.blueprint}
              getStrategyProps={getStrategyProps}
            />
          </QueryClientProvider>,
        );
      });

    renderReview(true, updatedConvertUpOrderData);

    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Modify Order"),
    );
    if (!modifyBtn) throw new Error("Expected Modify Order button");
    await act(async () => {
      modifyBtn.click();
    });

    // Close review, change draft tip from 6 -> 99 while confirming, then reopen review
    renderReview(false, { ...(updatedConvertUpOrderData as object), operatorTip: "99" } as never);
    renderReview(true, { ...(updatedConvertUpOrderData as object), operatorTip: "99" } as never);

    // Must still display submitted tip (2 -> 6), NOT unsubmitted draft (99)
    expect(container.textContent).toContain("Operator Tip26");
    expect(container.textContent).not.toContain("99");

    // Unmount review (e.g. user closed parent Modify dialog or clicked Back) -> marks background without dismissing toast
    act(() => root.unmount());
    expect(fixture.toastDismiss).not.toHaveBeenCalledWith("loading-toast-1");

    // Receipt arrives after unmount -> single-owner tracker still validates, dismisses scoped toast, and refreshes!
    await act(async () => {
      fixture.waitForReceiptDeferred?.resolve({
        status: "success",
        transactionHash: `0x${"dd".repeat(32)}`,
        logs: [makeCancelBlueprintLog(OLD_BLUEPRINT_HASH), makePublishRequisitionLog(NEW_BLUEPRINT_HASH)],
      });
      await Promise.resolve();
    });
    expect(fixture.toastDismiss).toHaveBeenCalledWith("loading-toast-1");
    expect(fixture.refreshTractorOrders).toHaveBeenCalledOnce();
  });

  test("clicking Done closes both dialogs immediately without firing onSuccess twice", async () => {
    vi.useFakeTimers();
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();

    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ModifyConvertUpOrderReviewDialog
            open={true}
            onOpenChange={onOpenChange}
            onSuccess={onSuccess}
            existingOrder={existingConvertUpOrder}
            orderData={updatedConvertUpOrderData}
            encodedData="0x"
            operatorPasteInstrs={[]}
            blueprint={fixture.signedRequisition.blueprint}
            getStrategyProps={getStrategyProps}
          />
        </QueryClientProvider>,
      );
    });

    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Modify Order"),
    );
    if (!modifyBtn) throw new Error("Expected Modify Order button");
    await act(async () => modifyBtn.click());

    await act(async () => {
      fixture.waitForReceiptDeferred?.resolve({
        status: "success",
        transactionHash: `0x${"ee".repeat(32)}`,
        logs: [makeCancelBlueprintLog(OLD_BLUEPRINT_HASH), makePublishRequisitionLog(NEW_BLUEPRINT_HASH)],
      });
      await Promise.resolve();
    });

    const doneBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Done");
    if (!doneBtn) throw new Error("Expected Done button");
    act(() => {
      doneBtn.click();
    });

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSuccess).toHaveBeenCalledOnce();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MODIFY_ORDER_AUTO_CLOSE_MS + 500);
    });
    expect(onSuccess).toHaveBeenCalledOnce();
  });
});

describe("ModifyTractorOrderReviewDialog (Sow) on-chain confirmation & auto-close", () => {
  test("validates replacement logs, confirms onchain, and auto-closes passing new blueprint hash", async () => {
    vi.useFakeTimers();
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();

    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ModifyTractorOrderReviewDialog
            open={true}
            onOpenChange={onOpenChange}
            onSuccess={onSuccess}
            existingOrder={existingSowOrder}
            orderData={updatedSowOrderData}
            encodedData="0x"
            operatorPasteInstrs={[]}
            blueprint={fixture.signedRequisition.blueprint}
            getStrategyProps={getStrategyProps}
            currentReferralCode=""
          />
        </QueryClientProvider>,
      );
    });

    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Step 2 of 2: Modify Order"),
    );
    if (!modifyBtn) throw new Error("Expected Step 2 of 2: Modify Order button");

    await act(async () => {
      modifyBtn.click();
    });

    expect(fixture.writeWithEstimateGas).toHaveBeenCalledOnce();
    expect(fixture.txOptions.skipReceiptTracking).toBe(true);
    expect(fixture.toastLoading).toHaveBeenNthCalledWith(1, "Submitting order modification...");
    expect(fixture.toastLoading).toHaveBeenNthCalledWith(2, "Confirming order modification onchain...", {
      id: "loading-toast-1",
    });

    await act(async () => {
      fixture.waitForReceiptDeferred?.resolve({
        status: "success",
        transactionHash: `0x${"dd".repeat(32)}`,
        logs: [makeCancelBlueprintLog(OLD_BLUEPRINT_HASH), makePublishRequisitionLog(NEW_BLUEPRINT_HASH)],
      });
      await Promise.resolve();
    });

    expect(fixture.refreshTractorOrders).toHaveBeenCalledOnce();
    expect(container.textContent).toContain("Order Modified Onchain");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MODIFY_ORDER_AUTO_CLOSE_MS);
    });

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSuccess).toHaveBeenCalledWith(NEW_BLUEPRINT_HASH);
  });
});
