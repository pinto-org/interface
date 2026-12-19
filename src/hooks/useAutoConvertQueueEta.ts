import { autoConvertABI } from "@/constants/abi/autoConvertABI";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { useAutoConvertWellData } from "@/state/useAutoConvertData";
import { useSeason } from "@/state/useSunData";
import type { Token } from "@/utils/types";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { type Address, type Client, formatUnits, parseAbi, zeroHash } from "viem";
import { getBlock, readContract } from "viem/actions";
import { useAccount, useChainId, useConfig } from "wagmi";

const GERMINATING_ABI = parseAbi(["function getGerminatingStem(address token) view returns (int96)"]);
const PAGE_LIMIT = 50n;
const MAX_PAGES = 20; // Up to 1,000 indexed crates per Well

export interface OrderedDepositEntry {
  account: Address;
  stem: bigint;
  amount: bigint;
  bdv: bigint;
}

export type DepositQueueStatus = "next" | "queued" | "germinating" | "below_floor";

export interface DepositQueueEta {
  stem: string;
  status: DepositQueueStatus;
  /** 1-based rank among eligible deposits in this Well's priority queue (undefined if germinating / below_floor). */
  queueRank?: number;
  /** Total eligible LP strictly ahead of this deposit in priority order. */
  lpAhead: bigint;
  /** LP amount of this deposit. */
  amount: bigint;
  /** Estimated Seasons until conversion starts (assuming steady current pace & no other buying/selling). */
  estSeasonsStart?: number;
  /** Estimated Seasons until this deposit finishes converting. */
  estSeasonsEnd?: number;
}

export interface WellQueueEtaResult {
  etaByStem: Map<string, DepositQueueEta>;
  earliestEligible?: DepositQueueEta;
  totalEligibleCrates: number;
  truncated: boolean;
}

export function formatQueueLpAmount(amount: bigint, decimals: number): string {
  const num = Number(formatUnits(amount, decimals));
  if (!Number.isFinite(num) || num === 0) return "0";
  if (num >= 1) return num.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (num >= 0.01) return num.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return num.toLocaleString("en-US", { maximumSignificantDigits: 3 });
}

export function formatSeasonsEtaCompact(start?: number, end?: number): string | undefined {
  if (start === undefined) return undefined;
  if (end !== undefined && end > start) {
    return `~${start.toLocaleString("en-US")}–${end.toLocaleString("en-US")} Seasons`;
  }
  return `~${start.toLocaleString("en-US")} ${start === 1 ? "Season" : "Seasons"}`;
}

export function formatSeasonsEta(start?: number, end?: number): string {
  if (start === undefined) return "Pace unavailable";
  const fmtCount = (n: number) => {
    if (n >= 48) {
      const days = Math.round(n / 24);
      return `~${n.toLocaleString("en-US")} Seasons (~${days}d)`;
    }
    return `~${n} ${n === 1 ? "Season" : "Seasons"}`;
  };
  if (end !== undefined && end > start) {
    if (end >= 48 && start < 48) {
      return `~${start}–${end.toLocaleString("en-US")} Seasons (~${Math.round(end / 24)}d)`;
    }
    if (start >= 48) {
      return `~${start.toLocaleString("en-US")}–${end.toLocaleString("en-US")} Seasons (~${Math.round(start / 24)}–${Math.round(end / 24)}d)`;
    }
    return `~${start}–${end} Seasons`;
  }
  return fmtCount(start);
}

/**
 * Computes exact per-deposit queue position, LP ahead, and estimated Seasons until
 * conversion assuming no other buying or selling at the current per-Sunrise LP pace.
 */
export function computeWellQueueEtas({
  entries,
  account,
  newestFirst,
  minPositionLp,
  germinatingStem,
  lpPerSeason,
  isActive,
  truncated = false,
}: {
  entries: readonly OrderedDepositEntry[];
  account: Address;
  newestFirst: boolean;
  minPositionLp: bigint;
  germinatingStem: bigint;
  lpPerSeason: bigint;
  isActive: boolean;
  truncated?: boolean;
}): WellQueueEtaResult {
  const target = account.toLowerCase();
  const ordered = newestFirst ? [...entries].reverse() : [...entries];

  const etaByStem = new Map<string, DepositQueueEta>();
  let earliestEligible: DepositQueueEta | undefined;
  let lpAhead = 0n;
  let eligibleRank = 0;

  for (const entry of ordered) {
    const isUser = entry.account.toLowerCase() === target;
    const isGerminating = entry.stem >= germinatingStem;
    const isBelowFloor = minPositionLp > 0n && entry.amount < minPositionLp;
    const isEligible = !isGerminating && entry.bdv > 0n && !isBelowFloor && minPositionLp > 0n && entry.amount > 0n;

    if (isEligible) {
      eligibleRank += 1;
      if (isUser) {
        let estSeasonsStart: number | undefined;
        let estSeasonsEnd: number | undefined;
        if (isActive && lpPerSeason > 0n) {
          estSeasonsStart = Number(lpAhead / lpPerSeason) + 1;
          estSeasonsEnd = Number((lpAhead + entry.amount - 1n) / lpPerSeason) + 1;
        }
        const eta: DepositQueueEta = {
          stem: entry.stem.toString(),
          status: eligibleRank === 1 ? "next" : "queued",
          queueRank: eligibleRank,
          lpAhead,
          amount: entry.amount,
          estSeasonsStart,
          estSeasonsEnd,
        };
        etaByStem.set(eta.stem, eta);
        if (!earliestEligible) earliestEligible = eta;
      }
      lpAhead += entry.amount;
    } else if (isUser && entry.amount > 0n) {
      const eta: DepositQueueEta = {
        stem: entry.stem.toString(),
        status: isGerminating ? "germinating" : "below_floor",
        lpAhead: 0n,
        amount: entry.amount,
      };
      etaByStem.set(eta.stem, eta);
    }
  }

  return {
    etaByStem,
    earliestEligible,
    totalEligibleCrates: eligibleRank,
    truncated,
  };
}

async function readOrderedQueueSnapshot(
  client: Client,
  diamond: Address,
  well: Address,
): Promise<{ entries: OrderedDepositEntry[]; germinatingStem: bigint; truncated: boolean }> {
  const block = await getBlock(client, { blockTag: "latest" });
  const germinatingStem = await readContract(client, {
    address: diamond,
    abi: GERMINATING_ABI,
    functionName: "getGerminatingStem",
    args: [well],
    blockNumber: block.number,
  });

  const entries: OrderedDepositEntry[] = [];
  let cursor: `0x${string}` = zeroHash;
  let truncated = false;

  for (let page = 0; page < MAX_PAGES; page++) {
    const [batch, nextAfter] = await readContract(client, {
      address: diamond,
      abi: autoConvertABI,
      functionName: "getOrderedDeposits",
      args: [well, cursor, PAGE_LIMIT],
      blockNumber: block.number,
    });
    for (const item of batch) {
      entries.push({
        account: item.account,
        stem: BigInt(item.stem),
        amount: BigInt(item.amount),
        bdv: BigInt(item.bdv),
      });
    }
    if (batch.length === 0 || nextAfter === zeroHash) break;
    cursor = nextAfter;
    if (page === MAX_PAGES - 1) truncated = true;
  }

  return { entries, germinatingStem, truncated };
}

export function useAutoConvertQueueEta(token?: Token, enabledOverride = true) {
  const chainId = useChainId();
  const config = useConfig();
  const diamond = useProtocolAddress();
  const season = useSeason();
  const { address } = useAccount();
  const { snapshot, well } = useAutoConvertWellData(token?.isLP ? token.address : undefined);

  const lpPerSeason = well?.plan?.lpAmount ?? 0n;
  const isActive = Boolean(snapshot?.status.isActive && !well?.flowInvalidated);

  const shouldFetch = Boolean(
    enabledOverride &&
      isActive &&
      token?.isLP &&
      address &&
      diamond &&
      well?.priority.complete &&
      [8453, 1337, 31337, 41337].includes(chainId),
  );

  const query = useQuery({
    queryKey: [
      "autoConvertQueueEta",
      chainId,
      diamond,
      token?.address?.toLowerCase(),
      season,
      well?.priority.indexedCount?.toString(),
    ],
    enabled: shouldFetch,
    queryFn: async () => {
      if (!token) throw new Error("Token is required");
      const client = config.getClient({ chainId });
      return readOrderedQueueSnapshot(client, diamond, token.address);
    },
    staleTime: 10_000,
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
  });

  const computed = useMemo<WellQueueEtaResult>(() => {
    if (!isActive || !query.data || !address || !well) {
      return { etaByStem: new Map(), totalEligibleCrates: 0, truncated: false };
    }
    return computeWellQueueEtas({
      entries: query.data.entries,
      account: address,
      newestFirst: well.priority.newestFirst,
      minPositionLp: well.priority.minPositionLp,
      germinatingStem: query.data.germinatingStem,
      lpPerSeason,
      isActive,
      truncated: query.data.truncated,
    });
  }, [query.data, address, well, lpPerSeason, isActive]);

  return {
    ...computed,
    lpPerSeason,
    isActive,
    isLoading: shouldFetch && query.isLoading,
  };
}
