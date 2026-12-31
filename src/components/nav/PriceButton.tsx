import chevronDown from "@/assets/misc/ChevronDown.svg";
import { default as pintoIcon, default as pintoIconOriginal } from "@/assets/tokens/PINTO.png";
import { TokenValue } from "@/classes/TokenValue";
import { Button } from "@/components/ui/Button";
import IconImage from "@/components/ui/IconImage";
import Panel from "@/components/ui/Panel";
import { ANALYTICS_EVENTS } from "@/constants/analytics-events";
import useIsExtraSmall from "@/hooks/display/useIsExtraSmall";
import useIsMobile from "@/hooks/display/useIsMobile";
import useLocalStorage from "@/hooks/useLocalStorage";
import { PoolData, usePriceData, useTwaDeltaBLPQuery, useTwaDeltaBQuery } from "@/state/usePriceData";
import useTokenData from "@/state/useTokenData";
import { withTracking } from "@/utils/analytics";
import { formatter } from "@/utils/format";
import { stringEq } from "@/utils/string";
import { getTokenIndex } from "@/utils/token";
import { Token } from "@/utils/types";
import { cn } from "@/utils/utils";
import { HTMLAttributes, forwardRef, memo, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useChainId } from "wagmi";
import { announcementHeightCss } from "../AnnouncementBanner";
import { InlineCenterSpan } from "../Container";
import { ExternalLinkIcon, ForwardArrowIcon } from "../Icons";
import TooltipSimple from "../TooltipSimple";
import { Card, CardContent, CardFooter, CardHeader } from "../ui/Card";
import { ScrollArea } from "../ui/ScrollArea";
import { Separator } from "../ui/Separator";
import { Skeleton } from "../ui/Skeleton";
import { Switch } from "../ui/Switch";

/**
 * Estimates the USD trade value required (excluding swap fees) to bring a 2-token Well
 * back to the $1.00 peg. For both Constant Product and Stable2 symmetric Wells, peg
 * requires target non-PINTO USD reserve Q* = target PINTO reserve B* = B + deltaB,
 * so net USD buying needed is (B + deltaB) - Q_usd (negative = net selling needed).
 */
export function estimatePoolUsdToPeg(
  pool: PoolData,
  tokenPrices: Map<Token, { instant: TokenValue; twa: TokenValue }>,
  useTwa = false,
): number | undefined {
  const mainIdx = pool.tokens.findIndex((t) => t?.isMain);
  const quoteIdx = pool.tokens.findIndex((t) => t && !t.isMain);
  if (mainIdx === -1 || quoteIdx === -1) return undefined;

  const mainBalance = Number(pool.balances[mainIdx]?.toHuman() ?? 0);
  const deltaB = Number(pool.deltaB?.toHuman() ?? 0);
  const targetMainBalance = mainBalance + deltaB;
  if (!Number.isFinite(targetMainBalance) || targetMainBalance < 0) return undefined;

  const quoteToken = pool.tokens[quoteIdx];
  const quotePriceEntry = tokenPrices.get(quoteToken);
  const quotePriceTv = useTwa ? quotePriceEntry?.twa ?? quotePriceEntry?.instant : quotePriceEntry?.instant;
  const quotePrice = quotePriceTv && quotePriceTv.gt(0) ? Number(quotePriceTv.toHuman()) : 0;
  const quoteBalance = Number(pool.balances[quoteIdx]?.toHuman() ?? 0);

  let quoteReserveUsd = quotePrice > 0 ? quoteBalance * quotePrice : 0;
  if (quoteReserveUsd <= 0 && pool.liquidity?.gt(0)) {
    const mainPrice = Number(pool.price?.toHuman() ?? 0);
    const totalLiq = Number(pool.liquidity.toHuman());
    const derived = totalLiq - mainBalance * mainPrice;
    quoteReserveUsd = derived > 0 ? derived : totalLiq / 2;
  }
  if (!Number.isFinite(quoteReserveUsd) || quoteReserveUsd <= 0) return undefined;

  return targetMainBalance - quoteReserveUsd;
}

export function estimateTotalUsdToPeg(
  pools: readonly PoolData[],
  tokenPrices: Map<Token, { instant: TokenValue; twa: TokenValue }>,
  useTwa = false,
): number | undefined {
  let total = 0;
  let counted = 0;
  for (const pool of pools) {
    const usd = estimatePoolUsdToPeg(pool, tokenPrices, useTwa);
    if (usd !== undefined && Number.isFinite(usd)) {
      total += usd;
      counted += 1;
    }
  }
  return counted > 0 ? total : undefined;
}

function formatUsdToPegNote(usdToPeg: number | undefined, scope: "system" | "pool"): string | undefined {
  if (usdToPeg === undefined || !Number.isFinite(usdToPeg)) return undefined;
  const absUsd = Math.abs(usdToPeg);
  if (absUsd < 0.01) {
    return scope === "system" ? "Currently at the $1.00 peg." : "This pool is currently at the $1.00 peg.";
  }
  const formatted = `$${absUsd.toLocaleString("en-US", {
    minimumFractionDigits: absUsd < 100 ? 2 : 0,
    maximumFractionDigits: absUsd < 100 ? 2 : 0,
  })}`;
  const direction = usdToPeg > 0 ? "buying" : "selling";
  return scope === "system"
    ? `Approx. ${formatted} of net ${direction} needed to return the system to $1.00 peg (excl. swap fees).`
    : `Approx. ${formatted} of net ${direction} needed to return this pool to $1.00 peg (excl. swap fees).`;
}

function PriceButtonPanel() {
  const priceData = usePriceData();
  const tokenData = useTokenData();
  const twaDeltaB = useTwaDeltaBQuery();
  const chainId = useChainId();
  const isMobile = useIsMobile();

  const { data: twaDeltaBMap } = useTwaDeltaBLPQuery();

  const whitelistedPools = useMemo(() => {
    return priceData.pools.filter((pool) => pool.pool && pool.pool.isWhitelisted);
  }, [priceData.pools]);

  const mainTokenBalances = useMemo(() => {
    return whitelistedPools.flatMap((pool) =>
      pool.balances.map(
        (balance, index) => pool.tokens[index].isMain && tokenData.whitelistedTokens.includes(pool.pool) && balance,
      ),
    );
  }, [whitelistedPools, tokenData.whitelistedTokens]);

  const totalMainTokens = useMemo(() => {
    return mainTokenBalances.reduce(
      (total: TokenValue, balance) => total.add(balance || TokenValue.ZERO),
      TokenValue.ZERO,
    );
  }, [mainTokenBalances]);

  const combinedDeltaB = useMemo(() => {
    return whitelistedPools.reduce((total: TokenValue, pool) => total.add(pool.deltaB), TokenValue.ZERO);
  }, [whitelistedPools]);

  const totalLiquidity = useMemo(() => {
    return whitelistedPools.reduce((total: TokenValue, pool) => total.add(pool.liquidity), TokenValue.ZERO);
  }, [whitelistedPools]);

  const totalDeltaBar = combinedDeltaB.div(totalMainTokens.gt(0) ? totalMainTokens : 1).mul(-100);

  const sortedPools = useMemo(() => {
    const whitelisted = priceData.pools.filter((pool) => pool.pool.isWhitelisted);
    const dewhitelisted = priceData.pools.filter((pool) => pool.pool.isLP && !pool.pool.isWhitelisted);
    return {
      whitelisted,
      dewhitelisted,
    };
  }, [priceData.pools]);

  const [showPrices, setShowPrices] = useState(false);

  const [useTwa, setUseTwa] = useLocalStorage<boolean>("pinto.priceButton.useTwa", false);

  const [expandAll, setExpandAll] = useLocalStorage<boolean>("pinto.priceButton.expandAll", false);

  const totalUsdToPeg = useMemo(
    () => estimateTotalUsdToPeg(whitelistedPools, priceData.tokenPrices, useTwa),
    [whitelistedPools, priceData.tokenPrices, useTwa],
  );
  const totalUsdToPegNote = formatUsdToPegNote(totalUsdToPeg, "system");

  return (
    <div
      className="grid grid-rows-[auto_minmax(8rem,1fr)_auto] overflow-x-hidden overflow-y-auto"
      style={{ maxHeight: `calc(100dvh - 6.25rem - ${announcementHeightCss})` }}
    >
      <CardHeader className="transition-all p-0 space-y-0 sm:space-y-1.5">
        <div className="px-4 py-3 sm:p-6">
          <div className="flex flex-col gap-2 w-full">
            <div className="flex flex-row justify-between items-center">
              <div className="pinto-sm sm:pinto-body">Price of Pinto</div>
            </div>
            <div className="pinto-xs sm:pinto-body-light text-pinto-light sm:text-pinto-light">
              The Pinto price is determined by the ratio and value of assets in each liquidity pool.
            </div>
            <div className="flex items-center gap-2">
              <div className="pinto-xs text-pinto-light">Display TWA values</div>
              <Switch checked={useTwa} onCheckedChange={setUseTwa} variant="default" />
              <div className="pinto-xs text-pinto-light">Display ΔP and liquidity on Wells</div>
              <Switch checked={expandAll} onCheckedChange={setExpandAll} variant="default" />
            </div>
          </div>
          <div className="flex flex-row justify-between items-center mt-6">
            <div className="pinto-body-bold sm:pinto-h3 inline-flex gap-2 items-center">
              <IconImage src={pintoIconOriginal} size={9} mobileSize={6} />
              <>${formatter.number(priceData.price, { minDecimals: 4, maxDecimals: 4 })}</>
            </div>
            <div className="flex flex-col gap-y-2 justify-end items-end">
              <div className="pinto-xs sm:pinto-sm text-pinto-green-3 sm:text-pinto-green-3 px-2 py-0.5 h-6 bg-pinto-green-1 rounded-[0.25rem] inline-flex items-center gap-1">
                Total ΔP:{" "}
                <InlineCenterSpan gap1>
                  {formatter.twoDec(combinedDeltaB, {
                    showPositiveSign: true,
                  })}
                  <TooltipSimple
                    showOnMobile
                    content={
                      <div className="flex flex-col gap-1 text-xs max-w-[260px]">
                        <div>The sum of the current shortages or excesses of Pinto in each pool.</div>
                        {totalUsdToPegNote && <div className="font-medium text-pinto-primary">{totalUsdToPegNote}</div>}
                      </div>
                    }
                  />
                </InlineCenterSpan>
              </div>
              <div
                className={`pinto-xs sm:pinto-sm text-pinto-green-3 sm:text-pinto-green-3 px-2 py-0.5 h-6 bg-pinto-green-1 rounded-[0.25rem] inline-flex items-center gap-1 transition-all duration-200 ease-in-out ${
                  useTwa ? "mb-0 opacity-100" : "-mb-6 opacity-0"
                }`}
              >
                Total TWAΔP:{" "}
                <InlineCenterSpan gap1>
                  {formatter.twoDec(twaDeltaB.data, {
                    showPositiveSign: true,
                  })}
                  <TooltipSimple
                    content={
                      "The sum of the time weighted average shortages or excesses of Pinto in each pool since the beginning of the Season."
                    }
                  />
                </InlineCenterSpan>
              </div>
            </div>
          </div>
          <WhitelistedWellLiquidityInfoChart
            whitelistedPools={whitelistedPools}
            totalLiquidity={totalLiquidity}
            combinedDeltaB={combinedDeltaB}
            totalDeltaBar={totalDeltaBar}
          />
        </div>
        <Separator className="w-full" />
      </CardHeader>
      <CardContent className="px-3 pb-0 3xl:px-4 3xl:pb-4 3xl:pt-0 min-h-0 overflow-hidden">
        <ScrollArea className="-mx-3 px-3 h-full transition-all">
          <div className="flex flex-col gap-3 sm:gap-4 mt-0 sm:mt-4 relative first:mt-3 last:mb-3 sm:first:mt-4 sm:last:mb-8">
            {showPrices && (
              <Button
                asChild
                variant={"outline"}
                className={`h-8 w-full p-0 border-0 hover:cursor-pointer shadow-none`}
                onClick={withTracking(ANALYTICS_EVENTS.PRICE_PANEL.TOKEN_PRICES_TOGGLE, () => setShowPrices(false), {
                  panel_state: "closed",
                })}
              >
                <span className="text-black rotate-180">
                  <ForwardArrowIcon color={"currentColor"} />
                </span>
              </Button>
            )}
            <PoolGroup
              pools={sortedPools.whitelisted}
              title="Whitelisted Pools"
              priceData={priceData}
              showPrices={showPrices}
              chainId={chainId}
              expandAll={expandAll}
              useTwa={useTwa}
              twaDeltaBMap={twaDeltaBMap}
              priceDisplayEnabled
              showTitle={!showPrices}
            />
            <PoolGroup
              pools={sortedPools.dewhitelisted}
              title="Dewhitelisted Pools"
              priceData={priceData}
              showPrices={showPrices}
              chainId={chainId}
              expandAll={expandAll}
              useTwa={useTwa}
              twaDeltaBMap={twaDeltaBMap}
              priceDisplayEnabled={false}
              showTitle={!showPrices}
            />
          </div>
        </ScrollArea>
      </CardContent>
      {!showPrices && (
        <CardFooter
          onClick={withTracking(ANALYTICS_EVENTS.PRICE_PANEL.TOKEN_PRICES_TOGGLE, () => setShowPrices(!showPrices), {
            // the new state is the opposite of the current state
            panel_state: showPrices ? "closed" : "open",
          })}
          className="flex flex-col z-[2] peer bg-pinto-gray-1 p-0 items-stretch hover:bg-pinto-gray-2 transition-colors cursor-pointer"
        >
          <Separator className="w-full" />
          <TokenPriceMarquee tokenPrices={priceData.tokenPrices} useTwa={useTwa} />
        </CardFooter>
      )}
      {!showPrices && (
        <Button
          variant="outline"
          noShrink
          rounded="full"
          className={`h-6 w-6 p-0 z-[1] absolute peer-hover:bottom-16 bottom-2 left-1/2 transform -translate-x-1/2 shadow-xl border-black transition-all`}
          onClick={withTracking(ANALYTICS_EVENTS.PRICE_PANEL.TOKEN_PRICES_TOGGLE, () => setShowPrices(true), {
            panel_state: "open",
          })}
        >
          {isMobile ? (
            <ForwardArrowIcon color={"currentColor"} height={"1rem"} width={"1rem"} />
          ) : (
            <span className="text-black mr-[1rem]">
              <ForwardArrowIcon color={"currentColor"} height={"1rem"} width={"1rem"} />
            </span>
          )}
        </Button>
      )}
    </div>
  );
}

const MemoizedPanel = memo(PriceButtonPanel);

export interface IPriceButton extends HTMLAttributes<HTMLButtonElement> {
  isOpen: boolean;
  togglePanel: () => void;
}

const PriceTrigger = forwardRef<HTMLButtonElement, IPriceButton>(({ isOpen, togglePanel, onClick, ...props }, ref) => {
  const priceData = usePriceData();
  const isMobile = useIsMobile();
  const isExtraSmall = useIsExtraSmall();

  const handleClick = withTracking(
    ANALYTICS_EVENTS.NAVIGATION.PRICE_BUTTON_TOGGLE,
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (isMobile && onClick) {
        onClick(e);
      } else {
        togglePanel();
        onClick?.(e);
      }
    },
    {
      panel_state: isOpen ? "open" : "closed",
    },
  );

  return (
    <Button
      ref={ref}
      variant="outline-primary"
      size="default"
      rounded="full"
      noShrink
      {...props}
      onClick={handleClick}
      className={cn(`flex flex-row gap-0.5 sm:gap-2 ${isOpen && "border-pinto-green"}`, props.className)}
    >
      <IconImage src={pintoIcon} size={6} alt="pinto icon" />
      {priceData.loading ? (
        <Skeleton className="w-14 h-6" />
      ) : (
        <>${Number(priceData.price.toHuman()).toFixed(isMobile ? 3 : 4)}</>
      )}
      {!isExtraSmall && <IconImage src={chevronDown} size={4} mobileSize={2.5} alt="chevron down" />}
    </Button>
  );
});
PriceTrigger.displayName = "PriceTrigger";

const PriceButton = memo(({ isOpen = false, togglePanel, ...props }: IPriceButton) => {
  return (
    <Panel
      isOpen={isOpen}
      toggle={togglePanel}
      side="left"
      panelProps={panelProps}
      screenReaderTitle="Price Panel"
      trigger={<PriceTrigger isOpen={isOpen} togglePanel={togglePanel} {...props} />}
    >
      <MemoizedPanel />
    </Panel>
  );
});

// ------------------------------------------------------------
// COMPONENTS
// ------------------------------------------------------------

const PoolGroup = ({
  priceDisplayEnabled = false,
  showTitle = true,
  ...props
}: {
  pools: PoolData[];
  title: string;
  priceData: ReturnType<typeof usePriceData>;
  showPrices: boolean;
  chainId: number;
  expandAll: boolean;
  useTwa: boolean;
  twaDeltaBMap: ReturnType<typeof useTwaDeltaBLPQuery>["data"];
  priceDisplayEnabled?: boolean;
  showTitle?: boolean;
}) => {
  return (
    <>
      {showTitle && <p className="pinto-body text-pinto-secondary mt-4">{props.title}</p>}
      {props.pools.map((pool, i) => {
        if (props.showPrices) {
          return (
            <>
              <PoolPriceDisplay
                key={`${props.title}_${pool.pool.address}_prices_${i}`}
                pool={pool}
                priceData={props.priceData}
              />
            </>
          );
        }

        return (
          <PoolCard
            key={`${props.title}_${pool.pool.address}_card_${i}`}
            pool={pool}
            chainId={props.chainId}
            priceData={props.priceData}
            expandAll={props.expandAll}
            useTwa={props.useTwa}
            twaDeltaBMap={props.twaDeltaBMap}
          />
        );
      })}
    </>
  );
};

interface PoolPriceDisplayProps {
  pool: PoolData;
  priceData: ReturnType<typeof usePriceData>;
}

const PoolPriceDisplay = ({ pool, priceData }: PoolPriceDisplayProps) => {
  const backingTokenIndex = pool.tokens.findIndex((token: Token) => !token.isMain);

  if (backingTokenIndex === -1) {
    return null;
  }

  const tokenToShow = priceData.tokenPrices.get(pool.tokens[backingTokenIndex]);

  if (!tokenToShow) {
    return null;
  }

  return (
    <div className="flex flex-row justify-between">
      <div className="inline-flex gap-2 sm:gap-4 items-center">
        <IconImage src={pool.tokens[backingTokenIndex].logoURI} size={12} mobileSize={9} />
        <div className="pinto-body text-pinto-secondary">{pool.tokens[backingTokenIndex].symbol}</div>
      </div>
      <div className="flex flex-col items-end">
        <div className="text-pinto-secondary">
          <span className="pinto-sm sm:pinto-body mr-2">Current Price:</span>
          <span className="pinto-sm sm:pinto-h4 sm:font-medium">{formatter.usd(tokenToShow.instant)}</span>
        </div>
        <div className="pinto-sm text-pinto-light mt-0.5">
          <span className="hidden sm:block">Time Weighted Average Price: {formatter.usd(tokenToShow.twa)}</span>
          <span className="sm:hidden">TWA Price: {formatter.usd(tokenToShow.twa)}</span>
        </div>
      </div>
    </div>
  );
};

interface PoolCardProps {
  pool: PoolData;
  chainId: number;
  priceData: ReturnType<typeof usePriceData>;
  expandAll: boolean;
  useTwa: boolean;
  twaDeltaBMap?: ReturnType<typeof useTwaDeltaBLPQuery>["data"];
}

const PoolCard = ({ pool, chainId, priceData, expandAll, useTwa, twaDeltaBMap }: PoolCardProps) => {
  const token0Price = pool.tokens[0].isMain
    ? pool.price
    : useTwa
      ? priceData.tokenPrices.get(pool.tokens[0])?.twa
      : priceData.tokenPrices.get(pool.tokens[0])?.instant || TokenValue.ZERO;
  const token1Price = pool.tokens[1].isMain
    ? pool.price
    : useTwa
      ? priceData.tokenPrices.get(pool.tokens[1])?.twa
      : priceData.tokenPrices.get(pool.tokens[1])?.instant || TokenValue.ZERO;
  const token0BalanceUsd = pool.balances[0].mul(token0Price ?? TokenValue.ZERO) || 0n;
  const token1BalanceUsd = pool.balances[1].mul(token1Price ?? TokenValue.ZERO) || 0n;
  const mainTokenIndex = pool.tokens.findIndex((token: Token) => token.isMain);
  const deltaBar = pool.balances[mainTokenIndex]?.gt(0)
    ? Number(pool.deltaB.abs().div(pool.balances[mainTokenIndex]).mul(100).toHuman()).toFixed(2)
    : "0";
  const poolUsdToPegNote = formatUsdToPegNote(estimatePoolUsdToPeg(pool, priceData.tokenPrices, useTwa), "pool");

  return (
    <Card className="overflow-clip group hover:border-pinto-green-4">
      <Link
        to={`https://pinto.exchange/#/wells/${chainId}/${pool.pool?.address}`}
        target={"_blank"}
        className="hover:cursor-pointer transition-all"
        onClick={withTracking(ANALYTICS_EVENTS.PRICE_PANEL.EXCHANGE_NAVIGATE, () => {}, {
          pool_symbol: pool.pool?.symbol,
        })}
      >
        <CardContent className="px-2 py-1.5 3xl:p-4 bg-white flex flex-col gap-2 sm:gap-4">
          <div className="flex flex-row justify-between items-center">
            <div className="inline-flex gap-1.5 items-center">
              <IconImage src={pool.pool?.logoURI} size={8} mobileSize={6} />
              <div className="pinto-sm text-pinto-secondary">{pool.pool?.symbol || ""}</div>
            </div>
            <div className="pinto-sm-bold sm:pinto-body-bold text-pinto-secondary sm:text-pinto-secondary gap-2 items-center flex flex-row">
              ${formatter.number(pool.price, { minDecimals: 4, maxDecimals: 4 })}
              <div className="text-pinto-gray-5 ml-2 -mr-10 group-hover:ml-0 group-hover:mr-0 hover:text-pinto-green-4 hover:cursor-pointer transition-all">
                <ExternalLinkIcon color="currentColor" />
              </div>
            </div>
          </div>
          <div className="flex flex-row relative">
            <div className={"w-full h-2 rounded-l-[0.5rem]"} style={{ background: pool.tokens[0].color }} />
            <div className={"w-full h-2 rounded-r-[0.5rem]"} style={{ background: pool.tokens[1].color }} />
            <div
              className={`${pool.deltaB.gt(0) ? "right-[50%] border-l-2" : "left-[50%] border-r-2"} h-2 border-white bg-white absolute max-w-[calc(50%_-_0.5rem)]`}
              style={{ width: `${deltaBar}%` }}
            />
            <div
              className={`${pool.deltaB.gt(0) ? "right-[50%] border-l-2" : "left-[50%] border-r-2"} h-2 border-white opacity-50 absolute max-w-[calc(50%_-_0.5rem)]`}
              style={{
                width: `${deltaBar}%`,
                background: `${pool.deltaB.gt(0) ? pool.tokens[1].color : pool.tokens[0].color}`,
              }}
            />
            <div className="left-[50%] absolute -bottom-2 flex flex-col">
              <div className="pinto-xs text-[0.75rem] sm:pinto-xs text-pinto-lighter sm:text-pinto-lighter flex flex-col text-center -ml-4 mb-1">
                <span className="invisible sm:visible">$1.00</span>
                <span>target</span>
              </div>
              <div className="h-6 box-border text-center w-0 bg-white border-pinto-gray-3 border border-dashed" />
            </div>
          </div>
          <div className="flex flex-row justify-between">
            <div className="inline-flex gap-1 items-center flex-wrap">
              <IconImage src={pool.tokens[0].logoURI} size={4} className="hidden sm:flex" />
              <div className="pinto-xs sm:pinto-sm text-pinto-light sm:text-pinto-light text-left">
                {`${pool.balances[0].toHuman("short")} ${pool.tokens[0].symbol} (~$${token0BalanceUsd.toHuman("short")})`}
              </div>
            </div>
            <div className="inline-flex gap-1 items-center justify-end flex-wrap">
              <IconImage src={pool.tokens[1].logoURI} size={4} className="hidden sm:flex" />
              <div className="pinto-xs sm:pinto-sm text-pinto-light sm:text-pinto-light text-right">
                {`${pool.balances[1].toHuman("short")} ${pool.tokens[1].symbol} (~$${token1BalanceUsd.toHuman("short")})`}
              </div>
            </div>
          </div>
          <div
            className={cn(
              "flex flex-row gap-4 justify-center transition-all duration-200 ease-in-out",
              pool.pool.isWhitelisted ? "justify-center" : "justify-start ml-10",
              expandAll ? "mb-0 opacity-100" : "-mb-8 sm:-mb-10 opacity-0 group-hover:mb-0 group-hover:opacity-100",
            )}
          >
            <div className="pinto-xs inline-flex font-normal leading-same-xs items-center px-2 py-0.5 h-6 bg-pinto-gray-blue rounded-[0.25rem]">
              <span className="hidden sm:block">Liquidity: {formatter.usd(pool.liquidity)}</span>
              <span className="sm:hidden">Liq: ${pool.liquidity.toHuman("ultraShort")}</span>
            </div>
            {pool.pool.isWhitelisted && (
              <div className="pinto-xs inline-flex font-normal leading-same-xs items-center px-2 py-0.5 h-6 text-pinto-green-3 bg-pinto-green-1 rounded-[0.25rem] gap-1">
                <span className="hidden sm:block">ΔP: {formatter.twoDec(pool.deltaB, { showPositiveSign: true })}</span>
                <span className="sm:hidden">ΔP: {pool.deltaB.toHuman("ultraShort", true)}</span>
                <TooltipSimple
                  showOnMobile
                  content={
                    <div className="flex flex-col gap-1 text-xs max-w-[260px]">
                      <div>The current shortage or excess of Pinto in the pool.</div>
                      {poolUsdToPegNote && <div className="font-medium text-pinto-primary">{poolUsdToPegNote}</div>}
                    </div>
                  }
                />
              </div>
            )}
            <div
              className={`pinto-xs inline-flex font-normal leading-same-xs items-center px-2 py-0.5 h-6 text-pinto-green-3 bg-pinto-green-1 rounded-[0.25rem] gap-1 transition-all duration-200 ease-in-out ${
                useTwa && pool.pool.isWhitelisted ? "mb-0 opacity-100" : "-mb-6 opacity-0"
              }`}
            >
              <span className="hidden sm:block">
                TWAΔP: {formatter.twoDec(twaDeltaBMap?.[getTokenIndex(pool.pool)], { showPositiveSign: true })}
              </span>
              <span className="sm:hidden">
                TWAΔP: {twaDeltaBMap?.[getTokenIndex(pool.pool)]?.toHuman("ultraShort")}
              </span>
              <TooltipSimple
                content={
                  "The time weighted average shortage or excess of Pinto in the pool since the beginning of the Season."
                }
              />
            </div>
          </div>
        </CardContent>
      </Link>
    </Card>
  );
};

interface WhitelistedWellLiquidityInfoChartProps {
  whitelistedPools: PoolData[];
  totalLiquidity: TokenValue;
  combinedDeltaB: TokenValue;
  totalDeltaBar: TokenValue;
}

const WhitelistedWellLiquidityInfoChart = ({
  whitelistedPools,
  totalLiquidity,
  combinedDeltaB,
  totalDeltaBar,
}: WhitelistedWellLiquidityInfoChartProps) => {
  return (
    <div className="flex flex-row relative pt-2.5 sm:pt-6">
      <div
        className={"h-2 rounded-l-[0.5rem] bg-pinto min-w-2"}
        style={{
          width: `${Number(totalDeltaBar.add(50).toHuman())}%`,
        }}
      />
      <div
        className={"h-2 w-full relative flex flex-row min-w-2 rounded-r-[0.5rem] overflow-clip bg-red-500"}
        style={{
          width: `${totalDeltaBar.add(50).sub(100).abs().toHuman()}%`,
        }}
      >
        {whitelistedPools.map((pool, i) => {
          const liquidityPercentage = totalLiquidity.gt(0)
            ? Number(pool.liquidity.div(totalLiquidity).mul(100).toHuman()).toFixed(2)
            : "0";
          if (!pool.pool?.color) return;
          return (
            <div
              key={`${pool.pool.address}_bar_${i}`}
              className={`${i === 0 ? "border-l-0" : "border-l-2"} border-white min-w-2`}
              style={{
                background: pool.pool.color,
                width: `${liquidityPercentage}%`,
              }}
            />
          );
        })}
      </div>
      <div
        className={`${combinedDeltaB.gt(0) ? "right-[50%] border-l-2" : "left-[50%] border-r-2"} h-2 bg-white opacity-50 absolute max-w-[calc(50%_-_0.5rem)]`}
        style={{
          width: `${totalDeltaBar.abs().toHuman()}%`,
        }}
      />
      <div
        className={`${combinedDeltaB.gt(0) ? "right-[50%] border-l-2" : "left-[50%] border-r-2"} h-2 bg-transparent border-white absolute max-w-[calc(50%_-_0.5rem)]`}
        style={{
          width: `${totalDeltaBar.abs().toHuman()}%`,
        }}
      />
      <div className="left-[50%] absolute -bottom-2 flex flex-col">
        <div className="pinto-xs text-pinto-lighter flex flex-col text-center -ml-4 mb-1">
          <span className="hidden sm:block">$1.00</span>
          {/* <span>target</span> */}
        </div>
        <div className="h-6 border-box text-center w-0 bg-white border-pinto-gray-3 border border-dashed" />
      </div>
    </div>
  );
};

interface TokenPriceMarqueeProps {
  tokenPrices: Map<Token, { instant: TokenValue; twa: TokenValue }>;
  useTwa: boolean;
}

const TokenPriceMarquee = ({ tokenPrices, useTwa }: TokenPriceMarqueeProps) => {
  const underlyingTokensToShow = useMemo(() => {
    return Array.from(tokenPrices).filter(([tk]) => tk.isLPUnderlying && tk.isCompositeLPWhitelisted);
  }, [tokenPrices]);

  const marqueeTokens = useMemo(
    () => [...underlyingTokensToShow, ...underlyingTokensToShow, ...underlyingTokensToShow, ...underlyingTokensToShow],
    [underlyingTokensToShow],
  );

  return (
    <div className="px-4 py-3 sm:p-2">
      <div className="inline-flex items-center">
        <div className="flex flex-row min-w-fit max-w-fit animate-marquee">
          {marqueeTokens.map((token, i) => {
            return (
              <div key={`${token[0].address}_marquee_${i}`}>
                {token[0]?.name && (
                  <div className="inline-flex items-center px-2 gap-1.5">
                    <IconImage src={token[0].logoURI} size={6} />
                    <div className="pinto-body text-pinto-secondary text-nowrap">
                      {`${token[0].symbol}: ${formatter.usd(token[1][useTwa ? "twa" : "instant"] ? token[1][useTwa ? "twa" : "instant"].toHuman() : 0)}`}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const panelProps = {
  className: "max-w-panel-price w-panel-price top-[4rem] sm:top-[4.5rem]",
} as const;

export default PriceButton;
