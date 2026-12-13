import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { useSiloRedemptionSupported } from "@/state/useAutoConvertData";
import { useSeason } from "@/state/useSunData";
import useTokenData from "@/state/useTokenData";
import { type RedemptionSnapshot, readRedemptionSnapshot } from "@/utils/siloRedemption";
import type { Token } from "@/utils/types";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { getBlock } from "viem/actions";
import { useAccount, useChainId, useConfig } from "wagmi";

export interface TokenRedemptionEligibility {
  supported: boolean;
  enabled: boolean;
  warmingUp: boolean;
  threshold: bigint;
  eligibleStems: Set<string>;
  isLoading: boolean;
  isError: boolean;
}

/**
 * Queries authoritative on-chain per-stem SiloRedemption eligibility via
 * `readRedemptionSnapshot` (which uses `eligibleGrownStalkForDeposit`, audit #13).
 * Used by DepositsTable and DepositDialog so crate badges match the withdrawal contract.
 */
export function useTokenRedemptionEligibility(token: Token, hasDeposits: boolean): TokenRedemptionEligibility {
  const { address } = useAccount();
  const chainId = useChainId();
  const config = useConfig();
  const diamond = useProtocolAddress();
  const season = useSeason();
  const tokens = useTokenData();
  const { isSupported: redemptionSupported } = useSiloRedemptionSupported();

  const isPinto = token.address.toLowerCase() === tokens.mainToken.address.toLowerCase();
  const candidateWells = isPinto
    ? tokens.lpTokens.filter((lp) => lp.isWhitelisted).map((lp) => lp.address)
    : token.isLP
      ? [token.address]
      : [];

  const queryEnabled = Boolean(
    redemptionSupported &&
      address &&
      hasDeposits &&
      !token.isSiloWrapped &&
      candidateWells.length > 0 &&
      [8453, 1337, 31337, 41337].includes(chainId),
  );

  const query = useQuery({
    queryKey: [
      "siloRedemption",
      chainId,
      diamond,
      "eligibility",
      address,
      token.address,
      candidateWells.join(","),
      season,
    ],
    enabled: queryEnabled,
    queryFn: async () => {
      if (!address || candidateWells.length === 0) return null;
      const client = config.getClient({ chainId });
      const block = await getBlock(client, { blockTag: "latest" });
      let fallbackSnapshot: RedemptionSnapshot | null = null;
      // For Pinto, scan whitelisted Wells until finding an enabled redemption route
      // (matching useSiloRedemptionAvailability) so a disabled first LP doesn't hide eligibility.
      for (const well of candidateWells) {
        const snap = await readRedemptionSnapshot(
          client,
          {
            account: address,
            diamond,
            pinto: tokens.mainToken.address,
            well,
            kind: isPinto ? "pinto" : "lp",
          },
          block.number,
        );
        if (snap.enabled) return snap;
        if (!fallbackSnapshot || snap.warmingUp) fallbackSnapshot = snap;
        if (!snap.supported) return snap;
      }
      return fallbackSnapshot;
    },
    staleTime: 5_000,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });

  const activeSnapshot = queryEnabled && !query.isError ? query.data : null;

  const eligibleStems = useMemo(() => {
    const set = new Set<string>();
    if (!activeSnapshot?.enabled) return set;
    for (const d of activeSnapshot.deposits) {
      if (d.eligible && d.available > 0n) {
        set.add(d.stem.toString());
      }
    }
    return set;
  }, [activeSnapshot]);

  return {
    supported: Boolean(activeSnapshot?.supported),
    enabled: Boolean(activeSnapshot?.enabled),
    warmingUp: Boolean(activeSnapshot?.warmingUp),
    threshold: activeSnapshot?.threshold ?? 0n,
    eligibleStems,
    isLoading: queryEnabled && query.isLoading,
    isError: queryEnabled && query.isError,
  };
}
