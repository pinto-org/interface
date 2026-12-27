import { TV } from "@/classes/TokenValue";
import InlineStats, { InlineStat } from "@/components/InlineStats";
import WalletConnectionModal from "@/components/WalletConnectionModal";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import GradientCard from "@/components/ui/GradientCard";
import IconImage from "@/components/ui/IconImage";
import PageContainer from "@/components/ui/PageContainer";
import { ANALYTICS_EVENTS } from "@/constants/analytics-events";
import { PODS, SEEDS, STALK } from "@/constants/internalTokens";
import { PINTO } from "@/constants/tokens";
import useIsTablet from "@/hooks/display/useIsTablet";
import useFarmerStatus from "@/hooks/useFarmerStatus";
import { apySeasonLabel } from "@/state/siloYields";
import { usePodLine, useTemperature, useTotalSoil } from "@/state/useFieldData";
import { usePriceQuery } from "@/state/usePriceData";
import { SiloTokenYield, useAverageBDVWeightedSiloAPYs } from "@/state/useSiloAPYs";
import { useSeason } from "@/state/useSunData";
import useTokenData from "@/state/useTokenData";
import { trackClick, trackSimpleEvent, withTracking } from "@/utils/analytics";
import { formatter, numberAbbr } from "@/utils/format";
import { normalizeTV } from "@/utils/number";
import { cn } from "@/utils/utils";
import { Separator } from "@radix-ui/react-separator";
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai";
import { atomWithImmer } from "jotai-immer";
import { throttle } from "lodash";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

/// ------------ BANNERS ------------ ///

const ConnectWalletBanner = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <GradientCard variant="light" className="w-full">
        <div className="flex flex-row w-full items-center justify-between py-3 px-6 gap-4">
          <div className="pinto-h4 font-light">Connect your wallet to see your Deposits and Plots</div>
          <Button
            variant="gradient"
            size="xl"
            rounded="full"
            onClick={withTracking(ANALYTICS_EVENTS.OVERVIEW.NEWUSER_CONNECT_WALLET_CLICK, () => setIsModalOpen(true), {
              user_type: "new_user",
              source_component: "connect_wallet_banner",
              page_section: "new_user_onboarding",
            })}
          >
            Connect Wallet
          </Button>
        </div>
      </GradientCard>
      <WalletConnectionModal open={isModalOpen} onOpenChange={setIsModalOpen} />
    </>
  );
};

const UndepositedBalanceBanner = () => {
  const token = useTokenData().mainToken;
  return (
    <Card className="flex flex-row w-full rounded-full items-center justify-between border border-pinto-green-4 bg-pinto-green-1 p-6">
      <div className="pinto-h4 text-pinto-green-4">
        You have Pinto in your Wallet that isn't earning yield. Deposit your Pinto for Stalk and Seed.
      </div>
      <Button variant="gradient" size="xxl" rounded="full">
        <Link
          to={`/silo/${token.address}`}
          onClick={trackClick(ANALYTICS_EVENTS.OVERVIEW.NEWUSER_UNDEPOSITED_BANNER_DEPOSIT_CLICK, {
            user_type: "returning_user_with_undeposited_balance",
            source_component: "undeposited_balance_banner",
            destination_page: "silo_token",
            has_undeposited_balance: true,
            page_section: "new_user_onboarding",
          })}
        >
          <span className="px-11">Deposit</span>
        </Link>
      </Button>
    </Card>
  );
};

/// ------------ TOGGLE ------------ ///

type Selected = "silo" | "field";
const targetIds = ["silo-info", "field-info"];

const selectedAtom = atom<Selected | undefined>(undefined);

const NewUserView = () => {
  const setSelected = useSetAtom(selectedAtom);
  const containerRef = useRef<HTMLDivElement>(null);
  const farmerStatus = useFarmerStatus();
  const price = usePriceQuery();

  const { data: avgSiloYields } = useAverageBDVWeightedSiloAPYs();

  useEffect(() => {
    if (!price.data?.price) return;
    const p = TV.fromBlockchain(price.data?.price ?? 0n, 6);
    setSelected(p.gt(1) ? "silo" : "field");
  }, [price.data?.price, setSelected]);

  return (
    <div ref={containerRef} className="relative">
      <PageContainer variant="full" className="w-full">
        <div className="hidden sm:block">
          {!farmerStatus.address ? (
            <ConnectWalletBanner />
          ) : farmerStatus.hasUndepositedBalance ? (
            <UndepositedBalanceBanner />
          ) : null}
        </div>
        <div className="flex flex-col w-full items-center pt-8">
          <div className={"w-full max-w-[1346px]"}>
            <div className="flex flex-col items-center w-full max-w-[1340px]">
              <div className="hidden sm:block">
                <PegToggle containerRef={containerRef} />
              </div>
              <div className="mt-[0px] flex flex-col gap-12 w-full justify-between sm:flex-row sm:mt-[232px]">
                <SiloInfo containerRef={containerRef} avgSiloYields={avgSiloYields} />
                <FieldInfo containerRef={containerRef} />
              </div>
            </div>
          </div>
        </div>
      </PageContainer>
      <div className="hidden sm:block">
        <SVGOverlay targetIds={targetIds} sourceId="peg-state" />
      </div>
    </div>
  );
};

export default NewUserView;

const InlineFlex = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1">{children}</span>
);

const FlowCard = ({
  children,
  textColor = "green4",
}: { children: React.ReactNode; textColor?: "green4" | "primary" }) => {
  return (
    <div
      className={`pinto-body-light bg-white/100 border-pinto-gray-2 ${textColor === "green4" ? "text-pinto-green-4" : "text-pinto-primary"} border px-3 py-2 inline-flex items-center gap-1 rounded-xl flex-wrap`}
    >
      {children}
    </div>
  );
};

const PintoIcon = () => <IconImage size={6} src={PINTO.logoURI} />;

/**
 * Kind of hacky method, but no other way to get the text to wrap along w/ the icon
 * without the spacing being weird.
 */
const flowCards: {
  [key in Selected]: {
    upper?: JSX.Element;
    silo: JSX.Element;
    field: JSX.Element;
  };
} = {
  silo: {
    upper: (
      <FlowCard>
        <InlineFlex>
          New <PintoIcon />
        </InlineFlex>
        <span>Pinto</span> <span>is</span> <span>minted</span>{" "}
      </FlowCard>
    ),
    silo: (
      <FlowCard>
        <InlineFlex>
          <PintoIcon /> 48.5%
        </InlineFlex>{" "}
        <span>of</span> <span>new</span> <span>Pinto</span> <span>is</span> <span>distributed</span> <span>based</span>{" "}
        <span>on</span> <span>Stalk</span>
      </FlowCard>
    ),
    field: (
      <FlowCard>
        <InlineFlex>
          <PintoIcon /> 48.5%
        </InlineFlex>{" "}
        <span>of</span> <span>new</span> <span>Pinto</span> <span>makes</span> <span>Pods</span> <span>at</span>{" "}
        <span>the</span> <span>front</span> <span>of</span> <span>the</span> <span>Line</span> <span>redeemable</span>
      </FlowCard>
    ),
  },
  field: {
    silo: (
      <FlowCard textColor="primary">
        <InlineFlex>
          <PintoIcon /> Depositors
        </InlineFlex>{" "}
        <span>can</span> <span>Convert</span> <span>LP</span> <span>into</span> <span>Pinto</span> <span>to</span>{" "}
        <span>buy</span> <span>at</span> <span>a</span> <span>lower</span> <span>price</span>
      </FlowCard>
    ),
    field: (
      <FlowCard textColor="primary">
        <InlineFlex>
          <IconImage size={6} src={PODS.logoURI} /> Temperature
        </InlineFlex>{" "}
        <span>(interest rate)</span> <span>for</span> <span>lending</span> <span>increases</span>
      </FlowCard>
    ),
  },
} as const;

interface IContainerRef {
  containerRef: React.RefObject<HTMLDivElement>;
}

const info = [
  {
    id: "silo",
    text: "Greater than $1.00",
  },
  {
    id: "field",
    text: "Less than $1.00",
  },
] as const;

const PegToggle = ({ containerRef }: IContainerRef) => {
  const ref = useRef<HTMLDivElement>(null);
  useSetComponentPosition(ref, "peg-state", containerRef);

  const [selected, setSelected] = useAtom(selectedAtom);
  const price = usePriceQuery();

  const handleToggleClick = useCallback(
    (newSelection: Selected) => {
      const currentPrice = price.data?.price ? TV.fromBlockchain(price.data.price, 6) : null;
      const isPriceAbovePeg = currentPrice ? currentPrice.gt(1) : null;

      trackSimpleEvent(ANALYTICS_EVENTS.OVERVIEW.NEWUSER_PEG_TOGGLE_CLICK, {
        previous_selection: selected,
        new_selection: newSelection,
        price_above_peg: isPriceAbovePeg,
        current_price_usd: currentPrice?.toNumber(),
        user_type: "new_user",
        source_component: "peg_toggle",
        page_section: "educational_flow",
      });

      setSelected(newSelection);
    },
    [selected, price.data?.price, setSelected],
  );

  return (
    <div className="relative flex flex-col">
      <div className="flex flex-col justify-center p-4 gap-4">
        <div className="pinto-body-light self-center">Pinto adjusts incentives depending on token price:</div>
        <div className="flex flex-row w-fit items-center">
          {info.map((text, index) => {
            return (
              <React.Fragment key={`${text.text}-${index}`}>
                <div
                  className={cn(
                    "flex flex-row items-center px-4 py-2 w-[235px] justify-center cursor-pointer",
                    selected === text.id ? "bg-pinto-green-1" : "bg-pinto-gray-1",
                    index === 0 ? "rounded-l-full" : "rounded-r-full",
                    selected === text.id ? "border border-pinto-green-4" : "border border-pinto-gray-2",
                    index === 0 ? "border-r-0" : "border-l-0",
                  )}
                  onClick={() => handleToggleClick(text.id)}
                >
                  <div className="pinto-body-light text-pinto-green-3 inline-flex items-center gap-1">
                    <IconImage size={6} nudge={0} src={PINTO.logoURI} />
                    <span>{text.text}</span>
                  </div>
                </div>
                {index < info.length - 1 && (
                  <Separator
                    orientation="vertical"
                    className={cn("bg-pinto-gray-2 w-[1px] h-[2.65rem]", selected && "bg-pinto-green-4")}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
      <div ref={ref} />
      {selected && flowCards[selected]?.upper && (
        <div className="absolute self-center bottom-[-3.85rem] z-40 hidden sm:block">{flowCards[selected].upper}</div>
      )}
    </div>
  );
};

type SiloInfoProps = IContainerRef & {
  avgSiloYields: SiloTokenYield | undefined;
};

const SiloInfo = ({ containerRef, avgSiloYields }: SiloInfoProps) => {
  const ref = useRef<HTMLDivElement>(null);
  useSetComponentPosition(ref, "silo-info", containerRef);
  const selected = useAtomValue(selectedAtom);
  const currentSeason = useSeason();
  const season = avgSiloYields?.season ?? currentSeason;
  const price = usePriceQuery();
  const isTablet = useIsTablet();

  const ema2160 = avgSiloYields?.ema2160 ?? 0;
  const ema720 = avgSiloYields?.ema720 ?? 0;
  const ema168 = avgSiloYields?.ema168 ?? 0;
  const ema24 = avgSiloYields?.ema24 ?? 0;

  const stats: InlineStat[] = [
    {
      label: "24H:",
      value: ema24 ? formatter.pct(ema24 * 100) : "-",
      rawValue: ema24,
      notApplicable: season < 24,
    },
    {
      label: "7D:",
      value: ema168 ? formatter.pct(ema168 * 100) : "-",
      rawValue: ema168,
      notApplicable: season < 168,
    },
    {
      label: "30D:",
      value: ema720 ? formatter.pct(ema720 * 100) : "-",
      rawValue: ema720,
      notApplicable: season < 720,
    },
    {
      label: "90D:",
      value: ema2160 ? formatter.pct(ema2160 * 100) : "-",
      rawValue: ema2160,
      notApplicable: season < 720,
    },
  ];

  const has24h = Number(ema24) > 0;
  const currentPrice = price.data?.price ? TV.fromBlockchain(price.data.price, 6) : null;
  const isPriceAbovePeg = currentPrice ? currentPrice.gt(1) : null;

  // Create yield range for privacy
  const getYieldRange = (apy: number) => {
    if (apy === 0) return "none";
    if (apy < 0.05) return "low"; // < 5%
    if (apy < 0.15) return "medium"; // 5-15%
    return "high"; // > 15%
  };

  return (
    <div className="relative flex flex-col items-center w-full">
      <div ref={ref} className="absolute top-[-28px]" />
      <Card className="flex flex-col w-full max-w-[600px] min-w-[300px] p-4 sm:p-6 gap-4 sm:gap-8 h-full justify-between">
        <div className="flex flex-col w-full gap-1">
          <div className="pinto-body-bold sm:pinto-h3 sm:text-[2rem]">Silo</div>
          <div className="pinto-sm-light sm:text-[1.25rem] text-pinto-light inline-flex items-center gap-1 flex-wrap">
            Deposit in the Silo for{" "}
            <InlineFlex>
              <IconImage size={6} src={STALK.logoURI} /> Stalk
            </InlineFlex>{" "}
            and{" "}
            <InlineFlex>
              <IconImage size={6} src={SEEDS.logoURI} /> Seeds.
            </InlineFlex>
          </div>
        </div>
        <Separator className="bg-pinto-gray-2 h-[1px]" />
        <div className="pinto-sm text-pinto-light">
          Stalk entitles the holder to yield. Seed grows Stalk every hour.
        </div>
        <div className="flex flex-col gap-1">
          <InlineStats title="Variable APY:" stats={stats} mode={"apy"} styleAsRow={!has24h} />
          {avgSiloYields && (
            <span className="pinto-sm text-pinto-light">{apySeasonLabel(avgSiloYields.season, currentSeason)}</span>
          )}
        </div>
        <Button asChild size="xxl" rounded="full" width="full">
          <Link
            to={`/silo`}
            className="text-[1rem] sm:text-[1.5rem]"
            onClick={trackClick(ANALYTICS_EVENTS.OVERVIEW.NEWUSER_SILO_INFO_DEPOSIT_CLICK, {
              user_type: "new_user",
              source_component: "silo_info_card",
              destination_page: "silo",
              page_section: "feature_education",
              selected_peg_state: selected,
              price_above_peg: isPriceAbovePeg,
              has_24h_apy_data: has24h,
              apy_24h_range: getYieldRange(ema24),
              apy_7d_range: getYieldRange(ema168),
              apy_30d_range: getYieldRange(ema720),
              current_season: season,
              recommended_by_price: isPriceAbovePeg === true,
            })}
          >
            Deposit in the Silo
          </Link>
        </Button>
      </Card>
      {selected && (
        <div className="absolute self-center top-[-120px] z-40 hidden sm:block">{flowCards[selected].silo}</div>
      )}
    </div>
  );
};

const FieldInfo = ({ containerRef }: IContainerRef) => {
  const ref = useRef<HTMLDivElement>(null);
  useSetComponentPosition(ref, "field-info", containerRef);
  const selected = useAtomValue(selectedAtom);
  const isTablet = useIsTablet();
  const price = usePriceQuery();

  const temperature = useTemperature();
  const soil = useTotalSoil().totalSoil;
  const podline = usePodLine();

  const stats = [
    {
      label: isTablet ? "Temp" : "Max Temperature",
      tooltip: "The current interest rate for Sowing Pinto.",
      value: formatter.pct(temperature.max),
    },
    {
      label: "Soil",
      tooltip: "The number of Pinto that the protocol is willing to borrow.",
      value: formatter.noDec(normalizeTV(soil)),
    },
    {
      label: "Pod Line",
      tooltip: "The First In, First Out (FIFO) queue of Pods that are not yet redeemable.",
      value: numberAbbr(podline.toNumber()),
    },
  ];

  const currentPrice = price.data?.price ? TV.fromBlockchain(price.data.price, 6) : null;
  const isPriceAbovePeg = currentPrice ? currentPrice.gt(1) : null;
  const hasSoil = soil.gt(0);

  // Create ranges for privacy
  const getSoilRange = (soilAmount: TV) => {
    const soilNum = soilAmount.toNumber();
    if (soilNum === 0) return "none";
    if (soilNum < 1000) return "low"; // < 1k
    if (soilNum < 10000) return "medium"; // 1k-10k
    return "high"; // > 10k
  };

  const getPodLineRange = (podlineAmount: TV) => {
    const podlineNum = podlineAmount.toNumber();
    if (podlineNum === 0) return "none";
    if (podlineNum < 100000) return "low"; // < 100k
    if (podlineNum < 1000000) return "medium"; // 100k-1M
    return "high"; // > 1M
  };

  const getTemperatureRange = (temp: number) => {
    if (temp === 0) return "none";
    if (temp < 50) return "low"; // < 50%
    if (temp < 200) return "medium"; // 50-200%
    return "high"; // > 200%
  };

  return (
    <div className="relative flex flex-col items-center w-full">
      <div ref={ref} className="absolute top-[-28px]" />
      <Card className="flex flex-col w-full max-w-[600px] min-w-[300px] p-4 sm:p-6 gap-4 sm:gap-8 h-full justify-between">
        <div className="flex flex-col w-full gap-1">
          <div className="pinto-body-bold sm:pinto-h3 sm:text-[2rem]">Field</div>
          <div className="pinto-sm-light text-pinto-light sm:text-[1.25rem] inline-flex items-center gap-1 flex-wrap">
            Lend for{" "}
            <InlineFlex>
              <IconImage size={6} src={PODS.logoURI} /> Pods,
            </InlineFlex>{" "}
            the <span>Pinto</span> debt asset.
          </div>
        </div>

        <Separator className="bg-pinto-gray-2 h-[1px]" />
        <div className="pinto-sm text-pinto-light">Pods become redeemable for one Pinto each.</div>
        <InlineStats title="Field Conditions:" stats={stats} />
        <Button asChild size="xxl" rounded="full" width="full" className="self-end">
          <Link
            to={`/field`}
            className="text-[1rem] sm:text-[1.5rem]"
            onClick={trackClick(ANALYTICS_EVENTS.OVERVIEW.NEWUSER_FIELD_INFO_SOW_CLICK, {
              user_type: "new_user",
              source_component: "field_info_card",
              destination_page: "field",
              page_section: "feature_education",
              selected_peg_state: selected,
              price_above_peg: isPriceAbovePeg,
              has_soil: hasSoil,
              soil_range: getSoilRange(soil),
              pod_line_range: getPodLineRange(podline),
              temperature_range: getTemperatureRange(temperature.max.mul(100).toNumber()),
              temperature_percent: temperature.max.mul(100).toNumber(),
              is_mobile: isTablet,
              recommended_by_price: isPriceAbovePeg === false,
            })}
          >
            Sow in the Field
          </Link>
        </Button>
      </Card>
      {selected && flowCards[selected]?.field ? (
        <div className="absolute top-[-120px] self-center z-40 hidden sm:block">{flowCards[selected].field}</div>
      ) : null}
    </div>
  );
};

interface Position {
  x: number;
  y: number;
}
const portalPositionsAtom = atomWithImmer<{
  [key: string]: Position;
}>({});
function useSetComponentPosition(
  ref: React.RefObject<HTMLElement>,
  key: string,
  containerRef: React.RefObject<HTMLDivElement>,
) {
  const setPositions = useSetAtom(portalPositionsAtom);

  const update = useCallback(() => {
    if (ref.current && containerRef.current) {
      const rect = ref.current.getBoundingClientRect();
      const containerRect = containerRef.current.getBoundingClientRect();
      setPositions((draft) => {
        draft[key] = {
          x: rect.left + rect.width / 2 - containerRect.left,
          y: rect.top + rect.height / 2 - containerRect.top,
        };
      });
    }
  }, [containerRef.current, ref.current, setPositions, key]);

  const updatePosition = useMemo(() => throttle(update, 25), [update]);

  useEffect(() => {
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition);
    };
  }, [updatePosition]);
}

interface SVGOverlayProps {
  targetIds: string[];
  sourceId: string;
  verticalLineHeight?: number;
}

const SVGOverlay: React.FC<SVGOverlayProps> = ({ targetIds, sourceId, verticalLineHeight }) => {
  const [positions] = useAtom(portalPositionsAtom);

  const sourcePos = positions[sourceId];
  if (!sourcePos) return null;

  const splitY = sourcePos.y + (verticalLineHeight || sourcePos.y / 6);

  return (
    <svg
      className="pointer-events-none absolute top-0 left-0 w-full h-full"
      style={{
        zIndex: 30,
      }}
    >
      <defs>
        <marker id="arrowhead" markerWidth="9" markerHeight="9" refX="4.5" refY="1.5">
          <polyline
            points="0.75 1.5, 4.5 6, 8.25 1.5"
            fill="none"
            stroke="#387F5C"
            strokeWidth="1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </marker>
      </defs>
      <path
        key="source-line"
        d={`M ${sourcePos.x},${sourcePos.y} V ${splitY}`}
        stroke="#387F5C"
        strokeWidth="2"
        strokeDasharray="2,2"
        fill="none"
      />
      {targetIds.map((targetId, index) => {
        const targetPos = positions[targetId];
        if (targetPos) {
          const pathData = `M ${sourcePos.x},${splitY} H ${targetPos.x} V ${targetPos.y}`;
          return (
            <path
              key={`target-line-${targetId}-${index.toString()}`}
              d={pathData}
              stroke="#387F5C"
              strokeWidth="2"
              strokeDasharray="2,2"
              fill="none"
              markerEnd="url(#arrowhead)" // Arrow pointing to the target
            />
          );
        }
        return null;
      })}
    </svg>
  );
};
