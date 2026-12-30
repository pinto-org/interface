// @vitest-environment jsdom

import { TV } from "@/classes/TokenValue";
import { MowPlantHarvestOrderForm } from "@/components/Tractor/MowPlantHarvest/MowPlantHarvestOrderDialog";
import { TractorMixedOrdersPanel } from "@/components/Tractor/farmer-orders/TractorOrdersPanel";
import { diamondABI } from "@/constants/abi/diamondABI";
import { SILO_HELPERS_ADDRESS, TRACTOR_HELPERS_ADDRESS } from "@/constants/address";
import { PINTO, tokens } from "@/constants/tokens";
import type { Blueprint, Requisition } from "@/lib/Tractor";
import { type MowPlantHarvestOrderEntry, decodeMowPlantHarvestOrder } from "@/lib/Tractor/mowPlantHarvest";
import { WHITELISTED_TOKEN_ADDRESSES } from "@/utils/token";
import type { Token } from "@/utils/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { type Hex, maxUint256 } from "viem";
import { base } from "viem/chains";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const USER = "0x0000000000000000000000000000000000000abc" as Hex;
const DIAMOND = "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f" as Hex;
const HASH = `0x${"aa".repeat(32)}` as Hex;
const LP = tokens[base.id].find((token) => token.isLP && token.address === WHITELISTED_TOKEN_ADDRESSES[2]) as Token;
const SIGNATURE = `0x${"22".repeat(65)}` as Hex;

type WriteCall = { functionName: string; args: [Required<Requisition>] };

const fixture = vi.hoisted(() => ({
  averageTip: undefined as number | undefined,
  pintoDeposits: 0,
  lpDeposits: 0,
  failReads: false,
  hashed: undefined as unknown,
  signed: undefined as unknown,
  write: vi.fn(),
  onPublished: undefined as (() => void) | undefined,
  toastError: vi.fn(),
  orders: { orders: [] as unknown[], incomplete: false },
  ordersError: false,
  executionsError: false,
  /** Plots of the user, and how many of them are harvestable. */
  plots: { all: 0, harvestable: 0 },
  refetchOrders: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), loading: vi.fn(), dismiss: vi.fn(), error: (m: string) => fixture.toastError(m) },
}));

vi.mock("wagmi", () => {
  const reads = (): Record<string, unknown> => ({
    getWhitelistStatuses: WHITELISTED_TOKEN_ADDRESSES.map((token, index) => ({
      token,
      isWhitelisted: ![1, 5].includes(index),
      isWhitelistedLp: ![0, 1, 5].includes(index),
      isWhitelistedWell: ![0, 1, 5].includes(index),
      isSoppable: ![0, 1, 5].includes(index),
    })),
    beanstalk: DIAMOND,
    siloHelpers: SILO_HELPERS_ADDRESS,
    tractorHelpers: TRACTOR_HELPERS_ADDRESS,
    facetAddress: USER,
  });
  const client = {
    getChainId: async () => 8453,
    getBlock: async () => ({ number: 100n, timestamp: 1_800_000_000n }),
    getBlockNumber: async () => 100n,
    getCode: async () => "0x01",
    readContract: async ({ functionName }: { functionName: string }) => {
      if (fixture.failReads) throw new Error("No connection");
      return reads()[functionName];
    },
  };
  return {
    useAccount: () => ({ address: USER }),
    useChainId: () => 8453,
    usePublicClient: () => client,
    useReadContract: ({ functionName, args }: { functionName: string; args?: [unknown] }) => {
      if (functionName !== "getBlueprintHash") return { data: undefined, isLoading: false, isFetching: false };
      fixture.hashed = args?.[0];
      return { data: HASH, isLoading: false };
    },
    useSignTypedData: () => ({
      signTypedDataAsync: async ({ message }: { message: unknown }) => {
        fixture.signed = message;
        return SIGNATURE;
      },
    }),
  };
});

vi.mock("@/utils/wagmi/chains", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/utils/wagmi/chains")>()),
  useResolvedChainId: () => base.id,
}));
vi.mock("@/hooks/pinto/useProtocolAddress", () => ({ useProtocolAddress: () => DIAMOND }));
vi.mock("@/hooks/useTransaction", () => ({
  default: ({ successMessage, successCallback }: { successMessage?: string; successCallback?: () => void }) => {
    // The buttons use the same hook for token approvals.
    if (successMessage === "Order published successfully") fixture.onPublished = successCallback;
    return { writeWithEstimateGas: fixture.write, submitting: false, isConfirming: false, setSubmitting: vi.fn() };
  },
}));
vi.mock("@/state/useFarmerBalances", () => ({ useFarmerBalances: () => ({ balances: new Map() }) }));
vi.mock("@/state/useFarmerField", () => ({
  useFarmerField: () => ({
    totalHarvestablePods: TV.fromHuman(12.5, 6),
    plots: Array.from({ length: fixture.plots.all }, (_, index) => ({
      harvestablePods: TV.fromHuman(index < fixture.plots.harvestable ? 1 : 0, 6),
    })),
  }),
}));
vi.mock("@/state/useFarmerSilo", () => ({
  useFarmerSilo: () => ({
    activeStalkBalance: TV.fromHuman(1234, 16),
    grownStalkReward: TV.fromHuman(3, 16),
    earnedBeansBalance: TV.fromHuman(4, 6),
    // Each token has one Deposit of 10 PDV with 20 Grown Stalk, which is 2 per PDV.
    deposits: new Map(
      [
        { token: PINTO, amount: TV.fromHuman(fixture.pintoDeposits, 6) },
        { token: LP, amount: TV.fromHuman(fixture.lpDeposits, 18) },
      ].map(({ token, amount }) => [
        token,
        {
          amount,
          deposits: amount.gt(0)
            ? [{ amount, depositBdv: TV.fromHuman(10, 6), stalk: { grown: TV.fromHuman(20, 16) } }]
            : [],
        },
      ]),
    ),
    isLoadingLessFlood: false,
    depositsError: null,
  }),
}));
vi.mock("@/state/tractor/useTractorOperatorAverageTipPaid", () => ({
  default: () => ({ data: fixture.averageTip, isError: false }),
}));
vi.mock("@/state/tractor/useMowPlantHarvestOrders", () => ({
  useMowPlantHarvestOrders: () => ({
    data: fixture.ordersError ? undefined : fixture.orders,
    isLoading: false,
    isError: fixture.ordersError,
    refetch: fixture.refetchOrders,
  }),
}));
vi.mock("@/state/tractor/useTractorExecutions", () => ({
  useMowPlantHarvestHistory: () => ({ data: { executions: [], incomplete: false } }),
  default: () => ({
    data: fixture.executionsError ? undefined : [],
    isLoading: false,
    error: fixture.executionsError ? new Error("No connection") : null,
    refetch: vi.fn(),
  }),
}));
const noOrders = () => ({ data: [], isLoading: false, error: null, refetch: vi.fn() });
vi.mock("@/state/tractor/useTractorSowOrders", () => ({ useTractorSowOrderbook: () => noOrders() }));
vi.mock("@/state/tractor/useTractorConvertUpOrders", () => ({ useTractorConvertUpOrderbook: () => noOrders() }));
vi.mock("@/hooks/tractor/useGetTractorTokenStrategy", () => ({
  useGetTractorTokenStrategyWithBlueprint: () => ({ isLoading: false, getTokenStrategy: () => undefined }),
}));

// Web3Provider does the same when the app starts.
Object.defineProperty(BigInt.prototype, "toJSON", {
  configurable: true,
  value(this: bigint) {
    return this.toString();
  },
});

let root: Root;
let container: HTMLDivElement;
let path = "";
const onClose = vi.fn();
const Location = () => {
  const location = useLocation();
  path = location.pathname + location.search;
  return null;
};

const render = (ui: JSX.Element) =>
  act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          {ui}
          <Location />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
const renderForm = () => render(<MowPlantHarvestOrderForm onClose={onClose} />);

const find = <T extends Element>(selector: string, matches: (element: T) => boolean = () => true) => {
  const element = Array.from(document.body.querySelectorAll<T>(selector)).find(matches);
  if (!element) throw new Error(`Not found: ${selector}`);
  return element;
};
const button = (text: string) => find<HTMLButtonElement>("button", (e) => e.textContent?.trim() === text);
const field = (label: string) => {
  const { htmlFor } = find<HTMLLabelElement>("label", (e) => e.textContent === label);
  return find<HTMLInputElement | HTMLSelectElement>("input, select", (e) => e.id === htmlFor);
};
const click = (element: HTMLElement) => act(async () => element.click());
const toggle = (action: string) => click(find<HTMLElement>(`[role="switch"][aria-label="${action}"]`));
const enter = (label: string, value: string) =>
  act(async () => {
    const element = field(label);
    const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(element, value);
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
const errors = () => Array.from(document.body.querySelectorAll('[role="alert"]')).map((e) => e.textContent);
const pageText = () => document.body.textContent ?? "";

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubEnv("VITE_TRACTOR_HELPERS_ADDRESS", TRACTOR_HELPERS_ADDRESS);
  vi.stubEnv("VITE_SILO_HELPERS_ADDRESS", SILO_HELPERS_ADDRESS);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "debug").mockImplementation(() => {});
  Object.assign(fixture, {
    averageTip: 0.183,
    pintoDeposits: 500,
    lpDeposits: 0,
    failReads: false,
    hashed: undefined,
    signed: undefined,
    orders: { orders: [], incomplete: false },
    ordersError: false,
    executionsError: false,
    plots: { all: 0, harvestable: 0 },
  });
  for (const mock of [fixture.write, fixture.toastError, fixture.refetchOrders, onClose]) mock.mockReset();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("creating a Mow, Plant and Harvest order", () => {
  test("starts with nothing selected and fills in starting values", async () => {
    await renderForm();
    expect(button("Review").disabled).toBe(true);
    expect(document.querySelectorAll("input")).toHaveLength(0);

    await toggle("Mow");
    await toggle("Plant");
    await toggle("Harvest");
    expect(field("When Grown Stalk is more than").value).toBe("12");
    expect(field("And average ΔP this Season is above").value).toBe("0");
    expect(field("Tip for a Mow").value).toBe("0.19");
    expect(field("When Earned Pinto is at least").value).toBe("8");
    expect(field("Tip for a Plant, plus the Mow tip").value).toBe("0.19");
    expect(field("When harvestable Pods are at least").value).toBe("8");
    expect(field("Pay tips from").value).toBe("PINTO");
    expect(find('[data-testid="cost-per-run"]').textContent).toBe("0.57 PINTO");
    expect(find('[data-testid="cost-per-day"]').textContent).toBe("13.68 PINTO");
    expect(errors()).toEqual([]);
    expect(button("Review").disabled).toBe(false);
  });

  test("a late starting value does not replace what the user typed", async () => {
    fixture.averageTip = undefined;
    await renderForm();
    await toggle("Plant");
    await enter("Tip for a Plant", "0.3");
    fixture.averageTip = 0.5;
    await renderForm();
    expect(field("Tip for a Plant").value).toBe("0.3");
    expect(field("When Earned Pinto is at least").value).toBe("20");
  });

  test("shows problems next to the field and does not continue", async () => {
    await renderForm();
    await toggle("Plant");
    await enter("When Earned Pinto is at least", "1,000");
    expect(errors()).toEqual(["Use only digits and a dot for decimals"]);
    expect(field("When Earned Pinto is at least").value).toBe("1,000");
    await click(button("Review"));
    expect(pageText()).not.toContain("Sign Order");

    // Raising a tip makes a minimum in another field too low.
    await enter("When Earned Pinto is at least", "10");
    expect(errors()).toEqual([]);
    await enter("Tip for a Plant", "10");
    expect(errors()).toEqual(["Enter more than 10 PINTO, the tip for one Plant"]);
  });

  test("reviews, signs and publishes exactly what was typed", async () => {
    await renderForm();
    await toggle("Plant");
    await enter("When Earned Pinto is at least", "25.000001");
    await enter("Tip for a Plant", "0.123456");
    await click(button("Review"));

    expect(pageText()).toContain("When your Earned Pinto is at least 25.000001.");
    expect(pageText()).toContain("Tip: 0.123456 PINTO");
    expect(pageText()).toContain("This order never starts a Mow or Harvest on its own.");
    expect(pageText()).toContain("Your order stays open until you cancel it, for up to 10 years");
    expect(button("Publish Order").disabled).toBe(true);

    await click(button("Sign Order"));
    const signed = fixture.signed as Blueprint;
    expect(signed).toBe(fixture.hashed);
    expect(signed).toMatchObject({ publisher: USER, operatorPasteInstrs: [], maxNonce: maxUint256 });
    expect(decodeMowPlantHarvestOrder(signed.data)).toMatchObject({
      mow: undefined,
      plant: { minEarnedPinto: 25_000_001n },
      harvests: [],
      tips: { mow: 0n, plant: 123_456n, harvest: 0n },
      sourceTokenIndices: [0],
    });

    await click(button("Publish Order"));
    expect(fixture.write).toHaveBeenCalledTimes(1);
    expect(fixture.write).toHaveBeenCalledWith({
      address: DIAMOND,
      abi: diamondABI,
      functionName: "publishRequisition",
      args: [{ blueprint: signed, blueprintHash: HASH, signature: SIGNATURE }],
    });

    await act(async () => fixture.onPublished?.());
    expect(path).toBe("/overview?tab=tractor");
    expect(onClose).toHaveBeenCalled();
  });

  test("a change after the review needs a new signature", async () => {
    await renderForm();
    await toggle("Harvest");
    await click(button("Review"));
    await click(button("Sign Order"));
    expect(pageText()).toContain("Signed");
    await click(find<HTMLButtonElement>("button", (e) => e.textContent === "Close" && !!e.querySelector("svg")));
    await enter("When harvestable Pods are at least", "77");
    await click(button("Review"));
    expect(pageText()).toContain("When you have at least 77 harvestable Pods.");
    expect(button("Publish Order").disabled).toBe(true);
    expect(button("Sign Order")).toBeTruthy();
  });

  test("offers LP tokens to an account without Pinto Deposits, with a slippage limit", async () => {
    Object.assign(fixture, { pintoDeposits: 0, lpDeposits: 5 });
    await renderForm();
    await toggle("Mow");
    expect(field("Pay tips from").value).toBe("PINTO_THEN_LP");
    expect(pageText()).not.toContain("cannot Mow until they can");
    await enter("Pay tips from", "PINTO");
    expect(pageText()).toContain("Your Pinto Deposits cannot pay for a Mow, so this order cannot Mow until they can.");

    await enter("Pay tips from", LP.address);
    await click(find<HTMLButtonElement>("button", (e) => e.textContent === "Advanced"));
    expect(field("Slippage for LP tokens").value).toBe("1");
    await enter("Slippage for LP tokens", "20");
    expect(errors()).toEqual(["Enter at most 5"]);
    await enter("Slippage for LP tokens", "0.5");
    await click(button("Review"));
    expect(pageText()).toContain("within 0.5% of its recent average");
    const { data } = fixture.hashed as Blueprint;
    expect(decodeMowPlantHarvestOrder(data)).toMatchObject({
      sourceTokenIndices: [2],
      slippageRatio: 5_000_000_000_000_000n,
    });
  });

  test("only counts Deposits within the Grown Stalk limit as able to pay a tip", async () => {
    await renderForm();
    await toggle("Mow");
    await click(find<HTMLButtonElement>("button", (e) => e.textContent === "Advanced"));
    const limit = "Use Deposits with at most";
    await enter("When Grown Stalk is more than", "10");
    await enter(limit, "2");
    expect(pageText()).not.toContain("cannot Mow until they can");
    await enter(limit, "1.99");
    expect(pageText()).toContain("Your Pinto Deposits cannot pay for a Mow, so this order cannot Mow until they can.");
  });

  test.each([
    [{ all: 500, harvestable: 50 }, false],
    [{ all: 51, harvestable: 51 }, true],
    [{ all: 501, harvestable: 0 }, true],
  ])("warns about a Harvest of too many Plots: %o", async (plots, warns) => {
    fixture.plots = plots;
    await renderForm();
    await toggle("Plant");
    expect(pageText()).not.toContain("a run can leave out");
    await toggle("Harvest");
    expect(pageText().includes(`You have ${plots.all} Plots, ${plots.harvestable} of them harvestable.`)).toBe(warns);
  });

  test("does not offer a signature when the contracts cannot be checked", async () => {
    fixture.failReads = true;
    await renderForm();
    await toggle("Harvest");
    await click(button("Review"));
    expect(fixture.toastError).toHaveBeenCalledTimes(1);
    expect(pageText()).not.toContain("Sign Order");
    expect(button("Review").disabled).toBe(false);
  });
});

describe("Mow, Plant and Harvest orders in the order list", () => {
  const publishedOrder = async () => {
    await renderForm();
    await toggle("Mow");
    await toggle("Harvest");
    await click(button("Review"));
    const blueprint = fixture.hashed as Blueprint;
    const decodedData = decodeMowPlantHarvestOrder(blueprint.data);
    if (!decodedData) throw new Error("not decoded");
    await render(<></>);
    const order: MowPlantHarvestOrderEntry = {
      requisition: { blueprint, blueprintHash: HASH, signature: SIGNATURE },
      requisitionType: "mowPlantHarvestBlueprint",
      isCancelled: false,
      timestamp: 1_800_000_000_000,
      blockNumber: 100,
      decodedData,
      executionCount: 2,
    };
    return order;
  };
  const panel = <TractorMixedOrdersPanel orderTypes={["sow", "convertUp", "mowPlantHarvest"]} />;

  test("shows the order, opens it, and cancels the signed requisition", async () => {
    const order = await publishedOrder();
    fixture.orders = { orders: [order], incomplete: false };
    await render(panel);
    expect(pageText()).toContain("When you have at least 8 harvestable Pods.");
    expect(pageText()).toContain("Ran 2 times");
    expect(pageText()).toContain("up to 0.38");
    expect(pageText()).not.toContain("Modify");

    await click(button("Cancel"));
    expect(fixture.write).toHaveBeenCalledTimes(1);
    const { functionName, args } = fixture.write.mock.calls[0][0] as WriteCall;
    expect(functionName).toBe("cancelBlueprint");
    expect(args[0]).toEqual(order.requisition);
    // Cancel does not also open the order.
    expect(pageText()).not.toContain("Runs and cost");

    await click(find<HTMLElement>("ul li", (e) => !!e.textContent?.includes("harvestable Pods")));
    expect(pageText()).toContain("Runs and cost");
    expect(pageText()).not.toContain("Sign Order");
  });

  test("keeps the order visible and cancellable when the executions of other orders fail", async () => {
    fixture.orders = { orders: [await publishedOrder()], incomplete: false };
    fixture.executionsError = true;
    await render(panel);
    expect(pageText()).toContain("Some Sow and Convert Up Tractor orders could not be loaded.");
    await click(button("Cancel"));
    expect(fixture.write).toHaveBeenCalledTimes(1);
  });

  test("says when these orders could not be loaded", async () => {
    fixture.ordersError = true;
    await render(panel);
    await click(button("Retry"));
    expect(fixture.refetchOrders).toHaveBeenCalledTimes(1);
  });

  test("the form mentions open orders", async () => {
    fixture.orders = { orders: [await publishedOrder()], incomplete: false };
    await renderForm();
    expect(pageText()).toContain("You already have 1 open order of this type. A new order does not replace it.");
  });
});
