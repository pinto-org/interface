// @vitest-environment jsdom

import TemperatureChart from "@/pages/field/Temperature";
import { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const points = [
  { season: 18395, timestamp: new Date("2026-12-27T02:00:00Z"), value: 52.12 },
  { season: 18396, timestamp: new Date("2026-12-27T03:00:00Z"), value: 52.125 },
];
let rows = points;
let fallback = false;
let current: readonly [{ current: number; sunriseBlock: bigint }, bigint] | undefined;
const read = vi.fn();
const draw = vi.fn();

vi.mock("@/state/useSunData", () => ({
  useSeason: () => 18396,
  useSunData: () => ({ current: 18396, sunriseBlock: 75_750_100 }),
}));
vi.mock("@/hooks/pinto/useProtocolAddress", () => ({
  useProtocolAddress: () => "0x0000000000000000000000000000000000000001",
}));
vi.mock("wagmi", async (original) => ({
  ...(await original<typeof import("wagmi")>()),
  useReadContracts: (args: unknown) => {
    read(args);
    return { data: current };
  },
}));
vi.mock("@/state/seasonal/queries/useSeasonalBeanstalkFieldCache", () => ({
  default: () => ({ data: fallback ? undefined : rows, isLoading: false, isError: fallback }),
}));
vi.mock("@/state/seasonal/queries/useSeasonalBeanstalkFieldSG", () => ({
  default: () => ({ data: fallback ? rows : undefined, isLoading: false, isError: false }),
}));
vi.mock("@/components/charts/LineChart", () => ({
  default: (props: unknown) => {
    draw(props);
    return null;
  },
}));
vi.mock("@/components/TooltipSimple", () => ({ default: () => null }));

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  rows = points;
  fallback = false;
  current = undefined;
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

function render() {
  act(() => root.render(<TemperatureChart />));
  return container.textContent;
}

it("updates the label and axis with a late verified reading without changing indexed history", () => {
  expect(render()).toContain("5,212.50%");
  current = [{ current: 18396, sunriseBlock: 75_750_100n }, 5_213_000_000n];
  expect(render()).toContain("5,213.00%");
  expect(container.textContent).toContain("Season 18396");
  const { data, yAxisMin, yAxisMax } = draw.mock.lastCall?.[0] ?? {};
  expect(data.map((p: { values: number[] }) => p.values[0])).toEqual([52.12, 52.13]);
  expect(data[1].timestamp).toEqual(points[1].timestamp);
  expect(yAxisMin).toBeLessThan(52.12);
  expect(yAxisMax).toBeGreaterThan(52.13);
  expect(yAxisMax).toBeLessThan(53);
  expect(points[1].value).toBe(52.125);
});

it("does not fetch for a lagging index or apply a result from a different Season or block", () => {
  current = [{ current: 18395, sunriseBlock: 75_750_100n }, 5_213_000_000n];
  expect(render()).toContain("5,212.50%");
  current = [{ current: 18396, sunriseBlock: 75_750_099n }, 5_213_000_000n];
  expect(render()).toContain("5,212.50%");
  rows = points.slice(0, 1);
  expect(render()).toContain("5,212.00%");
  expect(read.mock.lastCall?.[0].query.enabled).toBe(false);
});

it("accepts a verified zero from the contract when the cache falls back to the subgraph", () => {
  fallback = true;
  current = [{ current: 18396, sunriseBlock: 75_750_100n }, 0n];
  expect(render()).toContain("0.00%");
  expect(draw.mock.lastCall?.[0].data[1].values).toEqual([0]);
});
