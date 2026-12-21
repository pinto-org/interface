import plotIcon from "@/assets/protocol/Plot.svg";
import podIcon from "@/assets/protocol/Pod.png";
import pintoIcon from "@/assets/tokens/PINTO.png";
import { TokenValue } from "@/classes/TokenValue";
import { PODS } from "@/constants/internalTokens";
import useIsMobile from "@/hooks/display/useIsMobile";
import { useFarmerField } from "@/state/useFarmerField";
import { useHarvestableIndex, usePodLine, usePodLoading } from "@/state/useFieldData";
import { formatter, truncateHex } from "@/utils/format";
import { Plot } from "@/utils/types";
import { CornerBottomLeftIcon } from "@radix-ui/react-icons";
import { HTMLMotionProps } from "framer-motion";
import React, { forwardRef, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import CheckmarkCircle from "./CheckmarkCircle";
import { RightArrowIcon } from "./Icons";
import MyPodsLineChart from "./MyPodsLineChart";
import IconImage from "./ui/IconImage";
import { Table, TableBody, TableCell, TableRow } from "./ui/Table";
import { ToggleGroupItem } from "./ui/ToggleGroup";

type PlotRowProps = HTMLMotionProps<"tr"> &
  React.HTMLAttributes<HTMLTableRowElement> & {
    plot: Plot;
    harvestableIndex: TokenValue;
    numHarvestable?: TokenValue;
    useToggle?: boolean;
    isSelected?: boolean;
    showClaimable?: boolean;
    disableHover?: boolean;
    isChartHighlighted?: boolean;
    isFlashHighlighted?: boolean;
    plotKey?: string;
    onRowHoverChange?: (plotKey: string | null) => void;
    isMobile: boolean;
  };

const PlotRow = memo(
  forwardRef<HTMLTableRowElement, PlotRowProps>(
    (
      {
        plot,
        harvestableIndex,
        numHarvestable,
        useToggle,
        isSelected,
        showClaimable,
        disableHover,
        isChartHighlighted,
        isFlashHighlighted,
        plotKey,
        onRowHoverChange,
        isMobile,
        className,
        onMouseEnter,
        onMouseLeave,
        ...props
      },
      ref,
    ) => {
      const placeInLine = plot.index.sub(harvestableIndex);
      const isHarvesting = placeInLine.lt(0);
      const nonHarvestablePods = plot.unharvestablePods;

      const navigate = useNavigate();

      if (showClaimable) {
        return (
          <TableRow
            className="h-[4.5rem] bg-pinto-green-1 hover:bg-pinto-green-1 items-center hover:cursor-pointer"
            data-action-target="claimable-rewards"
            onClick={() => navigate("/field?action=harvest")}
            ref={ref}
            {...props}
          >
            <TableCell className="items-center px-2">
              <div className="flex items-center gap-1.5">
                <div className="h-8 w-8 bg-pinto-green-4 rounded-full flex justify-center items-center text-white rotate-90">
                  <RightArrowIcon color="currentColor" />
                </div>
                <div className="pinto-sm sm:pinto-body-light text-pinto-green-4 sm:text-pinto-green-4">Harvestable</div>
              </div>
            </TableCell>
            <TableCell className="text-right px-2">
              <div className="inline-flex items-center">
                <div className="pinto-sm sm:pinto-body-light text-pinto-green-4 sm:text-pinto-green-4">
                  {formatter.token(numHarvestable, PODS)} Claimable
                </div>
              </div>
            </TableCell>
          </TableRow>
        );
      }

      return (
        <TableRow
          onClick={() => {
            !useToggle && navigate("/field");
          }}
          onMouseEnter={(e) => {
            if (onRowHoverChange && plotKey) onRowHoverChange(plotKey);
            onMouseEnter?.(e);
          }}
          onMouseLeave={(e) => {
            if (onRowHoverChange) onRowHoverChange(null);
            onMouseLeave?.(e);
          }}
          className={`h-[4.5rem] items-center transition-colors ${
            isFlashHighlighted ? "bg-pinto-green-1/80" : isChartHighlighted ? "bg-pinto-orange-1/70" : "bg-transparent"
          } ${!disableHover ? "hover:bg-pinto-green-1/50 hover:cursor-pointer" : ""}`}
          style={isFlashHighlighted ? { transitionDuration: "1200ms" } : undefined}
          ref={ref}
          {...props}
        >
          <TableCell className="text-black font-[400] pr-0">
            {/* Desktop */}
            <div className="hidden sm:flex gap-1">
              {useToggle && <CheckmarkCircle isSelected={isSelected} />}
              <div className="flex flex-col items-start">
                <div className="hidden sm:flex sm:items-center sm:gap-1.5">
                  <img src={podIcon} className="h-6 w-6" alt="Pods" />
                  <div className="pinto-sm sm:pinto-body-light">
                    {formatter.number(nonHarvestablePods, {
                      minValue: 0.01,
                    })}{" "}
                    Pods
                  </div>
                  {plot.source === "MARKET" ? (
                    <div className="pinto-body-light text-pinto-light">(purchased from Pod Market)</div>
                  ) : plot.source === "TRANSFER" && plot.preTransferOwner ? (
                    <div className="pinto-body-light text-pinto-light">
                      (transferred from {truncateHex(plot.preTransferOwner, 6, 4)})
                    </div>
                  ) : null}
                </div>
                {plot.beansPerPod ? (
                  <div className="flex items-left gap-1 text-pinto-light pinto-sm">
                    <CornerBottomLeftIcon
                      className="h-4 w-4 ml-2 mt-1"
                      style={{
                        stroke: "url(#cornerGradient)",
                      }}
                    />
                    <svg height="0" width="0">
                      <defs>
                        <linearGradient id="cornerGradient" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#B99476" />
                          <stop offset="100%" stopColor="#5AA897" />
                        </linearGradient>
                      </defs>
                    </svg>
                    <div className="flex gap-1 -ml-1 mt-2">
                      <IconImage size={4} src={pintoIcon} />
                      <div>
                        {(plot.preTransferSource ?? plot.source) === "MARKET" ? (
                          <span className="inline-flex items-center gap-1">
                            {"Purchased with "}
                            <span className="text-black">
                              {`${formatter.number(plot.pods.mul(plot.beansPerPod), { minValue: 0.01 })} Pinto`}
                            </span>
                            <span className="block sm:hidden md:block lg:hidden min-[1300px]:block">
                              {" at an effective Temp of "}
                            </span>
                            <span className="hidden sm:block md:hidden lg:block min-[1300px]:hidden">{"@"}</span>
                            <span className="text-black">
                              {`${formatter.number((1 / plot.beansPerPod.toNumber()) * 100 - 100, {
                                minValue: 0.01,
                              })}%`}
                            </span>
                          </span>
                        ) : (
                          <span>
                            <span className="text-black">
                              {formatter.number(plot.pods.mul(plot.beansPerPod), { minValue: 0.01 })}
                            </span>
                            {" Pinto Sown at "}
                            <span className="text-black">
                              {`${formatter.number((1 / plot.beansPerPod.toNumber()) * 100 - 100, {
                                minValue: 0.01,
                              })}%`}
                            </span>
                            {" Temp"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-pinto-light pinto-sm">Temperature data unavailable for this Plot</div>
                )}
              </div>
            </div>
            {/* Mobile */}
            <div className="flex-col sm:hidden items-center gap-1 text-xs">
              <div className="flex sm:flex sm:items-center sm:gap-1.5">
                <img src={podIcon} className="h-4 w-4 mr-1 mt-1" alt="Pods" />
                <div className="text-base">
                  {formatter.number(nonHarvestablePods, {
                    minValue: 0.01,
                  })}{" "}
                  Pods
                </div>
              </div>
              {plot.beansPerPod ? (
                <div className="flex flex-col">
                  <div className="flex items-left gap-1 text-pinto-light text-xs mt-0.5">
                    <CornerBottomLeftIcon
                      className="h-3 w-3 ml-1.5"
                      style={{
                        stroke: "url(#cornerGradient)",
                      }}
                    />
                    <svg height="0" width="0">
                      <defs>
                        <linearGradient id="cornerGradient" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#B99476" />
                          <stop offset="100%" stopColor="#5AA897" />
                        </linearGradient>
                      </defs>
                    </svg>
                    <div className="flex gap-1 -ml-1 mt-0.5">
                      <IconImage size={3} src={pintoIcon} />
                      <div>
                        <span className="text-black text-xs">
                          {formatter.number(plot.pods.mul(plot.beansPerPod), { minValue: 0.01 })}
                        </span>
                        {" at "}
                        <span className="text-black text-xs">
                          {`${formatter.number((1 / plot.beansPerPod.toNumber()) * 100 - 100, {
                            minValue: 0.01,
                          })}%`}
                        </span>
                      </div>
                    </div>
                  </div>
                  {plot.source === "MARKET" ? (
                    <div className="text-pinto-light text-xs ml-2">Purchased on Pod Market</div>
                  ) : plot.source === "TRANSFER" && plot.preTransferOwner ? (
                    <div className="text-pinto-light text-xs ml-2">
                      Transferred from {truncateHex(plot.preTransferOwner, 6, 4)}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="text-pinto-light text-xs">Temperature data unavailable for this Plot</div>
              )}
            </div>
          </TableCell>
          <TableCell className="text-right pl-0">
            <div className="inline-flex items-center gap-1.5">
              <div className="hidden sm:block pinto-body-light text-pinto-light">{` at `}</div>
              <div className="pinto-sm sm:pinto-body-light inline-flex gap-1">
                {placeInLine.gt(999999) && isMobile
                  ? placeInLine.toHuman("ultraShort")
                  : formatter.number(isHarvesting ? TokenValue.ZERO : placeInLine.eq(0) ? 0.001 : placeInLine, {
                      minValue: 0.01,
                    })}
                <span className="block sm:hidden md:block lg:hidden min-[1350px]:block text-pinto-light">
                  in the Pod Line
                </span>
                <span className="hidden sm:block md:hidden lg:block min-[1350px]:hidden text-pinto-light">in Line</span>
              </div>
            </div>
          </TableCell>
        </TableRow>
      );
    },
  ),
);

export default function PlotsTable({
  selected,
  useToggle,
  showClaimable,
  showPodLineChart,
  disableHover,
}: {
  selected?: string[];
  useToggle?: boolean;
  showClaimable?: boolean;
  showPodLineChart?: boolean;
  disableHover?: boolean;
}) {
  const farmerField = useFarmerField();
  const harvestableIndex = useHarvestableIndex();
  const podLine = usePodLine();
  const podLineLoading = usePodLoading();
  const isMobile = useIsMobile();
  const navigate = useNavigate();

  const [hoveredRowKey, setHoveredRowKey] = useState<string | null>(null);
  const [hoveredChartKeys, setHoveredChartKeys] = useState<Set<string> | null>(null);
  const [flashRowKey, setFlashRowKey] = useState<string | null>(null);
  const rowRefs = useRef<Map<string, HTMLTableRowElement>>(new Map());
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const handleSegmentHover = useCallback((plotKeys: string[] | null) => {
    setHoveredChartKeys(plotKeys ? new Set(plotKeys) : null);
  }, []);

  const handleSegmentSelect = useCallback((plotKey: string) => {
    const rowEl = rowRefs.current.get(plotKey);
    if (rowEl) {
      rowEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    setFlashRowKey(plotKey);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setFlashRowKey(null);
      flashTimerRef.current = null;
    }, 1800);
  }, []);

  const handleHarvestableClick = useCallback(() => {
    navigate("/field?action=harvest");
  }, [navigate]);

  const handleRowHoverChange = useCallback((key: string | null) => {
    setHoveredRowKey(key);
  }, []);

  const rowRefCallbacksRef = useRef<Map<string, (el: HTMLTableRowElement | null) => void>>(new Map());
  const getRowRefCallback = useCallback((plotKey: string) => {
    let cb = rowRefCallbacksRef.current.get(plotKey);
    if (!cb) {
      cb = (el: HTMLTableRowElement | null) => {
        if (el) {
          rowRefs.current.set(plotKey, el);
        } else {
          rowRefs.current.delete(plotKey);
        }
      };
      rowRefCallbacksRef.current.set(plotKey, cb);
    }
    return cb;
  }, []);

  const hasHarvestablePods = farmerField.plots.some((plot) => plot.harvestablePods.gt(0));
  // Show only plots that have non-harvestable pods
  const plotsToShow = useMemo(
    () => farmerField.plots.filter((plot) => plot.unharvestablePods?.gt(0)),
    [farmerField.plots],
  );

  // Prune stale row ref callbacks when plots are removed or wallet changes
  useEffect(() => {
    const activeKeys = new Set(plotsToShow.map((plot) => plot.index.toHuman()));
    for (const key of rowRefCallbacksRef.current.keys()) {
      if (!activeKeys.has(key)) {
        rowRefCallbacksRef.current.delete(key);
      }
    }
  }, [plotsToShow]);

  // Update the harvestable plot logic to only use it for the claimable row
  const harvestablePlot = useMemo(() => {
    if (!hasHarvestablePods) return undefined;
    const basePlot = farmerField.plots.find((plot) => plot.harvestablePods.gt(0)) || farmerField.plots[0];
    if (!basePlot) return undefined;
    return {
      ...basePlot,
      // For the claimable row, we only want to show harvestable pods
      pods: farmerField.plots.reduce((sum, plot) => sum.add(plot.harvestablePods), TokenValue.ZERO),
    };
  }, [hasHarvestablePods, farmerField.plots]);

  const numHarvestable = useMemo(() => {
    return farmerField.plots.reduce((sum, plot) => {
      const harvestable = plot.harvestablePods ? plot.harvestablePods : plot.harvestablePods;
      return sum.add(harvestable);
    }, TokenValue.ZERO);
  }, [farmerField.plots]);

  const totalBeansSown = useMemo(() => {
    return farmerField.plots.reduce((sum, plot) => {
      if (plot.beansPerPod) {
        return sum.add(plot.pods.mul(plot.beansPerPod));
      }
      return sum;
    }, TokenValue.ZERO);
  }, [farmerField.plots]);

  return (
    <>
      {showPodLineChart && (
        <MyPodsLineChart
          plots={farmerField.plots}
          harvestableIndex={harvestableIndex}
          podLine={podLine}
          isLoading={podLineLoading || farmerField.isLoading}
          hoveredPlotKey={hoveredRowKey}
          onSegmentHover={handleSegmentHover}
          onSegmentSelect={handleSegmentSelect}
          onHarvestableClick={handleHarvestableClick}
        />
      )}
      <Table>
        <TableBody className="[&_tr:first-child]:border-t [&_tr:last-child]:border-b">
          {hasHarvestablePods &&
            showClaimable &&
            harvestablePlot &&
            (useToggle ? (
              <ToggleGroupItem
                value={harvestablePlot.index.toHuman()}
                aria-label={`Select Plot ${harvestablePlot.index.toHuman()}`}
                key={`toggle_${harvestablePlot.index.toHuman()}`}
                asChild
              >
                <PlotRow
                  plot={harvestablePlot}
                  harvestableIndex={harvestableIndex}
                  useToggle
                  isSelected={selected?.includes(harvestablePlot.index.toHuman())}
                  showClaimable
                  isMobile={isMobile}
                />
              </ToggleGroupItem>
            ) : (
              <PlotRow
                plot={harvestablePlot}
                harvestableIndex={harvestableIndex}
                key={`plot_${harvestablePlot.index.toHuman()}`}
                numHarvestable={numHarvestable}
                showClaimable
                isMobile={isMobile}
              />
            ))}
          {plotsToShow.map((plot) => {
            const plotKey = plot.index.toHuman();
            const isChartHighlighted = Boolean(hoveredChartKeys?.has(plotKey));
            const isFlashHighlighted = flashRowKey === plotKey;
            const bindRowRef = getRowRefCallback(plotKey);
            if (useToggle) {
              return (
                <ToggleGroupItem
                  value={plotKey}
                  aria-label={`Select Plot ${plotKey}`}
                  key={`toggle_${plotKey}`}
                  asChild
                >
                  <PlotRow
                    ref={bindRowRef}
                    plot={plot}
                    plotKey={plotKey}
                    harvestableIndex={harvestableIndex}
                    useToggle
                    isSelected={selected?.includes(plotKey)}
                    isChartHighlighted={isChartHighlighted}
                    isFlashHighlighted={isFlashHighlighted}
                    onRowHoverChange={showPodLineChart ? handleRowHoverChange : undefined}
                    isMobile={isMobile}
                  />
                </ToggleGroupItem>
              );
            }
            return (
              <PlotRow
                ref={bindRowRef}
                plot={plot}
                plotKey={plotKey}
                harvestableIndex={harvestableIndex}
                key={`plot_${plotKey}`}
                disableHover={disableHover}
                isChartHighlighted={isChartHighlighted}
                isFlashHighlighted={isFlashHighlighted}
                onRowHoverChange={showPodLineChart ? handleRowHoverChange : undefined}
                isMobile={isMobile}
              />
            );
          })}
        </TableBody>
      </Table>
      {totalBeansSown.gt(0) && (
        <div className="flex items-center gap-1.5 mt-2 pl-2">
          <IconImage size={4} src={pintoIcon} />
          <div className="text-base text-pinto-gray-4">
            Total Pinto Sown:{" "}
            <span className="text-pinto-gray-4">{formatter.number(totalBeansSown, { minValue: 0.01 })}</span>
          </div>
        </div>
      )}
    </>
  );
}
