import { diamondABI } from "@/constants/abi/diamondABI";
import { MORNING_AUCTION_BLOCKS } from "@/constants/morning";

import { TV } from "@/classes/TokenValue";
import { TokenValue } from "@/classes/TokenValue";
import { Col, Row } from "@/components/Container";
import { Form } from "@/components/Form";
import TooltipSimple from "@/components/TooltipSimple";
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
import { Separator } from "@/components/ui/Separator";
import { MAIN_TOKEN } from "@/constants/tokens";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { useGetTractorTokenStrategyWithBlueprint } from "@/hooks/tractor/useGetTractorTokenStrategy";
import { useReferralCode } from "@/hooks/tractor/useReferralCode";
import useSignTractorBlueprint from "@/hooks/tractor/useSignTractorBlueprint";
import useSowOrderCapacity from "@/hooks/tractor/useSowOrderCapacity";
import useSowOrderV0Calculations from "@/hooks/tractor/useSowOrderV0Calculations";
import useTransaction from "@/hooks/useTransaction";
import {
  PublisherTractorExecution,
  RequisitionEvent,
  SowBlueprintData,
  decodeSowTractorData,
  prepareRequisitionForTxn,
} from "@/lib/Tractor";
import { useGetBlueprintHash } from "@/lib/Tractor/blueprint";
import { defaultSowAmounts, parseSowPinto } from "@/lib/Tractor/sowOrder/sowCapacity";
import { Blueprint, ExtendedTractorTokenStrategy, Requisition, TractorTokenStrategy } from "@/lib/Tractor/types";
import {
  isOrderModificationLocked,
  markOrderModificationBackground,
  reserveOrderModification,
  subscribeOrderModificationResult,
  trackPendingOrderModification,
} from "@/state/tractor/pendingOrderModifications";
import useTractorOperatorAverageTipPaid from "@/state/tractor/useTractorOperatorAverageTipPaid";
import { useFarmerSilo } from "@/state/useFarmerSilo";
import { useChainConstant } from "@/utils/chain";
import { formatter } from "@/utils/format";
import { encodeReferralAddress, isValidReferralCode } from "@/utils/referral";
import { postSanitizedSanitizedValue, sanitizeNumericInputValue, stringEq } from "@/utils/string";
import { tokensEqual } from "@/utils/token";
import { refreshTractorOrders } from "@/utils/tractorQueryRefresh";
import { cn } from "@/utils/utils";
import { ArrowRightIcon } from "@radix-ui/react-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWatch } from "react-hook-form";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { encodeFunctionData } from "viem";
import { useAccount, useChainId, useConfig } from "wagmi";
import { SowOrderV0TokenStrategyDialog } from "../SowOrderDialog";
import {
  OrderModificationStepper,
  OrderModificationSuccessState,
  type PendingOrderModification,
} from "./OrderModificationSuccessState";
import { SowOrderEstimatedTipPaid } from "./Sow/SowOrderEstimatedTipPaid";
import {
  SowOrderEntryFormParametersSummary,
  SowOrderFormAdvancedParametersSummary,
  SowOrderFormButtonRow,
} from "./Sow/SowOrderSharedComponents";
import SowOrderTractorAdvancedForm from "./Sow/SowOrderTractorAdvancedForm";
import SowOrderV0Fields from "./form/SowOrderV0Fields";
import { useSowOrderV0Form, useSowOrderV0State } from "./form/SowOrderV0Schema";
import {
  OperatorTipFormField,
  TractorOperatorTipStrategy,
  getTractorOperatorTipAmountFromPreset,
} from "./form/fields/sharedFields";

interface ModifyTractorOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOrderConfirmed?: () => void;
  onOrderModified?: (newBlueprintHash?: `0x${string}`) => void;
  existingOrder: RequisitionEvent<SowBlueprintData>;
  executions?: PublisherTractorExecution[];
  // pass in as a prop to ensure data is loaded before the dialog is opened
  getStrategyProps: ReturnType<typeof useGetTractorTokenStrategyWithBlueprint>;
  isReconciling?: boolean;
}

export default function ModifyTractorOrderDialog({
  open,
  onOpenChange,
  onOrderConfirmed,
  onOrderModified,
  existingOrder,
  executions,
  getStrategyProps,
  isReconciling = false,
}: ModifyTractorOrderDialogProps) {
  // Data Hooks
  const farmerSilo = useFarmerSilo();
  const { data: averageTipValue = 1 } = useTractorOperatorAverageTipPaid();
  const { form, getMissingFields, getAreAllFieldsValid, prefillValues } = useSowOrderV0Form();
  const { state, orderData, isLoading, handleCreateBlueprint } = useSowOrderV0State();
  const calculations = useSowOrderV0Calculations();
  const [fundingStrategy, fundingTotal, fundingMinimum, fundingTip] = useWatch({
    control: form.control,
    name: ["selectedTokenStrategy", "totalAmount", "minSoil", "operatorTip"],
  });
  const capacity = useSowOrderCapacity(fundingStrategy, fundingTotal, fundingMinimum, fundingTip, open);

  // Local State
  const [showReview, setShowReview] = useState(false);
  const [showTokenSelectionDialog, setShowTokenSelectionDialog] = useState(false);
  const [formStep, setFormStep] = useState<1 | 2 | 3>(1); // MAIN_FORM = 1, REVIEW = 2, ADVANCED = 3
  const [accordionValue, setAccordionValue] = useState<string | undefined>(undefined);
  const [operatorTipPreset, setOperatorTipPreset] = useState<TractorOperatorTipStrategy>("Normal");
  const [referralPopoverOpen, setReferralPopoverOpen] = useState(false);
  const [isEditingTip, setIsEditingTip] = useState(false);
  const [progressBlockMessage, setProgressBlockMessage] = useState<string | null>(null);

  // Draft state management for advanced editing
  const [draftState, setDraftState] = useState<{
    isActive: boolean;
    originalValues: Partial<ReturnType<typeof useSowOrderV0Form>["form"]["getValues"]> | null;
  }>({
    isActive: false,
    originalValues: null,
  });

  // Canonical 6-decimal amount used to detect genuine user edits to totalAmount (ignoring focus/blur comma changes)
  const lastTotalAmountRef = useRef<bigint | undefined>(undefined);
  const dialogContentRef = useRef<HTMLDivElement>(null);

  // Referral code hook
  const [searchParams] = useSearchParams();
  const { referralCode: hookReferralCode, setReferralCode: setHookReferralCode } = useReferralCode();

  // Effects. Pre-fill form with existing order data
  const [didPrefill, setDidPrefill] = useState(false);

  useEffect(() => {
    if (open) return;
    // Reset local modal and draft state when dialog closes; next open re-prefills the form.
    setDidPrefill(false);
    setFormStep(1);
    setShowReview(false);
    setShowTokenSelectionDialog(false);
    setAccordionValue(undefined);
    setOperatorTipPreset("Normal");
    setReferralPopoverOpen(false);
    setIsEditingTip(false);
    setProgressBlockMessage(null);
    setDraftState((prev) => (prev.isActive || prev.originalValues ? { isActive: false, originalValues: null } : prev));
    lastTotalAmountRef.current = undefined;
    form.reset();
  }, [open, form]);

  useEffect(() => {
    if (!open || didPrefill || getStrategyProps.isLoading || !existingOrder.decodedData) return;

    const data = existingOrder.decodedData;
    const tokenStrategy = getStrategyProps.getTokenStrategy(data);

    // Try to extract referral address from existing order
    let referralCodeFromOrder: string | undefined;
    try {
      const decodedResult = decodeSowTractorData(existingOrder.requisition.blueprint.data);
      if (decodedResult && "blueprintData" in decodedResult && decodedResult.referralAddress) {
        // Encode referral address to referral code
        referralCodeFromOrder = encodeReferralAddress(decodedResult.referralAddress);
      }
    } catch (e) {
      console.debug("Could not extract referral address from existing order:", e);
    }

    // Priority: URL param > existing order > hook value
    const refParam = searchParams.get("ref");
    // Fix: searchParams.get() converts + to space, so we need to restore it
    const decodedRef = refParam ? refParam.replace(/ /g, "+") : null;
    const referralCodeCandidate = decodedRef || referralCodeFromOrder || hookReferralCode || "";

    // Only use referral code if it's valid
    const referralCodeToUse =
      referralCodeCandidate && isValidReferralCode(referralCodeCandidate) ? referralCodeCandidate : "";

    if (referralCodeToUse) {
      setHookReferralCode(referralCodeToUse);
    }

    // Determine verified remaining Pinto so partially filled, completed, or unknown-progress orders
    // never silently authorize sowing the entire original total again.
    const progressUnknown =
      "progressUnknown" in existingOrder && Boolean((existingOrder as { progressUnknown?: boolean }).progressUnknown);
    const remainingFromOrder =
      !progressUnknown && "pintosLeftToSow" in existingOrder && existingOrder.pintosLeftToSow instanceof TokenValue
        ? existingOrder.pintosLeftToSow
        : undefined;
    const originalTotal = TokenValue.fromBlockchain(data.sowAmounts.totalAmountToSow, 6);
    const totalSownFromExecutions = (executions ?? []).reduce(
      (acc, exec) => (exec.sowEvent ? acc.add(exec.sowEvent.beans) : acc),
      TokenValue.ZERO,
    );
    const remainingFromExecutions = totalSownFromExecutions.gt(0)
      ? originalTotal.gt(totalSownFromExecutions)
        ? originalTotal.sub(totalSownFromExecutions)
        : TokenValue.ZERO
      : undefined;

    let effectiveTotal = originalTotal;
    if (progressUnknown) {
      setProgressBlockMessage("Unable to verify remaining order amount. Refresh orders and try again.");
    } else {
      const candidates = [remainingFromOrder, remainingFromExecutions].filter(
        (val): val is TokenValue => val !== undefined,
      );
      if (candidates.some((val) => val.lte(0))) {
        setProgressBlockMessage("This order has no remaining Pinto left to Sow.");
      } else {
        setProgressBlockMessage(null);
        for (const candidate of candidates) {
          if (candidate.lt(effectiveTotal)) {
            effectiveTotal = candidate;
          }
        }
      }
    }

    const existingMin = TokenValue.fromBlockchain(data.sowAmounts.minAmountToSowPerSeason, 6);
    const existingMax = TokenValue.fromBlockchain(data.sowAmounts.maxAmountToSowPerSeason, 6);
    const effectiveMin = existingMin.gt(effectiveTotal) ? effectiveTotal : existingMin;
    const effectiveMax = existingMax.gt(effectiveTotal) ? effectiveTotal : existingMax;

    const prefilledTotal = formatter.noDecTrunc(effectiveTotal.toHuman());
    const existingTip = data.operatorParams.operatorTipAmountAsString.replace(/,/g, "");
    lastTotalAmountRef.current = effectiveTotal.toBigInt();

    prefillValues({
      totalAmount: prefilledTotal,
      minSoil: formatter.noDecTrunc(effectiveMin.toHuman()),
      maxPerSeason: formatter.noDecTrunc(effectiveMax.toHuman()),
      temperature: formatter.noDecTrunc(data.minTempAsString),
      podLineLength: formatter.noDecTrunc(data.maxPodlineLengthAsString),
      operatorTip: existingTip,
      customOperatorTip: existingTip,
      morningAuction: data.runBlocksAfterSunrise < BigInt(MORNING_AUCTION_BLOCKS),
      selectedTokenStrategy: tokenStrategy ?? { type: "LOWEST_SEEDS" as const },
      referralCode: referralCodeToUse,
    });
    setOperatorTipPreset("Custom");
    setDidPrefill(true);
  }, [
    open,
    existingOrder,
    executions,
    didPrefill,
    prefillValues,
    getStrategyProps,
    searchParams,
    hookReferralCode,
    setHookReferralCode,
  ]);

  // Keep operatorTip synced with the displayed preset/average/custom value (including after Advanced cancel resets)
  const mainToken = useChainConstant(MAIN_TOKEN);
  const [totalAmount, customOperatorTip] = useWatch({
    control: form.control,
    name: ["totalAmount", "customOperatorTip"],
  });

  useEffect(() => {
    if (!didPrefill) return;
    const tipAmount = getTractorOperatorTipAmountFromPreset(
      operatorTipPreset,
      averageTipValue,
      customOperatorTip,
      mainToken.decimals,
    );
    if (!tipAmount) return;
    const nextTip = tipAmount.toHuman();
    if (fundingTip !== nextTip) {
      form.setValue("operatorTip", nextTip, { shouldValidate: true });
    }
  }, [didPrefill, operatorTipPreset, averageTipValue, customOperatorTip, fundingTip, mainToken.decimals, form]);

  // Sync hook referral code changes to form
  useEffect(() => {
    if (!stringEq(hookReferralCode, form.getValues("referralCode"))) {
      form.setValue("referralCode", hookReferralCode);
    }
  }, [hookReferralCode, form]);

  // Set default values for minSoil and maxPerSeason only when totalAmount changes numerically after prefill
  useEffect(() => {
    if (!didPrefill) return;
    const parsed = parseSowPinto(totalAmount);
    if (parsed === undefined || parsed === lastTotalAmountRef.current) return;
    lastTotalAmountRef.current = parsed;
    const amounts = defaultSowAmounts(totalAmount);
    if (!amounts) return;
    form.setValue("minSoil", amounts.minimum, { shouldValidate: false });
    form.setValue("maxPerSeason", amounts.maximum, { shouldValidate: false });
  }, [didPrefill, totalAmount, form]);

  // Handlers for advanced form
  const handleSetAdvanced = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();

    // Store current form values as original before entering draft mode
    setDraftState({
      isActive: true,
      originalValues: form.getValues(),
    });

    setFormStep(3); // ADVANCED
  };

  const handleAdvancedSubmit = () => {
    // Commit the changes - clear draft state
    setDraftState({
      isActive: false,
      originalValues: null,
    });
    setFormStep(2); // REVIEW
  };

  const handleAdvancedCancel = () => {
    // Revert changes - restore original values
    if (draftState.originalValues) {
      form.reset(draftState.originalValues);
    }

    setDraftState({
      isActive: false,
      originalValues: null,
    });
    setFormStep(2); // REVIEW
  };

  const handleSetAccordionValue = (value: string) => {
    if (accordionValue === "advanced-settings" && formStep === 3) {
      return;
    }
    setAccordionValue(value);
  };

  const handleSetOperatorTipPreset = (preset: TractorOperatorTipStrategy) => {
    const tipAmount = getTractorOperatorTipAmountFromPreset(
      preset,
      averageTipValue,
      form.getValues("customOperatorTip"),
      mainToken.decimals,
    );
    if (tipAmount) {
      form.setValue("operatorTip", tipAmount.toHuman(), { shouldValidate: true });
    }
    setOperatorTipPreset(preset);
  };

  // Callbacks
  // Handle creating the modified order
  const handleNext = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!capacity.canProceed || isEditingTip || Boolean(progressBlockMessage)) return;

    const isValid = await form.trigger();
    if (!isValid) return;

    if (formStep === 1) {
      // MAIN_FORM -> REVIEW
      setFormStep(2);
      return;
    }

    if (formStep === 2) {
      // REVIEW -> Create blueprint and show review dialog
      const existingRunBlocks = existingOrder.decodedData?.runBlocksAfterSunrise;
      const runBlocksAfterSunriseOverride =
        existingRunBlocks !== undefined &&
        form.getValues().morningAuction === existingRunBlocks < BigInt(MORNING_AUCTION_BLOCKS)
          ? existingRunBlocks.toString()
          : undefined;

      await handleCreateBlueprint(form, undefined, {
        runBlocksAfterSunriseOverride,
        onSuccess: () => {
          setShowReview(true);
        },
        onFailure: () => {
          toast.error("Failed to create order");
        },
      });
    }
  };

  // Handle back button
  const handleBack = (e?: React.MouseEvent<HTMLButtonElement>) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (formStep === 2) {
      // REVIEW -> MAIN_FORM
      setFormStep(1);
    } else if (formStep === 3) {
      // ADVANCED -> REVIEW
      handleAdvancedCancel();
    } else {
      // MAIN_FORM -> Close dialog
      onOpenChange(false);
    }
  };

  if (!open) return null;

  const farmerDeposits = farmerSilo.deposits;

  const missingFields = getMissingFields();

  const allFieldsValid = getAreAllFieldsValid();

  const isMissingFields = missingFields.length > 0;

  const nextDisabled =
    isLoading ||
    isReconciling ||
    isEditingTip ||
    Boolean(progressBlockMessage) ||
    isMissingFields ||
    !allFieldsValid ||
    !capacity.canProceed;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogPortal>
          <DialogOverlay className="fixed inset-0 backdrop-blur-[2px] bg-white/50" />
          <DialogContent
            ref={dialogContentRef}
            className="max-w-[35rem] p-6 max-h-[80vh] overflow-y-auto"
            onEscapeKeyDown={(e) => {
              if (dialogContentRef.current?.querySelector('[data-tip-popover-open="true"]')) {
                e.preventDefault();
              }
            }}
          >
            <Col className="gap-6">
              <DialogHeader>
                <DialogTitle>
                  <div className="flex items-center gap-2">
                    <div className="pinto-body font-medium text-pinto-secondary">
                      🚜 Update Conditions for automated Sowing
                    </div>
                    <SowOrderV0Fields.ReferralCodePopover
                      open={referralPopoverOpen}
                      onOpenChange={setReferralPopoverOpen}
                    />
                  </div>
                </DialogTitle>
                <DialogDescription className="pinto-sm-light text-pinto-light pt-2">
                  Update your existing Tractor Order. The current order will be cancelled and a new one will be created
                  with your updated conditions.
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <div className="h-[1px] w-full bg-pinto-gray-2" />
                <div className="flex flex-col gap-6">
                  {formStep === 1 ? (
                    // Step 1 - Main Form
                    <Col className="gap-6 pinto-sm-light text-pinto-light">
                      <SowOrderV0Fields>
                        {/* Sow Using */}
                        <SowOrderV0Fields.TokenStrategy openDialog={() => setShowTokenSelectionDialog(true)} />
                        {/* I want to Sow up to */}
                        {/* Keep the tip editable even when it exceeds available funding. */}
                        <OperatorTipFormField
                          averageTipPaid={averageTipValue}
                          preset={operatorTipPreset}
                          setPreset={handleSetOperatorTipPreset}
                          onEditingChange={setIsEditingTip}
                        />
                        <SowOrderV0Fields.TotalAmount farmerDeposits={farmerDeposits} />
                        {/* Execute when Temperature is at least */}
                        <SowOrderV0Fields.Temperature />
                        {/* Execute during the Morning Auction */}
                        <SowOrderV0Fields.MorningAuction />
                        {/* Pods Display */}
                        <SowOrderV0Fields.PodDisplay onOpenReferralPopover={() => setReferralPopoverOpen(true)} />
                      </SowOrderV0Fields>
                      {progressBlockMessage && (
                        <p role="alert" className="pinto-sm-light text-pinto-red-2">
                          {progressBlockMessage}
                        </p>
                      )}
                      <Row className="gap-6">
                        <Button
                          variant="outline"
                          size="xlargest"
                          rounded="full"
                          className="flex-1 text-pinto-light bg-pinto-gray-1"
                          onClick={handleBack}
                          type="button"
                        >
                          ← Back
                        </Button>
                        <TooltipSimple
                          content={
                            isMissingFields ? (
                              <div className="p-1">
                                <div className="font-medium mb-1">Please fill in the following fields:</div>
                                <ul className="list-disc pl-4 text-sm">
                                  {missingFields.map((field) => (
                                    <li key={field}>{field}</li>
                                  ))}
                                </ul>
                              </div>
                            ) : null
                          }
                          side="top"
                          align="center"
                          disabled={!isMissingFields}
                        >
                          <div className="flex-1">
                            <Button
                              size="xlargest"
                              rounded="full"
                              className={`w-full ${
                                isLoading ? "bg-pinto-gray-2 text-pinto-light" : "bg-pinto-green-4 text-white"
                              }`}
                              disabled={nextDisabled}
                              onClick={handleNext}
                              type="button"
                            >
                              {isLoading ? (
                                <div className="flex items-center gap-2">
                                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white" />
                                </div>
                              ) : (
                                "Next"
                              )}
                            </Button>
                          </div>
                        </TooltipSimple>
                      </Row>
                    </Col>
                  ) : formStep === 2 ? (
                    // Step 2 - Review
                    <Col className="gap-6 w-full">
                      <div className="flex flex-col gap-2">
                        <div className="pinto-body font-medium text-pinto-secondary mb-4">🚜 Review your bid</div>
                        <Separator className="h-[1px] w-full bg-pinto-gray-2" />
                      </div>
                      <Col className="w-full gap-5">
                        <Col className="w-full gap-3">
                          <SowOrderEntryFormParametersSummary />
                          <Accordion
                            className="AccordionRoot"
                            type="single"
                            collapsible
                            value={accordionValue}
                            onValueChange={handleSetAccordionValue}
                          >
                            <AccordionItem
                              className={cn(
                                "AccordionItem",
                                "border-[1px] px-2 border-pinto-gray-2 rounded-md bg-white",
                              )}
                              value="advanced-settings"
                            >
                              <AccordionTrigger
                                className="pinto-sm-light text-pinto-secondary"
                                iconClassName="text-pinto-secondary"
                              >
                                <span>Advanced</span>
                              </AccordionTrigger>
                              <AccordionContent>
                                <SowOrderFormAdvancedParametersSummary toggleEdit={handleSetAdvanced} />
                              </AccordionContent>
                            </AccordionItem>
                          </Accordion>
                          <Col className="gap-2">
                            <OperatorTipFormField
                              averageTipPaid={averageTipValue}
                              preset={operatorTipPreset}
                              setPreset={handleSetOperatorTipPreset}
                              onEditingChange={setIsEditingTip}
                            />
                            <SowOrderEstimatedTipPaid
                              averageTipPaid={averageTipValue}
                              operatorTipPreset={operatorTipPreset}
                            />
                          </Col>
                        </Col>
                      </Col>
                      {progressBlockMessage && <p role="alert">{progressBlockMessage}</p>}
                      {!capacity.canProceed && <p role="alert">{capacity.message}</p>}
                      <SowOrderFormButtonRow
                        handleBack={handleBack}
                        handleNext={handleNext}
                        isLoading={isLoading}
                        disabled={!capacity.canProceed || isEditingTip || Boolean(progressBlockMessage)}
                      />
                    </Col>
                  ) : formStep === 3 ? (
                    // Step 3 - Advanced Form
                    <Col className="gap-6 w-full">
                      <div className="flex flex-col gap-2">
                        <div className="pinto-body font-medium text-pinto-secondary mb-4">🚜 Advanced Parameters</div>
                        <Separator className="h-[1px] w-full bg-pinto-gray-2" />
                      </div>
                      <div className="py-3">
                        <SowOrderTractorAdvancedForm onSubmit={handleAdvancedSubmit} onCancel={handleAdvancedCancel} />
                      </div>
                    </Col>
                  ) : null}
                </div>
                {/* Token Selection Dialog */}
                <SowOrderV0TokenStrategyDialog
                  open={showTokenSelectionDialog}
                  onOpenChange={setShowTokenSelectionDialog}
                  farmerDeposits={farmerDeposits}
                  calculations={calculations}
                />
              </Form>
            </Col>
          </DialogContent>
        </DialogPortal>
      </Dialog>
      {state && orderData && (
        <ModifyTractorOrderReviewDialog
          open={showReview}
          onOpenChange={setShowReview}
          onSuccess={(newBlueprintHash) => {
            onOpenChange(false);
            onOrderModified?.(newBlueprintHash);
          }}
          existingOrder={existingOrder}
          orderData={orderData}
          encodedData={state.encodedData}
          operatorPasteInstrs={state.operatorPasteInstructions}
          blueprint={state.blueprint}
          getStrategyProps={getStrategyProps}
          currentReferralCode={hookReferralCode}
          onConfirmed={onOrderConfirmed}
          isReconciling={isReconciling}
        />
      )}
    </>
  );
}

type OrderData = NonNullable<NonNullable<ReturnType<typeof useSowOrderV0State>>["orderData"]>;

// Create a specialized review dialog for modify operations
interface ModifyTractorOrderReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmed?: () => void;
  onSuccess?: (newBlueprintHash?: `0x${string}`) => void;
  existingOrder: RequisitionEvent<SowBlueprintData>;
  orderData: OrderData;
  encodedData: `0x${string}`;
  operatorPasteInstrs: `0x${string}`[];
  blueprint: Blueprint;
  getStrategyProps: ReturnType<typeof useGetTractorTokenStrategyWithBlueprint>;
  currentReferralCode: string;
  isReconciling?: boolean;
}

export function ModifyTractorOrderReviewDialog({
  open,
  onOpenChange,
  onConfirmed,
  onSuccess,
  existingOrder,
  orderData,
  getStrategyProps,
  blueprint,
  currentReferralCode,
  isReconciling = false,
}: ModifyTractorOrderReviewDialogProps) {
  const { address } = useAccount();
  const chainId = useChainId();
  const wagmiConfig = useConfig();
  const protocolAddress = useProtocolAddress();
  const queryClient = useQueryClient();

  const [confirmedModification, setConfirmedModification] = useState<{
    txHash?: `0x${string}`;
    chainId: number;
    newBlueprintHash?: `0x${string}`;
  } | null>(null);
  const [confirmingTxHash, setConfirmingTxHash] = useState<`0x${string}` | null>(null);
  const valueDiffs = useMemo(
    () => getDiffs(getMapping(existingOrder, orderData, getStrategyProps, currentReferralCode)),
    [existingOrder, orderData, getStrategyProps, currentReferralCode],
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
        orderType: "sow",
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
                  Your existing Tractor Order has been cancelled and replaced with your updated order.
                </DialogDescription>
              </DialogHeader>
              <OrderModificationSuccessState
                orderLabel="Tractor Order"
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
                  <div>Your existing Tractor Order will be cancelled and replaced with this new order.</div>
                </DialogDescription>
              </DialogHeader>
              <div>
                {/* Show a comparison of old vs new */}
                <div className="bg-gray-50 p-4 rounded-lg mb-4">
                  <div className="space-y-4 text-sm">
                    {/* Show all order parameters in single New Order table */}
                    {displayDiffs.modifications.length || displayDiffs.constants.length ? (
                      <div>
                        <h4 className="pinto-body font-medium text-pinto-secondary mb-2">New Order</h4>
                        <Col className="gap-2 pinto-sm-light">
                          {/* Show modifications first */}
                          {displayDiffs.modifications.map(([key, value]) => {
                            return <RenderValueDiff key={`sow-v0-diff-${key}`} {...value} />;
                          })}
                          {/* Show constants after modifications */}
                          {displayDiffs.constants.map(([key, value]) => {
                            return <RenderConstantParam key={`sow-v0-constant-${key}`} {...value} />;
                          })}
                        </Col>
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
                      disabled={isSigning || !displayDiffs.modifications.length}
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
                      disabled={isBusy || isReconciling || !displayDiffs.modifications.length}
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

const RenderValueDiff = (props: ValueDiff<unknown>) => {
  const { label, prev, curr } = props;

  return (
    <Row key={`diff-${label}`} className="justify-between items-center">
      <div className="text-pinto-secondary">{label}</div>
      {typeof prev === "string" ? (
        <RenderStringDiff prev={prev} curr={curr as string} />
      ) : prev instanceof TokenValue ? (
        <RenderDiffTokenValue prev={prev} curr={curr as TokenValue} />
      ) : prev && typeof prev === "object" && "type" in prev ? (
        <RenderTokenStrategyDiff
          prev={prev as ExtendedTractorTokenStrategy}
          curr={curr as ExtendedTractorTokenStrategy}
        />
      ) : null}
    </Row>
  );
};

const RenderConstantParam = (props: ValueDiff<unknown>) => {
  const { label, prev } = props;

  const getConstantParamValue = () => {
    try {
      if (typeof prev === "string") {
        return prev || "N/A";
      } else if (typeof prev === "boolean") {
        return prev ? "Yes" : "No";
      } else if (prev instanceof TokenValue) {
        return formatter.number(prev);
      } else if (prev && typeof prev === "object" && "type" in prev) {
        const strategy = prev as ExtendedTractorTokenStrategy;
        switch (true) {
          case strategy.type === "SPECIFIC_TOKEN":
            return (
              (strategy as { type: "SPECIFIC_TOKEN"; token?: { symbol: string } }).token?.symbol ?? "Unknown Token"
            );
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
};

type RenderDiffProps<T> = Omit<ValueDiff<T>, "label">;

const RenderDiffTokenValue = ({ prev, curr }: RenderDiffProps<TokenValue>) => {
  return (
    <Row className="gap-2">
      <div className="text-pinto-light">{formatter.number(prev)}</div>
      <ArrowRightIcon className="w-3 h-3" />
      <div className="text-pinto-primary">{formatter.number(curr)}</div>
    </Row>
  );
};

const RenderStringDiff = ({ prev, curr }: RenderDiffProps<string>) => {
  return (
    <Row className="gap-2">
      <div className="text-pinto-light">{prev}</div>
      <ArrowRightIcon className="w-3 h-3" />
      <div className="text-pinto-primary">{curr}</div>
    </Row>
  );
};

const RenderTokenStrategyDiff = ({ prev, curr }: RenderDiffProps<ExtendedTractorTokenStrategy>) => {
  const getName = (strategy: ExtendedTractorTokenStrategy) => {
    switch (true) {
      case strategy.type === "SPECIFIC_TOKEN":
        return (strategy as { type: "SPECIFIC_TOKEN"; token?: { symbol: string } }).token?.symbol ?? "Unknown Token";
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
};

const getMapping = (
  requisition: RequisitionEvent<SowBlueprintData>,
  orderData: OrderData,
  getStrategyProps: ReturnType<typeof useGetTractorTokenStrategyWithBlueprint>,
  currentReferralCode: string,
) => {
  const existing = requisition.decodedData;
  if (!existing) return undefined;

  // Extract referral code from existing order
  let existingReferralCode = "";
  try {
    const decodedResult = decodeSowTractorData(requisition.requisition.blueprint.data);
    if (decodedResult && "blueprintData" in decodedResult && decodedResult.referralAddress) {
      existingReferralCode = encodeReferralAddress(decodedResult.referralAddress) || "";
    }
  } catch (e) {
    console.debug("Could not extract referral address from existing order:", e);
  }

  return {
    totalAmount: {
      label: "Total Amount",
      prev: postSanitizedSanitizedValue(existing.sowAmounts.totalAmountToSowAsString, 6).tv,
      curr: postSanitizedSanitizedValue(orderData.totalAmount, 6).tv,
    },
    minSoil: {
      label: "Min Per Season",
      prev: postSanitizedSanitizedValue(existing.sowAmounts.minAmountToSowPerSeasonAsString, 6).tv,
      curr: postSanitizedSanitizedValue(orderData.minSoil, 6).tv,
    },
    maxPerSeason: {
      label: "Max Per Season",
      prev: postSanitizedSanitizedValue(existing.sowAmounts.maxAmountToSowPerSeasonAsString, 6).tv,
      curr: postSanitizedSanitizedValue(orderData.maxPerSeason, 6).tv,
    },
    temperature: {
      label: "Min Temperature",
      prev: postSanitizedSanitizedValue(existing.minTempAsString, 6).tv,
      curr: postSanitizedSanitizedValue(orderData.temperature, 6).tv,
    },
    podLineLength: {
      label: "Max PodLine Length",
      prev: postSanitizedSanitizedValue(existing.maxPodlineLengthAsString, 6).tv,
      curr: postSanitizedSanitizedValue(orderData.podLineLength, 6).tv,
    },
    morningAuction: {
      label: "Morning Auction",
      prev: existing.runBlocksAfterSunrise < BigInt(MORNING_AUCTION_BLOCKS),
      curr: orderData.morningAuction,
    },
    strategy: {
      label: "Funding Source",
      prev: getStrategyProps.getTokenStrategy(existing),
      curr: {
        type: orderData.tokenStrategy,
        ...(orderData.tokenStrategy === "SPECIFIC_TOKEN"
          ? {
              address: orderData.token?.address,
              token: orderData.token,
            }
          : {}),
      } as TractorTokenStrategy,
    },
    operatorTip: {
      label: "Operator Tip",
      prev: postSanitizedSanitizedValue(existing.operatorParams.operatorTipAmountAsString, 6).tv,
      curr: postSanitizedSanitizedValue(orderData.operatorTip, 6).tv,
    },
    referralCode: {
      label: "Referral Code",
      prev: existingReferralCode,
      curr: currentReferralCode,
    },
  };
};

type ValueDiff<T = unknown> = {
  label: string;
  prev: T;
  curr: T;
};

const getDiffs = (mapping: ReturnType<typeof getMapping>) => {
  const modifications: Record<string, ValueDiff> = {};
  const constants: Record<string, ValueDiff> = {};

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
    } else if (typeof prev === "boolean" && typeof curr === "boolean") {
      if (prev !== curr) {
        hasChanged = true;
        valueDiff = {
          label,
          prev: prev ? "Yes" : "No",
          curr: curr ? "Yes" : "No",
        };
      }
    } else if (typeof prev === "string" && typeof curr === "string") {
      if (prev !== curr) {
        hasChanged = true;
        valueDiff = {
          label,
          prev: prev || "N/A",
          curr: curr || "N/A",
        };
      }
    } else if (typeof prev === "object" && prev !== null && "type" in prev) {
      const current = curr as ExtendedTractorTokenStrategy;
      if (
        prev.type !== current.type ||
        (prev.type === "SPECIFIC_TOKEN" && current.type === "SPECIFIC_TOKEN" && !tokensEqual(prev.token, current.token))
      ) {
        hasChanged = true;
        valueDiff = {
          label,
          prev: prev,
          curr: current,
        };
      }
    }

    if (hasChanged && valueDiff) {
      modifications[key] = valueDiff;
    } else {
      // Add to constants section to show unchanged values
      constants[key] = {
        label,
        prev: prev,
        curr: curr,
      };
    }
  }

  return {
    modifications: Object.entries(modifications),
    constants: Object.entries(constants),
  };
};
