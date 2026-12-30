import { TokenValue } from "@/classes/TokenValue";
import { PublisherTractorExecution, SowBlueprintData, TractorRequisitionEvent } from "@/lib/Tractor";
import { ConvertUpOrderbookEntry } from "@/lib/Tractor/convertUp/tractor-convert-up-types";
import { TRACTOR_TOKEN_STRATEGY_INDICIES } from "@/lib/Tractor/core/constants";
import {
  MOW_PLANT_HARVEST_DECIMALS,
  type MowPlantHarvestOrderEntry,
  mowPlantHarvestCosts,
} from "@/lib/Tractor/mowPlantHarvest";
import { stringEq } from "@/utils/string";
import { getTokenNameByIndex } from "@/utils/token";
import {
  ConvertUpOrderData,
  MixedOrderFilters,
  MixedOrderSortBy,
  SowOrderData,
  UnifiedTractorOrder,
} from "./TractorFarmerMixedOrders.types";

// Transform Sow order to unified format
export function transformSowOrderToUnified(
  req: TractorRequisitionEvent<SowBlueprintData>,
  executions: PublisherTractorExecution[] = [],
): UnifiedTractorOrder {
  if (!req.decodedData) {
    throw new Error("Missing decoded data for Sow order");
  }

  // Handle both unwrapped and wrapped referral formats
  let data: SowBlueprintData;
  if ("blueprintData" in req.decodedData && typeof req.decodedData.blueprintData === "object") {
    // Wrapped referral format: { blueprintData, referralAddress }
    console.warn("[TractorFarmerMixedOrders] Received wrapped referral format, extracting blueprintData");
    data = (req.decodedData as any).blueprintData;
  } else {
    // Regular SowBlueprintData format
    data = req.decodedData;
  }

  // Additional safety check
  if (!data.sowAmounts) {
    console.error("[TractorFarmerMixedOrders] Invalid decoded data structure:", req.decodedData);
    throw new Error("Invalid decoded data structure - missing sowAmounts");
  }

  const totalAmount = TokenValue.fromBlockchain(data.sowAmounts.totalAmountToSow, 6);

  // Calculate progress from executions
  const totalSown = executions.reduce((acc, exec) => {
    if (exec.sowEvent) {
      return acc.add(exec.sowEvent.beans);
    }
    return acc;
  }, TokenValue.ZERO);

  const percentComplete = totalAmount.gt(0) ? Math.min(Number(totalSown.div(totalAmount).mul(100).toHuman()), 100) : 0;

  const isComplete = percentComplete >= 100;

  // Determine strategy text
  let strategyText = "Unknown strategy";
  if (data.sourceTokenIndices.includes(TRACTOR_TOKEN_STRATEGY_INDICIES.LOWEST_SEEDS)) {
    strategyText = "Lowest Seeds";
  } else if (data.sourceTokenIndices.includes(TRACTOR_TOKEN_STRATEGY_INDICIES.LOWEST_PRICE)) {
    strategyText = "Best Price";
  } else {
    strategyText = getTokenNameByIndex(data.sourceTokenIndices[0]) || "Specific Token";
  }

  const sowOrderData: SowOrderData = {
    type: "sow",
    totalAmount: totalAmount.toHuman(),
    amountSown: totalSown.toHuman(),
    percentComplete,
    temperature: data.minTempAsString,
    podLineLength: data.maxPodlineLengthAsString,
    minSoil: data.sowAmounts.minAmountToSowPerSeasonAsString,
    operatorTip: TokenValue.fromBlockchain(data.operatorParams.operatorTipAmount, 6).toHuman(),
    strategy: strategyText,
  };

  return {
    id: req.requisition.blueprintHash,
    type: "sow",
    timestamp: req.timestamp,
    blockNumber: req.blockNumber,
    publisher: req.requisition.blueprint.publisher,
    isCancelled: req.isCancelled,
    isComplete,
    orderData: sowOrderData,
    executions,
    requisition: req,
  };
}

// Transform ConvertUp order to unified format
export function transformConvertUpOrderToUnified(
  req: ConvertUpOrderbookEntry,
  executions: PublisherTractorExecution[] = [],
): UnifiedTractorOrder {
  if (!req.decodedData) {
    throw new Error("Missing decoded data for ConvertUp order");
  }

  const data = req.decodedData;
  const totalAmount = data.convertUpParams.totalBeanAmountToConvert;
  const bdvLeftToConvert = getConvertUpRemainingBdv(req, executions) ?? req.orderInfo.bdvLeftToConvert;

  // Calculate progress
  const convertedAmount = totalAmount.gt(bdvLeftToConvert) ? totalAmount.sub(bdvLeftToConvert) : TokenValue.ZERO;
  const percentComplete = totalAmount.gt(0)
    ? Math.min(Number(convertedAmount.div(totalAmount).mul(100).toHuman()), 100)
    : 0;

  const isComplete = percentComplete >= 100;

  // Determine strategy text
  let strategyText = "Unknown strategy";
  if (data.convertUpParams.sourceTokenIndices.includes(TRACTOR_TOKEN_STRATEGY_INDICIES.LOWEST_SEEDS)) {
    strategyText = "Lowest Seeds";
  } else if (data.convertUpParams.sourceTokenIndices.includes(TRACTOR_TOKEN_STRATEGY_INDICIES.LOWEST_PRICE)) {
    strategyText = "Best Price";
  } else {
    strategyText = getTokenNameByIndex(data.convertUpParams.sourceTokenIndices[0]) || "Specific Token";
  }

  const convertUpOrderData: ConvertUpOrderData = {
    type: "convertUp",
    totalConvertBdv: totalAmount.toHuman(),
    convertedBdv: convertedAmount.toHuman(),
    percentComplete,
    minPriceRange: `$${data.convertUpParams.minPriceToConvertUp.toHuman()}`,
    maxPriceRange: `$${data.convertUpParams.maxPriceToConvertUp.toHuman()}`,
    bonusThreshold: data.convertUpParams.grownStalkPerBdvBonusBid.toHuman(),
    capacityRequirement: data.convertUpParams.minConvertBonusCapacity.toHuman(),
    operatorTip: data.opParams.operatorTipAmount.toHuman(),
    strategy: strategyText,
  };

  return {
    id: req.requisition.blueprintHash,
    type: "convertUp",
    timestamp: req.timestamp,
    blockNumber: req.blockNumber,
    publisher: req.requisition.blueprint.publisher,
    isCancelled: req.isCancelled,
    isComplete,
    orderData: convertUpOrderData,
    executions,
    requisition: req,
  };
}

// Transform Mow, Plant and Harvest order to unified format
export function transformMowPlantHarvestOrderToUnified(req: MowPlantHarvestOrderEntry): UnifiedTractorOrder {
  const { highest } = mowPlantHarvestCosts(req.decodedData);
  return {
    id: req.requisition.blueprintHash,
    type: "mowPlantHarvest",
    timestamp: req.timestamp,
    blockNumber: req.blockNumber,
    publisher: req.requisition.blueprint.publisher,
    isCancelled: req.isCancelled,
    isComplete: false,
    orderData: {
      type: "mowPlantHarvest",
      percentComplete: 0,
      operatorTip: TokenValue.fromBlockchain(highest, MOW_PLANT_HARVEST_DECIMALS.pinto).toHuman(),
    },
    requisition: req,
  };
}

/**
 * Computes the reconciled remaining BDV to convert for a Convert Up order using
 * the smaller of `orderInfo.bdvLeftToConvert` and `totalBeanAmountToConvert - sum(executions)`.
 */
export function getConvertUpRemainingBdv(
  req: ConvertUpOrderbookEntry,
  executions?: PublisherTractorExecution[],
): TokenValue | undefined {
  const originalTotal = req.decodedData?.convertUpParams?.totalBeanAmountToConvert;
  if (!originalTotal) return req.orderInfo?.bdvLeftToConvert;

  const executedBeans = (executions ?? []).reduce((sum, exec) => {
    if (exec.type === "convertUp" && exec.event?.beansConverted) {
      return sum.add(exec.event.beansConverted);
    }
    return sum;
  }, TokenValue.ZERO);
  const remainingFromExecutions = originalTotal.gt(executedBeans) ? originalTotal.sub(executedBeans) : TokenValue.ZERO;
  const remainingFromOrderInfo = req.orderInfo?.bdvLeftToConvert;
  if (remainingFromOrderInfo !== undefined && remainingFromOrderInfo.lt(remainingFromExecutions)) {
    return remainingFromOrderInfo.gt(0) ? remainingFromOrderInfo : TokenValue.ZERO;
  }
  return remainingFromExecutions;
}

/**
 * Single source of truth for whether a Convert Up order has no remaining BDV left
 * to modify. Allows modifying orders marked complete with an unfulfilled remainder
 * (e.g., remaining < original min per execution) while blocking fully filled orders.
 */
export function isConvertUpOrderBlockedFromModify(
  req: ConvertUpOrderbookEntry,
  executions?: PublisherTractorExecution[],
): boolean {
  const originalTotal = req.decodedData?.convertUpParams?.totalBeanAmountToConvert;
  const remaining = getConvertUpRemainingBdv(req, executions);
  if (remaining !== undefined) {
    return originalTotal !== undefined && originalTotal.gt(0) && remaining.lte(0);
  }
  return Boolean(req.isComplete);
}

// Sort unified orders
export function sortUnifiedOrders(orders: UnifiedTractorOrder[], sortBy: MixedOrderSortBy): UnifiedTractorOrder[] {
  const sortedOrders = [...orders];

  switch (sortBy) {
    case "newest":
      return sortedOrders.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    case "oldest":
      return sortedOrders.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    case "type":
      return sortedOrders.sort((a, b) => a.type.localeCompare(b.type));

    case "operatorTip":
      return sortedOrders.sort((a, b) => {
        const aTip = Number(a.orderData.operatorTip);
        const bTip = Number(b.orderData.operatorTip);
        return bTip - aTip; // Highest tip first
      });

    case "percentComplete":
      return sortedOrders.sort((a, b) => a.orderData.percentComplete - b.orderData.percentComplete);

    case "publisher":
      return sortedOrders.sort((a, b) => a.publisher.localeCompare(b.publisher));

    default:
      return sortedOrders;
  }
}

// Filter unified orders
export function filterUnifiedOrders(orders: UnifiedTractorOrder[], filters: MixedOrderFilters): UnifiedTractorOrder[] {
  return orders.filter((order) => {
    // Filter by order type
    if (!filters.orderTypes.includes(order.type)) {
      return false;
    }

    // Filter by completion status
    if (!filters.showCompleted && order.isComplete) {
      return false;
    }

    // Filter by cancelled status
    if (!filters.showCancelled && order.isCancelled) {
      return false;
    }

    // Filter by publisher
    if (filters.publisherFilter && !stringEq(order.publisher, filters.publisherFilter)) {
      return false;
    }

    // Filter by minimum operator tip
    if (filters.minOperatorTip !== undefined) {
      const orderTip = Number(order.orderData.operatorTip);
      if (orderTip < filters.minOperatorTip) {
        return false;
      }
    }

    return true;
  });
}

// Format order summary for display
export function getOrderSummary(order: UnifiedTractorOrder): string {
  if (order.type === "mowPlantHarvest") return "Mow, Plant and Harvest";
  const typeLabel = order.type === "sow" ? "Sow" : "Convert Up";
  const amount =
    order.type === "sow"
      ? `${(order.orderData as SowOrderData).totalAmount} PINTO`
      : `${(order.orderData as ConvertUpOrderData).totalConvertBdv} PDV`;

  return `${typeLabel} • ${amount} • ${order.orderData.percentComplete.toFixed(0)}% complete`;
}

// Get order type badge info
export function getOrderTypeBadge(orderType: UnifiedTractorOrder["type"]) {
  switch (orderType) {
    case "sow":
      return {
        label: "Sow",
        className: "bg-blue-100 text-blue-800 border-blue-200",
        icon: "🌱",
      };
    case "convertUp":
      return {
        label: "Convert Up",
        className: "bg-green-100 text-green-800 border-green-200",
        icon: "⬆️",
      };
    case "mowPlantHarvest":
      return {
        label: "Mow, Plant and Harvest",
        className: "bg-yellow-100 text-yellow-800 border-yellow-200",
        icon: "🌾",
      };
  }
}
