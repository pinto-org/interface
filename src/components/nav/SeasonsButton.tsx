import chevronDown from "@/assets/misc/ChevronDown.svg";
import sunIcon from "@/assets/protocol/Sun.png";
import pintoIcon from "@/assets/tokens/PINTO.png";
import { TokenValue } from "@/classes/TokenValue";
import Panel from "@/components/ui/Panel";
import { diamondABI } from "@/constants/abi/diamondABI";
import { ANALYTICS_EVENTS } from "@/constants/analytics-events";
import useIsExtraSmall from "@/hooks/display/useIsExtraSmall";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import useSafeTokenValue from "@/hooks/useSafeTokenValue";
import { useAutoConvertData } from "@/state/useAutoConvertData";
import { useDiamondEvalulationParameters } from "@/state/useDiamondEvaluationParameters";
import useFieldSnapshots from "@/state/useFieldSnapshots";
import { useSeedGauge } from "@/state/useSeedGauge";
import useSiloSnapshots from "@/state/useSiloSnapshots";
import { useSunData } from "@/state/useSunData";
import useSupplySnapshots from "@/state/useSupplySnapshots";
import { withTracking } from "@/utils/analytics";
import {
  type AutoConvertSeasonHistoryRow,
  type AutoConvertSnapshot,
  formatPdv6,
  formatSignedPct,
  formatUsd6,
} from "@/utils/autoConvertStatus";
import { formatter } from "@/utils/format";
import { textConfig } from "@/utils/theme";
import { cn, isDev } from "@/utils/utils";
import clsx from "clsx";
import React, { HTMLAttributes, useMemo } from "react";
import { Link } from "react-router-dom";
import { useReadContracts } from "wagmi";
import { renderAnnouncement } from "../AnnouncementBanner";
import AutoConvertStatusBadge from "../AutoConvert/AutoConvertStatusBadge";
import TooltipSimple from "../TooltipSimple";
import { Button } from "../ui/Button";
import { CardContent, CardHeader } from "../ui/Card";
import IconImage from "../ui/IconImage";
import { ScrollArea, ScrollBar } from "../ui/ScrollArea";
import { Separator } from "../ui/Separator";
import { Skeleton } from "../ui/Skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/Table";

export interface SeasonAutoConvertSummary {
  bdvConverted: bigint;
  valueUsd: bigint;
  priceDeltaPct?: number;
  pintoPriceUsd?: bigint;
  postConvertPriceWad?: bigint;
  active: boolean;
}

export function formatSeasonPrice(price: number): string {
  const decimals = price < 0.1 ? 5 : 4;
  return `$${price.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatSeasonDeltaPct(pct: number): string {
  const rounded = Math.abs(pct) < 0.005 ? 0 : pct;
  const sign = rounded < 0 ? "-" : "+";
  return `${sign}${Math.abs(rounded).toFixed(2)}%`;
}

export function buildAutoConvertBySeason(
  history: readonly AutoConvertSeasonHistoryRow[],
): Map<number, SeasonAutoConvertSummary> {
  const bySeason = new Map<number, SeasonAutoConvertSummary>();
  for (const row of history) {
    const existing = bySeason.get(row.season) ?? {
      bdvConverted: 0n,
      valueUsd: 0n,
      active: false,
    };
    const isRowActive = row.bdvConverted > 0n || row.outcome === 3 || row.flowStatus === 0 || row.flowStatus === 5;
    const rowUsd =
      row.valueUsd && row.valueUsd > 0n
        ? row.valueUsd
        : row.bdvConverted > 0n && row.pintoPriceUsd && row.pintoPriceUsd > 0n
          ? (row.bdvConverted * row.pintoPriceUsd) / 1_000_000n
          : 0n;
    const combinedPriceDeltaPct =
      row.priceDeltaPct !== undefined
        ? existing.priceDeltaPct !== undefined
          ? ((1 + existing.priceDeltaPct / 100) * (1 + row.priceDeltaPct / 100) - 1) * 100
          : row.priceDeltaPct
        : existing.priceDeltaPct;
    bySeason.set(row.season, {
      bdvConverted: existing.bdvConverted + row.bdvConverted,
      valueUsd: existing.valueUsd + rowUsd,
      priceDeltaPct: combinedPriceDeltaPct,
      pintoPriceUsd: row.pintoPriceUsd && row.pintoPriceUsd > 0n ? row.pintoPriceUsd : existing.pintoPriceUsd,
      postConvertPriceWad:
        row.postConvertPriceWad && row.postConvertPriceWad > 0n
          ? row.postConvertPriceWad
          : existing.postConvertPriceWad,
      active: existing.active || isRowActive,
    });
  }
  return bySeason;
}

function useSunriseTemperature(isOpen: boolean, season: number, sunriseBlock: number) {
  const address = useProtocolAddress();
  const blockNumber = Number.isSafeInteger(sunriseBlock) && sunriseBlock > 0 ? BigInt(sunriseBlock) : undefined;
  const enabled = Boolean(isOpen && address && season > 0 && blockNumber);
  const { data } = useReadContracts({
    contracts: [
      { address, abi: diamondABI, functionName: "time" },
      { address, abi: diamondABI, functionName: "maxTemperature" },
    ],
    blockNumber,
    allowFailure: false,
    query: { enabled, retry: false, staleTime: 60_000 },
  });

  // A new live reading must never be applied to a lagging or mismatched indexed Season.
  if (!enabled || !data || data[0].current !== season || data[0].sunriseBlock !== blockNumber) return undefined;
  return { block: sunriseBlock, temperature: TokenValue.fromBigInt(data[1], 6).toNumber() };
}

interface SeasonsButtonPanel {
  sunrise: ReturnType<typeof useSunriseTemperature>;
  season: number;
  fieldSnapshots: ReturnType<typeof useFieldSnapshots>;
  siloSnapshots: ReturnType<typeof useSiloSnapshots>;
  supplySnapshots: ReturnType<typeof useSupplySnapshots>;
  evaluationParams: ReturnType<typeof useDiamondEvalulationParameters>;
  hasNewSupply: boolean;
  hasFloodOrRain: boolean;
  autoConvert: AutoConvertSnapshot | null;
  autoConvertBySeason: Map<number, SeasonAutoConvertSummary>;
  hasAutoConvert: boolean;
  onClose: () => void;
}

const deriveTextStyles = textConfig.methods.variant;
const deriveTextColor = textConfig.methods.color;

const smTextStyles = clsx(...deriveTextStyles("sm"), deriveTextColor("secondary"));

const PanelContent = ({
  sunrise,
  season,
  fieldSnapshots,
  siloSnapshots,
  supplySnapshots,
  evaluationParams,
  hasNewSupply,
  hasFloodOrRain,
  autoConvert,
  autoConvertBySeason,
  hasAutoConvert,
  onClose,
}: SeasonsButtonPanel) => {
  const { getEvaluationParametersWithSeason } = evaluationParams;

  const { data } = useDiamondEvalulationParameters();

  const maxBeanMaxLpGpPerBdvRatio = data?.maxBeanMaxLpGpPerBdvRatio
    ? data.maxBeanMaxLpGpPerBdvRatio / BigInt(1e18)
    : undefined;
  const minBeanMaxLpGpPerBdvRatio = data?.minBeanMaxLpGpPerBdvRatio
    ? data.minBeanMaxLpGpPerBdvRatio / BigInt(1e18)
    : undefined;

  const supplyBySeason = useMemo(() => new Map(supplySnapshots.data.map((s) => [s.season, s])), [supplySnapshots.data]);
  const siloBySeason = useMemo(() => new Map(siloSnapshots.data.map((s) => [s.season, s])), [siloSnapshots.data]);
  const isLocalFork = Boolean(supplySnapshots.isLocalFork);

  const getSeasonPrice = (targetSeason: number): number | undefined => {
    const ac = autoConvertBySeason.get(targetSeason);
    const acPrice =
      ac?.postConvertPriceWad && ac.postConvertPriceWad > 0n
        ? Number(ac.postConvertPriceWad) / 1e18
        : ac?.pintoPriceUsd && ac.pintoPriceUsd > 0n
          ? Number(ac.pintoPriceUsd) / 1e6
          : undefined;
    const subgraphPrice = supplyBySeason.get(targetSeason)?.price;
    if (isLocalFork && acPrice !== undefined) return acPrice;
    return subgraphPrice ?? acPrice;
  };

  const cropRatios = useMemo(() => {
    const ratios: {
      ratio: TokenValue;
      delta: TokenValue;
    }[] = [];

    if (!getEvaluationParametersWithSeason) {
      return new Map<number, (typeof ratios)[number]>();
    }

    const orderedSnapshots = [...siloSnapshots.data].reverse();

    orderedSnapshots.forEach((snapshot, i) => {
      const seasonalParams = getEvaluationParametersWithSeason(snapshot.season);
      const max = TokenValue.fromBigInt(seasonalParams.maxBeanMaxLpGpPerBdvRatio, 18);
      const _min = TokenValue.fromBigInt(seasonalParams.minBeanMaxLpGpPerBdvRatio, 18);
      const _minRain = TokenValue.fromBigInt(seasonalParams.rainingMinBeanMaxLpGpPerBdvRatio, 18);

      const isRaining = supplyBySeason.get(snapshot.season)?.raining;

      const min = isRaining && snapshot.season >= 175 ? _minRain : _min;

      const range = max.sub(min);
      const currentRatio = min.add(range.mul(snapshot.beanToMaxLpGpPerBdvRatio));

      if (i === 0) {
        ratios.push({
          ratio: currentRatio,
          delta: TokenValue.ZERO,
        });
      } else {
        const prevRatio = ratios[i - 1].ratio;
        const delta = currentRatio.sub(prevRatio);

        let newDeltaPct = delta;

        if (currentRatio.eq(prevRatio)) {
          newDeltaPct = TokenValue.ZERO;
        } else if (currentRatio.eq(max)) {
          newDeltaPct = prevRatio.eq(max) ? TokenValue.ZERO : delta;
        } else if (currentRatio.eq(min)) {
          newDeltaPct = prevRatio.eq(min) ? TokenValue.ZERO : delta;
        }

        ratios.push({
          ratio: currentRatio,
          delta: newDeltaPct,
        });
      }
    });

    return new Map(orderedSnapshots.map((snapshot, i) => [snapshot.season, ratios[i]]));
  }, [siloSnapshots.data, supplyBySeason, getEvaluationParametersWithSeason]);

  const optionalColumnCount = (hasNewSupply ? 1 : 0) + (hasFloodOrRain ? 1 : 0) + (hasAutoConvert ? 1 : 0);
  const tableMinWidthClass =
    optionalColumnCount >= 2
      ? "w-[max(960px,calc(100vw-48px))]"
      : optionalColumnCount === 1
        ? "w-[max(840px,calc(100vw-48px))]"
        : "w-[max(680px,calc(100vw-48px))]";

  return (
    <div className="grid grid-rows-[auto_1fr]" style={{ height: `calc(100vh - ${renderAnnouncement ? 9 : 6.5}rem)` }}>
      <CardHeader className="p-0">
        <div className="flex flex-row w-full justify-between p-4 box-border gap-2">
          <div className="flex flex-col gap-2">
            <div className="pinto-body inline-flex gap-2 items-center">
              <IconImage size={6} src={sunIcon} />
              Season {season}
            </div>
            <div className="pinto-sm text-pinto-light">
              Seasons are how Pinto keeps time. Each Season is about 1 hour.
            </div>
            <div className="pinto-sm text-pinto-light hidden sm:block">
              Pinto adjusts the supply and various incentives every Season to facilitate low volatility.
            </div>
            {autoConvert?.supported && autoConvert.state.configured && (
              <div className="mt-1 flex flex-wrap items-center gap-2 rounded-lg border border-pinto-gray-2 bg-pinto-off-white/70 px-3 py-2">
                <span className="pinto-xs font-medium text-pinto-primary">AutoConvert</span>
                <AutoConvertStatusBadge status={autoConvert.status} compact />
                <span className="pinto-xs text-pinto-secondary">{autoConvert.status.headline}</span>
                <Link
                  to="/explorer/auto-convert"
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                      onClose();
                    }
                  }}
                  className="pinto-xs text-pinto-green-4 hover:underline ml-auto whitespace-nowrap"
                >
                  Details →
                </Link>
              </div>
            )}
          </div>
          {/*
           <Button asChild variant={"outline"} rounded="full" className="self-center bg-white" size="md">
            <Text
              variant="sm"
              as="a"
              href={`/explorer/seasons`}
              target={"_blank"}
              rel="noreferrer"
              color="secondary"
              className="gap-2"
            >
              View more data
              <ExternalLinkIcon color="currentColor" width={"1rem"} height={"1rem"} />
            </Text>
           </Button>
           */}
        </div>
        <Separator />
      </CardHeader>
      <CardContent className="px-4 overflow-clip min-h-0">
        <ScrollArea className="h-full -mx-4">
          <Table
            className={`border-separate border-spacing-x-3 border-spacing-y-5 -mt-5 ${tableMinWidthClass} sm:w-full`}
          >
            <TableHeader className="[&_tr]:border-0 bg-transparent">
              <TableRow className="border-0 bg-transparent">
                <TableHead className={cn("w-[9%] p-0 whitespace-nowrap", smTextStyles)}>Season</TableHead>
                <TableHead className={cn("text-right w-[15%] p-0 whitespace-nowrap", smTextStyles)}>
                  Pinto Price
                </TableHead>
                {hasNewSupply && (
                  <TableHead className={cn("text-right w-[12%] p-0 whitespace-nowrap", smTextStyles)}>
                    New Pinto
                  </TableHead>
                )}
                {hasFloodOrRain && <TableHead className={cn("text-left w-[12%] p-0")}> </TableHead>}
                <TableHead className={cn("text-right w-[16%] p-0 whitespace-nowrap", smTextStyles)}>
                  <span className="inline-flex items-center justify-end gap-1">
                    <span>Crop Ratio</span>
                    <TooltipSimple
                      variant="gray"
                      content={
                        <div className="text-left font-normal">
                          The Crop Ratio represents the comparative Seed reward between Pinto and the LP token with the
                          most Seeds. <br /> For example, if the Crop Ratio is 50%, the Seed reward for Pinto is half
                          the reward of the LP token with the most <br /> Seeds. The Crop Ratio can vary between{" "}
                          {minBeanMaxLpGpPerBdvRatio
                            ? formatter.pct(minBeanMaxLpGpPerBdvRatio, { minDecimals: 0, maxDecimals: 2 })
                            : "--%"}{" "}
                          and{" "}
                          {maxBeanMaxLpGpPerBdvRatio
                            ? formatter.pct(maxBeanMaxLpGpPerBdvRatio, { minDecimals: 0, maxDecimals: 2 })
                            : "--%"}
                          .
                        </div>
                      }
                    />
                  </span>
                </TableHead>
                {hasAutoConvert && (
                  <TableHead className={cn("text-right w-[18%] p-0 whitespace-nowrap", smTextStyles)}>
                    AutoConvert
                  </TableHead>
                )}
                <TableHead className={cn("text-right w-[14%] p-0 whitespace-nowrap", smTextStyles)}>
                  <span className="inline-flex items-center justify-end gap-1">
                    <span>Total Soil</span>
                    <TooltipSimple
                      variant="gray"
                      content={
                        <div className="font-normal">
                          <div className="pinto-sm text-left">
                            Soil is the total number of Pinto that can be lent (Sown).
                          </div>
                          <div className="pinto-sm text-left text-pinto-light">
                            When the Pinto price is less than $1, the amount of Soil issued is roughly equal to the
                            amount of excess Pinto.
                          </div>
                        </div>
                      }
                    />
                  </span>
                </TableHead>
                <TableHead className={cn("text-right w-[16%] p-0 whitespace-nowrap", smTextStyles)}>
                  <span className="inline-flex items-center justify-end gap-1">
                    <span>Max Temperature</span>
                    <TooltipSimple
                      variant="gray"
                      content={
                        <div className="font-normal">
                          <div className="pinto-sm text-left">
                            Temperature is the interest rate for lending (Sowing) Pinto.
                          </div>
                          <div className="pinto-sm text-pinto-light text-left">
                            Sown Pinto are burned, reducing the Pinto supply.
                          </div>
                          <div className="pinto-sm text-pinto-light text-left">
                            The current Season uses the contract at Sunrise when available. Past values and changes come
                            from the index.
                          </div>
                        </div>
                      }
                    />
                  </span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {fieldSnapshots.data?.map((snapshot, i) => {
                const atSunrise = sunrise && snapshot.season === season && snapshot.seasonBlock === sunrise.block;
                const supplySnapshot = supplyBySeason.get(snapshot.season);
                const siloSnapshot = siloBySeason.get(snapshot.season);
                const mints = siloSnapshot?.deltaBeanMints ?? TokenValue.ZERO;
                const totalMint =
                  supplySnapshot?.rewardBeans.add(supplySnapshot.floodSiloBeans.add(supplySnapshot.floodFieldBeans)) ??
                  TokenValue.ZERO;

                const floodBeans =
                  supplySnapshot?.floodSiloBeans.add(supplySnapshot.floodFieldBeans) ?? TokenValue.ZERO;
                const rewardBeans = supplySnapshot?.rewardBeans ?? TokenValue.ZERO;

                const seasonPrice = getSeasonPrice(snapshot.season);
                const prevSeasonPrice = getSeasonPrice(snapshot.season - 1);
                const priceDeltaUsd =
                  seasonPrice !== undefined && prevSeasonPrice !== undefined
                    ? seasonPrice - prevSeasonPrice
                    : undefined;
                const priceDeltaPct =
                  priceDeltaUsd !== undefined && prevSeasonPrice && prevSeasonPrice > 0
                    ? (priceDeltaUsd / prevSeasonPrice) * 100
                    : undefined;
                const priceDeltaTitle =
                  priceDeltaUsd !== undefined
                    ? `${priceDeltaUsd >= 0 ? "+" : "-"}$${Math.abs(priceDeltaUsd).toFixed(6)} vs Season ${snapshot.season - 1}`
                    : undefined;

                return (
                  <TableRow key={`${snapshot.season}_${i}`} className="h-[2.5rem] bg-transparent border-0">
                    {/**
                     * Season
                     */}
                    <TableCell className={cn("items-center p-0")}>
                      <div className="flex flex-row gap-x-1 items-center">
                        <div className="pinto-xs">{snapshot.season}</div>
                        {floodBeans.gt(0) ? (
                          <div className="pinto-xs text-pinto-green-4 flex flex-row gap-x-1">
                            (Flood)
                            <TooltipSimple
                              variant="green"
                              content={
                                <div className="pinto-sm leading-2">
                                  At the beginning of a Season where it continues to Rain and the total ΔP {">"} 0, it
                                  Floods.
                                  <br />
                                  During a Flood, the protocol mints additional Pinto and sells them directly in
                                  whitelisted liquidity pools. <br /> Proceeds from the sale are distributed to
                                  Stalkholders based on Stalk holdings when it began to Rain.
                                </div>
                              }
                            />
                          </div>
                        ) : (
                          supplySnapshot?.raining && (
                            <div className="pinto-xs text-pinto-green-4 flex flex-row gap-x-1">
                              (Rain)
                              <TooltipSimple
                                variant="green"
                                content={
                                  <div className="pinto-sm">Pinto recorded Rain at the start of this Season.</div>
                                }
                              />
                            </div>
                          )
                        )}
                      </div>
                    </TableCell>
                    {/**
                     * Price
                     */}
                    <TableCell className="text-right p-0">
                      {seasonPrice !== undefined ? (
                        <div className="flex flex-col items-end gap-y-0.5">
                          <div className="pinto-body leading-tight whitespace-nowrap">
                            {formatSeasonPrice(seasonPrice)}
                          </div>
                          {priceDeltaPct !== undefined && (
                            <div
                              className="pinto-sm leading-tight text-pinto-light whitespace-nowrap"
                              title={priceDeltaTitle}
                            >
                              ({formatSeasonDeltaPct(priceDeltaPct)})
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="pinto-sm text-pinto-light">—</span>
                      )}
                    </TableCell>
                    {/**
                     * New Pinto (hidden when no new Pinto supply occurred across visible seasons)
                     */}
                    {hasNewSupply && (
                      <TableCell className="text-right p-0 relative">
                        <div
                          className={`inline-flex gap-1 items-center justify-end pinto-body leading-tight whitespace-nowrap ${mints.gt(0) ? "text-pinto-green-4" : ""}`}
                        >
                          {mints.gt(0) && <span>+</span>}
                          <IconImage size={4} src={pintoIcon} />
                          <span>{formatter.noDec(totalMint)}</span>
                        </div>
                      </TableCell>
                    )}
                    {/**
                     * Flood Data
                     */}
                    {hasFloodOrRain && (
                      <TableCell className="p-0 relative">
                        {!floodBeans.eq(TokenValue.ZERO) && (
                          <div className="flex flex-row gap-x-3">
                            <Separator orientation="vertical" className="h-8 bg-pinto-green-1" />
                            <div className="flex flex-col gap-y-0.5">
                              <div className="pinto-xs text-pinto-green-4 flex flex-row items-center gap-x-1">
                                <IconImage size={3} src={pintoIcon} />
                                {formatter.noDec(floodBeans)}: Flood
                              </div>
                              <div className="pinto-xs text-pinto-green-4 flex flex-row items-center gap-x-1">
                                <IconImage size={3} src={pintoIcon} />
                                {formatter.noDec(rewardBeans)}: Rewards
                              </div>
                            </div>
                          </div>
                        )}
                      </TableCell>
                    )}
                    {/**
                     * Crop Ratio
                     */}
                    <TableCell className="text-black font-[400] text-right p-0">
                      <div className="flex flex-col items-end gap-y-0.5">
                        <div className="pinto-body leading-tight whitespace-nowrap">
                          {formatter.pct(cropRatios.get(snapshot.season)?.ratio, { minDecimals: 2, maxDecimals: 2 })}
                        </div>
                        <div className="pinto-sm leading-tight text-pinto-light whitespace-nowrap">
                          {`(${formatter.pct(cropRatios.get(snapshot.season)?.delta, {
                            showPositiveSign: true,
                            showPlusOnZero: true,
                            minDecimals: 2,
                            maxDecimals: 2,
                          })})`}
                        </div>
                      </div>
                    </TableCell>
                    {/**
                     * AutoConvert
                     */}
                    {hasAutoConvert && (
                      <TableCell className="text-right p-0">
                        {(() => {
                          const ac = autoConvertBySeason.get(snapshot.season);
                          if (ac && ac.bdvConverted > 0n) {
                            const effectiveUsd6 =
                              ac.valueUsd > 0n
                                ? ac.valueUsd
                                : seasonPrice !== undefined
                                  ? BigInt(Math.round((Number(ac.bdvConverted) / 1e6) * seasonPrice * 1e6))
                                  : 0n;
                            const hasUsd = effectiveUsd6 > 0n;
                            const priceDeltaPct = ac.priceDeltaPct;
                            const hasImpact = priceDeltaPct !== undefined;
                            return (
                              <div className="flex flex-col items-end gap-y-0.5">
                                <div className="pinto-body leading-tight text-pinto-green-4 whitespace-nowrap">
                                  {formatPdv6(ac.bdvConverted)} PDV
                                </div>
                                <div className="pinto-sm leading-tight text-pinto-light whitespace-nowrap inline-flex items-center gap-1 justify-end">
                                  {hasUsd || hasImpact ? (
                                    <>
                                      {hasUsd && <span>{formatUsd6(effectiveUsd6)}</span>}
                                      {priceDeltaPct !== undefined && (
                                        <span
                                          className={
                                            priceDeltaPct > 0.005
                                              ? "text-pinto-green-4"
                                              : priceDeltaPct < -0.005
                                                ? "text-pinto-red-2"
                                                : "text-pinto-light"
                                          }
                                        >
                                          ({formatSignedPct(priceDeltaPct)})
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    <span>Converted</span>
                                  )}
                                </div>
                              </div>
                            );
                          }
                          if (ac?.active) {
                            return (
                              <div className="flex flex-col items-end gap-y-0.5">
                                <div className="pinto-body leading-tight text-pinto-secondary whitespace-nowrap">
                                  0 PDV
                                </div>
                                <div className="pinto-sm leading-tight text-pinto-light whitespace-nowrap">Active</div>
                              </div>
                            );
                          }
                          return <span className="pinto-sm text-pinto-light">—</span>;
                        })()}
                      </TableCell>
                    )}
                    {/**
                     * Total Soil
                     */}
                    <TableCell className="text-right p-0">
                      <div className="pinto-body leading-tight whitespace-nowrap">
                        {formatter.noDec(snapshot.issuedSoil)}
                      </div>
                    </TableCell>
                    {/**
                     * Max Temperature
                     */}
                    <TableCell className="text-right p-0">
                      <div className="flex flex-col items-end gap-y-0.5">
                        <div className="pinto-body leading-tight whitespace-nowrap">
                          {formatter.pct(atSunrise ? sunrise.temperature : snapshot.temperature, {
                            minDecimals: 2,
                            maxDecimals: 2,
                          })}
                        </div>
                        <div className="pinto-sm leading-tight text-pinto-light whitespace-nowrap">
                          {`(${formatter.pct(snapshot.deltaTemperature, {
                            minDecimals: 2,
                            maxDecimals: 2,
                            showPositiveSign: true,
                            showPlusOnZero: true,
                          })})`}
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </CardContent>
    </div>
  );
};

export interface ISeasonsButton extends HTMLAttributes<HTMLButtonElement> {
  isOpen: boolean;
  togglePanel: () => void;
}

export default function SeasonsButton({ isOpen = false, togglePanel, ...props }: ISeasonsButton) {
  const { current: season, sunriseBlock } = useSunData();
  const sunrise = useSunriseTemperature(isOpen, season, sunriseBlock);
  const fieldSnapshots = useFieldSnapshots();
  const siloSnapshots = useSiloSnapshots();
  const newPintoSupplySnapshots = useSupplySnapshots();
  const evaluationParams = useDiamondEvalulationParameters();
  const isExtraSmall = useIsExtraSmall();
  const { data: autoConvert, history: autoConvertHistory } = useAutoConvertData({ includeHistory: isOpen });

  const supplyBySeason = useMemo(
    () => new Map(newPintoSupplySnapshots.data.map((s) => [s.season, s])),
    [newPintoSupplySnapshots.data],
  );
  const siloBySeason = useMemo(() => new Map(siloSnapshots.data.map((s) => [s.season, s])), [siloSnapshots.data]);

  const hasNewSupply = useMemo(
    () =>
      fieldSnapshots.data.some((snapshot) => {
        const supply = supplyBySeason.get(snapshot.season);
        const silo = siloBySeason.get(snapshot.season);
        const totalMint = supply
          ? supply.rewardBeans.add(supply.floodSiloBeans).add(supply.floodFieldBeans)
          : TokenValue.ZERO;
        const mints = silo?.deltaBeanMints ?? TokenValue.ZERO;
        return totalMint.gt(0) || mints.gt(0);
      }),
    [fieldSnapshots.data, supplyBySeason, siloBySeason],
  );

  const hasFloodOrRain = !!newPintoSupplySnapshots.data.find(
    (seasonData) => seasonData.floodFieldBeans.gt(0) || seasonData.floodSiloBeans.gt(0),
  );

  const autoConvertBySeason = useMemo(() => buildAutoConvertBySeason(autoConvertHistory), [autoConvertHistory]);

  const hasAutoConvert = useMemo(
    () => fieldSnapshots.data.some((snapshot) => autoConvertBySeason.get(snapshot.season)?.active === true),
    [fieldSnapshots.data, autoConvertBySeason],
  );

  const handleTogglePanel = () => {
    return withTracking(ANALYTICS_EVENTS.NAVIGATION.SEASONS_BUTTON_TOGGLE, togglePanel, {
      panel_state: isOpen ? "closed" : "open",
    })();
  };

  return (
    <Panel
      isOpen={isOpen}
      side="left"
      panelProps={{
        className: `${hasNewSupply || hasFloodOrRain || hasAutoConvert ? "max-w-panel-seasons w-panel-seasons" : "max-w-panel-seasons-sm w-panel-seasons-sm"} top-full mt-1`,
      }}
      screenReaderTitle="Seasons Panel"
      trigger={
        <Button
          variant="outline-secondary"
          onClick={handleTogglePanel}
          noShrink
          rounded="full"
          {...props}
          className={cn(`flex flex-row gap-0.5 sm:gap-2 ${isOpen && "border-pinto-green"}`, props.className)}
        >
          <IconImage src={sunIcon} size={6} />
          {season === 0 ? (
            <div className="hidden sm:block">
              <Skeleton className="w-14 h-6" />
            </div>
          ) : (
            <div className="hidden sm:block">Season {season}</div>
          )}
          {!isExtraSmall && <IconImage src={chevronDown} size={4} mobileSize={2.5} />}
        </Button>
      }
      toggle={handleTogglePanel}
    >
      <PanelContent
        sunrise={sunrise}
        season={season}
        fieldSnapshots={fieldSnapshots}
        siloSnapshots={siloSnapshots}
        supplySnapshots={newPintoSupplySnapshots}
        hasNewSupply={hasNewSupply}
        hasFloodOrRain={hasFloodOrRain}
        evaluationParams={evaluationParams}
        autoConvert={autoConvert}
        autoConvertBySeason={autoConvertBySeason}
        hasAutoConvert={hasAutoConvert}
        onClose={() => {
          if (isOpen) handleTogglePanel();
        }}
      />
    </Panel>
  );
}
