// @vitest-environment jsdom

import { TokenValue } from "@/classes/TokenValue";
import { PINTO, PINTOCBBTC } from "@/constants/tokens";
import { TotalDepositedValue } from "@/pages/silo/SiloTable";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/display/useIsMobile", () => ({
  default: () => false,
}));

// Radix Tooltip uses ResizeObserver inside Popper
class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe("TotalDepositedValue tooltip", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", MockResizeObserver);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders PINTO USD value with no info icon, opens on keyboard focus, and keeps row click behavior while blocking tooltip click propagation", () => {
    const onRowClick = vi.fn();

    act(() => {
      root.render(
        <div onClick={onRowClick}>
          <TotalDepositedValue
            token={PINTO}
            depositedUsd={TokenValue.fromHuman("129618.95", 6)}
            totalDepositedAmount={TokenValue.fromHuman("8121996.87", 6)}
            germinatingAmount={TokenValue.ZERO}
          />
        </div>,
      );
    });

    const trigger = container.querySelector("span[tabindex='0']") as HTMLElement | null;
    expect(trigger).not.toBeNull();
    expect(trigger?.textContent).toBe("$129,618.95");
    expect(container.querySelectorAll("svg").length).toBe(0);

    // Focusing trigger reveals the tooltip with exact PINTO deposited amount and no germinating subline
    act(() => {
      trigger?.focus();
    });
    const tooltip = document.body.querySelector("[role='tooltip']");
    expect(tooltip?.textContent).toContain("8,121,996.87 PINTO");
    expect(tooltip?.textContent).not.toContain("germinating");

    // Clicking either the outer Radix TooltipContent padding or inner text must NOT trigger row navigation
    const popperContent = document.body.querySelector(
      "[data-radix-popper-content-wrapper] > div",
    ) as HTMLElement | null;
    expect(popperContent).not.toBeNull();
    act(() => {
      popperContent?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onRowClick).toHaveBeenCalledTimes(0);

    const innerContent = popperContent?.firstElementChild as HTMLElement | null;
    expect(innerContent).not.toBeNull();
    act(() => {
      innerContent?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onRowClick).toHaveBeenCalledTimes(0);

    // Clicking the displayed USD value itself DOES trigger row navigation
    act(() => {
      trigger?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onRowClick).toHaveBeenCalledTimes(1);
  });

  it("formats 6-decimal PINTOcbBTC LP amounts and shows a high-contrast germinating breakdown when germinating > 0", () => {
    act(() => {
      root.render(
        <TotalDepositedValue
          token={PINTOCBBTC}
          depositedUsd={TokenValue.fromHuman("19803.88", 6)}
          totalDepositedAmount={TokenValue.fromHuman("0.003795", 18)}
          germinatingAmount={TokenValue.fromHuman("0.000500", 18)}
        />,
      );
    });

    const trigger = container.querySelector("span[tabindex='0']") as HTMLElement | null;
    act(() => {
      trigger?.focus();
    });
    const tooltip = document.body.querySelector("[role='tooltip']");
    expect(tooltip?.textContent).toContain("0.003795 PINTOcbBTC LP");
    expect(tooltip?.textContent).toContain("Includes 0.000500 germinating");

    const popperContent = document.body.querySelector("[data-radix-popper-content-wrapper] > div");
    const germinatingLine = Array.from(popperContent?.querySelectorAll("div") ?? []).find(
      (el) => el.textContent?.trim() === "Includes 0.000500 germinating",
    );
    expect(germinatingLine?.className).toContain("text-pinto-secondary");
  });

  it("handles zero balances and missing USD data cleanly", () => {
    act(() => {
      root.render(
        <TotalDepositedValue
          token={PINTO}
          depositedUsd={TokenValue.ZERO}
          totalDepositedAmount={TokenValue.ZERO}
          germinatingAmount={TokenValue.ZERO}
        />,
      );
    });

    const trigger = container.querySelector("span[tabindex='0']") as HTMLElement | null;
    expect(trigger?.textContent).toBe("$0.00");
    act(() => {
      trigger?.focus();
    });
    expect(document.body.querySelector("[role='tooltip']")?.textContent).toContain("0.00 PINTO");

    act(() => {
      root.render(
        <TotalDepositedValue
          token={PINTO}
          depositedUsd={undefined}
          totalDepositedAmount={undefined}
          germinatingAmount={TokenValue.ZERO}
        />,
      );
    });
    expect(container.textContent).toBe("-");
    expect(container.querySelector("span[tabindex='0']")).toBeNull();
  });
});
