// @vitest-environment jsdom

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
  popoverModal: undefined as boolean | undefined,
  popoverContainer: null as HTMLElement | null | undefined,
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
  default: () => ({ data: 0.2 }),
}));

vi.mock("@/state/useFarmerSilo", () => ({
  useFarmerSilo: () => ({ deposits: new Map() }),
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

vi.mock("@/components/Tractor/form/SowOrderV0Fields", () => {
  const Fields: any = ({ children }: { children: React.ReactNode }) => <>{children}</>;
  Fields.TokenStrategy = () => null;
  Fields.TotalAmount = () => null;
  Fields.Temperature = () => null;
  Fields.MorningAuction = () => null;
  Fields.PodDisplay = () => null;
  Fields.ReferralCodePopover = () => null;
  return { default: Fields, TOOLTIP_COPY: {} };
});

vi.mock("@/components/ui/Dialog", () => {
  const Passthrough = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    Dialog: ({ open, children }: { open: boolean; children?: React.ReactNode }) =>
      open ? <div>{children}</div> : null,
    DialogPortal: Passthrough,
    DialogOverlay: () => null,
    DialogContent: ({ children }: { children?: React.ReactNode }) => <div role="dialog">{children}</div>,
    DialogHeader: Passthrough,
    DialogTitle: Passthrough,
    DialogDescription: Passthrough,
  };
});

vi.mock("@/components/ui/Popover", async () => {
  const ReactMod = await import("react");
  const Ctx = ReactMod.createContext<{ open: boolean; onOpenChange?: (open: boolean) => void }>({ open: false });
  return {
    Popover: ({ open, modal, onOpenChange, children }: any) => {
      fixture.popoverModal = modal;
      return (
        <Ctx.Provider value={{ open: Boolean(open), onOpenChange }}>
          <div data-popover-open={String(Boolean(open))}>{children}</div>
        </Ctx.Provider>
      );
    },
    PopoverTrigger: ({ children }: any) => {
      const { open, onOpenChange } = ReactMod.useContext(Ctx);
      return ReactMod.isValidElement(children)
        ? ReactMod.cloneElement(children as React.ReactElement<any>, {
            onClick: () => onOpenChange?.(!open),
          })
        : children;
    },
    PopoverContent: ({ container, children }: any) => {
      const { open } = ReactMod.useContext(Ctx);
      fixture.popoverContainer = container;
      return open ? <div data-testid="tip-popover">{children}</div> : null;
    },
  };
});

vi.mock("@/components/TooltipSimple", () => ({
  default: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/ui/IconImage", () => ({
  default: () => null,
}));

function makeExistingOrder(overrides?: { minPerSeason?: string; maxPerSeason?: string; tip?: string }) {
  return {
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
        totalAmountToSow: 53_498_016_508n,
        totalAmountToSowAsString: "53498.016508",
        minAmountToSowPerSeason: 25_000_000n,
        minAmountToSowPerSeasonAsString: overrides?.minPerSeason ?? "25",
        maxAmountToSowPerSeason: 53_498_016_508n,
        maxAmountToSowPerSeasonAsString: overrides?.maxPerSeason ?? "53498.016508",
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
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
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

function findButton(text: string) {
  return Array.from(container.querySelectorAll("button")).find((btn) => btn.textContent?.trim() === text);
}

test("ModifySowOrderDialog prefills the existing custom tip and allows increasing it on a full-balance order", async () => {
  act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <ModifyTractorOrderDialog
          open
          onOpenChange={vi.fn()}
          existingOrder={makeExistingOrder()}
          getStrategyProps={getStrategyProps}
        />
      </QueryClientProvider>,
    );
  });
  await settle();

  // Prefills the existing 6 PINTO tip under Custom instead of defaulting to Normal (0.20 PINTO)
  expect(container.textContent).toContain("6.00 PINTO");
  const presetButton = findButton("Custom");
  if (!presetButton) throw new Error("Expected Custom preset button");

  // Next is immediately enabled even when totalAmount (53,498.016508) is nearly 100% of balance (53,504.016508)
  const nextButton = findButton("Next");
  expect(nextButton?.disabled).toBe(false);

  // Open tip popover and click the Custom row to open inline editor prefilled with "6"
  await act(async () => {
    presetButton.click();
  });
  // Popover must portal inside the enclosing [role="dialog"] with modal=false so Dialog's FocusScope allows editing
  const dialogEl = container.querySelector('[role="dialog"]');
  expect(fixture.popoverContainer).toBe(dialogEl);
  expect(fixture.popoverModal).toBe(false);

  const popover = container.querySelector('[data-testid="tip-popover"]');
  if (!popover) throw new Error("Expected tip popover");
  const customOption = Array.from(popover.querySelectorAll("span")).find((el) => el.textContent === "Custom");
  if (!customOption) throw new Error("Expected Custom option");
  await act(async () => {
    customOption.click();
  });

  const input = popover.querySelector("input") as HTMLInputElement;
  expect(input).toBeTruthy();
  expect(input.value).toBe("6");
  expect(document.activeElement).toBe(input);

  // Increase tip from 6 to 20 PINTO and confirm with Enter
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
    if (!setter) throw new Error("Expected input value setter");
    setter.call(input, "20");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await settle();

  // Popover closed, updated tip displayed, and Next remains enabled
  expect(container.querySelector('[data-testid="tip-popover"]')).toBeNull();
  expect(container.textContent).toContain("20.00 PINTO");
  const nextStep1 = findButton("Next");
  expect(nextStep1?.disabled).toBe(false);

  // Advance to Step 2 and Submit to create the modified blueprint with the 20 PINTO tip
  await act(async () => {
    nextStep1?.click();
  });
  await settle();
  const submitButton = findButton("Submit");
  if (!submitButton) throw new Error("Expected Submit button");
  expect(submitButton.disabled).toBe(false);

  await act(async () => {
    submitButton.click();
  });
  await settle();

  expect(fixture.createBlueprint).toHaveBeenCalledOnce();
  expect(fixture.createBlueprint.mock.calls[0][0].operatorTip).toBe("20");
});

test("ModifySowOrderDialog preserves custom minSoil and maxPerSeason on prefill", async () => {
  act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <ModifyTractorOrderDialog
          open
          onOpenChange={vi.fn()}
          existingOrder={makeExistingOrder({ minPerSeason: "500", maxPerSeason: "10000", tip: "6" })}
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
  expect(fixture.createBlueprint.mock.calls[0][0].minAmountPerSeason).toBe("500");
  expect(fixture.createBlueprint.mock.calls[0][0].maxAmountToSowPerSeason).toBe("10,000");
});

test("getTractorOperatorTipAmountFromPreset tolerates comma-formatted custom tips", () => {
  const tv = getTractorOperatorTipAmountFromPreset("Custom", 0.2, "1,250.5", 6);
  expect(tv?.toHuman()).toBe("1250.5");
});
