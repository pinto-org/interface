// @vitest-environment jsdom
import { TV } from "@/classes/TokenValue";
import Sow from "@/pages/field/actions/Sow";
import { fieldPodlineAtom, fieldTemperatureSampleAtom, fieldTotalSoilAtom } from "@/state/protocol/field/field.atoms";
import { morningAtom, seasonAtom } from "@/state/protocol/sun/sun.atoms";
import { Provider, createStore } from "jotai";
import { DateTime } from "luxon";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const stub = vi.hoisted(() => ({
  token: { symbol: "PINTO", isMain: true, decimals: 6 },
  write: vi.fn(),
  preview: vi.fn(),
}));
vi.mock("@/components/SmartSubmitButton", () => ({
  default: ({ disabled, submitFunction }: { disabled: boolean; submitFunction: () => void }) => (
    <button type="button" data-sow disabled={disabled} onClick={submitFunction}>
      Sow
    </button>
  ),
}));
vi.mock("@/components/ComboInputField", () => ({
  ComboInputField: ({ setAmount }: { setAmount: (v: string) => void }) => (
    <button type="button" data-in onClick={() => setAmount("1")}>
      1
    </button>
  ),
}));
vi.mock("@/components/MobileActionBar", () => ({ default: () => null }));
vi.mock("@/components/TooltipSimple", () => ({ default: () => null }));
vi.mock("@/components/OutputDisplay", () => ({
  default: Object.assign(() => null, { Item: () => null, Value: () => null }),
}));
vi.mock("@/components/referral/ReferralCodeStatus", () => ({ default: () => null }));
vi.mock("@/components/RoutingAndSlippageInfo", () => ({
  default: () => null,
  useRoutingAndSlippageWarning: () => ({ canProceed: true }),
}));
vi.mock("@/hooks/pinto/useProtocolAddress", () => ({
  useProtocolAddress: () => "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f",
}));
vi.mock("@/hooks/pinto/useTokenMap", () => ({ useIsWSOL: () => () => false, useTokenMap: () => ({}) }));
vi.mock("@/hooks/tractor/useReferralCode", () => ({ useReferralCode: () => ({}) }));
vi.mock("@/hooks/tractor/useReferralRewardPreview", () => ({
  default: (...args: unknown[]) => {
    stub.preview(...args);
    return { bonusPods: 0n };
  },
}));
vi.mock("@/hooks/useTransaction", () => ({
  default: () => ({ writeWithEstimateGas: stub.write, setSubmitting: vi.fn() }),
}));
vi.mock("@/state/useFarmerBalances", () => ({ useFarmerBalances: () => ({ balances: new Map() }) }));
vi.mock("@/state/useFarmerField", () => ({ useFarmerField: () => ({}) }));
vi.mock("@/state/useFarmerSilo", () => ({ useFarmerSilo: () => ({ deposits: new Map() }) }));
vi.mock("@/state/useTokenData", () => ({ default: () => ({ mainToken: stub.token }) }));
vi.mock("@/hooks/usePreferredInputToken", () => ({
  usePreferredInputToken: () => ({ preferredToken: stub.token }),
  usePreferredInputSiloDepositToken: () => ({}),
}));
vi.mock("@/hooks/swap/useMaxBuy", () => ({ default: () => ({ data: TV.fromHuman(100, 6) }) }));
vi.mock("@/hooks/swap/useSwap", () => ({ default: () => ({}) }));
vi.mock("@/hooks/swap/useSwapSummary", () => ({ default: () => undefined }));
vi.mock("@/hooks/swap/useBuildSwapQuote", () => ({ useBuildSwapQuoteAsync: () => undefined }));
vi.mock("@/hooks/display/useDelayedLoading", () => ({ default: () => ({ loading: false, setLoading: vi.fn() }) }));
vi.mock("@/utils/analytics", () => ({ trackSimpleEvent: vi.fn() }));
vi.mock("@/utils/convert", () => ({ depositWithdrawalPreview: vi.fn() }));
vi.mock("wagmi", () => ({ useAccount: () => ({ address: "0x0000000000000000000000000000000000000001" }) }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }));
vi.mock("react-router-dom", () => ({ useSearchParams: () => [new URLSearchParams()] }));
vi.mock("sonner", () => ({ toast: { loading: vi.fn() } }));

it("waits to quote Sow until the current Season arrives and recovers after Morning without a fresh sample", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("scrollTo", vi.fn());
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-27T03:00:00Z"));
  const store = createStore();
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    store.set(fieldTotalSoilAtom, { totalSoil: TV.fromHuman(300, 6), isLoading: false });
    store.set(fieldPodlineAtom, { ...store.get(fieldPodlineAtom), podLine: TV.ONE, isLoading: false });
    store.set(seasonAtom, { ...store.get(seasonAtom), current: 18396, timestamp: DateTime.now() });
    store.set(morningAtom, { isMorning: true });
    act(() =>
      root.render(
        <Provider store={store}>
          <Sow isMorning onShowOrder={() => {}} />
        </Provider>,
      ),
    );
    const submit = container.querySelector<HTMLButtonElement>("[data-sow]")!;
    act(() => container.querySelector<HTMLButtonElement>("[data-in]")!.click());
    expect(submit.disabled).toBe(true);
    expect(stub.preview.mock.lastCall?.[2]).toBe(0n);
    act(() =>
      store.set(fieldTemperatureSampleAtom, {
        season: 18396,
        max: TV.fromHuman(5213, 6),
        scaled: TV.fromHuman(52.13, 6),
        isLoading: false,
      }),
    );
    expect(submit.disabled).toBe(false);
    expect(stub.preview.mock.lastCall?.[2]).toBe(1_521_300n);
    act(() => {
      vi.advanceTimersByTime(600_000);
      store.set(morningAtom, { isMorning: false });
    });
    expect(stub.preview.mock.lastCall?.[2]).toBe(53_130_000n);
    await act(async () => submit.click());
    expect(stub.write).toHaveBeenCalledOnce();
    expect(stub.write.mock.lastCall?.[0]).toMatchObject({
      functionName: "sowWithMin",
      args: [1_000_000n, 5_207_787_000n, 0n, 2],
    });
    act(() => store.set(seasonAtom, { ...store.get(seasonAtom), current: 18397, timestamp: DateTime.now() }));
    expect(submit.disabled).toBe(true);
    expect(stub.preview.mock.lastCall?.[2]).toBe(0n);
  } finally {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
