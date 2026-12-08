import { TokenValue } from "@/classes/TokenValue";
import { ComboInputField } from "@/components/ComboInputField";
import SiloOutputDisplay from "@/components/SiloOutputDisplay";
import { useFarmerSilo } from "@/state/useFarmerSilo";
import { useSiloData } from "@/state/useSiloData";
import { redemptionLosses } from "@/utils/redemptionLosses";
import {
  type RedemptionDeposit,
  parseRedemptionAmount,
  selectMixedWithdrawalDeposits,
  selectRedemptionDeposits,
} from "@/utils/siloRedemption";
import type { Token } from "@/utils/types";
import { noop } from "@/utils/utils";
import { useMemo } from "react";
import { formatUnits } from "viem";

export default function FeeFreeWithdrawalAmount({
  token,
  amount,
  setAmount,
  deposits,
  disabled,
  loading,
  allowMixed = false,
}: {
  token: Token;
  amount: string;
  setAmount: (value: string) => void;
  deposits: readonly RedemptionDeposit[];
  disabled: boolean;
  loading: boolean;
  allowMixed?: boolean;
}) {
  const farmer = useFarmerSilo();
  const silo = useSiloData();
  const feeFreeAvailable = deposits.reduce((sum, deposit) => sum + (deposit.eligible ? deposit.available : 0n), 0n);
  const totalAvailable = deposits.reduce((sum, deposit) => sum + (deposit.available > 0n ? deposit.available : 0n), 0n);
  const maxAvailable = allowMixed ? totalAvailable : feeFreeAvailable;
  const balanceMap = useMemo(
    () => new Map([[token, TokenValue.fromBlockchain(maxAvailable, token.decimals)]]),
    [token, maxAvailable],
  );
  let exceedsAvailable = false;
  let losses: ReturnType<typeof redemptionLosses>;
  try {
    const parsed = parseRedemptionAmount(amount, token.decimals);
    exceedsAvailable = parsed > maxAvailable;
    if (parsed > 0n && !exceedsAvailable && !loading && !farmer.depositsError) {
      const selection = allowMixed
        ? selectMixedWithdrawalDeposits(deposits, parsed).combined
        : selectRedemptionDeposits(deposits, parsed);
      const crates = farmer.deposits.get(token)?.deposits ?? [];
      // A balance refresh must not combine new eligibility with stale reward amounts.
      const consistent = selection.stems.every((stem) => {
        const snapshot = deposits.find((deposit) => deposit.stem === stem);
        const crate = crates.find((deposit) => deposit.stem.toBigInt() === stem);
        return (
          crate &&
          snapshot &&
          crate.amount.toBigInt() === snapshot.amount &&
          crate.depositBdv.toBigInt() === snapshot.bdv
        );
      });
      if (consistent) losses = redemptionLosses(selection, crates, silo.averageGrownStalkPerBdvPerSeason);
    }
  } catch {
    // Invalid, excessive, or incomplete amounts have no withdrawal preview.
  }
  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="min-h-10 flex flex-wrap items-center justify-between gap-2 pb-1">
          <span className="pinto-sm sm:pinto-body-light text-pinto-light sm:text-pinto-light">Amount to Withdraw</span>
          {allowMixed && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={disabled || loading || feeFreeAvailable === 0n}
                onClick={() => setAmount(formatUnits(feeFreeAvailable, token.decimals))}
                className="inline-flex items-center h-7 px-2.5 rounded-full border border-pinto-green-2 bg-pinto-green-1 text-xs font-medium text-pinto-green-4 hover:bg-pinto-green-2/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                Max Fee-Free
              </button>
              <button
                type="button"
                disabled={disabled || loading || totalAvailable === 0n}
                onClick={() => setAmount(formatUnits(totalAvailable, token.decimals))}
                className="inline-flex items-center h-7 px-2.5 rounded-full border border-pinto-gray-2 bg-pinto-gray-1 text-xs font-medium text-pinto-secondary hover:bg-pinto-gray-2/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                Max Overall
              </button>
            </div>
          )}
        </div>
        <ComboInputField
          amount={amount}
          setAmount={setAmount}
          selectedToken={token}
          setToken={noop}
          tokenAndBalanceMap={balanceMap}
          mode="balance"
          disableButton
          disableClamping
          disableDebounce
          disableInput={disabled || loading}
          isLoading={loading}
          error={exceedsAvailable}
          altText={allowMixed ? "Total balance:" : "Eligible balance:"}
          balanceTextClassName={exceedsAvailable ? "text-red-500" : undefined}
        />
      </div>
      {losses && (
        <SiloOutputDisplay
          title=""
          stalk={losses.stalk}
          seeds={losses.seeds}
          stalkLabel="Stalk Burnt"
          seedsLabel="Seeds Lost"
          showNegativeDeltas
          showGrownStalkSeasonsNotice
          showGrownStalkTime
          grownStalkSeasons={losses.seasons}
        />
      )}
    </div>
  );
}
