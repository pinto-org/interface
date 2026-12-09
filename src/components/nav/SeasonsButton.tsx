import chevronDown from "@/assets/misc/ChevronDown.svg";
import sunIcon from "@/assets/protocol/Sun.png";
import pintoIcon from "@/assets/tokens/PINTO.png";
import { TokenValue } from "@/classes/TokenValue";
import Panel from "@/components/ui/Panel";
import { ANALYTICS_EVENTS } from "@/constants/analytics-events";
import useIsExtraSmall from "@/hooks/display/useIsExtraSmall";
import useSafeTokenValue from "@/hooks/useSafeTokenValue";
import { useAutoConvertData } from "@/state/useAutoConvertData";
import { useDiamondEvalulationParameters } from "@/state/useDiamondEvaluationParameters";
import useFieldSnapshots from "@/state/useFieldSnapshots";
import { useSeedGauge } from "@/state/useSeedGauge";
import useSiloSnapshots from "@/state/useSiloSnapshots";
import { useSeason } from "@/state/useSunData";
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
      pintoPriceUsd:
        row.pintoPriceUsd && row.pintoPriceUsd > 0n ? row.pintoPriceUsd : existing.pintoPriceUsd,
      postConvertPriceWad:
        row.postConvertPriceWad && row.postConvertPriceWad > 0n
          ? row.postConvertPriceWad
          : existing.postConvertPriceWad,
      active: existing.active || isRowActive,
    });
  }
  return bySeason;
}

interface SeasonsButtonPanel {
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

  const supplyBySeason = useMemo(
    () => new Map(supplySnapshots.data.map((s) => [s.season, s])),
    [supplySnapshots.data],
  );
  const siloBySeason = useMemo(
    () => new Map(siloSnapshots.data.map((s) => [s.season, s])),
    [siloSnapshots.data],
  );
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
      return ratios;
    }

    const orderedSnapshots = [...siloSnapshots.data].reverse();
    const orderedFieldSnapshots = [...fieldSnapshots.data].reverse();

    orderedSnapshots.forEach((snapshot, i) => {
      const seasonalParams = getEvaluationParametersWithSeason(snapshot.season);
      const max = TokenValue.fromBigInt(seasonalParams.maxBeanMaxLpGpPerBdvRatio, 18);
      const _min = TokenValue.fromBigInt(seasonalParams.minBeanMaxLpGpPerBdvRatio, 18);
      const _minRain = TokenValue.fromBigInt(seasonalParams.rainingMinBeanMaxLpGpPerBdvRatio, 18);

      const twaDeltaPBeans = supplyBySeason.get(snapshot.season)?.rewardBeans ?? TokenValue.ZERO;
      const isRaining = twaDeltaPBeans.gt(0) && orderedFieldSnapshots[i]?.podRate.lt(5);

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

    return [...ratios].reverse();
  }, [siloSnapshots.data, supplyBySeason, fieldSnapshots.data]);

  const optionalColumnCount = (hasNewSupply ? 1 : 0) + (hasFloodOrRain ? 1 : 0) + (hasAutoConvert ? 1 : 0);
  const tableMinWidthClass =
    optionalColumnCount >= 2
      ? "w-[max(960px,calc(100vw-48px))]"
      : optionalColumnCount === 1
        ? "w-[max(840px,calc(100vw-48px))]"
        : "w-[max(680px,calc(100vw-48px))]";

  return (
    <div className="grid grid-rows-[auto_1fr]" style={{ height: `calc(100vh - ${renderAnnouncement ? 7.5 : 5}rem)` }}>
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
            className={`border-separate border-spacing-x-3 border-spacing-y-8 -mt-8 ${tableMinWidthClass} sm:w-full`}
          >
            <TableHeader className="[&_tr]:border-0 bg-transparent">
              <TableRow className="border-0 bg-transparent">
                <TableHead className={cn("w-[9%] p-0", smTextStyles)}>Season</TableHead>
                <TableHead className={cn("text-right w-[18%] p-0", smTextStyles)}>Price</TableHead>
                {hasNewSupply && (
                  <TableHead className={cn("text-right w-[13%] p-0", smTextStyles)}>Pinto Supply</TableHead>
                )}
                {hasFloodOrRain && <TableHead className={cn("text-left w-[14%] p-0")}> </TableHead>}
                <TableHead className={cn("text-right w-[17%] p-0", smTextStyles)}>Silo Adjustments</TableHead>
                {hasAutoConvert && (
                  <TableHead className={cn("text-right w-[17%] p-0", smTextStyles)}>AutoConvert</TableHead>
                )}
                <TableHead className={cn("text-right w-[28%] p-0", smTextStyles)} colSpan={2}>
                  Field Adjustments
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {fieldSnapshots.data?.map((snapshot, i) => {
                const supplySnapshot = supplyBySeason.get(snapshot.season) ?? supplySnapshots.data[i];
                const siloSnapshot = siloBySeason.get(snapshot.season) ?? siloSnapshots.data[i];
                const mints = siloSnapshot?.deltaBeanMints ?? TokenValue.ZERO;
                const totalMint =
                  supplySnapshot?.rewardBeans.add(
                    supplySnapshot.floodSiloBeans.add(supplySnapshot.floodFieldBeans),
                  ) ?? TokenValue.ZERO;

                const floodBeans =
                  supplySnapshot?.floodSiloBeans.add(supplySnapshot.floodFieldBeans) ??
                  TokenValue.ZERO;
                const twaDeltaPBeans = supplySnapshot?.rewardBeans ?? TokenValue.ZERO;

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
                          twaDeltaPBeans.gt(0) &&
                          snapshot.podRate.lt(5) && (
                            <div className="pinto-xs text-pinto-green-4 flex flex-row gap-x-1">
                              (Rain)
                              <TooltipSimple
                                variant="green"
                                content={
                                  <div className="pinto-sm">
                                    At the beginning of a Season where TWAΔP {">"} 0 and Pod Rate {"<"} 3%, it is
                                    Raining.
                                  </div>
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
                          <div className="pinto-sm inline-flex gap-1.5 justify-end whitespace-nowrap">
                            <span>{formatSeasonPrice(seasonPrice)}</span>
                            {priceDeltaPct !== undefined && (
                              <span className="text-pinto-light" title={priceDeltaTitle}>
                                ({formatSeasonDeltaPct(priceDeltaPct)})
                              </span>
                            )}
                          </div>
                          <div className="pinto-xs text-pinto-light whitespace-nowrap">Pinto Price</div>
                        </div>
                      ) : (
                        <span className="pinto-sm text-pinto-light">—</span>
                      )}
                    </TableCell>
                    {/**
                     * Pinto Supply (hidden when no new Pinto supply occurred across visible seasons)
                     */}
                    {hasNewSupply && (
                      <TableCell className="p-0 relative">
                        <div className="flex flex-col items-end gap-y-0.5">
                          <div
                            className={`inline-flex gap-1 items-center pinto-sm ${mints.gt(0) ? "text-pinto-green-4" : ""}`}
                          >
                            {mints.gt(0) && <span>+</span>}
                            <IconImage size={4} src={pintoIcon} />
                            <span>{formatter.noDec(totalMint)}</span>
                          </div>
                          <div className="pinto-xs text-pinto-light">New Pinto</div>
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
                                {formatter.noDec(twaDeltaPBeans)}: TWAΔP
                              </div>
                            </div>
                          </div>
                        )}
                      </TableCell>
                    )}
                    {/**
                     * Silo Adjustments
                     */}
                    <TableCell className="text-black font-[400] text-[1rem] text-right p-0">
                      <div className="flex flex-col items-end gap-y-0.5">
                        <div className="pinto-sm inline-flex gap-2 justify-end">
                          {formatter.pct(cropRatios?.[i]?.ratio, { minDecimals: 2, maxDecimals: 2 })}
                          <span className="text-pinto-gray-4">
                            {`(${formatter.pct(cropRatios?.[i]?.delta, {
                              showPositiveSign: true,
                              showPlusOnZero: true,
                              minDecimals: 2,
                              maxDecimals: 2,
                            })})`}
                          </span>
                        </div>
                        <div className="pinto-xs text-pinto-light inline-flex gap-0.5 items-center justify-end">
                          Crop Ratio
                          <TooltipSimple
                            variant="gray"
                            content={
                              <div>
                                The Crop Ratio represents the comparative Seed reward between Pinto and the LP token
                                with the most Seeds. <br /> For example, if the Crop Ratio is 50%, the Seed reward for
                                Pinto is half the reward of the LP token with the most <br /> Seeds. The Crop Ratio can
                                vary between{" "}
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
                            const hasImpact = ac.priceDeltaPct !== undefined;
                            return (
                              <div className="flex flex-col items-end gap-y-0.5">
                                <div className="pinto-sm text-pinto-green-4 whitespace-nowrap">
                                  {formatPdv6(ac.bdvConverted)} PDV
                                </div>
                                <div className="pinto-xs text-pinto-light whitespace-nowrap inline-flex items-center gap-1 justify-end">
                                  {hasUsd || hasImpact ? (
                                    <>
                                      {hasUsd && <span>{formatUsd6(effectiveUsd6)}</span>}
                                      {hasImpact && (
                                        <span
                                          className={
                                            ac.priceDeltaPct! > 0.005
                                              ? "text-pinto-green-4"
                                              : ac.priceDeltaPct! < -0.005
                                                ? "text-pinto-red-2"
                                                : "text-pinto-light"
                                          }
                                        >
                                          ({formatSignedPct(ac.priceDeltaPct!)})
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
                                <div className="pinto-sm text-pinto-secondary whitespace-nowrap">0 PDV</div>
                                <div className="pinto-xs text-pinto-light whitespace-nowrap">Active</div>
                              </div>
                            );
                          }
                          return <span className="pinto-sm text-pinto-light">—</span>;
                        })()}
                      </TableCell>
                    )}
                    {/* field adjustments */}
                    <TableCell className={cn("text-right p-0", smTextStyles)}>
                      <div className="flex flex-row gap-2 sm:gap-2 justify-end">
                        <div className="flex flex-col w-[30%] gap-y-0.5">
                          <div className="pinto-sm flex justify-end">{formatter.noDec(snapshot.issuedSoil)}</div>
                          <span className="inline-flex gap-0.5 items-center justify-end">
                            <span className="pinto-xs text-pinto-light">Total Soil</span>
                            <TooltipSimple
                              variant="gray"
                              content={
                                <>
                                  <div className="pinto-sm text-left">
                                    Soil is the total number of Pinto that can be lent (Sown).
                                  </div>
                                  <div className="pinto-sm text-left text-pinto-light">
                                    When the Pinto price is less than $1, the amount of Soil issued is roughly equal to
                                    the amount of excess Pinto.
                                  </div>
                                </>
                              }
                            />
                          </span>
                        </div>
                        <div className="flex flex-col w-[50%] gap-y-0.5 ml-4 sm:ml-2">
                          <span className="inline-flex gap-2 justify-end">
                            <div className="pinto-sm flex justify-end">
                              {formatter.pct(snapshot.temperature, {
                                minDecimals: 2,
                                maxDecimals: 2,
                              })}
                            </div>
                            <div className="pinto-sm text-pinto-light">
                              {`(${formatter.pct(snapshot.deltaTemperature, {
                                minDecimals: 2,
                                maxDecimals: 2,
                                showPositiveSign: true,
                                showPlusOnZero: true,
                              })})`}
                            </div>
                          </span>
                          <div className="pinto-xs text-pinto-light inline-flex gap-0.5 items-center justify-end">
                            Max Temperature
                            <TooltipSimple
                              variant="gray"
                              content={
                                <>
                                  <div className="pinto-sm text-left">
                                    Temperature is the interest rate for lending (Sowing) Pinto .
                                  </div>
                                  <div className="pinto-sm text-pinto-light text-left">
                                    Sown Pinto are burned, reducing the Pinto supply.
                                  </div>
                                </>
                              }
                            />
                          </div>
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
  const season = useSeason();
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
  const siloBySeason = useMemo(
    () => new Map(siloSnapshots.data.map((s) => [s.season, s])),
    [siloSnapshots.data],
  );

  const hasNewSupply = useMemo(
    () =>
      fieldSnapshots.data.some((snapshot, i) => {
        const supply = supplyBySeason.get(snapshot.season) ?? newPintoSupplySnapshots.data[i];
        const silo = siloBySeason.get(snapshot.season) ?? siloSnapshots.data[i];
        const totalMint = supply
          ? supply.rewardBeans.add(supply.floodSiloBeans).add(supply.floodFieldBeans)
          : TokenValue.ZERO;
        const mints = silo?.deltaBeanMints ?? TokenValue.ZERO;
        return totalMint.gt(0) || mints.gt(0);
      }),
    [fieldSnapshots.data, supplyBySeason, newPintoSupplySnapshots.data, siloBySeason, siloSnapshots.data],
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
        className: `${hasNewSupply || hasFloodOrRain || hasAutoConvert ? "max-w-panel-seasons w-panel-seasons" : "max-w-panel-seasons-sm w-panel-seasons-sm"} mt-4`,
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
