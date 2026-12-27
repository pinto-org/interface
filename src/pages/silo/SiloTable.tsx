import apyIcon from "@/assets/protocol/APY.svg";
import pdvIcon from "@/assets/protocol/PDV.png";
import seedsIcon from "@/assets/protocol/Seed.png";
import stalkIcon from "@/assets/protocol/Stalk.png";
import { TokenValue } from "@/classes/TokenValue";
import APYTooltip from "@/components/APYTooltip";
import { Col, InlineCenterSpan } from "@/components/Container";
import { UpArrowIcon } from "@/components/Icons";
import TooltipSimple from "@/components/TooltipSimple";
import IconImage from "@/components/ui/IconImage";
import { Separator } from "@/components/ui/Separator";
import { Skeleton } from "@/components/ui/Skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { ANALYTICS_EVENTS } from "@/constants/analytics-events";
import { PINTO } from "@/constants/tokens";
import { useDenomination } from "@/hooks/useAppSettings";
import useFarmerActions from "@/hooks/useFarmerActions";
import { apySeasonLabel } from "@/state/siloYields";
import { useAutoConvertData } from "@/state/useAutoConvertData";
import { useFarmerBalances } from "@/state/useFarmerBalances";
import { useFarmerSilo } from "@/state/useFarmerSilo";
import { usePriceData } from "@/state/usePriceData";
import { EMAWindows, SiloYieldsByToken, useSiloYieldsByToken } from "@/state/useSiloAPYs";
import { useSiloData } from "@/state/useSiloData";
import { useSeason } from "@/state/useSunData";
import useTokenData from "@/state/useTokenData";
import { trackSimpleEvent } from "@/utils/analytics";
import { formatter } from "@/utils/format";
import { getTotalDepositedAmount, getTotalDepositedUsd } from "@/utils/siloValue";
import { stringEq } from "@/utils/string";
import { getTokenIndex, sortTokensForDeposits } from "@/utils/token";
import { Token } from "@/utils/types";
import { AddressLookup } from "@/utils/types.generic";
import { cn } from "@/utils/utils";
import { forwardRef, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";

function SiloTable({ hovering }: { hovering: boolean }) {
  const siloData = useSiloData();
  const mainToken = useTokenData().mainToken;
  const farmerSilo = useFarmerSilo();
  const { balances } = useFarmerBalances();
  const farmerDeposits = farmerSilo.deposits;
  const { mayBeWhitelistedTokens } = useTokenData();

  const priceData = usePriceData();
  const farmerActions = useFarmerActions();
  const { data: apys } = useSiloTableAPYs();
  const apySeason = apySeasonLabel(apys?.[getTokenIndex(mainToken)]?.season, useSeason());
  const { data: autoConvert } = useAutoConvertData();

  const autoConvertWellMap = useMemo(() => {
    const map = new Map<string, NonNullable<typeof autoConvert>["wells"][number]>();
    if (!autoConvert?.supported) return map;
    for (const w of autoConvert.wells) {
      map.set(w.well.toLowerCase(), w);
    }
    return map;
  }, [autoConvert]);

  // Sort tokens with PINTO first, then by Seeds
  const sortedTokens = useMemo(() => {
    const sorted = sortTokensForDeposits(
      mayBeWhitelistedTokens,
      farmerDeposits,
      mainToken,
      priceData.price,
      "rewards",
      siloData.tokenData,
    );

    const filtered = sorted.filter((token) => {
      if (token.isWhitelisted) return true;

      // show non-whitelisted tokens if they have deposits or balance
      const hasDeposits = farmerDeposits.get(token)?.amount?.gt(0);
      const hasBalance = balances.get(token)?.total?.gt(0);

      return !!hasDeposits || !!hasBalance;
    });

    return sorted;
  }, [farmerDeposits, priceData.price, mayBeWhitelistedTokens, mainToken, siloData.tokenData]);

  const claimEnabled = farmerActions.claimRewards.enabled;
  const earnedPinto = farmerActions.claimRewards.outputs.beanGain.gt(0.01);
  const gains = farmerActions.claimRewards.outputs;
  const navigate = useNavigate();
  const denomination = useDenomination();

  // Track token row clicks
  const handleTokenRowClick = useCallback(
    (token: Token) => {
      trackSimpleEvent(ANALYTICS_EVENTS.SILO.TOKEN_ROW_CLICK, {
        token_symbol: token.symbol,
        token_address: token.address,
      });

      navigate(`/silo/${token.address}`);
    },
    [navigate],
  );

  const hideFlags = useMemo(() => {
    if (!apys) {
      return {
        hide24hEma: false,
        hide7dEma: false,
        hide30dEma: false,
      };
    }
    const values = Object.values(apys);
    return {
      hide24hEma: Math.max(...values.map((addr) => addr.ema24.apy)) === 0,
      hide7dEma: Math.max(...values.map((addr) => addr.ema168.apy)) === 0,
      hide30dEma: Math.max(...values.map((addr) => addr.ema720.apy)) === 0,
    };
  }, [apys]);

  return (
    <div className="flex w-full border border-pinto-gray-2 rounded-[1rem] overflow-clip">
      {/* <ScrollArea className="w-full"> */}
      <Table className="w-full">
        <TableHeader className="rounded-t-xl bg-pinto-gray-1 hover:bg-pinto-gray-1">
          <TableRow className="rounded-[1rem] bg-pinto-gray-1 hover:bg-pinto-gray-1 h-14">
            <TableHead className="text-black font-[400] text-[1rem] w-[60%] sm:w-[20%] lg:w-[5%] sm:min-w-[150px] min-[1270px]:w-[15%] 2xl:w-[20%] pl-3 pr-1 py-2.5 sm:p-4">
              Token
            </TableHead>
            <TableHead className="text-black font-[400] text-[1rem] w-[35%] min-[1600px]:w-[40%] hidden sm:table-cell">
              <APYHeader
                seasonLabel={apySeason}
                hide24h={hideFlags.hide24hEma}
                hide7d={hideFlags.hide7dEma}
                hide30d={hideFlags.hide30dEma}
              />
            </TableHead>
            <TableHead className="text-black font-[400] text-right text-[1rem] w-[10%] min-[1600px]:whitespace-nowrap hidden sm:table-cell">
              Total Value Deposited
            </TableHead>
            {/* <TableHead className="text-black text-right font-[400] text-[1rem] w-[20%]">My Deposited Amount</TableHead> */}
            <TableHead className="text-black text-right font-[400] text-[1rem] w-[20%] min-[1600px]:w-[30%] p-4 hidden sm:table-cell">
              My Deposits
            </TableHead>
            <TableHead className="text-black text-right font-[400] text-[1rem] w-[40%] pl-1 pr-2 py-2.5 sm:hidden">
              <APYHeader
                seasonLabel={apySeason}
                hide24h={hideFlags.hide24hEma}
                hide7d={hideFlags.hide7dEma}
                hide30d={hideFlags.hide30dEma}
              />
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedTokens.map((token) => {
            const data = siloData.tokenData.get(token);
            const userData = farmerDeposits.get(token);
            const apy = apys?.[getTokenIndex(token)] as ExtendSiloTokenYield | undefined;

            // non whitelisted wells have 0 currentBDV
            const effectiveBDV = !token.isWhitelisted
              ? userData?.depositBDV ?? TokenValue.ZERO
              : (userData?.currentBDV.gt(0) ? userData.currentBDV : userData?.depositBDV) ?? TokenValue.ZERO;

            const currentBDV = userData ? userData.currentBDV : TokenValue.ZERO;
            const depositBDV = userData ? userData.depositBDV : TokenValue.ZERO;
            const amount = userData ? userData.amount : TokenValue.ZERO;

            const _pool = priceData.pools.find((poolData) => stringEq(poolData.pool.address, token.address));
            const _poolPrice = _pool?.price ?? TokenValue.ZERO;
            const totalDepositedAmount = getTotalDepositedAmount(data);
            const depositedUsd = getTotalDepositedUsd(data, token.isMain ? priceData.price : _pool?.lpUsd);

            const hasGerminatingDeposits = farmerSilo.deposits
              .get(token)
              ?.deposits.some((deposit) => deposit.isGerminating && !deposit.isPlantDeposit);

            if (!data) {
              return null;
            }

            return (
              <TableRow
                className={cn(
                  `h-[4.5rem] hover:cursor-pointer relative`,
                  !token.isWhitelisted
                    ? "bg-gray-100 opacity-60 hover:bg-gray-200"
                    : hasGerminatingDeposits
                      ? "bg-pinto-off-green/15 hover:bg-pinto-green-1/50"
                      : "bg-white hover:bg-pinto-green-1/50",
                )}
                key={`silo_table_${token.address}`}
                onClick={() => handleTokenRowClick(token)}
                data-action-target={`token-row-${token.address}`}
              >
                <TokenCell
                  token={token}
                  isLoading={farmerSilo.isLoading}
                  price={token.isMain ? priceData.price : _poolPrice}
                  depositedPDV={userData?.currentBDV}
                  earnedPinto={earnedPinto}
                  claimableValue={farmerActions.claimRewards.outputs.beanGain.mul(priceData.price)}
                  autoConvertWell={autoConvertWellMap.get(token.address.toLowerCase())}
                  autoConvertShortLabel={autoConvert?.status.shortLabel}
                  autoConvertTone={autoConvert?.status.tone}
                />
                <TableCell className="pl-1 pr-2 py-2.5 sm:p-auto">
                  <div className="flex flex-col-reverse place-self-end items-center gap-3 sm:place-self-start sm:flex-row">
                    <div className="inline-flex items-center gap-1 sm:gap-3">
                      <div className="pinto-xs sm:pinto-sm inline-flex items-center gap-1 opacity-70 flex-wrap">
                        <InlineCenterSpan gap1>
                          <IconImage src={stalkIcon} alt={"stalk"} size={4} />
                          {formatter.noDec(data.rewards.stalk)}
                        </InlineCenterSpan>
                        Stalk
                      </div>
                      <div className="pinto-xs sm:pinto-sm inline-flex items-center gap-1 opacity-70 flex-wrap">
                        <InlineCenterSpan gap1>
                          <IconImage src={seedsIcon} alt={"seeds"} size={4} />
                          {formatter.twoDec(data.rewards.seeds)}
                        </InlineCenterSpan>
                        Seeds
                      </div>
                    </div>
                    {token.isWhitelisted ? (
                      <>
                        <div className="hidden sm:inline">
                          <APYCell apys={apy} />
                        </div>
                        <div className="sm:hidden">
                          <APYCell apys={apy} noTooltip />
                        </div>
                      </>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="pinto-sm text-right text-pinto-secondary pl-0 opacity-70 hidden sm:table-cell">
                  {farmerSilo.isLoading ? (
                    <Skeleton className="w-20 h-6 rounded-[0.75rem] ml-auto" />
                  ) : (
                    <TotalDepositedValue
                      token={token}
                      depositedUsd={depositedUsd}
                      totalDepositedAmount={totalDepositedAmount}
                      germinatingAmount={data.germinatingAmount}
                    />
                  )}
                </TableCell>
                <TableCell className="text-right pr-4 hidden sm:table-cell">
                  <div className="flex flex-col items-end gap-1 whitespace-nowrap">
                    {token.isMain && hovering && earnedPinto ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-pinto-green-4">
                          <UpArrowIcon color={"currentColor"} width={"1.25rem"} height={"1.25rem"} />
                          <IconImage src={token.logoURI} size={6} />
                          {farmerSilo.isLoading ? (
                            <Skeleton className="w-20 h-6 rounded-[0.75rem]" />
                          ) : (
                            <div className="pinto-sm text-right text-pinto-green-4">
                              {formatter.number(farmerDeposits.get(token)?.amount.add(gains.bdvGain))}
                            </div>
                          )}
                          <div className="pinto-sm text-pinto-green-4 hidden min-[1600px]:block">{token.name}</div>
                        </span>
                        <div className="inline-flex items-center gap-1">
                          {farmerSilo.isLoading ? (
                            <Skeleton className="w-20 h-6 rounded-[0.75rem]" />
                          ) : (
                            <div className="pinto-sm-thin text-right text-pinto-green-4">
                              {formatter.usd(currentBDV.mul(priceData.price).add(gains.beanGain.mul(priceData.price)))}
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        {token.isMain ? (
                          <>
                            <span className="inline-flex items-center gap-1">
                              <IconImage src={token.logoURI} size={6} />

                              {farmerSilo.isLoading ? (
                                <Skeleton className="w-20 h-6 rounded-[0.75rem]" />
                              ) : (
                                <div className="pinto-sm">{formatter.number(farmerDeposits.get(token)?.amount)}</div>
                              )}
                              {earnedPinto ? (
                                <>
                                  <div className="pinto-sm text-right text-pinto-green-4">
                                    + {formatter.number(gains.bdvGain)}
                                  </div>
                                  <div className="pinto-sm text-pinto-green-4 hidden min-[1600px]:block">
                                    {token.name}
                                  </div>
                                </>
                              ) : (
                                <div className="pinto-sm hidden min-[1600px]:block">{token.name}</div>
                              )}
                            </span>
                            {earnedPinto ? (
                              // if there are earned pinto, show the gains
                              <div className="inline-flex items-center gap-1">
                                {farmerSilo.isLoading ? (
                                  <Skeleton className="w-20 h-6 rounded-[0.75rem]" />
                                ) : (
                                  <>
                                    <div className="pinto-sm-thin text-right text-pinto-light">
                                      {`${denomination === "USD" ? formatter.usd(effectiveBDV.mul(priceData.price)) : formatter.pdv(effectiveBDV)}`}{" "}
                                      +{" "}
                                    </div>
                                    <div className="pinto-sm-thin text-right text-pinto-green-4">
                                      {`${denomination === "USD" ? formatter.usd(farmerActions.claimRewards.outputs.beanGain.mul(priceData.price)) : formatter.pdv(gains.bdvGain)}`}{" "}
                                    </div>
                                  </>
                                )}
                              </div>
                            ) : (
                              // if there is no earned pinto, show the total
                              <div className="pinto-sm-thin text-right text-pinto-light">
                                {farmerSilo.isLoading ? (
                                  <Skeleton className="w-20 h-6 rounded-[0.75rem]" />
                                ) : (
                                  `${denomination === "USD" ? formatter.usd(effectiveBDV.mul(priceData.price)) : formatter.pdv(effectiveBDV)}`
                                )}
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1">
                              <IconImage src={token.logoURI} size={6} />

                              <div className="pinto-sm">
                                {farmerSilo.isLoading ? (
                                  <Skeleton className="w-20 h-6 rounded-[0.75rem]" />
                                ) : (
                                  formatter.token(farmerDeposits.get(token)?.amount, token)
                                )}
                              </div>
                              <div className="pinto-sm text-pinto-primary hidden min-[1600px]:block">{token.name}</div>
                            </span>
                            <div className="inline-flex items-center gap-1">
                              <div className="pinto-sm-thin text-right text-pinto-light">
                                {farmerSilo.isLoading ? (
                                  <Skeleton className="w-20 h-6 rounded-[0.75rem]" />
                                ) : (
                                  `${
                                    denomination === "USD"
                                      ? formatter.usd(effectiveBDV.mul(token.isMain ? priceData.price : _poolPrice))
                                      : formatter.pdv(userData?.depositBDV)
                                  }`
                                )}
                              </div>
                            </div>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export default SiloTable;

// ---------------------- helper hooks ----------------------

type ExtendSiloTokenYield = EMAWindows<{
  apy: number | undefined;
  notApplicable: boolean;
}> & { season?: number };

const useSiloTableAPYs = () => {
  const selectAPYs = useCallback((data: SiloYieldsByToken): AddressLookup<ExtendSiloTokenYield> => {
    const map: AddressLookup<ExtendSiloTokenYield> = {};

    const entries = Object.entries(data);

    for (const [token, apys] of entries) {
      const season = apys.season ?? 0;
      map[token] = {
        season,
        ema24: {
          notApplicable: season <= 24,
          apy: apys.ema24,
        },
        ema168: {
          notApplicable: season <= 168,
          apy: apys.ema168,
        },
        ema720: {
          notApplicable: season <= 720,
          apy: apys.ema720,
        },
        ema2160: {
          notApplicable: false,
          apy: apys.ema2160,
        },
      };
    }

    return map;
  }, []);

  return useSiloYieldsByToken<AddressLookup<ExtendSiloTokenYield>>({
    select: selectAPYs,
  });
};

// ---------------------- components ----------------------

const TokenCell = ({
  token,
  isLoading,
  price,
  depositedPDV,
  earnedPinto,
  claimableValue,
  autoConvertWell,
  autoConvertShortLabel,
  autoConvertTone,
}: {
  token: Token;
  isLoading?: boolean;
  price?: TokenValue;
  depositedPDV?: TokenValue;
  earnedPinto?: boolean;
  claimableValue?: TokenValue;
  autoConvertWell?: {
    priority: { newestFirst: boolean; complete: boolean };
    redemptionEnabled: boolean;
    flowInvalidated?: boolean;
  };
  autoConvertShortLabel?: string;
  autoConvertTone?: "green" | "amber" | "red" | "blue" | "neutral";
}) => {
  const pillColor =
    autoConvertWell?.flowInvalidated || autoConvertTone === "red"
      ? "bg-pinto-gray-1 text-pinto-primary border-pinto-gray-3"
      : autoConvertTone === "green"
        ? "bg-pinto-green-1 text-pinto-green-4 border-pinto-green-2"
        : autoConvertTone === "blue"
          ? "bg-sky-50 text-sky-800 border-sky-200"
          : autoConvertTone === "amber"
            ? "bg-amber-50 text-amber-800 border-amber-200"
            : "bg-pinto-gray-1 text-pinto-gray-5 border-pinto-gray-2";

  return (
    <TableCell className="text-left pl-2 sm:pl-4 table-cell items-center">
      <div className="flex flex-col gap-2">
        <Col className="gap-2">
          <div className="inline-flex items-center gap-1 sm:gap-2 whitespace-nowrap">
            <IconImage src={token.logoURI} alt={token.name} size={8} mobileSize={6} />
            <Col className="gap-1">
              {token.name}
              {!token.isWhitelisted && (
                <div className="bg-pinto-gray-2/70 text-pinto-secondary px-[0.1875rem] py-[0.1875rem] rounded-[0.25rem] pinto-xs w-fit leading-none">
                  Dewhitelisted
                </div>
              )}
              {token.isWhitelisted && autoConvertWell && (
                <TooltipSimple
                  content={`Tracked by AutoConvert (${autoConvertShortLabel ?? "Configured"} · ${autoConvertWell.priority.newestFirst ? "Newest First" : "Oldest First"}${autoConvertWell.redemptionEnabled ? " · Fee-Free Exit Enabled" : ""}).`}
                >
                  <div
                    className={cn(
                      "px-1.5 py-0.5 rounded-[0.25rem] border text-[10px] font-medium w-fit leading-none",
                      pillColor,
                    )}
                  >
                    {autoConvertWell.flowInvalidated
                      ? "AC Flow Guard"
                      : `AutoConvert${autoConvertShortLabel ? ` · ${autoConvertShortLabel}` : ""}`}
                  </div>
                </TooltipSimple>
              )}
            </Col>
          </div>
        </Col>
        <div className="sm:hidden">
          <div className="pinto-xs inline-flex gap-0.5">
            <span className="text-pinto-gray-4">Value:</span>
            {isLoading ? (
              <Skeleton className="w-16 h-4 rounded-[0.75rem]" />
            ) : (
              <span>{formatter.usd(depositedPDV?.mul(price ?? TokenValue.ZERO))}</span>
            )}
          </div>
        </div>
        {earnedPinto && token.isMain && (
          <div className="sm:hidden">
            <div className="pinto-xs inline-flex gap-0.5">
              <span className="text-pinto-gray-4">Claimable:</span>
              {isLoading ? (
                <Skeleton className="w-16 h-4 rounded-[0.75rem]" />
              ) : (
                <span className="text-pinto-green">{formatter.usd(claimableValue)}</span>
              )}
            </div>
          </div>
        )}
      </div>
    </TableCell>
  );
};

export const TotalDepositedValue = ({
  token,
  depositedUsd,
  totalDepositedAmount,
  germinatingAmount,
}: {
  token: Token;
  depositedUsd: TokenValue | undefined;
  totalDepositedAmount: TokenValue | undefined;
  germinatingAmount: TokenValue;
}) => {
  if (!depositedUsd) {
    return <>-</>;
  }
  if (!totalDepositedAmount) {
    return <>{formatter.usd(depositedUsd)}</>;
  }

  return (
    <TooltipSimple
      side="top"
      align="end"
      sideOffset={6}
      // Stop React synthetic click propagation through Radix's portal (including outer padding/border)
      // so clicking or selecting inside the tooltip does not trigger parent TableRow navigation.
      onContentClick={(e) => e.stopPropagation()}
      content={
        <div className="flex flex-col gap-0.5 text-xs whitespace-nowrap">
          <div className="font-medium text-pinto-primary">
            {formatter.token(totalDepositedAmount, token)} {token.name}
          </div>
          {germinatingAmount.gt(0) && (
            <div className="text-pinto-secondary">Includes {formatter.token(germinatingAmount, token)} germinating</div>
          )}
        </div>
      }
    >
      <span
        // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard-focusable trigger for Radix Tooltip
        tabIndex={0}
        className="ml-auto w-fit whitespace-nowrap focus-visible:outline-none focus-visible:underline"
      >
        {formatter.usd(depositedUsd)}
      </span>
    </TooltipSimple>
  );
};

const SeparatorVertical = () => <Separator orientation="vertical" className="bg-pinto-green-4/30 w-[1px] h-4" />;

const APYHeader = ({
  hide24h,
  hide7d,
  hide30d,
  seasonLabel,
}: { hide24h: boolean; hide7d: boolean; hide30d: boolean; seasonLabel: string }) => {
  return (
    <InlineCenterSpan className="gap-2 flex-col sm:flex-row">
      <span className="place-self-start self-center">
        Reward
        {seasonLabel && <span className="block pinto-xs text-pinto-light">{seasonLabel}</span>}
      </span>
      <TooltipSimple content={<APYTooltip />}>
        <span className="flex flex-row gap-2 items-center rounded-full bg-pinto-green-1 px-2 py-1">
          <span className="pinto-xs text-pinto-green-4 items-center leading-none hidden sm:inline-flex">
            <InlineCenterSpan gap1>
              <IconImage src={PINTO.logoURI} size={4} /> vAPY
            </InlineCenterSpan>
          </span>
          <span className="pinto-xs text-pinto-green-4 sm:hidden">vAPY</span>
          {!hide24h && (
            <>
              <span className="pinto-xs text-pinto-green-4 leading-none">24H</span>
              <SeparatorVertical />
            </>
          )}
          {!hide7d && (
            <>
              <span className="pinto-xs text-pinto-green-4 leading-none">7D</span>
              <SeparatorVertical />
            </>
          )}
          {!hide30d ? (
            <span className="pinto-xs text-pinto-green-4 leading-none">30D</span>
          ) : (
            <span className="pinto-xs text-pinto-green-4 leading-none">90D</span>
          )}
        </span>
      </TooltipSimple>
    </InlineCenterSpan>
  );
};

const formatAPY = (apy: number | undefined) => {
  if (apy === undefined) return "-";
  return formatter.pct(apy * 100, {
    defaultValue: "0%",
    minDecimals: 1,
    maxDecimals: 1,
  });
};
const APYPill = forwardRef<HTMLDivElement, { apys: ExtendSiloTokenYield | undefined }>(({ apys }, ref) => {
  return (
    <div ref={ref} className="flex flex-row gap-1 items-center rounded-full bg-pinto-green-1 px-2 py-1">
      <div className="pinto-xs text-pinto-green-4 flex flex-row gap-1">
        {Number(apys?.ema24.apy) > 0 && (
          <>
            <div className={cn("leading-none", apys?.ema24.notApplicable && "opacity-50")}>
              {apys?.ema24.notApplicable ? "N/A" : formatAPY(apys?.ema24.apy)}
            </div>
            <SeparatorVertical />
          </>
        )}
        {Number(apys?.ema168.apy) > 0 && (
          <>
            <div className={cn("leading-none", apys?.ema168.notApplicable && "opacity-50")}>
              {apys?.ema168.notApplicable ? "N/A" : formatAPY(apys?.ema168.apy)}
            </div>
            <SeparatorVertical />
          </>
        )}
        {Number(apys?.ema720.apy) > 0 && (
          <div className={cn("leading-none", apys?.ema720.notApplicable && "opacity-50")}>
            {apys?.ema720.notApplicable ? "N/A" : formatAPY(apys?.ema720.apy)}
          </div>
        )}
        {Number(apys?.ema720.apy) === 0 && (
          <div className={cn("leading-none", apys?.ema2160.notApplicable && "opacity-50")}>
            {apys?.ema2160.notApplicable ? "N/A" : formatAPY(apys?.ema2160.apy)}
          </div>
        )}
      </div>
    </div>
  );
});

APYPill.displayName = "APYPill";

const APYCell = ({
  apys,
  noTooltip,
}: {
  apys: ExtendSiloTokenYield | undefined;
  noTooltip?: boolean;
}) => {
  if (noTooltip) {
    return <APYPill apys={apys} />;
  } else {
    return (
      <TooltipSimple content={<APYTooltip />}>
        <APYPill apys={apys} />
      </TooltipSimple>
    );
  }
};
