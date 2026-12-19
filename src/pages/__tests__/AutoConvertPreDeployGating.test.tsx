// @vitest-environment jsdom

import { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supportState = vi.hoisted(() => ({
  autoConvertSupported: false,
  autoConvertData: false as boolean | undefined,
  autoConvertLoading: false,
  autoConvertError: false,
  redemptionSupported: false,
}));

vi.mock("@/state/useAutoConvertData", () => ({
  useAutoConvertSupported: () => ({
    isSupported: supportState.autoConvertSupported,
    data: supportState.autoConvertData,
    isLoading: supportState.autoConvertLoading,
    isError: supportState.autoConvertError,
    errorUpdatedAt: 0,
  }),
  useSiloRedemptionSupported: () => ({
    isSupported: supportState.redemptionSupported,
    data: supportState.redemptionSupported,
    isLoading: false,
    isError: false,
  }),
  useAutoConvertData: () => ({
    data: null,
    history: [],
    isLoading: false,
    isHistoryLoading: false,
    isError: false,
    isHistoryError: false,
    isFacetProbeError: false,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/hooks/useSharedTimeTab", () => ({
  useSharedTimeTab: () => ["ALL", vi.fn()],
}));

vi.mock("@/components/charts/TimeTabs", () => ({
  default: () => <div data-testid="time-tabs" />,
}));

vi.mock("@/components/ui/PageContainer", () => ({
  default: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));

vi.mock("@/pages/explorer/PintoExplorer", () => ({ default: () => <div data-testid="pinto-explorer" /> }));
vi.mock("@/pages/explorer/SiloExplorer", () => ({ default: () => <div data-testid="silo-explorer" /> }));
vi.mock("@/pages/explorer/FieldExplorer", () => ({ default: () => <div data-testid="field-explorer" /> }));
vi.mock("@/pages/explorer/SeasonsExplorer", () => ({ default: () => <div data-testid="seasons-explorer" /> }));
vi.mock("@/pages/explorer/TractorExplorer", () => ({ default: () => <div data-testid="tractor-explorer" /> }));
vi.mock("@/pages/explorer/AutoConvertExplorer", () => ({ default: () => <div data-testid="auto-convert-explorer" /> }));
vi.mock("@/pages/explorer/FarmerExplorer", () => ({ default: () => <div data-testid="farmer-explorer" /> }));
vi.mock("@/pages/explorer/AllExplorer", () => ({ default: () => <div data-testid="all-explorer" /> }));

vi.mock("@/state/useFarmerSilo", () => ({
  useFarmerSilo: () => ({
    deposits: new Map(),
    isLoading: false,
    depositsError: false,
  }),
}));

vi.mock("@/state/useTokenData", () => ({
  default: () => ({
    preferredTokens: [
      {
        address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        symbol: "USDC",
        name: "USDC",
        decimals: 6,
        isLP: false,
        isMain: false,
        isNative: false,
      },
    ],
  }),
}));

vi.mock("@/pages/silo/actions/Withdraw", () => ({
  default: ({ unified, onBusyChange }: { unified?: unknown; onBusyChange?: (busy: boolean) => void }) => (
    <div data-testid={unified ? "unified-withdraw-mode" : "legacy-withdraw-mode"}>
      <button type="button" data-testid="set-busy" onClick={() => onBusyChange?.(true)}>
        Busy
      </button>
      <button type="button" data-testid="set-idle" onClick={() => onBusyChange?.(false)}>
        Idle
      </button>
    </div>
  ),
}));

vi.mock("@/pages/silo/actions/RoutedRedemption", () => ({
  default: () => <div data-testid="routed-redemption" />,
}));

vi.mock("@/pages/silo/actions/WithdrawAs", () => ({
  default: () => <div data-testid="withdraw-as" />,
}));

import Explorer from "@/pages/Explorer";
import UnifiedWithdrawal from "@/pages/silo/actions/UnifiedWithdrawal";
import type { Token } from "@/utils/types";

const mockToken = {
  address: "0x3e1133ac082716ddc3114bbefeed8b1731ea9cb1",
  symbol: "PINTOUSDC LP",
  name: "PINTOUSDC LP",
  decimals: 18,
  isLP: true,
  isMain: false,
  isWhitelisted: true,
  isSiloWrapped: false,
} as unknown as Token;

describe("AutoConvert pre-deployment gating and post-deployment auto-detection", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    supportState.autoConvertSupported = false;
    supportState.autoConvertData = false;
    supportState.autoConvertLoading = false;
    supportState.autoConvertError = false;
    supportState.redemptionSupported = false;
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("hides the AutoConvert tab in Explorer before deployment and redirects /explorer/auto-convert to Pinto", () => {
    act(() => {
      root.render(
        <MemoryRouter initialEntries={["/explorer/auto-convert"]}>
          <Routes>
            <Route path="/explorer/:tab" element={<Explorer />} />
          </Routes>
        </MemoryRouter>,
      );
    });

    expect(container.textContent).not.toContain("AutoConvert");
    expect(container.querySelector('[data-testid="pinto-explorer"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="auto-convert-explorer"]')).toBeNull();
  });

  it("shows the AutoConvert tab and renders AutoConvertExplorer automatically once deployed onchain", () => {
    supportState.autoConvertSupported = true;
    supportState.autoConvertData = true;

    act(() => {
      root.render(
        <MemoryRouter initialEntries={["/explorer/auto-convert"]}>
          <Routes>
            <Route path="/explorer/:tab" element={<Explorer />} />
          </Routes>
        </MemoryRouter>,
      );
    });

    expect(container.textContent).toContain("AutoConvert");
    expect(container.querySelector('[data-testid="auto-convert-explorer"]')).toBeTruthy();
  });

  it("does not redirect /explorer/auto-convert away on a transient RPC probe error", () => {
    supportState.autoConvertSupported = false;
    supportState.autoConvertData = undefined;
    supportState.autoConvertError = true;

    act(() => {
      root.render(
        <MemoryRouter initialEntries={["/explorer/auto-convert"]}>
          <Routes>
            <Route path="/explorer/:tab" element={<Explorer />} />
          </Routes>
        </MemoryRouter>,
      );
    });

    expect(container.querySelector('[data-testid="auto-convert-explorer"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="pinto-explorer"]')).toBeNull();
  });

  it("uses legacy Withdraw before SiloRedemption is deployed and switches to unified mode once deployed", () => {
    act(() => {
      root.render(<UnifiedWithdrawal siloToken={mockToken} onBusyChange={vi.fn()} />);
    });

    expect(container.querySelector('[data-testid="legacy-withdraw-mode"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="unified-withdraw-mode"]')).toBeNull();

    supportState.redemptionSupported = true;
    act(() => {
      root.render(<UnifiedWithdrawal siloToken={mockToken} onBusyChange={vi.fn()} />);
    });

    expect(container.querySelector('[data-testid="unified-withdraw-mode"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="legacy-withdraw-mode"]')).toBeNull();
  });

  it("pins legacy Withdraw mode while a transaction is busy and switches only after it settles", () => {
    act(() => {
      root.render(<UnifiedWithdrawal siloToken={mockToken} onBusyChange={vi.fn()} />);
    });

    act(() => {
      (container.querySelector('[data-testid="set-busy"]') as HTMLButtonElement).click();
    });

    supportState.redemptionSupported = true;
    act(() => {
      root.render(<UnifiedWithdrawal siloToken={mockToken} onBusyChange={vi.fn()} />);
    });

    // Must remain mounted in legacy mode while busy so the in-flight tx is never dropped.
    expect(container.querySelector('[data-testid="legacy-withdraw-mode"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="unified-withdraw-mode"]')).toBeNull();

    act(() => {
      (container.querySelector('[data-testid="set-idle"]') as HTMLButtonElement).click();
    });

    expect(container.querySelector('[data-testid="unified-withdraw-mode"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="legacy-withdraw-mode"]')).toBeNull();
  });
});
