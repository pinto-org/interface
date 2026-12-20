import { TV } from "@/classes/TokenValue";
import { TIME_TO_BLOCKS } from "@/constants/blocks";
import { QUERY_SETTINGS, defaultQuerySettingsMedium } from "@/constants/query";
import { MAIN_TOKEN } from "@/constants/tokens";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import {
  ConvertUpOrderbookEntry,
  TractorAPI,
  TractorAPIOrdersResponse,
  loadConvertUpOrderbookData,
  transformConvertUpRequisitionEvent,
} from "@/lib/Tractor";
import { decodeBlueprintCallData } from "@/lib/Tractor/blueprint-decoders";
import { getChainConstant, resolveChainId } from "@/utils/chain";
import { HashString } from "@/utils/types.generic";
import { isDev } from "@/utils/utils";
import { DefaultError, QueryObserverOptions, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useRef } from "react";
import { useChainId, usePublicClient } from "wagmi";
import { queryKeys } from "../queryKeys";
import { useSyncTractorChainQuery, useTractorApiSync } from "./useTractorQueryState";

const PROPAGATION_BLOCK_DIFF = TIME_TO_BLOCKS.minute * 2n;

export const getLookbackBlocks = (
  chainOnly: boolean,
  error: boolean,
  currentBlock: bigint,
  lastUpdatedBlock: number | undefined,
) => {
  if (chainOnly || error || !lastUpdatedBlock) return undefined;
  const rawDiff = currentBlock > BigInt(lastUpdatedBlock) ? currentBlock - BigInt(lastUpdatedBlock) : 0n;
  const requiredLookback = rawDiff + PROPAGATION_BLOCK_DIFF;
  if (isDev()) {
    return requiredLookback > TIME_TO_BLOCKS.day ? requiredLookback : TIME_TO_BLOCKS.day;
  }
  return requiredLookback;
};

type UseTractorAPISowOrdersParams = Omit<UseTractorConvertOrderbookOptions<TractorAPIOrdersResponse>, "select">;

const useTractorAPIConvertUpOrders = ({
  address,
  cancelled = false,
  chainOnly = false,
  enabled = true,
}: UseTractorAPISowOrdersParams = {}) => {
  const chainId = useChainId();

  const args = {
    publisher: address,
    orderType: "CONVERT_UP",
    cancelled,
  } as const;

  const select = useMemo(() => transformAPIOrderbookData(chainId), [chainId]);

  const queryEnabled = !!chainId && !chainOnly && enabled;

  const query = useQuery({
    queryKey: queryKeys.tractor.convertUpOrders({ ...args }),
    queryFn: async () => {
      if (!chainId) return;
      return TractorAPI.getOrders<"CONVERT_UP">({ ...args });
    },
    enabled: queryEnabled,
    select,
    ...QUERY_SETTINGS.slow,
  });

  return query;
};

const transformAPIOrderbookData =
  (chainId: number) => (response: TractorAPIOrdersResponse<"CONVERT_UP"> | undefined) => {
    if (!response) {
      return {
        orders: [],
        lastUpdated: 0,
        totalRecords: 0,
      };
    }

    const mainToken = getChainConstant(resolveChainId(chainId), MAIN_TOKEN);

    const res = response.orders.map((order): ConvertUpOrderbookEntry => {
      const bd = order.blueprintData;
      const bdvLeftToConvert = TV.fromBlockchain(bd.beansLeftToConvert, mainToken.decimals);

      const availableAmount = TV.fromBlockchain(bd.cascadeAmountFunded, mainToken.decimals);

      const decodedData = decodeBlueprintCallData(order.data) ?? undefined;
      const transformed = transformConvertUpRequisitionEvent(
        decodedData?.type === "convertUp" ? decodedData.params : null,
        chainId,
      );

      return {
        requisitionType: "convertUpBlueprint",
        decodedData: transformed ?? undefined,
        requisition: {
          blueprint: {
            publisher: order.publisher,
            data: order.data,
            operatorPasteInstrs: order.operatorPasteInstrs,
            maxNonce: BigInt(order.maxNonce),
            startTime: BigInt(Math.floor(new Date(order.startTime).getTime() / 1000)),
            endTime: BigInt(Math.floor(new Date(order.endTime).getTime() / 1000)),
          },
          blueprintHash: order.blueprintHash,
          signature: order.signature,
        },
        withdrawalPlan: undefined,
        blockNumber: order.publishedBlock,
        timestamp: Number(new Date(order.publishedTimestamp).getTime()),
        totalAvailableBdv: availableAmount,
        amountConvertibleNextExecution: TV.min(
          availableAmount,
          transformed?.convertUpParams?.maxBeansConvertPerExecution ?? TV.ZERO,
        ),
        // Will be filled in later
        meetsConditions: {
          price: false,
          bonus: false,
          capacity: false,
        },
        orderInfo: {
          lastExecutedTimestamp: bd.lastExecutedTimestamp,
          bdvLeftToConvert,
        },
        isComplete: bd.orderComplete,
      };
    });

    return {
      orders: res,
      lastUpdated: response.lastUpdated,
      totalRecords: response.totalRecords,
    };
  };

type UseTractorConvertOrderbookOptions<T = ConvertUpOrderbookEntry[]> = {
  /** The Blueprint Publisher Address If none provided, all orders will be returned */
  address?: HashString;
  /**
   * If true, only cancelled orders will be returned
   * If false, only uncompleted orders will be returned
   * If undefined, all orders will be returned
   */
  cancelled?: boolean;
  /**
   * If false, only completed orders will be returned
   * If true, only uncompleted orders will be returned
   * If undefined, all orders will be returned
   */
  filterOutCompleted?: boolean;
  /**
   * If true, only fetch data from on-chain.
   */
  chainOnly?: boolean;
  /**
   * Whether queries are enabled.
   */
  enabled?: boolean;
} & Pick<QueryObserverOptions<any[] | undefined, DefaultError, T>, "select">;

const empty: UseTractorConvertOrderbookOptions<ConvertUpOrderbookEntry[]> = {
  enabled: true,
};

export function useTractorConvertUpOrderbook<T = ConvertUpOrderbookEntry[]>(
  params?: UseTractorConvertOrderbookOptions<T>,
) {
  const chainId = useChainId();
  const client = usePublicClient({ chainId });
  const diamond = useProtocolAddress();

  const { address, chainOnly = false, enabled = true } = params ?? empty;

  const { data: orders, ...ordersQuery } = useTractorAPIConvertUpOrders({
    address,
    cancelled: params?.cancelled,
    chainOnly,
    enabled,
  });

  const envExists = Boolean(import.meta.env.VITE_TRACTOR_CONVERT_URL);
  const orderQueriesError = !!ordersQuery.error;

  // check if the API data exists, is not loading, and is not an error
  const ordersAPIDataExists = Boolean(orders?.orders && !ordersQuery.isLoading && !ordersQuery.isError);

  // only run the chain query if we have a client, a max temperature, the API data exists, and we have a latest block reference.
  const orderChainQueryEnabled = (chainOnly || ordersAPIDataExists) && enabled;

  /**
   * If the orders API request failed, fetch since the TRACTOR_DEPLOYMENT_BLOCK
   * otherwise,
   * - DEV, use a 24 hour lookback to allow for forwarding seasons locally
   * - PROD, use a 1 hour lookback
   */
  const scopeKey = [
    "convertUp",
    chainId,
    diamond,
    address?.toLowerCase() ?? "all-publishers",
    Number(params?.filterOutCompleted ?? true),
    Number(params?.cancelled ?? "any"),
    chainOnly,
  ].join(":");
  const apiSync = useTractorApiSync(scopeKey, orders, ordersQuery.dataUpdatedAt ?? 0, orders?.lastUpdated ?? 0);
  const ordersChainQueryKey = [
    ...queryKeys.tractor.convertUpOrdersV0Chain(chainOnly ? 1 : 0, params),
    chainId,
    diamond,
    address?.toLowerCase() ?? "all-publishers",
  ] as const;

  const ordersChainQuery = useQuery({
    queryKey: ordersChainQueryKey,
    queryFn: async () => {
      if (!client) return [];
      const apiSnapshot = apiSync.recordAttempt();
      const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
      const latestBlock = await client.getBlock({ blockNumber });
      const lookbackBlocks = getLookbackBlocks(
        chainOnly,
        orderQueriesError,
        latestBlock.number,
        apiSnapshot.data?.lastUpdated,
      );

      const events = await loadConvertUpOrderbookData(
        address,
        diamond,
        client,
        latestBlock,
        chainOnly ? [] : apiSnapshot.data?.orders ?? [],
        lookbackBlocks,
        {
          cancelled: params?.cancelled,
          filterOutCompleted: params?.filterOutCompleted ?? true,
        },
      );

      return events;
    },
    enabled: orderChainQueryEnabled,
    select: params?.select,
    ...defaultQuerySettingsMedium,
  });

  const isPendingChainSync = useSyncTractorChainQuery(apiSync, {
    enabled: orderChainQueryEnabled,
    chainOnly,
    chainIsFetching: ordersChainQuery.isFetching ?? false,
    chainDataUpdatedAt: ordersChainQuery.dataUpdatedAt ?? 0,
    chainErrorUpdatedAt: ordersChainQuery.errorUpdatedAt ?? 0,
    refetchChain: ordersChainQuery.refetch,
  });

  const isActive = Boolean(enabled && client);
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;

  const refetch = useCallback(async () => {
    if (!isActiveRef.current) return undefined;
    if (chainOnly) {
      return ordersChainQuery.refetch({ cancelRefetch: false });
    }
    const apiResult = await ordersQuery.refetch({ cancelRefetch: false });
    if (!apiSync.isCurrentScope() || !isActiveRef.current) {
      return apiResult;
    }
    apiSync.updateSnapshot(apiResult?.data, apiResult?.dataUpdatedAt, apiResult?.data?.lastUpdated);
    return ordersChainQuery.refetch({ cancelRefetch: false });
  }, [ordersChainQuery, ordersQuery, chainOnly, apiSync]);

  const isFetching = chainOnly
    ? Boolean(ordersChainQuery.isFetching)
    : Boolean(ordersQuery.isFetching || ordersChainQuery.isFetching || isPendingChainSync);
  const error = chainOnly ? ordersChainQuery.error : ordersChainQuery.error || ordersQuery.error;

  return { ...ordersChainQuery, error, isFetching, refetch } as const;
}
