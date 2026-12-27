import { SeasonsTableData } from "@/state/useSeasonsData";
import useSowEventData from "@/state/useSowEventData";
import { formatter } from "@/utils/format";
import { caseIdToDescriptiveText } from "@/utils/season";
import { buildSoilSeries } from "@/utils/seasonHistory";
import { Separator } from "@radix-ui/react-separator";
import { useMemo } from "react";
import SoilDemandMultiLineChart from "./SoilDemandMultiLineChart";

interface SoilDemandChartProps {
  currentSeason: SeasonsTableData;
  previousSeason: SeasonsTableData;
  nextBlock: number;
}

export const SoilDemandChart = ({ currentSeason, nextBlock, previousSeason }: SoilDemandChartProps) => {
  const descriptiveText = caseIdToDescriptiveText(currentSeason.caseId, "soil_demand");
  // The tooltip only needs these two Seasons. The next Sunrise belongs to the next interval.
  const events = useSowEventData(previousSeason.sunriseBlock, nextBlock - 1);
  const mappedData = useMemo(
    () =>
      buildSoilSeries(
        previousSeason.sunriseBlock,
        currentSeason.sunriseBlock,
        nextBlock,
        previousSeason.issuedSoil.toNumber(),
        currentSeason.issuedSoil.toNumber(),
        events.data,
      ),
    [currentSeason, previousSeason, nextBlock, events.data],
  );
  const isChartReady = !events.isFetching && !events.isError && mappedData[0].length > 0;

  return (
    <div className="w-[350px] lg:w-[600px] bg-white">
      <span>Demand for Soil is {descriptiveText}</span>
      <div className="flex text-sm mt-2 gap-1 items-center">
        <div className="rounded-full w-3 h-3 bg-pinto-green-4" />
        <span>Season {currentSeason.season}</span>
        <span className="text-pinto-gray-4">({currentSeason.temperature}% Temp)</span>
        <span>-</span>
        <span className="text-pinto-gray-4">Amount Sown:</span>
        <span>
          {currentSeason.deltaSownBeans.toNumber().toFixed(2)}/{currentSeason.issuedSoil.toNumber().toFixed(2)}
        </span>
        <span className="text-pinto-gray-4">
          ({((currentSeason.deltaSownBeans.toNumber() / currentSeason.issuedSoil.toNumber()) * 100 || 0).toFixed(2)}
          %)
        </span>
      </div>
      <div className="flex text-sm mt-2 gap-1 items-center">
        <div className="rounded-full w-3 h-3 bg-pinto-morning-yellow-1" />
        <span>Season {previousSeason.season}</span>
        <span className="text-pinto-gray-4">({previousSeason.temperature}% Temp)</span>
        <span>-</span>
        <span className="text-pinto-gray-4">Amount Sown:</span>
        <span>
          {previousSeason.deltaSownBeans.toNumber().toFixed(2)}/{previousSeason.issuedSoil.toNumber().toFixed(2) || 0.0}
        </span>
        <span className="text-pinto-gray-4">
          ({((previousSeason.deltaSownBeans.toNumber() / previousSeason.issuedSoil.toNumber()) * 100 || 0).toFixed(2)}
          %)
        </span>
      </div>

      <div className="w-full h-[250px] rounded-md mt-2 flex justify-center items-center relative bg-transparent">
        {events.isFetching && <span>Loading Sow events…</span>}
        {events.isError && <span>Sow events unavailable</span>}
        {isChartReady && (
          <>
            <SoilDemandMultiLineChart data={mappedData} size="large" xKey="interval" valueFormatter={formatter.pct} />
            <div className="z-index-0 absolute bg-morning-light opacity-50 left-[16px] w-[50px] md:w-[90px] h-[220px] top-[7px] pointer-events-none" />
          </>
        )}
      </div>
      <Separator className="my-4" />
      <div className="flex flex-col">
        <span className="text-base">Demand for Soil</span>
        <span className="text-xl">{descriptiveText}</span>
        {[currentSeason, previousSeason].map((row, i) => (
          <span
            key={row.season}
            className={i === 0 ? "text-base mt-4 text-pinto-gray-4" : "text-base text-pinto-gray-4"}
          >
            {row.blocksToSoldOutSoil === "-"
              ? `Amount of Soil Sown in Season ${row.season}: ${row.deltaSownBeans.toNumber().toFixed(2)}`
              : `Time to zero Soil in Season ${row.season}: ${row.blocksToSoldOutSoil} after Sunrise (mm:ss)`}
          </span>
        ))}
        <span className="mt-2 text-sm text-pinto-gray-4">
          Time to zero Soil tracks when a Sow uses the last Soil. The protocol considers Soil sold out when the
          remaining Soil is at or below the lesser of 50 Soil and 10% of the initial Soil.
        </span>
      </div>
    </div>
  );
};
