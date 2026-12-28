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
import { generateChildLogger } from "@walletconnect/logger";
import { Provider as OxProvider } from "ox";
import pino from "pino/browser";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import {
  http,
  ContractFunctionExecutionError,
  ContractFunctionRevertedError,
  InternalRpcError,
  RawContractError,
  RpcRequestError,
  UserRejectedRequestError,
  createWalletClient,
  custom,
  encodeErrorResult,
  parseAbi,
  publicActions,
} from "viem";
import { base } from "viem/chains";
import { getContractError } from "viem/utils";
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
      `🚨 de07515 Console error on <https://pinto.money/overview>:\nMetaMask: Received invalid isUnlocked parameter. Please report this bug.`,
      `🚨 ff4ea02 Console error on <https://pinto.money/explorer/auto-convert>:\nError checking Cross-Origin-Opener-Policy: HTTP error! status: 429`,
      `🚨 de07515 Console error on <https://pinto.money/sPinto>:\nError checking Cross-Origin-Opener-Policy: Failed to fetch`,
      `🚨 ffc7b28 Console error on <https://pinto.money/overview>:\nThe contract function "farm" reverted with the following reason:\nOperation cancelled by the user.`,
      `🚨 de07515 Console error on <https://pinto.money/>:\nUnhandled rejection: The connection was closed.`,
      `🚨 ffc7b28 Console error on <https://pinto.money/overview>:\n{"time":1798411898645,"level":50,"msg":"No matching key. proposal: 1798411855545896"}`,
      `🚨 ffc7b28 Console error on <https://pinto.money/overview>:\n{"time":1798411898648,"level":50}`,
      `🚨 ffc7b28 Console error on <https://pinto.money/overview>:\n{"time":1798411903930,"level":50,"msg":"Pending session not found for topic a28ccd985a02a6f24cfd075aae492c873cd3d77a6c5b70a55068114c5081afb2"}`,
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
      // Unknown level-50 JSON logs, mixed-content alerts, nested cancellation strings on non-4001 RPC errors,
      // and genuine app errors must NOT be swallowed
      `🚨 ffc7b28 Console error on <https://pinto.money/overview>:\n{"time":1798411903930,"level":50,"msg":"Unexpected database error"}`,
      `🚨 ffc7b28 Console error on <https://pinto.money/overview>:\nOrder processing failed\n{"time":1798411903930,"level":50}`,
      `🚨 ffc7b28 Console error on <https://pinto.money/overview>:\nFailed to save order\nUnhandled rejection: The connection was closed.`,
      `🚨 ffc7b28 Console error on <https://pinto.money/overview>:\n{"code":-32000,"message":"execution reverted","previous":{"code":4001,"message":"Operation cancelled by the user."}}`,
      `🚨 0c13cf7 Console error on <https://pinto.money/explorer/seasons>:\nCannot convert 0.077731 to a BigInt`,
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

  it("handles vite:preloadError, error, unhandledrejection, and Discord fetch interception end to end", async () => {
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

      // 7. End-to-end check through activateDiscordLogging's real header formatting (<url:>\n):
      //    standalone noise alerts must be suppressed while mixed-content & nested-4001 RPC errors still alert.
      fetchMock.mockClear();

      // Suppressed standalone noise (15 calls -> 0 fetches)
      const farmAbi = parseAbi([
        "function farm(bytes[] data)",
        "function tractor(((address publisher, bytes data, bytes32[] operatorPasteInstrs, uint256 maxNonce, uint256 startTime, uint256 endTime) blueprint, bytes32 blueprintHash, bytes signature) requisition, bytes operatorData)",
        "function publishRequisition(((address publisher, bytes data, bytes32[] operatorPasteInstrs, uint256 maxNonce, uint256 startTime, uint256 endTime) blueprint, bytes32 blueprintHash, bytes signature) requisition)",
        "function cancelBlueprint(((address publisher, bytes data, bytes32[] operatorPasteInstrs, uint256 maxNonce, uint256 startTime, uint256 endTime) blueprint, bytes32 blueprintHash, bytes signature) requisition)",
        "error Error(string)",
      ]);
      const contractErrorOpts = {
        abi: farmAbi,
        address: "0x0000000000000000000000000000000000000001" as const,
        sender: "0x0000000000000000000000000000000000000002" as const,
        functionName: "farm",
        args: [["0x779b3c5c"]],
        docsPath: "/docs/contract/writeContract",
      };
      const makeWalletCancellation = (functionName: string, args: unknown[]) =>
        getContractError(
          new InternalRpcError(
            new RpcRequestError({
              body: {},
              error: { code: -32603, message: "Operation cancelled by the user." },
              url: "https://rpc.example",
            }),
          ),
          { ...contractErrorOpts, functionName, args },
        );
      const sampleRequisition = {
        blueprint: {
          publisher: "0x0000000000000000000000000000000000000002" as const,
          data: "0x" as const,
          operatorPasteInstrs: [] as const,
          maxNonce: 1n,
          startTime: 0n,
          endTime: 1234n,
        },
        blueprintHash: `0x${"0".repeat(64)}` as const,
        signature: "0x" as const,
      };
      console.error("MetaMask: Received invalid isUnlocked parameter. Please report this bug.");
      console.error("Error checking Cross-Origin-Opener-Policy: HTTP error! status: 429");
      console.error("Error checking Cross-Origin-Opener-Policy:", new Error("Load failed"));
      console.error(
        "Error checking Cross-Origin-Opener-Policy:",
        new TypeError("Failed to fetch", { cause: new Error("Failed to fetch") }),
      );
      console.error(
        "Unhandled rejection:",
        new Error("The connection was closed.", { cause: new Error("The connection was closed.") }),
      );
      const viemCancellation =
        'The contract function "farm" reverted with the following reason:\nOperation cancelled by the user.\n\nContract Call:\n  address: 0x0000000000000000000000000000000000000001\n  function: farm(bytes[] data)\n  args: (["0x779b3c5c"])\n  sender: 0x0000000000000000000000000000000000000002\n\nDocs: https://viem.sh/docs/contract/writeContract\nVersion: viem@2.33.1';
      console.error(viemCancellation);
      console.error(makeWalletCancellation("farm", [["0x779b3c5c"]]));
      console.error(makeWalletCancellation("tractor", [sampleRequisition, "0x"]));
      console.error(makeWalletCancellation("publishRequisition", [sampleRequisition]));
      console.error(makeWalletCancellation("cancelBlueprint", [sampleRequisition]));
      console.error("failed: ", viemCancellation);
      console.error("Unhandled rejection:", viemCancellation);
      console.error("Unhandled rejection:", "The connection was closed.");
      console.error({ time: 1798411898645, level: 50, msg: "No matching key. proposal: 1798411855545896" });
      console.error({ level: 50, time: 1798411898645, msg: "No matching key. proposal: 1798411855545896" });
      console.error({ time: 1798411898648, level: 50 });
      console.error(new Error('{"time":1798411898648,"level":50}'));
      console.error(Object.assign(new Error("Request rejected"), { code: 4001, response: { status: 200 } }));
      console.error(Object.assign(new Error("Request rejected"), { code: 4001, status: 200 }));
      console.error(
        Object.assign(new Error("Request rejected"), { cause: { code: 4001 }, response: { status: "200" } }),
      );
      console.error("Unhandled rejection:", Object.assign(new Error("The user rejected the request."), { code: 4001 }));
      console.error({
        code: 4001,
        message: "MetaMask Tx Signature: User denied transaction signature.",
      });
      console.error(
        Object.assign(new Error("MetaMask Typed Message Signature: User denied message signature."), { code: 4001 }),
      );
      console.error(Object.assign(new Error("User rejected connection"), { code: 4001 }));
      console.error(Object.assign(new Error("Signature rejected"), { code: 4001 }));
      console.error(
        getContractError(
          new UserRejectedRequestError(Object.assign(new Error("User rejected the request."), { code: 4001 })),
          contractErrorOpts,
        ),
      );
      for (const wcErr of [
        { code: 5000, message: "User rejected." },
        { code: 5001, message: "User rejected chains." },
        { code: 5002, message: "User rejected methods." },
        { code: 5003, message: "User rejected events." },
      ]) {
        // Direct WalletConnect SDK rejection object
        console.error(wcErr);
        console.error(
          getContractError(
            new UserRejectedRequestError(Object.assign(new Error(wcErr.message), { code: wcErr.code })),
            contractErrorOpts,
          ),
        );
        // Also test real Viem writeContract wrapping (Viem wraps 5001-5003 in UnknownRpcError(-1))
        const wcWalletClient = createWalletClient({
          account: "0x0000000000000000000000000000000000000002",
          chain: base,
          transport: custom({
            async request({ method }) {
              if (method === "eth_chainId") return "0x2105";
              throw wcErr;
            },
          }),
        });
        try {
          await wcWalletClient.writeContract({
            address: "0x0000000000000000000000000000000000000001",
            abi: farmAbi,
            functionName: "farm",
            args: [["0x779b3c5c"]],
            gas: 200_000n,
          });
        } catch (err) {
          console.error(err);
        }
      }
      // Real Viem HTTP transport wrapping 4001, string "4001", and WalletConnect 5000-5003 JSON-RPC rejections
      for (const httpRejection of [
        { code: 4001, message: "User rejected the request." },
        { code: "4001", message: "User rejected the request." },
        { code: 5000, message: "User rejected." },
        { code: 5001, message: "User rejected chains." },
        { code: 5002, message: "User rejected methods." },
        { code: 5003, message: "User rejected events." },
      ]) {
        const rpcFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
          const { id, method } = JSON.parse(String(init?.body ?? "{}")) as { id: number; method: string };
          return new Response(
            JSON.stringify({
              id,
              jsonrpc: "2.0",
              ...(method === "eth_chainId" ? { result: "0x2105" } : { error: httpRejection }),
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        });
        vi.stubGlobal("fetch", rpcFetch);
        let httpWriteErr: unknown;
        try {
          const httpClient = createWalletClient({
            account: "0x0000000000000000000000000000000000000002",
            chain: base,
            transport: http("https://rpc.example", { retryCount: 0 }),
          });
          await httpClient.writeContract({
            address: "0x0000000000000000000000000000000000000001",
            abi: farmAbi,
            functionName: "farm",
            args: [["0x779b3c5c"]],
            gas: 200_000n,
          });
        } catch (err) {
          httpWriteErr = err;
        } finally {
          vi.stubGlobal("fetch", fetchMock);
        }
        console.error(httpWriteErr);
      }
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), { response: new Response(null, { status: 200 }) }),
      );
      console.error(Object.assign(new Error("User rejected the request."), { code: 4001, raw: "0x" }));
      // Real Viem writeContract rejections (wrapping TransactionExecutionError with Request Arguments + Contract Call)
      for (const rpcErr of [
        { code: 4001, message: "User rejected the request." },
        { code: "4001", message: "User rejected the request." },
        {
          code: 4001,
          message: "User rejected the request.",
          data: { request: { method: "eth_sendTransaction", params: [{ data: "0x12345678" }] } },
        },
        { code: 5000, message: "User rejected." },
        { code: 4001, message: "MetaMask Tx Signature: User denied transaction signature." },
        { code: 4001, message: "Request rejected by user" },
        { code: 4001, message: "User cancelled the request." },
      ]) {
        const walletClient = createWalletClient({
          account: "0x0000000000000000000000000000000000000002",
          chain: base,
          transport: custom({
            async request() {
              throw rpcErr;
            },
          }),
        });
        let writeErr: unknown;
        try {
          await walletClient.writeContract({
            address: "0x0000000000000000000000000000000000000001",
            abi: farmAbi,
            functionName: "farm",
            args: [["0x779b3c5c"]],
            gas: 200_000n,
          });
        } catch (err) {
          writeErr = err;
        }
        console.error(writeErr);
        console.error("Error publishing requisition:", writeErr);
        console.error("Error cancelling blueprint:", writeErr);
        console.error("Combine deposits failed", writeErr);
        console.error("Silo claim error:", writeErr);
        console.error("Pods harvest error:", writeErr);
        console.error("Fertilizer rinse error:", writeErr);
        console.error("Fill order error:", writeErr);
        console.error("usePrivySync - Failed to connect:", writeErr);
      }
      console.error("Error publishing requisition:", makeWalletCancellation("publishRequisition", [sampleRequisition]));
      console.error("Combine deposits failed", makeWalletCancellation("farm", [["0x779b3c5c"]]));
      console.error(new UserRejectedRequestError(new Error("Connection request reset. Please try again.")));
      console.error(new UserRejectedRequestError(new Error("User closed modal")));
      console.error(new UserRejectedRequestError(new Error("User rejected switch after adding network.")));
      console.error(
        new UserRejectedRequestError(Object.assign(new Error("Transaction was rejected by the user"), { code: 4001 })),
      );
      // Privy SDK cancellation without numeric code 4001 (both raw and wrapped by Viem writeContract)
      const privyRejection = Object.assign(new Error("Transaction was rejected by the user"), {
        privyErrorCode: "transaction_failure",
        type: "client_error",
      });
      console.error(privyRejection);
      console.error("Error submitting swap: ", privyRejection);
      const privyWalletClient = createWalletClient({
        account: "0x0000000000000000000000000000000000000002",
        chain: base,
        transport: custom({
          async request({ method }) {
            if (method === "eth_chainId") return "0x2105";
            throw privyRejection;
          },
        }),
      });
      try {
        await privyWalletClient.writeContract({
          address: "0x0000000000000000000000000000000000000001",
          abi: farmAbi,
          functionName: "farm",
          args: [["0x779b3c5c"]],
          gas: 200_000n,
        });
      } catch (err) {
        console.error(err);
      }
      console.error('Analytics SDK: Failed to fetch {"context":"AnalyticsSDKApiError"}');
      console.error("Analytics SDK:", new TypeError("Load failed"), { context: "AnalyticsSDKApiError" });
      console.error("Analytics SDK:", new TypeError("NetworkError when attempting to fetch resource."), {
        context: "AnalyticsSDKApiError",
      });
      // Coinbase Wallet SDK 4.3.6 actual serialized rejection with docUrl
      const coinbaseSdkRejection = {
        code: 4001,
        message: "Request rejected",
        stack: undefined,
        docUrl:
          "https://docs.cloud.coinbase.com/wallet-sdk/docs/errors?version=4.3.6&code=4001&message=Request+rejected",
      };
      console.error("Unhandled rejection:", coinbaseSdkRejection);
      console.error("Error submitting swap: ", coinbaseSdkRejection);
      console.error("Warning: validateDOMNesting(...): %s cannot appear as a descendant of %s.", "p", "p");
      console.error("Warning: validateDOMNesting(...): %s cannot appear as a child of <%s>.%s", "", "p", "");
      console.error(
        "Warning: validateDOMNesting(...): Whitespace text nodes cannot appear as a child of <%s>. Make sure you don't have any extra whitespace between tags on each line of your source code.%s",
        "table",
        "\n    at table",
      );
      console.error(
        "Warning: validateDOMNesting(...): %s cannot appear as a child of <%s>.%s%s%s",
        "Whitespace text nodes",
        "table",
        " Make sure you don't have any extra whitespace between tags on each line of your source code.",
        "",
        "\n    at table",
      );
      // Serialized / deserialized Viem UserRejectedRequestError and writeContract rejection chain
      const serializedViemRejection = JSON.stringify(
        new UserRejectedRequestError(Object.assign(new Error("User rejected the request."), { code: 4001 })),
      );
      console.error(serializedViemRejection);
      console.error(JSON.parse(serializedViemRejection));
      console.error(new Error(serializedViemRejection));
      const serializedWriteClient = createWalletClient({
        account: "0x0000000000000000000000000000000000000002",
        chain: base,
        transport: custom({
          async request({ method }) {
            if (method === "eth_chainId") return "0x2105";
            throw { code: 4001, message: "User rejected the request." };
          },
        }),
      });
      try {
        await serializedWriteClient.writeContract({
          address: "0x0000000000000000000000000000000000000001",
          abi: farmAbi,
          functionName: "farm",
          args: [["0x779b3c5c"]],
          gas: 200_000n,
        });
      } catch (err) {
        const serializedChain = JSON.stringify(err);
        console.error(serializedChain);
        console.error(JSON.parse(serializedChain));
      }
      console.error(
        "Warning: validateDOMNesting(...): %s cannot appear as a child of <%s>.%s%s%s",
        "<tr>",
        "table",
        "",
        " Add a <tbody>, <thead> or <tfoot> to your code to match the DOM tree generated by the browser.",
        "\n    at tr\n    at table",
      );
      console.error(
        "Warning: validateDOMNesting(...): %s cannot appear as a descendant of %s.%s",
        "<p>",
        "<p>",
        "\n    at p\n    at div",
      );
      // Benign wallet data.origin, data.chainId, and request method metadata (both direct and Viem-wrapped)
      const rejectionWithOrigin = {
        code: 4001,
        message: "User rejected the request.",
        data: { origin: "https://pinto.money", chainId: "0x2105" },
      };
      console.error(rejectionWithOrigin);
      console.error({
        code: 4001,
        message: "User rejected the request.",
        data: { origin: "https://pinto.money", chainId: "eip155:8453" },
      });
      console.error(
        JSON.stringify({
          code: 4001,
          message: "User rejected the request.",
          data: { origin: "https://pinto.money", chainId: "eip155:8453" },
        }),
      );
      console.error({
        code: 4001,
        message: "User rejected the request.",
        data: { method: "eth_sendTransaction", chainId: "0x2105", origin: "https://pinto.money" },
      });
      console.error({
        code: 4001,
        message: "User rejected the request.",
        request: {
          method: "eth_sendTransaction",
          params: [{ to: "0x0000000000000000000000000000000000000001", data: "0x12345678" }],
          chainId: "0x2105",
          origin: "https://pinto.money",
        },
      });
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: {
              method: "eth_sendTransaction",
              params: [{ to: "0x0000000000000000000000000000000000000001", data: "0x12345678" }],
              chainId: "0x2105",
              origin: "https://pinto.money",
            },
            error: {
              code: 4001,
              message: "User rejected the request.",
              data: { method: "eth_sendTransaction", chainId: "0x2105", origin: "https://pinto.money" },
            },
            url: "https://rpc.example",
          }),
        ),
      );
      console.error({ jsonrpc: "2.0", id: 1, error: { code: 4001, message: "User rejected the request." } });
      console.error(
        JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: 4001, message: "User rejected the request." } }),
      );
      console.error({ jsonrpc: "2.0", id: "1", error: { code: 4001, message: "User rejected the request." } });
      console.error({ jsonrpc: "2.0", id: "0x1", error: { code: 4001, message: "User rejected the request." } });
      console.error({
        jsonrpc: "2.0",
        id: "0x550e8400e29b41d4a716446655440000",
        error: { code: 4001, message: "User rejected the request." },
      });
      // 32-byte 0x-prefixed hex JSON-RPC request ID (66 chars)
      console.error({
        jsonrpc: "2.0",
        id: `0x${"ab".repeat(32)}`,
        error: { code: 4001, message: "User rejected the request." },
      });
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: { method: "eth_sendTransaction", params: [] },
            error: { code: 4001, message: "User rejected the request." },
            url: "wss://rpc.example",
          }),
        ),
      );
      console.error(
        JSON.stringify({
          jsonrpc: "2.0",
          id: "550e8400-e29b-41d4-a716-446655440000",
          error: { code: 4001, message: "User rejected the request." },
        }),
      );
      const originWalletClient = createWalletClient({
        account: "0x0000000000000000000000000000000000000002",
        chain: base,
        transport: custom({
          async request({ method }) {
            if (method === "eth_chainId") return "0x2105";
            throw rejectionWithOrigin;
          },
        }),
      });
      try {
        await originWalletClient.writeContract({
          address: "0x0000000000000000000000000000000000000001",
          abi: farmAbi,
          functionName: "farm",
          args: [["0x779b3c5c"]],
          gas: 200_000n,
        });
      } catch (err) {
        console.error(err);
      }
      // Privy SDK provider_error 4001 rejection (direct and Viem-wrapped)
      const privyProviderRejection = Object.assign(new Error("The user rejected the request"), {
        type: "provider_error",
        code: 4001,
        details: {
          eipCode: 4001,
          message: "Signature rejected",
          detail: "Please try signing again.",
          retryable: true,
        },
      });
      console.error(privyProviderRejection);
      console.error(getContractError(new UserRejectedRequestError(privyProviderRejection), contractErrorOpts));
      // Safari (JavaScriptCore) and Firefox (SpiderMonkey) native Error source metadata must NOT prevent suppression
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          sourceURL: "https://pinto.money/assets/index.js",
          line: 42,
          column: 10,
        }),
      );
      console.error(
        "Unhandled rejection:",
        Object.assign(new Error("The connection was closed."), {
          sourceURL: "https://pinto.money/assets/index.js",
          fileName: "https://pinto.money/assets/index.js",
          lineNumber: 42,
          columnNumber: 10,
        }),
      );
      console.error(
        "Analytics SDK:",
        Object.assign(new TypeError("Load failed"), {
          sourceURL: "https://pinto.money/assets/index.js",
          line: 1,
          column: 1,
        }),
        { context: "AnalyticsSDKApiError" },
      );
      console.error("Unhandled rejection:", new Error(JSON.stringify({ code: 4001, message: "Request rejected" })));
      console.error(Object.assign(new Error("User rejected the request."), { code: 4001, data: "0x" }));
      console.error("Failed to switch chain:", new Error("User rejected the request."));
      console.error("Silo claim error:", "User rejected the request.");
      console.error(
        "Error submitting swap: ",
        new Error(JSON.stringify({ code: 4001, message: "User rejected the request." })),
      );
      console.error('{"context":"client"}', "Cannot safe json parse value of type undefined");
      console.error({ context: "client" }, new Error("Cannot safe json parse value of type undefined"));
      console.error({ context: "core" }, "Connection interrupted while trying to subscribe");
      const wcClientLogger = generateChildLogger(pino(), "client");
      wcClientLogger.error(new Error("Cannot safe json parse value of type undefined"));
      wcClientLogger.error("User rejected the request.");
      wcClientLogger.error({ msg: "User rejected the request." });
      console.error({ message: "User rejected the request." });
      console.error("Unhandled rejection:", { message: "User rejected the request." });
      // Plain-object rejection cause wrapped by Viem writeContract in UnknownRpcError(-1)
      const plainObjClient = createWalletClient({
        account: "0x0000000000000000000000000000000000000002",
        chain: base,
        transport: custom({
          async request({ method }) {
            if (method === "eth_chainId") return "0x2105";
            throw { message: "User rejected the request." };
          },
        }),
      });
      try {
        await plainObjClient.writeContract({
          address: "0x0000000000000000000000000000000000000001",
          abi: farmAbi,
          functionName: "farm",
          args: [["0x779b3c5c"]],
          gas: 200_000n,
        });
      } catch (err) {
        console.error(err);
      }
      // 4-argument window.onerror ("Unhandled error:", err, filename, lineno) carrying a clean 4001 rejection
      window.dispatchEvent(
        new ErrorEvent("error", {
          error: new UserRejectedRequestError(Object.assign(new Error("User rejected the request."), { code: 4001 })),
          filename: "https://pinto.money/assets/app.js",
          lineno: 42,
        }),
      );
      // Serialized Viem writeContract cancellations (String() and JSON.stringify() for 4001, "4001", and WC 5001)
      for (const rpcErr of [
        { code: 4001, message: "User rejected the request." },
        { code: "4001", message: "User rejected the request." },
        { code: 5001, message: "User rejected chains." },
      ]) {
        const serializedClient = createWalletClient({
          account: "0x0000000000000000000000000000000000000002",
          chain: base,
          transport: custom({
            async request({ method }) {
              if (method === "eth_chainId") return "0x2105";
              throw rpcErr;
            },
          }),
        });
        let writeErr: unknown;
        try {
          await serializedClient.writeContract({
            address: "0x0000000000000000000000000000000000000001",
            abi: farmAbi,
            functionName: "farm",
            args: [["0x779b3c5c"]],
            gas: 200_000n,
          });
        } catch (err) {
          writeErr = err;
        }
        console.error(String(writeErr));
        console.error(JSON.stringify(writeErr));
      }
      // Coinbase WalletLink method metadata and Viem Estimate Gas Arguments section on clean 4001 rejections
      console.error({
        code: 4001,
        message: "User rejected the request.",
        data: { method: "signEthereumTransaction" },
      });
      console.error(
        `EstimateGasExecutionError: User rejected the request.\n\nEstimate Gas Arguments:\n  from:  0x0000000000000000000000000000000000000002\n  to:    0x0000000000000000000000000000000000000001\n  data:  0x779b3c5c\n\nDocs: https://viem.sh/docs/actions/public/estimateGas\nDetails: User rejected the request.\nVersion: viem@2.33.1`,
      );
      // writeWithEstimateGas wrapper carrying a clean 4001 gas-estimation rejection
      console.error(
        new Error("Failed to write contract with gas estimation: User rejected the request.", {
          cause: new UserRejectedRequestError(Object.assign(new Error("User rejected the request."), { code: 4001 })),
        }),
      );
      // wallet_addEthereumChain 4001 rejection carrying nativeCurrency.decimals: 18
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: {
              method: "wallet_addEthereumChain",
              params: [
                {
                  chainId: "0x2105",
                  chainName: "Base",
                  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
                  rpcUrls: ["https://mainnet.base.org"],
                },
              ],
            },
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      // wallet_watchAsset 4001 rejection using Viem's object-shaped params
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: {
              method: "wallet_watchAsset",
              params: {
                type: "ERC20",
                options: {
                  address: "0x0000000000000000000000000000000000000001",
                  symbol: "PINTO",
                  decimals: 6,
                },
              },
            },
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      // Serialized Viem "Operation cancelled by the user." contract execution error (live, JSON, parsed JSON)
      const cancelledContractErr = new ContractFunctionExecutionError(
        new ContractFunctionRevertedError({
          abi: farmAbi,
          functionName: "farm",
          message: "Operation cancelled by the user.",
        }),
        {
          abi: farmAbi,
          contractAddress: "0x0000000000000000000000000000000000000001",
          args: [["0x779b3c5c"]],
          docsPath: "/docs/contract/writeContract",
          functionName: "farm",
          sender: "0x0000000000000000000000000000000000000002",
        },
      );
      console.error(cancelledContractErr);
      console.error(JSON.stringify(cancelledContractErr));
      console.error(JSON.parse(JSON.stringify(cancelledContractErr)));
      // Trailing-slash origin metadata on clean 4001 rejections (direct + Viem RpcRequestError)
      console.error({
        code: 4001,
        message: "User rejected the request.",
        data: { origin: "https://pinto.money/" },
      });
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: {
              method: "eth_sendTransaction",
              params: [{ to: "0x0000000000000000000000000000000000000001" }],
              origin: "https://pinto.money/",
            },
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      // 3-parameter eth_estimateGas with Viem state overrides (as used by useTransaction.tsx)
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: {
              method: "eth_estimateGas",
              params: [
                {
                  from: "0x0000000000000000000000000000000000000002",
                  to: "0x0000000000000000000000000000000000000001",
                  data: "0x779b3c5c",
                },
                "latest",
                {
                  "0x0000000000000000000000000000000000000003": {
                    stateDiff: {
                      "0x0000000000000000000000000000000000000000000000000000000000000001":
                        "0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
                    },
                  },
                },
              ],
            },
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      // Clean EIP-712 eth_signTypedData_v4, wallet_sendCalls (with undefined capabilities/id), and benign status strings
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: {
              method: "eth_signTypedData_v4",
              params: [
                "0x0000000000000000000000000000000000000002",
                JSON.stringify({
                  types: {
                    EIP712Domain: [{ name: "name", type: "string" }],
                    Blueprint: [{ name: "publisher", type: "address" }],
                  },
                  primaryType: "Blueprint",
                  domain: { name: "Tractor", chainId: 8453 },
                  message: { publisher: "0x0000000000000000000000000000000000000002" },
                }),
              ],
            },
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: {
              method: "wallet_sendCalls",
              params: [
                {
                  atomicRequired: true,
                  calls: [{ to: "0x0000000000000000000000000000000000000001", data: "0x779b3c5c", value: undefined }],
                  capabilities: undefined,
                  chainId: "0x2105",
                  from: "0x0000000000000000000000000000000000000002",
                  id: undefined,
                  version: "2.0.0",
                },
              ],
            },
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      for (const benignStatus of ["200 OK", "succeeded", "1"]) {
        console.error({ code: 4001, message: "User rejected the request.", response: { status: benignStatus } });
      }
      // Clean HTTP 204 No Content response on a 4001 rejection (default, cors, and basic browser response types)
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          response: new Response(null, { status: 204, statusText: "No Content" }),
        }),
      );
      for (const respType of ["cors", "basic"] as const) {
        console.error(
          Object.assign(new Error("User rejected the request."), {
            code: 4001,
            response: { status: 204, statusText: "No Content", ok: true, type: respType },
          }),
        );
        console.error(
          Object.assign(new Error("User rejected the request."), {
            code: 4001,
            response: { status: 204, ok: true, type: respType, body: null, url: "https://pinto.money/" },
          }),
        );
        const typedResponse = new Response(null, { status: 204, statusText: "No Content" });
        Object.defineProperty(typedResponse, "type", { value: respType });
        console.error(
          Object.assign(new Error("User rejected the request."), {
            code: 4001,
            response: typedResponse,
          }),
        );
      }
      // Viem fallback method wallet_sendTransaction and 2-param wallet_getCapabilities on clean 4001 rejections
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: {
              method: "wallet_sendTransaction",
              params: [
                {
                  from: "0x0000000000000000000000000000000000000002",
                  to: "0x0000000000000000000000000000000000000001",
                  data: "0x779b3c5c",
                },
              ],
            },
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: {
              method: "wallet_getCapabilities",
              params: ["0x0000000000000000000000000000000000000002", ["0x2105"]],
            },
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      // EIP-7702 authorizationList inside eth_sendTransaction on a clean 4001 rejection
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: {
              method: "eth_sendTransaction",
              params: [
                {
                  from: "0x0000000000000000000000000000000000000002",
                  to: "0x0000000000000000000000000000000000000001",
                  gas: "0xc350",
                  authorizationList: [
                    {
                      address: "0x0000000000000000000000000000000000000001",
                      chainId: "0x2105",
                      nonce: "0x1",
                      yParity: "0x1",
                      r: "0x0101010101010101010101010101010101010101010101010101010101010101",
                      s: "0x0202020202020202020202020202020202020202020202020202020202020202",
                    },
                  ],
                },
              ],
            },
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      wcClientLogger.error(new Error("Connection request reset. Please try again."));
      console.error("Connection request reset. Please try again.");
      console.error(new Error("Connection request reset. Please try again."));
      const wcPairingLogger = generateChildLogger(wcClientLogger, "pairing");
      wcPairingLogger.error(new Error("Cannot safe json parse value of type undefined"));
      const wcCoreLogger = generateChildLogger(pino(), "core");
      wcCoreLogger.error("Connection interrupted while trying to subscribe");
      wcCoreLogger.error("No matching key. proposal: 1798411855545896");
      wcCoreLogger.error(
        new Error(
          "Pending session not found for topic a28ccd985a02a6f24cfd075aae492c873cd3d77a6c5b70a55068114c5081afb2",
        ),
      );
      wcCoreLogger.error({ msg: "No matching key. proposal: 1798411855545896" });
      wcPairingLogger.error(
        "Pending session not found for topic a28ccd985a02a6f24cfd075aae492c873cd3d77a6c5b70a55068114c5081afb2",
      );
      console.error("Unhandled rejection:", new Error("Cannot safe json parse value of type undefined"));
      console.error("Unhandled rejection:", "Connection interrupted while trying to subscribe");
      console.error(new UserRejectedRequestError(new Error("accounts received is empty")));
      console.error(new UserRejectedRequestError(new Error("User denied account access.")));
      console.error(new UserRejectedRequestError(new Error("User rejected the transaction request.")));
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: { method: "eth_sendTransaction", params: [{ to: "0x0000000000000000000000000000000000000001" }] },
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: [{ method: "eth_sendTransaction", params: [{ to: "0x0000000000000000000000000000000000000001" }] }],
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      // Real Viem requestAddresses() rejection produces a method-only JSON-RPC Request body
      const requestAddressesClient = createWalletClient({
        chain: base,
        transport: custom({
          async request() {
            throw { code: 4001, message: "User rejected the request." };
          },
        }),
      });
      try {
        await requestAddressesClient.requestAddresses();
      } catch (err) {
        console.error(err);
      }
      // Ox Provider.UserRejectedRequestError (direct + Viem writeContract) and Viem simulateContract CallExecutionError
      const oxReject = new OxProvider.UserRejectedRequestError();
      console.error(oxReject);
      const oxClient = createWalletClient({
        account: "0x0000000000000000000000000000000000000002",
        chain: base,
        transport: custom({
          async request({ method }) {
            if (method === "eth_chainId") return "0x2105";
            throw oxReject;
          },
        }),
      }).extend(publicActions);
      try {
        await oxClient.writeContract({
          address: "0x0000000000000000000000000000000000000001",
          abi: farmAbi,
          functionName: "farm",
          args: [["0x779b3c5c"]],
          gas: 200_000n,
        });
      } catch (err) {
        console.error(err);
      }
      try {
        await oxClient.simulateContract({
          address: "0x0000000000000000000000000000000000000001",
          abi: farmAbi,
          functionName: "farm",
          args: [["0x779b3c5c"]],
        });
      } catch (err) {
        console.error(err);
      }
      console.error({
        time: 1798411903930,
        level: 50,
        context: "core",
        msg: "Connection interrupted while trying to subscribe",
      });
      console.error({
        time: 1798411903931,
        level: 50,
        context: "client",
        msg: "User rejected the request.",
      });
      console.error({
        time: 1798411903932,
        level: 50,
        context: "client",
        msg: "Connection request reset. Please try again.",
      });
      console.error({
        time: 1798411903933,
        level: 50,
        context: "client",
        msg: "User rejected.",
      });
      console.error({
        time: 1798411903930,
        level: 50,
        msg: "Pending session not found for topic a28ccd985a02a6f24cfd075aae492c873cd3d77a6c5b70a55068114c5081afb2",
      });
      expect(fetchMock.mock.calls).toEqual([]);

      // Actionable mixed-content, extra-argument, malformed-metadata, structured non-4001 RPC error,
      // ambiguous non-wallet strings, unrelated error causes, throwing getters, and real on-chain revert carrying encoded revert data must still alert (92 calls -> 92 fetches)
      const viemCancellationEndingWithArgs =
        'The contract function "farm" reverted with the following reason:\nOperation cancelled by the user.\n\nContract Call:\n  address: 0x0000000000000000000000000000000000000001\n  function: farm(bytes[] data)\n  args: (["0x779b3c5c"])';
      const viemCancellationEndingWithSender = `${viemCancellationEndingWithArgs}\n  sender: 0x0000000000000000000000000000000000000002`;
      const actualOnchainRevert = getContractError(
        new RawContractError({
          data: encodeErrorResult({
            abi: farmAbi,
            errorName: "Error",
            args: ["Operation cancelled by the user."],
          }),
        }),
        contractErrorOpts,
      );
      const rpcErrorWithCancellationMessage = Object.assign(new Error("Operation cancelled by the user."), {
        code: -32000,
      });
      console.error("Failed to save order\nUnhandled rejection: The connection was closed.");
      console.error("Unhandled rejection:", Object.assign(new Error("The connection was closed."), { code: -32000 }));
      console.error("Unhandled rejection:", new Error("The connection was closed.", { cause: { code: 4900 } }));
      console.error(
        "Unhandled rejection:",
        new Error("The connection was closed.", { cause: new Error("Order submission failed") }),
      );
      console.error(Object.assign(new Error("Operation cancelled by the user."), { data: { data: "0x12345678" } }));
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          data: { originalError: { data: "0x08c379a0" } },
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          data: { originalError: { message: "execution reverted: transfer failed" } },
        }),
      );
      console.error(
        new Error("Operation cancelled by the user.", {
          cause: new Error("Failed to save order"),
        }),
      );
      console.error(
        new Error('{"time":1798411898645,"level":50}', {
          cause: new Error("Underlying session failure"),
        }),
      );
      const unrelatedThrowingGetterErr = new Error("Order failed");
      Object.defineProperty(unrelatedThrowingGetterErr, "data", {
        get() {
          throw new Error("getter exploded");
        },
      });
      console.error(unrelatedThrowingGetterErr);
      const cancellationThrowingGetterErr = new Error("Operation cancelled by the user.");
      Object.defineProperty(cancellationThrowingGetterErr, "data", {
        get() {
          throw new Error("getter exploded");
        },
      });
      console.error(cancellationThrowingGetterErr);
      console.error({ time: 1798411898645, level: 50, extra: "unexpected" });
      console.error("Order processing failed\n", { time: 1798411903930, level: 50 });
      console.error({
        code: -32000,
        message: "execution reverted",
        previous: { code: 4001, message: "Operation cancelled by the user." },
      });
      console.error(rpcErrorWithCancellationMessage);
      console.error(actualOnchainRevert);
      console.error("Operation cancelled by the user.\nFailed to save order");
      console.error(viemCancellation, "Failed to save order");
      console.error(viemCancellationEndingWithArgs, "Failed to save order");
      console.error(viemCancellationEndingWithSender, "Failed to save order");
      console.error(`${viemCancellationEndingWithArgs} Failed to save order`);
      console.error(
        'The contract function "farm" reverted with the following reason:\nOperation cancelled by the user.\n\nContract Call:\n  address: 0x0000000000000000000000000000000000000001\n  Failed to save order',
      );
      console.error(
        'The contract function "farm" reverted with the following reason:\nOperation cancelled by the user.\n\nVersion: viem@Failed-to-save-order',
      );
      console.error(
        'The contract function "farm" reverted with the following reason:\nOperation cancelled by the user.\n\nVersion: viem@2.33.1Failed',
      );
      console.error(
        'The contract function "farm" reverted with the following reason:\nOperation cancelled by the user.\n\nDocs: https://viem.sh/Failed-to-save-order',
      );
      console.error(
        'The contract function "farm" reverted with the following reason:\nOperation cancelled by the user.\n\nDocs: <https://viem.sh/docs/contract/writeContract',
      );
      console.error({
        time: 1798411898645,
        level: 50,
        msg: "No matching key. proposal: 1798411855545896 Failed to save order",
      });
      console.error({
        time: 1798411903930,
        level: 50,
        msg: "Pending session not found for topic a28ccd985a02a6f24cfd075aae492c873cd3d77a6c5b70a55068114c5081afb2 Failed to save order",
      });
      const structuredRevertPayload = { code: -32000, message: "execution reverted", data: "0x08c379a0" };
      console.error(
        new Error("Operation cancelled by the user.", {
          cause: { details: "execution reverted: transfer failed" },
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), { previous: structuredRevertPayload }),
      );
      console.error(new AggregateError([structuredRevertPayload], "Operation cancelled by the user."));
      console.error("Unhandled rejection:", new Error("The connection was closed.", { cause: { status: 429 } }));
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          details: "execution reverted: insufficient funds",
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          status: 503,
          cause: { code: 4001 },
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          data: [{ code: -32000, message: "execution reverted" }],
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          response: { status: 503 },
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          details: { code: -32000, message: "execution reverted" },
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          details: [{ code: -32000, message: "execution reverted" }],
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          response: { status: "503" },
        }),
      );
      console.error(
        "Unhandled rejection:",
        Object.assign(new Error("The connection was closed."), { statusCode: "429" }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          response: { status: 503 },
          cause: { code: 4001 },
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          data: "0x08c379a0",
          cause: { code: 4001 },
        }),
      );
      console.error(new Error("Order failed"), { code: 4001 });
      console.error({ code: 4001, response: { status: 503 } });
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          cause: { code: 4001 },
          details: "execution reverted: transfer failed",
        }),
      );
      const revertSayingUserRejected = getContractError(
        new RawContractError({
          data: encodeErrorResult({
            abi: farmAbi,
            errorName: "Error",
            args: ["User rejected the request."],
          }),
        }),
        contractErrorOpts,
      );
      const decodedRevertItem = (actualOnchainRevert.cause as { data?: unknown }).data;
      console.error(revertSayingUserRejected);
      console.error(Object.assign(new Error("User rejected the request"), { code: 4001, response: { status: 503 } }));
      console.error(Object.assign(new Error("Operation cancelled by the user."), { data: [decodedRevertItem] }));
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          reason: { code: -32000, message: "execution reverted" },
        }),
      );
      console.error(
        "Unhandled rejection:",
        Object.assign(new Error("Request rejected.\nexecution reverted: transfer failed"), { code: 4001 }),
      );
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          details: "execution reverted: insufficient funds",
        }),
      );
      console.error(new Error("Order failed"), "User rejected the request.");
      console.error(
        getContractError(
          new UserRejectedRequestError(
            new RawContractError({
              data: encodeErrorResult({
                abi: farmAbi,
                errorName: "Error",
                args: ["User rejected the request."],
              }),
            }),
          ),
          contractErrorOpts,
        ),
      );
      console.error("Request rejected");
      console.error("Transaction rejected");
      console.error("Connection rejected");
      console.error("Rejected transaction");
      console.error("Rejected request");
      console.error("Rejected signature");
      console.error("execution reverted: insufficient funds", new Error("Operation cancelled by the user."));
      console.error("Error HTTP 503:", new Error("Operation cancelled by the user."));
      console.error("Failed with HTTP 500:", new Error("Operation cancelled by the user."));
      console.error("Error execution reverted:", new Error("Operation cancelled by the user."));
      console.error("Order failed", new Error("Operation cancelled by the user."));
      console.error(Object.assign(new Error(), { name: "RpcRequestError", message: undefined, code: -32000 }));
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          receipt: { status: "reverted" },
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          receipt: { status: "0x0" },
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          receipt: { status: 0 },
        }),
      );
      const sampleTxHash = `0x${"ab".repeat(32)}`;
      console.error(
        new Error("Operation cancelled by the user.", {
          cause: { transactionHash: sampleTxHash, status: 0 },
        }),
      );
      console.error(
        new Error("Operation cancelled by the user.", {
          cause: { transactionHash: sampleTxHash, status: "0x0" },
        }),
      );
      console.error({ time: 1798411903930, level: 50, context: "core", msg: "RPC failed with HTTP 503" });
      console.error(
        JSON.stringify({
          time: 1798411903930,
          level: 50,
          msg: { code: -32000, message: "execution reverted" },
          context: "client",
        }),
      );
      console.error(
        "Unhandled rejection:",
        new Error(JSON.stringify({ code: 4001, message: "Request rejected" }), { cause: { status: 503 } }),
      );
      console.error({ level: 50, context: "rpc", code: -32000, msg: "execution reverted" });
      console.error(
        JSON.stringify({
          time: 1798411903930,
          level: 50,
          context: "rpc",
          code: -32000,
          msg: "insufficient funds",
        }),
      );
      console.error("Order failed", { level: 50, context: "client", time: 10 });
      console.error(
        new Error("Operation cancelled by the user.", {
          cause: { err: { code: -32000, msg: "execution reverted" } },
        }),
      );
      console.error(
        Object.assign(new Error("Connection interrupted while trying to subscribe"), {
          response: { status: 503 },
        }),
      );
      console.error(
        Object.assign(new Error("Connection interrupted while trying to subscribe"), {
          code: -32000,
          data: "0x08c379a0",
        }),
      );
      console.error(
        JSON.stringify({
          time: 123,
          level: 50,
          context: "core",
          msg: "Connection interrupted while trying to subscribe",
          err: { code: -32000, message: "execution reverted" },
        }),
      );
      console.error("Order failed", new Error("Connection interrupted while trying to subscribe"));
      console.error(
        new Error("Operation cancelled by the user.", {
          cause: { msg: { code: -32000, message: "execution reverted" } },
        }),
      );
      console.error(
        new Error("Operation cancelled by the user.", {
          cause: { data: { result: "0x08c379a0" } },
        }),
      );
      console.error(
        new Error("Operation cancelled by the user.", {
          cause: { data: { transactionHash: sampleTxHash, return: "0x08c379a0" } },
        }),
      );
      console.error("Unhandled rejection:", Object.assign(new Error("undefined"), { status: 503 }));
      console.error(new Error("Operation cancelled by the user.", { cause: "execution reverted: transfer failed" }));
      console.error(
        new Error("Operation cancelled by the user.", {
          cause: { response: { body: { error: { code: -32000, message: "execution reverted" } } } },
        }),
      );
      console.error("Transaction failed\nUnhandled rejection: undefined");
      console.error(
        "Unhandled rejection:",
        Object.assign(new Error("Operation cancelled by the user."), {
          cause: { method: "eth_call", params: [], error: { code: -32000, message: "execution reverted" } },
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          response: { body: '{"error":{"code":-32000,"message":"execution reverted"}}' },
        }),
      );
      console.error("Order failed\nMetaMask: Received invalid isUnlocked parameter. Please report this bug.");
      console.error("Checkout failed\nError checking Cross-Origin-Opener-Policy: Failed to fetch");
      // Regression tests for JSON-stringified RPC failures in response/previous/errors, non-enumerable data,
      // invalid Viem Request body payloads, and WalletConnect logger carrying real errors
      const nestedRevert = { code: -32000, message: "execution reverted" };
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          response: JSON.stringify({ error: nestedRevert }),
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          previous: JSON.stringify(nestedRevert),
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          errors: JSON.stringify([nestedRevert]),
        }),
      );
      console.error(
        Object.defineProperty(new Error("Operation cancelled by the user."), "data", {
          value: nestedRevert,
        }),
      );
      console.error(
        new Error(
          'Operation cancelled by the user.\nRequest body: {"error":{"code":-32000,"message":"execution reverted"}}',
        ),
      );
      console.error(
        new Error('User rejected the request.\nRequest body: {"error":{"code":-32000,"message":"execution reverted"}}'),
      );
      console.error({ context: "client", code: -32000 }, new Error("Cannot safe json parse value of type undefined"));
      wcClientLogger.error(new Error("Unexpected session write error"));
      wcClientLogger.error(new Error("Cannot safe json parse value of type undefined", { cause: nestedRevert }));
      wcCoreLogger.error({ msg: "No matching key. proposal: 1798411855545896", extra: "unexpected" });
      wcCoreLogger.error(
        new Error(
          "Pending session not found for topic a28ccd985a02a6f24cfd075aae492c873cd3d77a6c5b70a55068114c5081afb2",
          { cause: nestedRevert },
        ),
      );
      // Regression tests for revertData, returnData, and revertReason on code-4001 writeContract errors
      for (const rpcRevertErr of [
        { code: 4001, message: "User rejected the request.", revertData: "0x08c379a0" },
        { code: 4001, message: "User rejected the request.", returnData: "0x08c379a0" },
        { code: 4001, message: "User rejected the request.", revertReason: "Silo: Crate balance too low." },
      ]) {
        const walletClient = createWalletClient({
          account: "0x0000000000000000000000000000000000000002",
          chain: base,
          transport: custom({
            async request() {
              throw rpcRevertErr;
            },
          }),
        });
        try {
          await walletClient.writeContract({
            address: "0x0000000000000000000000000000000000000001",
            abi: farmAbi,
            functionName: "farm",
            args: [["0x779b3c5c"]],
            gas: 200_000n,
          });
        } catch (err) {
          console.error(err);
        }
      }
      // Regression tests for failed receipts with status false / "0x00", blacklist URL poisoning, and mixed blacklist + RPC revert
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          receipt: { status: false },
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          receipt: { status: "0x00" },
        }),
      );
      console.error("AnalyticsSDKApiError", Object.assign(new Error("execution reverted"), { code: -32000 }));
      console.error("AnalyticsSDKApiError", JSON.stringify({ code: -32000, message: "execution reverted" }));
      console.error('AnalyticsSDKApiError\n{"code":-32000,"message":"execution reverted"}');
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          receipt: JSON.stringify({ status: "0x0" }),
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          response: { body: { error: { message: ["execution reverted"] } } },
        }),
      );
      // Regression tests for plain-text raw/result/return, hex arrays, status text, and errorCode
      for (const extra of [
        { data: { result: "execution reverted: insufficient funds" } },
        { cause: { response: { status: "503 Service Unavailable" } } },
        {
          response: { body: JSON.stringify({ error: { data: { result: "execution reverted: insufficient funds" } } }) },
        },
        { cause: { errorCode: -32000 } },
        { data: { result: ["0x08c379a0"] } },
        { data: { return: "execution reverted: insufficient funds" } },
        { data: { raw: "execution reverted: insufficient funds" } },
        { status: "failure" },
        { statusCode: 600 },
        { cause: { httpStatus: 503 } },
        { cause: { response: { body: { detail: "execution reverted: insufficient funds" } } } },
        { response: new Response(null, { status: 429 }) },
        { response: new Response(null, { status: 503 }) },
        { cause: Object.create({ code: -32000 }) },
        {
          cause: new (class extends Error {
            get code() {
              return -32000;
            }
          })(),
        },
        {
          cause: new (class extends Error {
            get response() {
              return { status: 503 };
            }
          })(),
        },
        {
          cause: new (class extends Error {
            get data() {
              return { code: -32000, message: "execution reverted" };
            }
          })(),
        },
        {
          cause: new ErrorEvent("error", {
            error: Object.assign(new Error("execution reverted"), { code: -32000 }),
          }),
        },
        {
          cause: AbortSignal.abort(Object.assign(new Error("execution reverted"), { code: -32000 })),
        },
        {
          cause: new (class extends Error {
            get originalError() {
              throw new Error("getter exploded");
            }
          })(),
        },
        {
          cause: new (class {
            method = "eth_sendTransaction";
            get code() {
              return -32000;
            }
            get message() {
              return "execution reverted";
            }
          })(),
        },
        {
          response: Response.error(),
        },
        {
          data: { args: [{ code: -32000, message: "execution reverted", data: "0x08c379a0" }] },
        },
        { details: '["execution reverted: insufficient funds"]' },
        { details: '["0x08c379a0"]' },
        { details: '["503 Service Unavailable"]' },
        { revertData: new Uint8Array([8, 195, 121, 160]) },
        { revertData: [8, 195, 121, 160] },
        { revertData: JSON.stringify([8, 195, 121, 160]) },
        { revertData: JSON.stringify(new Uint8Array([8, 195, 121, 160])) },
        { revertData: JSON.stringify({ data: JSON.stringify([8, 195, 121, 160]) }) },
        { revertData: JSON.parse(JSON.stringify(new Uint8Array([8, 195, 121, 160]))) },
        { revertData: { type: "Buffer", data: [8, 195, 121, 160] } },
        { error: -32000 },
        { reverted: true },
        { transactionReceipt: { status: 0 } },
        { data: { reverted: true, error: -32000 } },
        { response: { ok: false, status: 0 } },
        { originalError: -32000 },
        { errors: [-32603] },
        { errors: "[-32603]" },
        { errors: [[-32603]] },
        {
          cause: new (class extends Error {
            get transactionReceipt() {
              return { status: 0 };
            }
          })(),
        },
        {
          cause: new (class extends Error {
            get message() {
              return JSON.stringify({ code: -32000, message: "execution reverted" });
            }
          })(),
        },
        { details: JSON.stringify([[[[[[[[[[{ code: -32000, message: "execution reverted" }]]]]]]]]]]) },
      ]) {
        console.error(Object.assign(new Error("Operation cancelled by the user."), extra));
      }
      // Throwing .error or .message getter on an actionable error must NEVER be dropped
      console.error(
        Object.defineProperty(Object.assign(new Error("Write failed"), { code: -32000 }), "error", {
          get() {
            throw new Error("getter exploded");
          },
        }),
      );
      console.error(
        Object.defineProperty(Object.assign(new Error("Write failed"), { code: -32000 }), "message", {
          get() {
            throw new Error("message getter exploded");
          },
        }),
      );
      console.error(
        "Warning: validateDOMNesting(...): <p> cannot appear as a descendant of <p>.\nRPC failed with HTTP 503",
      );
      console.error(
        "Warning: validateDOMNesting(...): <p> cannot appear as a descendant of <p>. RPC failed with HTTP 503",
      );
      console.error("Analytics SDK: Database exploded", { context: "AnalyticsSDKApiError" });
      console.error({ code: 5000, message: "Session settlement failed" });
      console.error(
        new Error("Failed to execute inlined telemetry script", { cause: new Error("Failed to save order") }),
      );
      console.error("Analytics SDK:", new Error("Failed to fetch", { cause: new Error("Order failed") }), {
        context: "AnalyticsSDKApiError",
      });
      console.error(
        "Warning: validateDOMNesting(...): %s cannot appear as a descendant of %s.",
        "p",
        "p",
        new Error("Order failed"),
      );
      console.error(
        "Warning: validateDOMNesting(...): %s cannot appear as a descendant of %s.",
        "p",
        "p",
        '{"code":-32000,"message":"execution reverted"}',
      );
      console.error("Warning: validateDOMNesting(...): %s cannot appear as a descendant of <%s>.", "<p>", "p", "503");
      console.error(503, new Error("Operation cancelled by the user."));
      console.error(-32000, new Error("Operation cancelled by the user."));
      window.dispatchEvent(
        new ErrorEvent("error", {
          error: Object.assign(new Error("User rejected the request."), { code: 4001, response: { status: 503 } }),
          filename: "https://pinto.money/assets/app.js",
          lineno: 42,
        }),
      );
      // eth_subscription notifications and non-outgoing request-shaped objects carrying RPC errors must never be suppressed
      console.error({
        code: 4001,
        message: "User rejected the request.",
        notification: {
          jsonrpc: "2.0",
          method: "eth_subscription",
          params: { error: { code: -32000, message: "subscription failed" } },
        },
      });
      console.error({
        code: 4001,
        message: "User rejected the request.",
        data: {
          jsonrpc: "2.0",
          method: "eth_subscription",
          params: { error: { code: -32000, message: "subscription failed" } },
        },
      });
      console.error({
        code: 4001,
        message: "User rejected the request.",
        body: {
          jsonrpc: "2.0",
          method: "eth_subscription",
          params: { error: { code: -32000, message: "subscription failed" } },
        },
      });
      console.error({
        code: 4001,
        message: "User rejected the request.",
        cause: {
          method: "eth_call",
          params: [{ error: { code: -32000 } }],
        },
      });
      // Explicit revert evidence must remain actionable even when the revert reason text matches wallet cancellation phrases
      console.error({
        code: 4001,
        message: "User rejected the request.",
        data: { revertReason: "Transaction rejected" },
      });
      console.error({
        code: 4001,
        message: "User rejected the request.",
        data: { revertMessage: "User rejected the request." },
      });
      console.error({
        code: 4001,
        message: "User rejected the request.",
        data: { returnData: "Transaction rejected" },
      });
      // response.body, payload, and non-eth subscription notifications with embedded RPC errors must never be suppressed
      const walletSubEvent = {
        jsonrpc: "2.0",
        method: "wallet_subscription",
        params: [{ error: { code: -32000, message: "execution reverted" } }],
      };
      console.error(new Error("User rejected the request.", { cause: { response: { body: walletSubEvent } } }));
      console.error(
        new Error("User rejected the request.", { cause: { response: { body: JSON.stringify(walletSubEvent) } } }),
      );
      console.error(new Error("User rejected the request.", { cause: { payload: walletSubEvent } }));
      // Nonzero BigInt revert data and numeric RPC failure fields must remain actionable
      console.error(Object.assign(new Error("User rejected the request."), { revertData: 1234n }));
      console.error(Object.assign(new Error("User rejected the request."), { error: -32000n }));
      // Negative/BigInt status codes and reverted receipts inside request params must remain actionable
      console.error(
        Object.assign(new Error("User rejected the request."), { code: 4001, response: { statusCode: -32603 } }),
      );
      console.error(Object.assign(new Error("User rejected the request."), { code: 4001, response: { status: 503n } }));
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          request: { method: "eth_sendTransaction", params: [{ transactionReceipt: { status: "0x0" } }] },
        }),
      );
      // Direct receipt-shaped objects and numeric error codes inside request params, plus non-plain WC prefix objects
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          request: {
            method: "eth_sendTransaction",
            params: [{ transactionHash: sampleTxHash, status: "0x0" }],
          },
        }),
      );
      const failedReceiptViemErr = new UserRejectedRequestError(
        new RpcRequestError({
          body: { method: "eth_sendTransaction", params: [{ transactionHash: sampleTxHash, status: "0x0" }] },
          error: { code: 4001, message: "User rejected the request." },
          url: "https://rpc.example",
        }),
      );
      console.error(failedReceiptViemErr);
      console.error(JSON.stringify(failedReceiptViemErr));
      console.error(JSON.parse(JSON.stringify(failedReceiptViemErr)));
      console.error({
        code: 4001,
        message: "User rejected the request.",
        data: { request: { method: "eth_sendTransaction", params: [-32000] } },
      });
      console.error({
        code: 4001,
        message: "User rejected the request.",
        data: {
          request: {
            method: "eth_sendTransaction",
            params: [{ response: { body: { message: "execution reverted: transfer failed" } } }],
          },
        },
      });
      console.error({
        code: 4001,
        message: "User rejected the request.",
        data: {
          request: {
            method: "eth_sendTransaction",
            params: [{ response: { errorMessage: "execution reverted: insufficient funds" } }],
          },
        },
      });
      // Any non-transaction keys inside eth_sendTransaction params (raw, message, result, reason, invalid type) must alert
      const encodedRevertRaw = encodeErrorResult({
        abi: parseAbi(["error Error(string)"]),
        errorName: "Error",
        args: ["insufficient funds"],
      });
      for (const badParams of [
        [{ raw: encodedRevertRaw }],
        [{ message: "nonce too low" }],
        [{ result: encodedRevertRaw }],
        [{ reason: "RPC failed with HTTP 503" }],
        [{ type: { code: -32603, message: "execution reverted" } }],
      ]) {
        const body = { method: "eth_sendTransaction", params: badParams };
        console.error(
          new UserRejectedRequestError(
            new RpcRequestError({
              body,
              error: { code: 4001, message: "User rejected the request." },
              url: "https://rpc.example",
            }),
          ),
        );
        console.error({ code: 4001, message: "User rejected the request.", request: body });
      }
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          request: { method: "eth_sendTransaction", params: [{ originalError: -32000 }] },
        }),
      );
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          request: {
            method: "eth_sendTransaction",
            params: [{ originalError: { message: "execution reverted: transfer failed" } }],
          },
        }),
      );
      console.error(
        Object.assign(
          Object.create({
            get status() {
              return 503;
            },
          }),
          { context: "client" },
        ),
        { code: 4001, message: "User rejected the request." },
      );
      // Non-allowlisted failure status strings, boolean failure flags, and spoofed eth_signTypedData_v4 JSON must alert
      for (const statusCode of ["HTTP 503", "0", "0x1f7", "INTERNAL_SERVER_ERROR", "ERR_NETWORK"]) {
        console.error({ code: 4001, message: "User rejected the request.", response: { statusCode } });
      }
      console.error({ code: 4001, message: "User rejected the request.", isSuccess: false });
      console.error({ code: 4001, message: "User rejected the request.", txFailed: true });
      const spoofedTypedDataReq = {
        method: "eth_signTypedData_v4",
        params: [
          "0x0000000000000000000000000000000000000002",
          JSON.stringify({ error: { code: -32000, message: "nonce too low" } }),
        ],
      };
      console.error(
        JSON.stringify({ code: 4001, message: "User rejected the request.", request: spoofedTypedDataReq }),
      );
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: spoofedTypedDataReq,
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      // EIP-712 typed data with valid field names but an injected RPC error object in a declared address field must alert
      console.error(
        new UserRejectedRequestError(
          new RpcRequestError({
            body: {
              method: "eth_signTypedData_v4",
              params: [
                "0x0000000000000000000000000000000000000002",
                JSON.stringify({
                  types: {
                    EIP712Domain: [{ name: "name", type: "string" }],
                    Blueprint: [{ name: "publisher", type: "address" }],
                  },
                  primaryType: "Blueprint",
                  domain: { name: "Tractor", chainId: 8453 },
                  message: { publisher: { error: { code: -32000, message: "nonce too low" } } },
                }),
              ],
            },
            error: { code: 4001, message: "User rejected the request." },
            url: "https://rpc.example",
          }),
        ),
      );
      // Native HTTP 200 Response with an uninspected body (could contain JSON-RPC error -32000) must remain actionable
      console.error(
        Object.assign(new Error("Operation cancelled by the user."), {
          response: new Response(JSON.stringify({ error: { code: -32000, message: "execution reverted" } }), {
            status: 200,
          }),
        }),
      );
      // Explicit revert / RPC failure error names on nested causes must remain actionable
      for (const failureName of [
        "ExecutionRevertedError",
        "NonceTooLowError",
        "TransactionRejectedRpcError",
        "TransactionReceiptNotFoundError",
      ]) {
        console.error(new Error("Operation cancelled by the user.", { cause: { name: failureName } }));
      }
      // Actionable failure metadata on top-level Errors must be preserved (never leaking cookies, auth headers, tokens, or API keys)
      const enrichedFailure = Object.assign(new Error("User rejected the request."), {
        code: 4001,
        token: "SECRET_TOKEN",
        idToken: "SECRET_ID_TOKEN",
        clientSecret: "SECRET_CLIENT",
        data: JSON.stringify({ access_token: "SECRET_ACCESS", password: "SECRET_PASSWORD" }),
        response: { status: 503, headers: { authorization: "Bearer top-secret" } },
        details: { code: -32000, message: "execution reverted" },
        cause: new Error(
          "HTTP 429 at https://base-mainnet.g.alchemy.com/v2/alcht_SUPER_SECRET_KEY?apiKey=xyz; Cookie: theme=light; sid=COOKIE_SECRET; Authorization: Token AUTH_TOKEN_SECRET; X-API-Key: XAPI_SECRET",
        ),
      });
      console.error(enrichedFailure);
      const getLastPayloadContent = () => {
        const args = (fetchMock.mock.calls as unknown[][])[fetchMock.mock.calls.length - 1];
        const init = args?.[1] as { body?: string } | undefined;
        return (JSON.parse(init?.body ?? "{}") as { content?: string }).content ?? "";
      };
      const enrichedContent = getLastPayloadContent();
      expect(enrichedContent).toContain("503");
      expect(enrichedContent).toContain("-32000");
      expect(enrichedContent).toContain("execution reverted");
      for (const secret of [
        "top-secret",
        "alcht_SUPER_SECRET_KEY",
        "apiKey=xyz",
        "SECRET_TOKEN",
        "SECRET_ID_TOKEN",
        "SECRET_CLIENT",
        "SECRET_ACCESS",
        "SECRET_PASSWORD",
        "COOKIE_SECRET",
        "AUTH_TOKEN_SECRET",
        "XAPI_SECRET",
      ]) {
        expect(enrichedContent).not.toContain(secret);
      }
      // Outbound redaction must also scrub plain-object authorization headers and Viem RPC URL API keys
      console.error({ status: 401, headers: { authorization: "Bearer PLAIN_OBJ_SECRET", "x-api-key": "PLAIN_XAPI" } });
      const plainObjContent = getLastPayloadContent();
      expect(plainObjContent).not.toContain("PLAIN_OBJ_SECRET");
      expect(plainObjContent).not.toContain("PLAIN_XAPI");
      console.error(
        new RpcRequestError({
          body: { method: "eth_call", params: [] },
          error: { code: -32000, message: "rate limited" },
          url: "https://base-mainnet.g.alchemy.com/v2/VIEM_URL_SECRET_KEY",
        }),
      );
      expect(getLastPayloadContent()).not.toContain("VIEM_URL_SECRET_KEY");
      // 4001 errors carrying previous.code, response.body.error, or raw revert data must preserve that evidence
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          previous: { code: -32000 },
        }),
      );
      expect(getLastPayloadContent()).toContain("-32000");
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          response: { body: { error: { code: -32603, message: "internal failure" } } },
        }),
      );
      expect(getLastPayloadContent()).toContain("-32603");
      expect(getLastPayloadContent()).toContain("internal failure");
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          raw: "0x08c379a0deadbeef",
        }),
      );
      expect(getLastPayloadContent()).toContain("0x08c379a0deadbeef");
      // JSON-encoded data revert and plaintext response.body failure must preserve sanitized evidence
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          data: JSON.stringify({ code: -32000, message: "execution reverted", access_token: "HIDDEN_DATA_TOKEN" }),
        }),
      );
      const jsonDataContent = getLastPayloadContent();
      expect(jsonDataContent).toContain("-32000");
      expect(jsonDataContent).toContain("execution reverted");
      expect(jsonDataContent).not.toContain("HIDDEN_DATA_TOKEN");
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          response: { status: 503, body: "503 Service Unavailable" },
        }),
      );
      expect(getLastPayloadContent()).toContain("503 Service Unavailable");
      // Quoted cookies, escaped JSON credentials, and header page URL query tokens must be redacted without mangling DeFi token errors
      window.history.replaceState({}, "", "/overview?tab=silo&access_token=PAGE_URL_SECRET#id_token=HASH_SECRET");
      console.error({
        msg: 'Cookie: "theme=light; sid=QUOTED_COOKIE_SECRET"',
        nested: JSON.stringify({ access_token: "ESCAPED_JSON_SECRET", password: "ESCAPED_PASSWORD" }),
        revert: "Silo: Token not whitelisted. Insufficient token balance. Unsupported token: PINTO",
      });
      const redactedHeaderAndBody = getLastPayloadContent();
      expect(redactedHeaderAndBody).not.toContain("PAGE_URL_SECRET");
      expect(redactedHeaderAndBody).not.toContain("HASH_SECRET");
      expect(redactedHeaderAndBody).not.toContain("QUOTED_COOKIE_SECRET");
      expect(redactedHeaderAndBody).not.toContain("ESCAPED_JSON_SECRET");
      expect(redactedHeaderAndBody).not.toContain("ESCAPED_PASSWORD");
      expect(redactedHeaderAndBody).toContain("tab=silo");
      expect(redactedHeaderAndBody).toContain(
        "Silo: Token not whitelisted. Insufficient token balance. Unsupported token: PINTO",
      );
      window.history.replaceState({}, "", "/");
      // 4001 error carrying data.originalError.code = -32000 must preserve -32000 in Discord alert
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          data: { originalError: { code: -32000 } },
        }),
      );
      expect(getLastPayloadContent()).toContain("-32000");
      // Verbose Viem writeContract error carrying HTTP 503 must preserve status=503 before 1950-char calldata truncation
      const longCalldata = `0x${"ab".repeat(1200)}` as `0x${string}`;
      const longWriteClient = createWalletClient({
        account: "0x0000000000000000000000000000000000000002",
        chain: base,
        transport: custom({
          async request({ method }) {
            if (method === "eth_chainId") return "0x2105";
            throw Object.assign(new Error("User rejected the request."), { code: 4001, response: { status: 503 } });
          },
        }),
      });
      try {
        await longWriteClient.writeContract({
          address: "0x0000000000000000000000000000000000000001",
          abi: farmAbi,
          functionName: "farm",
          args: [[longCalldata]],
          gas: 200_000n,
        });
      } catch (err) {
        console.error(err);
      }
      expect(getLastPayloadContent()).toContain("503");
      // Standalone "Denied account access" / "Denied transaction authorization" without "User" or code 4001 must alert
      console.error(new Error("Denied account access"));
      console.error(new Error("Denied transaction authorization"));
      // 4001 errors carrying string details or nested timeout cause must preserve those failure details in Discord
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          details: "execution reverted: insufficient funds",
        }),
      );
      expect(getLastPayloadContent()).toContain("execution reverted: insufficient funds");
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          cause: new Error("RPC timed out"),
        }),
      );
      expect(getLastPayloadContent()).toContain("RPC timed out");
      // 200-prefixed non-standard status strings carrying failure text must alert
      console.error({
        code: 4001,
        message: "User rejected the request.",
        response: { status: "200 execution reverted" },
      });
      console.error({
        code: 4001,
        message: "User rejected the request.",
        receipt: { status: "200 failed" },
      });
      console.error({
        code: 4001,
        message: "User rejected the request.",
        response: { status: 200, statusText: "200 Internal Server Error" },
      });
      // Code-less "Operation cancelled by the user." caused by ambiguous "Transaction rejected" must alert
      console.error(new Error("Operation cancelled by the user.", { cause: new Error("Transaction rejected") }));
      // Stringified ABI-encoded on-chain revert carrying cancellation wording must alert (cannot verify raw absence)
      console.error(String(actualOnchainRevert));
      // Set-Cookie with quoted attribute values must fully redact the quoted secret while keeping sibling JSON fields intact
      console.error({
        header: 'Set-Cookie: sid="SENSITIVE_COOKIE_VAL"; Path=/; HttpOnly',
        auth: 'Authorization: Digest username="alice", response="DIGEST_SECRET_VAL"',
        kv: 'session="QUOTED_SESSION_SECRET" password: "QUOTED_PASSWORD_SECRET"',
        other: "preserved-sibling-field",
      });
      const setCookieContent = getLastPayloadContent();
      expect(setCookieContent).not.toContain("SENSITIVE_COOKIE_VAL");
      expect(setCookieContent).not.toContain("DIGEST_SECRET_VAL");
      expect(setCookieContent).not.toContain("QUOTED_SESSION_SECRET");
      expect(setCookieContent).not.toContain("QUOTED_PASSWORD_SECRET");
      expect(setCookieContent).toContain("preserved-sibling-field");
      // Plaintext non-JSON revert string in error.data must be preserved (redacted) in Discord diagnostics
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          data: "execution reverted: transfer failed",
        }),
      );
      expect(getLastPayloadContent()).toContain("execution reverted: transfer failed");
      // Deep Viem writeContract wrapper carrying nested data.originalError must preserve -32000 and "nonce too low"
      const deepOriginalErrClient = createWalletClient({
        account: "0x0000000000000000000000000000000000000002",
        chain: base,
        transport: custom({
          async request({ method }) {
            if (method === "eth_chainId") return "0x2105";
            throw Object.assign(new Error("User rejected the request."), {
              code: 4001,
              data: { originalError: { code: -32000, message: "nonce too low" } },
            });
          },
        }),
      });
      try {
        await deepOriginalErrClient.writeContract({
          address: "0x0000000000000000000000000000000000000001",
          abi: farmAbi,
          functionName: "farm",
          args: [["0x779b3c5c"]],
          gas: 200_000n,
        });
      } catch (err) {
        console.error(err);
      }
      const deepOriginalErrContent = getLastPayloadContent();
      expect(deepOriginalErrContent).toContain("-32000");
      expect(deepOriginalErrContent).toContain("nonce too low");
      // Structured quoted headers, array headers, backslash-escaped secrets, Digest whitespace, Authorization=..., and WalletConnect symKey URIs must be redacted without corrupting JSON
      console.error({
        headers: {
          "Set-Cookie": 'sid="STRUCT_COOKIE_SECRET"; Path=/',
          "set-cookie": ["sid=ARRAY_COOKIE_SECRET; HttpOnly"],
          Authorization: 'Digest username="DOMAIN\\alice", response = "STRUCT_AUTH_SECRET"',
        },
        status: 503,
      });
      const structHeaderContent = getLastPayloadContent();
      expect(structHeaderContent).not.toContain("STRUCT_COOKIE_SECRET");
      expect(structHeaderContent).not.toContain("ARRAY_COOKIE_SECRET");
      expect(structHeaderContent).not.toContain("STRUCT_AUTH_SECRET");
      expect(structHeaderContent).toContain('"status":503');
      console.error({
        h1: 'Set-Cookie: sid="ab\\cd BACKSLASH_COOKIE_SECRET"; Path=/',
        h2: 'Authorization: Digest username="DOMAIN\\alice", response = "BACKSLASH_DIGEST_SECRET"',
        h3: 'password: "p\\w BACKSLASH_PASSWORD_SECRET"',
        h4: 'Authorization="PLAIN_AUTH_EQ_SECRET"',
        a: "missing credential:",
        code: -32000,
      });
      const backslashContent = getLastPayloadContent();
      expect(backslashContent).not.toContain("BACKSLASH_COOKIE_SECRET");
      expect(backslashContent).not.toContain("BACKSLASH_DIGEST_SECRET");
      expect(backslashContent).not.toContain("BACKSLASH_PASSWORD_SECRET");
      expect(backslashContent).not.toContain("PLAIN_AUTH_EQ_SECRET");
      expect(backslashContent).toContain('"a":"missing credential:","code":-32000');
      const wcSymKey = "b".repeat(64);
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          data: `wc:${"a".repeat(64)}@2?relay-protocol=irn&symKey=${wcSymKey}`,
        }),
      );
      const wcUriContent = getLastPayloadContent();
      expect(wcUriContent).toContain("wc:[REDACTED]");
      expect(wcUriContent).not.toContain(wcSymKey);
      // 4001 errors carrying network failure text in data / originalError must preserve those diagnostics
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          data: "HTTP error! status: 503",
        }),
      );
      expect(getLastPayloadContent()).toContain("HTTP error! status: 503");
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          data: "Failed to fetch",
        }),
      );
      expect(getLastPayloadContent()).toContain("Failed to fetch");
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          data: { originalError: { message: "Request failed with status code 500" } },
        }),
      );
      expect(getLastPayloadContent()).toContain("Request failed with status code 500");
      // Error / opaque response types on 4001 must still alert
      for (const badRespType of ["error", "opaque"] as const) {
        console.error(
          Object.assign(new Error("User rejected the request."), {
            code: 4001,
            response: { status: 204, statusText: "No Content", ok: true, type: badRespType },
          }),
        );
      }
      // Plain response-shaped object with a real ReadableStream body must alert (never suppressed as bodyless cors)
      const streamResp = new Response(JSON.stringify({ error: { code: -32000 } }), { status: 200 });
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          response: { status: 200, ok: true, type: "cors", body: streamResp.body },
        }),
      );
      // 4001 carrying data.originalError.detail must preserve that diagnostic
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          data: { originalError: { detail: "Failed to fetch" } },
        }),
      );
      expect(getLastPayloadContent()).toContain("Failed to fetch");
      // Header tuples, nested JSON-stringified credentials, Authorization=Token/Digest, tab-separated Digest, single-quoted password, and valid nested JSON preservation
      console.error({
        headers: [["Cookie", "sid=TUPLE_COOKIE_SECRET"]],
        nestedCookie: JSON.stringify({ "Set-Cookie": ["sid=NESTED_ARR_COOKIE_SECRET"] }),
        nestedBody: JSON.stringify({ header: 'Cookie: sid="NESTED_HDR_SECRET"; Path=/', status: 503 }),
        nestedWc: JSON.stringify({ uri: `wc:${"a".repeat(64)}@2?relay-protocol=irn&symKey=${wcSymKey}`, status: 503 }),
        authToken: "Authorization=Token AUTH_EQ_TOKEN_SECRET",
        authDigestEq: 'Authorization=Digest username="a", response="AUTH_EQ_DIGEST_SECRET"',
        authDigestTab: 'Authorization: Digest username="a",\tresponse = "AUTH_TAB_DIGEST_SECRET"',
        singleQuotePw: "password: 'p\\'w SINGLE_QUOTE_PW_SECRET'",
        code: 500,
      });
      const structuredAllContent = getLastPayloadContent();
      for (const secret of [
        "TUPLE_COOKIE_SECRET",
        "NESTED_ARR_COOKIE_SECRET",
        "NESTED_HDR_SECRET",
        wcSymKey,
        "AUTH_EQ_TOKEN_SECRET",
        "AUTH_EQ_DIGEST_SECRET",
        "AUTH_TAB_DIGEST_SECRET",
        "SINGLE_QUOTE_PW_SECRET",
      ]) {
        expect(structuredAllContent).not.toContain(secret);
      }
      const structuredAllBody = structuredAllContent.split("\n").slice(1).join("\n");
      const parsedStructuredAll = JSON.parse(structuredAllBody) as {
        nestedBody: string;
        nestedWc: string;
        code: number;
      };
      expect(parsedStructuredAll.code).toBe(500);
      expect(JSON.parse(parsedStructuredAll.nestedBody)).toEqual({ header: "Cookie: [REDACTED]", status: 503 });
      expect(JSON.parse(parsedStructuredAll.nestedWc)).toEqual({ uri: "wc:[REDACTED]", status: 503 });
      // Percent-encoded WalletConnect pairing URI, deep links, and page URL ?uri= must all redact symKey
      const rawWcUri = `wc:${"a".repeat(64)}@2?relay-protocol=irn&symKey=${wcSymKey}`;
      window.history.replaceState({}, "", `/?uri=${encodeURIComponent(rawWcUri)}&tab=silo`);
      console.error({
        encoded: encodeURIComponent(rawWcUri),
        deepLink: `metamask://wc?uri=${encodeURIComponent(rawWcUri)}`,
      });
      const encodedWcContent = getLastPayloadContent();
      expect(encodedWcContent).not.toContain(wcSymKey);
      expect(encodedWcContent).toContain("tab=silo");
      expect(encodedWcContent).toContain("metamask://[REDACTED]");
      window.history.replaceState({}, "", "/");
      // Backslash-heavy unclosed escaped quote must complete in linear time (no ReDoS)
      const backslashStart = performance.now();
      console.error({ msg: `Cookie: \\"${"\\".repeat(120)}x`, code: 500 });
      expect(performance.now() - backslashStart).toBeLessThan(200);
      // Long dot-run page URL must complete in linear time (no quadratic trailing-punctuation ReDoS)
      window.history.replaceState({}, "", `/?tab=${".".repeat(16_384)}z`);
      const dotUrlStart = performance.now();
      console.error("dot-url timing check");
      expect(performance.now() - dotUrlStart).toBeLessThan(200);
      window.history.replaceState({}, "", "/");
      // { token, session }, split console args, Error(JSON tuples), Error detail tuples, toJSON() headers, double-encoded wc URI, page pathname wc URI, body-bearing plain response, and URL-in-JSON integrity
      console.error({ token: "BARE_TOKEN_SECRET", session: "BARE_SESSION_SECRET", status: 503 });
      const bareKeyContent = getLastPayloadContent();
      expect(bareKeyContent).not.toContain("BARE_TOKEN_SECRET");
      expect(bareKeyContent).not.toContain("BARE_SESSION_SECRET");
      console.error("Authorization:", "Token SPLIT_AUTH_SECRET");
      expect(getLastPayloadContent()).not.toContain("SPLIT_AUTH_SECRET");
      console.error("Cookie:", "sid=SPLIT_COOKIE_SECRET");
      expect(getLastPayloadContent()).not.toContain("SPLIT_COOKIE_SECRET");
      console.error(new Error(JSON.stringify({ headers: [["Authorization", "Token ERR_TUPLE_SECRET"]] })));
      expect(getLastPayloadContent()).not.toContain("ERR_TUPLE_SECRET");
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          detail: JSON.stringify({ headers: [["Authorization", "Token DETAIL_TUPLE_SECRET"]] }),
        }),
      );
      expect(getLastPayloadContent()).not.toContain("DETAIL_TUPLE_SECRET");
      console.error({
        toJSON() {
          return { headers: { Authorization: "Bearer TOJSON_SECRET" }, status: 503 };
        },
      });
      const toJsonContent = getLastPayloadContent();
      expect(toJsonContent).not.toContain("TOJSON_SECRET");
      expect(toJsonContent).toContain('"status":503');
      window.history.replaceState({}, "", `/${encodeURIComponent(rawWcUri)}`);
      console.error({ doubleEncoded: encodeURIComponent(encodeURIComponent(rawWcUri)) });
      const doubleEncodedContent = getLastPayloadContent();
      expect(doubleEncodedContent).not.toContain(wcSymKey);
      window.history.replaceState({}, "", "/");
      console.error({ url: "https://pinto.money/?tab=foo", status: 503 });
      const urlInJsonBody = getLastPayloadContent().split("\n").slice(1).join("\n");
      expect(JSON.parse(urlInJsonBody)).toEqual({ url: "<https://pinto.money/?tab=foo>", status: 503 });
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          response: { status: 200, ok: true, body: "{}" },
        }),
      );
      // Error.detail tuple arrays, Error.data / response.body stringified tuple arrays, prefixed Error JSON tuples, long KV keys, format-string split args, and /100%25/ + double-encoded WC paths
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          detail: [["Authorization", "Token DETAIL_ARR_SECRET"]],
        }),
      );
      expect(getLastPayloadContent()).not.toContain("DETAIL_ARR_SECRET");
      console.error(
        Object.assign(new Error("User rejected the request."), {
          code: 4001,
          data: JSON.stringify([["Authorization", "Token DATA_STR_TUPLE_SECRET"]]),
          response: { status: 503, body: JSON.stringify([["Cookie", "sid=BODY_STR_TUPLE_SECRET"]]) },
        }),
      );
      const strTupleContent = getLastPayloadContent();
      expect(strTupleContent).not.toContain("DATA_STR_TUPLE_SECRET");
      expect(strTupleContent).not.toContain("BODY_STR_TUPLE_SECRET");
      console.error(
        new Error(
          `Failed to write contract with gas estimation: ${JSON.stringify({ headers: [["Authorization", "Token PREFIXED_TUPLE_SECRET"]] })}`,
        ),
      );
      expect(getLastPayloadContent()).not.toContain("PREFIXED_TUPLE_SECRET");
      console.error("pinto-production-wallet-connector-access-token=LONG_KV_SECRET");
      expect(getLastPayloadContent()).not.toContain("LONG_KV_SECRET");
      console.error("Authorization: %s", "Token FMT_AUTH_SECRET");
      expect(getLastPayloadContent()).not.toContain("FMT_AUTH_SECRET");
      console.error("Cookie: %s", "sid=FMT_COOKIE_SECRET");
      expect(getLastPayloadContent()).not.toContain("FMT_COOKIE_SECRET");
      console.error("Authorization: Token", "SPLIT_SCHEME_SECRET");
      expect(getLastPayloadContent()).not.toContain("SPLIT_SCHEME_SECRET");
      // Format-string variants (Bearer/Token/Cookie/mixed status), >128-char JSON keys, multiply-nested prefixed tuples, >16KB truncated tuple values, and long jwt= keys
      console.error("Authorization: Bearer %s", "FMT_BEARER_SECRET");
      expect(getLastPayloadContent()).not.toContain("FMT_BEARER_SECRET");
      console.error("Authorization: Token %s", "FMT_TOKEN_SECRET");
      expect(getLastPayloadContent()).not.toContain("FMT_TOKEN_SECRET");
      console.error("Cookie: sid=%s", "FMT_SID_SECRET");
      expect(getLastPayloadContent()).not.toContain("FMT_SID_SECRET");
      console.error("Authorization: %s; status=%d", "FMT_MIXED_SECRET", 503);
      const fmtMixedContent = getLastPayloadContent();
      expect(fmtMixedContent).not.toContain("FMT_MIXED_SECRET");
      expect(fmtMixedContent).toContain("status=503");
      console.error(
        new Error(
          `Failed to write contract with gas estimation: ${JSON.stringify({ [`${"a".repeat(129)}token`]: "LONG_JSON_KEY_SECRET" })}`,
        ),
      );
      expect(getLastPayloadContent()).not.toContain("LONG_JSON_KEY_SECRET");
      console.error(
        new Error(
          `Failed to write contract with gas estimation: ${JSON.stringify({ body: JSON.stringify({ headers: JSON.stringify([["Cookie", 'sid="MULTI_NESTED_SECRET"; path=/']]) }) })}`,
        ),
      );
      expect(getLastPayloadContent()).not.toContain("MULTI_NESTED_SECRET");
      console.error(`prefix ["Authorization","TRUNCATED_LONG_SECRET_${"x".repeat(20_000)}"]`);
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_LONG_SECRET_");
      console.error("pinto-production-wallet-connector-jwt=LONG_JWT_KV_SECRET");
      expect(getLastPayloadContent()).not.toContain("LONG_JWT_KV_SECRET");
      // Prefixed JSON with camelCase apiKey/proxyAuthorization, leftover split args after format interpolation, %c formatting, quoted Token auth, nested cause embedded JSON tuples, and 16,384-char boundary after closing quote
      console.error(
        new Error('RPC: {"providerApiKey":"PROVIDER_API_KEY_SECRET","proxyAuthorization":"PROXY_AUTH_SECRET"}'),
      );
      const providerKeyContent = getLastPayloadContent();
      expect(providerKeyContent).not.toContain("PROVIDER_API_KEY_SECRET");
      expect(providerKeyContent).not.toContain("PROXY_AUTH_SECRET");
      console.error("RPC %d", 503, "Authorization: Bearer", "POST_FMT_BEARER_SECRET");
      expect(getLastPayloadContent()).not.toContain("POST_FMT_BEARER_SECRET");
      console.error("RPC %d", 503, "Cookie:", "sid=POST_FMT_COOKIE_SECRET");
      expect(getLastPayloadContent()).not.toContain("POST_FMT_COOKIE_SECRET");
      console.error("%cAuthorization: %s", "color:red", "CSS_FMT_SECRET");
      expect(getLastPayloadContent()).not.toContain("CSS_FMT_SECRET");
      console.error('Authorization: Token "QUOTED_TOKEN_AUTH_SECRET"');
      expect(getLastPayloadContent()).not.toContain("QUOTED_TOKEN_AUTH_SECRET");
      const multiNestedMsg = `Failed to write contract with gas estimation: ${JSON.stringify({ body: JSON.stringify({ headers: JSON.stringify([["Cookie", 'sid="CAUSE_MULTI_NESTED_SECRET"; path=/']]) }) })}`;
      console.error(
        Object.assign(new Error(multiNestedMsg), {
          code: -32000,
          cause: new Error(multiNestedMsg),
        }),
      );
      expect(getLastPayloadContent()).not.toContain("CAUSE_MULTI_NESTED_SECRET");
      const boundaryPrefix = 'prefix ["Authorization","BOUNDARY_QUOTE_SECRET'.padEnd(16_383, "x");
      console.error(`${boundaryPrefix}"] status=503`);
      expect(getLastPayloadContent()).not.toContain("BOUNDARY_QUOTE_SECRET");
      // Deep nested JSON in cause.message, 3-part split credentials, embedded JSON with trailing text, and whitespace before truncated bracket
      const deepCauseBody = JSON.stringify({
        data: JSON.stringify({ "Set-Cookie": ["sid=DEEP_CAUSE_COOKIE_SECRET"] }),
      });
      console.error(
        Object.assign(new Error("RPC failed"), {
          code: -32000,
          cause: new Error(JSON.stringify({ error: { response: { body: deepCauseBody } } })),
        }),
      );
      expect(getLastPayloadContent()).not.toContain("DEEP_CAUSE_COOKIE_SECRET");
      console.error("RPC %d", 503, "Authorization:", "Bearer", "THREE_PART_BEARER_SECRET");
      expect(getLastPayloadContent()).not.toContain("THREE_PART_BEARER_SECRET");
      console.error("RPC %d", 503, "Cookie:", "sid=", "THREE_PART_COOKIE_SECRET");
      expect(getLastPayloadContent()).not.toContain("THREE_PART_COOKIE_SECRET");
      console.error(
        Object.assign(new Error("RPC failed"), {
          code: -32000,
          cause: new Error(`${multiNestedMsg}\nVersion: viem@2.0.0`),
        }),
      );
      expect(getLastPayloadContent()).not.toContain("CAUSE_MULTI_NESTED_SECRET");
      const wsBoundaryPrefix = 'prefix ["Authorization","WS_BOUNDARY_SECRET'.padEnd(16_382, "x");
      console.error(`${wsBoundaryPrefix}" ] status=503`);
      expect(getLastPayloadContent()).not.toContain("WS_BOUNDARY_SECRET");
      // Brackets inside headers/URLs must never break redaction; >16KB embedded JSON & bracket prefixes must still redact; deep nesting must fail closed; Base64 padding must not redact next diagnostic object; dotted/interpolated split cookies must redact; 16K whitespace must be linear
      console.error("Cookie: prefs=[]; sid=BRACKET_COOKIE_SECRET");
      expect(getLastPayloadContent()).not.toContain("BRACKET_COOKIE_SECRET");
      console.error("Cookie: a=[1]; sid=BRACKET_ONE_COOKIE_SECRET");
      expect(getLastPayloadContent()).not.toContain("BRACKET_ONE_COOKIE_SECRET");
      console.error("authorization: Bearer abc[0]BRACKET_TOKEN_TAIL");
      expect(getLastPayloadContent()).not.toContain("BRACKET_TOKEN_TAIL");
      console.error('Authorization: Digest uri="/a?ids=[1,2]", response="BRACKET_DIGEST_SECRET"');
      expect(getLastPayloadContent()).not.toContain("BRACKET_DIGEST_SECRET");
      console.error("x-api-key: KEY [1] BRACKET_XAPI_TAIL");
      expect(getLastPayloadContent()).not.toContain("BRACKET_XAPI_TAIL");
      console.error("https://rpc.example/api?ids[]=1&key=BRACKET_URL_SECRET");
      expect(getLastPayloadContent()).not.toContain("BRACKET_URL_SECRET");
      console.error(
        `RPC: ${JSON.stringify({ "Set-Cookie": ["sid=LARGE_JSON_COOKIE_SECRET"], payload: "x".repeat(16_384) })}`,
      );
      expect(getLastPayloadContent()).not.toContain("LARGE_JSON_COOKIE_SECRET");
      console.error(`${"[rpc] ".repeat(8)}${JSON.stringify({ "Set-Cookie": ["sid=PREFIX_BRACKET_COOKIE_SECRET"] })}`);
      expect(getLastPayloadContent()).not.toContain("PREFIX_BRACKET_COOKIE_SECRET");
      let deepWrapped: unknown = { body: JSON.stringify({ "Set-Cookie": ["sid=OVER_DEPTH_COOKIE_SECRET"] }) };
      for (let i = 0; i < 11; i++) deepWrapped = { data: deepWrapped };
      console.error(deepWrapped);
      expect(getLastPayloadContent()).not.toContain("OVER_DEPTH_COOKIE_SECRET");
      console.error("Cookie:", "connect.sid=", "DOTTED_COOKIE_SECRET");
      expect(getLastPayloadContent()).not.toContain("DOTTED_COOKIE_SECRET");
      console.error("Cookie: %s", "sid=", "INTERP_COOKIE_SECRET");
      expect(getLastPayloadContent()).not.toContain("INTERP_COOKIE_SECRET");
      console.error("Authorization: Bearer", "YWJjZGU=", { status: 503, reason: "execution reverted" });
      const b64DiagContent = getLastPayloadContent();
      expect(b64DiagContent).not.toContain("YWJjZGU=");
      expect(b64DiagContent).toContain('"status":503');
      expect(b64DiagContent).toContain("execution reverted");
      const wsStart = performance.now();
      console.error(`Authorization: value${" ".repeat(16_000)}"unclosed`);
      expect(performance.now() - wsStart).toBeLessThan(50);
      // Single-pass linear embedded JSON scanner: no quadratic stall on 32K brackets or [rpc] repeats, redacts JSON after ] / = / completed URL / header, handles ] inside quoted array elements, >65536 length, Cookie: prefs=[{}], and leftover Cookie: %s continuation
      const bracketStallStart = performance.now();
      console.error(" [".repeat(32_000));
      expect(performance.now() - bracketStallStart).toBeLessThan(50);
      const rpcRepeatStart = performance.now();
      console.error("[rpc] ".repeat(10_000));
      expect(performance.now() - rpcRepeatStart).toBeLessThan(50);
      console.error('[rpc]{"Set-Cookie":["sid=NO_SPACE_JSON_SECRET"]}');
      expect(getLastPayloadContent()).not.toContain("NO_SPACE_JSON_SECRET");
      console.error('body={"Set-Cookie":["sid=EQ_PREFIX_JSON_SECRET"]}');
      expect(getLastPayloadContent()).not.toContain("EQ_PREFIX_JSON_SECRET");
      console.error('https://rpc.example/ {"Set-Cookie":["prefs=[]","sid=URL_THEN_ARR_SECRET"]}');
      expect(getLastPayloadContent()).not.toContain("URL_THEN_ARR_SECRET");
      console.error('POST https://rpc.example/ failed {"session":{"id":"URL_THEN_OBJ_SECRET"}}');
      expect(getLastPayloadContent()).not.toContain("URL_THEN_OBJ_SECRET");
      console.error('x-api-key: [redacted] response {"privateKey":{"hex":"HDR_THEN_OBJ_SECRET"}}');
      expect(getLastPayloadContent()).not.toContain("HDR_THEN_OBJ_SECRET");
      console.error('{"set-cookie":["b=[1]","sid=QUOTED_BRACKET_ARR_SECRET"]}');
      expect(getLastPayloadContent()).not.toContain("QUOTED_BRACKET_ARR_SECRET");
      console.error(`${'RPC: {"Set-Cookie":["sid=OVER_64K_COOKIE_SECRET"],"payload":"'.padEnd(65_535, "x")}"}`);
      expect(getLastPayloadContent()).not.toContain("OVER_64K_COOKIE_SECRET");
      console.error("Cookie: prefs=[{}]; sid=BRACE_COOKIE_SECRET");
      expect(getLastPayloadContent()).not.toContain("BRACE_COOKIE_SECRET");
      console.error("RPC %d", 503, "Cookie: %s", "sid=", "POST_FMT_COOKIE_ASSIGN_SECRET");
      expect(getLastPayloadContent()).not.toContain("POST_FMT_COOKIE_ASSIGN_SECRET");
      // Truncated >16KB nested object, >6 JSON segments, nested arrays under sensitive keys, stray unclosed [ before JSON object, x-api-key with braces, Cookie with quoted object, and pretty-printed multiline arrays
      console.error(
        `RPC: ${JSON.stringify({ session: { id: "TRUNC_17K_SESSION_SECRET" }, payload: "x".repeat(17_000) })}`,
      );
      expect(getLastPayloadContent()).not.toContain("TRUNC_17K_SESSION_SECRET");
      console.error(`RPC: ${'{"a":1} '.repeat(8)}${JSON.stringify({ session: { id: "SEVENTH_SEG_SECRET" } })}`);
      expect(getLastPayloadContent()).not.toContain("SEVENTH_SEG_SECRET");
      console.error('RPC: {"session":[["a"],"NESTED_ARR_SECRET"]}');
      expect(getLastPayloadContent()).not.toContain("NESTED_ARR_SECRET");
      console.error("x-api-key: abc{BRACE_XAPI_SECRET}");
      expect(getLastPayloadContent()).not.toContain("BRACE_XAPI_SECRET");
      console.error('Cookie: prefs=[{"a":1}]; sid=QUOTED_OBJ_COOKIE_SECRET');
      expect(getLastPayloadContent()).not.toContain("QUOTED_OBJ_COOKIE_SECRET");
      console.error('Cookie: a=b {"session":{"id":"COOKIE_THEN_OBJ_SECRET"}}');
      expect(getLastPayloadContent()).not.toContain("COOKIE_THEN_OBJ_SECRET");
      console.error('[ {"privateKey":{"hex":"STRAY_BRACKET_PK_SECRET"}}');
      expect(getLastPayloadContent()).not.toContain("STRAY_BRACKET_PK_SECRET");
      console.error('Unexpected token [ near {"session":{"id":"STRAY_UNEXPECTED_SECRET"}}');
      expect(getLastPayloadContent()).not.toContain("STRAY_UNEXPECTED_SECRET");
      console.error(
        `RPC: {\n  "Set-Cookie": [\n    "sid=MULTILINE_ARR_SECRET"\n  ],\n  "payload": "${"x".repeat(17_000)}"\n}`,
      );
      expect(getLastPayloadContent()).not.toContain("MULTILINE_ARR_SECRET");
      // Escaped JSON arrays/strings with embedded quotes & trailing backslashes, whitespace after opening JSON brace in headers, braced x-api-key with trailing secret, and quoted punctuation inside cookies
      console.error(
        `RPC: ${JSON.stringify({ body: JSON.stringify({ session: ['x"]', "ESC_EMBEDDED_QUOTE_SECRET"] }) })}`,
      );
      expect(getLastPayloadContent()).not.toContain("ESC_EMBEDDED_QUOTE_SECRET");
      console.error('{\\"token\\":[\\"x\\\\\\"]\\",\\"ESC_RAW_ARR_SECRET\\"]}');
      expect(getLastPayloadContent()).not.toContain("ESC_RAW_ARR_SECRET");
      console.error('{\\"token\\":\\"a\\\\\\\\\\",\\"password\\":\\"ESC_TRAIL_BS_SECRET\\"}');
      expect(getLastPayloadContent()).not.toContain("ESC_TRAIL_BS_SECRET");
      console.error('x-api-key: [redacted] response { "privateKey":{"hex":"WS_BRACE_PK_SECRET"}}');
      expect(getLastPayloadContent()).not.toContain("WS_BRACE_PK_SECRET");
      console.error("x-api-key: abc{foo}POST_BRACE_XAPI_SECRET");
      expect(getLastPayloadContent()).not.toContain("POST_BRACE_XAPI_SECRET");
      console.error('Cookie: prefs=[{"a":"]"}]; sid=QUOTED_PUNCT_COOKIE_SECRET');
      expect(getLastPayloadContent()).not.toContain("QUOTED_PUNCT_COOKIE_SECRET");
      console.error('Cookie: a=b {"session":"]QUOTED_PUNCT_SESS_SECRET"}');
      expect(getLastPayloadContent()).not.toContain("QUOTED_PUNCT_SESS_SECRET");
      // Enclosing JSON string boundaries for Cookie/Auth/braced API keys (both valid & truncated JSON), Digest + spaced JSON, consecutive closing punctuation inside cookies, JSON-object auth values, and dotted tuple keys
      console.error('RPC: ["Cookie: sid=",{"session":{"id":"JSON_BOUNDARY_COOKIE_SECRET"}}]');
      expect(getLastPayloadContent()).not.toContain("JSON_BOUNDARY_COOKIE_SECRET");
      console.error('RPC: ["Cookie: sid=",{"session":{"id":"TRUNC_BOUNDARY_COOKIE_SECRET"}');
      expect(getLastPayloadContent()).not.toContain("TRUNC_BOUNDARY_COOKIE_SECRET");
      console.error(
        'RPC: {"message":"Authorization: Bearer abc="} response {"privateKey":{"hex":"JSON_BOUNDARY_AUTH_SECRET"},"ok":"KEEP_AUTH_DIAG"}',
      );
      expect(getLastPayloadContent()).not.toContain("JSON_BOUNDARY_AUTH_SECRET");
      expect(getLastPayloadContent()).toContain("KEEP_AUTH_DIAG");
      console.error(
        `RPC: ${JSON.stringify({ body: JSON.stringify({ msg: "x-api-key: abc{foo}tail", session: ['x"', "BRACED_ESC_SESS_SECRET"], ok: "KEEP_ESC_DIAG" }) })}`,
      );
      const bracedEscContent = getLastPayloadContent();
      expect(bracedEscContent).not.toContain("BRACED_ESC_SESS_SECRET");
      expect(bracedEscContent).toContain("KEEP_ESC_DIAG");
      // Verify nested escaped JSON remains valid parseable JSON after redaction (no eaten backslash before `\"`)
      const bracedEscJsonLine = bracedEscContent.split("\n").slice(1).join("\n").slice("RPC: ".length);
      const bracedEscParsed = JSON.parse(bracedEscJsonLine);
      expect(JSON.parse(bracedEscParsed.body)).toEqual({
        msg: "x-api-key: [REDACTED]",
        session: "[REDACTED]",
        ok: "KEEP_ESC_DIAG",
      });
      console.error(
        'RPC: {"body":"{\\"msg\\":\\"x-api-key: abc{foo}tail\\",\\"session\\":[\\"x\\\\\\"\\",\\"TRUNC_BRACED_ESC_SECRET\\"',
      );
      expect(getLastPayloadContent()).not.toContain("TRUNC_BRACED_ESC_SECRET");
      console.error(
        'Authorization: Digest username="bob", qop=auth { "privateKey":{"hex":"DIGEST_WS_BRACE_SECRET"},"ok":"KEEP_DIGEST_DIAG"}',
      );
      expect(getLastPayloadContent()).not.toContain("DIGEST_WS_BRACE_SECRET");
      expect(getLastPayloadContent()).toContain("KEEP_DIGEST_DIAG");
      console.error('Cookie: prefs="]]"; sid=DOUBLE_BRACKET_COOKIE_SECRET');
      expect(getLastPayloadContent()).not.toContain("DOUBLE_BRACKET_COOKIE_SECRET");
      console.error('Cookie: prefs=[{"a":"]]"}]; sid=DOUBLE_BRACKET_OBJ_COOKIE_SECRET');
      expect(getLastPayloadContent()).not.toContain("DOUBLE_BRACKET_OBJ_COOKIE_SECRET");
      console.error('Cookie: a=b {"session":"]}DOUBLE_PUNCT_SESS_SECRET"}');
      expect(getLastPayloadContent()).not.toContain("DOUBLE_PUNCT_SESS_SECRET");
      console.error('x-api-key: { "key": "JSON_OBJ_XAPI_SECRET" }');
      expect(getLastPayloadContent()).not.toContain("JSON_OBJ_XAPI_SECRET");
      console.error('x-api-key: k}password:"ADJACENT_PW_SECRET"');
      expect(getLastPayloadContent()).not.toContain("ADJACENT_PW_SECRET");
      console.error('RPC: ["auth.token","DOTTED_TUPLE_SECRET"]');
      expect(getLastPayloadContent()).not.toContain("DOTTED_TUPLE_SECRET");
      // Cookie trailing JSON objects, spaced array elements in cookies, escaped Digest quotes, >64-space Digest continuations, punctuation-prefixed passwords, leading-brace auth tokens, nested Error.name redaction, and linear DOM-nesting matching
      console.error('Cookie: prefs=[ {"a":"]]"} ]; sid=SPACED_ARR_COOKIE_SECRET');
      expect(getLastPayloadContent()).not.toContain("SPACED_ARR_COOKIE_SECRET");
      console.error('Cookie: sid=abc {"sid":"TRAIL_COOKIE_SID_SECRET"}');
      expect(getLastPayloadContent()).not.toContain("TRAIL_COOKIE_SID_SECRET");
      console.error('Cookie: _ga=1; auth {"jwt_sig":"TRAIL_COOKIE_JWT_SECRET"}');
      expect(getLastPayloadContent()).not.toContain("TRAIL_COOKIE_JWT_SECRET");
      console.error('Set-Cookie: sid=abc; Path=/ {"v":"TRAIL_SETCOOKIE_SECRET"}');
      expect(getLastPayloadContent()).not.toContain("TRAIL_SETCOOKIE_SECRET");
      console.error('x {"h":"Cookie: a=b {\\"x\\":\\"NESTED_TRAIL_COOKIE_SECRET\\"}"}');
      expect(getLastPayloadContent()).not.toContain("NESTED_TRAIL_COOKIE_SECRET");
      console.error('Authorization: Digest uri=\\"/a?ids=[1,2]\\", response=\\"ESC_DIGEST_SECRET\\"');
      expect(getLastPayloadContent()).not.toContain("ESC_DIGEST_SECRET");
      console.error(`Authorization: Digest username="bob",${" ".repeat(65)}response="LONG_WS_DIGEST_SECRET"`);
      expect(getLastPayloadContent()).not.toContain("LONG_WS_DIGEST_SECRET");
      console.error('RPC: {"msg":"password=\\"]PUNCT_PW_SECRET\\""}');
      expect(getLastPayloadContent()).not.toContain("PUNCT_PW_SECRET");
      console.error("Authorization: {foo}LEAD_BRACE_AUTH_SECRET");
      expect(getLastPayloadContent()).not.toContain("LEAD_BRACE_AUTH_SECRET");
      const nestedNameCause = new Error("upstream failed");
      nestedNameCause.name = "Authorization: Bearer NESTED_ERR_NAME_SECRET";
      console.error(Object.assign(new Error("RPC failed"), { cause: nestedNameCause }));
      expect(getLastPayloadContent()).not.toContain("NESTED_ERR_NAME_SECRET");
      const domNestStart = performance.now();
      expect(
        shouldSuppressDiscordError(
          `🚨 74eaf32 Console error on <https://pinto.money/>:\nvalidateDOMNesting(...): <div> cannot appear as a descendant of <p>. See ${" ".repeat(16_000)}!`,
        ),
      ).toBe(false);
      expect(performance.now() - domNestStart).toBeLessThan(20);
      // JS-object auth headers, [REDACTED]-prefixed secrets, empty KV in JSON arrays, double-bracket passwords, single-quoted escaped Digest, quoted plaintext cookies, truncated double-escaped JSON passwords/tokens, and linear stale-chunk URL cleanup
      console.error('Authorization: {user:"bob", sig:"JS_OBJ_AUTH_SECRET"}');
      expect(getLastPayloadContent()).not.toContain("JS_OBJ_AUTH_SECRET");
      console.error("password=[REDACTED]TAIL_REDACTED_PW_SECRET");
      expect(getLastPayloadContent()).not.toContain("TAIL_REDACTED_PW_SECRET");
      console.error('RPC: ["password=",null]');
      const emptyKvArrayLine = getLastPayloadContent().split("\n").slice(1).join("\n").slice("RPC: ".length);
      expect(JSON.parse(emptyKvArrayLine)).toEqual(["password=", null]);
      console.error('password="]]DOUBLE_BRACKET_PW_SECRET"');
      expect(getLastPayloadContent()).not.toContain("DOUBLE_BRACKET_PW_SECRET");
      console.error(
        `RPC: ${JSON.stringify({ body: JSON.stringify({ msg: 'password="]]NESTED_DB_PW_SECRET"', ok: "KEEP_DB" }) })}`,
      );
      const nestedDbContent = getLastPayloadContent();
      expect(nestedDbContent).not.toContain("NESTED_DB_PW_SECRET");
      const nestedDbOuter = JSON.parse(nestedDbContent.split("\n").slice(1).join("\n").slice("RPC: ".length));
      expect(JSON.parse(nestedDbOuter.body)).toEqual({ msg: "password=[REDACTED]", ok: "KEEP_DB" });
      console.error(`'Authorization: Digest uri=\\"/a?ids=[1,2]\\", response=\\"SINGLE_ESC_DIGEST_SECRET\\"'`);
      expect(getLastPayloadContent()).not.toContain("SINGLE_ESC_DIGEST_SECRET");
      console.error('"Cookie: prefs=[ {"a":"]]"} ]; sid=QUOTED_PLAIN_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("QUOTED_PLAIN_COOKIE_SECRET");
      console.error('RPC: {"body":"{\\"msg\\":\\"password=\\\\\\"DBL_TRUNC_PW_SECRET\\\\\\"');
      expect(getLastPayloadContent()).not.toContain("DBL_TRUNC_PW_SECRET");
      console.error('RPC: {"body":"{\\"msg\\":\\"token=\\\\\\"DBL_TRUNC_TOK_SECRET\\\\\\"');
      expect(getLastPayloadContent()).not.toContain("DBL_TRUNC_TOK_SECRET");
      console.error('password=x\\"MID_ESC_PW_SECRET\\"');
      expect(getLastPayloadContent()).not.toContain("MID_ESC_PW_SECRET");
      console.error('password=\\\\"BS_PREFIX_PW_SECRET');
      expect(getLastPayloadContent()).not.toContain("BS_PREFIX_PW_SECRET");
      console.error("api_key=abc{def}BRACED_KV_SECRET");
      expect(getLastPayloadContent()).not.toContain("BRACED_KV_SECRET");
      const stalePunctStart = performance.now();
      console.error(`Failed to fetch dynamically imported module: https://example.org/${".".repeat(16_000)}x`);
      expect(performance.now() - stalePunctStart).toBeLessThan(20);
      // Single-quoted KV values, backslash before separator/newline, 3-level nested JSON integrity, single-quoted/multiline JS-object auth, space-quoted plaintext cookies & passwords, nested quoted KV keys, braced KV tail, triple-escaped single-quoted Digest, and trailing-backslash double-escaped JSON
      console.error("'password='SINGLE_NESTED_PW_SECRET''");
      expect(getLastPayloadContent()).not.toContain("SINGLE_NESTED_PW_SECRET");
      console.error(`'password="don't APOS_PW_SECRET"'`);
      expect(getLastPayloadContent()).not.toContain("APOS_PW_SECRET");
      console.error('password=abc\\&token="a BS_SEP_TOK_SECRET"');
      expect(getLastPayloadContent()).not.toContain("BS_SEP_TOK_SECRET");
      console.error('password=abc\\\ntoken="a BS_NL_TOK_SECRET"');
      expect(getLastPayloadContent()).not.toContain("BS_NL_TOK_SECRET");
      const tripleInner = JSON.stringify(["password=TRIPLE_NESTED_PW_SECRET", null]);
      const tripleMiddle = JSON.stringify({ body: tripleInner });
      console.error(`RPC: ${JSON.stringify({ body: tripleMiddle })}`);
      const tripleContent = getLastPayloadContent();
      expect(tripleContent).not.toContain("TRIPLE_NESTED_PW_SECRET");
      const tripleL1 = JSON.parse(tripleContent.split("\n").slice(1).join("\n").slice("RPC: ".length));
      const tripleL2 = JSON.parse(tripleL1.body);
      expect(JSON.parse(tripleL2.body)).toEqual(["password=[REDACTED]", null]);
      console.error("Authorization: {user:'x}', sig:'JS_SINGLE_QUOTE_BRACE_SECRET'}");
      expect(getLastPayloadContent()).not.toContain("JS_SINGLE_QUOTE_BRACE_SECRET");
      console.error("Authorization: {\n  user: 'bob',\n  sig: 'MULTILINE_JS_AUTH_SECRET'\n}");
      expect(getLastPayloadContent()).not.toContain("MULTILINE_JS_AUTH_SECRET");
      console.error('"Cookie: prefs=[ {"a":" "} ]; sid=SPACE_QUOTED_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("SPACE_QUOTED_COOKIE_SECRET");
      console.error('Login failed: "password=" hunter2 SPACE_PW_SECRET"');
      expect(getLastPayloadContent()).not.toContain("SPACE_PW_SECRET");
      console.error('Error: "bad password=" ERR_SPACE_PW_SECRET" for user');
      expect(getLastPayloadContent()).not.toContain("ERR_SPACE_PW_SECRET");
      console.error('client_secret: password="my pass NESTED_KV_PW_SECRET"');
      expect(getLastPayloadContent()).not.toContain("NESTED_KV_PW_SECRET");
      console.error('secret: token="a NESTED_KV_TOK_SECRET"');
      expect(getLastPayloadContent()).not.toContain("NESTED_KV_TOK_SECRET");
      console.error("password={abc}BRACED_TAIL_PW_SECRET");
      expect(getLastPayloadContent()).not.toContain("BRACED_TAIL_PW_SECRET");
      console.error(
        `'Authorization: Digest uri=\\\\\\"/a?ids=[1,2]\\\\\\", response=\\\\\\"TRIPLE_ESC_DIGEST_SECRET\\\\\\"'`,
      );
      expect(getLastPayloadContent()).not.toContain("TRIPLE_ESC_DIGEST_SECRET");
      console.error(
        'RPC: {"body":"{\\"msg\\":\\"password=\\\\\\"a\\\\\\\\\\\\\\\\\\\\\\" token=\\\\\\"TRAIL_BS_DBL_TOK_SECRET\\\\\\"',
      );
      expect(getLastPayloadContent()).not.toContain("TRAIL_BS_DBL_TOK_SECRET");
      // Empty quoted KV before second secret, JSON property-name secrets, spaced/quoted nested KV, comma-quoted plaintext cookies, quoted multiline auth objects, post-semicolon nested JSON, 16KB boundary placeholder preservation, and linear marker/URL checks
      console.error('"password=" token="a EMPTY_QUOTED_NEXT_SECRET"');
      expect(getLastPayloadContent()).not.toContain("EMPTY_QUOTED_NEXT_SECRET");
      console.error("'password=' token='a EMPTY_SINGLE_NEXT_SECRET'");
      expect(getLastPayloadContent()).not.toContain("EMPTY_SINGLE_NEXT_SECRET");
      console.error('RPC: {"password=PROP_KEY_PW_SECRET":1}');
      expect(getLastPayloadContent()).not.toContain("PROP_KEY_PW_SECRET");
      console.error('RPC: {"Cookie: sid=PROP_KEY_COOKIE_SECRET":1}');
      expect(getLastPayloadContent()).not.toContain("PROP_KEY_COOKIE_SECRET");
      console.error('RPC: {"https://rpc.example/v2/PROP_KEY_URL_SECRET":1}');
      expect(getLastPayloadContent()).not.toContain("PROP_KEY_URL_SECRET");
      console.error('client_secret: password= "my pass SPACED_EQ_KV_SECRET"');
      expect(getLastPayloadContent()).not.toContain("SPACED_EQ_KV_SECRET");
      console.error('secret: token = "a SPACED_BOTH_KV_SECRET"');
      expect(getLastPayloadContent()).not.toContain("SPACED_BOTH_KV_SECRET");
      console.error(`'client_secret: password="don't ENCLOSED_APOS_KV_SECRET"'`);
      expect(getLastPayloadContent()).not.toContain("ENCLOSED_APOS_KV_SECRET");
      console.error('"Cookie: prefs=[ {"a":","} ]; sid=COMMA_QUOTED_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("COMMA_QUOTED_COOKIE_SECRET");
      console.error("\"Authorization: {\n  user: 'bob',\n  sig: 'QUOTED_MULTILINE_AUTH_SECRET'\n}\"");
      expect(getLastPayloadContent()).not.toContain("QUOTED_MULTILINE_AUTH_SECRET");
      console.error(`x-api-key: a; RPC: ${JSON.stringify({ body: tripleMiddle })}`);
      const postSemiContent = getLastPayloadContent();
      expect(postSemiContent).not.toContain("TRIPLE_NESTED_PW_SECRET");
      const postSemiJson = postSemiContent.split("\n").slice(1).join("\n").split("RPC: ")[1];
      expect(JSON.parse(JSON.parse(JSON.parse(postSemiJson).body).body)).toEqual(["password=[REDACTED]", null]);
      console.error(`password=${"x".repeat(16_363)} RPC: ["ok"]`);
      const boundaryPlaceholderOut = getLastPayloadContent();
      expect(boundaryPlaceholderOut).toContain('RPC: ["ok"]');
      expect(boundaryPlaceholderOut).not.toContain("PSEG");
      const markerStart = performance.now();
      console.error(`\u0000PSEG${"_".repeat(16_000)} ["ok"]`);
      expect(performance.now() - markerStart).toBeLessThan(20);
      const urlPrefixStart = performance.now();
      console.error(`${"https://".repeat(2000)} ["ok"]`);
      expect(performance.now() - urlPrefixStart).toBeLessThan(20);
      // Base64-padded raw-quote passwords, raw-quote secrets before subsequent assignments, JWT & wc%3A object keys, sanitized key collision preservation, combined spaced/quoted nested KV, leading comma-quoted cookie arrays, single-quoted multiline auth, comma-separated embedded JSON integrity, strictly O(n) repeated marker scan, and URL-prefixed JSON placeholder protection
      console.error('Login failed: "password="SENTINEL_B64==""');
      expect(getLastPayloadContent()).not.toContain("SENTINEL_B64");
      console.error('Login failed: "password=" hunter2_RAW_S3 user="bob"');
      expect(getLastPayloadContent()).not.toContain("hunter2_RAW_S3");
      expect(getLastPayloadContent()).toContain('user="bob"');
      console.error('Login failed: "password=" hunter2_RAW_S4 note:"x"');
      expect(getLastPayloadContent()).not.toContain("hunter2_RAW_S4");
      console.error('Error: "password=" hunter2_RAW_S5 retry="1" attempts');
      expect(getLastPayloadContent()).not.toContain("hunter2_RAW_S5");
      console.error('RPC: {"eyJabcdef.JWT_KEY_SECRET.abcdefg":1}');
      expect(getLastPayloadContent()).not.toContain("JWT_KEY_SECRET");
      console.error('RPC: {"wc%3Atopic%402%3FsymKey%3DWC_KEY_SECRET":1}');
      expect(getLastPayloadContent()).not.toContain("WC_KEY_SECRET");
      console.error('RPC: {"password=COLLIDE_ONE":1,"password=COLLIDE_TWO":2}');
      const collideLine = getLastPayloadContent().split("\n").slice(1).join("\n").slice("RPC: ".length);
      expect(collideLine).not.toContain("COLLIDE_ONE");
      expect(collideLine).not.toContain("COLLIDE_TWO");
      expect(JSON.parse(collideLine)).toEqual({ "password=[REDACTED]": 1, "password=[REDACTED]#2": 2 });
      console.error('"client_secret: password= " token="a COMBINED_SPACED_SECRET"');
      expect(getLastPayloadContent()).not.toContain("COMBINED_SPACED_SECRET");
      console.error("client_secret: password= UNQUOTED_SPACED_SECRET");
      expect(getLastPayloadContent()).not.toContain("UNQUOTED_SPACED_SECRET");
      console.error('client_secret: password : "my pass COLON_SPACED_SECRET"');
      expect(getLastPayloadContent()).not.toContain("COLON_SPACED_SECRET");
      console.error('"client_secret: password="my pass ENCLOSED_DOUBLE_KV_SECRET""');
      expect(getLastPayloadContent()).not.toContain("ENCLOSED_DOUBLE_KV_SECRET");
      console.error('"Cookie: prefs=[",","b"]; sid=FIRST_COMMA_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("FIRST_COMMA_COOKIE_SECRET");
      console.error("'Authorization: {\n  user: 'bob',\n  sig: 'SINGLE_MULTILINE_AUTH_SECRET'\n}'");
      expect(getLastPayloadContent()).not.toContain("SINGLE_MULTILINE_AUTH_SECRET");
      console.error('x-api-key: a, RPC: ["Cookie: sid=xyz"," next"]');
      const commaJsonLine = getLastPayloadContent().split("\n").slice(1).join("\n").split("RPC: ")[1];
      expect(JSON.parse(commaJsonLine)).toEqual(["Cookie: [REDACTED]", " next"]);
      const repeatedMarkerStart = performance.now();
      console.error(`${"\u0000PSEG".repeat(3200)} ["ok"]`);
      expect(performance.now() - repeatedMarkerStart).toBeLessThan(20);
      console.error('url=https://pinto.money/?foo=["ok"]');
      expect(getLastPayloadContent()).not.toContain("PSEG");
      // URL query JSON segment followed by sensitive param, Base64-padded nested & standalone KV, comma-quoted cookie variants, IPv6 colon in multiline auth, O(n) colliding object keys, and short JWT payload (`e30`)
      console.error('url=https://pinto.money/?foo=["ok"]&sig=URL_JSON_SIG_SECRET');
      expect(getLastPayloadContent()).not.toContain("URL_JSON_SIG_SECRET");
      expect(getLastPayloadContent()).not.toContain("PSEG");
      console.error('"client_secret: password= "my pass NESTED_B64_SECRET=""');
      expect(getLastPayloadContent()).not.toContain("NESTED_B64_SECRET");
      console.error('"Cookie: prefs="," ; sid=SPACE_COMMA_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("SPACE_COMMA_COOKIE_SECRET");
      console.error('"Cookie: prefs=[",")]; sid=PAREN_COMMA_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("PAREN_COMMA_COOKIE_SECRET");
      console.error('"Cookie: prefs=(",")]; sid=OPEN_PAREN_COMMA_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("OPEN_PAREN_COMMA_COOKIE_SECRET");
      console.error('"Cookie: prefs=[","\t]; sid=TAB_COMMA_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("TAB_COMMA_COOKIE_SECRET");
      console.error('"Cookie: prefs=[" ,"]; sid=LEAD_SPACE_COMMA_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("LEAD_SPACE_COMMA_COOKIE_SECRET");
      console.error("'Authorization: {\n  host: '::1',\n  sig: 'IPV6_MULTILINE_AUTH_SECRET'\n}'");
      expect(getLastPayloadContent()).not.toContain("IPV6_MULTILINE_AUTH_SECRET");
      console.error("password=YWJjZGU= RPC: [1,2]");
      const b64ArrLine = getLastPayloadContent().split("\n").slice(1).join("\n").split("RPC: ")[1];
      expect(JSON.parse(b64ArrLine)).toEqual([1, 2]);
      const collideObj: Record<string, number> = {};
      for (let idx = 0; idx < 1024; idx++) {
        collideObj[`password=COLLIDE_BATCH_${idx}`] = idx;
      }
      const collideStart = performance.now();
      console.error(collideObj);
      expect(performance.now() - collideStart).toBeLessThan(50);
      expect(getLastPayloadContent()).not.toContain("COLLIDE_BATCH_");
      console.error('RPC: {"eyJhbGciOiJub25lIn0.e30.SHORT_JWT_SIG_SECRET":1}');
      expect(getLastPayloadContent()).not.toContain("SHORT_JWT_SIG_SECRET");
      // Quoted brackets/spaces inside URL queries, multi-param bracketed URLs, NBSP whitespace before Cookie, URL inside JSON array, space-prefixed trailing token, spaced non-sensitive nested KV & padded secrets, space inside quoted comma, and strictly linear unclosed-bracket URL scanning
      console.error('url=https://pinto.money/?foo=["]"]&sig=URL_QUOTED_BRACKET_SECRET');
      expect(getLastPayloadContent()).not.toContain("URL_QUOTED_BRACKET_SECRET");
      console.error('url=https://pinto.money/?foo=["a b"]&sig=URL_QUOTED_SPACE_SECRET');
      expect(getLastPayloadContent()).not.toContain("URL_QUOTED_SPACE_SECRET");
      console.error('url=https://pinto.money/?foo=["a"]&bar=["b"]');
      expect(getLastPayloadContent()).not.toContain("PSEG");
      console.error("https://pinto.money/?q=ok\u00a0Cookie: sid=NBSP_COOKIE_SECRET");
      expect(getLastPayloadContent()).not.toContain("NBSP_COOKIE_SECRET");
      console.error(`RPC: '["https://pinto.money/[","?a=1"]'`);
      const singleQuotedUrlArr = getLastPayloadContent().split("\n").slice(1).join("\n").slice("RPC: '".length, -1);
      expect(JSON.parse(singleQuotedUrlArr)).toEqual(["<https://pinto.money/[>", "?a=1"]);
      console.error('"password=" token=" SPACE_LEAD_TOK_SECRET"');
      expect(getLastPayloadContent()).not.toContain("SPACE_LEAD_TOK_SECRET");
      console.error('client_secret: value= "NON_SENS_KEY_NESTED_SECRET"');
      expect(getLastPayloadContent()).not.toContain("NON_SENS_KEY_NESTED_SECRET");
      console.error("password=hunter2 = SPACED_EQ_VAL_SECRET");
      expect(getLastPayloadContent()).not.toContain("SPACED_EQ_VAL_SECRET");
      console.error("token=abc== DOUBLE_PAD_VAL_SECRET");
      expect(getLastPayloadContent()).not.toContain("DOUBLE_PAD_VAL_SECRET");
      console.error("password=p@ss: COLON_VAL_SECRET");
      expect(getLastPayloadContent()).not.toContain("COLON_VAL_SECRET");
      console.error('"Cookie: prefs=", "; sid=INNER_SPACE_COMMA_SECRET"');
      expect(getLastPayloadContent()).not.toContain("INNER_SPACE_COMMA_SECRET");
      console.error("'Authorization: {\n  sep: ', ',\n  sig: 'COMMA_SPACE_MULTILINE_SECRET'\n}'");
      expect(getLastPayloadContent()).not.toContain("COMMA_SPACE_MULTILINE_SECRET");
      const logUnclosedUrl = () => console.error('https://a/["'.repeat(1024));
      logUnclosedUrl();
      // Unicode whitespace inside quoted URL brackets, single-quoted & double-quoted wrapped bracketed URLs, nested Base64 padding, spaced RPC label & protected JSON after Base64 padding, inner double-quoted KV inside single-quoted JSON array, mixed-bracket O(n) URL rollback, and malformed prior bracketed URL param
      console.error('url=https://pinto.money/?q=["a\u00a0b"]&sig=NBSP_URL_QUOTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("NBSP_URL_QUOTED_SECRET");
      console.error('url=https://pinto.money/?q=["a\u3000b"]&sig=IDEO_SPACE_URL_SECRET');
      expect(getLastPayloadContent()).not.toContain("IDEO_SPACE_URL_SECRET");
      console.error("url=https://pinto.money/?foo=['ok']&sig=SINGLE_QUOTE_URL_SECRET");
      expect(getLastPayloadContent()).not.toContain("SINGLE_QUOTE_URL_SECRET");
      console.error('url="https://pinto.money/?foo=["a"]&sig=DOUBLE_WRAPPED_URL_SECRET"');
      expect(getLastPayloadContent()).not.toContain("DOUBLE_WRAPPED_URL_SECRET");
      console.error("client_secret: password= c2VjcmV0MQ==");
      expect(getLastPayloadContent()).not.toContain("c2VjcmV0MQ");
      console.error("password=YWJjZGU= RPC : [1,2]");
      const spacedRpcLine = getLastPayloadContent().split("\n").slice(1).join("\n").split("RPC : ")[1];
      expect(JSON.parse(spacedRpcLine)).toEqual([1, 2]);
      console.error('password=YWJjZGU= {"status":503}');
      const afterPadObjLine = getLastPayloadContent().split("\n").slice(1).join("\n").split("password=[REDACTED] ")[1];
      expect(JSON.parse(afterPadObjLine)).toEqual({ status: 503 });
      console.error(`RPC: '["https://pinto.money/[","?a=1","token=INNER_ARR_TOK_SECRET"]'`);
      const innerArrLine = getLastPayloadContent().split("\n").slice(1).join("\n").slice("RPC: '".length, -1);
      expect(innerArrLine).not.toContain("INNER_ARR_TOK_SECRET");
      expect(JSON.parse(innerArrLine)).toEqual(["<https://pinto.money/[>", "?a=1", "token=[REDACTED]"]);
      const logMixedBrackets = () => console.error('ab://[""{]'.repeat(1024));
      logMixedBrackets();
      console.error('url=https://pinto.money/?foo=["a",]&bar=["b"]&sig=MALFORMED_PRIOR_PARAM_SECRET');
      expect(getLastPayloadContent()).not.toContain("MALFORMED_PRIOR_PARAM_SECRET");
      expect(getLastPayloadContent()).not.toContain("PSEG");
      // Combined nested Base64 + spaced RPC label, literal NUL byte inside password, earlier unmatched URL quote before second URL, colon-prefixed bracketed URL query, single-quoted JSON array with Cookie/Authorization, and intermediate malformed URL bracketed param
      console.error("client_secret: password= YWJjZGU= RPC : [1,2]");
      const combinedPadContent = getLastPayloadContent();
      expect(combinedPadContent).not.toContain("YWJjZGU");
      expect(JSON.parse(combinedPadContent.split("\n").slice(1).join("\n").split("RPC : ")[1])).toEqual([1, 2]);
      console.error("password=\u0000LITERAL_NUL_PW_SECRET");
      expect(getLastPayloadContent()).not.toContain("LITERAL_NUL_PW_SECRET");
      console.error('https://a/[\' url=https://pinto.money/?foo=["a"]&sig=POST_UNMATCHED_URL_SECRET');
      expect(getLastPayloadContent()).not.toContain("POST_UNMATCHED_URL_SECRET");
      console.error('url="https://pinto.money/?foo=[":8080"]&sig=COLON_BRACKET_URL_SECRET"');
      expect(getLastPayloadContent()).not.toContain("COLON_BRACKET_URL_SECRET");
      console.error(`RPC: '["Cookie: sid=SINGLE_ARR_COOKIE_SECRET"]'`);
      const singleArrCookieLine = getLastPayloadContent().split("\n").slice(1).join("\n").slice("RPC: '".length, -1);
      expect(singleArrCookieLine).not.toContain("SINGLE_ARR_COOKIE_SECRET");
      expect(JSON.parse(singleArrCookieLine)).toEqual(["Cookie: [REDACTED]"]);
      console.error(`RPC: '["Authorization: Bearer SINGLE_ARR_AUTH_SECRET"]'`);
      const singleArrAuthLine = getLastPayloadContent().split("\n").slice(1).join("\n").slice("RPC: '".length, -1);
      expect(singleArrAuthLine).not.toContain("SINGLE_ARR_AUTH_SECRET");
      expect(JSON.parse(singleArrAuthLine)).toEqual(["Authorization: [REDACTED]"]);
      console.error('url=https://pinto.money/?foo=["x"]&mid=["a",]&bar=["b"]&sig=MID_MALFORMED_URL_SECRET');
      expect(getLastPayloadContent()).not.toContain("MID_MALFORMED_URL_SECRET");
      expect(getLastPayloadContent()).not.toContain("PSEG");
      // Nested URL inside balanced query array, mixed-quote cookie, spaced `=` label after Base64, quoted nested Base64, second-element colon query, single-quoted JSON arrays with trailing `","`, quoted-bracket malformed URL param, and linear JWT + stack-frame checks
      console.error('url=https://pinto.money/?foo=["https://example.org"]&sig=NESTED_URL_QUERY_SECRET');
      expect(getLastPayloadContent()).not.toContain("NESTED_URL_QUERY_SECRET");
      console.error('"Cookie: prefs="]\'"; sid=MIXED_QUOTE_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("MIXED_QUOTE_COOKIE_SECRET");
      console.error("password=YWJjZGU= RPC = [1,2]");
      const spacedEqRpcLine = getLastPayloadContent().split("\n").slice(1).join("\n").split("RPC = ")[1];
      expect(JSON.parse(spacedEqRpcLine)).toEqual([1, 2]);
      console.error('"client_secret: password= YWJjZGU="');
      expect(getLastPayloadContent()).not.toContain("YWJjZGU");
      console.error('url="https://pinto.money/?foo=["x",":8080"]&sig=SECOND_COLON_URL_SECRET"');
      expect(getLastPayloadContent()).not.toContain("SECOND_COLON_URL_SECRET");
      console.error(`RPC: '["Cookie: sid=COMMA_ELEM_COOKIE_SECRET",","]'`);
      const commaElemCookie = getLastPayloadContent().split("\n").slice(1).join("\n").slice("RPC: '".length, -1);
      expect(commaElemCookie).not.toContain("COMMA_ELEM_COOKIE_SECRET");
      expect(JSON.parse(commaElemCookie)).toEqual(["Cookie: [REDACTED]", ","]);
      console.error(`RPC: '["Authorization: Bearer COMMA_ELEM_AUTH_SECRET",","]'`);
      const commaElemAuth = getLastPayloadContent().split("\n").slice(1).join("\n").slice("RPC: '".length, -1);
      expect(commaElemAuth).not.toContain("COMMA_ELEM_AUTH_SECRET");
      expect(JSON.parse(commaElemAuth)).toEqual(["Authorization: [REDACTED]", ","]);
      console.error('url=https://pinto.money/?foo=["x"]&mid=["[",]&bar=["b"]&sig=QUOTED_OPEN_BRACKET_URL_SECRET');
      expect(getLastPayloadContent()).not.toContain("QUOTED_OPEN_BRACKET_URL_SECRET");
      expect(getLastPayloadContent()).not.toContain("PSEG");
      const jwtBacktrackStart = performance.now();
      console.error("eyJabcdef-".repeat(1600));
      expect(performance.now() - jwtBacktrackStart).toBeLessThan(15);
      // Hyphen-adjacent JWTs, exact mixed-quote & quoted-comma cookies, namespaced 2-tuples, spaced `=` nested KV,
      // nested sensitive URLs, spaced nested/colon query arrays, quoted Base64 + spaced `=`, empty cookie JSON array,
      // and O(n) Viem chain + Discord alert header checks
      console.error('"Cookie: prefs="]\'; sid=EXACT_MIXED_QUOTE_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("EXACT_MIXED_QUOTE_COOKIE_SECRET");
      console.error(["oauth:access_token", "OAUTH_TUPLE_SECRET"]);
      expect(getLastPayloadContent()).not.toContain("OAUTH_TUPLE_SECRET");
      console.error("client_secret: password= hunter2 = SPACED_EQ_NESTED_SECRET");
      expect(getLastPayloadContent()).not.toContain("hunter2");
      expect(getLastPayloadContent()).not.toContain("SPACED_EQ_NESTED_SECRET");
      console.error('"Cookie: prefs=foo","; sid=QUOTED_COMMA_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("QUOTED_COMMA_COOKIE_SECRET");
      console.error("url=https://pinto.money/?foo=['https://example.org/?sig=NESTED_SINGLE_URL_SECRET']");
      expect(getLastPayloadContent()).not.toContain("NESTED_SINGLE_URL_SECRET");
      console.error(
        "jwt-eyJhbGciOiJI.eyJzdWIi.c2lnbmF0dXJl pre-eyJhbGciOiJI.eyJzdWIi.c2lnbmF0dXJl-post v1.eyJhbGciOiJI.eyJzdWIi.c2lnbmF0dXJl https://pinto.money/?ref=x-eyJhbGciOiJI.eyJzdWIi.c2lnbmF0dXJl",
      );
      expect(getLastPayloadContent()).not.toContain("eyJhbGciOiJI");
      expect(getLastPayloadContent()).not.toContain("c2lnbmF0dXJl");
      console.error('url=https://pinto.money/?foo=["see https://example.org"]&sig=SPACED_NESTED_URL_SECRET');
      expect(getLastPayloadContent()).not.toContain("SPACED_NESTED_URL_SECRET");
      console.error('url="https://pinto.money/?foo=["x",":8080 test"]&sig=SECOND_COLON_SPACED_URL_SECRET"');
      expect(getLastPayloadContent()).not.toContain("SECOND_COLON_SPACED_URL_SECRET");
      console.error('"client_secret: password= YWJjZGU=" RPC = [1,2]');
      const quotedBase64SpacedEq = getLastPayloadContent();
      expect(quotedBase64SpacedEq).not.toContain("YWJjZGU");
      expect(JSON.parse(quotedBase64SpacedEq.split("\n").slice(1).join("\n").split("RPC = ")[1])).toEqual([1, 2]);
      console.error('https://a/[" url=https://pinto.money/?foo=["a"]&sig=SAME_QUOTE_UNMATCHED_SECRET');
      expect(getLastPayloadContent()).not.toContain("SAME_QUOTE_UNMATCHED_SECRET");
      console.error(`RPC: '["Cookie:",","]'`);
      const emptyCookieCommaArr = getLastPayloadContent().split("\n").slice(1).join("\n").slice("RPC: '".length, -1);
      expect(JSON.parse(emptyCookieCommaArr)).toEqual(["Cookie:", ","]);
      console.error('"Cookie: prefs=[",",","]; sid=DOUBLE_COMMA_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("DOUBLE_COMMA_COOKIE_SECRET");
      console.error('"client_secret: value=" QUOTED_NON_SENSITIVE_INNER_SECRET""');
      expect(getLastPayloadContent()).not.toContain("QUOTED_NON_SENSITIVE_INNER_SECRET");
      console.error(`RPC: '["Cookie: a=b","; ok"]'`);
      const semicolonJsonArr = getLastPayloadContent().split("\n").slice(1).join("\n").slice("RPC: '".length, -1);
      expect(JSON.parse(semicolonJsonArr)).toEqual(["Cookie: [REDACTED]", "; ok"]);
      console.error('url="https://pinto.money/?foo=[",",","]&sig=DOUBLE_COMMA_URL_SECRET"');
      expect(getLastPayloadContent()).not.toContain("DOUBLE_COMMA_URL_SECRET");
      console.error('"Cookie: prefs="] \'; sid=SPACED_MIXED_QUOTE_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("SPACED_MIXED_QUOTE_COOKIE_SECRET");
      console.error(["oauth:access_token ", "TRIMMED_OAUTH_TUPLE_SECRET"]);
      expect(getLastPayloadContent()).not.toContain("TRIMMED_OAUTH_TUPLE_SECRET");
      console.error(
        'https://a/[" "url=https://a/[" "url=https://a/[" "url=https://pinto.money/?foo=["x"]&sig=STACKED_MALFORMED_URL_SECRET',
      );
      expect(getLastPayloadContent()).not.toContain("STACKED_MALFORMED_URL_SECRET");
      // Arbitrary-length quoted comma arrays, quoted Base64 with semicolon or JSON string tail, truncated nested KV,
      // rollback-budget fail-closed redaction on 16x malformed prefixes, and spaced comma JSON element
      console.error('"Cookie: prefs=[",",",",","]; sid=TRIPLE_COMMA_COOKIE_SECRET"');
      expect(getLastPayloadContent()).not.toContain("TRIPLE_COMMA_COOKIE_SECRET");
      console.error('url="https://pinto.money/?foo=[",",",",","]&sig=TRIPLE_COMMA_URL_SECRET"');
      expect(getLastPayloadContent()).not.toContain("TRIPLE_COMMA_URL_SECRET");
      console.error('"client_secret: password= YWJjZGU="; RPC = [1,2]');
      const semiBase64Line = getLastPayloadContent();
      expect(semiBase64Line).not.toContain("YWJjZGU");
      expect(JSON.parse(semiBase64Line.split("\n").slice(1).join("\n").split("RPC = ")[1])).toEqual([1, 2]);
      console.error('"client_secret: value=" TRUNCATED_NESTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_NESTED_SECRET");
      console.error(`${'https://a/[" "url='.repeat(16)}https://pinto.money/?foo=["x"]&sig=BUDGET_EXHAUSTED_URL_SECRET`);
      expect(getLastPayloadContent()).not.toContain("BUDGET_EXHAUSTED_URL_SECRET");
      console.error(`"client_secret: password= YWJjZGU=" RPC = '["ok"]'`);
      const quotedBase64JsonLine = getLastPayloadContent();
      expect(quotedBase64JsonLine).not.toContain("YWJjZGU");
      expect(JSON.parse(quotedBase64JsonLine.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -1))).toEqual(
        ["ok"],
      );
      console.error(`RPC: '["Cookie:",", "]'`);
      const spacedCommaCookieArr = getLastPayloadContent().split("\n").slice(1).join("\n").slice("RPC: '".length, -1);
      expect(JSON.parse(spacedCommaCookieArr)).toEqual(["Cookie:", ", "]);
      // Quoted Base64 followed by plain prose fails closed so no ambiguous nested key (`Payload=`, `Key=`, `Pin=`,
      // `b64=`, `myValue=`, `config2=`, `Foo=`, `ID==`, `psk=`, `pat=`) can ever leak a trailing secret
      console.error('"client_secret: password= YWJjZGU=" request failed');
      const base64ProseLine = getLastPayloadContent().split("\n").slice(1).join("\n");
      expect(base64ProseLine).not.toContain("YWJjZGU");
      expect(base64ProseLine).toBe('"client_secret: [REDACTED]');
      console.error('"password=YWJjZGU=" request failed');
      const standaloneBase64ProseLine = getLastPayloadContent().split("\n").slice(1).join("\n");
      expect(standaloneBase64ProseLine).not.toContain("YWJjZGU");
      expect(standaloneBase64ProseLine).toBe('"password=[REDACTED]');
      console.error('"client_secret=value=" TRUNCATED_EQ_NESTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_EQ_NESTED_SECRET");
      console.error('"client_secret=key=" TRUNCATED_KEY_NESTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_KEY_NESTED_SECRET");
      console.error('"client_secret=Key=" TRUNCATED_PASCAL_KEY_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_PASCAL_KEY_SECRET");
      console.error('"client_secret=Pin=" TRUNCATED_PIN_NESTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_PIN_NESTED_SECRET");
      console.error('"client_secret=b64=" TRUNCATED_B64_NESTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_B64_NESTED_SECRET");
      console.error('"client_secret=Payload=" TRUNCATED_PASCAL_PAYLOAD_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_PASCAL_PAYLOAD_SECRET");
      console.error('"client_secret=Context=" TRUNCATED_PASCAL_CONTEXT_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_PASCAL_CONTEXT_SECRET");
      console.error('"client_secret=foo=Bar=" TRUNCATED_DOUBLE_EQ_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_DOUBLE_EQ_SECRET");
      console.error('"client_secret=Key=" YWJjZGU=""');
      expect(getLastPayloadContent()).not.toContain("YWJjZGU");
      console.error('"password=YWJjZGU=" failed (password="first SECOND")');
      const subsequentQuotedPw = getLastPayloadContent();
      expect(subsequentQuotedPw).not.toContain("YWJjZGU");
      expect(subsequentQuotedPw).not.toContain("first");
      expect(subsequentQuotedPw).not.toContain("SECOND");
      console.error(`"password=YWJjZGU=" failed; RPC = '["ok"]'`);
      const proseThenRpcJson = getLastPayloadContent();
      expect(proseThenRpcJson).not.toContain("YWJjZGU");
      expect(JSON.parse(proseThenRpcJson.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -1))).toEqual([
        "ok",
      ]);
      // Strict semicolon & delimiter guards: never cut on punctuation/bare brackets/non-sensitive inner quotes,
      // while preserving `RPC= ["ok"]` and keeping quoteCtx synced across `; RPC = '["password=abc","ok"]'`
      console.error('"password="hunter2;) SECRET_I"');
      expect(getLastPayloadContent()).not.toContain("SECRET_I");
      console.error('"password="abc;;SECRET_B"');
      expect(getLastPayloadContent()).not.toContain("SECRET_B");
      console.error('"password="hunter2; ; SECRET_H"');
      expect(getLastPayloadContent()).not.toContain("SECRET_H");
      console.error('"password="hunter2;, SECRET_J"');
      expect(getLastPayloadContent()).not.toContain("SECRET_J");
      console.error('"password="abc; [SECRET_C]"');
      expect(getLastPayloadContent()).not.toContain("SECRET_C");
      console.error('"password=" hunter2; note: SECRET_F"');
      expect(getLastPayloadContent()).not.toContain("SECRET_F");
      console.error('"password="hunter2 (y=\'SECRET_L\')"');
      expect(getLastPayloadContent()).not.toContain("SECRET_L");
      console.error('"client_secret: password="first;;SECOND""');
      expect(getLastPayloadContent()).not.toContain("SECOND");
      console.error('"client_secret: password="first user=\'SECOND\'""');
      expect(getLastPayloadContent()).not.toContain("SECOND");
      console.error('"password=YWJjZGU=" password=";first SECOND"');
      expect(getLastPayloadContent()).not.toContain("YWJjZGU");
      expect(getLastPayloadContent()).not.toContain("SECOND");
      console.error('"password=YWJjZGU=" failed (password=":first SECOND")');
      expect(getLastPayloadContent()).not.toContain("YWJjZGU");
      expect(getLastPayloadContent()).not.toContain("SECOND");
      console.error('"client_secret=Key=" YWJjZGU=".');
      expect(getLastPayloadContent()).not.toContain("YWJjZGU");
      console.error('"client_secret=Key=" YWJjZGU=": failed"');
      expect(getLastPayloadContent()).not.toContain("YWJjZGU");
      console.error('"password=YWJjZGU=" RPC= ["ok"]');
      const tightEqJsonRpc = getLastPayloadContent();
      expect(tightEqJsonRpc).not.toContain("YWJjZGU");
      expect(JSON.parse(tightEqJsonRpc.split("\n").slice(1).join("\n").split("RPC= ")[1])).toEqual(["ok"]);
      console.error(`"password=YWJjZGU=" failed; RPC = '["password=abc","ok"]'`);
      const proseThenSecretRpcJson = getLastPayloadContent();
      expect(proseThenSecretRpcJson).not.toContain("YWJjZGU");
      expect(proseThenSecretRpcJson).not.toContain("abc");
      expect(
        JSON.parse(proseThenSecretRpcJson.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -1)),
      ).toEqual(["password=[REDACTED]", "ok"]);
      // Colon-key alignment with KV_SECRET_PREFIX_RE, spaced Base64 + punctuation, delimiter cut + trailing RPC JSON,
      // strict JSON array/empty-object checks, and quoteCtx preservation on inner-quote delimiter cuts
      console.error("\"password=YWJjZGU=\" failed token:':first SECOND'");
      expect(getLastPayloadContent()).not.toContain("SECOND");
      console.error("\"password=YWJjZGU=\" failed session:';first SECOND'");
      expect(getLastPayloadContent()).not.toContain("SECOND");
      console.error('"client_secret: password= YWJjZGU=".');
      expect(getLastPayloadContent()).not.toContain("YWJjZGU");
      console.error('"client_secret: password= YWJjZGU=": failed"');
      expect(getLastPayloadContent()).not.toContain("YWJjZGU");
      console.error(`"password=YWJjZGU=" failed (password=":first SECOND") RPC = '["password=abc","ok"]'`);
      const delimThenRpcJson = getLastPayloadContent();
      expect(delimThenRpcJson).not.toContain("YWJjZGU");
      expect(delimThenRpcJson).not.toContain("SECOND");
      expect(delimThenRpcJson).not.toContain("abc");
      expect(JSON.parse(delimThenRpcJson.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -1))).toEqual([
        "password=[REDACTED]",
        "ok",
      ]);
      console.error('"password="hunter2; note: [SECRET_F]"');
      expect(getLastPayloadContent()).not.toContain("SECRET_F");
      console.error('"password=YWJjZGU=" failed; ctx={}');
      const emptyObjCtx = getLastPayloadContent();
      expect(emptyObjCtx).not.toContain("YWJjZGU");
      expect(JSON.parse(emptyObjCtx.split("\n").slice(1).join("\n").split("ctx=")[1])).toEqual({});
      console.error(`"password="x (password="c; RPC = '["ok"]'"`);
      const innerQuoteParenRpc = getLastPayloadContent();
      expect(JSON.parse(innerQuoteParenRpc.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -2))).toEqual([
        "ok",
      ]);
      console.error('"password="x [token="c; ctx={"a":"ok"}"');
      const innerQuoteBracketCtx = getLastPayloadContent();
      expect(JSON.parse(innerQuoteBracketCtx.split("\n").slice(1).join("\n").split("ctx=")[1].slice(0, -1))).toEqual({
        a: "ok",
      });
      // Double-quoted non-sensitive colon keys, invalid JSON array prefixes vs multiline JSON, nested client_secret
      // inner-quote JSON, mixed-quote outer/inner KV pairs, and space-delimited trailing password before RPC JSON
      console.error('"password=YWJjZGU=" failed token:":first SECOND"');
      expect(getLastPayloadContent()).not.toContain("SECOND");
      console.error('"password=YWJjZGU=" failed session:";first SECOND"');
      expect(getLastPayloadContent()).not.toContain("SECOND");
      console.error('"password="hunter2; note: [123SECRET_F]"');
      expect(getLastPayloadContent()).not.toContain("123SECRET_F");
      console.error('"password="hunter2; note: [-SECRET_F]"');
      expect(getLastPayloadContent()).not.toContain("SECRET_F");
      console.error('"password="hunter2; note: [trueSECRET_F]"');
      expect(getLastPayloadContent()).not.toContain("SECRET_F");
      console.error('"password="hunter2; note: [[SECRET_F]]"');
      expect(getLastPayloadContent()).not.toContain("SECRET_F");
      console.error('"client_secret: password="x [token="c; ctx={"a":"ok"}"');
      const nestedInnerQuoteCtx = getLastPayloadContent();
      expect(JSON.parse(nestedInnerQuoteCtx.split("\n").slice(1).join("\n").split("ctx=")[1].slice(0, -1))).toEqual({
        a: "ok",
      });
      console.error('"password=YWJjZGU=" failed; ctx=[\n 1,2\n]');
      const multilineArrayCtx = getLastPayloadContent();
      expect(multilineArrayCtx).not.toContain("YWJjZGU");
      expect(JSON.parse(multilineArrayCtx.split("\n").slice(1).join("\n").split("ctx=")[1])).toEqual([1, 2]);
      console.error(`"password='x [token="SECRET_Y, RPC = '["ok"]'"`);
      const mixedOuterSingleToken = getLastPayloadContent();
      expect(mixedOuterSingleToken).not.toContain("SECRET_Y");
      expect(
        JSON.parse(mixedOuterSingleToken.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -2)),
      ).toEqual(["ok"]);
      console.error(`"password="x [token='c, RPC = '["ok"]'"`);
      const mixedInnerSingleBracket = getLastPayloadContent();
      expect(
        JSON.parse(mixedInnerSingleBracket.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -2)),
      ).toEqual(["ok"]);
      console.error(`"password="x (password='c; RPC = '["ok"]'"`);
      const mixedInnerSingleParen = getLastPayloadContent();
      expect(
        JSON.parse(mixedInnerSingleParen.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -2)),
      ).toEqual(["ok"]);
      console.error(`"password=YWJjZGU=" failed password=":first SECOND" RPC = '["password=abc","ok"]'`);
      const spaceDelimThenRpcJson = getLastPayloadContent();
      expect(spaceDelimThenRpcJson).not.toContain("YWJjZGU");
      expect(spaceDelimThenRpcJson).not.toContain("SECOND");
      expect(spaceDelimThenRpcJson).not.toContain("abc");
      expect(
        JSON.parse(spaceDelimThenRpcJson.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -1)),
      ).toEqual(["password=[REDACTED]", "ok"]);
      // Single-quoted Base64 followed by next credential, spaced/unclosed non-sensitive inner quotes, invalid quoted
      // JSON containers, quoteCtx sync on RPC arrays with credentials, and O(n) repeated unmatched `; a=[1` scaling
      console.error("\"password='YWJjZGU='; token='first SECOND'\"");
      const singleQuotedB64ThenToken = getLastPayloadContent();
      expect(singleQuotedB64ThenToken).not.toContain("YWJjZGU");
      expect(singleQuotedB64ThenToken).not.toContain("first");
      expect(singleQuotedB64ThenToken).not.toContain("SECOND");
      console.error('"password=YWJjZGU=" failed token: ":first SECOND"');
      expect(getLastPayloadContent()).not.toContain("SECOND");
      console.error('"password=YWJjZGU=" failed token:":first SECOND');
      expect(getLastPayloadContent()).not.toContain("SECOND");
      console.error('"password=YWJjZGU=" failed note:"SECRET_P tail');
      expect(getLastPayloadContent()).not.toContain("SECRET_P");
      console.error('"password="hunter2; note: ["bad" SECRET_F]"');
      expect(getLastPayloadContent()).not.toContain("SECRET_F");
      console.error('"password="hunter2; note: {"a":SECRET_H}"');
      expect(getLastPayloadContent()).not.toContain("SECRET_H");
      console.error(`"password=YWJjZGU=" failed token:":first SECOND" RPC = '["password=abc","ok"]'`);
      const nonSensitiveInnerThenRpcJson = getLastPayloadContent();
      expect(nonSensitiveInnerThenRpcJson).not.toContain("YWJjZGU");
      expect(nonSensitiveInnerThenRpcJson).not.toContain("SECOND");
      expect(nonSensitiveInnerThenRpcJson).not.toContain("abc");
      expect(
        JSON.parse(nonSensitiveInnerThenRpcJson.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -1)),
      ).toEqual(["password=[REDACTED]", "ok"]);
      console.error(`"password='x [token="SECRET_Y, RPC = '["password=abc","ok"]'"`);
      const mixedOuterSingleCredRpc = getLastPayloadContent();
      expect(mixedOuterSingleCredRpc).not.toContain("SECRET_Y");
      expect(mixedOuterSingleCredRpc).not.toContain("abc");
      expect(
        JSON.parse(mixedOuterSingleCredRpc.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -2)),
      ).toEqual(["password=[REDACTED]", "ok"]);
      console.error(`"password="x [token='c, RPC = '["password=abc","ok"]'"`);
      const mixedInnerSingleBracketCredRpc = getLastPayloadContent();
      expect(mixedInnerSingleBracketCredRpc).not.toContain("abc");
      expect(
        JSON.parse(mixedInnerSingleBracketCredRpc.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -2)),
      ).toEqual(["password=[REDACTED]", "ok"]);
      console.error(`"password="x (password='c; RPC = '["password=abc","ok"]'"`);
      const mixedInnerSingleParenCredRpc = getLastPayloadContent();
      expect(mixedInnerSingleParenCredRpc).not.toContain("abc");
      expect(
        JSON.parse(mixedInnerSingleParenCredRpc.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -2)),
      ).toEqual(["password=[REDACTED]", "ok"]);
      const unmatchedJsonAssignSmallStart = performance.now();
      console.error(`"password="x${"; a=[1".repeat(500)}`);
      const unmatchedJsonAssignSmallMs = performance.now() - unmatchedJsonAssignSmallStart;
      const unmatchedJsonAssignStart = performance.now();
      console.error(`"password="x${"; a=[1".repeat(2000)}`);
      const unmatchedJsonAssignMs = performance.now() - unmatchedJsonAssignStart;
      expect(unmatchedJsonAssignMs).toBeLessThan(Math.max(50, unmatchedJsonAssignSmallMs * 8));
      // Spaced/punctuated non-sensitive `=` inner quotes, multi-quote invalid JSON containers (including opposite-quote
      // wrapper), unclosed inner quotes before RPC JSON, comma/paren-prefixed credentials, split-arg & format-string
      // credentials, array-valued KV secrets, multiline JSON in odd quote parity, JSON string quoteCtx preservation,
      // structural delimiter quoteCtx sync, and linear EIP-712 struct validation
      console.error('"password="hunter2 note=" SECRET_S tail"');
      expect(getLastPayloadContent()).not.toContain("SECRET_S");
      console.error('"password="hunter2 note=", SECRET_C"');
      expect(getLastPayloadContent()).not.toContain("SECRET_C");
      console.error('"password="hunter2 note=". SECRET_D"');
      expect(getLastPayloadContent()).not.toContain("SECRET_D");
      console.error('"password="hunter2; note=" SECRET_E"');
      expect(getLastPayloadContent()).not.toContain("SECRET_E");
      console.error('"password="hunter2; note="; SECRET_Q"');
      expect(getLastPayloadContent()).not.toContain("SECRET_Q");
      console.error('"api_key="k1 a=" SECRET_G"');
      expect(getLastPayloadContent()).not.toContain("SECRET_G");
      console.error('"password="hunter2 user="bob" SECRET_W"');
      expect(getLastPayloadContent()).not.toContain("SECRET_W");
      console.error('"password="hunter2; note: [1, "bad" SECRET_F2]"');
      expect(getLastPayloadContent()).not.toContain("SECRET_F2");
      console.error('"password="hunter2; note: [1, "SECRET_F3" invalid]"');
      expect(getLastPayloadContent()).not.toContain("SECRET_F3");
      console.error('"password="hunter2; note: {"a": "x" SECRET_I}"');
      expect(getLastPayloadContent()).not.toContain("SECRET_I");
      console.error('"password="hunter2; note: {"a":"b","c" SECRET_J}"');
      expect(getLastPayloadContent()).not.toContain("SECRET_J");
      console.error('"password="hunter2; note: {"a":"SECRET_H2",}"');
      expect(getLastPayloadContent()).not.toContain("SECRET_H2");
      console.error('"password=\'hunter2; note: {"a":SECRET_H3}\'"');
      expect(getLastPayloadContent()).not.toContain("SECRET_H3");
      console.error(`"password=YWJjZGU=" failed note:"SECRET_P tail; RPC = '["password=abc","ok"]'"`);
      const unclosedNoteBeforeRpc = getLastPayloadContent();
      expect(unclosedNoteBeforeRpc).not.toContain("YWJjZGU");
      expect(unclosedNoteBeforeRpc).not.toContain("SECRET_P");
      expect(unclosedNoteBeforeRpc).not.toContain("abc");
      expect(
        JSON.parse(unclosedNoteBeforeRpc.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -2)),
      ).toEqual(["password=[REDACTED]", "ok"]);
      console.error('"password=\'YWJjZGU=\' ; token=",first SECOND""');
      const commaPrefixedToken = getLastPayloadContent();
      expect(commaPrefixedToken).not.toContain("YWJjZGU");
      expect(commaPrefixedToken).not.toContain("first");
      expect(commaPrefixedToken).not.toContain("SECOND");
      console.error('"password=\'YWJjZGU=\' ; token=")first SECOND""');
      const parenPrefixedToken = getLastPayloadContent();
      expect(parenPrefixedToken).not.toContain("YWJjZGU");
      expect(parenPrefixedToken).not.toContain("first");
      expect(parenPrefixedToken).not.toContain("SECOND");
      console.error("privateKey=", "SPLIT_PRIVKEY_SECRET");
      expect(getLastPayloadContent()).not.toContain("SPLIT_PRIVKEY_SECRET");
      console.error("token=", "SPLIT_TOKEN_SECRET");
      expect(getLastPayloadContent()).not.toContain("SPLIT_TOKEN_SECRET");
      console.error("password=%s", "first INTERP_SECOND_SECRET");
      const interpPw = getLastPayloadContent();
      expect(interpPw).not.toContain("first");
      expect(interpPw).not.toContain("INTERP_SECOND_SECRET");
      console.error("Authorization: %s", "Bearer", "INTERP_TRAILING_AUTH_SECRET");
      expect(getLastPayloadContent()).not.toContain("INTERP_TRAILING_AUTH_SECRET");
      console.error('password=["first","ARRAY_SECOND_SECRET"]');
      const arrayKv = getLastPayloadContent();
      expect(arrayKv).not.toContain("first");
      expect(arrayKv).not.toContain("ARRAY_SECOND_SECRET");
      console.error(`"password='x; ctx=[\n 1,2\n]"`);
      const oddParityMultilineCtx = getLastPayloadContent();
      expect(oddParityMultilineCtx).toContain("ctx=[\n 1,2\n]");
      console.error('{"msg":"password=x RPC = [1] token=JSON_STR_SECRET","code":-32000');
      const truncatedJsonStr = getLastPayloadContent();
      expect(truncatedJsonStr).not.toContain("JSON_STR_SECRET");
      expect(truncatedJsonStr).toContain('"msg":"password=[REDACTED] RPC = [1] token=[REDACTED]","code":-32000');
      console.error('{"msg":"password=x, ctx={} token=JSON_STR_SECRET2","code":-32000}');
      const completeJsonStr = getLastPayloadContent();
      expect(completeJsonStr).not.toContain("JSON_STR_SECRET2");
      expect(JSON.parse(completeJsonStr.split("\n").slice(1).join("\n"))).toEqual({
        msg: "password=[REDACTED], ctx={} token=[REDACTED]",
        code: -32000,
      });
      console.error(`"password="x (RPC = '["password=abc","ok"]')"`);
      const structDelimRpc = getLastPayloadContent();
      expect(structDelimRpc).not.toContain("abc");
      expect(JSON.parse(structDelimRpc.split("\n").slice(1).join("\n").split("RPC = '")[1].slice(0, -3))).toEqual([
        "password=[REDACTED]",
        "ok",
      ]);
      console.error("Authorization: %s%c", "Bearer", "", "INTERP_STYLE_AUTH_SECRET");
      expect(getLastPayloadContent()).not.toContain("INTERP_STYLE_AUTH_SECRET");
      console.error("Authorization: %s%%", "Bearer", "INTERP_PCT_AUTH_SECRET");
      expect(getLastPayloadContent()).not.toContain("INTERP_PCT_AUTH_SECRET");
      console.error("Cookie: %s%c", "sid=", "", "INTERP_STYLE_COOKIE_SECRET");
      expect(getLastPayloadContent()).not.toContain("INTERP_STYLE_COOKIE_SECRET");
      console.error(`password${" ".repeat(56)}=%s`, "first PADDED_FMT_SECOND_SECRET");
      expect(getLastPayloadContent()).not.toContain("PADDED_FMT_SECOND_SECRET");
      console.error("password=%c%s", "color:red", "first STYLE_BEFORE_FMT_SECRET");
      expect(getLastPayloadContent()).not.toContain("STYLE_BEFORE_FMT_SECRET");
      console.error('"password="hunter2; note: [1, "", "EMPTY_STR_ARR_SECRET" invalid]"');
      expect(getLastPayloadContent()).not.toContain("EMPTY_STR_ARR_SECRET");
      console.error('"password=[",first ARR_COMMA_SECOND_SECRET"]"');
      const commaArrElem = getLastPayloadContent();
      expect(commaArrElem).not.toContain("first");
      expect(commaArrElem).not.toContain("ARR_COMMA_SECOND_SECRET");
      console.error('"password=[") first ARR_PAREN_EQ_SECRET="]"');
      const parenEqArrElem = getLastPayloadContent();
      expect(parenEqArrElem).not.toContain("first");
      expect(parenEqArrElem).not.toContain("ARR_PAREN_EQ_SECRET");
      console.error('"password=") first PAREN_EQ_EOL_SECRET=""');
      expect(getLastPayloadContent()).not.toContain("PAREN_EQ_EOL_SECRET");
      console.error('"password=") first PAREN_EQ_SPACE_SECRET="" ');
      expect(getLastPayloadContent()).not.toContain("PAREN_EQ_SPACE_SECRET");
      console.error('"password=") first PAREN_EQ_TRAIL_SECRET="" failed');
      expect(getLastPayloadContent()).not.toContain("PAREN_EQ_TRAIL_SECRET");
      console.error('"password=") first PAREN_COLON_SECRET:""');
      expect(getLastPayloadContent()).not.toContain("PAREN_COLON_SECRET");
      console.error('"password=") first PAREN_CLOSE_SECRET=")"');
      expect(getLastPayloadContent()).not.toContain("PAREN_CLOSE_SECRET");
      console.error('"password=") first S2="x"');
      expect(getLastPayloadContent()).not.toContain("first");
      console.error('"password=") first S2="x""');
      const parenLetterEnclosed = getLastPayloadContent();
      expect(parenLetterEnclosed).not.toContain("first");
      expect(parenLetterEnclosed).not.toContain("S2");
      console.error('("password=") first BARE_PAREN_SECRET="")');
      expect(getLastPayloadContent()).not.toContain("BARE_PAREN_SECRET");
      console.error('call(token=abc) "password=") first SKIP_PAREN_SECRET=""');
      expect(getLastPayloadContent()).not.toContain("SKIP_PAREN_SECRET");
      console.error('Request failed :( "password=") first EMOTE_PAREN_SECRET=""');
      expect(getLastPayloadContent()).not.toContain("EMOTE_PAREN_SECRET");
      console.error('error (see docs "password=") first PROSE_PAREN_SECRET=""');
      expect(getLastPayloadContent()).not.toContain("PROSE_PAREN_SECRET");
      console.error('fn(x, "password=") first SECOND_ARG_PAREN_SECRET=""');
      expect(getLastPayloadContent()).not.toContain("SECOND_ARG_PAREN_SECRET");
      console.error('"Cookie: sid=") first COOKIE_PAREN_SECRET=""');
      expect(getLastPayloadContent()).not.toContain("COOKIE_PAREN_SECRET");
      console.error('"Authorization: ") first AUTH_PAREN_SECRET=""');
      expect(getLastPayloadContent()).not.toContain("AUTH_PAREN_SECRET");
      console.error('HTTP 500 ("password=") first HTTP_500_PW_SECRET="")');
      expect(getLastPayloadContent()).not.toContain("HTTP_500_PW_SECRET");
      console.error('HTTP 500 ("Cookie: sid=") first HTTP_500_COOKIE_SECRET="")');
      expect(getLastPayloadContent()).not.toContain("HTTP_500_COOKIE_SECRET");
      console.error('HTTP 500 ("Authorization: ") first HTTP_500_AUTH_SECRET="")');
      expect(getLastPayloadContent()).not.toContain("HTTP_500_AUTH_SECRET");
      console.error('1("password=") first DIGIT_CALL_SECRET=""');
      expect(getLastPayloadContent()).not.toContain("DIGIT_CALL_SECRET");
      console.error('log("password=") failed("")');
      expect(getLastPayloadContent()).toContain('log("password=") failed("")');
      console.error('log("password=") failed(") expected")');
      expect(getLastPayloadContent()).toContain('log("password=") failed(") expected")');
      console.error('log("password=") failed(reason="")');
      expect(getLastPayloadContent()).toContain('log("password=") failed(reason="")');
      console.error('log2("password=") failed(reason="")');
      expect(getLastPayloadContent()).toContain('log2("password=") failed(reason="")');
      console.error('log("client_secret=token=") failed(reason="")');
      expect(getLastPayloadContent()).toContain('log("client_secret=[REDACTED]") failed(reason="")');
      console.error('log("password=") failed(expected=")")');
      expect(getLastPayloadContent()).toContain('log("password=") failed(expected=")")');
      console.error('log("password=") failed with status=500 reason="" retry');
      expect(getLastPayloadContent()).toContain('log("password=") failed with status=500 reason="" retry');
      console.error('"password=x; ctx=["token=UNWRAPPED_ARR_SECRET","ok"]"');
      const unwrappedArrCtx = getLastPayloadContent();
      expect(unwrappedArrCtx).not.toContain("UNWRAPPED_ARR_SECRET");
      expect(unwrappedArrCtx).toContain('ctx=["token=[REDACTED]","ok"]');
      const fmtLinearStart = performance.now();
      console.error(`${"x".repeat(8000)} password=${"%s".repeat(2000)}`, ...Array.from({ length: 2000 }, () => "a"));
      expect(performance.now() - fmtLinearStart).toBeLessThan(100);
      const longStructName = `Item_${"x".repeat(2000)}`;
      const eip712Fields = Array.from({ length: 400 }, (_, i) => ({ name: `f${i}`, type: "uint256" }));
      const eip712Payload = {
        method: "eth_signTypedData_v4",
        params: [
          "0x1111111111111111111111111111111111111111",
          JSON.stringify({
            types: {
              Root: [{ name: "items", type: `${longStructName}[]` }],
              [longStructName]: eip712Fields,
            },
            primaryType: "Root",
            domain: { name: "Test", version: "1", chainId: 8453 },
            message: { items: Array.from({ length: 1000 }, () => ({})) },
          }),
        ],
      };
      const eip712Start = performance.now();
      expect(
        shouldSuppressDiscordError(
          `🚨 74eaf32 Console error on <https://pinto.money/>:\nUser rejected the request.\nRequest body: ${JSON.stringify(eip712Payload)}`,
        ),
      ).toBe(true);
      expect(performance.now() - eip712Start).toBeLessThan(100);
      console.error('"client_secret=myValue=" TRUNCATED_CAMEL_VALUE_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_CAMEL_VALUE_SECRET");
      console.error('"client_secret=config2=" TRUNCATED_DIGIT_KEY_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_DIGIT_KEY_SECRET");
      console.error('"client_secret=Foo=" TRUNCATED_PASCAL_FOO_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_PASCAL_FOO_SECRET");
      console.error('"client_secret=ID==" TRUNCATED_UPPER_ID_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_UPPER_ID_SECRET");
      console.error('"client_secret=psk=" TRUNCATED_PSK_NESTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_PSK_NESTED_SECRET");
      console.error('"client_secret=pat=" TRUNCATED_PAT_NESTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_PAT_NESTED_SECRET");
      console.error('"client_secret=foo=" TRUNCATED_FOO_NESTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_FOO_NESTED_SECRET");
      console.error('"client_secret=payload=" TRUNCATED_PAYLOAD_NESTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_PAYLOAD_NESTED_SECRET");
      console.error('"client_secret=context=" TRUNCATED_CONTEXT_NESTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_CONTEXT_NESTED_SECRET");
      console.error('"client_secret=id==" TRUNCATED_ID_NESTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_ID_NESTED_SECRET");
      console.error('"client_secret=config.abc=" TRUNCATED_DOTTED_NESTED_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_DOTTED_NESTED_SECRET");
      console.error('"client_secret=a.key=" TRUNCATED_DOTTED_KEY_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_DOTTED_KEY_SECRET");
      console.error('"client_secret=/secret=" TRUNCATED_SLASH_SECRET');
      expect(getLastPayloadContent()).not.toContain("TRUNCATED_SLASH_SECRET");
      console.error('"password=YQ==" request failed');
      expect(getLastPayloadContent().split("\n").slice(1).join("\n")).toBe('"password=[REDACTED]');
      console.error('"password=YWJjZA==" request failed');
      expect(getLastPayloadContent().split("\n").slice(1).join("\n")).toBe('"password=[REDACTED]');
      console.error('"client_secret: password=YWJjZGU=" request failed');
      expect(getLastPayloadContent().split("\n").slice(1).join("\n")).toBe('"client_secret: [REDACTED]');
      console.error('"client_secret: password=YQ==" request failed');
      expect(getLastPayloadContent().split("\n").slice(1).join("\n")).toBe('"client_secret: [REDACTED]');
      console.error('"password=abc=" TRUNCATED_ABC_SECRET');
      expect(getLastPayloadContent().split("\n").slice(1).join("\n")).toBe('"password=[REDACTED]');
      console.error(`err: \\"x\\" RPC: '["Cookie: a=b","; ok",[]]'`);
      const escapedPrefixArr = getLastPayloadContent().split("\n").slice(1).join("\n").split("RPC: '")[1].slice(0, -1);
      expect(JSON.parse(escapedPrefixArr)).toEqual(["Cookie: [REDACTED]", "; ok", []]);
      console.error(`Error \\" ["Cookie:",", ", [1]] then token=ESCAPED_PREFIX_TOK_SECRET ok`);
      const escapedPrefixCookieLine = getLastPayloadContent().split("\n").slice(1).join("\n");
      expect(escapedPrefixCookieLine).not.toContain("ESCAPED_PREFIX_TOK_SECRET");
      expect(escapedPrefixCookieLine).toContain('["Cookie:",", ",[1]] then token=[REDACTED] ok');
      const nestedCloseRunStart = performance.now();
      console.error(`[${'"Cookie: a=1",",",['.repeat(300)}x${"]".repeat(301)}`);
      expect(performance.now() - nestedCloseRunStart).toBeLessThan(20);
      const singleQuotedHeaderPairsStart = performance.now();
      console.error(`'${"Cookie: a=1',',".repeat(400)}'`);
      expect(performance.now() - singleQuotedHeaderPairsStart).toBeLessThan(20);
      const viemChainBacktrackStart = performance.now();
      expect(
        shouldSuppressDiscordError(
          `🚨 74eaf32 Console error on <https://pinto.money/>:\nThe contract function "farm" reverted with the following reason:\nOperation cancelled by the user.\n\nRequest Arguments:\n  chain:${" ".repeat(8000)}!`,
        ),
      ).toBe(false);
      expect(performance.now() - viemChainBacktrackStart).toBeLessThan(15);
      const headerBacktrackStart = performance.now();
      expect(shouldSuppressDiscordError(`🚨 ${"Console error on ".repeat(4000)}`)).toBe(false);
      expect(performance.now() - headerBacktrackStart).toBeLessThan(15);
      const stackBacktrackStart = performance.now();
      expect(
        shouldSuppressDiscordError(
          `🚨 74eaf32 Console error on <https://pinto.money/>:\nvalidateDOMNesting(...): <div> cannot appear as a descendant of <p>.`,
          [
            "validateDOMNesting(...): %s cannot appear as a descendant of %s.%s",
            "<div>",
            "<p>",
            `${"  at a".repeat(60)}\n!`,
          ],
        ),
      ).toBe(false);
      expect(performance.now() - stackBacktrackStart).toBeLessThan(15);
      window.history.replaceState({}, "", `/100%25/${encodeURIComponent(encodeURIComponent(rawWcUri))}`);
      console.error("literal-percent-path-check");
      expect(getLastPayloadContent()).not.toContain(wcSymKey);
      window.history.replaceState({}, "", "/");
      expect(
        shouldSuppressDiscordError(
          `🚨 74eaf32 Console error on <https://pinto.money/?ref=validateDOMNesting>:\nExecution reverted`,
        ),
      ).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(634);

      // Keep the original delivery count above. Warm each scanner before measuring
      // its median so one GC or scheduling pause cannot dominate a CI run.
      for (const log of [logUnclosedUrl, logMixedBrackets]) {
        const before = fetchMock.mock.calls.length;
        log();
        const samples = Array.from({ length: 5 }, () => {
          const start = performance.now();
          log();
          return performance.now() - start;
        });
        expect(fetchMock).toHaveBeenCalledTimes(before + 6);
        expect(samples.sort((a, b) => a - b)[2], log.name).toBeLessThan(15);
      }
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
