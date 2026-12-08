import { TokenValue } from "@/classes/TokenValue";
import { subgraphs } from "@/constants/subgraph";
import { beanstalkAddress } from "@/generated/contractHooks";
import { SiloSnapshotsDocument, type SiloSnapshotsQuery } from "@/generated/gql/pintostalk/graphql";
import { useQuery } from "@tanstack/react-query";
import request, { gql } from "graphql-request";
import { useEffect, useMemo } from "react";
import { useChainId } from "wagmi";
import { useSeason } from "./useSunData";
import useTokenData from "./useTokenData";

const LOCAL_FORK_CHAIN_IDS = new Set([1337, 31337, 41337]);

const SILO_SNAPSHOTS_FORK_QUERY = gql`
  query SiloSnapshotsFork($first: Int!, $id: Bytes!, $season: Int!) {
    siloHourlySnapshots(
      first: $first
      orderBy: season
      orderDirection: desc
      where: { silo_: { id: $id }, season_lte: $season }
    ) {
      beanToMaxLpGpPerBdvRatio
      deltaBeanMints
      season
    }
  }
`;

export interface SiloSnapshot {
  deltaBeanMints: TokenValue;
  beanToMaxLpGpPerBdvRatio: TokenValue;
  season: number;
}

export default function useSiloSnapshots() {
  const season = useSeason();
  const chainId = useChainId();
  const tokenData = useTokenData();
  const fieldId = beanstalkAddress[chainId as keyof typeof beanstalkAddress];
  const isLocalFork = LOCAL_FORK_CHAIN_IDS.has(chainId);

  const queryKey = ["siloSnapshots", { chainId: chainId, ...(isLocalFork ? { season } : {}) }];

  const query = useQuery({
    queryKey: queryKey,
    queryFn: async () => {
      if (isLocalFork && season > 0) {
        return request<SiloSnapshotsQuery>(subgraphs[chainId].beanstalk, SILO_SNAPSHOTS_FORK_QUERY, {
          first: 48,
          id: fieldId.toLowerCase(),
          season,
        });
      }
      return request(subgraphs[chainId].beanstalk, SiloSnapshotsDocument, {
        first: 48,
        id: fieldId.toLowerCase(),
      });
    },
    select: (data) => {
      if (!data) return [];
      const snapshots = data.siloHourlySnapshots;
      const output: SiloSnapshot[] = [];
      for (const siloSnapshot of snapshots) {
        if (!siloSnapshot) {
          continue;
        }
        const _siloSnapshot: SiloSnapshot = {
          deltaBeanMints: TokenValue.fromBlockchain(siloSnapshot.deltaBeanMints || 0n, tokenData.mainToken.decimals),
          beanToMaxLpGpPerBdvRatio: TokenValue.fromBlockchain(siloSnapshot.beanToMaxLpGpPerBdvRatio || 0n, 20),
          season: siloSnapshot.season,
        };
        output.push(_siloSnapshot);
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
    }),
    [query.data],
  );
}
