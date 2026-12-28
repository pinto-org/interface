import { TokenValue } from "@/classes/TokenValue";
import TooltipSimple from "@/components/TooltipSimple";
import { Button } from "@/components/ui/Button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { diamondABI } from "@/constants/abi/diamondABI";
import useDelayedLoading from "@/hooks/display/useDelayedLoading";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { useGasPrice } from "@/hooks/useGasPrice";
import useTransaction from "@/hooks/useTransaction";
import { RequisitionData, prepareRequisitionEventForTxn, prepareRequisitionForTxn } from "@/lib/Tractor";
import { formatter } from "@/utils/format";
import { refreshAfterTractorExecution } from "@/utils/tractorQueryRefresh";
import { usesRetiredTractorRoute } from "@/utils/tractorRetirement";
import { Token } from "@/utils/types";
import { cn } from "@/utils/utils";
import { InfoCircledIcon } from "@radix-ui/react-icons";
import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { encodeFunctionData, parseEventLogs } from "viem";
import { useAccount, useChainId, usePublicClient } from "wagmi";
import { Col } from "../Container";
import LoadingSpinner from "../LoadingSpinner";

// Generic types for different order types
export interface BaseOrderType {
  requisition: RequisitionData;
  timestamp?: number;
  decodedData?: any;
  isCancelled?: boolean;
}

export interface ColumnConfig<T extends BaseOrderType> {
  header: string | React.ReactNode;
  accessor: (order: T) => React.ReactNode;
  className?: string;
}

export interface ExecuteOrdersTabProps<T extends BaseOrderType> {
  // Data and loading
  orders: T[];
  isLoading: boolean;
  isRefreshing?: boolean;

  // Table configuration
  columns: ColumnConfig<T>[];

  // Business logic functions
  filterOrders?: (orders: T[]) => T[];
  calculateProfit?: (
    order: T,
    gasEstimate: bigint,
    gasPrice: bigint | undefined,
    mainToken: Token,
    nativeToken: Token,
    tokenPrices: Map<Token, { instant: TokenValue; twa: TokenValue }>,
  ) => number;

  // Required for profit calculation
  mainToken?: Token;
  nativeToken?: Token;
  tokenPrices?: Map<Token, { instant: TokenValue; twa: TokenValue }>;

  // Additional customization
  emptyStateMessage?: string;
  instructionText?: string;
  onRowClick?: (order: T) => void;
  refetchOrders?: () => void;

  // Optional bottom content
  bottomContent?: React.ReactNode;
}

// Helper function to extract error message from error
const extractErrorMessage = (error: unknown): string => {
  if (!error) return "Unknown error";

  if (typeof error === "object" && error !== null) {
    if ("message" in error && typeof error.message === "string") {
      const message = error.message;

      const reasonPattern = /following reason:\s*(.*?)(?:\s*\n\s*Contract Call:|$)/s;
      const reasonMatch = message.match(reasonPattern);

      if (reasonMatch && reasonMatch[1]) {
        return reasonMatch[1].trim();
      }

      const simpleMatch = message.match(/execution reverted: (.+?)(?:\n|$)/);
      if (simpleMatch && simpleMatch[1]) {
        return simpleMatch[1].trim();
      }

      return message;
    }

    if ("reason" in error && typeof (error as any).reason === "string") {
      return (error as any).reason;
    }
  }

  return String(error);
};

export function ExecuteOrdersTab<T extends BaseOrderType>({
  orders,
  isLoading: ordersLoading,
  isRefreshing = false,
  columns,
  filterOrders,
  calculateProfit,
  mainToken,
  nativeToken,
  tokenPrices,
  emptyStateMessage = "No active orders found",
  instructionText = "Select orders to simulate and execute for a tip.",
  onRowClick,
  refetchOrders,
  bottomContent,
}: ExecuteOrdersTabProps<T>) {
  const protocolAddress = useProtocolAddress();
  const chainId = useChainId();
  const queryClient = useQueryClient();
  const publicClient = usePublicClient();
  const { address } = useAccount();
  const { data: gasPrice } = useGasPrice();

  // State for gas estimates, simulations, and executions
  const [gasEstimates, setGasEstimates] = useState<Map<string, bigint>>(new Map());
  const [sortedOrders, setSortedOrders] = useState<T[]>([]);
  const [sortingEnabled, setSortingEnabled] = useState(false);

  // Simulation state
  const [simulatingReq, setSimulatingReq] = useState<string | null>(null);
  const [failedSimulations, setFailedSimulations] = useState<Set<string>>(new Set());
  const [simulationErrors, setSimulationErrors] = useState<Map<string, string>>(new Map());
  const [successfulSimulations, setSuccessfulSimulations] = useState<Set<string>>(new Set());
  const [simulatingAll, setSimulatingAll] = useState(false);
  const [hasSimulatedAll, setHasSimulatedAll] = useState(false);

  // Execution state
  const [completedExecutions, setCompletedExecutions] = useState<Set<string>>(new Set());
  const [executingReq, setExecutingReq] = useState<string | null>(null);
  // Serialize sends until confirmation. Register the order before requesting a
  // wallet signature so even an immediate receipt is attributed to its order.
  const pendingExecution = useRef<{ hash: string; chainId: number; diamond: `0x${string}` } | null>(null);

  const currentScopeRef = useRef<{ chainId: number; protocolAddress: `0x${string}` | undefined }>({
    chainId,
    protocolAddress,
  });
  const scopeGenerationRef = useRef(0);
  const mountedRef = useRef(true);

  const failExecution = useCallback((error: unknown) => {
    const pending = pendingExecution.current;
    if (!pending) return;
    pendingExecution.current = null;
    setExecutingReq(null);
    const scopeMatches =
      currentScopeRef.current.chainId === pending.chainId &&
      currentScopeRef.current.protocolAddress?.toLowerCase() === pending.diamond.toLowerCase();
    if (!scopeMatches) return;
    setFailedSimulations((prev) => new Set(prev).add(pending.hash));
    setSimulationErrors((prev) => new Map(prev).set(pending.hash, extractErrorMessage(error)));
  }, []);

  // Transaction handler
  const { writeWithEstimateGas, setSubmitting } = useTransaction({
    confirmationChainId: pendingExecution.current?.chainId,
    successMessage: "Execution successful",
    errorMessage: "Execution failed",
    validateReceipt: (receipt) => {
      const pending = pendingExecution.current;
      const executed =
        pending &&
        parseEventLogs({ abi: diamondABI, eventName: "Tractor", logs: receipt.logs }).some(
          (event) =>
            event.address.toLowerCase() === pending.diamond.toLowerCase() &&
            event.args.blueprintHash.toLowerCase() === pending.hash.toLowerCase(),
        );
      if (!executed) throw new Error("Transaction confirmed without executing this order. Resimulate before retrying.");
    },
    successCallback: (receipt) => {
      const pending = pendingExecution.current;
      if (!receipt || !pending) return;
      pendingExecution.current = null;
      setExecutingReq(null);
      const scopeMatches =
        currentScopeRef.current.chainId === pending.chainId &&
        currentScopeRef.current.protocolAddress?.toLowerCase() === pending.diamond.toLowerCase();
      if (scopeMatches) {
        setCompletedExecutions((prev) => new Set(prev).add(pending.hash));
      }
      refetchOrders?.();
      // A Tractor execution changes more than the order: Sow consumes Soil and
      // creates Pods, and both order types change deposits and operator balances.
      void refreshAfterTractorExecution(queryClient, pending.chainId, pending.diamond);
    },
    onError: (error) => {
      failExecution(error);
      return false;
    },
  });

  // Filter orders based on provided logic
  const filteredOrders = useMemo(() => {
    const current = orders.filter((order) => !usesRetiredTractorRoute(order.requisition.blueprint.data));
    return filterOrders ? filterOrders(current) : current;
  }, [orders, filterOrders]);

  const currentFilteredHashes = useMemo(
    () => new Set(filteredOrders.map((order) => order.requisition.blueprintHash.toLowerCase())),
    [filteredOrders],
  );

  // Keep latest eligible hashes, (chainId, protocolAddress), scope generation,
  // and mount state in refs so in-flight simulations skip removed orders and
  // stop cleanly on chain switch (including A -> B -> A) or unmount.
  const currentFilteredHashesRef = useRef<Set<string>>(currentFilteredHashes);

  useLayoutEffect(() => {
    currentFilteredHashesRef.current = currentFilteredHashes;
    if (currentScopeRef.current.chainId !== chainId || currentScopeRef.current.protocolAddress !== protocolAddress) {
      scopeGenerationRef.current += 1;
      currentScopeRef.current = { chainId, protocolAddress };
    }
  }, [currentFilteredHashes, chainId, protocolAddress]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Reset simulation and execution previews whenever the active chain or diamond
  // changes so a simulation from one chain cannot enable Execute on another.
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally reset preview state on scope changes
  useEffect(() => {
    setGasEstimates(new Map());
    setSuccessfulSimulations(new Set());
    setFailedSimulations(new Set());
    setSimulationErrors(new Map());
    setCompletedExecutions(new Set());
    setHasSimulatedAll(false);
    setSortingEnabled(false);
  }, [chainId, protocolAddress]);

  // Helper function for profit calculation
  const calculateOrderProfit = useCallback(
    (order: T): number => {
      if (!calculateProfit || !mainToken || !nativeToken || !tokenPrices) return 0;

      const gas = gasEstimates.get(order.requisition.blueprintHash);
      if (!gas) return -Infinity;

      return calculateProfit(order, gas, gasPrice, mainToken, nativeToken, tokenPrices);
    },
    [calculateProfit, mainToken, nativeToken, tokenPrices, gasEstimates, gasPrice],
  );

  // Sort orders by profit when enabled
  useEffect(() => {
    if (!sortingEnabled || filteredOrders.length === 0 || successfulSimulations.size === 0) {
      setSortedOrders(filteredOrders);
      return;
    }

    const sorted = [...filteredOrders].sort((a, b) => {
      const aHash = a.requisition.blueprintHash;
      const bHash = b.requisition.blueprintHash;

      if (failedSimulations.has(aHash) && !failedSimulations.has(bHash)) return 1;
      if (!failedSimulations.has(aHash) && failedSimulations.has(bHash)) return -1;

      if (successfulSimulations.has(aHash) && successfulSimulations.has(bHash)) {
        return calculateOrderProfit(b) - calculateOrderProfit(a);
      }

      if (successfulSimulations.has(aHash)) return -1;
      if (successfulSimulations.has(bHash)) return 1;

      return 0;
    });

    setSortedOrders(sorted);
  }, [
    filteredOrders,
    successfulSimulations.size,
    failedSimulations.size,
    sortingEnabled,
    gasEstimates.size,
    !!gasPrice,
    calculateOrderProfit,
  ]);

  // Simulate all orders
  const handleSimulateAll = useCallback(async () => {
    if (
      !protocolAddress ||
      !publicClient ||
      !address ||
      isRefreshing ||
      simulatingAll ||
      simulatingReq ||
      pendingExecution.current
    )
      return;
    setSimulatingAll(true);
    // An explicitly requested fresh pass can retry recurring orders next Season.
    setCompletedExecutions(new Set());
    setSuccessfulSimulations(new Set());
    setGasEstimates(new Map());

    const runChainId = chainId;
    const runProtocolAddress = protocolAddress;
    const runGeneration = scopeGenerationRef.current;
    const isScopeValid = () =>
      mountedRef.current &&
      scopeGenerationRef.current === runGeneration &&
      currentScopeRef.current.chainId === runChainId &&
      currentScopeRef.current.protocolAddress === runProtocolAddress;
    let scopeChanged = false;

    try {
      for (const order of filteredOrders) {
        if (!isScopeValid()) {
          scopeChanged = true;
          break;
        }
        const orderHashLower = order.requisition.blueprintHash.toLowerCase();
        if (!currentFilteredHashesRef.current.has(orderHashLower)) {
          continue;
        }

        setSimulatingReq(order.requisition.blueprintHash);

        // Clear previous states
        setFailedSimulations((prev) => {
          const next = new Set(prev);
          next.delete(order.requisition.blueprintHash);
          return next;
        });
        setSuccessfulSimulations((prev) => {
          const next = new Set(prev);
          next.delete(order.requisition.blueprintHash);
          return next;
        });
        setSimulationErrors((prev) => {
          const next = new Map(prev);
          next.delete(order.requisition.blueprintHash);
          return next;
        });

        try {
          const encoded = encodeFunctionData({
            abi: diamondABI,
            functionName: "tractor",
            args: [
              {
                blueprint: order.requisition.blueprint,
                signature: order.requisition.signature,
                blueprintHash: order.requisition.blueprintHash,
              },
              "0x",
            ] as const,
          });

          console.debug("[TRACTOR/handleSimulateAll] encoded: ", encoded);

          const prepared = prepareRequisitionForTxn(order.requisition);

          await publicClient.simulateContract({
            account: address,
            address: protocolAddress,
            abi: diamondABI,
            functionName: "tractor",
            args: [prepared as never, "0x"] as const,
          });

          if (!isScopeValid()) {
            scopeChanged = true;
            break;
          }
          if (!currentFilteredHashesRef.current.has(orderHashLower)) {
            setSimulatingReq(null);
            continue;
          }

          const gasEstimate = await publicClient.estimateContractGas({
            account: address,
            address: protocolAddress,
            abi: diamondABI,
            functionName: "tractor",
            args: [prepared as never, "0x"] as const,
          });

          if (!isScopeValid()) {
            scopeChanged = true;
            break;
          }
          if (!currentFilteredHashesRef.current.has(orderHashLower)) {
            setSimulatingReq(null);
            continue;
          }

          setGasEstimates((prev) => {
            const next = new Map(prev);
            next.set(order.requisition.blueprintHash, gasEstimate);
            return next;
          });

          setSuccessfulSimulations((prev) => new Set(prev).add(order.requisition.blueprintHash));
        } catch (error) {
          if (!isScopeValid()) {
            scopeChanged = true;
            break;
          }
          if (currentFilteredHashesRef.current.has(orderHashLower)) {
            setFailedSimulations((prev) => new Set(prev).add(order.requisition.blueprintHash));
            const errorMsg = extractErrorMessage(error);
            setSimulationErrors((prev) => {
              const next = new Map(prev);
              next.set(order.requisition.blueprintHash, errorMsg);
              return next;
            });
          }
        }
        if (mountedRef.current) {
          setSimulatingReq(null);
        }
      }

      if (!scopeChanged && isScopeValid()) {
        toast.success("Completed simulating all orders");
        setSortingEnabled(true);
        setHasSimulatedAll(true);
      }
    } catch (error) {
      if (isScopeValid()) {
        console.error("Failed during simulate all:", error);
        toast.error("Failed to simulate all orders");
      }
    } finally {
      if (mountedRef.current) {
        setSimulatingReq(null);
        setSimulatingAll(false);
      }
    }
  }, [protocolAddress, chainId, publicClient, filteredOrders, address, isRefreshing, simulatingAll, simulatingReq]);

  // Simulate individual order
  const handleSimulate = useCallback(
    async (order: T) => {
      if (
        !protocolAddress ||
        !publicClient ||
        !address ||
        isRefreshing ||
        simulatingAll ||
        simulatingReq ||
        pendingExecution.current
      )
        return;
      const runChainId = chainId;
      const runProtocolAddress = protocolAddress;
      const runGeneration = scopeGenerationRef.current;
      const orderHashLower = order.requisition.blueprintHash.toLowerCase();
      if (
        !currentFilteredHashesRef.current.has(orderHashLower) ||
        usesRetiredTractorRoute(order.requisition.blueprint.data)
      )
        return;
      const isOrderStillValid = () =>
        mountedRef.current &&
        scopeGenerationRef.current === runGeneration &&
        currentScopeRef.current.chainId === runChainId &&
        currentScopeRef.current.protocolAddress === runProtocolAddress &&
        currentFilteredHashesRef.current.has(orderHashLower);

      setSimulatingReq(order.requisition.blueprintHash);

      // Clear previous states
      setFailedSimulations((prev) => {
        const next = new Set(prev);
        next.delete(order.requisition.blueprintHash);
        return next;
      });
      setSuccessfulSimulations((prev) => {
        const next = new Set(prev);
        next.delete(order.requisition.blueprintHash);
        return next;
      });
      setSimulationErrors((prev) => {
        const next = new Map(prev);
        next.delete(order.requisition.blueprintHash);
        return next;
      });
      setGasEstimates((prev) => {
        const next = new Map(prev);
        next.delete(order.requisition.blueprintHash);
        return next;
      });

      const prepared = prepareRequisitionForTxn(order.requisition);

      try {
        await publicClient.simulateContract({
          account: address,
          address: protocolAddress,
          abi: diamondABI,
          functionName: "tractor",
          args: [prepared as never, "0x"] as const,
        });

        if (!isOrderStillValid()) return;

        const gasEstimate = await publicClient.estimateContractGas({
          account: address,
          address: protocolAddress,
          abi: diamondABI,
          functionName: "tractor",
          args: [prepared as never, "0x"] as const,
        });

        if (!isOrderStillValid()) return;

        setGasEstimates((prev) => {
          const next = new Map(prev);
          next.set(order.requisition.blueprintHash, gasEstimate);
          return next;
        });

        toast.success("Simulation successful");
        setSuccessfulSimulations((prev) => new Set(prev).add(order.requisition.blueprintHash));
      } catch (error) {
        if (!isOrderStillValid()) return;
        toast.error(`Simulation failed: ${extractErrorMessage(error)}`);
        setFailedSimulations((prev) => new Set(prev).add(order.requisition.blueprintHash));

        const errorMsg = extractErrorMessage(error);
        setSimulationErrors((prev) => {
          const next = new Map(prev);
          next.set(order.requisition.blueprintHash, errorMsg);
          return next;
        });
      } finally {
        if (mountedRef.current) {
          setSimulatingReq(null);
        }
      }
    },
    [protocolAddress, chainId, publicClient, address, isRefreshing, simulatingAll, simulatingReq],
  );

  // Execute order
  const handleExecute = useCallback(
    async (order: T) => {
      if (!protocolAddress || !address || isRefreshing || pendingExecution.current || simulatingAll || simulatingReq)
        return;
      if (
        !currentFilteredHashesRef.current.has(order.requisition.blueprintHash.toLowerCase()) ||
        usesRetiredTractorRoute(order.requisition.blueprint.data)
      )
        return;
      const pending = { hash: order.requisition.blueprintHash, chainId, diamond: protocolAddress };
      pendingExecution.current = pending;
      setExecutingReq(order.requisition.blueprintHash);
      setSubmitting(true);
      // Any execution can change shared Soil, deposits and prices. Other orders
      // remain individually retryable, but must obtain a new preview first.
      setSuccessfulSimulations(new Set());
      setGasEstimates(new Map());

      const prepared = prepareRequisitionForTxn(order.requisition);

      try {
        await writeWithEstimateGas({
          chainId: pending.chainId,
          address: protocolAddress,
          abi: diamondABI,
          functionName: "tractor",
          args: [prepared as never, "0x"] as const,
        });
      } catch (error) {
        console.error("Failed to execute order:", error);
        if (pendingExecution.current === pending) failExecution(error);
        setSubmitting(false);
      }
      // A transaction hash is not success. Receipt callbacks release the lock.
    },
    [
      protocolAddress,
      address,
      chainId,
      writeWithEstimateGas,
      setSubmitting,
      isRefreshing,
      simulatingAll,
      simulatingReq,
      failExecution,
    ],
  );

  const { loading: isLoading, setLoading } = useDelayedLoading(500, true);
  useEffect(() => setLoading(ordersLoading), [ordersLoading, setLoading]);

  if (isLoading) {
    return (
      <Col className="items-center justify-center gap-2 py-4 min-h-72">
        <LoadingSpinner size={40} />
        <span>Loading orders...</span>
      </Col>
    );
  }

  return (
    <Col className="overflow-x-auto justify-between">
      <Table>
        <TableHeader className="table w-full table-fixed">
          <TableRow className="border-b border-pinto-gray-3/20">
            {columns.map((column, index) => (
              <TableHead key={index} className={cn("px-1.5", tableStyles.headerRow, column.className)}>
                {column.header}
              </TableHead>
            ))}
            <TableHead className={cn("px-1.5 min-w-[200px]", tableStyles.headerRow)}>
              <div className="flex flex-row justify-between items-start">
                <span>Simulate</span>
                <div className="text-xs text-pinto-gray-4 text-right">
                  {(() => {
                    if (!gasPrice) return "Loading gas price...";
                    return `Gas Price: ${(Number(gasPrice) / 1e9).toFixed(6)} gwei`;
                  })()}
                </div>
              </div>
            </TableHead>
            {successfulSimulations.size > 0 && calculateProfit && (
              <TableHead className={cn("px-1.5", tableStyles.headerRow)}>Est. Profit (before L1 fees)</TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBodyWrapper className={cn("[&_tr:first-child]:border-t [&_tr:last-child]:border-b", tableStyles.body)}>
          {sortedOrders.map((order, index) => (
            <TableRow
              key={`${order.requisition.blueprintHash}-${index}`}
              className={cn(
                "h-[2.75rem] bg-transparent items-center hover:bg-pinto-green-1 cursor-pointer transition-colors",
                tableStyles.bodyRow,
              )}
              noHoverMute
              onClick={() => onRowClick?.(order)}
            >
              {columns.map((column, colIndex) => (
                <TableCell key={colIndex} className={cn("px-1.5 py-1.5", column.className)}>
                  {column.accessor(order)}
                </TableCell>
              ))}
              <TableCell className="px-1.5 py-1.5">
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(event) => {
                      event.stopPropagation();
                      if (successfulSimulations.has(order.requisition.blueprintHash)) {
                        handleExecute(order);
                      } else {
                        handleSimulate(order);
                      }
                    }}
                    disabled={
                      !address ||
                      isRefreshing ||
                      !!simulatingReq ||
                      simulatingAll ||
                      !!executingReq ||
                      completedExecutions.has(order.requisition.blueprintHash)
                    }
                    className={`
                      ${
                        successfulSimulations.has(order.requisition.blueprintHash) &&
                        !completedExecutions.has(order.requisition.blueprintHash)
                          ? "bg-pinto-green-4 text-white hover:bg-pinto-green-5"
                          : completedExecutions.has(order.requisition.blueprintHash)
                            ? "bg-gray-200 text-gray-500 cursor-not-allowed"
                            : "text-pinto-gray-4 hover:text-pinto-gray-5"
                      } 
                      px-2 py-0 text-xs min-w-[80px]
                    `}
                  >
                    {simulatingReq === order.requisition.blueprintHash
                      ? "Simulating..."
                      : executingReq === order.requisition.blueprintHash
                        ? "Executing..."
                        : failedSimulations.has(order.requisition.blueprintHash)
                          ? "Resimulate"
                          : completedExecutions.has(order.requisition.blueprintHash)
                            ? "Executed"
                            : successfulSimulations.has(order.requisition.blueprintHash)
                              ? "Execute"
                              : "Simulate"}
                  </Button>
                  {successfulSimulations.has(order.requisition.blueprintHash) && (
                    <div
                      className="flex items-center text-pinto-gray-4 flex-1 min-w-0"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1 text-xs">
                        Est. Gas: {(() => {
                          const gas = gasEstimates.get(order.requisition.blueprintHash);
                          return gas ? formatter.number(gas.toString()) : "0";
                        })()}
                      </div>
                    </div>
                  )}
                  {failedSimulations.has(order.requisition.blueprintHash) &&
                    simulationErrors.get(order.requisition.blueprintHash) && (
                      <div
                        className="flex items-center text-pinto-red-4 flex-1 min-w-0"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <TooltipSimple
                          content={
                            <span className="font-light text-pinto-gray-3">
                              {simulationErrors.get(order.requisition.blueprintHash) || "Unknown error"}
                            </span>
                          }
                          variant="gray"
                        >
                          <div className="inline-flex items-center gap-1 text-xs text-pinto-red-4 max-w-full">
                            <InfoCircledIcon className="h-4 w-4 flex-shrink-0" />
                            <span className="truncate">{simulationErrors.get(order.requisition.blueprintHash)}</span>
                          </div>
                        </TooltipSimple>
                      </div>
                    )}
                </div>
              </TableCell>
              {successfulSimulations.size > 0 && calculateProfit && (
                <TableCell
                  className="px-1.5 text-sm text-right"
                  style={{ paddingTop: "0.375rem", paddingBottom: "0.375rem" }}
                >
                  {(() => {
                    if (!successfulSimulations.has(order.requisition.blueprintHash)) {
                      return "-";
                    }
                    const profit = calculateOrderProfit(order);
                    if (profit === -Infinity) return "-";

                    const isPositive = profit >= 0;
                    const color = isPositive ? "text-pinto-green-4" : "text-pinto-red-2";
                    const sign = isPositive ? "+" : "-";

                    return (
                      <span className={color}>
                        {isPositive ? `${sign}$${profit.toFixed(6)}` : `${sign}$${Math.abs(profit).toFixed(6)}`}
                      </span>
                    );
                  })()}
                </TableCell>
              )}
            </TableRow>
          ))}
          {sortedOrders.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={columns.length + 1 + (successfulSimulations.size > 0 && calculateProfit ? 1 : 0)}
                className="px-1.5 text-center text-gray-500"
              >
                {emptyStateMessage}
              </TableCell>
            </TableRow>
          )}
        </TableBodyWrapper>
      </Table>

      {/* Bottom section with instructions and Simulate All button */}
      <div className="mt-6 flex justify-between items-center">
        <div className="pinto-sm-light text-pinto-light">
          <div>{instructionText}</div>
          <div className="mt-1">
            Note that executing an order will likely affect the ability to execute another order.
          </div>
        </div>
        <div className="flex gap-4">
          <Button
            rounded="full"
            className={`flex-1 ${
              simulatingAll || isRefreshing || sortedOrders.length === 0
                ? "bg-pinto-gray-2 text-pinto-gray-4"
                : "bg-pinto-green-4 text-white"
            }`}
            disabled={
              !address ||
              isRefreshing ||
              simulatingAll ||
              !!simulatingReq ||
              !!executingReq ||
              sortedOrders.length === 0
            }
            onClick={handleSimulateAll}
          >
            {simulatingAll ? (
              <div className="flex items-center gap-2">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white" />
                <span>Simulating All...</span>
              </div>
            ) : hasSimulatedAll ? (
              "Resimulate All"
            ) : (
              "Simulate all transactions"
            )}
          </Button>
        </div>
      </div>

      {/* Custom bottom content */}
      {bottomContent ? bottomContent : null}
    </Col>
  );
}

const tableStyles = {
  headerRow: clsx("text-left text-xs font-light text-pinto-gray-4 sticky top-0 z-10"),
  body: clsx("block max-h-[30rem] overflow-y-auto w-full"),
  bodyRow: clsx("table w-full table-fixed"),
} as const;

const MAX_HEIGHT_REM = 30;

const TableBodyWrapper = ({ children, className }: { children: React.ReactNode; className?: string }) => {
  const [shouldFade, setShouldFade] = useState(false);
  const ref = useRef<HTMLTableSectionElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const handleScroll = () => {
      const hasMore = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
      setShouldFade(hasMore);
    };

    handleScroll();
    el.addEventListener("scroll", handleScroll);
    return () => el.removeEventListener("scroll", handleScroll);
  }, []);

  const fontSize = useGlobalFontSize();
  const height = ref.current?.clientHeight ?? 0;
  const enoughHeightForFade = height / fontSize > MAX_HEIGHT_REM - 1;
  const shouldShowFade = !height ? true : enoughHeightForFade && shouldFade;

  return (
    <div className="relative">
      <TableBody ref={ref} className={cn("block overflow-y-auto w-full", className)}>
        {children}
      </TableBody>
      {shouldShowFade && (
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-gray-50 to-transparent z-10" />
      )}
    </div>
  );
};

const BASE_FONT_SIZE = 16;

const useGlobalFontSize = () => {
  const [fontSize, setFontSize] = useState(0);

  useEffect(() => {
    const handleChange = () => {
      const el = window.getComputedStyle(document.documentElement);
      const fsValue = el.getPropertyValue("font-size");

      try {
        const fs = fsValue.split("px");
        setFontSize(Number(fs[0]));
      } catch (_) {
        setFontSize(BASE_FONT_SIZE);
      }
    };

    handleChange();
    window.addEventListener("resize", handleChange);
    return () => window.removeEventListener("resize", handleChange);
  }, []);

  return fontSize;
};
