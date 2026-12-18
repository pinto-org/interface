// @vitest-environment jsdom

import { TokenValue as TV } from "@/classes/TokenValue";
import ModifyConvertUpOrderReviewDialog from "@/components/Tractor/ConvertUp/ConvertUpModifyOrderReviewDialog";
import {
  MODIFY_ORDER_AUTO_CLOSE_MS,
  OrderModificationStepper,
  OrderModificationSuccessState,
} from "@/components/Tractor/OrderModificationSuccessState";
import type { ConvertUpOrderbookEntry } from "@/lib/Tractor/convertUp/tractor-convert-up-types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  writeWithEstimateGas: vi.fn(),
  setSubmitting: vi.fn(),
  submitting: false,
  isConfirming: false,
  txOptions: {} as {
    validateReceipt?: (receipt: { status: "success" | "reverted"; transactionHash: `0x${string}` }) => void;
    successCallback?: (receipt?: { status: "success" | "reverted"; transactionHash: `0x${string}` }) => void;
  },
  signedRequisition: {
    blueprint: {
      publisher: "0x0000000000000000000000000000000000000001" as `0x${string}`,
      data: "0x" as `0x${string}`,
      operatorPasteInstrs: [] as `0x${string}`[],
      maxNonce: 1n,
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

vi.mock("wagmi", () => ({
  useAccount: () => ({ address: "0x0000000000000000000000000000000000000001" }),
  useChainId: () => 8453,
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

vi.mock("@/lib/Tractor", () => ({
  LOW_STALK_DEPOSIT_MODES_TO_LABELS: { 2: "Use Last" },
  LowStalkDepositsMode: { USE: 0, OMIT: 1, USE_LAST: 2 },
  prepareRequisitionForTxn: (req: unknown) => req,
}));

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

const existingOrder = {
  requisition: fixture.signedRequisition,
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

const updatedOrderData = {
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

const getStrategyProps = {
  getTokenStrategy: () => ({ type: "LOWEST_SEEDS" }),
} as never;

let root: Root;
let container: HTMLDivElement;
let queryClient: QueryClient;

beforeEach(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  fixture.writeWithEstimateGas.mockReset().mockResolvedValue(`0x${"aa".repeat(32)}`);
  fixture.setSubmitting.mockReset();
  fixture.submitting = false;
  fixture.isConfirming = false;
  fixture.toastSuccess.mockReset();
  fixture.toastError.mockReset();
  fixture.toastLoading.mockReset();
  fixture.toastDismiss.mockReset();
  fixture.refetchFarmerOrders.mockReset();
  fixture.refreshTractorOrders.mockReset();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  queryClient.clear();
  container.remove();
  vi.useRealTimers();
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
  test("does not fire premature success toast on broadcast, shows on-chain success state on receipt, and auto-closes both dialogs", async () => {
    vi.useFakeTimers();
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();

    const renderDialog = () =>
      act(() => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <ModifyConvertUpOrderReviewDialog
              open={true}
              onOpenChange={onOpenChange}
              onSuccess={onSuccess}
              existingOrder={existingOrder}
              orderData={updatedOrderData}
              encodedData="0x"
              operatorPasteInstrs={[]}
              blueprint={fixture.signedRequisition.blueprint}
              getStrategyProps={getStrategyProps}
            />
          </QueryClientProvider>,
        );
      });

    renderDialog();

    // Click Step 2 of 2: Modify Order -> broadcasts tx, must NOT fire premature toast.success or close
    const modifyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Step 2 of 2: Modify Order"),
    );
    if (!modifyBtn) throw new Error("Expected Step 2 of 2: Modify Order button");

    await act(async () => {
      modifyBtn.click();
    });

    expect(fixture.writeWithEstimateGas).toHaveBeenCalledOnce();
    expect(fixture.toastSuccess).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();

    // Reverted receipt must throw in validateReceipt
    expect(() =>
      fixture.txOptions.validateReceipt?.({
        status: "reverted",
        transactionHash: `0x${"cc".repeat(32)}`,
      }),
    ).toThrow(/reverted/i);

    // Confirmed on-chain receipt -> refreshes queries and shows in-dialog success indicator
    act(() => {
      fixture.txOptions.successCallback?.({
        status: "success",
        transactionHash: `0x${"dd".repeat(32)}`,
      });
    });

    expect(fixture.refreshTractorOrders).toHaveBeenCalledOnce();
    expect(fixture.refetchFarmerOrders).toHaveBeenCalledOnce();
    expect(container.textContent).toContain("Order Modified Onchain");
    expect(container.textContent).toContain("View transaction on Basescan");
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();

    // After auto-close delay, BOTH the review dialog and underlying modify dialog close
    await act(async () => {
      await vi.advanceTimersByTimeAsync(MODIFY_ORDER_AUTO_CLOSE_MS);
    });

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSuccess).toHaveBeenCalledWith(fixture.signedRequisition.blueprintHash);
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
            existingOrder={existingOrder}
            orderData={updatedOrderData}
            encodedData="0x"
            operatorPasteInstrs={[]}
            blueprint={fixture.signedRequisition.blueprint}
            getStrategyProps={getStrategyProps}
          />
        </QueryClientProvider>,
      );
    });

    act(() => {
      fixture.txOptions.successCallback?.({
        status: "success",
        transactionHash: `0x${"ee".repeat(32)}`,
      });
    });

    const doneBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Done");
    if (!doneBtn) throw new Error("Expected Done button");
    act(() => {
      doneBtn.click();
    });

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSuccess).toHaveBeenCalledOnce();

    // Advancing timer afterwards must NOT fire a duplicate close
    await act(async () => {
      await vi.advanceTimersByTimeAsync(MODIFY_ORDER_AUTO_CLOSE_MS + 500);
    });
    expect(onSuccess).toHaveBeenCalledOnce();
  });
});
