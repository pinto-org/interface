// @vitest-environment jsdom

import LazyRouteErrorBoundary from "@/components/LazyRouteErrorBoundary";
import {
  activateDiscordLogging,
  isStaleChunkError,
  isStaleChunkErrorMessage,
  isStaleChunkReloadPending,
  isUserRejectedWalletError,
  registerGlobalErrorHandlers,
  resetStaleChunkReloadStateForTests,
  safeSerializeErrorArg,
  shouldSuppressDiscordError,
  tryReloadForStaleChunk,
} from "@/utils/error";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createMemoryStorage = () => {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    clear: () => store.clear(),
  };
};

describe("Discord error filtering and stale-chunk recovery", () => {
  beforeEach(() => {
    resetStaleChunkReloadStateForTests();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    resetStaleChunkReloadStateForTests();
    vi.restoreAllMocks();
  });

  it("suppresses known external, wallet, and exact empty-rejection alert noise", () => {
    const noisyAlerts = [
      `🚨 228326f Console error on <https://pinto.money/>:\nFailed to execute inlined telemetry script`,
      `🚨 228326f Console error on <https://pinto.money/>:\nUnhandled rejection: undefined`,
      `🚨 228326f Console error on <https://pinto.money/>:\nUnhandled rejection: null`,
      `🚨 228326f Console error on <https://pinto.money/explorer/auto-convert>:\nUnhandled rejection: Connection interrupted while trying to subscribe`,
      `🚨 d274515 Console error on <https://pinto.money/>:\nUnhandled rejection: {"code":4001,"message":"wallet must has at least one account"}`,
      `🚨 d274515 Console error on <https://pinto.money/>:\nUnhandled rejection: {"code": 4001, "message": "Request rejected"}`,
    ];

    for (const msg of noisyAlerts) {
      expect(shouldSuppressDiscordError(msg)).toBe(true);
    }
  });

  it("preserves actionable application errors, Safari null/undefined TypeErrors, and non-4001 codes", () => {
    const realAlerts = [
      `🚨 d274515 Console error on <https://pinto.money/silo>:\nUnhandled error: TypeError: Cannot read properties of undefined (reading 'bdv')`,
      `🚨 d274515 Console error on <https://pinto.money/field>:\nExecution reverted with reason: Silo: Crate balance too low.`,
      `🚨 d274515 Console error on <https://pinto.money/explorer/auto-convert>:\nUnhandled rejection: {"code":-32000,"message":"execution reverted"}`,
      // Safari genuine TypeErrors must NOT be swallowed by empty-rejection filtering
      `🚨 d274515 Console error on <https://pinto.money/silo>:\nUnhandled rejection: undefined is not an object (evaluating 'account.address')`,
      `🚨 d274515 Console error on <https://pinto.money/silo>:\nUnhandled rejection: null is not an object (evaluating 'account.address')`,
      // Non-4001 error codes must NOT be matched by 4001 prefix or nested previous code
      `🚨 d274515 Console error on <https://pinto.money/silo>:\nUnhandled rejection: {"code":40010,"message":"RPC timed out"}`,
      `🚨 d274515 Console error on <https://pinto.money/silo>:\nUnhandled rejection: {"code":-32000,"message":"execution reverted","previous":{"code":4001}}`,
      // Persistent stale-chunk error is NOT unconditionally blacklisted when no reload is pending
      `🚨 0331f88 Console error on <https://pinto.money/>:\n'text/html' is not a valid JavaScript MIME type for module script '<https://pinto.money/assets/Landing-BKbB29ME.js>'.`,
    ];

    for (const msg of realAlerts) {
      expect(shouldSuppressDiscordError(msg)).toBe(false);
    }
  });

  it("detects structured EIP-1193 code 4001 on Error instances (e.g. Coinbase Wallet SDK) without false positives", () => {
    const coinbaseRejection = Object.assign(new Error("Request rejected"), { code: 4001 });
    expect(isUserRejectedWalletError(coinbaseRejection)).toBe(true);
    expect(
      shouldSuppressDiscordError(
        `🚨 d274515 Console error on <https://pinto.money/>:\nUnhandled rejection: Request rejected`,
        ["Unhandled rejection:", coinbaseRejection],
      ),
    ).toBe(true);

    const rpcTimeout = { code: 40010, message: "RPC timed out" };
    expect(isUserRejectedWalletError(rpcTimeout)).toBe(false);

    const outerRevertWithNested4001 = {
      code: -32000,
      message: "execution reverted",
      cause: { code: 4001 },
    };
    expect(isUserRejectedWalletError(outerRevertWithNested4001)).toBe(false);

    const wrappedRejection = new Error("User rejected", { cause: { code: 4001 } });
    expect(isUserRejectedWalletError(wrappedRejection)).toBe(true);
  });

  it("detects stale chunk module and CSS preload errors across Chrome, Firefox, and Safari, scoped by origin", () => {
    const origin = "https://pinto.money";
    expect(
      isStaleChunkErrorMessage(
        "TypeError: 'text/html' is not a valid JavaScript MIME type for module script 'https://pinto.money/assets/Landing-BKbB29ME.js'.",
        origin,
      ),
    ).toBe(true);
    expect(
      isStaleChunkErrorMessage(
        "TypeError: Failed to fetch dynamically imported module: https://pinto.money/assets/Silo-123.js",
        origin,
      ),
    ).toBe(true);
    expect(
      isStaleChunkErrorMessage(
        "TypeError: error loading dynamically imported module: https://pinto.money/assets/Silo-123.js",
        origin,
      ),
    ).toBe(true);
    expect(isStaleChunkErrorMessage("TypeError: Importing a module script failed.", origin)).toBe(true);
    expect(isStaleChunkErrorMessage("Unable to preload CSS for /assets/Silo-123.css", origin)).toBe(true);

    // Unrelated third-party origin must not trigger app reload
    expect(
      isStaleChunkErrorMessage(
        "TypeError: Failed to fetch dynamically imported module: https://cdn.thirdparty.example/assets/widget.js",
        origin,
      ),
    ).toBe(false);

    // Ordinary runtime errors must not match
    expect(isStaleChunkErrorMessage("TypeError: Cannot read properties of null", origin)).toBe(false);
    expect(isStaleChunkError(new TypeError("module initialization failed"), origin)).toBe(false);
  });

  it("enforces per-build attempt cap, cooldown, clock-skew tolerance, and refuses reload without safe storage", () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();

    // First failure on build-A -> reloads once
    expect(tryReloadForStaleChunk(100_000, reload, storage, "build-A")).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(isStaleChunkReloadPending()).toBe(true);

    // Subsequent in-page error while reload is pending returns true without double-reloading
    expect(tryReloadForStaleChunk(100_500, reload, storage, "build-A")).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);

    // Simulate page reload that STILL loads broken build-A even > 60s later -> must NOT loop
    resetStaleChunkReloadStateForTests();
    expect(tryReloadForStaleChunk(250_000, reload, storage, "build-A")).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    // After a newer deploy (build-B) is loaded and cooldown passed -> allowed to reload once
    expect(tryReloadForStaleChunk(320_000, reload, storage, "build-B")).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);

    // Clock skew (stored timestamp is in the future) on a new build-C -> must NOT stay stuck
    resetStaleChunkReloadStateForTests();
    storage.setItem(
      "pinto.staleChunkReloadedAt",
      JSON.stringify({ buildId: "build-B", reloadedAt: 999_999, attempts: 1 }),
    );
    expect(tryReloadForStaleChunk(400_000, reload, storage, "build-C")).toBe(true);
    expect(reload).toHaveBeenCalledTimes(3);

    // Null storage -> refuses reload without loop protection
    resetStaleChunkReloadStateForTests();
    expect(tryReloadForStaleChunk(500_000, reload, null, "build-D")).toBe(false);
    expect(reload).toHaveBeenCalledTimes(3);

    // Throwing getItem/setItem -> refuses reload
    const throwingStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(tryReloadForStaleChunk(600_000, reload, throwingStorage, "build-E")).toBe(false);
    expect(reload).toHaveBeenCalledTimes(3);

    // Throwing window.sessionStorage getter itself -> caught safely inside tryReloadForStaleChunk
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, "sessionStorage");
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      get() {
        throw new Error("SecurityError: storage disabled");
      },
    });
    try {
      expect(() => tryReloadForStaleChunk(700_000, reload, undefined, "build-F")).not.toThrow();
      expect(tryReloadForStaleChunk(700_000, reload, undefined, "build-F")).toBe(false);
      expect(reload).toHaveBeenCalledTimes(3);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, "sessionStorage", originalDescriptor);
      }
    }
  });

  it("safely serializes errors, nested Errors, BigInts, circular refs, null-prototype objects, and undefined toJSON", () => {
    expect(safeSerializeErrorArg(new Error("boom"))).toBe("boom");
    expect(safeSerializeErrorArg({ code: 4001 })).toBe('{"code":4001}');
    expect(safeSerializeErrorArg(undefined)).toBe("undefined");
    expect(safeSerializeErrorArg(null)).toBe("null");
    expect(safeSerializeErrorArg(42n)).toBe("42");

    // Nested Error preserves message instead of "{}"
    expect(safeSerializeErrorArg({ error: new Error("reverted") })).toBe(
      '{"error":{"name":"Error","message":"reverted"}}',
    );

    // Nested BigInt serializes without requiring global BigInt.prototype.toJSON
    expect(safeSerializeErrorArg({ amount: 123n })).toBe('{"amount":"123"}');

    // Circular object preserves sibling properties instead of "[object Object]"
    const circular: Record<string, unknown> = { message: "keep-me" };
    circular.self = circular;
    expect(safeSerializeErrorArg(circular)).toBe('{"message":"keep-me","self":"[Circular]"}');

    // Shared non-circular object is NOT falsely marked circular
    const shared = { id: 1 };
    expect(safeSerializeErrorArg({ a: shared, b: shared })).toBe('{"a":{"id":1},"b":{"id":1}}');

    // Circular Error reference does not overflow stack
    const selfErr = new Error("loop") as Error & { cause?: unknown };
    selfErr.cause = selfErr;
    expect(safeSerializeErrorArg({ err: selfErr })).toBe(
      '{"err":{"name":"Error","message":"loop","cause":"[Circular]"}}',
    );

    // Null-prototype circular object never throws
    const nullProto = Object.create(null) as Record<string, unknown>;
    nullProto.reason = "oops";
    nullProto.self = nullProto;
    expect(safeSerializeErrorArg(nullProto)).toBe('{"reason":"oops","self":"[Circular]"}');

    // toJSON returning undefined MUST still return a string (never undefined)
    const undefinedJson = { toJSON: () => undefined };
    expect(typeof safeSerializeErrorArg(undefinedJson)).toBe("string");

    // Null-prototype object with toJSON returning undefined falls back safely without throwing
    const hostile = Object.assign(Object.create(null), { toJSON: () => undefined });
    expect(safeSerializeErrorArg(hostile)).toBe("[Unserializable]");
  });

  it("handles vite:preloadError, error, unhandledrejection, and Discord fetch interception end to end", () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const restoreDiscord = activateDiscordLogging({
      origin: "https://pinto.money",
      reload,
      storage,
      buildId: "build-1",
      now: () => 100_000,
      isDevOverride: () => false,
    });
    const unregister = registerGlobalErrorHandlers({
      targetWindow: window,
      origin: "https://pinto.money",
      reload,
      storage,
      buildId: "build-1",
      now: () => 100_000,
    });

    try {
      // 1. vite:preloadError carrying a real module-init bug must NOT reload and must NOT preventDefault
      const initBugEvent = new Event("vite:preloadError", { cancelable: true }) as Event & { payload?: unknown };
      initBugEvent.payload = new TypeError("module initialization failed");
      window.dispatchEvent(initBugEvent);
      expect(reload).toHaveBeenCalledTimes(0);
      expect(initBugEvent.defaultPrevented).toBe(false);

      // 2. Real application error reaches Discord fetch
      console.error("Unhandled error:", new TypeError("Cannot read properties of undefined (reading 'bdv')"));
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // 3. Coinbase Wallet SDK Error with numeric code 4001 is suppressed from Discord
      const rejectionEvent = Object.assign(new Event("unhandledrejection", { cancelable: true }), {
        reason: Object.assign(new Error("Request rejected"), { code: 4001 }),
      });
      window.dispatchEvent(rejectionEvent);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // 4. Empty unhandled rejection (undefined) is ignored
      const emptyReject = Object.assign(new Event("unhandledrejection", { cancelable: true }), {
        reason: undefined,
      });
      window.dispatchEvent(emptyReject);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // 5. vite:preloadError with stale chunk triggers ONE reload, does NOT preventDefault (preventing React.lazy .default crash),
      //    and silences subsequent React / window error reports while navigation unloads.
      const staleErr = new TypeError(
        "'text/html' is not a valid JavaScript MIME type for module script 'https://pinto.money/assets/Landing-BKbB29ME.js'.",
      );
      const stalePreload = new Event("vite:preloadError", { cancelable: true }) as Event & { payload?: unknown };
      stalePreload.payload = staleErr;
      window.dispatchEvent(stalePreload);
      expect(reload).toHaveBeenCalledTimes(1);
      expect(stalePreload.defaultPrevented).toBe(false);
      expect(isStaleChunkReloadPending()).toBe(true);

      // Simulated React + window error firing before unload -> silenced from Discord!
      console.error(staleErr);
      const followUpError = new ErrorEvent("error", {
        message: staleErr.message,
        error: staleErr,
        cancelable: true,
      });
      window.dispatchEvent(followUpError);
      expect(followUpError.defaultPrevented).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // 6. Simulate page reload where the SAME broken build-1 still fails to load the chunk:
      //    must NOT reload again AND MUST send an actionable alert to Discord!
      resetStaleChunkReloadStateForTests();
      const repeatPreload = new Event("vite:preloadError", { cancelable: true }) as Event & { payload?: unknown };
      repeatPreload.payload = staleErr;
      window.dispatchEvent(repeatPreload);
      expect(reload).toHaveBeenCalledTimes(1);
      expect(isStaleChunkReloadPending()).toBe(false);

      console.error(staleErr);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const [, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
      expect(String(init.body)).toContain("Landing-BKbB29ME.js");
    } finally {
      unregister();
      restoreDiscord();
      consoleSpy.mockRestore();
    }
  });

  it("renders a visible Reload fallback in LazyRouteErrorBoundary instead of a blank screen on persistent chunk failure", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const onReload = vi.fn();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    const BrokenLazyRoute = () => {
      throw new TypeError(
        `Failed to fetch dynamically imported module: ${window.location.origin}/assets/ProtectedLayout-BgICZ5N-.js`,
      );
    };

    try {
      act(() => {
        root.render(React.createElement(LazyRouteErrorBoundary, { onReload }, React.createElement(BrokenLazyRoute)));
      });

      expect(container.textContent).toContain("A new version of Pinto is available");
      const btn = container.querySelector("button");
      expect(btn?.textContent).toContain("Reload Page");
      act(() => {
        btn?.click();
      });
      expect(onReload).toHaveBeenCalledTimes(1);
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
      consoleSpy.mockRestore();
    }
  });
});
