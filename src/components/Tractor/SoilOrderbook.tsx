import { TokenValue } from "@/classes/TokenValue";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogHeader, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/Dialog";
import IconImage from "@/components/ui/IconImage";
import { Label } from "@/components/ui/Label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import { Switch } from "@/components/ui/Switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { estimateBaseBlockTimestampMs, reconstructBaseBlockTimestampMs } from "@/constants/blocks";
import { MORNING_AUCTION_BLOCKS } from "@/constants/morning";
import { PINTO } from "@/constants/tokens";
import { useGetTractorTokenStrategyWithBlueprint } from "@/hooks/tractor/useGetTractorTokenStrategy";
import { OrderbookEntry, SowBlueprintData, decodeSowTractorData, unwrapSowBlueprintData } from "@/lib/Tractor";
import { Blueprint } from "@/lib/Tractor/types";
import { useTractorSowOrderbook } from "@/state/tractor/useTractorSowOrders";
import useCachedLatestBlockQuery from "@/state/useCachedLatestBlockQuery";
import { useTemperature } from "@/state/useFieldData";
import { formatter } from "@/utils/format";
import { MinimumViableBlock } from "@/utils/types";
import { cn } from "@/utils/utils";
import { GearIcon } from "@radix-ui/react-icons";
import { Separator } from "@radix-ui/react-separator";
import { useCallback, useEffect, useState } from "react";
import React from "react";
import { GetBlockReturnType } from "viem";
import { Col, Row } from "../Container";
import LoadingSpinner from "../LoadingSpinner";
import ReviewTractorOrderDialog from "../ReviewTractorOrderDialog";
import { Plow } from "./Plow";
import { SowOrderData } from "./types";

const BASESCAN_URL = "https://basescan.org/address/";

// Define props interface for SoilOrderbookContent
interface SoilOrderbookContentProps {
  showZeroAvailable?: boolean;
  sortBy?: "temperature" | "tip";
  showAboveCurrentTemp?: boolean;
}

const selectLatestBlockInfo = (data: GetBlockReturnType | undefined): MinimumViableBlock<number> | undefined => {
  if (!data) return undefined;
  return {
    number: Number(data.number),
    timestamp: reconstructBaseBlockTimestampMs(Number(data.number), Number(data.timestamp)),
  };
};

// Shared logic for loading and displaying the orderbook data
export function SoilOrderbookContent({
  showZeroAvailable = false,
  sortBy = "temperature",
  showAboveCurrentTemp = true,
}: SoilOrderbookContentProps) {
  const [selectedOrder, setSelectedOrder] = useState<OrderbookEntry | null>(null);
  const [decodedData, setDecodedData] = useState<SowOrderData | undefined>(undefined);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const temperature = useTemperature();

  const { getTokenStrategy } = useGetTractorTokenStrategyWithBlueprint();

  const { data: latestBlockInfo } = useCachedLatestBlockQuery<MinimumViableBlock<number>>({
    key: "soil-orderbook-latest-block",
    refetchInterval: 30_000,
    select: selectLatestBlockInfo,
    refetchOnMount: true,
  });

  const getApproximateTimestamps = useCallback(
    (events: OrderbookEntry[]) => {
      console.debug("[SoilOrderbookContent] Calculating timestamps for events:", {
        eventCount: events.length,
        latestBlockInfo,
      });

      if (!latestBlockInfo || events.length === 0) return events;

      return events.map((event) => {
        const timestamp =
          typeof event.timestamp === "number" && Number.isFinite(event.timestamp) && event.timestamp > 0
            ? event.timestamp
            : estimateBaseBlockTimestampMs(event.blockNumber, latestBlockInfo.number, latestBlockInfo.timestamp);
        return {
          ...event,
          timestamp,
        };
      });
    },
    [latestBlockInfo],
  );

  const { data: requisitions = [], ...orderbookQuery } = useTractorSowOrderbook({
    select: useCallback(
      (data: OrderbookEntry[] | undefined) => {
        if (!data || data?.length === 0) return [] satisfies OrderbookEntry[];
        const dataWithTimestamps = getApproximateTimestamps(data);
        return dataWithTimestamps.sort((a, b) => a.minTemp.sub(b.minTemp).toNumber());
      },
      [getApproximateTimestamps],
    ),
  });

  const isLoading = orderbookQuery.isLoading || !requisitions?.length;

  const formatDate = (timestamp: number | undefined) => {
    if (!timestamp) return "Unknown";
    const date = new Date(timestamp);

    // Format: MM/DD/YY hh:mmAM/PM
    return (
      date.toLocaleDateString("en-US", {
        month: "2-digit",
        day: "2-digit",
        year: "2-digit",
      }) +
      " " +
      date
        .toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })
        .replace(" ", "")
    );
  };

  const handleRowClick = (requisition: OrderbookEntry) => {
    setSelectedOrder(requisition);
    setViewDialogOpen(true);
  };

  useEffect(() => {
    if (!selectedOrder) {
      setDecodedData(undefined);
      return;
    }

    const d = unwrapSowBlueprintData(decodeSowTractorData(selectedOrder.requisition.blueprint.data));
    if (!d) return;
    setDecodedData({
      type: "sow",
      totalAmount: TokenValue.fromBlockchain(d.sowAmounts.totalAmountToSow, 6).toHuman(),
      temperature: d.minTempAsString,
      podLineLength: d.maxPodlineLengthAsString,
      minSoil: d.sowAmounts.minAmountToSowPerSeasonAsString,
      operatorTip: TokenValue.fromBlockchain(d.operatorParams.operatorTipAmount, 6).toHuman(),
      morningAuction: d.runBlocksAfterSunrise < BigInt(MORNING_AUCTION_BLOCKS),
      tokenStrategy: getTokenStrategy(d),
    });
  }, [selectedOrder]);

  // Apply sorting for display and insert temperature indicator
  const getSortedRequisitions = () => {
    let sorted: OrderbookEntry[];
    if (sortBy === "temperature") {
      sorted = [...requisitions].sort((a, b) => a.minTemp.sub(b.minTemp).toNumber());
    } else if (sortBy === "tip") {
      sorted = [...requisitions].sort((a, b) => {
        try {
          const dataA = unwrapSowBlueprintData(decodeSowTractorData(a.requisition.blueprint.data));
          const dataB = unwrapSowBlueprintData(decodeSowTractorData(b.requisition.blueprint.data));
          if (!dataA || !dataB) return 0;
          const tipA = BigInt(dataA.operatorParams.operatorTipAmount);
          const tipB = BigInt(dataB.operatorParams.operatorTipAmount);
          return tipB > tipA ? 1 : tipB < tipA ? -1 : 0; // Highest tip first
        } catch (error) {
          console.error("Failed to decode data for requisition:", error);
          return 0;
        }
      });
    } else {
      sorted = requisitions;
    }

    return sorted.filter((req) => {
      // Filter for zero available
      const hasAvailablePinto = showZeroAvailable || parseFloat(req.currentlySowable.toHuman()) > 0;

      // Filter for current temperature
      let matchesTemperatureFilter = true;
      if (!showAboveCurrentTemp) {
        try {
          const data = unwrapSowBlueprintData(decodeSowTractorData(req.requisition.blueprint.data));
          if (data) {
            const reqTemp = parseFloat(data.minTempAsString);
            matchesTemperatureFilter = reqTemp < temperature.max.toNumber();
          }
        } catch (error) {
          console.error("Failed to decode data for temperature filtering:", error);
        }
      }

      return hasAvailablePinto && matchesTemperatureFilter;
    });
  };

  // Find where to place the temperature indicator row
  const getMaxTempPosition = (sortedReqs) => {
    if (sortBy !== "temperature" || !sortedReqs.length) return -1;

    // No need to multiply by 100, the temperature is already in percentage
    const maxTemp = temperature.max.toNumber();

    let insertIndex = 0;

    // Debug data about requisitions and their temperatures
    if (sortedReqs.length > 0) {
      sortedReqs.forEach((req, idx) => {
        try {
          const data = unwrapSowBlueprintData(decodeSowTractorData(req.requisition.blueprint.data));
          if (data) {
            // Parse the percentage string to just get the number
            const tempValue = parseFloat(data.minTempAsString);
            console.debug(`[SoilOrderbookContent]  ${idx}: Temperature ${tempValue}% (${data.minTempAsString})`);
          }
        } catch (error) {
          console.error(`Failed to decode data for requisition ${idx}:`, error);
        }
      });
    }

    // Insert at the position where the first requisition temperature is GREATER than max temperature
    while (
      insertIndex < sortedReqs.length &&
      parseFloat(
        unwrapSowBlueprintData(decodeSowTractorData(sortedReqs[insertIndex].requisition.blueprint.data))
          ?.minTempAsString || "0",
      ) <= maxTemp
    ) {
      insertIndex++;
    }

    return insertIndex;
  };

  const sortedRequisitions = getSortedRequisitions();
  const maxTempPosition = getMaxTempPosition(sortedRequisitions);

  // Calculate summary data for orders below current max temperature
  const calculateSummaryData = () => {
    let totalAvailablePinto = TokenValue.ZERO;
    let totalMaxPerSeason = TokenValue.ZERO;

    requisitions.forEach((req) => {
      try {
        const data = unwrapSowBlueprintData(decodeSowTractorData(req.requisition.blueprint.data));
        if (data) {
          const reqTemp = parseFloat(data.minTempAsString);
          // Only include orders with temperature below current max
          if (reqTemp < temperature.max.toNumber()) {
            // Sum available Pinto
            totalAvailablePinto = totalAvailablePinto.add(req.currentlySowable);

            // Sum max per season
            if (data.sowAmounts.maxAmountToSowPerSeasonAsString) {
              const maxPerSeason = TokenValue.fromHuman(data.sowAmounts.maxAmountToSowPerSeasonAsString, 6);
              // Use the lower of maxPerSeason or available Pinto
              const effectiveMaxPerSeason = req.currentlySowable.lt(maxPerSeason) ? req.currentlySowable : maxPerSeason;
              totalMaxPerSeason = totalMaxPerSeason.add(effectiveMaxPerSeason);
            }
          }
        }
      } catch (error) {
        console.error("Failed to calculate summary data for requisition:", error);
      }
    });

    return {
      totalAvailablePinto,
      totalMaxPerSeason,
    };
  };

  const summaryData = calculateSummaryData();

  // Flag to enable/disable temperature indicator row - set to false to hide, true to show. We are awaiting design on this.
  const showTemperatureIndicator = true;

  // Helper function to render the temperature indicator row
  const renderTemperatureIndicatorRow = () => (
    <TableRow className="bg-white [&_td]:border-t [&_td]:border-pinto-gray-2 [&_td]:border-b">
      <TableCell className="py-3 pl-6 text-pinto-green-4" colSpan={2}>
        Current Temperature: {formatter.pct(temperature.max)}
      </TableCell>
      <TableCell className="py-3 text-pinto-green-4 justify-end text-right">Soil Orders at Current Temp:</TableCell>
      <TableCell className="py-3 text-right">
        <div className="flex items-center justify-end gap-1">
          <IconImage src={PINTO.logoURI} alt="PINTO" size={4} />
          <span className="text-pinto-green-4 font-medium">{formatter.number(summaryData.totalAvailablePinto)}</span>
        </div>
      </TableCell>
      <TableCell className="py-3 text-right">
        <div className="flex items-center justify-end gap-1">
          <IconImage src={PINTO.logoURI} alt="PINTO" size={4} />
          <span className="text-pinto-green-4 font-medium">{formatter.number(summaryData.totalMaxPerSeason)}</span>
        </div>
      </TableCell>
      <TableCell className="py-3" colSpan={5} />
    </TableRow>
  );

  // Helper function to render a requisition row
  const renderRequisitionRow = (req, index) => {
    let decodedData: SowBlueprintData | null = null;
    try {
      decodedData = unwrapSowBlueprintData(decodeSowTractorData(req.requisition.blueprint.data));
    } catch (error) {
      console.error("Failed to decode data for requisition:", error);
    }

    // Get temperature
    const temperature = decodedData ? parseFloat(decodedData.minTempAsString) : 0;

    // Get max pod line length
    const maxPodLineLength = decodedData ? parseInt(decodedData.maxPodlineLengthAsString).toLocaleString() : "Unknown";

    // Total order size
    const totalSize = decodedData
      ? formatter.number(TokenValue.fromBlockchain(decodedData.sowAmounts.totalAmountToSow, 6))
      : "Unknown";

    // Available Pinto
    const availablePinto = formatter.number(req.currentlySowable);

    return (
      <TableRow
        key={`req-${index}`}
        className="border-b border-gray-100 hover:bg-pinto-green-1 cursor-pointer transition-colors"
        noHoverMute
        onClick={() => handleRowClick(req)}
      >
        <TableCell className="py-2 px-0 pl-6 whitespace-nowrap">≥ {temperature.toFixed(0)}%</TableCell>
        <TableCell className="py-2 whitespace-nowrap">≤ {maxPodLineLength}</TableCell>
        <TableCell className="py-2 text-right">
          <div className="flex items-center gap-1 justify-end">
            <IconImage src={PINTO.logoURI} alt="PINTO" size={4} />
            {totalSize}
          </div>
        </TableCell>
        <TableCell className="py-2 text-right">
          <div className="flex items-center gap-1 justify-end">
            <IconImage src={PINTO.logoURI} alt="PINTO" size={4} />
            {availablePinto}
          </div>
        </TableCell>
        <TableCell className="py-2 text-right">
          <div className="flex items-center gap-1 justify-end">
            <IconImage src={PINTO.logoURI} alt="PINTO" size={4} />
            {decodedData && decodedData.sowAmounts.maxAmountToSowPerSeasonAsString
              ? (() => {
                  const maxPerSeason = TokenValue.fromHuman(decodedData.sowAmounts.maxAmountToSowPerSeasonAsString, 6);
                  const effectiveMaxPerSeason = req.currentlySowable.lt(maxPerSeason)
                    ? req.currentlySowable
                    : maxPerSeason;
                  return formatter.number(effectiveMaxPerSeason);
                })()
              : "Unknown"}
          </div>
        </TableCell>
        <TableCell className="py-2 text-right">
          {decodedData && decodedData.runBlocksAfterSunrise !== undefined ? (
            Number(decodedData.runBlocksAfterSunrise) < MORNING_AUCTION_BLOCKS ? (
              <span className="text-pinto-green-4 font-medium">Yes</span>
            ) : (
              <span className="text-pinto-gray-4">No</span>
            )
          ) : (
            "Unknown"
          )}
        </TableCell>
        <TableCell className="py-2 text-right">
          <div className="flex items-center gap-1 justify-end">
            <IconImage src={PINTO.logoURI} alt="PINTO" size={4} />
            {decodedData && decodedData.operatorParams.operatorTipAmount
              ? formatter.number(TokenValue.fromBlockchain(decodedData.operatorParams.operatorTipAmount, 6), {
                  minDecimals: 2,
                  maxDecimals: 2,
                })
              : "Unknown"}
          </div>
        </TableCell>
        <TableCell className="py-2 text-pinto-dark text-right">
          {`0x${req.requisition.blueprintHash.slice(2, 7)}...${req.requisition.blueprintHash.slice(-4)}`}
        </TableCell>
        <TableCell className="py-2 text-right">
          <a
            href={`${BASESCAN_URL}${req.requisition.blueprint.publisher}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-pinto-dark underline hover:opacity-80"
            onClick={(e) => e.stopPropagation()} // Prevent row click when clicking the link
          >
            {`0x${req.requisition.blueprint.publisher.slice(2, 7)}...${req.requisition.blueprint.publisher.slice(-4)}`}
          </a>
        </TableCell>
        <TableCell className="py-2 pr-6 text-right">{formatDate(req.timestamp)}</TableCell>
      </TableRow>
    );
  };

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader className="[&_tr]:border-b-0 [&_th]:text-pinto-light">
          <TableRow className="border-b-0">
            <TableHead className="py-2 px-0 pl-6">Temperature</TableHead>
            <TableHead className="py-2">Max Podline Length</TableHead>
            <TableHead className="py-2 text-right">Total Soil Order Size</TableHead>
            <TableHead className="py-2 text-right">Available Pinto</TableHead>
            <TableHead className="py-2 text-right">Max per Season</TableHead>
            <TableHead className="py-2 text-right">Morning Auction</TableHead>
            <TableHead className="py-2 text-right">Operator Tip</TableHead>
            <TableHead className="py-2 text-right">Blueprint Hash</TableHead>
            <TableHead className="py-2 text-right">Publisher</TableHead>
            <TableHead className="py-2 pr-6 text-right">Created at</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedRequisitions.map((req, index) => {
            // Insert the current max temperature indicator at the appropriate position
            if (sortBy === "temperature" && index === maxTempPosition) {
              return (
                <React.Fragment key="current-max-temp">
                  {/* Temperature indicator row - disabled when showTemperatureIndicator is false */}
                  {showTemperatureIndicator && renderTemperatureIndicatorRow()}
                  {renderRequisitionRow(req, index)}
                </React.Fragment>
              );
            }
            return renderRequisitionRow(req, index);
          })}
          {/* Temperature indicator row at the end - disabled when showTemperatureIndicator is false */}
          {sortBy === "temperature" &&
            maxTempPosition === sortedRequisitions.length &&
            showTemperatureIndicator &&
            renderTemperatureIndicatorRow()}
          {sortedRequisitions.length === 0 && (
            <TableRow>
              <TableCell colSpan={10} className="p-2 text-center text-gray-500 h-72">
                {isLoading ? (
                  <div className="flex items-center justify-center gap-2">
                    <LoadingSpinner size={20} />
                    <span>Loading tractor orders...</span>
                  </div>
                ) : (
                  "No active requisitions found"
                )}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {/* Review Tractor Order Dialog */}
      {selectedOrder && decodedData && (
        <ReviewTractorOrderDialog
          open={viewDialogOpen}
          onOpenChange={setViewDialogOpen}
          orderData={decodedData}
          encodedData={selectedOrder.requisition.blueprint.data}
          operatorPasteInstrs={Array.from(selectedOrder.requisition.blueprint.operatorPasteInstrs) as `0x${string}`[]}
          blueprint={
            {
              ...selectedOrder.requisition.blueprint,
              operatorPasteInstrs: Array.from(
                selectedOrder.requisition.blueprint.operatorPasteInstrs,
              ) as `0x${string}`[],
            } as Blueprint
          }
          isViewOnly={true}
          executionHistory={[]} // No execution history in the current data model
        />
      )}
    </div>
  );
}

// Dialog version of the component
interface SoilOrderbookDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SoilOrderbookDialog({ open, onOpenChange }: SoilOrderbookDialogProps) {
  const [activeTab, setActiveTab] = useState<"view" | "execute">("view");
  const [showZeroAvailable, setShowZeroAvailable] = useState(false);
  const [sortBy, setSortBy] = useState<"temperature" | "tip">("temperature");
  const [showAboveCurrentTemp, setShowAboveCurrentTemp] = useState(true);

  // Small Label component with forced small text size
  const SmallLabel = (props: React.ComponentProps<typeof Label>) => (
    <Label {...props} style={{ fontSize: "1rem", lineHeight: "1rem" }} />
  );

  const sortOptions = [
    {
      id: "temperature",
      text: "Temperature",
    },
    {
      id: "tip",
      text: "Tip",
    },
  ] as const;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay className="fixed inset-0 backdrop-blur-[2px] bg-white/50" />
        <DialogContent
          id="content-dialog"
          className="max-w-[98rem] w-[95vw] bg-gray-50 border border-gray-200 p-0 sm:p-0 gap-2"
        >
          <DialogHeader className="px-6 pt-6 pb-0">
            <DialogTitle className="text-xl font-bold">Tractor Soil Orders</DialogTitle>
          </DialogHeader>
          <Col className="w-full">
            <Col className="border-b">
              <Row className="flex items-center justify-between">
                <Row className="gap-4 px-6">
                  <button
                    type="button"
                    className={cn(
                      "py-4 border-box border-b-2 border-transparent pinto-sm text-pinto-gray-4",
                      activeTab === "view" && "text-pinto-primary border-pinto-green-4 font-medium",
                    )}
                    onClick={() => setActiveTab("view")}
                  >
                    View Soil Orders
                  </button>
                  <button
                    type="button"
                    className={cn(
                      "py-4 border-box border-b-2 border-transparent pinto-sm text-pinto-gray-4",
                      activeTab === "execute" && "text-pinto-primary border-pinto-green-4 font-medium",
                    )}
                    onClick={() => setActiveTab("execute")}
                  >
                    Execute Soil Orders
                  </button>
                </Row>

                <Col className="mr-4 items-center justify-center">
                  {activeTab === "view" && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          rounded="full"
                          className="h-8 p-2"
                          aria-label="Table Settings"
                        >
                          <GearIcon className="h-5 w-5 text-pinto-gray-4" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-80 p-4" align="end">
                        <div className="pinto-sm font-medium mb-3 leading-same-sm">Table Settings</div>
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <SmallLabel htmlFor="show-zero-available">Show Zero Available Pinto</SmallLabel>
                            <Switch
                              id="show-zero-available"
                              checked={showZeroAvailable}
                              onCheckedChange={setShowZeroAvailable}
                            />
                          </div>

                          <div className="flex items-center justify-between">
                            <SmallLabel htmlFor="show-above-temp">Show Orders Above Current Temp</SmallLabel>
                            <Switch
                              id="show-above-temp"
                              checked={showAboveCurrentTemp}
                              onCheckedChange={setShowAboveCurrentTemp}
                            />
                          </div>

                          <div className="flex items-center justify-between">
                            <SmallLabel>Sort By</SmallLabel>
                            <div className="flex flex-row w-fit items-center">
                              {sortOptions.map((option, index) => (
                                <React.Fragment key={`dialog-${option.id}-${index}`}>
                                  <div
                                    className={cn(
                                      "flex flex-row items-center px-3 py-1.5 justify-center cursor-pointer",
                                      sortBy === option.id ? "bg-pinto-green-1" : "bg-pinto-gray-1",
                                      index === 0 ? "rounded-l-full" : "rounded-r-full",
                                      sortBy === option.id
                                        ? "border border-pinto-green-4"
                                        : "border border-pinto-gray-2",
                                      index === 0 ? "border-r-0" : "border-l-0",
                                    )}
                                    onClick={() => setSortBy(option.id)}
                                  >
                                    <div className="text-xs text-pinto-green-3">{option.text}</div>
                                  </div>
                                  {index < sortOptions.length - 1 && (
                                    <Separator
                                      orientation="vertical"
                                      className={cn(
                                        "bg-pinto-gray-2 w-[1px] h-[1.75rem]",
                                        sortBy && "bg-pinto-green-4",
                                      )}
                                    />
                                  )}
                                </React.Fragment>
                              ))}
                            </div>
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  )}
                </Col>
              </Row>
            </Col>
            <Col className={cn("pt-4 pb-6 w-full min-h-72")}>
              {activeTab === "view" ? (
                <SoilOrderbookContent
                  showZeroAvailable={showZeroAvailable}
                  sortBy={sortBy}
                  showAboveCurrentTemp={showAboveCurrentTemp}
                />
              ) : (
                <Col className="px-6">
                  <Plow />
                </Col>
              )}
            </Col>
          </Col>
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}
