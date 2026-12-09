import TooltipSimple from "@/components/TooltipSimple";
import { formatQueueLpAmount, formatSeasonsEta, useAutoConvertQueueEta } from "@/hooks/useAutoConvertQueueEta";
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
import { zeroAddress } from "viem";
import { useAccount } from "wagmi";
import AutoConvertStatusBadge from "./AutoConvertStatusBadge";

interface AutoConvertWellInfoProps {
  token: Token;
}

export default function AutoConvertWellInfo({ token }: AutoConvertWellInfoProps) {
  const { snapshot, well } = useAutoConvertWellData(token.address);
  const { address } = useAccount();
  const { etaByStem, earliestEligible, lpPerSeason, isActive: isQueueActive } = useAutoConvertQueueEta(
    token,
    Boolean(token.isLP),
  );

  if (!snapshot || !snapshot.supported || !token.isLP || !well) {
    return null;
  }

  const { status, redemption, minPositionValueUsd } = snapshot;
  const minLpFormatted = formatQueueLpAmount(well.priority.minPositionLp, token.decimals);
  const formatLp = (amount: bigint) => formatQueueLpAmount(amount, token.decimals);
  const isUserNext = Boolean(
    isQueueActive &&
      address &&
      well.nextCandidate.available &&
      well.nextCandidate.ready &&
      well.nextCandidate.account !== zeroAddress &&
      well.nextCandidate.account.toLowerCase() === address.toLowerCase(),
  );
  const nextEta = isUserNext
    ? etaByStem.get(well.nextCandidate.stem.toString()) ?? earliestEligible
    : undefined;
  const userQueueEntries = isQueueActive ? Array.from(etaByStem.values()) : [];
  const hasOnlyGerminating =
    isQueueActive &&
    !isUserNext &&
    !earliestEligible &&
    userQueueEntries.length > 0 &&
    userQueueEntries.every((e) => e.status === "germinating");
  const hasOnlyBelowFloor =
    isQueueActive &&
    !isUserNext &&
    !earliestEligible &&
    userQueueEntries.length > 0 &&
    userQueueEntries.every((e) => e.status === "below_floor");
  const hasOnlyIneligible =
    isQueueActive &&
    !isUserNext &&
    !earliestEligible &&
    userQueueEntries.length > 0 &&
    !hasOnlyGerminating &&
    !hasOnlyBelowFloor;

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
          for {token.name}
          {nextEta?.estSeasonsStart !== undefined ? (
            <>
              {" "}
              — estimated to convert in{" "}
              <span className="font-semibold">
                {formatSeasonsEta(nextEta.estSeasonsStart, nextEta.estSeasonsEnd)}
              </span>{" "}
              at the current pace (~{formatLp(lpPerSeason)} LP/Season, assuming no other buying or selling).
            </>
          ) : !isQueueActive ? (
            <> once AutoConvert resumes.</>
          ) : (
            <>.</>
          )}
        </div>
      )}

      {isQueueActive && !isUserNext && earliestEligible && (
        <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs sm:text-sm text-sky-950">
          Your earliest eligible deposit (stem {earliestEligible.stem}) is{" "}
          <span className="font-semibold">#{earliestEligible.queueRank}</span> in the AutoConvert priority queue for{" "}
          {token.name}
          {earliestEligible.estSeasonsStart !== undefined ? (
            <>
              {" "}
              — estimated to convert in{" "}
              <span className="font-semibold">
                {formatSeasonsEta(earliestEligible.estSeasonsStart, earliestEligible.estSeasonsEnd)}
              </span>{" "}
              (~{formatLp(earliestEligible.lpAhead)} LP ahead at ~{formatLp(lpPerSeason)} LP/Season, assuming no other
              buying or selling).
            </>
          ) : (
            <>
              {" "}
              (~{formatLp(earliestEligible.lpAhead)} LP ahead
              {!isQueueActive ? "; AutoConvert currently paused" : ""}).
            </>
          )}
        </div>
      )}

      {hasOnlyGerminating && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs sm:text-sm text-emerald-950">
          Your {token.name} deposits are currently germinating and will enter the AutoConvert priority queue once
          germination completes.
        </div>
      )}

      {hasOnlyBelowFloor && (
        <div className="rounded-lg border border-pinto-gray-2 bg-pinto-gray-1 px-3 py-2 text-xs sm:text-sm text-pinto-gray-5">
          Your {token.name} deposits are below the {minLpFormatted} LP minimum position floor and are skipped by
          AutoConvert.
        </div>
      )}

      {hasOnlyIneligible && (
        <div className="rounded-lg border border-pinto-gray-2 bg-pinto-gray-1 px-3 py-2 text-xs sm:text-sm text-pinto-gray-5">
          None of your {token.name} deposits are currently eligible for AutoConvert (either germinating or below the{" "}
          {minLpFormatted} LP minimum floor).
        </div>
      )}

      {well.flowInvalidated && (
        <div className="rounded-lg border border-pinto-gray-3 bg-pinto-gray-1 px-3 py-2 text-xs sm:text-sm text-pinto-primary">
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
