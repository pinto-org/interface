// @vitest-environment jsdom

import { ScrollHideComponent } from "@/components/ScrollHideComponent";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

describe("ScrollHideComponent", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    Object.defineProperty(window, "scrollY", { value: 0, writable: true, configurable: true });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("hides when window scrolls past 50px and reappears at the top", () => {
    act(() => {
      root.render(
        <ScrollHideComponent>
          <span>Manage External Wallet</span>
        </ScrollHideComponent>,
      );
    });

    const wrapper = container.firstElementChild as HTMLDivElement;
    expect(wrapper.className).toContain("opacity-100");

    act(() => {
      Object.defineProperty(window, "scrollY", { value: 120, writable: true, configurable: true });
      window.dispatchEvent(new Event("scroll"));
    });
    expect(wrapper.className).toContain("opacity-0");
    expect(wrapper.className).toContain("pointer-events-none");

    act(() => {
      Object.defineProperty(window, "scrollY", { value: 10, writable: true, configurable: true });
      window.dispatchEvent(new Event("scroll"));
    });
    expect(wrapper.className).toContain("opacity-100");
  });
});
