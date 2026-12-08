import TooltipSimple from "@/components/TooltipSimple";
import { useAutoConvertWellData } from "@/state/useAutoConvertData";
import {
  formatFeeFreeExitThreshold,
  formatGrownStalkPerBdv,
  formatPriceWad,
  formatUsd6,
} from "@/utils/autoConvertStatus";
import { truncateHex } from "@/utils/format";
import type { Token } from "@/utils/types";
import { Link } from "react-router-dom";
import { formatUnits, zeroAddress } from "viem";
import { useAccount } from "wagmi";
import AutoConvertStatusBadge from "./AutoConvertStatusBadge";

interface AutoConvertWellInfoProps {
  token: Token;
}

export default function AutoConvertWellInfo({ token }: AutoConvertWellInfoProps) {
  const { snapshot, well } = useAutoConvertWellData(token.address);
  const { address } = useAccount();

  if (!snapshot || !snapshot.supported || !token.isLP || !well) {
    return null;
  }

  const { status, redemption, minPositionValueUsd } = snapshot;
  const minLpFormatted = Number(formatUnits(well.priority.minPositionLp, token.decimals)).toLocaleString("en-US", {
    maximumFractionDigits: 4,
  });
  const isUserNext = Boolean(
    address &&
      well.nextCandidate.available &&
      well.nextCandidate.ready &&
      well.nextCandidate.account !== zeroAddress &&
      well.nextCandidate.account.toLowerCase() === address.toLowerCase(),
  );

  let planSummary = status.shortLabel;
  if (well.flowInvalidated) {
    planSummary = "Paused (Flow Guard)";
  } else if (!status.isActive) {
    planSummary = status.shortLabel;
  } else if (well.plan) {
    if (well.plan.lpAmount > 0n) {
      planSummary = `~${formatUsd6(well.plan.valueUsd)} → ${formatPriceWad(well.plan.postPriceWad)}`;
    } else if (well.plan.targetAlreadyMet) {
      planSummary = "Target already met";
    } else if (well.plan.sourceExhausted) {
      planSummary = "No eligible LP above floor";
    } else {
      planSummary = "$0.00";
    }
  } else {
    planSummary = "Unavailable";
  }

  return (
    <div
      data-testid="auto-convert-well-info"
      className="w-full rounded-[1rem] border border-pinto-gray-2 bg-pinto-off-white/50 p-4 sm:p-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="pinto-body font-medium text-pinto-primary">AutoConvert &amp; Fee-Free Exit</span>
          <AutoConvertStatusBadge status={status} compact />
        </div>
        <Link to="/explorer/auto-convert" className="pinto-xs sm:pinto-sm text-pinto-green-4 hover:underline">
          AutoConvert dashboard →
        </Link>
      </div>

      {isUserNext && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs sm:text-sm text-amber-950">
          Your deposit (stem {well.nextCandidate.stem.toString()}) is currently next in the AutoConvert priority queue
          for {token.name}.
        </div>
      )}

      {well.flowInvalidated && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs sm:text-sm text-red-900">
          This Well&apos;s trading flow meter was invalidated this Season. AutoConvert is paused fail-closed until the
          next valid 24-hour flow observation.
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs sm:text-sm">
        <div>
          <div className="text-pinto-gray-4 flex items-center gap-1">
            <span>Conversion Priority</span>
            <TooltipSimple content="Determines whether AutoConvert selects the newest LP deposits or oldest LP deposits first from this Well." />
          </div>
          <div className="font-medium text-pinto-primary mt-0.5">
            {well.priority.newestFirst ? "Newest Deposits First" : "Oldest Deposits First"}
          </div>
        </div>

        <div>
          <div className="text-pinto-gray-4 flex items-center gap-1">
            <span>Min Position Floor</span>
            <TooltipSimple content="Deposits below this LP floor are skipped by automatic conversions." />
          </div>
          <div className="font-medium text-pinto-primary mt-0.5">
            {minLpFormatted} LP ({formatUsd6(minPositionValueUsd)})
          </div>
        </div>

        <div>
          <div className="text-pinto-gray-4">Next Sunrise Plan</div>
          <div className="font-medium text-pinto-primary mt-0.5">{planSummary}</div>
        </div>

        <div>
          <div className="text-pinto-gray-4">Next Queued Deposit</div>
          <div className="font-medium text-pinto-primary mt-0.5">
            {!well.nextCandidate.available
              ? "Unavailable"
              : well.nextCandidate.ready && well.nextCandidate.account !== zeroAddress
                ? `${truncateHex(well.nextCandidate.account)}${isUserNext ? " (You)" : ""}`
                : well.nextCandidate.ready
                  ? "None above floor"
                  : "Scanning index"}
          </div>
        </div>

        <div>
          <div className="text-pinto-gray-4">Ordered Index</div>
          <div className="font-medium text-pinto-primary mt-0.5">
            {well.priority.complete
              ? `Verified (${well.priority.indexedCount.toString()} crates)`
              : `Indexing (${well.priority.indexedCount.toString()} crates)`}
          </div>
        </div>

        <div>
          <div className="text-pinto-gray-4 flex items-center gap-1">
            <span>Fee-Free Exit</span>
            <TooltipSimple
              content={
                redemption.warmingUp
                  ? "Deposits with eligible Grown Stalk per PDV at or above this threshold can withdraw via fee-free Silo Redemption."
                  : `Deposits with eligible Grown Stalk per PDV at or above ${formatGrownStalkPerBdv(redemption.minGrownStalkPerBdv)} Stalk/PDV can withdraw via fee-free Silo Redemption.`
              }
            />
          </div>
          <div
            className="font-medium text-pinto-primary mt-0.5"
            title={
              !well.redemptionEnabled || redemption.warmingUp
                ? undefined
                : `${formatGrownStalkPerBdv(redemption.minGrownStalkPerBdv)} Stalk/PDV`
            }
          >
            {!well.redemptionEnabled
              ? "Disabled"
              : redemption.warmingUp
                ? "Warming up"
                : formatFeeFreeExitThreshold(redemption)}
          </div>
        </div>
      </div>
    </div>
  );
}
