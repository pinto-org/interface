import { WHITELISTED_TOKEN_ADDRESSES, getTokenNameByIndex } from "@/utils/token";
import { type Address, isAddressEqual } from "viem";
import { TIP_SOURCE_LOWEST_PRICE, TIP_SOURCE_LOWEST_SEEDS } from "./order";

/**
 * Where the tips of an order come from. "PINTO" also uses the Pinto that a run harvests or plants. An address stands
 * for the Deposits of one LP token.
 */
export type TipSource = "PINTO" | "PINTO_THEN_LP" | "LEAST_SEEDS" | "BEST_PRICE" | Address;

export interface TokenWhitelistStatus {
  token: Address;
  isWhitelisted: boolean;
  isWhitelistedLp: boolean;
}

/** Only an order that is limited to Pinto never exchanges LP tokens. */
export const tipSourceUsesLP = (source: TipSource) => source !== "PINTO";

/** The order stores positions in the on-chain token list. PINTO must be the first one: the contract relies on it. */
export function resolveTipSource(
  source: TipSource,
  statuses: readonly TokenWhitelistStatus[],
  mainToken: Address,
): number[] {
  if (source === "LEAST_SEEDS") return [TIP_SOURCE_LOWEST_SEEDS];
  if (source === "BEST_PRICE") return [TIP_SOURCE_LOWEST_PRICE];
  if (!statuses[0] || !isAddressEqual(statuses[0].token, mainToken)) {
    throw new Error("The token list of the protocol could not be read");
  }
  if (source === "PINTO") return [0];

  const lpIndices = statuses.flatMap((status, index) =>
    status.isWhitelisted && status.isWhitelistedLp ? [index] : [],
  );
  if (source === "PINTO_THEN_LP") return [0, ...lpIndices];

  const index = lpIndices.find((candidate) => isAddressEqual(statuses[candidate].token, source));
  if (index === undefined) throw new Error("This token cannot be used for tips");
  return [index];
}

/** The name of a token in the signed order. */
export function tipTokenName(index: number): string {
  if (index < WHITELISTED_TOKEN_ADDRESSES.length) return getTokenNameByIndex(index);
  return `token ${index}`;
}
