import { TokenValue } from "@/classes/TokenValue";
import { PODS } from "@/constants/internalTokens";
import { subgraphs } from "@/constants/subgraph";
import { beanstalkAddress } from "@/generated/contractHooks";
import { FieldSnapshotsDocument, type FieldSnapshotsQuery } from "@/generated/gql/pintostalk/graphql";
import { useQuery } from "@tanstack/react-query";
import request, { gql } from "graphql-request";
import { useChainId } from "wagmi";
import { useSeason } from "./useSunData";
import useTokenData from "./useTokenData";

const LOCAL_FORK_CHAIN_IDS = new Set([1337, 31337, 41337]);

const FIELD_SNAPSHOTS_FORK_QUERY = gql`
  query FieldSnapshotsFork($fieldId: ID!, $first: Int!, $season: Int!) {
    fieldHourlySnapshots(
      first: $first
      orderBy: season
      orderDirection: desc
      where: { field_: { id: $fieldId }, season_lte: $season }
    ) {
      blocksToSoldOutSoil
      caseId
      deltaHarvestablePods
      deltaHarvestedPods
      deltaIssuedSoil
      deltaNumberOfSowers
      deltaNumberOfSows
      deltaPodIndex
      deltaPodRate
      deltaRealRateOfReturn
      deltaSoil
      deltaSownBeans
      deltaTemperature
      deltaUnharvestablePods
      harvestablePods
      harvestedPods
      id
      issuedSoil
      numberOfSowers
      numberOfSows
      podIndex
      podRate
      realRateOfReturn
      season
      seasonBlock
      soil
      soilSoldOut
      sownBeans
      temperature
      unharvestablePods
      updatedAt
    }
  }
`;

export default function useFieldSnapshots(waitForCurrent = false) {
  const season = useSeason();
  const chainId = useChainId();
  const tokenData = useTokenData();
  const fieldId = beanstalkAddress[chainId as keyof typeof beanstalkAddress].toLowerCase();

  const queryKey = ["fieldSnapshots", { chainId: chainId, season: season, variables: [fieldId] }];

  const query = useQuery({
    queryKey: queryKey,
    queryFn: async () => {
      if (LOCAL_FORK_CHAIN_IDS.has(chainId) && season > 0) {
        return request<FieldSnapshotsQuery>(subgraphs[chainId].beanstalk, FIELD_SNAPSHOTS_FORK_QUERY, {
          fieldId,
          first: 48,
          season,
        });
      }
      return request(subgraphs[chainId].beanstalk, FieldSnapshotsDocument, {
        fieldId,
        first: 48,
      });
    },
    select: (data) => {
      const snapshots = data.fieldHourlySnapshots ?? [];
      return snapshots.map((fieldSnapshot) => {
        const _fieldSnapshot = {
          blocksToSoldOutSoil: Number(fieldSnapshot.blocksToSoldOutSoil || 0),
          caseId: Number(fieldSnapshot.caseId || 0),
          deltaHarvestablePods: TokenValue.fromBlockchain(fieldSnapshot.deltaHarvestablePods || 0n, PODS.decimals),
          deltaHarvestedPods: TokenValue.fromBlockchain(fieldSnapshot.deltaHarvestedPods || 0n, PODS.decimals),
          deltaIssuedSoil: TokenValue.fromBlockchain(fieldSnapshot.deltaIssuedSoil || 0n, tokenData.mainToken.decimals),
          deltaNumberOfSowers: fieldSnapshot.deltaNumberOfSowers || 0,
          deltaNumberOfSows: fieldSnapshot.deltaNumberOfSows || 0,
          deltaPodIndex: TokenValue.fromBlockchain(fieldSnapshot.deltaPodIndex || 0n, PODS.decimals),
          deltaPodRate: TokenValue.fromHuman(fieldSnapshot.deltaPodRate || 0n, 18),
          deltaRealRateOfReturn: TokenValue.fromHuman(fieldSnapshot.deltaRealRateOfReturn || 0n, 18),
          deltaSoil: TokenValue.fromBlockchain(fieldSnapshot.deltaSoil || 0n, tokenData.mainToken.decimals),
          deltaSownBeans: TokenValue.fromBlockchain(fieldSnapshot.deltaSownBeans || 0n, tokenData.mainToken.decimals),
          deltaTemperature: fieldSnapshot.deltaTemperature || 0,
          deltaUnharvestablePods: TokenValue.fromBlockchain(fieldSnapshot.deltaUnharvestablePods || 0n, PODS.decimals),
          harvestablePods: TokenValue.fromBlockchain(fieldSnapshot.harvestablePods || 0n, PODS.decimals),
          harvestedPods: TokenValue.fromBlockchain(fieldSnapshot.harvestedPods || 0n, PODS.decimals),
          issuedSoil: TokenValue.fromBlockchain(fieldSnapshot.issuedSoil || 0n, tokenData.mainToken.decimals),
          numberOfSowers: fieldSnapshot.numberOfSowers || 0,
          numberOfSows: fieldSnapshot.numberOfSows || 0,
          podIndex: TokenValue.fromBlockchain(fieldSnapshot.podIndex || 0n, PODS.decimals),
          podRate: TokenValue.fromHuman(fieldSnapshot.podRate || 0n, 18).mul(100),
          realRateOfReturn: TokenValue.fromHuman(fieldSnapshot.realRateOfReturn || 0n, 18).mul(100),
          season: fieldSnapshot.season || 0,
          seasonBlock: Number(fieldSnapshot.seasonBlock || 0),
          soil: TokenValue.fromBlockchain(fieldSnapshot.soil || 0n, tokenData.mainToken.decimals),
          soilSoldOut: fieldSnapshot.soilSoldOut || false,
          sownBeans: TokenValue.fromBlockchain(fieldSnapshot.sownBeans || 0n, tokenData.mainToken.decimals),
          temperature: fieldSnapshot.temperature || 0,
          unharvestablePods: TokenValue.fromBlockchain(fieldSnapshot.unharvestablePods || 0n, PODS.decimals),
          updatedAt: fieldSnapshot.updatedAt,
        };
        return _fieldSnapshot;
      });
    },
    enabled: !!season,
    staleTime: Infinity,
    refetchInterval: ({ state }) =>
      waitForCurrent &&
      state.status === "success" &&
      !state.data?.fieldHourlySnapshots.some((row) => row.season === season)
        ? 60_000
        : false,
  });
  return { data: query.data ?? [], queryKey: queryKey };
}
