import { TokenValue } from "@/classes/TokenValue";
import { subgraphs } from "@/constants/subgraph";
import { useQuery } from "@tanstack/react-query";
import request, { gql } from "graphql-request";
import { useEffect, useMemo } from "react";
import { useChainId } from "wagmi";
import { useSeason } from "./useSunData";
import useTokenData from "./useTokenData";

const LOCAL_FORK_CHAIN_IDS = new Set([1337, 31337, 41337]);

interface SeasonalSupplyWithPriceQuery {
  seasons: Array<{
    season: number;
    raining: boolean;
    price?: string | null;
    deltaBeans?: string | null;
    rewardBeans?: string | null;
    floodSiloBeans?: string | null;
    floodFieldBeans?: string | null;
    incentiveBeans?: string | null;
  }>;
}

const SUPPLY_SNAPSHOTS_QUERY = gql`
  query SeasonalNewPintoSnapshotsWithPrice($first: Int!) {
    seasons(first: $first, orderBy: season, orderDirection: desc) {
      season
      raining
      price
      deltaBeans
      rewardBeans
      floodSiloBeans
      floodFieldBeans
      incentiveBeans
    }
  }
`;

const SUPPLY_SNAPSHOTS_FORK_QUERY = gql`
  query SeasonalNewPintoSnapshotsFork($first: Int!, $season: Int!) {
    seasons(first: $first, orderBy: season, orderDirection: desc, where: { season_lte: $season }) {
      season
      raining
      price
      deltaBeans
      rewardBeans
      floodSiloBeans
      floodFieldBeans
      incentiveBeans
    }
  }
`;

export interface SupplySnapshot {
  season: number;
  raining: boolean;
  price?: number;
  rewardBeans: TokenValue;
  floodSiloBeans: TokenValue;
  floodFieldBeans: TokenValue;
  incentiveBeans: TokenValue;
}

export default function useSupplySnapshots() {
  const season = useSeason();
  const chainId = useChainId();
  const tokenData = useTokenData();
  const isLocalFork = LOCAL_FORK_CHAIN_IDS.has(chainId);

  const queryKey = ["supplySnapshots", { chainId: chainId, ...(isLocalFork ? { season } : {}) }];

  const query = useQuery({
    queryKey: queryKey,
    queryFn: async () => {
      if (isLocalFork && season > 0) {
        return request<SeasonalSupplyWithPriceQuery>(subgraphs[chainId].beanstalk, SUPPLY_SNAPSHOTS_FORK_QUERY, {
          first: 49,
          season,
        });
      }
      return request<SeasonalSupplyWithPriceQuery>(subgraphs[chainId].beanstalk, SUPPLY_SNAPSHOTS_QUERY, {
        first: 49,
      });
    },
    select: (data) => {
      if (!data) return [];
      const snapshots = data.seasons;
      const output: SupplySnapshot[] = [];
      for (const supplySnapshot of snapshots) {
        if (!supplySnapshot) {
          continue;
        }
        const parsedPrice = supplySnapshot.price != null ? Number(supplySnapshot.price) : Number.NaN;
        const _supplySnapshot: SupplySnapshot = {
          season: supplySnapshot.season,
          raining: supplySnapshot.raining,
          price: Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : undefined,
          rewardBeans: TokenValue.fromBlockchain(supplySnapshot.rewardBeans || 0n, tokenData.mainToken.decimals),
          floodSiloBeans: TokenValue.fromBlockchain(supplySnapshot.floodSiloBeans || 0n, tokenData.mainToken.decimals),
          floodFieldBeans: TokenValue.fromBlockchain(
            supplySnapshot.floodFieldBeans || 0n,
            tokenData.mainToken.decimals,
          ),
          incentiveBeans: TokenValue.fromBlockchain(supplySnapshot.incentiveBeans || 0n, tokenData.mainToken.decimals),
        };
        output.push(_supplySnapshot);
      }
      return output;
    },
    enabled: !!season,
    staleTime: Infinity,
  });

  useEffect(() => {
    query.refetch();
  }, [season]);

  return useMemo(
    () => ({
      data: query.data ?? [],
      queryKey: queryKey,
      isLocalFork,
    }),
    [query.data, isLocalFork],
  );
}
