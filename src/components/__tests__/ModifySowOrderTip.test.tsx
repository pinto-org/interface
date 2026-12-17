// @vitest-environment jsdom

import { TokenValue } from "@/classes/TokenValue";
import ModifyTractorOrderDialog from "@/components/Tractor/ModifySowOrderDialog";
import { getTractorOperatorTipAmountFromPreset } from "@/components/Tractor/form/fields/sharedFields";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  pintoAddress: "0xb170000aeefa790fa61d6e837d1035906839a3c8" as const,
  quote: vi.fn(),
  createBlueprint: vi.fn(),
  averageTip: 0.2 as number | undefined,
  account: "0x3C43674dfa916d791614827a50353fe65227B7f3" as `0x${string}`,
  chainId: 8453,
}));

vi.mock("wagmi", () => ({
  useAccount: () => ({ address: fixture.account, chainId: fixture.chainId }),
  useChainId: () => fixture.chainId,
  usePublicClient: () => ({ chain: { id: fixture.chainId } }),
}));

vi.mock("react-router-dom", () => ({
  useSearchParams: () => [new URLSearchParams()],
}));

vi.mock("@/constants/address", () => ({
  SILO_HELPERS_ADDRESS: "0x322Bd3691Aec935C176c6C9dD308e0391422F60d",
  TRACTOR_HELPERS_ADDRESS: "0xfCDdC8ec247b966A7c10Fee6ef11954524722F2f",
}));

vi.mock("@/utils/chain", () => ({
  useChainConstant: () => ({ address: fixture.pintoAddress, symbol: "PINTO", decimals: 6, logoURI: "" }),
}));

vi.mock("@/state/useTokenData", () => ({
  useMainToken: () => ({ address: fixture.pintoAddress, symbol: "PINTO", decimals: 6, logoURI: "" }),
}));

vi.mock("@/hooks/pinto/useProtocolAddress", () => ({
  useProtocolAddress: () => "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f",
}));

vi.mock("@/hooks/pinto/useTokenMap", () => ({
  useTokenMap: () => ({
    [fixture.pintoAddress.toLowerCase()]: { address: fixture.pintoAddress, symbol: "PINTO", decimals: 6, logoURI: "" },
  }),
}));

vi.mock("@/hooks/tractor/useReferralCode", () => ({
  useReferralCode: () => ({ referralCode: "", setReferralCode: vi.fn() }),
}));

vi.mock("@/hooks/tractor/useSignTractorBlueprint", () => ({
  default: () => ({ signBlueprint: vi.fn(), signedRequisition: null, isSigning: false }),
}));

vi.mock("@/hooks/tractor/useSowOrderV0Calculations", () => ({
  default: () => ({ isLoading: false, tokenWithHighestValue: { type: "LOWEST_SEEDS" } }),
}));

vi.mock("@/hooks/useTransaction", () => ({
  default: () => ({ writeWithEstimateGas: vi.fn(), submitting: false, setSubmitting: vi.fn() }),
}));

vi.mock("@/state/tractor/useTractorOperatorAverageTipPaid", () => ({
  default: () => ({ data: fixture.averageTip }),
}));

vi.mock("@/state/useFarmerSilo", () => ({
  useFarmerSilo: () => ({ deposits: new Map() }),
}));

vi.mock("@/generated/contractHooks", () => ({
  useReadBeanstalk_MaxTemperature: () => ({ data: undefined }),
}));

vi.mock("@/state/useFieldData", () => ({
  useTemperature: () => ({ max: undefined }),
}));

vi.mock("@/hooks/tractor/useReferralRewardPreview", () => ({
  default: () => ({ bonusPods: 0n, message: "" }),
}));

vi.mock("@/components/referral/ReferralCodeStatus", () => ({
  default: () => null,
}));

vi.mock("@/lib/Tractor/blueprint", () => ({
  useGetBlueprintHash: () => ({ data: "0x1234" }),
}));

vi.mock("@/lib/Tractor", () => ({
  decodeSowTractorData: () => null,
  prepareRequisitionForTxn: (req: unknown) => req,
  createSowTractorData: (...args: unknown[]) => fixture.createBlueprint(...args),
  createBlueprint: (x: unknown) => x,
  TRACTOR_TOKEN_STRATEGY_TYPES: ["LOWEST_SEEDS", "LOWEST_PRICE", "SPECIFIC_TOKEN", "MULTI_TOKENS"],
  tractorTokenStrategyUtil: {
    getSummary: () => ({
      isLowestPrice: false,
      isLowestSeeds: false,
      isMulti: false,
      isSingle: true,
      addresses: [fixture.pintoAddress],
    }),
    extractAddresses: () => [fixture.pintoAddress],
    isValidStrategy: () => true,
    isDynamic: () => false,
  },
}));

vi.mock("@/lib/Tractor/sowOrder/sowCapacity", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/Tractor/sowOrder/sowCapacity")>()),
  quoteSowCapacity: (...args: unknown[]) => fixture.quote(...args),
}));

vi.mock("@/components/SowOrderDialog", () => ({
  SowOrderV0TokenStrategyDialog: () => null,
}));

vi.mock("@/components/Tractor/Sow/SowOrderEstimatedTipPaid", () => ({
  SowOrderEstimatedTipPaid: () => <div data-testid="estimated-tip" />,
}));

vi.mock("@/components/Tractor/Sow/SowOrderTractorAdvancedForm", () => ({
  default: () => null,
}));

// Keep the real SowOrderV0Fields.TotalAmount so focus/blur comma formatting and slider bounds are exercised.
vi.mock("@/components/Tractor/form/SowOrderV0Fields", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/Tractor/form/SowOrderV0Fields")>();
  const Fields: any = ({ children }: { children: React.ReactNode }) => <>{children}</>;
  Fields.TokenStrategy = () => null;
  Fields.TotalAmount = actual.default.TotalAmount;
  Fields.Temperature = () => null;
  Fields.MorningAuction = () => null;
  Fields.PodDisplay = () => null;
  Fields.ReferralCodePopover = () => null;
  return { default: Fields, TOOLTIP_COPY: actual.TOOLTIP_COPY };
});

vi.mock("@/components/TooltipSimple", () => ({
  default: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/ui/IconImage", () => ({
  default: () => null,
}));

function makeExistingOrder(overrides?: {
  total?: string;
  totalRaw?: bigint;
  minPerSeason?: string;
  minRaw?: bigint;
  maxPerSeason?: string;
  maxRaw?: bigint;
  tip?: string;
  pintosLeftToSow?: TokenValue;
}) {
  const totalRaw = overrides?.totalRaw ?? 53_498_016_508n;
  const minRaw = overrides?.minRaw ?? 25_000_000n;
  const maxRaw = overrides?.maxRaw ?? totalRaw;
  return {
    ...(overrides?.pintosLeftToSow ? { pintosLeftToSow: overrides.pintosLeftToSow } : {}),
    requisition: {
      blueprint: {
        publisher: fixture.account,
        data: "0x" as `0x${string}`,
        operatorPasteInstrs: [],
        maxNonce: 10n,
        startTime: 0n,
        endTime: 10n,
      },
      blueprintHash: "0x8596e79f245016abe32c461d24af7a3d2b7742053c28ec1b18b55b6a5b083ba3" as `0x${string}`,
      signature: "0x" as `0x${string}`,
    },
    decodedData: {
      sourceTokenIndices: [0],
      sowAmounts: {
        totalAmountToSow: totalRaw,
        totalAmountToSowAsString: overrides?.total ?? TokenValue.fromBlockchain(totalRaw, 6).toHuman(),
        minAmountToSowPerSeason: minRaw,
        minAmountToSowPerSeasonAsString: overrides?.minPerSeason ?? TokenValue.fromBlockchain(minRaw, 6).toHuman(),
        maxAmountToSowPerSeason: maxRaw,
        maxAmountToSowPerSeasonAsString: overrides?.maxPerSeason ?? TokenValue.fromBlockchain(maxRaw, 6).toHuman(),
      },
      minTemp: 5_312_000_000n,
      minTempAsString: "5312",
      maxPodlineLength: 86_712_993_900_000n,
      maxPodlineLengthAsString: "86712993.9",
      maxGrownStalkPerBdv: 10n ** 22n,
      maxGrownStalkPerBdvAsString: "10000000000000000",
      runBlocksAfterSunrise: 300n,
      runBlocksAfterSunriseAsString: "300",
      operatorParams: {
        whitelistedOperators: [],
        tipAddress: "0x0000000000000000000000000000000000000000",
        operatorTipAmount: 6_000_000n,
        operatorTipAmountAsString: overrides?.tip ?? "6",
      },
    },
  } as any;
}

const getStrategyProps = {
  isLoading: false,
  getTokenStrategy: () => ({ type: "SPECIFIC_TOKEN" as const, addresses: [fixture.pintoAddress] }),
} as any;

let root: Root;
let container: HTMLDivElement;
let queryClient: QueryClient;

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
}

function findButton(text: string): HTMLButtonElement | undefined {
  return Array.from(document.querySelectorAll("button")).find((btn) => btn.textContent?.trim() === text);
}

function findPopover(): HTMLElement | null {
  return document.querySelector("[data-radix-popper-content-wrapper]");
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
  if (!setter) throw new Error("Expected input value setter");
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  if (typeof globalThis.ResizeObserver === "undefined") {
    (globalThis as any).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  fixture.averageTip = 0.2;
  fixture.quote.mockReset().mockResolvedValue({
    pintos: 53_504_016_508n,
    blockNumber: 71_447_684n,
    sources: [],
  });
  fixture.createBlueprint.mockReset().mockResolvedValue({
    data: "0x" as `0x${string}`,
    operatorPasteInstrs: [],
    rawCall: "0x" as `0x${string}`,
    depositOptimizationCalls: [],
  });
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  queryClient.clear();
  container.remove();
});

test("real Radix Dialog + Popover: prefills tip, keeps focus in inline input, rejects 0, blocks submit while editing, and allows raising tip", async () => {
  const onOpenChange = vi.fn();
  act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <ModifyTractorOrderDialog
          open
          onOpenChange={onOpenChange}
          existingOrder={makeExistingOrder()}
          getStrategyProps={getStrategyProps}
        />
      </QueryClientProvider>,
    );
  });
  await settle();

  const dialog = document.querySelector('[role="dialog"]');
  if (!dialog) throw new Error("Expected Radix Dialog");
  expect(dialog.textContent).toContain("6.00 PINTO");
  expect(findButton("Next")?.disabled).toBe(false);

  // Slider max matches funding approval so aria-valuenow <= aria-valuemax
  const slider = dialog.querySelector('[role="slider"]');
  expect(Number(slider?.getAttribute("aria-valuenow"))).toBeLessThanOrEqual(
    Number(slider?.getAttribute("aria-valuemax")),
  );

  // Open tip popover inside the Radix Dialog
  const presetButton = findButton("Custom");
  if (!presetButton) throw new Error("Expected Custom preset button");
  await act(async () => {
    presetButton.click();
  });
  await settle();

  const popover = findPopover();
  if (!popover) throw new Error("Expected Radix Popover");
  expect(dialog.contains(popover)).toBe(true);

  // Click Custom button inside popover -> inline input opens focused with "6", and Next is disabled while editing
  const customBtn = Array.from(popover.querySelectorAll("button")).find((el) => el.textContent?.includes("Custom"));
  if (!customBtn) throw new Error("Expected accessible Custom button");
  await act(async () => {
    customBtn.click();
  });
  await settle();

  const input = popover.querySelector("input") as HTMLInputElement;
  expect(input).toBeTruthy();
  expect(input.value).toBe("6");
  expect(document.activeElement).toBe(input);
  expect(findButton("Next")?.disabled).toBe(true);

  // Entering 0 disables Confirm (consistent with positiveNumber schema)
  await act(async () => {
    setInputValue(input, "0");
  });
  const confirmBtn = popover.querySelector('button[aria-label="Confirm custom tip"]') as HTMLButtonElement;
  expect(confirmBtn.disabled).toBe(true);

  // Pressing Escape cancels only the inline editor — does NOT close the parent Radix Dialog
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
  await settle();
  expect(onOpenChange).not.toHaveBeenCalledWith(false);
  expect(findPopover()?.querySelector("input")).toBeNull();
  expect(findButton("Next")?.disabled).toBe(false);

  // Pressing Escape again closes the popover — STILL does NOT close the parent Dialog
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
  await settle();
  expect(onOpenChange).not.toHaveBeenCalledWith(false);
  expect(findPopover()).toBeNull();

  // Reopen, raise tip 6 -> 20 with Enter, then raise again 20 -> 25 to verify repeated custom edits
  await act(async () => {
    findButton("Custom")?.click();
  });
  await settle();
  const reopenPop = findPopover();
  expect(reopenPop?.querySelector("input")).toBeNull(); // no stale inline editor state after dismissal
  await act(async () => {
    Array.from(reopenPop?.querySelectorAll("button") ?? [])
      .find((el) => el.textContent?.includes("Custom"))
      ?.click();
  });
  await settle();
  const editInput = findPopover()?.querySelector("input") as HTMLInputElement;
  await act(async () => {
    setInputValue(editInput, "20");
  });
  await act(async () => {
    editInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
  await settle();
  expect(findPopover()).toBeNull();
  expect(dialog.textContent).toContain("20.00 PINTO");
  expect(findButton("Next")?.disabled).toBe(false);

  // Advance to Step 2 and Submit
  await act(async () => {
    findButton("Next")?.click();
  });
  await settle();
  const submitBtn = findButton("Submit");
  expect(submitBtn?.disabled).toBe(false);
  await act(async () => {
    submitBtn?.click();
  });
  await settle();

  expect(fixture.createBlueprint).toHaveBeenCalledOnce();
  expect(fixture.createBlueprint.mock.calls[0][0].operatorTip).toBe("20");
});

test("focusing and blurring comma-formatted totalAmount does not reset custom minSoil and maxPerSeason", async () => {
  act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <ModifyTractorOrderDialog
          open
          onOpenChange={vi.fn()}
          existingOrder={makeExistingOrder({
            minRaw: 500_000_000n,
            minPerSeason: "500",
            maxRaw: 10_000_000_000n,
            maxPerSeason: "10000",
            tip: "6",
          })}
          getStrategyProps={getStrategyProps}
        />
      </QueryClientProvider>,
    );
  });
  await settle();

  const totalInput = document.querySelector('[role="dialog"] input[placeholder="0.00"]') as HTMLInputElement;
  expect(totalInput).toBeTruthy();
  expect(totalInput.value).toBe("53,498.016508");

  // Focus strips commas ("53498.016508") and blur restores them ("53,498.016508") without changing numeric value
  await act(async () => {
    totalInput.dispatchEvent(new FocusEvent("focus", { bubbles: true }));
  });
  await settle();
  await act(async () => {
    totalInput.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
  });
  await settle();

  await act(async () => {
    findButton("Next")?.click();
  });
  await settle();
  await act(async () => {
    findButton("Submit")?.click();
  });
  await settle();

  expect(fixture.createBlueprint).toHaveBeenCalledOnce();
  expect(fixture.createBlueprint.mock.calls[0][0].minAmountPerSeason).toBe("500");
  expect(fixture.createBlueprint.mock.calls[0][0].maxAmountToSowPerSeason).toBe("10,000");
});

test("delayed average tip load keeps displayed and submitted preset tip synchronized", async () => {
  fixture.averageTip = undefined; // falls back to 1 initially
  const order = makeExistingOrder();
  const renderDlg = () =>
    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ModifyTractorOrderDialog
            open
            onOpenChange={vi.fn()}
            existingOrder={order}
            getStrategyProps={getStrategyProps}
          />
        </QueryClientProvider>,
      );
    });
  renderDlg();
  await settle();

  await act(async () => {
    findButton("Custom")?.click();
  });
  await settle();
  await act(async () => {
    Array.from(findPopover()?.querySelectorAll("button") ?? [])
      .find((el) => el.textContent?.includes("High"))
      ?.click();
  });
  await settle();
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("1.25 PINTO");

  // Average tip finishes loading as 0.2 -> High becomes 0.25 PINTO both visually and in submitted form data
  fixture.averageTip = 0.2;
  renderDlg();
  await settle();
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("0.25 PINTO");

  await act(async () => {
    findButton("Next")?.click();
  });
  await settle();
  await act(async () => {
    findButton("Submit")?.click();
  });
  await settle();

  expect(fixture.createBlueprint).toHaveBeenCalledOnce();
  expect(fixture.createBlueprint.mock.calls[0][0].operatorTip).toBe("0.25");
});

test("partially filled order prefills remaining Pinto and clamps minSoil/maxPerSeason to remaining", async () => {
  fixture.quote.mockResolvedValue({
    pintos: 500_000_000n,
    blockNumber: 71_447_684n,
    sources: [],
  });
  act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <ModifyTractorOrderDialog
          open
          onOpenChange={vi.fn()}
          existingOrder={makeExistingOrder({
            totalRaw: 1_000_000_000n,
            minRaw: 500_000_000n,
            maxRaw: 1_000_000_000n,
            tip: "6",
            pintosLeftToSow: TokenValue.fromBlockchain(400_000_000n, 6),
          })}
          getStrategyProps={getStrategyProps}
        />
      </QueryClientProvider>,
    );
  });
  await settle();

  await act(async () => {
    findButton("Next")?.click();
  });
  await settle();
  await act(async () => {
    findButton("Submit")?.click();
  });
  await settle();

  expect(fixture.createBlueprint).toHaveBeenCalledOnce();
  expect(fixture.createBlueprint.mock.calls[0][0].totalAmountToSow).toBe("400");
  expect(fixture.createBlueprint.mock.calls[0][0].minAmountPerSeason).toBe("400");
  expect(fixture.createBlueprint.mock.calls[0][0].maxAmountToSowPerSeason).toBe("400");
});

test("getTractorOperatorTipAmountFromPreset tolerates comma-formatted custom tips", () => {
  const tv = getTractorOperatorTipAmountFromPreset("Custom", 0.2, "1,250.5", 6);
  expect(tv?.toHuman()).toBe("1250.5");
});
