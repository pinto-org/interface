import depositIcon from "@/assets/protocol/Deposit.svg";
import seedIcon from "@/assets/protocol/Seed.png";
import stalkIcon from "@/assets/protocol/Stalk.png";
import { TokenValue } from "@/classes/TokenValue";
import DepositDialog from "@/components/DepositDialog";
import TooltipSimple from "@/components/TooltipSimple";
import { TableBody, TableCell, TableFixed, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { ToggleGroupItem } from "@/components/ui/ToggleGroup";
import { useDenomination } from "@/hooks/useAppSettings";
import {
  type DepositQueueEta,
  formatQueueLpAmount,
  formatSeasonsEta,
  formatSeasonsEtaCompact,
  useAutoConvertQueueEta,
} from "@/hooks/useAutoConvertQueueEta";
import {
  type AutoConvertedDepositOrigin,
  useAutoConvertedPintoDeposits,
} from "@/hooks/useAutoConvertedPintoDeposits";
import { useTokenRedemptionEligibility } from "@/hooks/useTokenRedemptionEligibility";
import { useAutoConvertWellData } from "@/state/useAutoConvertData";
import { useFarmerSilo } from "@/state/useFarmerSilo";
import { usePriceData } from "@/state/usePriceData";
import useTokenData from "@/state/useTokenData";
import { formatPriceWad } from "@/utils/autoConvertStatus";
import { formatter, truncateHex } from "@/utils/format";
import { getSiloDepositUsdValue } from "@/utils/silo";
import { stringEq } from "@/utils/string";
import { DepositData, Token, TokenDepositData } from "@/utils/types";
import { cn } from "@/utils/utils";
import { HTMLMotionProps } from "framer-motion";
import React, { useState } from "react";
import { zeroAddress } from "viem";
import { useAccount } from "wagmi";
import CheckmarkCircle from "./CheckmarkCircle";
import IconImage from "./ui/IconImage";

interface DepositsTableProps {
  token: Token;
  selected?: string[];
  useToggle?: boolean;
  mode?: "send" | "combine";
  disabledDeposits?: string[];
  groups?: { id: number; deposits: string[] }[];
}

interface DepositRowProps {
  deposit: DepositData;
  token: Token;
  price: TokenValue;
  tokenUsdPrice?: TokenValue;
  useToggle?: boolean;
  isSelected?: boolean;
  disabled?: boolean;
  groupId?: number;
  groups?: { id: number; deposits: string[] }[];
  farmerDeposits?: TokenDepositData;
  isLoading: boolean;
  isNextForAutoConvert?: boolean;
  isFeeFreeEligible?: boolean;
  queueEta?: DepositQueueEta;
  queueLpPerSeason?: bigint;
  queueActive?: boolean;
  autoConvertOrigin?: AutoConvertedDepositOrigin;
  sourceWellLabel?: string;
  onRowClick: (deposit: DepositData) => void;
}

type TableRowProps = HTMLMotionProps<"tr"> & React.HTMLAttributes<HTMLTableRowElement> & { noHoverMute?: boolean };

const DepositRow = React.forwardRef<HTMLTableRowElement, DepositRowProps & TableRowProps>(
  (
    {
      deposit,
      token,
      price,
      tokenUsdPrice,
      useToggle,
      isSelected,
      disabled,
      groupId,
      groups,
      farmerDeposits,
      isLoading,
      isNextForAutoConvert,
      isFeeFreeEligible,
      queueEta,
      queueLpPerSeason,
      queueActive,
      autoConvertOrigin,
      sourceWellLabel,
      onRowClick,
      ...props
    },
    ref,
  ) => {
    const denomination = useDenomination();

    const getGroupCombinedRatio = (groupId: number) => {
      const group = groups?.find((g) => g.id === groupId);
      if (!group) return null;

      const groupDeposits = group.deposits
        .map((stem) => farmerDeposits?.deposits.find((d) => d.stem.toHuman() === stem))
        .filter((d): d is DepositData => d !== undefined);

      const totalStalk = groupDeposits.reduce((sum, d) => sum.add(d.stalk.total), TokenValue.ZERO);
      const totalBdv = groupDeposits.reduce((sum, d) => sum.add(d.depositBdv), TokenValue.ZERO);

      return totalBdv.gt(0) ? totalStalk.div(totalBdv) : TokenValue.ZERO;
    };

    const usdValue = getSiloDepositUsdValue({
      isWhitelisted: token.isWhitelisted,
      amount: deposit?.amount,
      currentBdv: deposit?.currentBdv,
      depositBdv: deposit?.depositBdv,
      bdvPrice: price,
      tokenUsdPrice,
    });

    const formatLp = (amount: bigint) => formatQueueLpAmount(amount, token.decimals);

    const effectiveNext = Boolean(queueActive && (isNextForAutoConvert || queueEta?.status === "next"));
    const compactEta = formatSeasonsEtaCompact(queueEta?.estSeasonsStart, queueEta?.estSeasonsEnd);
    const fullEta =
      queueEta?.estSeasonsStart !== undefined
        ? formatSeasonsEta(queueEta.estSeasonsStart, queueEta.estSeasonsEnd)
        : undefined;
    const showQueueBadge = Boolean(queueActive && (effectiveNext || queueEta));

    return (
      <TableRow
        {...props}
        ref={ref}
        className={cn(
          "h-[4.5rem] transition-all",
          deposit.isGerminating ? "bg-pinto-off-green/15" : deposit.isPlantDeposit ? "bg-pinto-green-4/15" : "bg-white",
          "text-[1rem]",
          "hover:cursor-pointer hover:bg-pinto-green-1/50",
          disabled && "pointer-events-none bg-pinto-gray-2/30 hover:bg-pinto-gray-2/30 opacity-60 cursor-not-allowed",
        )}
        onClick={!useToggle ? () => onRowClick(deposit) : props.onClick}
      >
        <TableCell className="hidden md:table-cell pinto-sm">
          <div className="gap-2 pl-2 flex items-center">
            {useToggle && <CheckmarkCircle isSelected={isSelected} />}
            <img src={depositIcon} alt="deposit icon" className="min-w-6 min-h-4" />
            <span
              className={`${useToggle ? "hover:underline hover:cursor-pointer" : ""}`}
              onClick={
                useToggle
                  ? (e) => {
                      e.stopPropagation(); // Stop the event from bubbling up to TableRow
                      onRowClick(deposit);
                    }
                  : undefined
              }
            >
              {truncateHex(deposit.idHex)}
            </span>
            {autoConvertOrigin && (
              <span
                className="inline-flex items-center gap-1 text-xs text-pinto-green-4 whitespace-nowrap"
                onClick={(e) => e.stopPropagation()}
              >
                <span>(AutoConverted)</span>
                <TooltipSimple
                  variant="green"
                  showOnMobile
                  content={
                    <div className="flex flex-col gap-1 text-xs max-w-[260px]">
                      <div className="font-medium text-pinto-primary">AutoConverted Deposit</div>
                      <div>
                        Converted at{" "}
                        <span className="font-medium">
                          {autoConvertOrigin.averagePriceWad > 0n
                            ? formatPriceWad(autoConvertOrigin.averagePriceWad)
                            : "—"}
                        </span>{" "}
                        per PINTO
                        {autoConvertOrigin.events.length > 1
                          ? ` (weighted avg across ${autoConvertOrigin.events.length} conversions)`
                          : ""}
                      </div>
                      {autoConvertOrigin.latestSeason > 0 && (
                        <div className="text-pinto-gray-5">
                          Season {autoConvertOrigin.latestSeason}
                          {sourceWellLabel ? ` · from ${sourceWellLabel}` : ""}
                        </div>
                      )}
                    </div>
                  }
                />
              </span>
            )}
            {groupId && (
              <span className="ml-2 text-xs px-2 py-0.5 text-pinto-green-4 whitespace-nowrap">Group {groupId}</span>
            )}
          </div>
          {(showQueueBadge || isFeeFreeEligible) && (
            <div className="flex flex-wrap items-center gap-1 pl-2 mt-1" onClick={(e) => e.stopPropagation()}>
              {effectiveNext && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-medium text-amber-900 whitespace-nowrap">
                  <span>Next for AutoConvert{compactEta ? ` · ${compactEta}` : ""}</span>
                  <TooltipSimple
                    showOnMobile
                    content={
                      <div className="flex flex-col gap-1 text-xs max-w-[260px]">
                        <div className="font-medium text-pinto-primary">Next in AutoConvert Queue (#1)</div>
                        {fullEta ? (
                          <div>
                            Estimated conversion: <span className="font-medium">{fullEta}</span>
                          </div>
                        ) : !queueActive ? (
                          <div>AutoConvert is currently paused.</div>
                        ) : null}
                        {queueLpPerSeason && queueLpPerSeason > 0n ? (
                          <div className="text-pinto-gray-5">
                            Current pace: ~{formatLp(queueLpPerSeason)} LP / Season
                          </div>
                        ) : null}
                        <div className="text-pinto-gray-5">Assumes no other buying or selling.</div>
                      </div>
                    }
                  />
                </span>
              )}
              {!effectiveNext && queueEta?.status === "queued" && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-[10px] font-medium text-sky-900 whitespace-nowrap">
                  <span>
                    Queue #{queueEta.queueRank}
                    {compactEta ? ` · ${compactEta}` : ""}
                  </span>
                  <TooltipSimple
                    showOnMobile
                    content={
                      <div className="flex flex-col gap-1 text-xs max-w-[260px]">
                        <div className="font-medium text-pinto-primary">
                          AutoConvert Queue #{queueEta.queueRank}
                        </div>
                        {fullEta ? (
                          <div>
                            Estimated conversion: <span className="font-medium">{fullEta}</span>
                          </div>
                        ) : !queueActive ? (
                          <div>AutoConvert is currently paused.</div>
                        ) : null}
                        <div className="text-pinto-gray-5">
                          ~{formatLp(queueEta.lpAhead)} LP ahead
                          {queueLpPerSeason && queueLpPerSeason > 0n
                            ? ` · ~${formatLp(queueLpPerSeason)} LP / Season`
                            : ""}
                        </div>
                        <div className="text-pinto-gray-5">Assumes no other buying or selling.</div>
                      </div>
                    }
                  />
                </span>
              )}
              {!effectiveNext && queueEta?.status === "germinating" && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-medium text-emerald-800 whitespace-nowrap">
                  <span>Germinating · enters queue soon</span>
                  <TooltipSimple
                    showOnMobile
                    content="Germinating deposits are skipped by AutoConvert until germination finishes, then enter the priority queue."
                  />
                </span>
              )}
              {!effectiveNext && queueEta?.status === "below_floor" && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-pinto-gray-1 border border-pinto-gray-2 text-[10px] font-medium text-pinto-gray-5 whitespace-nowrap">
                  <span>Below floor (skipped)</span>
                  <TooltipSimple
                    showOnMobile
                    content="This deposit is smaller than the Well's minimum AutoConvert LP floor and is skipped by automatic conversions."
                  />
                </span>
              )}
              {isFeeFreeEligible && (
                <span className="px-1.5 py-0.5 rounded bg-pinto-green-1 border border-pinto-green-2 text-[10px] font-medium text-pinto-green-4 whitespace-nowrap">
                  Fee-Free Exit
                </span>
              )}
            </div>
          )}
        </TableCell>
        <TableCell className="pinto-sm text-left px-4 md:px-0 md:text-right">
          <div className="flex flex-row gap-1 items-center justify-start md:justify-end">
            <IconImage src={token.logoURI} size={4} />
            <div className="opacity-70">{`${formatter.token(deposit.amount, token)}`}</div>
            <span className="opacity-70 hidden md:block">{token.name}</span>
          </div>
          {deposit.lockedAmount?.gt(0) && (
            <div className="text-xs mt-1">
              {formatter.token(deposit.lockedAmount, token)} locked until{" "}
              {new Date((deposit.unlockAt ?? 0) * 1000).toLocaleString()}
            </div>
          )}
          <div className="text-pinto-gray-4 mt-1 opacity-70 font-[340]">{`${denomination === "USD" ? formatter.usd(usdValue) : formatter.pdv(deposit.depositBdv)}`}</div>
        </TableCell>
        <TableCell className="pinto-sm text-right">
          <div className="flex flex-row gap-1 items-center justify-end">
            <IconImage src={stalkIcon} size={4} />
            {deposit.isGerminating ? (
              <>
                {deposit.stalk.base.gt(0) && (
                  <>
                    <div className="hidden md:block opacity-60">{formatter.twoDec(deposit.stalk.base)}</div>
                    <div className="md:hidden opacity-60">
                      {deposit.stalk.base.gt(9999)
                        ? deposit.stalk.base.toHuman("ultraShort")
                        : formatter.twoDec(deposit.stalk.base)}
                    </div>
                  </>
                )}
                {deposit.stalk.germinating.gt(0) && (
                  <>
                    <div className="hidden md:block opacity-60 text-pinto-off-green">
                      {formatter.twoDec(deposit.stalk.germinating, {
                        showPositiveSign: deposit.stalk.base.gt(0),
                      })}
                    </div>
                    <div className="md:hidden opacity-60 text-pinto-off-green">
                      {deposit.stalk.germinating.gt(9999)
                        ? `${deposit.stalk.base.gt(0) ? "+" : ""}${deposit.stalk.germinating.toHuman("ultraShort")}`
                        : formatter.twoDec(deposit.stalk.germinating, {
                            showPositiveSign: deposit.stalk.base.gt(0),
                          })}
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                <div className="hidden md:block opacity-70">{formatter.twoDec(deposit.stalk.base)}</div>
                <div className="md:hidden opacity-70">
                  {deposit.stalk.base.gt(9999)
                    ? deposit.stalk.base.toHuman("ultraShort")
                    : formatter.twoDec(deposit.stalk.base)}
                </div>
              </>
            )}
          </div>
          {deposit.isGerminating && deposit.stalk.grown.gt(0) && (
            <div className="text-pinto-gray-4 mt-1 opacity-70 font-[340] hidden md:block">Claimable Grown Stalk: -</div>
          )}
          {!deposit.isGerminating && deposit.stalk.grown.gt(0) && (
            <div className="text-pinto-gray-4 mt-1 opacity-70 font-[340] hidden md:block">
              Claimable Grown Stalk:{" "}
              <span className="text-pinto-green-4">
                {formatter.twoDec(deposit.stalk.grown, {
                  showPositiveSign: true,
                })}
              </span>
            </div>
          )}
        </TableCell>
        <TableCell className="pinto-sm text-right">
          <div className="flex flex-row gap-1 items-center justify-end">
            <IconImage src={stalkIcon} size={4} />
            <div className="opacity-70">
              {deposit.depositBdv.gt(0) ? (
                <>
                  {formatter.xDec(deposit.stalk.total.div(deposit.depositBdv), 3)}
                  {groupId && (
                    <>
                      {" → "}
                      {formatter.xDec(getGroupCombinedRatio(groupId), 3)}
                    </>
                  )}
                </>
              ) : (
                "0"
              )}
            </div>
          </div>
        </TableCell>
        <TableCell className="pinto-sm text-right p-4">
          <div className="flex flex-row gap-1 items-center justify-end">
            <IconImage src={seedIcon} size={4} />
            <div className="hidden md:block opacity-70">{formatter.twoDec(deposit.seeds)}</div>
            <div className="md:hidden opacity-70">
              {deposit.seeds.gt(9999) ? deposit.seeds.toHuman("ultraShort") : formatter.twoDec(deposit.seeds)}
            </div>
          </div>
        </TableCell>
      </TableRow>
    );
  },
);

const empty: NonNullable<DepositsTableProps["selected"]> = [];

export default function DepositsTable({
  token,
  selected = empty,
  useToggle,
  mode,
  disabledDeposits,
  groups,
}: DepositsTableProps) {
  const farmerSilo = useFarmerSilo();
  const farmerDeposits = farmerSilo.deposits;
  const isLoading = farmerSilo.isLoading;
  const tokenData = farmerDeposits.get(token);
  const priceData = usePriceData();
  const { address } = useAccount();
  const { lpTokens } = useTokenData();
  const { well: autoConvertWell } = useAutoConvertWellData(token.address);
  const {
    etaByStem: queueEtaByStem,
    lpPerSeason: queueLpPerSeason,
    isActive: queueActive,
  } = useAutoConvertQueueEta(token, Boolean(token.isLP && tokenData?.deposits.length));
  const redemptionEligibility = useTokenRedemptionEligibility(token, Boolean(tokenData?.deposits.length));
  const { originsByStem: autoConvertOrigins } = useAutoConvertedPintoDeposits(
    token,
    Boolean(token.isMain && tokenData?.deposits.length),
  );
  const [selectedDeposit, setSelectedDeposit] = useState<DepositData | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const getWellLabel = (wellAddr?: string) => {
    if (!wellAddr) return undefined;
    const found = lpTokens.find((t) => stringEq(t.address, wellAddr));
    return found?.name ?? truncateHex(wellAddr);
  };

  const pool = priceData.pools.find((poolData) => stringEq(poolData.pool.address, token.address));
  const poolPrice = pool?.price ?? TokenValue.ZERO;
  const tokenUsdPrice = priceData.tokenPrices.get(token)?.instant;

  const isDepositInOtherGroup = (stem: string) => {
    return disabledDeposits?.includes(stem) || false;
  };

  const getGroupId = (stem: string) => {
    if (!groups) return undefined;
    const group = groups.find((g) => g.deposits.includes(stem));
    return group?.id;
  };

  const handleRowClick = (deposit: DepositData) => {
    setSelectedDeposit(deposit);
    setDialogOpen(true);
  };

  return (
    <div className="w-full">
      <div className="relative">
        <TableFixed>
          <TableHeader className="bg-pinto-gray-1">
            <TableRow className="hover:bg-pinto-gray-1 h-14">
              <TableHead className="text-black font-[400] text-[1rem] w-[28%] p-4 hidden md:table-cell">
                Deposit ID
              </TableHead>
              <TableHead className="text-black text-left md:text-right font-[400] text-[1rem] w-[33.333%] md:w-[21%] px-4 md:px-2">
                Amount Deposited
              </TableHead>
              <TableHead className="text-black text-right font-[400] text-[1rem] w-[33.333%] md:w-[21%]">
                Stalk
              </TableHead>
              <TableHead className="text-black text-right font-[400] text-[1rem] w-[33.333%] md:w-[15%]">
                Stalk/PDV
              </TableHead>
              <TableHead className="text-black text-right font-[400] text-[1rem] w-[33.333%] md:w-[15%] p-4">
                Seeds
              </TableHead>
            </TableRow>
          </TableHeader>
        </TableFixed>
        <div className="max-h-[min(400px,35vh)] overflow-auto overscroll-y-auto">
          <TableFixed>
            <TableBody>
              {!tokenData || tokenData.deposits.length === 0 ? (
                <TableRow className="bg-white hover:bg-white">
                  <TableCell colSpan={5}>
                    <div className="flex flex-row h-48 w-full items-center justify-center text-pinto-gray-4 font-[400] text-[1rem]">
                      {token.isWhitelisted
                        ? "You have nothing Deposited in the Silo. Deposit now to get Stalk and Seeds!"
                        : "You have no deposits of this dewhitelisted token. New deposits are not supported."}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                tokenData.deposits
                  .sort((a, b) => {
                    return a.stem.sub(b.stem).toNumber();
                  })
                  .map((deposit) => {
                    const stem = deposit.stem.toHuman();
                    const isDepositDisabled = isDepositInOtherGroup(stem);
                    const isGerminating = mode === "combine" && deposit.isGerminating;
                    const isNextForAutoConvert = Boolean(
                      queueActive &&
                        autoConvertWell?.nextCandidate.available &&
                        autoConvertWell.nextCandidate.ready &&
                        address &&
                        autoConvertWell.nextCandidate.account !== zeroAddress &&
                        autoConvertWell.nextCandidate.account.toLowerCase() === address.toLowerCase() &&
                        autoConvertWell.nextCandidate.stem === deposit.stem.toBigInt(),
                    );
                    const stemBigIntStr = deposit.stem.toBigInt().toString();
                    const isFeeFreeEligible =
                      redemptionEligibility.enabled && redemptionEligibility.eligibleStems.has(stemBigIntStr);
                    const queueEta = queueEtaByStem.get(stemBigIntStr);
                    const autoConvertOrigin = autoConvertOrigins.get(stemBigIntStr);
                    const sourceWellLabel = getWellLabel(autoConvertOrigin?.latestSourceWell);

                    if (useToggle) {
                      return (
                        <ToggleGroupItem
                          value={stem}
                          aria-label={`Select ${token.name}`}
                          key={stem}
                          asChild
                          disabled={isDepositDisabled || isGerminating}
                        >
                          <DepositRow
                            deposit={deposit}
                            price={token.isMain ? priceData.price : poolPrice}
                            tokenUsdPrice={tokenUsdPrice}
                            token={token}
                            useToggle
                            isSelected={selected.includes(stem) ?? false}
                            disabled={isDepositDisabled || isGerminating}
                            groupId={getGroupId(stem)}
                            groups={groups}
                            farmerDeposits={tokenData}
                            isLoading={isLoading}
                            isNextForAutoConvert={isNextForAutoConvert}
                            isFeeFreeEligible={isFeeFreeEligible}
                            queueEta={queueEta}
                            queueLpPerSeason={queueLpPerSeason}
                            queueActive={queueActive}
                            autoConvertOrigin={autoConvertOrigin}
                            sourceWellLabel={sourceWellLabel}
                            onRowClick={handleRowClick}
                          />
                        </ToggleGroupItem>
                      );
                    }

                    return (
                      <DepositRow
                        key={stem}
                        deposit={deposit}
                        price={token.isMain ? priceData.price : poolPrice}
                        tokenUsdPrice={tokenUsdPrice}
                        token={token}
                        groups={groups}
                        farmerDeposits={tokenData}
                        isLoading={isLoading}
                        isNextForAutoConvert={isNextForAutoConvert}
                        isFeeFreeEligible={isFeeFreeEligible}
                        queueEta={queueEta}
                        queueLpPerSeason={queueLpPerSeason}
                        queueActive={queueActive}
                        autoConvertOrigin={autoConvertOrigin}
                        sourceWellLabel={sourceWellLabel}
                        onRowClick={handleRowClick}
                        className="table w-full"
                      />
                    );
                  })
              )}
            </TableBody>
          </TableFixed>
        </div>
      </div>
      {selectedDeposit && (
        <DepositDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          deposit={selectedDeposit}
          token={token}
          price={token.isMain ? priceData.price : poolPrice}
          tokenUsdPrice={tokenUsdPrice}
          queueEta={queueEtaByStem.get(selectedDeposit.stem.toBigInt().toString())}
          queueLpPerSeason={queueLpPerSeason}
          queueActive={queueActive}
          autoConvertOrigin={autoConvertOrigins.get(selectedDeposit.stem.toBigInt().toString())}
          sourceWellLabel={getWellLabel(
            autoConvertOrigins.get(selectedDeposit.stem.toBigInt().toString())?.latestSourceWell,
          )}
        />
      )}
    </div>
  );
}
