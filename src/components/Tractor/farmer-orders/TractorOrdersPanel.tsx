import { Col } from "@/components/Container";
import EmptyTable from "@/components/EmptyTable";
import ReviewTractorOrderDialog from "@/components/ReviewTractorOrderDialog";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { diamondABI } from "@/constants/abi/diamondABI";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { useGetTractorTokenStrategyWithBlueprint } from "@/hooks/tractor/useGetTractorTokenStrategy";
import useTransaction from "@/hooks/useTransaction";
import { PublisherTractorExecution } from "@/lib/Tractor";
import type { Blueprint } from "@/lib/Tractor";
import {
  subscribeOrderModificationConfirmed,
  usePendingOrderModifications,
} from "@/state/tractor/pendingOrderModifications";
import { useMowPlantHarvestOrders } from "@/state/tractor/useMowPlantHarvestOrders";
import { useTractorConvertUpOrderbook } from "@/state/tractor/useTractorConvertUpOrders";
import usePublisherTractorExecutions, { useMowPlantHarvestHistory } from "@/state/tractor/useTractorExecutions";
import useTractorOperatorAverageTipPaid from "@/state/tractor/useTractorOperatorAverageTipPaid";
import { useTractorSowOrderbook } from "@/state/tractor/useTractorSowOrders";
import { tryExtractErrorMessage } from "@/utils/error";
import { stringEq } from "@/utils/string";
import { refreshTractorOrders } from "@/utils/tractorQueryRefresh";
import { usesRetiredTractorRoute } from "@/utils/tractorRetirement";
import { MayArray } from "@/utils/types.generic";
import { arrayify, cn } from "@/utils/utils";
import { useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useAccount } from "wagmi";
import ModifyConvertUpOrderDialog from "../ModifyConvertUpOrderDialog";
import ModifyTractorOrderDialog from "../ModifySowOrderDialog";
import { MowPlantHarvestHistory } from "../executions/MowPlantHarvestHistory";
import FarmerMowPlantHarvestOrderCard from "./FarmerMowPlantHarvestOrderCard";
import FarmerTractorConvertUpOrderCard from "./FarmerTractorConvertUpOrderCard";
import FarmerTractorSowOrderCard from "./FarmerTractorSowOrderCard";
import {
  MixedOrderFilters,
  MixedOrderSortBy,
  UnifiedTractorOrder,
  isConvertUpOrder,
  isMowPlantHarvestOrder,
  isSowOrder,
} from "./TractorFarmerMixedOrders.types";
import {
  filterUnifiedOrders,
  getConvertUpRemainingBdv,
  getOrderTypeBadge,
  isConvertUpOrderBlockedFromModify,
  sortUnifiedOrders,
  transformConvertUpOrderToUnified,
  transformMowPlantHarvestOrderToUnified,
  transformSowOrderToUnified,
} from "./TractorFarmerMixedOrders.utils";
import { ORDER_TYPE_REGISTRY, OrderType } from "./TractorFarmerOrderTypeRegistry";

const isConvertUpOrderFullyExecuted = (order: UnifiedTractorOrder): boolean => {
  if (!isConvertUpOrder(order)) return false;
  return isConvertUpOrderBlockedFromModify(order.requisition, order.executions);
};

const getOrderProgressFingerprint = (order: UnifiedTractorOrder): string => {
  const isCancelled = Boolean(order.isCancelled);
  const isComplete = Boolean(order.isComplete);
  const execSignature = (order.executions ?? [])
    .map((e) => {
      const amount =
        e.type === "sow" ? e.event?.beans?.toBlockchain?.() ?? "" : e.event?.beansConverted?.toBlockchain?.() ?? "";
      return `${e.blockNumber}:${e.transactionHash.toLowerCase()}:${e.blueprintHash.toLowerCase()}:${amount}`;
    })
    .sort()
    .join(",");
  if (isSowOrder(order)) {
    const req = order.requisition as {
      pintosLeftToSow?: { gt: (other: any) => boolean; lt: (other: any) => boolean; toBlockchain: () => string };
      progressUnknown?: boolean;
      decodedData?: { sowAmounts?: { totalAmountToSow?: bigint } };
    };
    const totalToSowRaw = req.decodedData?.sowAmounts?.totalAmountToSow;
    let effectiveRemainingRaw = req.pintosLeftToSow?.toBlockchain?.() ?? "";
    if (totalToSowRaw !== undefined) {
      const executedRaw = (order.executions ?? []).reduce((sum, e) => {
        if (e.type === "sow" && e.event?.beans) {
          return sum + e.event.beans.toBigInt();
        }
        return sum;
      }, 0n);
      const remainingFromExecs = totalToSowRaw > executedRaw ? totalToSowRaw - executedRaw : 0n;
      const counterRaw = req.pintosLeftToSow ? BigInt(req.pintosLeftToSow.toBlockchain()) : undefined;
      const effective = counterRaw !== undefined && counterRaw < remainingFromExecs ? counterRaw : remainingFromExecs;
      effectiveRemainingRaw = effective.toString();
    }
    return `sow:${isCancelled}:${isComplete}:${order.orderData.amountSown}:${effectiveRemainingRaw}:${Boolean(req.progressUnknown)}:${execSignature}`;
  }
  if (isConvertUpOrder(order)) {
    const remaining = getConvertUpRemainingBdv(order.requisition, order.executions);
    return `convertUp:${isCancelled}:${isComplete}:${order.orderData.convertedBdv}:${remaining?.toBlockchain?.() ?? ""}:${execSignature}`;
  }
  return `other:${isCancelled}:${isComplete}:${execSignature}`;
};

interface TractorOrdersPanelProps {
  orderTypes?: MayArray<OrderType>;
  refreshData?: number;
  onCreateOrder?: () => void;
  sortBy?: MixedOrderSortBy;
  initialFilters?: Partial<MixedOrderFilters>;
}

const ORDER_TYPES: OrderType[] = ["sow", "convertUp", "mowPlantHarvest"];
const HIGHLIGHT_WAIT_TIMEOUT_MS = 30_000;
const HIGHLIGHT_HOLD_MS = 3_800;
const HIGHLIGHT_DURATION_MS = 5_000;

function TractorOrdersPanelGeneric({
  orderTypes: _orderTypes = ORDER_TYPES,
  refreshData,
  onCreateOrder,
  sortBy = "newest",
  initialFilters,
}: TractorOrdersPanelProps) {
  const { address } = useAccount();
  const protocolAddress = useProtocolAddress();
  const getStrategyProps = useGetTractorTokenStrategyWithBlueprint();
  const queryClient = useQueryClient();

  // State for dialogs and filters
  const [selectedOrder, setSelectedOrder] = useState<UnifiedTractorOrder | null>(null);
  const selectedOrderRef = useRef<UnifiedTractorOrder | null>(null);
  selectedOrderRef.current = selectedOrder;
  const [showDialog, setShowDialog] = useState<"review" | "modify" | undefined>(undefined);
  const [rawBlueprintCall, setRawBlueprintCall] = useState<`0x${string}` | null>(null);
  const [pendingHighlightHash, setPendingHighlightHash] = useState<string | null>(null);
  const [activeHighlight, setActiveHighlight] = useState<{ hash: string; fading: boolean } | null>(null);
  const { pending: pendingModifications, lockedOrderHashes } = usePendingOrderModifications();
  const orderCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const scrolledHighlightHashRef = useRef<string | null>(null);

  const orderTypes = useMemo(() => arrayify(_orderTypes), [_orderTypes]);

  // Filtering and sorting state
  const [filters, setFilters] = useState<MixedOrderFilters>({
    orderTypes: orderTypes,
    showCompleted: true,
    showCancelled: false,
    ...initialFilters,
  });
  const [currentSortBy, setCurrentSortBy] = useState<MixedOrderSortBy>(sortBy);

  // Fetch executions for the farmer's orders
  const { data: executions, ...executionsQuery } = usePublisherTractorExecutions(address, !!address);

  const showHistory = orderTypes.length > 1;
  const history = useMowPlantHarvestHistory(address, showHistory);

  // Direct hook composition - call both hooks always
  const { data: sowOrders, ...sowOrdersQuery } = useTractorSowOrderbook({
    address,
    filterOutCompleted: false,
    includeSoilForecast: false,
    enabled: !!address && filters.orderTypes.includes("sow"),
  });

  const { data: convertUpOrders, ...convertUpOrdersQuery } = useTractorConvertUpOrderbook({
    address,
    filterOutCompleted: false,
    enabled: !!address && filters.orderTypes.includes("convertUp"),
  });

  // These orders are read separately, so a failure never hides the other orders.
  const mowPlantHarvestRequested = filters.orderTypes.includes("mowPlantHarvest");
  const { data: mowPlantHarvestOrders, ...mowPlantHarvestQuery } = useMowPlantHarvestOrders(
    address,
    mowPlantHarvestRequested,
  );

  const executionsByHash = useMemo(() => {
    const byHash = executions?.reduce<Record<string, PublisherTractorExecution[]>>((acc, curr) => {
      const key = curr.blueprintHash.toLowerCase();
      if (key in acc) acc[key].push(curr);
      else acc[key] = [curr];
      return acc;
    }, {});
    return byHash;
  }, [executions]);

  const executionsFailedWithoutData = Boolean(address) && Boolean(executionsQuery.error) && executions === undefined;

  // Process and combine orders into unified format
  const unifiedOrders = useMemo(() => {
    const unified: UnifiedTractorOrder[] = [];

    // Process Sow orders
    if (filters.orderTypes.includes("sow") && sowOrders && !executionsFailedWithoutData) {
      sowOrders
        .filter((req) => stringEq(req.requisition.blueprint.publisher, address))
        .forEach((req) => {
          const decodedResult = ORDER_TYPE_REGISTRY.sow.decodeData(req.requisition.blueprint.data);
          if (!decodedResult) {
            return;
          }

          // Handle both unwrapped and wrapped referral formats
          let decodedData: any;
          if ("blueprintData" in decodedResult && typeof decodedResult.blueprintData === "object") {
            // Wrapped referral format: { blueprintData, referralAddress }
            decodedData = decodedResult.blueprintData;
          } else {
            // Regular SowBlueprintData format
            decodedData = decodedResult;
          }

          const reqWithDecodedData = { ...req, decodedData };
          const orderExecutions = executionsByHash?.[req.requisition.blueprintHash.toLowerCase()] || [];

          unified.push(transformSowOrderToUnified(reqWithDecodedData, orderExecutions));
        });
    }
    // Process ConvertUp orders
    if (filters.orderTypes.includes("convertUp") && convertUpOrders && !executionsFailedWithoutData) {
      convertUpOrders
        .filter((req) => stringEq(req.requisition.blueprint.publisher, address))
        .forEach((req) => {
          const decodedData =
            req.decodedData ?? ORDER_TYPE_REGISTRY.convertUp.decodeData(req.requisition.blueprint.data);
          if (!decodedData) {
            return;
          }
          const reqWithDecodedData = { ...req, decodedData };
          const orderExecutions = executionsByHash?.[req.requisition.blueprintHash.toLowerCase()] || [];

          unified.push(transformConvertUpOrderToUnified(reqWithDecodedData, orderExecutions));
        });
    }

    // Process Mow, Plant and Harvest orders
    if (mowPlantHarvestRequested && mowPlantHarvestOrders) {
      unified.push(...mowPlantHarvestOrders.orders.map(transformMowPlantHarvestOrderToUnified));
    }

    // Apply filters and sorting
    const filtered = filterUnifiedOrders(unified, filters);
    return sortUnifiedOrders(filtered, currentSortBy);
  }, [
    sowOrders,
    convertUpOrders,
    mowPlantHarvestRequested,
    mowPlantHarvestOrders,
    executionsFailedWithoutData,
    address,
    filters,
    currentSortBy,
    executionsByHash,
  ]);

  // Loading and error states
  const dataHasLoaded = address ? Boolean(executions !== undefined || executionsQuery.error) : true;
  const loading =
    executionsQuery.isLoading ||
    (filters.orderTypes.includes("sow") && sowOrdersQuery.isLoading) ||
    (filters.orderTypes.includes("convertUp") && convertUpOrdersQuery.isLoading) ||
    (mowPlantHarvestQuery.isLoading && !unifiedOrders.length) ||
    !dataHasLoaded;

  const sowRequested = filters.orderTypes.includes("sow");
  const convertUpRequested = filters.orderTypes.includes("convertUp");
  const sowFailedWithoutData = sowRequested && Boolean(sowOrdersQuery.error) && sowOrders === undefined;
  const convertUpFailedWithoutData =
    convertUpRequested && Boolean(convertUpOrdersQuery.error) && convertUpOrders === undefined;

  const hasAnyRelevantError = Boolean(
    executionsQuery.error ||
      (sowRequested && sowOrdersQuery.error) ||
      (convertUpRequested && convertUpOrdersQuery.error),
  );
  // Any order that did load stays visible, so it can still be cancelled.
  const hasBlockingError = hasAnyRelevantError && !unifiedOrders.length;
  const missingOrders =
    executionsFailedWithoutData || (sowFailedWithoutData && convertUpFailedWithoutData)
      ? "Sow and Convert Up"
      : sowFailedWithoutData
        ? "Sow"
        : convertUpFailedWithoutData
          ? "Convert Up"
          : undefined;
  const hasPartialError = !hasBlockingError && missingOrders !== undefined;
  const hasSowRefreshError = sowRequested && Boolean(sowOrdersQuery.error) && !sowFailedWithoutData;
  const hasConvertUpRefreshError =
    convertUpRequested && Boolean(convertUpOrdersQuery.error) && !convertUpFailedWithoutData;
  const hasExecutionsRefreshError = Boolean(address) && Boolean(executionsQuery.error) && !executionsFailedWithoutData;
  const hasRefreshError =
    !hasBlockingError && (hasExecutionsRefreshError || hasSowRefreshError || hasConvertUpRefreshError);
  const sowHasError = Boolean(executionsQuery.error || (sowRequested && sowOrdersQuery.error));
  const convertUpHasError = Boolean(executionsQuery.error || (convertUpRequested && convertUpOrdersQuery.error));
  const sowReconciling = Boolean(executionsQuery.isFetching || (sowRequested && sowOrdersQuery.isFetching));
  const convertUpReconciling = Boolean(
    executionsQuery.isFetching || (convertUpRequested && convertUpOrdersQuery.isFetching),
  );
  const sowModifyDisabled = sowHasError || sowReconciling;
  const convertUpModifyDisabled = convertUpHasError || convertUpReconciling;

  const retryFailedQueries = useCallback(() => {
    if (executionsQuery.error) void executionsQuery.refetch();
    if (sowRequested && sowOrdersQuery.error) void sowOrdersQuery.refetch();
    if (convertUpRequested && convertUpOrdersQuery.error) void convertUpOrdersQuery.refetch();
  }, [executionsQuery, sowRequested, sowOrdersQuery, convertUpRequested, convertUpOrdersQuery]);

  const [lastRefetchedCounter, setLastRefetchedCounter] = useState<number>(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: only refresh when refresh data counter changes
  useEffect(() => {
    if (refreshData && dataHasLoaded && lastRefetchedCounter !== refreshData) {
      setLastRefetchedCounter(refreshData);
      executionsQuery.refetch();
      if (filters.orderTypes.includes("sow")) {
        sowOrdersQuery.refetch();
      }
      if (filters.orderTypes.includes("convertUp")) {
        convertUpOrdersQuery.refetch();
      }
      if (mowPlantHarvestRequested) {
        mowPlantHarvestQuery.refetch();
      }
    }
  }, [refreshData, dataHasLoaded, filters.orderTypes]);

  // Transaction handling for cancel order
  const { writeWithEstimateGas, setSubmitting, submitting, isConfirming } = useTransaction({
    successMessage: "Order cancelled successfully",
    errorMessage: "Failed to cancel order",
    successCallback: useCallback(() => {
      // Invalidate tractor-related queries to refresh order data
      void refreshTractorOrders(queryClient);
    }, [queryClient]),
  });

  const handleCancelOrder = async (order: UnifiedTractorOrder, e: React.MouseEvent) => {
    setSubmitting(true);
    e.stopPropagation();

    if (!address) {
      throw new Error("Signer required.");
    }

    if (order.isCancelled) {
      throw new Error("Order already cancelled");
    }

    toast.loading("Cancelling order...");

    // Use the appropriate config's preparation function
    const config = ORDER_TYPE_REGISTRY[order.type];
    if (!config.prepareForCancellation) {
      throw new Error(`No cancellation handler for order type: ${order.type}`);
    }
    const preparedRequisition = config.prepareForCancellation(order.requisition as any);

    try {
      return writeWithEstimateGas({
        address: protocolAddress,
        abi: diamondABI,
        functionName: "cancelBlueprint",
        args: [preparedRequisition],
      });
    } catch (error) {
      console.error("Error cancelling blueprint:", error);
      toast.error(tryExtractErrorMessage(error, "Failed to cancel order"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleOrderClick = useCallback((order: UnifiedTractorOrder) => {
    setSelectedOrder(order);
    setRawBlueprintCall(order.requisition.requisition.blueprint.data);

    // Extract the raw blueprint call data if available

    setShowDialog("review");
  }, []);

  const confirmedModifyHashRef = useRef<string | null>(null);

  const handleModifyClick = useCallback(
    (order: UnifiedTractorOrder) => {
      if (
        usesRetiredTractorRoute(order.requisition.requisition.blueprint.data) ||
        (isSowOrder(order) && sowModifyDisabled) ||
        (isConvertUpOrder(order) && (convertUpModifyDisabled || isConvertUpOrderFullyExecuted(order)))
      ) {
        return;
      }
      confirmedModifyHashRef.current = null;
      setSelectedOrder(order);
      setShowDialog("modify");
    },
    [sowModifyDisabled, convertUpModifyDisabled],
  );

  // Close any open modification dialog immediately if the wallet changes, if its underlying
  // progress refresh errors, or if a settled refresh updates that order's remaining progress.
  // Skip closing when the user's own modification tx is in-flight or displaying its foreground
  // success state, and wait for the relevant orderbook to settle across season transitions.
  useEffect(() => {
    if (showDialog !== "modify" || !selectedOrder) return;
    if (!address || !stringEq(selectedOrder.publisher, address)) {
      confirmedModifyHashRef.current = null;
      setShowDialog(undefined);
      setSelectedOrder(null);
      return;
    }

    const selectedHash = selectedOrder.requisition.requisition.blueprintHash.toLowerCase();
    if (lockedOrderHashes.has(selectedHash) || confirmedModifyHashRef.current === selectedHash) {
      return;
    }

    const hasProgressError =
      (isSowOrder(selectedOrder) && sowHasError) || (isConvertUpOrder(selectedOrder) && convertUpHasError);
    if (hasProgressError) {
      setShowDialog(undefined);
      setSelectedOrder(null);
      toast.error("Order progress could not be refreshed. Please retry before modifying.");
      return;
    }

    const relevantOrderbookLoading =
      (isSowOrder(selectedOrder) && sowOrders === undefined) ||
      (isConvertUpOrder(selectedOrder) && convertUpOrders === undefined);
    if (relevantOrderbookLoading) return;

    const liveOrder = unifiedOrders.find(
      (order) => order.requisition.requisition.blueprintHash.toLowerCase() === selectedHash,
    );
    if (!liveOrder || getOrderProgressFingerprint(liveOrder) !== getOrderProgressFingerprint(selectedOrder)) {
      setShowDialog(undefined);
      setSelectedOrder(null);
      toast.info("This order's execution progress updated. Please reopen Modify to use the latest remaining amount.");
    }
  }, [
    showDialog,
    selectedOrder,
    lockedOrderHashes,
    address,
    sowHasError,
    convertUpHasError,
    sowOrders,
    convertUpOrders,
    unifiedOrders,
  ]);

  // Bounded wait when a replacement order takes longer to arrive after refetch.
  useEffect(() => {
    if (!pendingHighlightHash) return;
    const waitTimer = setTimeout(() => {
      setPendingHighlightHash((current) => (current === pendingHighlightHash ? null : current));
    }, HIGHLIGHT_WAIT_TIMEOUT_MS);
    return () => clearTimeout(waitTimer);
  }, [pendingHighlightHash]);

  // Promote pending highlight to active once the replacement card is actually mounted.
  useEffect(() => {
    if (!pendingHighlightHash || loading || hasBlockingError) return;
    const isOrderPresent = unifiedOrders.some(
      (order) => order.requisition.requisition.blueprintHash.toLowerCase() === pendingHighlightHash,
    );
    if (!isOrderPresent || !orderCardRefs.current.has(pendingHighlightHash)) return;
    setActiveHighlight({ hash: pendingHighlightHash, fading: false });
    setPendingHighlightHash(null);
  }, [pendingHighlightHash, unifiedOrders, loading, hasBlockingError]);

  // Scroll the newly modified order into view once, hold the highlight, then fade it out.
  // Intentionally decoupled from `unifiedOrders` so background refetches never restart timers,
  // while preserving pending scroll/highlight if a loading cycle temporarily unmounts the list
  // before the card has been scrolled into view.
  const activeHighlightHash = activeHighlight?.hash ?? null;
  useEffect(() => {
    if (!activeHighlightHash) return;

    if (loading || hasBlockingError) {
      if (scrolledHighlightHashRef.current !== activeHighlightHash) {
        setActiveHighlight(null);
        setPendingHighlightHash(activeHighlightHash);
      }
      return;
    }

    const rafId =
      scrolledHighlightHashRef.current === activeHighlightHash
        ? null
        : requestAnimationFrame(() => {
            const targetEl = orderCardRefs.current.get(activeHighlightHash);
            if (targetEl && typeof targetEl.scrollIntoView === "function") {
              scrolledHighlightHashRef.current = activeHighlightHash;
              targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
            }
          });

    const fadeTimer = setTimeout(() => {
      setActiveHighlight((current) =>
        current && current.hash === activeHighlightHash ? { ...current, fading: true } : current,
      );
    }, HIGHLIGHT_HOLD_MS);

    const clearTimer = setTimeout(() => {
      setActiveHighlight((current) => (current?.hash === activeHighlightHash ? null : current));
    }, HIGHLIGHT_DURATION_MS);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      clearTimeout(fadeTimer);
      clearTimeout(clearTimer);
    };
  }, [activeHighlightHash, loading, hasBlockingError]);

  const highlightModifiedOrder = useCallback((newBlueprintHash?: `0x${string}`) => {
    if (!newBlueprintHash) return;
    const normalized = newBlueprintHash.toLowerCase();
    scrolledHighlightHashRef.current = null;
    setActiveHighlight(null);
    setPendingHighlightHash(normalized);
  }, []);

  const refetchExecutionsRef = useRef(executionsQuery.refetch);
  refetchExecutionsRef.current = executionsQuery.refetch;
  const refetchSowOrdersRef = useRef(sowOrdersQuery.refetch);
  refetchSowOrdersRef.current = sowOrdersQuery.refetch;
  const refetchConvertUpOrdersRef = useRef(convertUpOrdersQuery.refetch);
  refetchConvertUpOrdersRef.current = convertUpOrdersQuery.refetch;

  // Close any open Modify dialog if a background modification for the same order
  // is running (e.g. ConvertUp Back -> Review or late wallet handoff after a tab switch).
  useEffect(() => {
    if (showDialog !== "modify" || !selectedOrder) return;
    const selectedHash = selectedOrder.requisition.requisition.blueprintHash.toLowerCase();
    if (pendingModifications.some((item) => item.inBackground && stringEq(item.oldBlueprintHash, selectedHash))) {
      setShowDialog(undefined);
      setSelectedOrder(null);
    }
  }, [pendingModifications, showDialog, selectedOrder]);

  useEffect(() => {
    return subscribeOrderModificationConfirmed((pending) => {
      refetchExecutionsRef.current();
      if (pending.orderType === "sow" && filters.orderTypes.includes("sow")) {
        refetchSowOrdersRef.current();
      } else if (pending.orderType === "convertUp" && filters.orderTypes.includes("convertUp")) {
        refetchConvertUpOrdersRef.current();
      }
      if (
        selectedOrderRef.current &&
        stringEq(selectedOrderRef.current.requisition.requisition.blueprintHash, pending.oldBlueprintHash)
      ) {
        setShowDialog(undefined);
        setSelectedOrder(null);
      }
      highlightModifiedOrder(pending.newBlueprintHash);
    });
  }, [filters.orderTypes, highlightModifiedOrder]);

  if (!address) {
    return (
      <EmptyContainer>
        <div className="pinto-body-light text-pinto-light">Connect your wallet to view your Tractor Orders</div>
      </EmptyContainer>
    );
  }

  let bodyContent: React.ReactNode;
  if (loading || (showHistory && !unifiedOrders.length && history.isLoading)) {
    bodyContent = (
      <EmptyContainer>
        <div className="pinto-body-light text-pinto-light">Loading Tractor Orders...</div>
        <Skeleton className="h-6 w-48" />
      </EmptyContainer>
    );
  } else if (hasBlockingError) {
    bodyContent = (
      <EmptyContainer>
        <div className="pinto-h4 text-pinto-red-2">Error Loading Tractor Orders</div>
        <Button variant="outline" size="sm" onClick={retryFailedQueries}>
          Retry
        </Button>
      </EmptyContainer>
    );
  } else if (!unifiedOrders.length) {
    bodyContent =
      showHistory && history.data?.executions.length ? null : (
        <EmptyTable type="tractor" onTractorClick={onCreateOrder} />
      );
  } else {
    bodyContent = (
      <div className="flex flex-col gap-4 w-full">
        {(hasPartialError || hasRefreshError) && (
          <div className="flex items-center justify-between gap-3 rounded-[0.75rem] border border-pinto-red-2/30 bg-pinto-red-1/10 px-4 py-2.5 text-pinto-red-2">
            <span className="pinto-sm">
              {hasPartialError
                ? `Some ${missingOrders} Tractor orders could not be loaded.`
                : "Could not refresh latest Tractor order progress. Modifying orders is paused until data refreshes."}
            </span>
            <Button variant="outline" size="sm" onClick={retryFailedQueries}>
              Retry
            </Button>
          </div>
        )}
        {/* Filter and Sort Controls (if enabled) */}
        {/* Orders List */}
        {unifiedOrders.map((order, index) => {
          const badge = getOrderTypeBadge(order.type);
          const orderHashLower = order.requisition.requisition.blueprintHash.toLowerCase();
          const isHighlighted = activeHighlight?.hash === orderHashLower;
          const retired = usesRetiredTractorRoute(order.requisition.requisition.blueprint.data);
          const isHighlightFading = isHighlighted && Boolean(activeHighlight?.fading);

          return (
            <div
              key={`order-${order.id}-${index}`}
              ref={(el) => {
                if (el) {
                  orderCardRefs.current.set(orderHashLower, el);
                } else {
                  orderCardRefs.current.delete(orderHashLower);
                }
              }}
              data-highlighted-order={isHighlighted ? "true" : undefined}
              className="relative"
            >
              {/* Order type badge */}
              {orderTypes.length > 1 && (
                <div className="absolute -top-2 left-4 z-10">
                  <div className={`px-2 py-1 rounded-md text-xs font-medium border ${badge.className}`}>
                    <span className="mr-1">{badge.icon}</span>
                    {badge.label}
                  </div>
                </div>
              )}

              <div className={cn(orderTypes.length > 1 && "mt-3")}>
                {retired && !order.isCancelled && !order.isComplete && (
                  <p className="mb-2 rounded-lg bg-pinto-gray-1 p-3 text-sm text-pinto-gray-5">
                    <strong>Retired route.</strong> This order can no longer run. Your deposits are unchanged. Cancel
                    this order before creating a new one.
                  </p>
                )}
                {isSowOrder(order) && (
                  <FarmerTractorSowOrderCard
                    req={order.requisition}
                    executions={order.executions}
                    getStrategyProps={getStrategyProps}
                    onOrderClick={() => handleOrderClick(order)}
                    onModifyClick={() => handleModifyClick(order)}
                    onCancelClick={(_, e) => handleCancelOrder(order, e)}
                    isSubmitting={submitting}
                    isConfirming={isConfirming || lockedOrderHashes.has(orderHashLower)}
                    isModifyDisabled={retired || sowModifyDisabled}
                    isHighlighted={isHighlighted}
                    isHighlightFading={isHighlightFading}
                  />
                )}

                {isConvertUpOrder(order) && (
                  <FarmerTractorConvertUpOrderCard
                    req={order.requisition}
                    executions={order.executions}
                    getStrategyProps={getStrategyProps}
                    onOrderClick={() => handleOrderClick(order)}
                    onModifyClick={() => handleModifyClick(order)}
                    onCancelClick={(_, e) => handleCancelOrder(order, e)}
                    isSubmitting={submitting}
                    isConfirming={isConfirming || lockedOrderHashes.has(orderHashLower)}
                    isModifyDisabled={retired || convertUpModifyDisabled || isConvertUpOrderFullyExecuted(order)}
                    isHighlighted={isHighlighted}
                    isHighlightFading={isHighlightFading}
                  />
                )}

                {isMowPlantHarvestOrder(order) && (
                  <FarmerMowPlantHarvestOrderCard
                    req={order.requisition}
                    onOrderClick={() => handleOrderClick(order)}
                    onCancelClick={(e) => handleCancelOrder(order, e)}
                    isSubmitting={submitting}
                    isConfirming={isConfirming}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <>
      {(mowPlantHarvestQuery.isError || mowPlantHarvestOrders?.incomplete) && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-[0.75rem] border border-pinto-red-2/30 bg-pinto-red-1/10 px-4 py-2.5 text-pinto-red-2">
          <span className="pinto-sm" role="status">
            {mowPlantHarvestOrders
              ? "Some Mow, Plant and Harvest orders may be missing or out of date."
              : "Your Mow, Plant and Harvest orders could not be loaded."}
          </span>
          <Button variant="outline" size="sm" onClick={() => void mowPlantHarvestQuery.refetch()}>
            Retry
          </Button>
        </div>
      )}
      {bodyContent}
      {showHistory && (
        <MowPlantHarvestHistory
          executions={history.data?.executions ?? []}
          incomplete={history.isError || !!history.data?.incomplete}
        />
      )}

      {/* Review Dialog */}
      {selectedOrder && (selectedOrder.requisition as any).decodedData && (
        <ReviewTractorOrderDialog
          open={showDialog === "review"}
          onOpenChange={(val) => setShowDialog(val ? "review" : undefined)}
          orderData={(ORDER_TYPE_REGISTRY[selectedOrder.type] as any).transformOrderData(
            selectedOrder.requisition,
            getStrategyProps,
          )}
          encodedData={rawBlueprintCall || (selectedOrder.requisition as any).requisition.blueprint.data}
          operatorPasteInstrs={[...(selectedOrder.requisition as any).requisition.blueprint.operatorPasteInstrs]}
          blueprint={adaptBlueprintForDialog((selectedOrder.requisition as any).requisition.blueprint)}
          isViewOnly={true}
          executionHistory={(executions ?? []).filter((exec) =>
            stringEq(exec.blueprintHash, (selectedOrder.requisition as any).requisition.blueprintHash),
          )}
        />
      )}

      {/* Modify Dialogs */}
      {selectedOrder && showDialog === "modify" && (
        <>
          {isSowOrder(selectedOrder) &&
            (!sowHasError ||
              lockedOrderHashes.has(selectedOrder.requisition.requisition.blueprintHash.toLowerCase()) ||
              confirmedModifyHashRef.current === selectedOrder.requisition.requisition.blueprintHash.toLowerCase()) && (
              <ModifyTractorOrderDialog
                open={showDialog === "modify"}
                isReconciling={sowReconciling}
                onOrderConfirmed={() => {
                  confirmedModifyHashRef.current = selectedOrder.requisition.requisition.blueprintHash.toLowerCase();
                }}
                onOpenChange={(val) => {
                  setShowDialog(val ? "modify" : undefined);
                  if (!val) {
                    confirmedModifyHashRef.current = null;
                    setSelectedOrder(null);
                  }
                }}
                existingOrder={selectedOrder.requisition}
                executions={selectedOrder.executions}
                getStrategyProps={getStrategyProps}
                onOrderModified={(newBlueprintHash) => {
                  confirmedModifyHashRef.current = null;
                  executionsQuery.refetch();
                  if (filters.orderTypes.includes("sow")) {
                    sowOrdersQuery.refetch();
                  }
                  setShowDialog(undefined);
                  setSelectedOrder(null);
                  highlightModifiedOrder(newBlueprintHash);
                }}
              />
            )}
          {isConvertUpOrder(selectedOrder) &&
            (!convertUpHasError ||
              lockedOrderHashes.has(selectedOrder.requisition.requisition.blueprintHash.toLowerCase()) ||
              confirmedModifyHashRef.current === selectedOrder.requisition.requisition.blueprintHash.toLowerCase()) && (
              <ModifyConvertUpOrderDialog
                open={showDialog === "modify"}
                isReconciling={convertUpReconciling}
                onOrderConfirmed={() => {
                  confirmedModifyHashRef.current = selectedOrder.requisition.requisition.blueprintHash.toLowerCase();
                }}
                onOpenChange={(val) => {
                  setShowDialog(val ? "modify" : undefined);
                  if (!val) {
                    confirmedModifyHashRef.current = null;
                    setSelectedOrder(null);
                  }
                }}
                existingOrder={selectedOrder.requisition}
                executions={selectedOrder.executions}
                onOrderModified={(newBlueprintHash) => {
                  confirmedModifyHashRef.current = null;
                  // Refresh data after successful modification
                  executionsQuery.refetch();
                  if (filters.orderTypes.includes("convertUp")) {
                    convertUpOrdersQuery.refetch();
                  }
                  setShowDialog(undefined);
                  setSelectedOrder(null);
                  highlightModifiedOrder(newBlueprintHash);
                }}
              />
            )}
        </>
      )}
    </>
  );
}

const EmptyContainer = ({ children }: { children: React.ReactNode }) => (
  <Col className="gap-6 justify-center items-center w-full h-[22.5rem] border rounded-lg bg-pinto-off-white border-pinto-gray-2">
    {children}
  </Col>
);

// Convert the blueprint to match the expected Blueprint type (fixing readonly issue)
const adaptBlueprintForDialog = (blueprint: {
  publisher: `0x${string}`;
  data: `0x${string}`;
  operatorPasteInstrs: readonly `0x${string}`[];
  maxNonce: bigint;
  startTime: bigint;
  endTime: bigint;
}): Blueprint => {
  return {
    ...blueprint,
    operatorPasteInstrs: [...blueprint.operatorPasteInstrs], // Create a mutable copy
  };
};

const orderTypesRef = {
  sow: ["sow" as const],
  convertUp: ["convertUp" as const],
};

// Export type-safe wrappers for each order type
export const TractorSowOrdersPanel: React.FC<Omit<TractorOrdersPanelProps, "orderTypes">> = (props) => (
  <TractorOrdersPanelGeneric orderTypes={orderTypesRef.sow} {...props} />
);

export const TractorConvertUpOrdersPanel: React.FC<Omit<TractorOrdersPanelProps, "orderTypes">> = (props) => (
  <TractorOrdersPanelGeneric orderTypes={orderTypesRef.convertUp} {...props} />
);

export const TractorMixedOrdersPanel: React.FC<TractorOrdersPanelProps> = (props) => (
  <TractorOrdersPanelGeneric {...props} />
);

export default TractorOrdersPanelGeneric;

/* {showFilters && (
    <div className="flex justify-between items-center">
      <div className="flex gap-2">
        <select
          value={currentSortBy}
          onChange={(e) => setCurrentSortBy(e.target.value as MixedOrderSortBy)}
          className="px-3 py-1 border border-pinto-gray-2 rounded-md text-sm"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="type">By Type</option>
          <option value="operatorTip">By Operator Tip</option>
          <option value="percentComplete">By Progress</option>
          <option value="publisher">By Publisher</option>
        </select>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filters.showCompleted}
            onChange={(e) => setFilters((prev) => ({ ...prev, showCompleted: e.target.checked }))}
          />
          Show Completed
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filters.showCancelled}
            onChange={(e) => setFilters((prev) => ({ ...prev, showCancelled: e.target.checked }))}
          />
          Show Cancelled
        </label>
      </div>

      <div className="text-sm text-pinto-gray-4">
        {unifiedOrders.length} order{unifiedOrders.length !== 1 ? "s" : ""}
      </div>
    </div>
  )} */
