import type { TokenValue } from "@/classes/TokenValue";
import type { SiloTokenData } from "@/utils/types";

export function getTotalDepositedAmount(
  data: Pick<SiloTokenData, "totalDeposited" | "germinatingAmount"> | undefined,
): TokenValue | undefined {
  return data ? data.totalDeposited.add(data.germinatingAmount) : undefined;
}

export function getTotalDepositedUsd(
  data: Pick<SiloTokenData, "totalDeposited" | "germinatingAmount"> | undefined,
  tokenUsdPrice: TokenValue | undefined,
): TokenValue | undefined {
  // Recorded PDV determines rewards; current token prices determine market value.
  const totalDepositedAmount = getTotalDepositedAmount(data);
  return totalDepositedAmount && tokenUsdPrice ? totalDepositedAmount.mul(tokenUsdPrice) : undefined;
}
