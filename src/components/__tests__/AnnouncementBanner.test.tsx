// @vitest-environment jsdom

import AnnouncementBanner, {
  ANNOUNCEMENT_BANNER_HEIGHT_VAR,
  announcementHeightCss,
  renderAnnouncement,
} from "@/components/AnnouncementBanner";
import { externalLinks } from "@/constants/links";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("AnnouncementBanner", () => {
  let container: HTMLDivElement;
  let root: Root;
  const originalResizeObserver = globalThis.ResizeObserver;

  beforeEach(() => {
    document.documentElement.style.removeProperty(ANNOUNCEMENT_BANNER_HEIGHT_VAR);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.documentElement.style.removeProperty(ANNOUNCEMENT_BANNER_HEIGHT_VAR);
    globalThis.ResizeObserver = originalResizeObserver;
  });

  it("renders a visible protocol-frozen alert banner with official update links on all viewports", () => {
    expect(renderAnnouncement).toBe(true);
    expect(announcementHeightCss).toBe(`var(${ANNOUNCEMENT_BANNER_HEIGHT_VAR}, 2.5rem)`);

    act(() => {
      root.render(<AnnouncementBanner />);
    });

    const alert = container.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.className).not.toMatch(/\bhidden\b/);
    expect(alert?.textContent).toContain("Protocol Frozen.");
    expect(alert?.textContent).toContain(
      "The Pinto protocol has been paused and will be active again in several days. Please follow updates on",
    );

    const links = Array.from(container.querySelectorAll("a"));
    expect(links).toHaveLength(2);
    expect(links[0]?.getAttribute("href")).toBe(externalLinks.discord);
    expect(links[1]?.getAttribute("href")).toBe(externalLinks.twitter);
    for (const link of links) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toContain("noopener");
      expect(link.getAttribute("rel")).toContain("noreferrer");
      expect(link.textContent).toContain("(opens in new tab)");
    }
  });

  it("syncs --announcement-banner-height via ResizeObserver and resets to 0px on unmount", () => {
    let resizeCallback: ResizeObserverCallback | undefined;
    const observe = vi.fn();
    const disconnect = vi.fn();
    globalThis.ResizeObserver = class MockResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        resizeCallback = cb;
      }
      observe = observe;
      disconnect = disconnect;
      unobserve = vi.fn();
    };

    act(() => {
      root.render(<AnnouncementBanner />);
    });

    const alert = container.querySelector('[role="alert"]') as HTMLElement;
    expect(alert).not.toBeNull();
    expect(observe).toHaveBeenCalledWith(alert);

    // Simulate mobile 3-line wrapping height
    vi.spyOn(alert, "getBoundingClientRect").mockReturnValue({
      height: 74.2,
      width: 390,
      top: 0,
      left: 0,
      right: 390,
      bottom: 74.2,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    act(() => {
      resizeCallback?.([], {} as ResizeObserver);
    });
    expect(document.documentElement.style.getPropertyValue(ANNOUNCEMENT_BANNER_HEIGHT_VAR)).toBe("75px");

    act(() => root.unmount());
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.getPropertyValue(ANNOUNCEMENT_BANNER_HEIGHT_VAR)).toBe("0px");
  });
});
