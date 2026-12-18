import { Col, Row } from "@/components/Container";
import { Button } from "@/components/ui/Button";
import { diamondABI } from "@/constants/abi/diamondABI";
import { getExplorerLink } from "@/utils/chain";
import { cn } from "@/utils/utils";
import { ArrowRightIcon, CheckCircledIcon, ExternalLinkIcon } from "@radix-ui/react-icons";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { type Log, parseEventLogs } from "viem";
import { base } from "viem/chains";
import { useWaitForTransactionReceipt } from "wagmi";

export const MODIFY_ORDER_AUTO_CLOSE_MS = 3_000;

export interface ExpectedOrderModification {
  protocolAddress: `0x${string}`;
  oldBlueprintHash: `0x${string}`;
  newBlueprintHash: `0x${string}`;
}

export interface PendingOrderModification extends ExpectedOrderModification {
  txHash: `0x${string}`;
  chainId: number;
  orderType: "sow" | "convertUp";
  loadingToastId?: string | number;
}

/**
 * Verifies that a confirmed transaction receipt actually cancelled the original
 * blueprint and published the signed replacement blueprint on the protocol diamond.
 * Prevents wallet-cancelled or replaced transactions (which resolve with
 * status === "success" and zero protocol logs) from showing a false success screen.
 */
export function validateOrderModificationReceipt(
  receipt: { status?: string; logs?: readonly Log[] },
  expected: ExpectedOrderModification | null,
): void {
  if (receipt.status === "reverted") {
    throw new Error("Order modification transaction reverted onchain");
  }
  if (!expected) {
    throw new Error("Unable to verify order modification receipt. Please refresh and check your orders.");
  }

  const targetDiamond = expected.protocolAddress.toLowerCase();
  const oldHash = expected.oldBlueprintHash.toLowerCase();
  const newHash = expected.newBlueprintHash.toLowerCase();
  const logs = [...(receipt.logs ?? [])];

  const cancelledOld = parseEventLogs({
    abi: diamondABI,
    eventName: "CancelBlueprint",
    logs,
  }).some(
    (event) => event.address.toLowerCase() === targetDiamond && event.args.blueprintHash.toLowerCase() === oldHash,
  );

  const publishedNew = parseEventLogs({
    abi: diamondABI,
    eventName: "PublishRequisition",
    logs,
  }).some(
    (event) =>
      event.address.toLowerCase() === targetDiamond && event.args.requisition.blueprintHash.toLowerCase() === newHash,
  );

  if (!cancelledOld || !publishedNew) {
    throw new Error(
      "Transaction confirmed without replacing your order. Please refresh and check your orders before retrying.",
    );
  }
}

/**
 * Renders the aligned green outline ring and "Updated" pill directly over a
 * modified order's bordered <Card>, fading smoothly out on completion.
 */
export function OrderCardHighlightOverlay({ fading }: { fading: boolean }) {
  return (
    <>
      <div
        aria-hidden="true"
        data-order-highlight-ring="true"
        data-fading={fading ? "true" : "false"}
        style={{ transitionDuration: "1200ms" }}
        className={cn(
          "pointer-events-none absolute inset-0 z-10 rounded-xl ring-2 ring-pinto-green-4 shadow-[0_0_24px_rgba(36,102,69,0.22)] transition-opacity ease-out",
          fading ? "opacity-0" : "opacity-100",
        )}
      />
      <div
        data-order-highlight-badge="true"
        style={{ transitionDuration: "1200ms" }}
        className={cn(
          "pointer-events-none absolute -top-2.5 right-4 z-20 px-2.5 py-0.5 rounded-full bg-pinto-green-4 text-white text-xs font-medium shadow-sm transition-opacity ease-out",
          fading ? "opacity-0" : "opacity-100",
        )}
      >
        Updated
      </div>
    </>
  );
}

/**
 * Keeps watching a broadcast order-modification transaction after the user
 * closes the review/modify dialogs or navigates Back, so receipt validation,
 * order refresh, toast notifications, and card highlighting still run on confirmation.
 */
export function PendingOrderModificationTracker({
  pending,
  onConfirmed,
  onFailed,
}: {
  pending: PendingOrderModification;
  onConfirmed: (pending: PendingOrderModification) => void;
  onFailed: (pending: PendingOrderModification) => void;
}) {
  const settledRef = useRef(false);
  const onConfirmedRef = useRef(onConfirmed);
  onConfirmedRef.current = onConfirmed;
  const onFailedRef = useRef(onFailed);
  onFailedRef.current = onFailed;

  const receipt = useWaitForTransactionReceipt({
    hash: pending.txHash,
    chainId: pending.chainId,
    confirmations: pending.chainId === base.id ? 2 : 1,
    pollingInterval: 1_000,
  });

  useEffect(() => {
    if (settledRef.current || !receipt.isSuccess || !receipt.data) return;
    settledRef.current = true;
    if (pending.loadingToastId !== undefined) {
      toast.dismiss(pending.loadingToastId);
    }
    try {
      validateOrderModificationReceipt(receipt.data, pending);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to modify order");
      onFailedRef.current(pending);
      return;
    }

    const explorerLink = getExplorerLink(pending.txHash, pending.chainId);
    toast.success(
      <div className="flex flex-row items-center gap-4">
        <span className="text-pinto-sm">Order modified successfully</span>
        <a
          href={explorerLink}
          target="_blank"
          rel="noopener noreferrer"
          className="h-auto text-s text-pinto-green-4 hover:underline"
        >
          View on Basescan
        </a>
      </div>,
    );
    onConfirmedRef.current(pending);
  }, [receipt.isSuccess, receipt.data, pending]);

  useEffect(() => {
    if (settledRef.current || !receipt.error) return;
    settledRef.current = true;
    if (pending.loadingToastId !== undefined) {
      toast.dismiss(pending.loadingToastId);
    }
    const err = receipt.error as { shortMessage?: string; message?: string };
    toast.error(err.shortMessage || err.message || "Failed to modify order");
    onFailedRef.current(pending);
  }, [receipt.error, pending]);

  return null;
}

interface OrderModificationStepperProps {
  isSigned: boolean;
}

/**
 * Clarifies the two-step modification flow inside "Review Order Modification":
 * Step 1 of 2: Sign the replacement blueprint off-chain.
 * Step 2 of 2: Submit the on-chain transaction to cancel the old order and publish the new one.
 */
export function OrderModificationStepper({ isSigned }: OrderModificationStepperProps) {
  return (
    <Row className="items-center justify-between gap-2 rounded-xl border border-pinto-gray-2 bg-pinto-gray-1/60 px-3.5 py-2.5 mb-3">
      <Row className="items-center gap-2 min-w-0">
        {isSigned ? (
          <CheckCircledIcon className="w-5 h-5 text-pinto-green-4 shrink-0" />
        ) : (
          <span className="flex items-center justify-center w-5 h-5 rounded-full bg-pinto-green-4 text-white text-xs font-medium shrink-0">
            1
          </span>
        )}
        <Col className="gap-0 min-w-0">
          <span className={cn("text-xs font-medium", isSigned ? "text-pinto-green-4" : "text-pinto-secondary")}>
            {isSigned ? "1. Blueprint signed" : "Step 1 of 2: Sign blueprint"}
          </span>
          <span className="text-[11px] text-pinto-light">Offchain signature</span>
        </Col>
      </Row>

      <ArrowRightIcon className="w-3.5 h-3.5 text-pinto-gray-4 shrink-0" />

      <Row className="items-center gap-2 min-w-0">
        <span
          className={cn(
            "flex items-center justify-center w-5 h-5 rounded-full text-xs font-medium shrink-0",
            isSigned ? "bg-pinto-green-4 text-white" : "bg-pinto-gray-2 text-pinto-gray-4",
          )}
        >
          2
        </span>
        <Col className="gap-0 min-w-0">
          <span className={cn("text-xs font-medium", isSigned ? "text-pinto-secondary" : "text-pinto-light")}>
            Step 2 of 2: Modify order
          </span>
          <span className="text-[11px] text-pinto-light">Onchain transaction</span>
        </Col>
      </Row>
    </Row>
  );
}

interface OrderModificationSuccessStateProps {
  orderLabel: string;
  txHash?: `0x${string}`;
  chainId: number;
  autoCloseMs?: number;
  onDone: () => void;
}

/**
 * Displayed inside "Review Order Modification" once the replacement transaction
 * has confirmed on-chain. Counts down and automatically closes both the review
 * dialog and the underlying modify dialog (or immediately when clicking Done).
 */
export function OrderModificationSuccessState({
  orderLabel,
  txHash,
  chainId,
  autoCloseMs = MODIFY_ORDER_AUTO_CLOSE_MS,
  onDone,
}: OrderModificationSuccessStateProps) {
  const [remainingMs, setRemainingMs] = useState(autoCloseMs);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    setRemainingMs(autoCloseMs);
    const startedAt = Date.now();

    const interval = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setRemainingMs(Math.max(0, autoCloseMs - elapsed));
    }, 100);

    const timer = setTimeout(() => {
      onDoneRef.current();
    }, autoCloseMs);

    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [autoCloseMs]);

  const secondsLeft = Math.max(1, Math.ceil(remainingMs / 1000));
  const progressPercent = autoCloseMs > 0 ? Math.max(0, Math.min(100, (remainingMs / autoCloseMs) * 100)) : 0;
  const explorerLink = txHash ? getExplorerLink(txHash, chainId) : undefined;

  return (
    <Col className="items-center text-center gap-4 py-4" role="status" aria-live="polite">
      <div className="flex items-center justify-center w-14 h-14 rounded-full bg-pinto-green-1 text-pinto-green-4">
        <CheckCircledIcon className="w-8 h-8" />
      </div>

      <Col className="gap-1.5 items-center max-w-[28rem]">
        <div className="pinto-h4 font-medium text-pinto-secondary">Order Modified Onchain</div>
        <div className="pinto-sm-light text-pinto-light">
          Your previous {orderLabel} has been cancelled and replaced with your updated order.
        </div>
      </Col>

      {explorerLink && (
        <a
          href={explorerLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 pinto-sm text-pinto-green-4 hover:text-pinto-green-5 hover:underline"
        >
          <span>View transaction on Basescan</span>
          <ExternalLinkIcon className="w-3.5 h-3.5" />
        </a>
      )}

      <Col className="w-full gap-2 pt-2">
        <div className="w-full h-1.5 rounded-full bg-pinto-gray-2 overflow-hidden">
          <div
            className="h-full bg-pinto-green-4 transition-[width] duration-100 ease-linear"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <Row className="justify-between items-center w-full pt-1">
          <span className="pinto-xs text-pinto-light">Closing automatically in {secondsLeft}s...</span>
          <Button variant="gradient" size="lg" rounded="full" onClick={() => onDoneRef.current()} className="px-6">
            Done
          </Button>
        </Row>
      </Col>
    </Col>
  );
}
