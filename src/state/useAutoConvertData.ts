import { autoConvertABI } from "@/constants/abi/autoConvertABI";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { useSeason } from "@/state/useSunData";
import {
  type AutoConvertFlowStateData,
  type AutoConvertFlowWindowData,
  type AutoConvertLimitsData,
  type AutoConvertResetPauseData,
  type AutoConvertResetPolicyData,
  type AutoConvertScheduleData,
  type AutoConvertSeasonHistoryRow,
  type AutoConvertSnapshot,
  type AutoConvertStateData,
  type AutoConvertWellPlanData,
  type AutoConvertWellSnapshot,
  type SiloRedemptionSummary,
  deriveAutoConvertStatus,
} from "@/utils/autoConvertStatus";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  type Address,
  type Client,
  decodeEventLog,
  parseAbi,
  toFunctionSelector,
  zeroAddress,
} from "viem";
import { getBlock, getLogs, readContract } from "viem/actions";
import { useChainId, useConfig } from "wagmi";

const AUX_VIEWS_ABI = parseAbi([
  "function facetAddress(bytes4 selector) view returns (address)",
  "function paused() view returns (bool)",
  "function season() view returns (uint32)",
]);

const WELL_TRADING_FLOW_ABI = parseAbi([
  "function tradingFlow() view returns (uint256 version, int256 cumulative, uint256 invalidity)",
]);

const AUTO_CONVERT_EVENT_NAMES = new Set([
  "AutoConvertDecision",
  "AutoConvertBatch",
  "AutoConvertFlowState",
  "AutoConvertActivated",
  "AutoConvertEnded",
  "AutoConvertPauseChanged",
  "AutoConvertResetPauseStarted",
  "AutoConvertResetPauseExpired",
  "AutoConvertResetPauseClearedByCompletion",
  "AutoConvertScheduleStarted",
  "AutoConvertScheduleReset",
]);

export interface AutoConvertHistoryResult {
  rows: AutoConvertSeasonHistoryRow[];
  latestFlowStatus?: number;
  latestDecision?: { season: number; outcome: number; reason: number };
}

export async function readAutoConvertHistory(
  client: Client,
  diamond: Address,
  chainId: number,
): Promise<AutoConvertHistoryResult> {
  try {
    const latestBlock = await getBlock(client, { blockTag: "latest" });
    const lookback = chainId === 1337 || chainId === 31337 || chainId === 41337 ? 100_000n : 20_000n;
    const fromBlock = latestBlock.number > lookback ? latestBlock.number - lookback : 0n;

    const rawLogs = await getLogs(client, {
      address: diamond,
      fromBlock,
      toBlock: latestBlock.number,
    });

    const bySeason = new Map<number, AutoConvertSeasonHistoryRow>();
    let latestFlowStatus: number | undefined;
    let latestFlowBlock = -1n;
    let latestFlowLogIndex = -1;
    let latestDecision: { season: number; outcome: number; reason: number } | undefined;
    let latestDecisionBlock = -1n;
    let latestDecisionLogIndex = -1;

    const getOrCreate = (season: number, blockNumber: bigint, txHash?: string): AutoConvertSeasonHistoryRow => {
      let row = bySeason.get(season);
      if (!row) {
        row = {
          season,
          blockNumber,
          txHash,
          bdvConverted: 0n,
        };
        bySeason.set(season, row);
      } else if (blockNumber >= row.blockNumber) {
        row.blockNumber = blockNumber;
        if (txHash) row.txHash = txHash;
      }
      return row;
    };

    for (const log of rawLogs) {
      let decoded: { eventName: string; args: Record<string, unknown> };
      try {
        decoded = decodeEventLog({
          abi: autoConvertABI,
          data: log.data,
          topics: log.topics,
          strict: false,
        }) as unknown as { eventName: string; args: Record<string, unknown> };
      } catch {
        continue;
      }

      if (!AUTO_CONVERT_EVENT_NAMES.has(decoded.eventName)) continue;

      const args = decoded.args ?? {};
      const blockNumber = log.blockNumber ?? 0n;
      const logIndex = log.logIndex ?? 0;
      const txHash = log.transactionHash ?? undefined;
      const cycleId = Number(args.autoConvertCycleId ?? args.programId ?? 0);

      switch (decoded.eventName) {
        case "AutoConvertDecision": {
          const season = Number(args.season ?? 0);
          if (season <= 0) break;
          const row = getOrCreate(season, blockNumber, txHash);
          const outcome = Number(args.outcome ?? 0);
          const reason = Number(args.reason ?? 0);
          row.autoConvertCycleId = cycleId || row.autoConvertCycleId;
          row.outcome = outcome;
          row.reason = reason;
          row.gasUsed = BigInt((args.gasUsed as bigint | number | undefined) ?? 0n);
          const bdv = BigInt((args.bdvConverted as bigint | number | undefined) ?? 0n);
          if (bdv > row.bdvConverted) row.bdvConverted = bdv;
          if (
            blockNumber > latestDecisionBlock ||
            (blockNumber === latestDecisionBlock && logIndex > latestDecisionLogIndex)
          ) {
            latestDecisionBlock = blockNumber;
            latestDecisionLogIndex = logIndex;
            latestDecision = { season, outcome, reason };
          }
          break;
        }
        case "AutoConvertBatch": {
          const season = Number(args.observationSeason ?? 0);
          if (season <= 0) break;
          const row = getOrCreate(season, blockNumber, txHash);
          row.autoConvertCycleId = cycleId || row.autoConvertCycleId;
          row.wellCount = Number(args.wellCount ?? 0);
          row.bdvConverted = BigInt((args.bdvConverted as bigint | number | undefined) ?? 0n);
          const details = args.details as Record<string, unknown> | undefined;
          if (details) {
            row.targetPriceWad = BigInt((details.targetPriceWad as bigint | number | undefined) ?? 0n);
            row.marketTargetWad = BigInt((details.marketTargetWad as bigint | number | undefined) ?? 0n);
            row.inventoryLimited = Boolean(details.inventoryLimited);
          }
          row.eventLabel = "Converted";
          break;
        }
        case "AutoConvertFlowState": {
          const season = Number(args.season ?? 0);
          const phase = Number(args.phase ?? 0);
          const flowArgs = args.state as Record<string, unknown> | undefined;
          if (season <= 0 || !flowArgs) break;
          const row = getOrCreate(season, blockNumber, txHash);
          row.autoConvertCycleId = cycleId || row.autoConvertCycleId;
          row.chillFactor = BigInt((flowArgs.eligibility as bigint | number | undefined) ?? 0n);
          row.requiredChillFactor = BigInt((flowArgs.requiredSeasons as bigint | number | undefined) ?? 0n);
          row.qualified = Boolean(flowArgs.activated);
          row.outflowPaused = Boolean(flowArgs.outflowPaused);
          row.windowReady = Boolean(flowArgs.windowReady);
          row.windowSamples = Number(flowArgs.windowSamples ?? 0);
          const pintoPrice = BigInt((flowArgs.pintoPriceUsd as bigint | number | undefined) ?? 0n);
          if (pintoPrice > 0n) row.pintoPriceUsd = pintoPrice;
          const allowance = BigInt((flowArgs.allowanceUsd as bigint | number | undefined) ?? 0n);
          if (allowance > 0n) row.allowanceUsd = allowance;
          if (phase === 0 && Boolean(flowArgs.observationProcessed)) {
            const status = Number(flowArgs.status ?? 0);
            row.flowStatus = status;
            row.adverseUsd = BigInt((flowArgs.adverseUsd as bigint | number | undefined) ?? 0n);
            if (status === 7) {
              row.eventLabel = "Peg Restored (Cycle Completed)";
            } else if (status === 5 && !row.eventLabel) {
              row.eventLabel = "Qualified";
            }
            if (
              blockNumber > latestFlowBlock ||
              (blockNumber === latestFlowBlock && logIndex > latestFlowLogIndex)
            ) {
              latestFlowBlock = blockNumber;
              latestFlowLogIndex = logIndex;
              latestFlowStatus = status;
            }
          }
          break;
        }
        case "AutoConvertResetPauseStarted": {
          const season = Number(args.season ?? 0);
          if (season <= 0) break;
          const row = getOrCreate(season, blockNumber, txHash);
          row.eventLabel = `Reset Pause → S${Number(args.pauseUntilSeason ?? 0)}`;
          break;
        }
        case "AutoConvertResetPauseClearedByCompletion": {
          const season = Number(args.season ?? 0);
          if (season <= 0) break;
          const row = getOrCreate(season, blockNumber, txHash);
          row.eventLabel = "Peg Restored (Pause Cleared)";
          break;
        }
        case "AutoConvertResetPauseExpired": {
          const season = Number(args.season ?? 0);
          if (season <= 0) break;
          const row = getOrCreate(season, blockNumber, txHash);
          if (!row.eventLabel) row.eventLabel = "Reset Pause Expired";
          break;
        }
        case "AutoConvertScheduleStarted": {
          const season = Number(args.referenceSeason ?? 0);
          if (season <= 0) break;
          const row = getOrCreate(season, blockNumber, txHash);
          if (!row.eventLabel) row.eventLabel = "Schedule Started";
          break;
        }
        case "AutoConvertScheduleReset": {
          const season = Number(args.referenceSeason ?? 0);
          if (season <= 0) break;
          const row = getOrCreate(season, blockNumber, txHash);
          row.eventLabel = "Schedule Reset";
          break;
        }
        case "AutoConvertPauseChanged": {
          const paused = Boolean(args.paused);
          const highestSeason = Math.max(0, ...Array.from(bySeason.keys()));
          if (highestSeason > 0) {
            const row = bySeason.get(highestSeason);
            if (row) row.eventLabel = paused ? "Governance Paused" : "Governance Unpaused";
          }
          break;
        }
        case "AutoConvertEnded": {
          const highestSeason = Math.max(0, ...Array.from(bySeason.keys()));
          if (highestSeason > 0) {
            const row = bySeason.get(highestSeason);
            if (row) row.eventLabel = "Ended";
          }
          break;
        }
        default:
          break;
      }
    }

    // Compute cumulative BDV ascending, then return descending (most recent first)
    const ascending = Array.from(bySeason.values()).sort((a, b) => a.season - b.season);
    let runningBdv = 0n;
    let lastCycle: number | undefined;
    for (const row of ascending) {
      if (row.autoConvertCycleId && lastCycle !== undefined && row.autoConvertCycleId !== lastCycle) {
        runningBdv = 0n;
      }
      if (row.autoConvertCycleId) lastCycle = row.autoConvertCycleId;
      runningBdv += row.bdvConverted;
      row.cumulativeBdvConverted = runningBdv;
    }

    return {
      rows: ascending.reverse(),
      latestFlowStatus,
      latestDecision,
    };
  } catch {
    return { rows: [] };
  }
}

export async function readAutoConvertSnapshot(
  client: Client,
  diamond: Address,
  historyMeta?: Pick<AutoConvertHistoryResult, "latestFlowStatus" | "latestDecision">,
): Promise<AutoConvertSnapshot | null> {
  const block = await getBlock(client, { blockTag: "latest" });
  const options = { address: diamond, blockNumber: block.number };

  const facet = await readContract(client, {
    ...options,
    abi: AUX_VIEWS_ABI,
    functionName: "facetAddress",
    args: [toFunctionSelector("getAutoConvertState()")],
  });
  if (facet === zeroAddress) {
    return null;
  }

  const [
    rawState,
    rawFlow,
    rawWindow,
    rawSchedule,
    rawLimits,
    rawResetPause,
    rawResetPauseDuration,
    rawResetPolicy,
    rawMinPositionValue,
    rawOutflowMultiplierBps,
    rawPricePolicy,
    rawRedemptionPolicy,
    rawRedemptionEma,
    protocolPaused,
    onChainSeason,
  ] = await Promise.all([
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertState" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertFlowState" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertFlowWindow" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertSchedule" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertLimits" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertResetPause" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertResetPauseDuration" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertResetPolicy" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertMinPositionValue" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertOutflowMultiplierBps" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertPricePolicy" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getSiloRedemptionPolicy" }),
    readContract(client, { ...options, abi: autoConvertABI, functionName: "getSiloRedemptionEmaState" }),
    readContract(client, { ...options, abi: AUX_VIEWS_ABI, functionName: "paused" }).catch(() => false),
    readContract(client, { ...options, abi: AUX_VIEWS_ABI, functionName: "season" }).catch(() => 0),
  ]);

  const stateRecord = rawState as unknown as Record<string, unknown>;
  const state: AutoConvertStateData = {
    configured: Boolean(stateRecord.configured),
    active: Boolean(stateRecord.active),
    paused: Boolean(stateRecord.paused),
    autoConvertCycleId: Number(stateRecord.autoConvertCycleId ?? stateRecord.programId ?? 0),
    configVersion: Number(stateRecord.configVersion ?? 0),
    activationSeason: Number(stateRecord.activationSeason ?? 0),
    lastUsedObservationSeason: Number(stateRecord.lastUsedObservationSeason ?? 0),
    totalBdvConverted: BigInt((stateRecord.totalBdvConverted as bigint | undefined) ?? 0n),
    wells: (stateRecord.wells as readonly Address[]) ?? [],
  };

  const flow: AutoConvertFlowStateData = {
    enabled: Boolean(rawFlow.enabled),
    priceAggregation: Number(rawFlow.priceAggregation),
    counter: {
      eligibility: rawFlow.counter.eligibility,
      lastConsumedSeason: rawFlow.counter.lastConsumedSeason,
      lastClosedAt: Number(rawFlow.counter.lastClosedAt),
      initialized: Boolean(rawFlow.counter.initialized),
      activated: Boolean(rawFlow.counter.activated),
    },
    opening: {
      valid: Boolean(rawFlow.opening.valid),
      season: Number(rawFlow.opening.season),
      configVersion: Number(rawFlow.opening.configVersion),
      timestamp: Number(rawFlow.opening.timestamp),
      pintoPriceUsd: rawFlow.opening.pintoPriceUsd,
      wells: rawFlow.opening.wells.map((w) => ({
        well: w.well,
        configuration: w.configuration,
        cumulative: w.cumulative,
        invalidity: w.invalidity,
        quotePriceUsd: w.quotePriceUsd,
        tokenUnit: w.tokenUnit,
        completedQuoteReserve: w.completedQuoteReserve,
      })),
    },
    values: {
      status: Number(rawFlow.values.status),
      liquidityUsd: rawFlow.values.liquidityUsd,
      supplyUsd: rawFlow.values.supplyUsd,
      minimumUsd: rawFlow.values.minimumUsd,
      allowanceUsd: rawFlow.values.allowanceUsd,
    },
    pintoSupply: rawFlow.pintoSupply,
    unharvestablePods: rawFlow.unharvestablePods,
    requiredChillFactor: rawFlow.requiredChillFactor,
    outflowPaused: Boolean(rawFlow.outflowPaused),
    outflowMeasurementValid: Boolean(rawFlow.outflowMeasurementValid),
    outflowObservedAt: Number(rawFlow.outflowObservedAt),
    outflowAverageUsd: rawFlow.outflowAverageUsd,
    outflowAllowanceUsd: rawFlow.outflowAllowanceUsd,
    launchCreditPending: Boolean(rawFlow.launchCreditPending),
  };

  const flowWindow: AutoConvertFlowWindowData = {
    ready: Boolean(rawWindow.ready),
    samples: Number(rawWindow.samples),
    openedAt: Number(rawWindow.openedAt),
    closedAt: Number(rawWindow.closedAt),
    netFlowUsd: rawWindow.netFlowUsd,
    averageHourlyFlowUsd: rawWindow.averageHourlyFlowUsd,
  };

  const schedule: AutoConvertScheduleData = {
    referenceSeason: Number(rawSchedule.referenceSeason),
    referencePriceUsd: rawSchedule.referencePriceUsd,
    durationSeasons: rawSchedule.durationSeasons,
    hourlyPriceFactor: rawSchedule.hourlyPriceFactor,
  };

  const limits: AutoConvertLimitsData = {
    maxWells: Number(rawLimits.maxWells),
    maxPositions: Number(rawLimits.maxPositions),
    maxPositionsPerWell: Number(rawLimits.maxPositionsPerWell),
    maxPriceImpactBps: Number(rawLimits.maxPriceImpactBps),
    observationIntervalTolerance: Number(rawLimits.observationIntervalTolerance),
    maxObservationAge: Number(rawLimits.maxObservationAge),
    hourlyPriceFactor: rawLimits.hourlyPriceFactor,
  };

  const resetPause: AutoConvertResetPauseData = {
    paused: Boolean(rawResetPause[0]),
    pauseUntilSeason: Number(rawResetPause[1]),
    durationSunrises: Number(rawResetPauseDuration[0]),
    durationConfigured: Boolean(rawResetPauseDuration[1]),
  };

  const resetPolicy: AutoConvertResetPolicyData = {
    configured: Boolean(rawResetPolicy.configured),
    bufferBps: Number(rawResetPolicy.bufferBps),
    cycleResetEnabled: Boolean(rawResetPolicy.cycleResetEnabled),
    cycleBufferBps: Number(rawResetPolicy.cycleBufferBps),
  };

  let basketPlan: { targetPriceWad: bigint; wells: AutoConvertWellPlanData[] } | undefined;
  if (state.active && schedule.hourlyPriceFactor > 0n) {
    try {
      const [targetPriceWad, rawWellPlans] = await readContract(client, {
        ...options,
        abi: autoConvertABI,
        functionName: "getAutoConvertBasketPlan",
      });
      basketPlan = {
        targetPriceWad,
        wells: rawWellPlans.map((wp) => ({
          well: wp.well,
          lpAmount: wp.lpAmount,
          beanAmount: wp.beanAmount,
          valueUsd: wp.valueUsd,
          lossUsd: wp.lossUsd,
          currentPriceWad: wp.currentPriceWad,
          postPriceWad: wp.postPriceWad,
          targetAlreadyMet: Boolean(wp.targetAlreadyMet),
          sourceExhausted: Boolean(wp.sourceExhausted),
        })),
      };
    } catch {
      basketPlan = undefined;
    }
  }

  const openingWellMap = new Map(flow.opening.wells.map((w) => [w.well.toLowerCase(), w]));
  const planWellMap = new Map((basketPlan?.wells ?? []).map((w) => [w.well.toLowerCase(), w]));

  const wells: AutoConvertWellSnapshot[] = await Promise.all(
    state.wells.map(async (well) => {
      const [rawPrio, rawNext, rawObs, rawOrd, rawMig, redemptionEnabled, liveTradingFlow] = await Promise.all([
        readContract(client, { ...options, abi: autoConvertABI, functionName: "getAutoConvertPriority", args: [well] }),
        readContract(client, {
          ...options,
          abi: autoConvertABI,
          functionName: "getAutoConvertNextCandidate",
          args: [well],
        }),
        readContract(client, {
          ...options,
          abi: autoConvertABI,
          functionName: "getAutoConvertWellObservation",
          args: [well],
        }),
        readContract(client, {
          ...options,
          abi: autoConvertABI,
          functionName: "getOrderedDepositStatus",
          args: [well],
        }),
        readContract(client, {
          ...options,
          abi: autoConvertABI,
          functionName: "getOrderedDepositMigration",
          args: [well],
        }),
        readContract(client, {
          ...options,
          abi: autoConvertABI,
          functionName: "isSiloRedemptionWell",
          args: [well],
        }),
        readContract(client, {
          address: well,
          blockNumber: block.number,
          abi: WELL_TRADING_FLOW_ABI,
          functionName: "tradingFlow",
        }).catch(() => undefined),
      ]);

      const openingRef = openingWellMap.get(well.toLowerCase());
      const flowInvalidated =
        flow.opening.valid && openingRef !== undefined && liveTradingFlow !== undefined
          ? liveTradingFlow[0] === 1n && liveTradingFlow[2] !== openingRef.invalidity
          : false;

      return {
        well,
        priority: {
          newestFirst: Boolean(rawPrio[0]),
          pintoRate: Number(rawPrio[1]),
          lpRate: Number(rawPrio[2]),
          minPositionLp: rawPrio[3],
          indexedCount: rawPrio[4],
          complete: Boolean(rawPrio[5]),
        },
        nextCandidate: {
          account: rawNext[0].account,
          well: rawNext[0].well,
          stem: rawNext[0].stem,
          amount: rawNext[0].amount,
          ready: Boolean(rawNext[1]),
        },
        observation: {
          valid: Boolean(rawObs.valid),
          season: Number(rawObs.season),
          configVersion: Number(rawObs.configVersion),
          timestamp: Number(rawObs.timestamp),
          reserve0: rawObs.reserve0,
          reserve1: rawObs.reserve1,
          twaDeltaB: rawObs.twaDeltaB,
          beanUsdPrice: rawObs.beanUsdPrice,
        },
        orderedDeposits: {
          enabled: Boolean(rawOrd.enabled),
          complete: Boolean(rawOrd.complete),
          count: rawOrd.count,
          indexedAmount: rawOrd.indexedAmount,
          depositedAmount: rawOrd.depositedAmount,
        },
        migration: {
          operator: rawMig.operator,
          configured: Boolean(rawMig.configured),
          verified: Boolean(rawMig.verified),
        },
        plan: planWellMap.get(well.toLowerCase()),
        redemptionEnabled: Boolean(redemptionEnabled),
        flowInvalidated,
      };
    }),
  );

  const [minGrownStalkPerBdv, initializedSeason] = rawRedemptionPolicy;
  const [meanScaled, activeSeasons, configuredSeasons, lastSeason] = rawRedemptionEma;
  const redemption: SiloRedemptionSummary = {
    minGrownStalkPerBdv,
    initializedSeason: Number(initializedSeason),
    meanScaled,
    activeSeasons: Number(activeSeasons),
    configuredSeasons: Number(configuredSeasons),
    lastSeason: Number(lastSeason),
    warmingUp: minGrownStalkPerBdv === 0n && meanScaled === 0n && Number(configuredSeasons) > 0,
  };

  const currentSeason = Number(onChainSeason);
  const status = deriveAutoConvertStatus({
    currentSeason,
    protocolPaused: Boolean(protocolPaused),
    state,
    flow,
    window: flowWindow,
    schedule,
    limits,
    resetPause,
    outflowMultiplierBps: Number(rawOutflowMultiplierBps),
    wells,
    basketPlan,
    latestFlowStatus: historyMeta?.latestFlowStatus,
    latestDecision: historyMeta?.latestDecision,
  });

  return {
    supported: true,
    blockNumber: block.number,
    timestamp: block.timestamp,
    currentSeason,
    protocolPaused: Boolean(protocolPaused),
    state,
    flow,
    window: flowWindow,
    schedule,
    limits,
    resetPause,
    resetPolicy,
    minPositionValueUsd: rawMinPositionValue[0],
    minPositionValueConfigured: Boolean(rawMinPositionValue[1]),
    outflowMultiplierBps: Number(rawOutflowMultiplierBps),
    pricePolicy: {
      maxStepBps: Number(rawPricePolicy[0]),
      minimumFeeBps: Number(rawPricePolicy[1]),
    },
    basketPlan,
    wells,
    redemption,
    latestFlowStatus: historyMeta?.latestFlowStatus,
    latestDecision: historyMeta?.latestDecision,
    status,
  };
}

export function useAutoConvertHistory() {
  const chainId = useChainId();
  const config = useConfig();
  const diamond = useProtocolAddress();
  const season = useSeason();
  const enabled = Boolean(diamond && [8453, 1337, 31337, 41337].includes(chainId));

  return useQuery({
    queryKey: ["autoConvertHistory", chainId, diamond, season],
    enabled,
    queryFn: async () => {
      const client = config.getClient({ chainId });
      return readAutoConvertHistory(client, diamond, chainId);
    },
    staleTime: 10_000,
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
  });
}

export function useAutoConvertData() {
  const chainId = useChainId();
  const config = useConfig();
  const diamond = useProtocolAddress();
  const season = useSeason();
  const historyQuery = useAutoConvertHistory();
  const enabled = Boolean(diamond && [8453, 1337, 31337, 41337].includes(chainId));

  const latestFlowStatus = historyQuery.data?.latestFlowStatus;
  const latestDecision = historyQuery.data?.latestDecision;

  const query = useQuery({
    queryKey: ["autoConvert", chainId, diamond, season, latestFlowStatus ?? "none", latestDecision?.season ?? 0],
    enabled,
    queryFn: async () => {
      const client = config.getClient({ chainId });
      return readAutoConvertSnapshot(client, diamond, {
        latestFlowStatus,
        latestDecision,
      });
    },
    staleTime: 5_000,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });

  return {
    data: query.data ?? null,
    history: historyQuery.data?.rows ?? [],
    isLoading: query.isLoading,
    isHistoryLoading: historyQuery.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
}

export function useAutoConvertWellData(wellAddress?: string) {
  const { data, isLoading, isError } = useAutoConvertData();

  const well = useMemo(() => {
    if (!data || !wellAddress) return undefined;
    const target = wellAddress.toLowerCase();
    return data.wells.find((w) => w.well.toLowerCase() === target);
  }, [data, wellAddress]);

  return {
    snapshot: data,
    well,
    isLoading,
    isError,
  };
}
