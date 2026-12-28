// @vitest-environment jsdom

import { TokenValue } from "@/classes/TokenValue";
import { HideColumnDropdown } from "@/components/HideColumnDropdown";
import { NFTDetailModal } from "@/components/NFTDetailModal";
import CardModal from "@/components/landing/CardModal";
import PriceButton from "@/components/nav/PriceButton";
import Panel, { TabletPanel } from "@/components/ui/Panel";
import { ResponsivePopover } from "@/components/ui/ResponsivePopover";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockIsMobile = vi.hoisted(() => ({ value: true }));
vi.mock("@/hooks/display/useIsMobile", () => ({ default: () => mockIsMobile.value }));
vi.mock("@/hooks/display/useIsExtraSmall", () => ({ default: () => false }));
vi.mock("@/hooks/display/useIsTablet", () => ({ default: () => true }));
vi.mock("@/state/usePriceData", () => ({
  usePriceData: () => ({
    price: TokenValue.fromHuman(1, 6),
    deltaB: TokenValue.ZERO,
    pools: [],
    tokenPrices: new Map(),
    loading: false,
  }),
  useTwaDeltaBQuery: () => ({ data: undefined }),
  useTwaDeltaBLPQuery: () => ({ data: undefined }),
}));
vi.mock("@/state/useTokenData", () => ({
  default: () => ({ mainToken: { symbol: "PINTO", decimals: 6, address: "0x0" }, lpTokens: [] }),
}));
vi.mock("@/hooks/useNFTImage", () => ({
  useNFTImage: () => ({ imageUrl: undefined, metadata: { name: "BeaNFT #1" }, loading: false }),
}));
vi.mock("wagmi", () => ({
  useChainId: () => 8453,
  useReadContract: () => ({ data: undefined }),
}));
vi.mock("react-router-dom", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

describe("Dialog & Drawer accessibility titles", () => {
  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    // jsdom lacks matchMedia used by vaul Drawer
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("renders TabletPanel, ResponsivePopover (mobile), HideColumnDropdown (mobile), CardModal, and NFTDetailModal with valid accessible DialogTitles", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => {
        root.render(
          <>
            <Panel
              isOpen
              side="left"
              screenReaderTitle="Mobile Panel"
              toggle={() => {}}
              trigger={<button type="button">Open Mobile Panel</button>}
            >
              <div>Mobile Panel Body</div>
            </Panel>
            <TabletPanel
              isOpen
              side="right"
              screenReaderTitle="Suggested Actions"
              toggle={() => {}}
              trigger={<button type="button">Open</button>}
            >
              <div>Panel Body</div>
            </TabletPanel>
            <ResponsivePopover open onOpenChange={() => {}}>
              <ResponsivePopover.Trigger asChild>
                <button type="button">Menu</button>
              </ResponsivePopover.Trigger>
              <ResponsivePopover.Content>
                <div>Popover Body</div>
              </ResponsivePopover.Content>
            </ResponsivePopover>
            <HideColumnDropdown hiddenFields={[]} toggleColumn={() => {}} resetAllHiddenColumns={() => {}} />
            <CardModal
              isOpen
              onOpenChange={() => {}}
              cardData={{
                logo: "/logo.svg",
                title: "Pinto",
                subtitle: "Subtitle",
                definition: "Definition",
                description: "Description",
              }}
            />
            <NFTDetailModal
              isOpen
              onClose={() => {}}
              selectedNFT={{ id: 1, contractAddress: "0x0000000000000000000000000000000000000001" }}
            />
          </>,
        );
      });

      // Open HideColumnDropdown's mobile drawer via its trigger button
      const hideColumnsButton = Array.from(container.querySelectorAll("button")).find((btn) =>
        btn.textContent?.includes("Hide Columns"),
      );
      expect(hideColumnsButton).toBeTruthy();
      act(() => {
        hideColumnsButton?.click();
      });

      // Verify zero console errors or warnings (no missing DialogTitle/Description warnings, no nested button warnings).
      expect(errorSpy.mock.calls).toEqual([]);
      expect(warnSpy.mock.calls).toEqual([]);
      expect(document.body.querySelectorAll("button button")).toHaveLength(0);

      // Verify all 6 rendered dialogs have a real aria-labelledby pointing to a non-empty title element.
      const dialogs = Array.from(document.body.querySelectorAll('[role="dialog"]'));
      expect(dialogs).toHaveLength(6);

      const resolvedTitles = dialogs.map((dialog) => {
        const labelledBy = dialog.getAttribute("aria-labelledby");
        expect(labelledBy).toBeTruthy();
        const titleEl = labelledBy ? document.getElementById(labelledBy) : null;
        expect(titleEl).toBeTruthy();
        const text = titleEl?.textContent?.trim() ?? "";
        expect(text.length).toBeGreaterThan(0);
        return text;
      });

      expect(resolvedTitles).toContain("Mobile Panel");
      expect(resolvedTitles).toContain("Suggested Actions");
      expect(resolvedTitles).toContain("Menu");
      expect(resolvedTitles).toContain("Hide Columns");
      expect(resolvedTitles).toContain("Pinto");
      expect(resolvedTitles.some((t) => t.includes("#1"))).toBe(true);

      // Verify CardModal's h2 keeps its exact original typography classes without DialogTitle overrides
      const cardHeading = Array.from(document.body.querySelectorAll("h2")).find((el) => el.textContent === "Pinto");
      expect(cardHeading?.className).toBe("text-2xl sm:text-4xl leading-[1.1] font-thin text-black");

      // Render production PriceButton (mobile Panel with custom PriceTrigger) and verify zero ref warnings,
      // zero nested buttons, and single toggle invocation on click.
      const togglePrice = vi.fn();
      const priceContainer = document.createElement("div");
      document.body.appendChild(priceContainer);
      const priceRoot = createRoot(priceContainer);
      try {
        act(() => {
          priceRoot.render(<PriceButton isOpen={false} togglePanel={togglePrice} />);
        });
        expect(errorSpy.mock.calls).toEqual([]);
        expect(warnSpy.mock.calls).toEqual([]);
        expect(priceContainer.querySelectorAll("button button")).toHaveLength(0);
        const priceBtn = priceContainer.querySelector("button");
        expect(priceBtn).toBeTruthy();
        act(() => {
          priceBtn?.click();
        });
        expect(togglePrice).toHaveBeenCalledTimes(1);

        // Desktop PriceButton with a custom onClick must still both toggle the panel and run the custom callback.
        mockIsMobile.value = false;
        const desktopToggle = vi.fn();
        const desktopCustomClick = vi.fn();
        act(() => {
          priceRoot.render(<PriceButton isOpen={false} togglePanel={desktopToggle} onClick={desktopCustomClick} />);
        });
        const desktopBtn = priceContainer.querySelector("button");
        expect(desktopBtn).toBeTruthy();
        act(() => {
          desktopBtn?.click();
        });
        expect(desktopToggle).toHaveBeenCalledTimes(1);
        expect(desktopCustomClick).toHaveBeenCalledTimes(1);
      } finally {
        mockIsMobile.value = true;
        act(() => priceRoot.unmount());
        priceContainer.remove();
      }
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  });
});
