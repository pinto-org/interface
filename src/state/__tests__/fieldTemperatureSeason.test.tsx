// @vitest-environment jsdom
import { useScaledTemperature } from "@/hooks/useContinuousMorningTime";
import { useUpdateField } from "@/state/protocol/field/field.updater";
import { morningAtom, seasonAtom } from "@/state/protocol/sun/sun.atoms";
import { Provider, createStore } from "jotai";
import { DateTime } from "luxon";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const provider = vi.hoisted(() => ({
  read: vi.fn(),
  data: undefined as readonly [bigint, bigint, number] | undefined,
}));
vi.mock("wagmi", () => ({
  useChainId: () => 8453,
  useReadContract: () => ({}),
  useReadContracts: (params: { contracts: { functionName: string }[] }) => {
    if (params.contracts[0].functionName !== "maxTemperature") return {};
    provider.read(params);
    return { data: provider.data };
  },
}));
vi.mock("@/utils/wagmi/chains", () => ({}));
vi.mock("@/state/query/useUpdateQueryKeys", () => ({ default: () => {} }));
vi.mock("@/state/usePriceData", () => ({ usePriceQuery: () => ({}) }));
vi.mock("@/hooks/pinto/useProtocolAddress", () => ({
  useProtocolAddress: () => "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f",
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({}) }));

function Probe() {
  useUpdateField();
  const result = useScaledTemperature();
  return <span>{result.isLoading ? "loading" : result.scaled.toNumber()}</span>;
}

it("rejects previous and future Season reads while the clock and temperature queries roll over independently", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-27T03:00:00Z"));
  const store = createStore();
  const container = document.createElement("div");
  const root = createRoot(container);
  function render() {
    act(() =>
      root.render(
        <Provider store={store}>
          <Probe />
        </Provider>,
      ),
    );
    return container.textContent;
  }
  try {
    store.set(seasonAtom, { ...store.get(seasonAtom), current: 18395, timestamp: DateTime.now().minus({ hours: 1 }) });
    provider.data = [5_212_000_000n, 5_212_000_000n, 18395];
    expect(render()).toBe("5212");
    act(() => {
      store.set(seasonAtom, { ...store.get(seasonAtom), current: 18396, timestamp: DateTime.now() });
      store.set(morningAtom, { isMorning: true });
    });
    expect(container.textContent).toBe("loading");
    provider.data = [5_212_000_000n, 5_212_000_000n, 18395];
    expect(render()).toBe("loading");
    const params = provider.read.mock.lastCall?.[0];
    expect(params.contracts.map((c: { functionName: string }) => c.functionName)).toEqual([
      "maxTemperature",
      "temperature",
      "season",
    ]);
    expect(params.query.refetchInterval({ state: { data: provider.data } })).toBeLessThanOrEqual(15_000);
    provider.data = [5_213_000_000n, 52_130_000n, 18396];
    expect(render()).toBe("52.13");
    expect(params.query.refetchInterval({ state: { data: provider.data } })).toBe(1_200_000);
    act(() => vi.advanceTimersByTime(600_000));
    expect(container.textContent).toBe("5213");
    provider.data = [5_214_000_000n, 52_140_000n, 18397];
    expect(render()).toBe("loading");
    provider.data = [0n, 0n, 18396];
    expect(render()).toBe("0");
  } finally {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
