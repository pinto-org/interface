import { estimateBaseBlockTimestampMs } from "@/constants/blocks";
import type { BeanAdvancedChartQuery } from "@/generated/gql/pinto/graphql";
import type { SowEvent } from "@/state/useSowEventData";

type TokenSnapshot = BeanAdvancedChartQuery["seasons"][number]["beanHourlySnapshot"];

export function indexTokenSeasons<T extends { season: Pick<TokenSnapshot["season"], "season"> }>(
  rows: { beanHourlySnapshot: T }[],
) {
  return new Map(rows.map(({ beanHourlySnapshot: row }) => [row.season.season, row]));
}

export function soilElapsedMs(sunrise: number, blocks: number) {
  return estimateBaseBlockTimestampMs(sunrise + blocks, sunrise, 0);
}

// Both lines share two-second samples, including Seasons with different block times.
export function buildSoilSeries(
  previous: number,
  current: number,
  next: number,
  previousSoil: number,
  currentSoil: number,
  events: { blockNumber: bigint; args: Pick<SowEvent["args"], "beans"> }[],
) {
  type Point = { values: number[] | null[]; interval: string };
  const lines: Record<number, Point[]> = { 0: [], 1: [] };
  if (!(previous > 0 && previous < current && current < next)) return lines;
  const totals = [new Map<number, number>(), new Map<number, number>()];
  const step = 2000;
  for (const event of events) {
    const block = Number(event.blockNumber);
    if (block < previous || block >= next) continue;
    const idx = block < current ? 0 : 1;
    const start = idx === 0 ? previous : current;
    const interval = Math.ceil(soilElapsedMs(start, block - start) / step);
    totals[idx].set(interval, (totals[idx].get(interval) ?? 0) + Number(event.args.beans) / 1e6);
  }
  const end = [
    Math.ceil(soilElapsedMs(previous, current - previous - 1) / step),
    Math.ceil(soilElapsedMs(current, next - current - 1) / step),
  ];
  const soil = [previousSoil, currentSoil];
  const cumulative = [0, 0];
  const last = Math.max(...end);
  for (let i = 0; i <= last; i++) {
    const seconds = (i * step) / 1000;
    const minutes = String(Math.floor(seconds / 60) % 60).padStart(2, "0");
    const interval = `${seconds < 3600 ? "XX" : "XY"}:${minutes}:${String(seconds % 60).padStart(2, "0")}`;
    for (let idx = 0; idx < 2; idx++) {
      cumulative[idx] += totals[idx].get(i) ?? 0;
      const available = i <= end[idx] && soil[idx] > 0;
      lines[idx].push({ interval, values: available ? [(cumulative[idx] / soil[idx]) * 100] : [null] });
    }
  }
  return lines;
}
