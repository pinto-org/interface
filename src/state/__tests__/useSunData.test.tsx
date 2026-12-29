// @vitest-environment jsdom

import { sunQueryKeysAtom } from "@/state/protocol/sun/sun.atoms";
import { useInvalidateSun } from "@/state/useSunData";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider as JotaiProvider, createStore } from "jotai";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("useInvalidateSun", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("invalidates only configured Sun query keys when called with 'all' and never passes undefined queryKey", () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue(undefined);
    const store = createStore();
    store.set(sunQueryKeysAtom, {
      seasonTime: ["readContract", { functionName: "seasonTime" }],
      season: ["readContract", { functionName: "time" }],
    });

    let invalidateFn: ReturnType<typeof useInvalidateSun> | undefined;
    function Harness() {
      invalidateFn = useInvalidateSun();
      return null;
    }

    act(() => {
      root.render(
        <JotaiProvider store={store}>
          <QueryClientProvider client={queryClient}>
            <Harness />
          </QueryClientProvider>
        </JotaiProvider>,
      );
    });

    invalidateFn?.("all", { refetchType: "active" });

    expect(invalidateSpy).toHaveBeenCalledTimes(2);
    expect(invalidateSpy).toHaveBeenNthCalledWith(1, {
      queryKey: ["readContract", { functionName: "seasonTime" }],
      refetchType: "active",
    });
    expect(invalidateSpy).toHaveBeenNthCalledWith(2, {
      queryKey: ["readContract", { functionName: "time" }],
      refetchType: "active",
    });

    // Empty query keys are skipped rather than issuing an unscoped invalidation
    invalidateSpy.mockClear();
    store.set(sunQueryKeysAtom, { seasonTime: [], season: [] });
    act(() => {
      root.render(
        <JotaiProvider store={store}>
          <QueryClientProvider client={queryClient}>
            <Harness />
          </QueryClientProvider>
        </JotaiProvider>,
      );
    });
    invalidateFn?.("all", { refetchType: "active" });
    expect(invalidateSpy).not.toHaveBeenCalled();
  });
});
