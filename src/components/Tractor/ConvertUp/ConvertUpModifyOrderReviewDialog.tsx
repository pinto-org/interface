import { diamondABI } from "@/constants/abi/diamondABI";

import { TokenValue } from "@/classes/TokenValue";
import { Col, Row } from "@/components/Container";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/Accordion";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/Dialog";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { useTokenMap } from "@/hooks/pinto/useTokenMap";
import { useGetTractorTokenStrategyWithBlueprint } from "@/hooks/tractor/useGetTractorTokenStrategy";
import useSignTractorBlueprint from "@/hooks/tractor/useSignTractorBlueprint";
import useTransaction from "@/hooks/useTransaction";
import { LOW_STALK_DEPOSIT_MODES_TO_LABELS, LowStalkDepositsMode, prepareRequisitionForTxn } from "@/lib/Tractor";
import { useGetBlueprintHash } from "@/lib/Tractor/blueprint";
import { GROWN_STALK_PER_PDV_DECIMALS, formatGrownStalkLimit } from "@/lib/Tractor/convertUp/grownStalkLimit";
import { ConvertUpOrderbookEntry } from "@/lib/Tractor/convertUp/tractor-convert-up-types";
import { Blueprint, ExtendedTractorTokenStrategy } from "@/lib/Tractor/types";
import {
  isOrderModificationLocked,
  markOrderModificationBackground,
  reserveOrderModification,
  subscribeOrderModificationResult,
  trackPendingOrderModification,
} from "@/state/tractor/pendingOrderModifications";
import { useTractorConvertUpOrderbook } from "@/state/tractor/useTractorConvertUpOrders";
import { formatter } from "@/utils/format";
import { postSanitizedSanitizedValue, stringEq } from "@/utils/string";
import { getTokenIndex } from "@/utils/token";
import { formatConvertSeedDifference } from "@/utils/tractorDisplay";
import { refreshTractorOrders } from "@/utils/tractorQueryRefresh";
import { ArrowRightIcon } from "@radix-ui/react-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { encodeFunctionData } from "viem";
import { useAccount, useChainId, useConfig } from "wagmi";
import { IConvertUpOrderFormContext } from ".";
import {
  OrderModificationStepper,
  OrderModificationSuccessState,
  type PendingOrderModification,
} from "../OrderModificationSuccessState";
import { useConvertUpV0State } from "../form/schema/convertUp.schema";

// ============================================================================
// Types & Interfaces
// ============================================================================

interface ModifyConvertUpOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOrderModified?: () => void;
  existingOrder: ConvertUpOrderbookEntry;
}

interface IModifyConvertUpOrderFormContext extends IConvertUpOrderFormContext {
  onOrderModified?: () => void;
  existingOrder: ConvertUpOrderbookEntry;
  getStrategyProps: ReturnType<typeof useGetTractorTokenStrategyWithBlueprint>;
}

interface ModifyConvertUpOrderReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmed?: () => void;
  onSuccess?: (newBlueprintHash?: `0x${string}`) => void;
  existingOrder: ConvertUpOrderbookEntry;
  isReconciling?: boolean;
  orderData: NonNullable<ReturnType<typeof useConvertUpV0State>["orderData"]>;
  encodedData: `0x${string}`;
  operatorPasteInstrs: `0x${string}`[];
  blueprint: Blueprint;
  getStrategyProps: ReturnType<typeof useGetTractorTokenStrategyWithBlueprint>;
}

type ValueDiff<T = unknown> = {
  label: string;
  prev: T;
  curr: T;
};

type RenderDiffProps<T> = Omit<ValueDiff<T>, "label">;

// ============================================================================
// Review Dialog for Modify Operations
// ============================================================================

export default function ModifyConvertUpOrderReviewDialog({
  open,
  onOpenChange,
  onConfirmed,
  onSuccess,
  existingOrder,
  isReconciling = false,
  orderData,
  getStrategyProps,
  blueprint,
}: ModifyConvertUpOrderReviewDialogProps) {
  const { address } = useAccount();
  const chainId = useChainId();
  const wagmiConfig = useConfig();
  const protocolAddress = useProtocolAddress();
  const queryClient = useQueryClient();
  const farmerOrders = useTractorConvertUpOrderbook({ address });

  // Accordion state for advanced fields
  const [accordionValue, setAccordionValue] = useState<string | undefined>(undefined);
  const [confirmedModification, setConfirmedModification] = useState<{
    txHash?: `0x${string}`;
    chainId: number;
    newBlueprintHash?: `0x${string}`;
  } | null>(null);
  const [confirmingTxHash, setConfirmingTxHash] = useState<`0x${string}` | null>(null);
  const valueDiffs = useMemo(
    () => getDiffs(getMapping(existingOrder, orderData, getStrategyProps)),
    [existingOrder, orderData, getStrategyProps],
  );
  const [submittedDiffs, setSubmittedDiffs] = useState<typeof valueDiffs | null>(null);
  const closedAfterSuccessRef = useRef(false);
  const activeTxHashRef = useRef<`0x${string}` | null>(null);
  const activeNewBlueprintHashRef = useRef<`0x${string}` | undefined>(undefined);
  const awaitingWalletRef = useRef(false);
  const releaseReservationRef = useRef<(() => void) | null>(null);
  const unsubscribeResultRef = useRef<(() => void) | null>(null);
  const loadingToastIdRef = useRef<string | number | undefined>(undefined);
  const isOpenRef = useRef(open);
  isOpenRef.current = open;
  const isMountedRef = useRef(true);

  const releaseReservation = useCallback(() => {
    releaseReservationRef.current?.();
    releaseReservationRef.current = null;
  }, []);

  const dismissLoadingToast = useCallback(() => {
    if (loadingToastIdRef.current !== undefined) {
      toast.dismiss(loadingToastIdRef.current);
      loadingToastIdRef.current = undefined;
    }
  }, []);

  const finishAndCloseWithHash = useCallback(
    (hashOverride?: `0x${string}`) => {
      if (closedAfterSuccessRef.current) return;
      closedAfterSuccessRef.current = true;
      const nextHash = hashOverride ?? confirmedModification?.newBlueprintHash ?? activeNewBlueprintHashRef.current;
      activeTxHashRef.current = null;
      activeNewBlueprintHashRef.current = undefined;
      unsubscribeResultRef.current?.();
      unsubscribeResultRef.current = null;
      releaseReservation();
      setConfirmingTxHash(null);
      setSubmittedDiffs(null);
      dismissLoadingToast();
      onOpenChange(false);
      onSuccess?.(nextHash);
    },
    [confirmedModification?.newBlueprintHash, dismissLoadingToast, onOpenChange, onSuccess, releaseReservation],
  );

  const finishAndClose = useCallback(() => {
    finishAndCloseWithHash();
  }, [finishAndCloseWithHash]);

  // Transaction submission (single-owner receipt polling is handled by pendingOrderModifications)
  const {
    writeWithEstimateGas,
    submitting,
    isConfirming: isWalletPending,
    setSubmitting,
  } = useTransaction({
    successMessage: "Order modified successfully",
    errorMessage: "Failed to modify order",
    dismissLoadingToast,
    skipReceiptTracking: true,
    onError: () => {
      awaitingWalletRef.current = false;
      releaseReservation();
      setSubmittedDiffs(null);
      dismissLoadingToast();
      return false;
    },
  });

  const isConfirming = Boolean(confirmingTxHash || isWalletPending);
  const isBusy = Boolean(submitting || isConfirming);
  const displayDiffs = isBusy && submittedDiffs ? submittedDiffs : valueDiffs;

  useEffect(() => {
    if (!open && !isBusy) {
      setConfirmedModification(null);
      setConfirmingTxHash(null);
      setSubmittedDiffs(null);
      activeTxHashRef.current = null;
      activeNewBlueprintHashRef.current = undefined;
      closedAfterSuccessRef.current = false;
      if (!awaitingWalletRef.current) {
        releaseReservation();
        dismissLoadingToast();
      }
    }
  }, [open, isBusy, dismissLoadingToast, releaseReservation]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      unsubscribeResultRef.current?.();
      unsubscribeResultRef.current = null;
      if (activeTxHashRef.current) {
        // Transfer dialog ownership to background without creating a second Viem observer
        markOrderModificationBackground(activeTxHashRef.current);
        activeTxHashRef.current = null;
        loadingToastIdRef.current = undefined;
        releaseReservation();
        return;
      }
      if (!awaitingWalletRef.current) {
        releaseReservation();
        dismissLoadingToast();
      }
    };
  }, [dismissLoadingToast, releaseReservation]);

  // Use the imported Tractor utilities
  const { data: blueprintHash } = useGetBlueprintHash(blueprint);

  const { signBlueprint, signedRequisition, isSigning } = useSignTractorBlueprint();
  const activeSignedRequisition =
    signedRequisition && blueprintHash && signedRequisition.blueprintHash.toLowerCase() === blueprintHash.toLowerCase()
      ? signedRequisition
      : undefined;

  const handleSignBlueprint = async () => {
    if (isBusy) return;
    if (!blueprintHash) {
      toast.error("Blueprint hash not ready yet, please try again in a moment");
      return;
    }

    await signBlueprint(blueprint, blueprintHash);
  };

  const handleModifyOrder = async () => {
    if (isBusy || isReconciling || isOrderModificationLocked(existingOrder.requisition.blueprintHash)) return;
    if (!address || !protocolAddress) {
      toast.error("Please connect your wallet");
      return;
    }

    if (!activeSignedRequisition?.signature) {
      toast.error("Please sign the blueprint first");
      return;
    }

    let reachedWrite = false;
    const oldBlueprintHash = existingOrder.requisition.blueprintHash;
    const newBlueprintHash = activeSignedRequisition.blueprintHash;
    const txChainId = chainId;
    releaseReservation();
    const release = reserveOrderModification(oldBlueprintHash);
    releaseReservationRef.current = release;
    awaitingWalletRef.current = true;
    try {
      setSubmittedDiffs(valueDiffs);
      activeNewBlueprintHashRef.current = newBlueprintHash;
      setSubmitting(true);
      dismissLoadingToast();
      loadingToastIdRef.current = toast.loading("Submitting order modification...");

      const prevRequisition = prepareRequisitionForTxn(existingOrder.requisition);
      const preparedRequisition = prepareRequisitionForTxn(activeSignedRequisition);

      // Create the farm call data that cancels the old order and creates the new one
      const farmCalls = [
        // Cancel the existing order
        encodeFunctionData({
          abi: diamondABI,
          functionName: "cancelBlueprint",
          args: [prevRequisition],
        }),
        // Create the new order (publish requisition)
        encodeFunctionData({
          abi: diamondABI,
          functionName: "publishRequisition",
          args: [preparedRequisition],
        }),
      ];

      reachedWrite = true;
      const txHash = await writeWithEstimateGas({
        address: protocolAddress,
        abi: diamondABI,
        functionName: "farm",
        args: [farmCalls],
      });
      awaitingWalletRef.current = false;
      setSubmitting(false);

      if (!txHash) {
        release();
        if (releaseReservationRef.current === release) {
          releaseReservationRef.current = null;
        }
        setSubmittedDiffs(null);
        dismissLoadingToast();
        return;
      }

      if (loadingToastIdRef.current !== undefined) {
        toast.loading("Confirming order modification onchain...", { id: loadingToastIdRef.current });
      }

      const pendingTx: PendingOrderModification = {
        protocolAddress,
        oldBlueprintHash,
        newBlueprintHash,
        txHash,
        chainId: txChainId,
        orderType: "convertUp",
        loadingToastId: loadingToastIdRef.current,
      };

      if (!isMountedRef.current) {
        loadingToastIdRef.current = undefined;
        trackPendingOrderModification(pendingTx, {
          config: wagmiConfig,
          queryClient,
          inBackground: true,
        });
        release();
        if (releaseReservationRef.current === release) {
          releaseReservationRef.current = null;
        }
        return;
      }

      activeTxHashRef.current = txHash;
      setConfirmingTxHash(txHash);
      unsubscribeResultRef.current?.();
      unsubscribeResultRef.current = subscribeOrderModificationResult(txHash, {
        onConfirmed: (receipt) => {
          activeTxHashRef.current = null;
          loadingToastIdRef.current = undefined;
          setConfirmingTxHash(null);
          setSubmittedDiffs(null);
          farmerOrders.refetch();
          if (!isOpenRef.current) {
            finishAndCloseWithHash(newBlueprintHash);
            return;
          }
          onConfirmed?.();
          setConfirmedModification({
            txHash: receipt.transactionHash ?? txHash,
            chainId: txChainId,
            newBlueprintHash,
          });
        },
        onFailed: () => {
          activeTxHashRef.current = null;
          loadingToastIdRef.current = undefined;
          setConfirmingTxHash(null);
          setSubmittedDiffs(null);
        },
      });

      // Single-owner receipt waiter owns the lock + toast from here on
      trackPendingOrderModification(pendingTx, {
        config: wagmiConfig,
        queryClient,
        inBackground: false,
      });
      release();
      if (releaseReservationRef.current === release) {
        releaseReservationRef.current = null;
      }
    } catch (error) {
      console.error("Error modifying order:", error);
      awaitingWalletRef.current = false;
      activeTxHashRef.current = null;
      activeNewBlueprintHashRef.current = undefined;
      release();
      if (releaseReservationRef.current === release) {
        releaseReservationRef.current = null;
      }
      setConfirmingTxHash(null);
      setSubmittedDiffs(null);
      dismissLoadingToast();
      if (!reachedWrite) {
        toast.error("Failed to modify order");
      }
      setSubmitting(false);
    }
  };

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && confirmedModification) {
      finishAndClose();
      return;
    }
    if (!nextOpen && !isBusy) {
      activeTxHashRef.current = null;
      dismissLoadingToast();
      setSubmitting(false);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogPortal>
        <DialogOverlay className="fixed inset-0 backdrop-blur-[2px] bg-white/50" />
        <DialogContent className="max-w-[40rem]">
          {confirmedModification ? (
            <Col className="gap-2">
              <DialogHeader className="sr-only">
                <DialogTitle>Order Modified Onchain</DialogTitle>
                <DialogDescription>
                  Your existing Convert Up order has been cancelled and replaced with your updated order.
                </DialogDescription>
              </DialogHeader>
              <OrderModificationSuccessState
                orderLabel="Convert Up order"
                txHash={confirmedModification.txHash}
                chainId={confirmedModification.chainId}
                onDone={finishAndClose}
              />
            </Col>
          ) : (
            <Col className="gap-3">
              <DialogHeader className="">
                <DialogTitle>
                  <div className="pinto-body font-medium text-pinto-secondary">Review Order Modification</div>
                </DialogTitle>
                <DialogDescription className="pinto-sm-light text-pinto-light pt-2">
                  <div>Your existing Convert Up order will be cancelled and replaced with this new order.</div>
                </DialogDescription>
              </DialogHeader>
              <div>
                {/* Show a comparison of old vs new */}
                <div className="bg-gray-50 p-4 rounded-lg mb-4">
                  <div className="space-y-4 text-sm">
                    {/* Check if there are any changes */}
                    {displayDiffs.nonAdvanced.modifications.length || displayDiffs.advanced.modifications.length ? (
                      <div>
                        <h4 className="pinto-body font-medium text-pinto-secondary mb-3">New Order</h4>

                        {/* Non-advanced parameters */}
                        <Col className="gap-2 pinto-sm-light mb-3">
                          {/* Show non-advanced modifications first */}
                          {displayDiffs.nonAdvanced.modifications.map(([key, value]) => {
                            return <RenderValueDiff key={`convertup-v0-diff-${key}`} {...value} />;
                          })}
                          {/* Show non-advanced constants after modifications */}
                          {displayDiffs.nonAdvanced.constants.map(([key, value]) => {
                            return <RenderConstantParam key={`convertup-v0-constant-${key}`} {...value} />;
                          })}
                        </Col>

                        {/* Advanced parameters accordion - only show if there are advanced changes */}
                        {displayDiffs.advanced.modifications.length > 0 && (
                          <Accordion
                            className="AccordionRoot"
                            type="single"
                            collapsible
                            value={accordionValue}
                            onValueChange={setAccordionValue}
                          >
                            <AccordionItem className="AccordionItem" value="advanced-changes">
                              <AccordionTrigger
                                className="pinto-sm-light text-pinto-secondary pt-3"
                                iconClassName="text-pinto-secondary"
                              >
                                <span className="font-medium">Advanced Parameters</span>
                              </AccordionTrigger>
                              <AccordionContent>
                                <Col className="gap-2 pinto-sm-light pt-2">
                                  {/* Show advanced modifications first */}
                                  {displayDiffs.advanced.modifications.map(([key, value]) => {
                                    return <RenderValueDiff key={`convertup-v0-adv-diff-${key}`} {...value} />;
                                  })}
                                  {/* Show advanced constants after modifications */}
                                  {displayDiffs.advanced.constants.map(([key, value]) => {
                                    return <RenderConstantParam key={`convertup-v0-adv-constant-${key}`} {...value} />;
                                  })}
                                </Col>
                              </AccordionContent>
                            </AccordionItem>
                          </Accordion>
                        )}
                      </div>
                    ) : (
                      <div className="pinto-body text-pinto-light text-center h-[2rem] flex items-center justify-center">
                        No changes
                      </div>
                    )}
                  </div>
                </div>

                {/* Two-step signing & submission indicator */}
                <OrderModificationStepper isSigned={Boolean(activeSignedRequisition || isBusy)} />

                {/* Action buttons */}
                <Row className="justify-between items-center">
                  <Button
                    variant="outline"
                    size="xl"
                    rounded="full"
                    onClick={() => handleDialogOpenChange(false)}
                    className="flex-1 mr-2"
                  >
                    {isBusy ? "Close" : "Cancel"}
                  </Button>
                  {!activeSignedRequisition && !isBusy ? (
                    <Button
                      variant="gradient"
                      size="xl"
                      rounded="full"
                      onClick={handleSignBlueprint}
                      disabled={
                        isSigning ||
                        (!displayDiffs.nonAdvanced.modifications.length && !displayDiffs.advanced.modifications.length)
                      }
                      className="flex-1 ml-2"
                    >
                      {isSigning ? (
                        "Signing (1/2)..."
                      ) : (
                        <>
                          <span className="hidden sm:inline">Step 1 of 2: </span>Sign New Order
                        </>
                      )}
                    </Button>
                  ) : (
                    <Button
                      variant="gradient"
                      size="xl"
                      rounded="full"
                      onClick={handleModifyOrder}
                      disabled={
                        isBusy ||
                        isReconciling ||
                        (!displayDiffs.nonAdvanced.modifications.length && !displayDiffs.advanced.modifications.length)
                      }
                      className="flex-1 ml-2"
                    >
                      {isConfirming ? (
                        "Confirming onchain..."
                      ) : submitting ? (
                        "Modifying (2/2)..."
                      ) : (
                        <>
                          <span className="hidden sm:inline">Step 2 of 2: </span>Modify Order
                        </>
                      )}
                    </Button>
                  )}
                </Row>
              </div>
            </Col>
          )}
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}

// ============================================================================
// Diff Rendering Components
// ============================================================================

function RenderValueDiff(props: ValueDiff<unknown>) {
  const { label, prev, curr } = props;

  return (
    <Row key={`diff-${label}`} className="justify-between items-center">
      <div className="text-pinto-secondary">{label}</div>
      {typeof prev === "string" ? (
        <RenderStringDiff prev={prev} curr={curr as string} />
      ) : prev instanceof TokenValue ? (
        <RenderDiffTokenValue prev={prev} curr={curr as TokenValue} />
      ) : typeof prev === "boolean" ? (
        <RenderBooleanDiff prev={prev} curr={curr as boolean} />
      ) : prev && typeof prev === "object" && "type" in prev ? (
        <RenderTokenStrategyDiff
          prev={prev as ExtendedTractorTokenStrategy}
          curr={curr as ExtendedTractorTokenStrategy}
        />
      ) : null}
    </Row>
  );
}

function RenderConstantParam(props: ValueDiff<unknown>) {
  const { label, prev } = props;

  const getConstantParamValue = () => {
    try {
      if (typeof prev === "string") {
        return prev;
      } else if (typeof prev === "boolean") {
        return prev ? "Yes" : "No";
      } else if (typeof prev === "number") {
        return LOW_STALK_DEPOSIT_MODES_TO_LABELS[prev as LowStalkDepositsMode] || prev.toString();
      } else if (prev instanceof TokenValue) {
        return formatter.number(prev);
      } else if (prev && typeof prev === "object" && "type" in prev) {
        const strategy = prev as ExtendedTractorTokenStrategy;
        switch (true) {
          // case strategy.type === "MULTI_TOKENS": {
          // const di = props.curr.
          // }
          case strategy.type === "SPECIFIC_TOKEN":
            return strategy.token?.symbol ?? "Unknown Token";
          case strategy.type === "LOWEST_PRICE":
            return "Token with lowest price";
          default:
            return "Token with lowest Seeds";
        }
      }
    } catch (e) {
      console.debug("Error getting render constant param", e);
    }

    return null;
  };

  return (
    <Row key={`constant-${label}`} className="justify-between items-center">
      <div className="text-pinto-secondary">{label}</div>
      <div className="text-pinto-light">{getConstantParamValue()}</div>
    </Row>
  );
}

function RenderDiffTokenValue({ prev, curr }: RenderDiffProps<TokenValue>) {
  return (
    <Row className="gap-2">
      <div className="text-pinto-light">{formatter.number(prev)}</div>
      <ArrowRightIcon className="w-3 h-3" />
      <div className="text-pinto-primary">{formatter.number(curr)}</div>
    </Row>
  );
}

function RenderStringDiff({ prev, curr }: RenderDiffProps<string>) {
  return (
    <Row className="gap-2">
      <div className="text-pinto-light">{prev}</div>
      <ArrowRightIcon className="w-3 h-3" />
      <div className="text-pinto-primary">{curr}</div>
    </Row>
  );
}

function RenderBooleanDiff({ prev, curr }: RenderDiffProps<boolean>) {
  return (
    <Row className="gap-2">
      <div className="text-pinto-light">{prev ? "Yes" : "No"}</div>
      <ArrowRightIcon className="w-3 h-3" />
      <div className="text-pinto-primary">{curr ? "Yes" : "No"}</div>
    </Row>
  );
}

function RenderTokenStrategyDiff({ prev, curr }: RenderDiffProps<ExtendedTractorTokenStrategy>) {
  const tokenMap = useTokenMap();

  const getName = (strategy: ExtendedTractorTokenStrategy) => {
    switch (true) {
      case strategy.type === "SPECIFIC_TOKEN":
        return strategy.token?.symbol ?? "Unknown Token";
      case strategy.type === "MULTI_TOKENS":
        return strategy.addresses.map((adr) => tokenMap[getTokenIndex(adr)].symbol).join(", ");
      case strategy.type === "LOWEST_PRICE":
        return "Token with lowest price";
      default:
        return "Token with lowest Seeds";
    }
  };

  return (
    <Row className="gap-2">
      <div className="text-pinto-light">{getName(prev)}</div>
      <ArrowRightIcon className="w-3 h-3" />
      <div className="text-pinto-primary">{getName(curr)}</div>
    </Row>
  );
}

// ============================================================================
// Utility Functions
// ============================================================================

// Define which fields are considered advanced
const ADVANCED_FIELDS = new Set([
  "minBeansConvertPerExecution",
  "maxBeansConvertPerExecution",
  "minTimeBetweenConverts",
  "minConvertBonusCapacity",
  "maxGrownStalkPerBdv",
  "maxGrownStalkPerBdvPenalty",
  "seedDifference",
  "slippageRatio",
  "lowStalkDeposits",
]);

function isAdvancedField(key: string): boolean {
  return ADVANCED_FIELDS.has(key);
}

function getMapping(
  existingOrder: ConvertUpOrderbookEntry,
  orderData: NonNullable<ReturnType<typeof useConvertUpV0State>["orderData"]>,
  getStrategyProps: ReturnType<typeof useGetTractorTokenStrategyWithBlueprint>,
) {
  const existing = existingOrder.decodedData;
  if (!existing) return undefined;

  return {
    totalBeanAmountToConvert: {
      label: "Total Convert PDV",
      prev: postSanitizedSanitizedValue(existing.convertUpParams.totalBeanAmountToConvert.toHuman(), 6).tv,
      curr: postSanitizedSanitizedValue(orderData.totalBeanAmountToConvert, 6).tv,
    },
    minBeansConvertPerExecution: {
      label: "Min PDV per Execution",
      prev: postSanitizedSanitizedValue(existing.convertUpParams.minBeansConvertPerExecution.toHuman(), 6).tv,
      curr: postSanitizedSanitizedValue(orderData.minBeansConvertPerExecution, 6).tv,
    },
    maxBeansConvertPerExecution: {
      label: "Max PDV per Execution",
      prev: postSanitizedSanitizedValue(existing.convertUpParams.maxBeansConvertPerExecution.toHuman(), 6).tv,
      curr: postSanitizedSanitizedValue(orderData.maxBeansConvertPerExecution, 6).tv,
    },
    minTimeBetweenConverts: {
      label: "Min Time Between Executions",
      prev: postSanitizedSanitizedValue(existing.convertUpParams.minTimeBetweenConverts.toHuman(), 0).tv,
      curr: postSanitizedSanitizedValue(orderData.minTimeBetweenConverts, 0).tv,
    },
    minConvertBonusCapacity: {
      label: "Min Convert Capacity",
      prev: postSanitizedSanitizedValue(existing.convertUpParams.minConvertBonusCapacity.toHuman(), 6).tv,
      curr: postSanitizedSanitizedValue(orderData.minConvertBonusCapacity, 6).tv,
    },
    maxGrownStalkPerBdv: {
      label: "Max Grown Stalk per PDV",
      prev: formatGrownStalkLimit(existing.convertUpParams.maxGrownStalkPerBdv),
      curr: formatGrownStalkLimit(
        postSanitizedSanitizedValue(orderData.maxGrownStalkPerBdv, GROWN_STALK_PER_PDV_DECIMALS).tv,
      ),
    },
    grownStalkPerBdvBonusBid: {
      label: "Min Grown Stalk Bonus per PDV",
      prev: postSanitizedSanitizedValue(existing.convertUpParams.grownStalkPerBdvBonusBid.toHuman(), 6).tv,
      curr: postSanitizedSanitizedValue(orderData.grownStalkPerBdvBonusBid, 6).tv,
    },
    maxPriceToConvertUp: {
      label: "Max Price",
      prev: postSanitizedSanitizedValue(existing.convertUpParams.maxPriceToConvertUp.toHuman(), 6).tv,
      curr: postSanitizedSanitizedValue(orderData.maxPriceToConvertUp, 6).tv,
    },
    minPriceToConvertUp: {
      label: "Min Price",
      prev: postSanitizedSanitizedValue(existing.convertUpParams.minPriceToConvertUp.toHuman(), 6).tv,
      curr: postSanitizedSanitizedValue(orderData.minPriceToConvertUp, 6).tv,
    },
    maxGrownStalkPerBdvPenalty: {
      label: "Max Grown Stalk Penalty",
      prev: `${existing.convertUpParams.maxGrownStalkPerBdvPenalty.mul(100).toHuman()}%`,
      curr: `${postSanitizedSanitizedValue(orderData.maxGrownStalkPerBdvPenalty, 18).tv.toHuman()}%`,
    },
    slippageRatio: {
      label: "Slippage Tolerance",
      // Decoded orders store a ratio; the editable form stores a percentage.
      prev: `${existing.convertUpParams.slippageRatio.mul(100).toHuman()}%`,
      curr: `${postSanitizedSanitizedValue(orderData.slippageRatio, 18).tv.toHuman()}%`,
    },
    seedDifference: {
      label: "Seed difference check",
      prev: formatConvertSeedDifference(existing.convertUpParams.seedDifference),
      // orderData already contains the effective signed value (zero when unchecked).
      curr: formatConvertSeedDifference(postSanitizedSanitizedValue(orderData.seedDifference, 6, true).tv),
    },
    lowStalkDeposits: {
      label: "Use Low Stalk Deposits",
      prev: existing.convertUpParams.lowStalkDeposits,
      curr: orderData.lowStalkDeposits,
    },
    strategy: {
      label: "Funding Source",
      prev: getStrategyProps.getTokenStrategy(existing.convertUpParams),
      curr: getStrategyProps.getTokenStrategy({ sourceTokenIndices: orderData.sourceTokenIndices }),
    },
    operatorTip: {
      label: "Operator Tip",
      prev: postSanitizedSanitizedValue(existing.opParams.operatorTipAmount.toHuman(), 6).tv,
      curr: postSanitizedSanitizedValue(orderData.operatorTip, 6).tv,
    },
  };
}

function getDiffs(mapping: ReturnType<typeof getMapping>) {
  const nonAdvancedModifications: Record<string, ValueDiff> = {};
  const nonAdvancedConstants: Record<string, ValueDiff> = {};
  const advancedModifications: Record<string, ValueDiff> = {};
  const advancedConstants: Record<string, ValueDiff> = {};

  for (const [key, { label, prev, curr }] of Object.entries(mapping ?? {})) {
    let hasChanged = false;
    let valueDiff: ValueDiff | null = null;

    if (prev instanceof TokenValue && curr instanceof TokenValue) {
      if (!prev.eq(curr)) {
        hasChanged = true;
        valueDiff = {
          label,
          prev: prev,
          curr: curr,
        };
      }
    } else if (
      (typeof prev === "boolean" && typeof curr === "boolean") ||
      (typeof prev === "string" && typeof curr === "string")
    ) {
      if (prev !== curr) {
        hasChanged = true;
        valueDiff = {
          label,
          prev: prev,
          curr: curr,
        };
      }
    } else if (typeof prev === "number" && typeof curr === "number") {
      if (prev !== curr) {
        hasChanged = true;
        valueDiff = {
          label,
          prev: prev,
          curr: curr,
        };
      }
    } else if (typeof prev === "object" && "type" in prev && typeof curr === "object" && "type" in curr) {
      if (prev.type !== curr.type) {
        hasChanged = true;
        valueDiff = { label, prev, curr };
      }

      if ("addresses" in prev && "addresses" in curr) {
        const nonSameLen = prev.addresses.length !== curr.addresses.length;
        // Check if the addresses are different. Order is important here.
        const nonSameAddr = prev.addresses.some((adr, index) => !stringEq(adr, curr.addresses[index]));
        if (nonSameLen || nonSameAddr) {
          hasChanged = true;
          valueDiff = { label, prev, curr };
        }
      }
    }

    // Categorize into advanced/non-advanced
    const isAdvanced = isAdvancedField(key);

    if (hasChanged && valueDiff) {
      if (isAdvanced) {
        advancedModifications[key] = valueDiff;
      } else {
        nonAdvancedModifications[key] = valueDiff;
      }
    } else {
      // Add to constants section to show unchanged values
      const constantDiff = {
        label,
        prev: prev,
        curr: curr,
      };

      if (isAdvanced) {
        advancedConstants[key] = constantDiff;
      } else {
        nonAdvancedConstants[key] = constantDiff;
      }
    }
  }

  return {
    nonAdvanced: {
      modifications: Object.entries(nonAdvancedModifications),
      constants: Object.entries(nonAdvancedConstants),
    },
    advanced: {
      modifications: Object.entries(advancedModifications),
      constants: Object.entries(advancedConstants),
    },
  };
}
