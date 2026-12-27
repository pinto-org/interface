import { TV } from "@/classes/TokenValue";
import { SeasonalChartData } from "@/components/charts/SeasonalChart";
import { PODS, STALK } from "@/constants/internalTokens";
import { MAIN_TOKEN, PINTO, S_MAIN_TOKEN } from "@/constants/tokens";
import { SiloHourlySnapshot } from "@/generated/gql/pintostalk/graphql";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { useSunData } from "@/state/useSunData";
import { useSunriseTemperature } from "@/state/useSunriseTemperature";
import { useChainConstant } from "@/utils/chain";
import { Token, UseSeasonalResult } from "@/utils/types";
import { HashString, MayArray } from "@/utils/types.generic";
import { useMemo } from "react";
import { useAccount } from "wagmi";
import { useCacheWithSGFallback, useShouldUseSGFallback } from "./queries/useCacheQuery";
import useSeasonalBasinSummarySG from "./queries/useSeasonalBasinSummarySG";
import useSeasonalBeanBeanSG from "./queries/useSeasonalBeanBeanSG";
import useSeasonalBeanstalkFieldCache from "./queries/useSeasonalBeanstalkFieldCache";
import useSeasonalBeanstalkFieldSG from "./queries/useSeasonalBeanstalkFieldSG";
import useSeasonalBeanstalkSiloCache, {
  useSeasonalBeanstalkSiloActiveFarmersCache,
} from "./queries/useSeasonalBeanstalkSiloCache";
import useSeasonalBeanstalkSiloSG, {
  useSeasonalBeanstalkSiloActiveFarmersSG,
} from "./queries/useSeasonalBeanstalkSiloSG";
import useSeasonalBeanstalkWrappedDepositsSG from "./queries/useSeasonalBeanstalkWrappedDepositsSG";
import useSeasonalFarmerCache from "./queries/useSeasonalFarmerCache";
import useSeasonalFarmerSG from "./queries/useSeasonalFarmerSG";
import useSeasonalFarmerSiloAssetTokenCache from "./queries/useSeasonalFarmerSiloAssetTokenCache";
import useSeasonalFarmerSiloAssetTokenSG from "./queries/useSeasonalFarmerSiloAssetTokenSG";
import useSeasonalTractorSnapshots, {
  ConvertUpV0Snapshot,
  SowV0Snapshot,
  TractorSnapshotV2,
  useSeasonalTractorSnapshotsV2,
} from "./queries/useSeasonalTractorSnapshots";
import { mergeUseSeasonalQueriesResults } from "./utils";

/** ==================== Bean BeanHourlySnapshot ==================== **/

export function useSeasonalPrice(fromSeason: number, toSeason: number, enabled = true): UseSeasonalResult {
  return useSeasonalBeanBeanSG(
    fromSeason,
    toSeason,
    (beanHourly, _timestamp) => ({
      season: Number(beanHourly.season.season),
      value: Number(beanHourly.instPrice),
      timestamp: new Date(Number(beanHourly.createdTimestamp) * 1000),
    }),
    { enabled },
  );
}

export function useSeasonalSupply(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanBeanSG(fromSeason, toSeason, (beanHourly, timestamp) => ({
    season: Number(beanHourly.season.season),
    value: TV.fromBlockchain(beanHourly.supply, PINTO.decimals).toNumber(),
    timestamp,
  }));
}

export function useSeasonalMcap(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanBeanSG(fromSeason, toSeason, (beanHourly, _timestamp) => ({
    season: Number(beanHourly.season.season),
    value: Number(beanHourly.marketCap),
    timestamp: new Date(Number(beanHourly.createdTimestamp) * 1000),
  }));
}

export function useSeasonalL2SR(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanBeanSG(fromSeason, toSeason, (beanHourly, _timestamp) => {
    const season = Number(beanHourly.season.season);
    let value = Number(beanHourly.l2sr);
    // For seasons 1-3, the twa liquidity isnt computable onchain, thus the protocl l2sr is not computable.
    // Use a manual calculation from the instantaneous liquidity instead.
    // This is the only acceptable usage of liquidityUSD in the bean subgraph (use basin instead).
    if (season <= 3) {
      value = Number(beanHourly.liquidityUSD) / TV.fromBlockchain(beanHourly.supply, PINTO.decimals).toNumber();
    }

    return {
      season,
      value,
      timestamp: new Date(Number(beanHourly.createdTimestamp) * 1000),
    };
  });
}

/** ==================== Bean Season ==================== **/

export function useSeasonalTotalLiquidity(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBasinSummarySG(fromSeason, toSeason, (basinHourly, timestamp) => ({
    season: Number(basinHourly.season.season),
    value: Number(basinHourly.totalLiquidityUSD),
    timestamp,
  }));
}

/** ==================== Farmer SiloHourlySnapshot ==================== **/

// ----- Helper functions -----
function calcSeasonalGrownStalk(siloHourly: SiloHourlySnapshot) {
  return TV.fromBlockchain(
    BigInt(siloHourly.stalk) +
      BigInt(siloHourly.germinatingStalk) -
      BigInt(siloHourly.depositedBDV) * BigInt(10) ** BigInt(10),
    STALK.decimals,
  );
}
function calcGrownStalkPerBDV(siloHourly: SiloHourlySnapshot, bdvDecimals: number) {
  const grownStalk = calcSeasonalGrownStalk(siloHourly);
  const depositedBDV = TV.fromBlockchain(siloHourly.depositedBDV, bdvDecimals);
  return grownStalk.div(depositedBDV);
}

// Cache version helper - uses the cache query result type
type CacheSiloSnapshot = { stalk: any; germinatingStalk: any; depositedBDV: any };
function calcSeasonalGrownStalkCache(siloHourly: CacheSiloSnapshot) {
  return TV.fromBlockchain(
    BigInt(siloHourly.stalk) +
      BigInt(siloHourly.germinatingStalk) -
      BigInt(siloHourly.depositedBDV) * BigInt(10) ** BigInt(10),
    STALK.decimals,
  );
}
function calcGrownStalkPerBDVCache(siloHourly: CacheSiloSnapshot, bdvDecimals: number) {
  const grownStalk = calcSeasonalGrownStalkCache(siloHourly);
  const depositedBDV = TV.fromBlockchain(siloHourly.depositedBDV, bdvDecimals);
  return grownStalk.div(depositedBDV);
}

// ----- Seasonal Hooks -----
export function useFarmerSeasonalPlantedPinto(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalFarmerSG(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value: TV.fromBlockchain(siloHourly.plantedBeans, PINTO.decimals).toNumber(),
    timestamp,
  }));
}

export function useFarmerSeasonalClaimedGrownStalkBalance(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalFarmerSG(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value: calcSeasonalGrownStalk(siloHourly).toNumber(),
    timestamp,
  }));
}

function useFarmerSeasonalClaimedGrownStalkBalanceCacheInternal(
  fromSeason: number,
  toSeason: number,
): UseSeasonalResult {
  return useSeasonalFarmerCache(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value: calcSeasonalGrownStalkCache(siloHourly).toNumber(),
    timestamp,
  }));
}

export function useFarmerSeasonalClaimedGrownStalkBalanceCache(
  fromSeason: number,
  toSeason: number,
): UseSeasonalResult {
  const cacheResult = useFarmerSeasonalClaimedGrownStalkBalanceCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalFarmerSG(
    fromSeason,
    toSeason,
    (siloHourly, timestamp) => ({
      season: Number(siloHourly.season),
      value: calcSeasonalGrownStalk(siloHourly).toNumber(),
      timestamp,
    }),
    undefined,
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

export function useFarmerSeasonalGrownStalkPerDepositedBDV(fromSeason: number, toSeason: number, account?: HashString) {
  const token = useChainConstant(MAIN_TOKEN);

  return useSeasonalFarmerSG(
    fromSeason,
    toSeason,
    (siloHourly, timestamp) => ({
      season: Number(siloHourly.season),
      value: calcGrownStalkPerBDV(siloHourly, token.decimals).toNumber(),
      timestamp,
    }),
    account,
  );
}

function useFarmerSeasonalGrownStalkPerDepositedBDVCacheInternal(
  fromSeason: number,
  toSeason: number,
  account?: HashString,
) {
  const token = useChainConstant(MAIN_TOKEN);

  return useSeasonalFarmerCache(
    fromSeason,
    toSeason,
    (siloHourly, timestamp) => ({
      season: Number(siloHourly.season),
      value: calcGrownStalkPerBDVCache(siloHourly, token.decimals).toNumber(),
      timestamp,
    }),
    account,
  );
}

export function useFarmerSeasonalGrownStalkPerDepositedBDVCache(
  fromSeason: number,
  toSeason: number,
  account?: HashString,
) {
  const token = useChainConstant(MAIN_TOKEN);
  const cacheResult = useFarmerSeasonalGrownStalkPerDepositedBDVCacheInternal(fromSeason, toSeason, account);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalFarmerSG(
    fromSeason,
    toSeason,
    (siloHourly, timestamp) => ({
      season: Number(siloHourly.season),
      value: calcGrownStalkPerBDV(siloHourly, token.decimals).toNumber(),
      timestamp,
    }),
    account,
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

// This is O(n * m) where m is the total number of seasons in range. Unclear if this will scale appropriately.
export function useFarmerSeasonalStalkOwnership(fromSeason: number, toSeason: number): UseSeasonalResult {
  const beanstalkStalk = useSeasonalStalk(fromSeason, toSeason);
  const farmerStalkOwnership = useSeasonalFarmerSG(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value:
      TV.fromBlockchain(siloHourly.stalk, STALK.decimals).toNumber() /
      (beanstalkStalk.data?.find((item) => item.season === Number(siloHourly.season))?.value ?? Infinity),
    timestamp,
  }));

  if (beanstalkStalk.isLoading || farmerStalkOwnership.isLoading) {
    return { isLoading: true, isError: false, data: undefined };
  }

  if (beanstalkStalk.isError || farmerStalkOwnership.isError) {
    return { isLoading: false, isError: true, data: undefined };
  }

  return farmerStalkOwnership;
}

function useFarmerSeasonalStalkOwnershipCacheInternal(fromSeason: number, toSeason: number): UseSeasonalResult {
  const beanstalkStalk = useSeasonalStalkCacheInternal(fromSeason, toSeason);
  const farmerStalkOwnership = useSeasonalFarmerCache(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value:
      TV.fromBlockchain(siloHourly.stalk, STALK.decimals).toNumber() /
      (beanstalkStalk.data?.find((item) => item.season === Number(siloHourly.season))?.value ?? Infinity),
    timestamp,
  }));

  if (beanstalkStalk.isLoading || farmerStalkOwnership.isLoading) {
    return { isLoading: true, isError: false, data: undefined };
  }

  if (beanstalkStalk.isError || farmerStalkOwnership.isError) {
    return { isLoading: false, isError: true, data: undefined };
  }

  return farmerStalkOwnership;
}

export function useFarmerSeasonalStalkOwnershipCache(fromSeason: number, toSeason: number): UseSeasonalResult {
  const cacheResult = useFarmerSeasonalStalkOwnershipCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);

  // For SG fallback, we need to get beanstalk stalk data too
  const beanstalkStalk = useSeasonalBeanstalkSiloSG(
    fromSeason,
    toSeason,
    (siloHourly, timestamp) => ({
      season: Number(siloHourly.season),
      value: TV.fromBlockchain(siloHourly.stalk, STALK.decimals).toNumber(),
      timestamp,
    }),
    shouldUseSG,
  );

  const farmerStalkOwnership = useSeasonalFarmerSG(
    fromSeason,
    toSeason,
    (siloHourly, timestamp) => ({
      season: Number(siloHourly.season),
      value:
        TV.fromBlockchain(siloHourly.stalk, STALK.decimals).toNumber() /
        (beanstalkStalk.data?.find((item) => item.season === Number(siloHourly.season))?.value ?? Infinity),
      timestamp,
    }),
    undefined,
    shouldUseSG,
  );

  // Combine SG results
  const sgResult: UseSeasonalResult = {
    isLoading: beanstalkStalk.isLoading || farmerStalkOwnership.isLoading,
    isError: beanstalkStalk.isError || farmerStalkOwnership.isError,
    data: farmerStalkOwnership.data,
  };

  return useCacheWithSGFallback(cacheResult, sgResult);
}

/**
 * The Seasonal total deposited amount of a token by a farmer
 * If 'account' is not provided, the connected wallet address will be used.
 */
export function useFarmerSeasonalSiloAssetDepositedAmount(
  fromSeason: number,
  toSeason: number,
  token: Token,
  account?: string,
) {
  const { address } = useAccount();

  const siloAccount = account ?? address ?? "";

  return useSeasonalFarmerSiloAssetTokenSG(
    fromSeason,
    toSeason,
    token.address,
    siloAccount,
    (siloAssetHourly, timestamp) => ({
      season: Number(siloAssetHourly.season),
      value: TV.fromBlockchain(siloAssetHourly.depositedAmount, token.decimals).toNumber(),
      timestamp,
    }),
  );
}

function useFarmerSeasonalSiloAssetDepositedAmountCacheInternal(
  fromSeason: number,
  toSeason: number,
  token: Token,
  account?: string,
) {
  const { address } = useAccount();

  const siloAccount = account ?? address ?? "";

  return useSeasonalFarmerSiloAssetTokenCache(
    fromSeason,
    toSeason,
    token.address,
    siloAccount,
    (siloAssetHourly, timestamp) => ({
      season: Number(siloAssetHourly.season),
      value: TV.fromBlockchain(siloAssetHourly.depositedAmount, token.decimals).toNumber(),
      timestamp,
    }),
  );
}

export function useFarmerSeasonalSiloAssetDepositedAmountCache(
  fromSeason: number,
  toSeason: number,
  token: Token,
  account?: string,
) {
  const { address } = useAccount();
  const siloAccount = account ?? address ?? "";

  const cacheResult = useFarmerSeasonalSiloAssetDepositedAmountCacheInternal(fromSeason, toSeason, token, account);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalFarmerSiloAssetTokenSG(
    fromSeason,
    toSeason,
    token.address,
    siloAccount,
    (siloAssetHourly, timestamp) => ({
      season: Number(siloAssetHourly.season),
      value: TV.fromBlockchain(siloAssetHourly.depositedAmount, token.decimals).toNumber(),
      timestamp,
    }),
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

export function useFarmerSeasonalSiloAssetPercentageOfTotalDeposited(
  fromSeason: number,
  toSeason: number,
  token: Token,
  account?: string,
): UseSeasonalResult {
  const diamond = useProtocolAddress();

  const siloAssetDepositedAmount = useFarmerSeasonalSiloAssetDepositedAmount(fromSeason, toSeason, token, account);
  const overallDepositedAmount = useFarmerSeasonalSiloAssetDepositedAmount(fromSeason, toSeason, token, diamond);

  const isLoading = siloAssetDepositedAmount.isLoading || overallDepositedAmount.isLoading;
  const isError = siloAssetDepositedAmount.isError || overallDepositedAmount.isError;

  const data = useMemo(() => {
    if (isLoading || isError) {
      return undefined;
    }

    try {
      return mergeUseSeasonalQueriesResults(
        siloAssetDepositedAmount.data,
        overallDepositedAmount.data,
        (accountHourly, overallHourly) => accountHourly / overallHourly,
      );
    } catch (error) {
      console.error(error);
      return [];
    }
  }, [siloAssetDepositedAmount.data, overallDepositedAmount.data, isLoading, isError]);

  return { data, isLoading, isError };
}

/** ==================== Beanstalk SiloHourlySnapshot ==================== **/

export function useSeasonalStalk(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkSiloSG(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value: TV.fromBlockchain(siloHourly.stalk, STALK.decimals).toNumber(),
    timestamp,
  }));
}

function useSeasonalStalkCacheInternal(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkSiloCache(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value: TV.fromBlockchain(siloHourly.stalk, STALK.decimals).toNumber(),
    timestamp,
  }));
}

export function useSeasonalStalkCache(fromSeason: number, toSeason: number): UseSeasonalResult {
  const cacheResult = useSeasonalStalkCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalBeanstalkSiloSG(
    fromSeason,
    toSeason,
    (siloHourly, timestamp) => ({
      season: Number(siloHourly.season),
      value: TV.fromBlockchain(siloHourly.stalk, STALK.decimals).toNumber(),
      timestamp,
    }),
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

export function useSeasonalBDV(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkSiloSG(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value: TV.fromBlockchain(siloHourly.depositedBDV, PINTO.decimals).toNumber(),
    timestamp,
  }));
}

function useSeasonalBDVCacheInternal(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkSiloCache(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value: TV.fromBlockchain(siloHourly.depositedBDV, PINTO.decimals).toNumber(),
    timestamp,
  }));
}

export function useSeasonalBDVCache(fromSeason: number, toSeason: number): UseSeasonalResult {
  const cacheResult = useSeasonalBDVCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalBeanstalkSiloSG(
    fromSeason,
    toSeason,
    (siloHourly, timestamp) => ({
      season: Number(siloHourly.season),
      value: TV.fromBlockchain(siloHourly.depositedBDV, PINTO.decimals).toNumber(),
      timestamp,
    }),
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

export function useSeasonalAvgSeeds(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkSiloSG(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value: TV.fromBlockchain(siloHourly.avgGrownStalkPerBdvPerSeason, STALK.decimals - 4).toNumber(),
    timestamp,
  }));
}

function useSeasonalAvgSeedsCacheInternal(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkSiloCache(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value: TV.fromBlockchain(siloHourly.grownStalkPerSeason, STALK.decimals - 4).toNumber(),
    timestamp,
  }));
}

export function useSeasonalAvgSeedsCache(fromSeason: number, toSeason: number): UseSeasonalResult {
  const cacheResult = useSeasonalAvgSeedsCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalBeanstalkSiloSG(
    fromSeason,
    toSeason,
    (siloHourly, timestamp) => ({
      season: Number(siloHourly.season),
      value: TV.fromBlockchain(siloHourly.avgGrownStalkPerBdvPerSeason, STALK.decimals - 4).toNumber(),
      timestamp,
    }),
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

export function useSeasonalSiloActiveFarmers(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkSiloActiveFarmersSG(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value: siloHourly.activeFarmers,
    timestamp,
  }));
}

function useSeasonalSiloActiveFarmersCacheInternal(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkSiloActiveFarmersCache(fromSeason, toSeason, (siloHourly, timestamp) => ({
    season: Number(siloHourly.season),
    value: siloHourly.activeFarmers,
    timestamp,
  }));
}

export function useSeasonalSiloActiveFarmersCache(fromSeason: number, toSeason: number): UseSeasonalResult {
  const cacheResult = useSeasonalSiloActiveFarmersCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalBeanstalkSiloActiveFarmersSG(
    fromSeason,
    toSeason,
    (siloHourly, timestamp) => ({
      season: Number(siloHourly.season),
      value: siloHourly.activeFarmers,
      timestamp,
    }),
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

/** ==================== Beanstalk FieldHourlySnapshot ==================== **/

export function computeSeasonalPodRate(
  podLineData: SeasonalChartData[] | undefined,
  supplyData: SeasonalChartData[] | undefined,
): SeasonalChartData[] {
  if (!podLineData?.length || !supplyData?.length) {
    return [];
  }

  const supplyBySeason = new Map<number, number>();
  for (const entry of supplyData) {
    supplyBySeason.set(entry.season, entry.value);
  }

  const podRateBySeason = new Map<number, SeasonalChartData>();
  for (const entry of podLineData) {
    const supply = supplyBySeason.get(entry.season);
    if (supply === undefined) continue;
    podRateBySeason.set(entry.season, {
      season: entry.season,
      value: supply > 0 ? entry.value / supply : 0,
      timestamp: entry.timestamp,
    });
  }

  return Array.from(podRateBySeason.values()).sort((a, b) => a.season - b.season);
}

export function useSeasonalPodRate(fromSeason: number, toSeason: number): UseSeasonalResult {
  const podLine = useSeasonalPodLine(fromSeason, toSeason);
  const supply = useSeasonalSupply(fromSeason, toSeason);
  const isLoading = podLine.isLoading || supply.isLoading;
  const isError = podLine.isError || supply.isError;

  const data = useMemo(() => {
    if (isLoading || isError) {
      return undefined;
    }
    return computeSeasonalPodRate(podLine.data, supply.data);
  }, [podLine.data, supply.data, isLoading, isError]);

  return { data, isLoading, isError };
}

export function useSeasonalPodRateCache(fromSeason: number, toSeason: number): UseSeasonalResult {
  const podLine = useSeasonalPodLineCache(fromSeason, toSeason);
  const supply = useSeasonalSupply(fromSeason, toSeason);
  const isLoading = podLine.isLoading || supply.isLoading;
  const isError = podLine.isError || supply.isError;

  const data = useMemo(() => {
    if (isLoading || isError) {
      return undefined;
    }
    return computeSeasonalPodRate(podLine.data, supply.data);
  }, [podLine.data, supply.data, isLoading, isError]);

  return { data, isLoading, isError };
}

export function useSeasonalTemperature(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldSG(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: Number(fieldHourly.temperature) / 100,
    timestamp,
  }));
}

function useSeasonalTemperatureCacheInternal(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldCache(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: Number(fieldHourly.temperature) / 100,
    timestamp,
  }));
}

export function useSeasonalTemperatureCache(fromSeason: number, toSeason: number) {
  const cacheResult = useSeasonalTemperatureCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalBeanstalkFieldSG(
    fromSeason,
    toSeason,
    (fieldHourly, timestamp) => ({
      season: Number(fieldHourly.season),
      value: Number(fieldHourly.temperature) / 100,
      timestamp,
    }),
    shouldUseSG,
  );
  const result = useCacheWithSGFallback(cacheResult, sgResult);
  const { current, sunriseBlock } = useSunData();
  const latest = result.data?.at(-1);
  const hasCurrent = toSeason === current && latest?.season === current;
  const sunrise = useSunriseTemperature(hasCurrent, current, sunriseBlock);

  // Both chart sources are ascending and store percentages as fractions.
  const data = useMemo(() => {
    if (!result.data || !latest || sunrise?.temperature === undefined) return result.data;
    const value = sunrise.temperature / 100;
    if (value === latest.value) return result.data;
    return [...result.data.slice(0, -1), { ...latest, value }];
  }, [result.data, latest, sunrise?.temperature]);

  // SeasonalChart otherwise retains the old display when only the last value changes.
  return { ...result, data, chartKey: `${latest?.season}:${data?.at(-1)?.value}` };
}

export function useSeasonalPodIndex(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldSG(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromBlockchain(fieldHourly.podIndex, PODS.decimals).toNumber(),
    timestamp,
  }));
}

function useSeasonalPodIndexCacheInternal(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldCache(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromBlockchain(fieldHourly.podIndex, PODS.decimals).toNumber(),
    timestamp,
  }));
}

export function useSeasonalPodIndexCache(fromSeason: number, toSeason: number): UseSeasonalResult {
  const cacheResult = useSeasonalPodIndexCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalBeanstalkFieldSG(
    fromSeason,
    toSeason,
    (fieldHourly, timestamp) => ({
      season: Number(fieldHourly.season),
      value: TV.fromBlockchain(fieldHourly.podIndex, PODS.decimals).toNumber(),
      timestamp,
    }),
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

export function useSeasonalPodLine(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldSG(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromBlockchain(fieldHourly.podIndex - fieldHourly.harvestableIndex, PODS.decimals).toNumber(),
    timestamp,
  }));
}

function useSeasonalPodLineCacheInternal(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldCache(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromBlockchain(
      BigInt(fieldHourly.podIndex) - BigInt(fieldHourly.harvestableIndex),
      PODS.decimals,
    ).toNumber(),
    timestamp,
  }));
}

export function useSeasonalPodLineCache(fromSeason: number, toSeason: number): UseSeasonalResult {
  const cacheResult = useSeasonalPodLineCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalBeanstalkFieldSG(
    fromSeason,
    toSeason,
    (fieldHourly, timestamp) => ({
      season: Number(fieldHourly.season),
      value: TV.fromBlockchain(fieldHourly.podIndex - fieldHourly.harvestableIndex, PODS.decimals).toNumber(),
      timestamp,
    }),
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

export function useSeasonalSownPinto(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldSG(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromBlockchain(fieldHourly.sownBeans, PINTO.decimals).toNumber(),
    timestamp,
  }));
}

function useSeasonalSownPintoCacheInternal(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldCache(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromBlockchain(fieldHourly.sownBeans, PINTO.decimals).toNumber(),
    timestamp,
  }));
}

export function useSeasonalSownPintoCache(fromSeason: number, toSeason: number): UseSeasonalResult {
  const cacheResult = useSeasonalSownPintoCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalBeanstalkFieldSG(
    fromSeason,
    toSeason,
    (fieldHourly, timestamp) => ({
      season: Number(fieldHourly.season),
      value: TV.fromBlockchain(fieldHourly.sownBeans, PINTO.decimals).toNumber(),
      timestamp,
    }),
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

export function useSeasonalPodsHarvested(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldSG(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromBlockchain(fieldHourly.harvestedPods, PODS.decimals).toNumber(),
    timestamp,
  }));
}

function useSeasonalPodsHarvestedCacheInternal(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldCache(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromBlockchain(fieldHourly.harvestedPods, PODS.decimals).toNumber(),
    timestamp,
  }));
}

export function useSeasonalPodsHarvestedCache(fromSeason: number, toSeason: number): UseSeasonalResult {
  const cacheResult = useSeasonalPodsHarvestedCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalBeanstalkFieldSG(
    fromSeason,
    toSeason,
    (fieldHourly, timestamp) => ({
      season: Number(fieldHourly.season),
      value: TV.fromBlockchain(fieldHourly.harvestedPods, PODS.decimals).toNumber(),
      timestamp,
    }),
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

export function useSeasonalCultivationFactor(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldSG(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromHuman(fieldHourly.cultivationFactor || 0, 2).toNumber() / 100,
    timestamp,
  }));
}

export function useSeasonalCultivationTemperature(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldSG(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromHuman(fieldHourly.cultivationTemperature || 0, 2).toNumber() / 100,
    timestamp,
  }));
}

export function useSeasonalSoilSupply(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldSG(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromBlockchain(fieldHourly.issuedSoil, PINTO.decimals).toNumber(),
    timestamp,
  }));
}

function useSeasonalSoilSupplyCacheInternal(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldCache(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromBlockchain(fieldHourly.issuedSoil, PINTO.decimals).toNumber(),
    timestamp,
  }));
}

export function useSeasonalSoilSupplyCache(fromSeason: number, toSeason: number): UseSeasonalResult {
  const cacheResult = useSeasonalSoilSupplyCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalBeanstalkFieldSG(
    fromSeason,
    toSeason,
    (fieldHourly, timestamp) => ({
      season: Number(fieldHourly.season),
      value: TV.fromBlockchain(fieldHourly.issuedSoil, PINTO.decimals).toNumber(),
      timestamp,
    }),
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

export function useSeasonalSoilDemand(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldSG(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromBlockchain(fieldHourly.deltaSownBeans, PINTO.decimals).toNumber(),
    timestamp,
  }));
}

function useSeasonalSoilDemandCacheInternal(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalBeanstalkFieldCache(fromSeason, toSeason, (fieldHourly, timestamp) => ({
    season: Number(fieldHourly.season),
    value: TV.fromBlockchain(fieldHourly.deltaSownBeans, PINTO.decimals).toNumber(),
    timestamp,
  }));
}

export function useSeasonalSoilDemandCache(fromSeason: number, toSeason: number): UseSeasonalResult {
  const cacheResult = useSeasonalSoilDemandCacheInternal(fromSeason, toSeason);
  const shouldUseSG = useShouldUseSGFallback(cacheResult);
  const sgResult = useSeasonalBeanstalkFieldSG(
    fromSeason,
    toSeason,
    (fieldHourly, timestamp) => ({
      season: Number(fieldHourly.season),
      value: TV.fromBlockchain(fieldHourly.deltaSownBeans, PINTO.decimals).toNumber(),
      timestamp,
    }),
    shouldUseSG,
  );
  return useCacheWithSGFallback(cacheResult, sgResult);
}

/** ==================== WrappedDepositERC20HourlySnapshot ==================== **/

export function useSeasonalWrappedDepositExchangeRate(fromSeason: number, toSeason: number): UseSeasonalResult {
  const token = useChainConstant(MAIN_TOKEN);

  return useSeasonalBeanstalkWrappedDepositsSG(fromSeason, toSeason, (wdHourly, timestamp) => ({
    season: Number(wdHourly.season),
    value: TV.fromBlockchain(wdHourly.redeemRate, token.decimals).toNumber(),
    timestamp,
  }));
}

export function useSeasonalWrappedDepositTotalSupply(fromSeason: number, toSeason: number): UseSeasonalResult {
  const token = useChainConstant(S_MAIN_TOKEN);

  return useSeasonalBeanstalkWrappedDepositsSG(fromSeason, toSeason, (data, timestamp) => ({
    season: Number(data.season),
    value: TV.fromBlockchain(data.supply, token.decimals).toNumber(),
    timestamp,
  }));
}

/** ==================== Tractor API Hourly Snapshots ==================== **/

const ALL_ORDER_TYPES: MayArray<"SOW" | "CONVERT_UP"> = ["SOW", "CONVERT_UP"] as const;

export function useSeasonalTractorSownPinto(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalTractorSnapshots("SOW", fromSeason, toSeason, (data) => ({
    season: data.season,
    value: TV.fromBlockchain(data.totalPintoSown, PODS.decimals).toNumber(),
    timestamp: new Date(data.snapshotTimestamp),
  }));
}

export function useSeasonalTractorPodsIssued(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalTractorSnapshots("SOW", fromSeason, toSeason, (data) => ({
    season: data.season,
    value: TV.fromBlockchain(data.totalPodsMinted, PODS.decimals).toNumber(),
    timestamp: new Date(data.snapshotTimestamp),
  }));
}

export function useSeasonalTractorFundedAmount(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalTractorSnapshots("SOW", fromSeason, toSeason, (data) => ({
    season: data.season,
    value: TV.fromBlockchain(data.totalCascadeFundedBelowTemp, PINTO.decimals).toNumber(),
    timestamp: new Date(data.snapshotTimestamp),
  }));
}

export function useSeasonalTractorCumulativeTips(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalTractorSnapshotsV2(ALL_ORDER_TYPES, fromSeason, toSeason, selectTractorCumulativeTipsData);
}

export function useSeasonalTractorMaxSow(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalTractorSnapshots("SOW", fromSeason, toSeason, (data) => ({
    season: data.season,
    value: TV.fromBlockchain(data.maxSowThisSeason, PINTO.decimals).toNumber(),
    timestamp: new Date(data.snapshotTimestamp),
  }));
}

export function useSeasonalTractorMaxActiveTip(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalTractorSnapshotsV2(ALL_ORDER_TYPES, fromSeason, toSeason, selectTractorMaxActiveTipData);
}

export function useSeasonalTractorExecutionsCount(fromSeason: number, toSeason: number): UseSeasonalResult {
  return useSeasonalTractorSnapshotsV2(ALL_ORDER_TYPES, fromSeason, toSeason, selectTractorExecutionsData);
}

export function useSeasonalTractorUniquePublishers(
  fromSeason: number,
  toSeason: number,
  orderType: "SOW" | "CONVERT_UP",
): UseSeasonalResult {
  return useSeasonalTractorSnapshots(orderType, fromSeason, toSeason, (data) => ({
    season: data.season,
    value: data.uniquePublishers,
    timestamp: new Date(data.snapshotTimestamp),
  }));
}

// ==================== Selection Functions ====================

const selectTractorExecutionsData = (data: TractorSnapshotV2) => {
  return selectMultiOrderTypesV2Data(
    data,
    (data) => data.totalExecutions,
    (data) => data.totalExecutions,
    (a, b) => a + b,
  );
};

const selectTractorCumulativeTipsData = (data: TractorSnapshotV2) => {
  return selectMultiOrderTypesV2Data(
    data,
    (data) => TV.fromBlockchain(data.totalTipsPaid, PINTO.decimals).toNumber(),
    (data) => TV.fromBlockchain(data.totalTipsPaid, PINTO.decimals).toNumber(),
    (a, b) => a + b,
  );
};

const selectTractorMaxActiveTipData = (data: TractorSnapshotV2) => {
  return selectMultiOrderTypesV2Data(
    data,
    (data) => TV.fromBlockchain(data.currentMaxTip, PINTO.decimals).toNumber(),
    (data) => TV.fromBlockchain(data.currentMaxTip, PINTO.decimals).toNumber(),
    (a, b) => Math.max(a, b),
  );
};

/**
 *
 * @param data - The tractor snapshot data
 * @param selectSow - The function to select the sow data
 * @param selectConvertUp - The function to select the convert up data
 * @param aggregate - The function to aggregate the sow and convert up data
 * @returns The aggregated seasonal chart data
 */
const selectMultiOrderTypesV2Data = (
  data: TractorSnapshotV2,
  selectSow: (data: SowV0Snapshot) => number,
  selectConvertUp: (data: ConvertUpV0Snapshot) => number,
  combine?: (a: number, b: number) => number,
) => {
  const bySeason: { [season: number]: SeasonalChartData } = {};

  data.SOW.forEach((item) => {
    bySeason[item.season] = {
      season: item.season,
      value: selectSow(item),
      timestamp: new Date(item.snapshotTimestamp),
    };
  });

  data.CONVERT_UP.forEach((item) => {
    const existing = bySeason[item.season];
    if (existing) {
      const value = combine ? combine(existing.value, selectConvertUp(item)) : selectConvertUp(item);
      existing.value = value;
      return;
    }

    bySeason[item.season] = {
      season: item.season,
      value: selectConvertUp(item),
      timestamp: new Date(item.snapshotTimestamp),
    };
  });

  return Object.values(bySeason) satisfies SeasonalChartData[];
};
