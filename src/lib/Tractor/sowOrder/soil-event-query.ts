import { getBaseLookbackFromBlock } from "@/constants/blocks";

const ONE_DAY_SECONDS = 86_400n;
const THIRTY_DAYS_SECONDS = 30n * ONE_DAY_SECONDS;

export interface SoilEventQueryOptions {
  fromBlock: bigint;
  toBlock: "latest";
  args?: {
    season: number;
  };
}

export function getSoilEventQueryOptions(
  latestBlockNumber: bigint | null | undefined,
  currentSeason?: number,
): SoilEventQueryOptions {
  const hasCurrentSeason = typeof currentSeason === "number" && currentSeason > 0;
  const lookbackSeconds = hasCurrentSeason ? ONE_DAY_SECONDS : THIRTY_DAYS_SECONDS;
  const safeLatestBlock = latestBlockNumber ?? 0n;
  const fromBlock = getBaseLookbackFromBlock(safeLatestBlock, lookbackSeconds);

  if (hasCurrentSeason) {
    return {
      fromBlock,
      toBlock: "latest",
      args: {
        season: currentSeason,
      },
    };
  }

  return {
    fromBlock,
    toBlock: "latest",
  };
}
