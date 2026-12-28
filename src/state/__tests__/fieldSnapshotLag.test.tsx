// @vitest-environment jsdom
import useFieldCache from "@/state/seasonal/queries/useSeasonalBeanstalkFieldCache";
import useFieldSG from "@/state/seasonal/queries/useSeasonalBeanstalkFieldSG";
import useFieldSnapshots from "@/state/useFieldSnapshots";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const request = vi.hoisted(() => vi.fn());
vi.mock("graphql-request", async (original) => ({
  ...(await original<typeof import("graphql-request")>()),
  default: request,
}));
vi.mock("wagmi", () => ({ useChainId: () => 8453 }));
vi.mock("@/state/useTokenData", () => ({ default: () => ({ mainToken: { decimals: 6 } }) }));
vi.mock("@/state/useSunData", () => ({ useSeason: () => 18396, useSunData: () => ({ current: 18396 }) }));

const rates = { podRate: "0", deltaPodRate: "0", realRateOfReturn: "0", deltaRealRateOfReturn: "0" };
const previous = { ...rates, id: "a", season: 18395, temperature: 5212, createdAt: "1798336800" };
const latest = { ...rates, id: "b", season: 18396, temperature: 5212.5, createdAt: "1798340400" };
let synced = false;
const convert = (row: { season: number; temperature: unknown }, timestamp: Date) => ({
  season: row.season,
  value: Number(row.temperature) / 100,
  timestamp,
});
const Cache = () => (
  <span>
    {useFieldCache(18395, 18396, convert)
      .data?.map((row) => row.season)
      .join(",")}
  </span>
);
const Subgraph = () => (
  <span>
    {useFieldSG(18395, 18396, convert)
      .data?.map((row) => row.season)
      .join(",")}
  </span>
);
const Menu = () => (
  <span>
    {useFieldSnapshots(true)
      .data.map((row) => row.season)
      .join(",")}
  </span>
);
const client = new QueryClient();
const container = document.createElement("div");
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  root = createRoot(container);
  synced = false;
  request.mockReset().mockImplementation(async (_url, _document, variables) => {
    const current = variables.from === 18396 || variables.where?.includes("season_gte: 18396");
    const history = variables.first === 48 ? [latest, previous] : [previous, latest];
    const rows = current ? (synced ? [latest] : []) : synced ? history : [previous];
    return { fieldHourlySnapshots: rows };
  });
});
afterEach(() => {
  act(() => root.unmount());
  client.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([
  ["cache", Cache],
  ["subgraph", Subgraph],
  ["menu", Menu],
] as const)("keeps the prior Season while the %s catches up, then stops polling", async (kind, View) => {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <View />
      </QueryClientProvider>,
    ),
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20);
  });
  expect(container.textContent).toBe("18395");
  synced = true;
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60_100);
  });
  expect(container.textContent).toBe(kind === "menu" ? "18396,18395" : "18395,18396");
  const count = request.mock.calls.length;
  expect(count).toBe(kind === "menu" ? 2 : 3);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(120_100);
  });
  expect(request).toHaveBeenCalledTimes(count);
});

it.each([Cache, Subgraph])("keeps a single current point when the index is already current", async (View) => {
  synced = true;
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <View />
      </QueryClientProvider>,
    ),
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(120_100);
  });
  expect(container.textContent).toBe("18395,18396");
  expect(request).toHaveBeenCalledTimes(2);
});

it("does not poll an incomplete menu while closed", async () => {
  function ClosedMenu() {
    useFieldSnapshots(false);
    return null;
  }
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <ClosedMenu />
      </QueryClientProvider>,
    ),
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(120_100);
  });
  expect(request).toHaveBeenCalledOnce();
});
