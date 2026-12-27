import { TV } from "@/classes/TokenValue";
import { TIME_TO_BLOCKS } from "@/constants/blocks";
import { PODS, STALK } from "@/constants/internalTokens";
import { defaultQuerySettingsMedium } from "@/constants/query";
import { MAIN_TOKEN } from "@/constants/tokens";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import {
  PublisherTractorExecution,
  TractorAPI,
  TractorAPIResponseExecution,
  TractorEventMapping,
  fetchPublisherTractorExecutionEvents,
} from "@/lib/Tractor";
import { fetchMowPlantHarvestHistory } from "@/lib/Tractor/events/mow-plant-harvest";
import { queryKeys } from "@/state/queryKeys";
import { getChainConstant } from "@/utils/chain";
import { resolveChainId } from "@/utils/chain";
import { getChainTokenMap, getTokenIndex } from "@/utils/token";
import { Token } from "@/utils/types";
import { HashString } from "@/utils/types.generic";
import { isDev } from "@/utils/utils";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useRef } from "react";
import { useChainId, usePublicClient } from "wagmi";
import { useSyncTractorChainQuery, useTractorApiSync } from "./useTractorQueryState";

// ────────────────────────────────────────────────────────────────────────────────
// Fetch ALL EXECUTIONS QUERY
// ────────────────────────────────────────────────────────────────────────────────

export const useTractorAPIExecutionsQuery = (
  publisher: HashString | undefined,
  enabled: boolean = true,
  chainOnly: boolean = false,
) => {
  const chainId = useChainId();

  const selectTractorExecutions = useMemo(() => getSelectTractorExecutions(resolveChainId(chainId)), [chainId]);

  return useQuery({
    queryKey: queryKeys.tractor.tractorExecutions(publisher),
    queryFn: async () => {
      if (!publisher) return undefined;
      const ex = await TractorAPI.getExecutions({ publisher });
      return ex;
    },
    select: selectTractorExecutions,
    enabled: !!publisher && !chainOnly && enabled,
    ...defaultQuerySettingsMedium,
  });
};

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
    return requiredLookback > TIME_TO_BLOCKS.week ? requiredLookback : TIME_TO_BLOCKS.week;
  }
  return requiredLookback;
};

// These executions have no Sow or Convert progress. Keep their loading and error states independent.
export function useMowPlantHarvestHistory(publisher: HashString | undefined, enabled: boolean) {
  const client = usePublicClient();
  const chainId = useChainId();
  const diamond = useProtocolAddress();
  return useQuery({
    queryKey: [...queryKeys.tractor.tractorExecutions(publisher), "mowPlantHarvest", chainId, diamond],
    queryFn: async () => {
      if (!publisher || !client) throw new Error("Missing publisher or client");
      return fetchMowPlantHarvestHistory(client, diamond, publisher);
    },
    enabled: Boolean(enabled && publisher && client),
    ...defaultQuerySettingsMedium,
  });
}

export default function usePublisherTractorExecutions(
  publisher: HashString | undefined,
  enabled: boolean = true,
  chainOnly: boolean = false,
) {
  const chainId = useChainId();
  const client = usePublicClient();
  const diamond = useProtocolAddress();

  const { data: executionData, ...executionsQuery } = useTractorAPIExecutionsQuery(publisher, enabled, chainOnly);

  // Check if the API data exists and has any executions
  const executionsExist = !!executionData;

  // Only run the on-chain event query if we have a client, a publisher AND (the API data exists OR the API request failed)
  const executionsChainQueryEnabled =
    chainOnly || Boolean(client && publisher && Boolean(executionsExist || executionsQuery.error));

  const scopeKey = `executions:${publisher?.toLowerCase() ?? "no-publisher"}:${chainId}:${diamond}:${chainOnly}`;
  const apiSync = useTractorApiSync(
    scopeKey,
    executionData,
    executionsQuery.dataUpdatedAt ?? 0,
    executionData?.lastUpdated ?? 0,
  );

  const executionsChainQueryKey = useMemo(
    () => [...queryKeys.tractor.tractorExecutionsChain(publisher, chainOnly ? 1 : 0), chainId, diamond],
    [publisher, chainOnly, chainId, diamond],
  );

  const executionsChainQuery = useQuery({
    queryKey: executionsChainQueryKey,
    queryFn: async () => {
      if (!publisher || !client) return undefined;
      const apiSnapshot = apiSync.recordAttempt();
      const latestBlock = await client.getBlock({ blockTag: "latest" });
      const lookbackBlocks = getLookbackBlocks(
        chainOnly,
        !!executionsQuery.error,
        latestBlock.number,
        apiSnapshot.data?.lastUpdated,
      );

      const onChainExecutions = await fetchPublisherTractorExecutionEvents(
        client,
        diamond,
        publisher,
        ["sowBlueprintv0", "convertUpBlueprint"],
        latestBlock,
        lookbackBlocks,
      );

      return mergeExecutionsWithApi(chainOnly ? undefined : apiSnapshot.data?.executions, onChainExecutions);
    },
    enabled: executionsChainQueryEnabled && enabled,
    ...defaultQuerySettingsMedium,
  });

  const isPendingChainSync = useSyncTractorChainQuery(apiSync, {
    enabled: executionsChainQueryEnabled && enabled,
    chainOnly,
    chainIsFetching: executionsChainQuery.isFetching ?? false,
    chainDataUpdatedAt: executionsChainQuery.dataUpdatedAt ?? 0,
    chainErrorUpdatedAt: executionsChainQuery.errorUpdatedAt ?? 0,
    refetchChain: executionsChainQuery.refetch,
  });

  const isActive = Boolean(enabled && client && publisher);
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;

  const refetch = useCallback(async () => {
    if (!isActiveRef.current) return undefined;
    if (chainOnly) {
      return executionsChainQuery.refetch({ cancelRefetch: false });
    }
    const apiResult = await executionsQuery.refetch({ cancelRefetch: false });
    if (!apiSync.isCurrentScope() || !isActiveRef.current) {
      return apiResult;
    }
    apiSync.updateSnapshot(apiResult?.data, apiResult?.dataUpdatedAt, apiResult?.data?.lastUpdated);
    return executionsChainQuery.refetch({ cancelRefetch: false });
  }, [chainOnly, executionsChainQuery, executionsQuery, apiSync]);

  const data = executionsChainQuery.data;
  const isLoading =
    data === undefined &&
    ((!chainOnly && executionsQuery.isLoading) || (executionsChainQuery.isLoading && !executionsChainQuery.isError));
  const isFetching = chainOnly
    ? executionsChainQuery.isFetching
    : executionsQuery.isFetching || executionsChainQuery.isFetching || isPendingChainSync;
  const error = chainOnly ? executionsChainQuery.error : executionsChainQuery.error || executionsQuery.error;

  return useMemo(
    () => ({
      data,
      isLoading,
      isFetching,
      error,
      refetch,
    }),
    [data, error, isLoading, isFetching, refetch],
  );
}

// ────────────────────────────────────────────────────────────────────────────────
// Helper Functions & Interfaces
// ────────────────────────────────────────────────────────────────────────────────

export const mergeExecutionsWithApi = (
  apiExecutions: SelectTractorExecutions | undefined,
  onChainExecutions: PublisherTractorExecution[] | undefined,
): PublisherTractorExecution[] => {
  const sowBlueprintv0 = apiExecutions?.sowBlueprintv0 ?? [];
  const convertUpBlueprint = apiExecutions?.convertUpBlueprint ?? [];
  const unknown = apiExecutions?.unknown ?? [];

  const getExecutionIdentity = (transactionHash: string, blueprintHash: string) =>
    `${transactionHash.toLowerCase()}:${blueprintHash.toLowerCase()}`;

  // Create a Set of existing (transactionHash, blueprintHash) pairs for O(1) lookup so a
  // transaction executing multiple blueprints (e.g. SOW + CONVERT_UP) cannot mask another.
  const existingExecutionIds = new Set([
    ...sowBlueprintv0.map((exec) => getExecutionIdentity(exec.transactionHash, exec.blueprintHash)),
    ...convertUpBlueprint.map((exec) => getExecutionIdentity(exec.transactionHash, exec.blueprintHash)),
    ...unknown.map((exec) => getExecutionIdentity(exec.executedTxn, exec.blueprintHash)),
  ]);

  const allExecutions: PublisherTractorExecution[] = [...sowBlueprintv0, ...convertUpBlueprint];

  onChainExecutions?.forEach((exec) => {
    if (!existingExecutionIds.has(getExecutionIdentity(exec.transactionHash, exec.blueprintHash))) {
      allExecutions.push(exec);
    }
  });

  allExecutions.sort((a, b) => b.blockNumber - a.blockNumber);

  return allExecutions;
};

const transformSowEvent = (
  e: Awaited<ReturnType<typeof TractorAPI.getExecutions>>["sowBlueprintV0"][number],
  chainId: number,
): TractorEventMapping<TV>["sow"] => {
  const mainToken = getChainConstant(resolveChainId(chainId), MAIN_TOKEN);

  return {
    account: e.orderInfo.publisher,
    fieldId: 0n,
    index: TV.fromBlockchain(e.blueprintData.index, PODS.decimals),
    beans: TV.fromBlockchain(e.blueprintData.beans, mainToken.decimals),
    pods: TV.fromBlockchain(e.blueprintData.pods, PODS.decimals),
  };
};

const transformConvertUpEvent = (
  e: Awaited<ReturnType<typeof TractorAPI.getExecutions>>["convertUpBlueprintV0"][number],
  chainId: number,
): TractorEventMapping<TV, Token>["convertUp"] => {
  if (!e.blueprintData.usedTokens.length) {
    throw new Error("No used tokens found");
  }

  const tokenMap = getChainTokenMap(resolveChainId(chainId));
  const mainToken = getChainConstant(resolveChainId(chainId), MAIN_TOKEN);

  const bd = e.blueprintData;
  const fromTokens = bd.usedTokens.map((t) => tokenMap[getTokenIndex(t)]);
  const fromAmounts = bd.tokenFromAmounts.map((a, idx) => {
    return TV.fromBlockchain(a, fromTokens[idx].decimals);
  });

  return {
    account: e.orderInfo.publisher,
    fromTokens: bd.usedTokens.map((t) => tokenMap[getTokenIndex(t)]),
    toToken: mainToken,
    fromAmounts,
    beansConverted: TV.fromBlockchain(bd.beansConverted, mainToken.decimals),
    gsBonusStalk: TV.fromBlockchain(bd.gsBonusStalk, STALK.decimals),
  };
};

type SelectTractorExecutions = {
  sowBlueprintv0: PublisherTractorExecution[];
  convertUpBlueprint: PublisherTractorExecution[];
  unknown: TractorAPIResponseExecution<unknown>[];
};

const getSelectTractorExecutions = (chainId: number) => {
  return (args: Awaited<ReturnType<typeof TractorAPI.getExecutions>> | undefined) => {
    if (!args) return undefined;

    const executionsByType: SelectTractorExecutions = {
      sowBlueprintv0: [],
      convertUpBlueprint: [],
      unknown: args.unknown,
    };

    executionsByType.sowBlueprintv0 = args.sowBlueprintV0.map((e) => {
      const sowEv = transformSowEvent(e, chainId);

      return {
        type: "sow",
        blockNumber: e.executedBlock,
        operator: e.operator,
        publisher: e.orderInfo.publisher,
        blueprintHash: e.blueprintHash,
        transactionHash: e.executedTxn,
        timestamp: new Date(e.executedTimestamp).getTime(),
        event: sowEv,
        sowEvent: sowEv,
      };
    });

    executionsByType.convertUpBlueprint = args.convertUpBlueprintV0.map((e) => {
      const ev = transformConvertUpEvent(e, chainId);

      return {
        type: "convertUp",
        blockNumber: e.executedBlock,
        operator: e.operator,
        publisher: e.orderInfo.publisher,
        blueprintHash: e.blueprintHash,
        transactionHash: e.executedTxn,
        timestamp: new Date(e.executedTimestamp).getTime(),
        event: ev,
      };
    });

    return {
      lastUpdated: args.lastUpdated,
      totalRecords: args.totalRecords,
      executions: executionsByType,
    };
  };
};
