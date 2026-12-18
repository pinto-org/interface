import { diamondABI } from "@/constants/abi/diamondABI";
import {
  isOrderModificationLocked,
  resetPendingOrderModificationsForTests,
  subscribeOrderModificationResult,
  trackPendingOrderModification,
} from "@/state/tractor/pendingOrderModifications";
import { QueryClient } from "@tanstack/react-query";
import type React from "react";
import { createPublicClient, custom, encodeAbiParameters, encodeEventTopics } from "viem";
import { base, foundry } from "viem/chains";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const PROTOCOL_ADDRESS = "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f" as `0x${string}`;
const SENDER_ADDRESS = "0x0000000000000000000000000000000000000001" as `0x${string}`;
const OLD_HASH = `0x${"aa".repeat(32)}` as `0x${string}`;
const NEW_HASH = `0x${"bb".repeat(32)}` as `0x${string}`;
const TX_HASH = `0x${"cc".repeat(32)}` as `0x${string}`;
const REPLACEMENT_TX_HASH = `0x${"dd".repeat(32)}` as `0x${string}`;

const toastSpy = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  dismiss: vi.fn(),
}));
const refreshSpy = vi.hoisted(() => vi.fn());

vi.mock("sonner", () => ({
  toast: toastSpy,
}));

vi.mock("@/utils/tractorQueryRefresh", () => ({
  refreshTractorOrders: (...args: unknown[]) => refreshSpy(...args),
}));

vi.mock("@/utils/chain", () => ({
  getExplorerLink: (hash: string) => `https://basescan.org/tx/${hash}`,
}));

function makeRawSuccessLogs(txHash: `0x${string}` = TX_HASH) {
  const publishEvent = diamondABI.find((item) => item.type === "event" && item.name === "PublishRequisition");
  if (!publishEvent || publishEvent.type !== "event") throw new Error("Missing PublishRequisition ABI");

  return [
    {
      address: PROTOCOL_ADDRESS,
      topics: encodeEventTopics({ abi: diamondABI, eventName: "CancelBlueprint", args: { blueprintHash: OLD_HASH } }),
      data: "0x",
      blockHash: `0x${"00".repeat(32)}`,
      blockNumber: "0x1",
      logIndex: "0x0",
      removed: false,
      transactionHash: txHash,
      transactionIndex: "0x0",
    },
    {
      address: PROTOCOL_ADDRESS,
      topics: encodeEventTopics({ abi: diamondABI, eventName: "PublishRequisition" }),
      data: encodeAbiParameters(publishEvent.inputs, [
        {
          blueprint: {
            publisher: SENDER_ADDRESS,
            data: "0x",
            operatorPasteInstrs: [],
            maxNonce: 2n,
            startTime: 0n,
            endTime: 1n,
          },
          blueprintHash: NEW_HASH,
          signature: `0x${"22".repeat(65)}`,
        },
      ]),
      blockHash: `0x${"00".repeat(32)}`,
      blockNumber: "0x1",
      logIndex: "0x1",
      removed: false,
      transactionHash: txHash,
      transactionIndex: "0x0",
    },
  ];
}

function makeRawReceipt(status: "0x1" | "0x0", txHash: `0x${string}` = TX_HASH, logs = makeRawSuccessLogs(txHash)) {
  return {
    blockHash: `0x${"00".repeat(32)}`,
    blockNumber: "0x1",
    contractAddress: null,
    cumulativeGasUsed: "0x5208",
    effectiveGasPrice: "0x1",
    from: SENDER_ADDRESS,
    gasUsed: "0x5208",
    logs,
    logsBloom: `0x${"00".repeat(256)}`,
    status,
    to: PROTOCOL_ADDRESS,
    transactionHash: txHash,
    transactionIndex: "0x0",
    type: "0x2",
  };
}

function makeRawTx(hash: `0x${string}` = TX_HASH, nonce = "0x1") {
  return {
    hash,
    nonce,
    from: SENDER_ADDRESS,
    to: PROTOCOL_ADDRESS,
    value: "0x0",
    input: "0x",
    blockHash: null,
    blockNumber: null,
    transactionIndex: null,
    gas: "0x5208",
    gasPrice: "0x1",
    type: "0x0",
  };
}

let queryClient: QueryClient;

beforeEach(() => {
  resetPendingOrderModificationsForTests();
  toastSpy.success.mockReset();
  toastSpy.error.mockReset();
  toastSpy.dismiss.mockReset();
  refreshSpy.mockReset();
  queryClient = new QueryClient();
});

afterEach(() => {
  resetPendingOrderModificationsForTests();
  queryClient.clear();
});

describe("pendingOrderModifications real-Viem receipt tracking (transport retryCount: 0)", () => {
  test("tracker retries transient RPC error with transport retryCount=0 and confirms cleanly", async () => {
    let receiptCalls = 0;

    const client = createPublicClient({
      chain: foundry,
      transport: custom(
        {
          async request({ method }) {
            if (method === "eth_getTransactionReceipt") {
              receiptCalls += 1;
              if (receiptCalls === 1) throw new Error("RPC request canceled");
              if (receiptCalls === 2) throw new Error("Upstream 503");
              return makeRawReceipt("0x1");
            }
            if (method === "eth_blockNumber") return "0x2";
            throw new Error(`Unexpected RPC method: ${method}`);
          },
        },
        { retryCount: 0 },
      ),
    });

    const confirmed = new Promise<void>((resolve, reject) => {
      subscribeOrderModificationResult(TX_HASH, {
        onConfirmed: () => resolve(),
        onFailed: (err) => reject(err),
      });
    });

    trackPendingOrderModification(
      {
        txHash: TX_HASH,
        chainId: foundry.id,
        protocolAddress: PROTOCOL_ADDRESS,
        oldBlueprintHash: OLD_HASH,
        newBlueprintHash: NEW_HASH,
        orderType: "sow",
        loadingToastId: "toast-viem-retry",
      },
      {
        config: { getClient: () => client } as never,
        queryClient,
        inBackground: true,
        retryOptions: { maxRetries: 3, baseDelayMs: 15, pollingInterval: 15, timeout: 5_000 },
      },
    );

    expect(isOrderModificationLocked(OLD_HASH)).toBe(true);
    await confirmed;

    expect(receiptCalls).toBe(3);
    expect(isOrderModificationLocked(OLD_HASH)).toBe(false);
    expect(toastSpy.dismiss).toHaveBeenCalledWith("toast-viem-retry");
    expect(toastSpy.success).toHaveBeenCalledOnce();
    expect(toastSpy.error).not.toHaveBeenCalled();
    expect(refreshSpy).toHaveBeenCalledOnce();
  });

  test("recovers cleanly when a slow eth_getBlockByNumber exceeds per-call timeout and rejects late", async () => {
    let blockLookupCalls = 0;

    const client = createPublicClient({
      chain: foundry,
      transport: custom(
        {
          async request({ method, params }) {
            if (method === "eth_getTransactionReceipt") {
              const hash = (params as [`0x${string}`])[0];
              if (hash.toLowerCase() === REPLACEMENT_TX_HASH.toLowerCase()) {
                return makeRawReceipt("0x1", REPLACEMENT_TX_HASH);
              }
              return null;
            }
            if (method === "eth_getTransactionByHash") return makeRawTx(TX_HASH, "0x1");
            if (method === "eth_blockNumber") return "0x2";
            if (method === "eth_getTransactionCount") return "0x2"; // nonce 1 was consumed
            if (method === "eth_getBlockByNumber") {
              blockLookupCalls += 1;
              if (blockLookupCalls === 1) {
                // Exceeds rpcCallTimeoutMs (40ms) and rejects late — must NOT crash or lock the order
                await new Promise((r) => setTimeout(r, 90));
                throw new Error("late old block lookup error");
              }
              return {
                number: "0x2",
                hash: `0x${"00".repeat(32)}`,
                parentHash: `0x${"00".repeat(32)}`,
                timestamp: "0x1",
                transactions: [makeRawTx(REPLACEMENT_TX_HASH, "0x1")],
              };
            }
            throw new Error(`Unexpected RPC method: ${method}`);
          },
        },
        { retryCount: 0 },
      ),
    });

    const confirmed = new Promise<void>((resolve, reject) => {
      subscribeOrderModificationResult(TX_HASH, {
        onConfirmed: () => resolve(),
        onFailed: (err) => reject(err),
      });
    });

    trackPendingOrderModification(
      {
        txHash: TX_HASH,
        chainId: foundry.id,
        protocolAddress: PROTOCOL_ADDRESS,
        oldBlueprintHash: OLD_HASH,
        newBlueprintHash: NEW_HASH,
        orderType: "sow",
        loadingToastId: "toast-slow-block",
      },
      {
        config: { getClient: () => client } as never,
        queryClient,
        inBackground: true,
        retryOptions: { maxRetries: 3, baseDelayMs: 15, pollingInterval: 15, rpcCallTimeoutMs: 40, timeout: 3_000 },
      },
    );

    await confirmed;
    // Wait briefly so the late rejection from call 1 settles without causing unhandled rejection
    await new Promise((r) => setTimeout(r, 60));

    expect(blockLookupCalls).toBe(2);
    expect(isOrderModificationLocked(OLD_HASH)).toBe(false);
    expect(toastSpy.dismiss).toHaveBeenCalledWith("toast-slow-block");
    expect(toastSpy.success).toHaveBeenCalledOnce();
    const toastEl = toastSpy.success.mock.calls[0][0] as React.ReactElement;
    const anchor = (toastEl.props.children as React.ReactElement[])[1];
    expect(anchor.props.href).toContain(REPLACEMENT_TX_HASH);
  });

  test("unlocks and refreshes cleanly when initial eth_getTransactionReceipt hangs past overall timeout", async () => {
    const client = createPublicClient({
      chain: foundry,
      transport: custom(
        {
          async request({ method }) {
            if (method === "eth_getTransactionReceipt") {
              // Hangs well beyond timeout (50ms)
              await new Promise((r) => setTimeout(r, 500));
              return null;
            }
            throw new Error(`Unexpected RPC method: ${method}`);
          },
        },
        { retryCount: 0 },
      ),
    });

    const failed = new Promise<void>((resolve) => {
      subscribeOrderModificationResult(TX_HASH, {
        onConfirmed: () => resolve(),
        onFailed: () => resolve(),
      });
    });

    trackPendingOrderModification(
      {
        txHash: TX_HASH,
        chainId: foundry.id,
        protocolAddress: PROTOCOL_ADDRESS,
        oldBlueprintHash: OLD_HASH,
        newBlueprintHash: NEW_HASH,
        orderType: "convertUp",
        loadingToastId: "toast-hung-initial",
      },
      {
        config: { getClient: () => client } as never,
        queryClient,
        inBackground: false,
        retryOptions: { maxRetries: 3, baseDelayMs: 15, pollingInterval: 15, rpcCallTimeoutMs: 50, timeout: 50 },
      },
    );

    await failed;
    expect(isOrderModificationLocked(OLD_HASH)).toBe(false);
    expect(toastSpy.dismiss).toHaveBeenCalledWith("toast-hung-initial");
    expect(refreshSpy).toHaveBeenCalledOnce();
    expect(toastSpy.error).toHaveBeenCalledWith(
      "Order modification confirmation timed out. Refresh your orders to check its status.",
    );
  });

  test("enforces overall deadline across sequential RPC calls", async () => {
    let blockLookups = 0;
    const startedAt = Date.now();

    const client = createPublicClient({
      chain: foundry,
      transport: custom(
        {
          async request({ method }) {
            if (method === "eth_getTransactionReceipt") return null;
            if (method === "eth_getTransactionByHash") return makeRawTx(TX_HASH, "0x1");
            if (method === "eth_blockNumber") return "0x7d"; // block 125
            if (method === "eth_getTransactionCount") return "0x2";
            if (method === "eth_getBlockByNumber") {
              blockLookups += 1;
              await new Promise((r) => setTimeout(r, 35));
              return {
                number: "0x7d",
                hash: `0x${"00".repeat(32)}`,
                parentHash: `0x${"00".repeat(32)}`,
                timestamp: "0x1",
                transactions: [],
              };
            }
            throw new Error(`Unexpected RPC method: ${method}`);
          },
        },
        { retryCount: 0 },
      ),
    });

    const failed = new Promise<void>((resolve) => {
      subscribeOrderModificationResult(TX_HASH, {
        onConfirmed: () => resolve(),
        onFailed: () => resolve(),
      });
    });

    trackPendingOrderModification(
      {
        txHash: TX_HASH,
        chainId: foundry.id,
        protocolAddress: PROTOCOL_ADDRESS,
        oldBlueprintHash: OLD_HASH,
        newBlueprintHash: NEW_HASH,
        orderType: "sow",
        loadingToastId: "toast-deadline",
      },
      {
        config: { getClient: () => client } as never,
        queryClient,
        inBackground: true,
        retryOptions: { maxRetries: 3, baseDelayMs: 10, pollingInterval: 10, rpcCallTimeoutMs: 80, timeout: 100 },
      },
    );

    await failed;
    const elapsedMs = Date.now() - startedAt;
    // Must stop right around the 100ms overall deadline instead of running 20 * 35ms = 700ms
    expect(elapsedMs).toBeLessThan(200);
    expect(blockLookups).toBeLessThanOrEqual(4);
    expect(toastSpy.error).toHaveBeenCalledWith(
      "Order modification confirmation timed out. Refresh your orders to check its status.",
    );
  });

  test("bypasses Viem dedupe cache so timed-out RPC calls issue fresh transport requests on retry", async () => {
    let transportReceiptCalls = 0;

    const client = createPublicClient({
      chain: foundry,
      transport: custom(
        {
          async request({ method }) {
            if (method === "eth_getTransactionReceipt") {
              transportReceiptCalls += 1;
              if (transportReceiptCalls === 1) {
                // First request hangs past rpcCallTimeoutMs (40ms) and stays in-flight
                await new Promise((r) => setTimeout(r, 300));
                return null;
              }
              return makeRawReceipt("0x1");
            }
            if (method === "eth_blockNumber") return "0x2";
            throw new Error(`Unexpected RPC method: ${method}`);
          },
        },
        { retryCount: 0 },
      ),
    });

    const confirmed = new Promise<void>((resolve, reject) => {
      subscribeOrderModificationResult(TX_HASH, {
        onConfirmed: () => resolve(),
        onFailed: (err) => reject(err),
      });
    });

    trackPendingOrderModification(
      {
        txHash: TX_HASH,
        chainId: foundry.id,
        protocolAddress: PROTOCOL_ADDRESS,
        oldBlueprintHash: OLD_HASH,
        newBlueprintHash: NEW_HASH,
        orderType: "sow",
        loadingToastId: "toast-dedupe-bypass",
      },
      {
        config: { getClient: () => client } as never,
        queryClient,
        inBackground: true,
        retryOptions: { maxRetries: 1, baseDelayMs: 15, pollingInterval: 15, rpcCallTimeoutMs: 40, timeout: 1_000 },
      },
    );

    await confirmed;
    // Transport MUST have received a brand-new 2nd request (not reused hung request #1)
    expect(transportReceiptCalls).toBe(2);
    expect(toastSpy.success).toHaveBeenCalledOnce();
  });

  test("respects pollingInterval when scanned block contains the original hash whose receipt is not yet indexed", async () => {
    let receiptCalls = 0;
    let blockCalls = 0;

    const client = createPublicClient({
      chain: foundry,
      transport: custom(
        {
          async request({ method }) {
            if (method === "eth_getTransactionReceipt") {
              receiptCalls += 1;
              return null;
            }
            if (method === "eth_getTransactionByHash") return makeRawTx(TX_HASH, "0x1");
            if (method === "eth_blockNumber") return "0x64"; // block 100
            if (method === "eth_getTransactionCount") return "0x2";
            if (method === "eth_getBlockByNumber") {
              blockCalls += 1;
              return {
                number: "0x64",
                hash: `0x${"00".repeat(32)}`,
                parentHash: `0x${"00".repeat(32)}`,
                timestamp: "0x1",
                // Same original TX_HASH — must NOT tight-loop without sleeping pollingInterval
                transactions: [makeRawTx(TX_HASH, "0x1")],
              };
            }
            throw new Error(`Unexpected RPC method: ${method}`);
          },
        },
        { retryCount: 0 },
      ),
    });

    const failed = new Promise<void>((resolve) => {
      subscribeOrderModificationResult(TX_HASH, {
        onConfirmed: () => resolve(),
        onFailed: () => resolve(),
      });
    });

    trackPendingOrderModification(
      {
        txHash: TX_HASH,
        chainId: foundry.id,
        protocolAddress: PROTOCOL_ADDRESS,
        oldBlueprintHash: OLD_HASH,
        newBlueprintHash: NEW_HASH,
        orderType: "sow",
      },
      {
        config: { getClient: () => client } as never,
        queryClient,
        inBackground: true,
        retryOptions: { maxRetries: 2, baseDelayMs: 10, pollingInterval: 80, rpcCallTimeoutMs: 50, timeout: 130 },
      },
    );

    await failed;
    // With 80ms pollingInterval over 130ms timeout, must NOT spin
    expect(receiptCalls).toBeLessThanOrEqual(5);
    expect(blockCalls).toBeLessThanOrEqual(2);
  });

  test("finds replacement mined at block 101 even when head jumps from 100 to 125", async () => {
    let pollStep = 0;

    const client = createPublicClient({
      chain: foundry,
      transport: custom(
        {
          async request({ method, params }) {
            if (method === "eth_getTransactionReceipt") {
              const hash = (params as [`0x${string}`])[0];
              if (hash.toLowerCase() === REPLACEMENT_TX_HASH.toLowerCase()) {
                return makeRawReceipt("0x1", REPLACEMENT_TX_HASH);
              }
              return null;
            }
            if (method === "eth_getTransactionByHash") return makeRawTx(TX_HASH, "0x1");
            if (method === "eth_blockNumber") {
              pollStep += 1;
              // Poll 1: head is 100 (pending). Poll 2+: head jumps to 125 (25 blocks ahead!)
              return pollStep === 1 ? "0x64" : "0x7d";
            }
            if (method === "eth_getTransactionCount") {
              return pollStep === 1 ? "0x1" : "0x2";
            }
            if (method === "eth_getBlockByNumber") {
              const bn = BigInt((params as [string])[0]);
              return {
                number: `0x${bn.toString(16)}`,
                hash: `0x${"00".repeat(32)}`,
                parentHash: `0x${"00".repeat(32)}`,
                timestamp: "0x1",
                transactions: bn === 101n ? [makeRawTx(REPLACEMENT_TX_HASH, "0x1")] : [],
              };
            }
            throw new Error(`Unexpected RPC method: ${method}`);
          },
        },
        { retryCount: 0 },
      ),
    });

    const confirmed = new Promise<void>((resolve, reject) => {
      subscribeOrderModificationResult(TX_HASH, {
        onConfirmed: () => resolve(),
        onFailed: (err) => reject(err),
      });
    });

    trackPendingOrderModification(
      {
        txHash: TX_HASH,
        chainId: foundry.id,
        protocolAddress: PROTOCOL_ADDRESS,
        oldBlueprintHash: OLD_HASH,
        newBlueprintHash: NEW_HASH,
        orderType: "sow",
      },
      {
        config: { getClient: () => client } as never,
        queryClient,
        inBackground: true,
        retryOptions: { maxRetries: 2, baseDelayMs: 10, pollingInterval: 15, rpcCallTimeoutMs: 500, timeout: 2_000 },
      },
    );

    await confirmed;
    expect(toastSpy.success).toHaveBeenCalledOnce();
    const toastEl = toastSpy.success.mock.calls[0][0] as React.ReactElement;
    const anchor = (toastEl.props.children as React.ReactElement[])[1];
    expect(anchor.props.href).toContain(REPLACEMENT_TX_HASH);
  });

  test("classifies a reverted transaction structurally on the first attempt with zero retries", async () => {
    let receiptCalls = 0;

    const client = createPublicClient({
      chain: foundry,
      transport: custom(
        {
          async request({ method }) {
            if (method === "eth_getTransactionReceipt") {
              receiptCalls += 1;
              return makeRawReceipt("0x0", TX_HASH, []);
            }
            if (method === "eth_blockNumber") return "0x2";
            throw new Error(`Unexpected RPC method: ${method}`);
          },
        },
        { retryCount: 0 },
      ),
    });

    const failed = new Promise<unknown>((resolve) => {
      subscribeOrderModificationResult(TX_HASH, {
        onConfirmed: () => resolve(new Error("Should not confirm")),
        onFailed: (err) => resolve(err),
      });
    });

    trackPendingOrderModification(
      {
        txHash: TX_HASH,
        chainId: foundry.id,
        protocolAddress: PROTOCOL_ADDRESS,
        oldBlueprintHash: OLD_HASH,
        newBlueprintHash: NEW_HASH,
        orderType: "sow",
        loadingToastId: "toast-viem-revert",
      },
      {
        config: { getClient: () => client } as never,
        queryClient,
        inBackground: false,
        retryOptions: { maxRetries: 3, baseDelayMs: 15, pollingInterval: 15, timeout: 3_000 },
      },
    );

    const err = await failed;
    expect(err).toBeInstanceOf(Error);
    expect(receiptCalls).toBe(1);
    expect(isOrderModificationLocked(OLD_HASH)).toBe(false);
    expect(toastSpy.dismiss).toHaveBeenCalledWith("toast-viem-revert");
    expect(toastSpy.error).toHaveBeenCalledWith("Order modification transaction reverted onchain");
    expect(toastSpy.success).not.toHaveBeenCalled();
  });

  test("exhausts maxRetries on persistent RPC errors in foreground mode and refreshes Tractor queries", async () => {
    let receiptCalls = 0;

    const client = createPublicClient({
      chain: foundry,
      transport: custom(
        {
          async request({ method }) {
            if (method === "eth_getTransactionReceipt") {
              receiptCalls += 1;
              throw new Error("RPC node unavailable");
            }
            throw new Error(`Unexpected RPC method: ${method}`);
          },
        },
        { retryCount: 0 },
      ),
    });

    const failed = new Promise<void>((resolve) => {
      subscribeOrderModificationResult(TX_HASH, {
        onConfirmed: () => resolve(),
        onFailed: () => resolve(),
      });
    });

    trackPendingOrderModification(
      {
        txHash: TX_HASH,
        chainId: foundry.id,
        protocolAddress: PROTOCOL_ADDRESS,
        oldBlueprintHash: OLD_HASH,
        newBlueprintHash: NEW_HASH,
        orderType: "convertUp",
        loadingToastId: "toast-viem-exhaust",
      },
      {
        config: { getClient: () => client } as never,
        queryClient,
        inBackground: false,
        retryOptions: { maxRetries: 2, baseDelayMs: 15, pollingInterval: 15, timeout: 3_000 },
      },
    );

    await failed;
    // Initial attempt + 2 retries = 3 receipt requests
    expect(receiptCalls).toBe(3);
    expect(isOrderModificationLocked(OLD_HASH)).toBe(false);
    expect(toastSpy.dismiss).toHaveBeenCalledWith("toast-viem-exhaust");
    expect(refreshSpy).toHaveBeenCalledOnce();
    expect(toastSpy.error).toHaveBeenCalledWith(
      "Unable to confirm order modification due to an RPC error. Refresh your orders before retrying.",
    );
  });

  test("bypasses Viem withCache so a hung eth_blockNumber issues a fresh transport request on retry", async () => {
    let blockNumberCalls = 0;

    const client = createPublicClient({
      chain: base,
      transport: custom(
        {
          async request({ method }) {
            if (method === "eth_getTransactionReceipt") return makeRawReceipt("0x1");
            if (method === "eth_blockNumber") {
              blockNumberCalls += 1;
              if (blockNumberCalls === 1) {
                // Hangs well past rpcCallTimeoutMs (40ms) — must NOT be reused by retry
                await new Promise((r) => setTimeout(r, 400));
                return "0x1";
              }
              return "0x5"; // >= 2 confirmations on Base
            }
            throw new Error(`Unexpected RPC method: ${method}`);
          },
        },
        { retryCount: 0 },
      ),
    });

    const confirmed = new Promise<void>((resolve, reject) => {
      subscribeOrderModificationResult(TX_HASH, {
        onConfirmed: () => resolve(),
        onFailed: (err) => reject(err),
      });
    });

    trackPendingOrderModification(
      {
        txHash: TX_HASH,
        chainId: base.id,
        protocolAddress: PROTOCOL_ADDRESS,
        oldBlueprintHash: OLD_HASH,
        newBlueprintHash: NEW_HASH,
        orderType: "sow",
        loadingToastId: "toast-hung-block-number",
      },
      {
        config: { getClient: () => client } as never,
        queryClient,
        inBackground: true,
        retryOptions: { maxRetries: 1, baseDelayMs: 15, pollingInterval: 15, rpcCallTimeoutMs: 40, timeout: 1_000 },
      },
    );

    await confirmed;
    expect(blockNumberCalls).toBe(2);
    expect(toastSpy.dismiss).toHaveBeenCalledWith("toast-hung-block-number");
    expect(toastSpy.success).toHaveBeenCalledOnce();
  });

  test("preserves firstObservedBlock when initial eth_getTransactionCount fails before a 25-block head jump", async () => {
    let nonceCalls = 0;
    let blockCalls = 0;

    const client = createPublicClient({
      chain: foundry,
      transport: custom(
        {
          async request({ method, params }) {
            if (method === "eth_getTransactionReceipt") {
              const hash = (params as [`0x${string}`])[0];
              if (hash.toLowerCase() === REPLACEMENT_TX_HASH.toLowerCase()) {
                return makeRawReceipt("0x1", REPLACEMENT_TX_HASH);
              }
              return null;
            }
            if (method === "eth_getTransactionByHash") return makeRawTx(TX_HASH, "0x1");
            if (method === "eth_blockNumber") {
              blockCalls += 1;
              return blockCalls === 1 ? "0x64" : "0x7d"; // 100 -> 125
            }
            if (method === "eth_getTransactionCount") {
              nonceCalls += 1;
              if (nonceCalls === 1) throw new Error("Transient nonce RPC error");
              return "0x2";
            }
            if (method === "eth_getBlockByNumber") {
              const bn = BigInt((params as [string])[0]);
              return {
                number: `0x${bn.toString(16)}`,
                hash: `0x${"00".repeat(32)}`,
                parentHash: `0x${"00".repeat(32)}`,
                timestamp: "0x1",
                transactions: bn === 101n ? [makeRawTx(REPLACEMENT_TX_HASH, "0x1")] : [],
              };
            }
            throw new Error(`Unexpected RPC method: ${method}`);
          },
        },
        { retryCount: 0 },
      ),
    });

    const confirmed = new Promise<void>((resolve, reject) => {
      subscribeOrderModificationResult(TX_HASH, {
        onConfirmed: () => resolve(),
        onFailed: (err) => reject(err),
      });
    });

    trackPendingOrderModification(
      {
        txHash: TX_HASH,
        chainId: foundry.id,
        protocolAddress: PROTOCOL_ADDRESS,
        oldBlueprintHash: OLD_HASH,
        newBlueprintHash: NEW_HASH,
        orderType: "sow",
      },
      {
        config: { getClient: () => client } as never,
        queryClient,
        inBackground: true,
        retryOptions: { maxRetries: 2, baseDelayMs: 15, pollingInterval: 15, rpcCallTimeoutMs: 500, timeout: 2_000 },
      },
    );

    await confirmed;
    expect(toastSpy.success).toHaveBeenCalledOnce();
    const toastEl = toastSpy.success.mock.calls[0][0] as React.ReactElement;
    const anchor = (toastEl.props.children as React.ReactElement[])[1];
    expect(anchor.props.href).toContain(REPLACEMENT_TX_HASH);
  });

  test("preserves 20-block lookback from firstObservedBlock when initial eth_getTransactionCount fails and replacement was mined earlier", async () => {
    let nonceCalls = 0;
    let blockCalls = 0;

    const client = createPublicClient({
      chain: foundry,
      transport: custom(
        {
          async request({ method, params }) {
            if (method === "eth_getTransactionReceipt") {
              const hash = (params as [`0x${string}`])[0];
              if (hash.toLowerCase() === REPLACEMENT_TX_HASH.toLowerCase()) {
                return makeRawReceipt("0x1", REPLACEMENT_TX_HASH);
              }
              return null;
            }
            if (method === "eth_getTransactionByHash") return makeRawTx(TX_HASH, "0x1");
            if (method === "eth_blockNumber") {
              blockCalls += 1;
              return blockCalls === 1 ? "0x64" : "0x65"; // 100 -> 101
            }
            if (method === "eth_getTransactionCount") {
              nonceCalls += 1;
              if (nonceCalls === 1) throw new Error("Transient nonce RPC error");
              return "0x2";
            }
            if (method === "eth_getBlockByNumber") {
              const bn = BigInt((params as [string])[0]);
              return {
                number: `0x${bn.toString(16)}`,
                hash: `0x${"00".repeat(32)}`,
                parentHash: `0x${"00".repeat(32)}`,
                timestamp: "0x1",
                transactions: bn === 99n ? [makeRawTx(REPLACEMENT_TX_HASH, "0x1")] : [],
              };
            }
            throw new Error(`Unexpected RPC method: ${method}`);
          },
        },
        { retryCount: 0 },
      ),
    });

    const confirmed = new Promise<void>((resolve, reject) => {
      subscribeOrderModificationResult(TX_HASH, {
        onConfirmed: () => resolve(),
        onFailed: (err) => reject(err),
      });
    });

    trackPendingOrderModification(
      {
        txHash: TX_HASH,
        chainId: foundry.id,
        protocolAddress: PROTOCOL_ADDRESS,
        oldBlueprintHash: OLD_HASH,
        newBlueprintHash: NEW_HASH,
        orderType: "sow",
      },
      {
        config: { getClient: () => client } as never,
        queryClient,
        inBackground: true,
        retryOptions: { maxRetries: 2, baseDelayMs: 15, pollingInterval: 15, rpcCallTimeoutMs: 500, timeout: 2_000 },
      },
    );

    await confirmed;
    expect(toastSpy.success).toHaveBeenCalledOnce();
    const toastEl = toastSpy.success.mock.calls[0][0] as React.ReactElement;
    const anchor = (toastEl.props.children as React.ReactElement[])[1];
    expect(anchor.props.href).toContain(REPLACEMENT_TX_HASH);
  });

  test("does not invoke subsequent RPCs once overall deadline elapses after a receipt-not-found response", async () => {
    let txLookupCalls = 0;
    const realNow = Date.now;
    let clockShift = 0;
    const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => realNow() + clockShift);

    try {
      const client = createPublicClient({
        chain: foundry,
        transport: custom(
          {
            async request({ method }) {
              if (method === "eth_getTransactionReceipt") {
                // Simulate event loop / clock advancing past the 100ms overall deadline while
                // the receipt call resolves cleanly with null (before its own timer fires).
                clockShift = 250;
                return null;
              }
              if (method === "eth_getTransactionByHash") {
                txLookupCalls += 1;
                return null;
              }
              throw new Error(`Unexpected RPC method: ${method}`);
            },
          },
          { retryCount: 0 },
        ),
      });

      const failed = new Promise<unknown>((resolve, reject) => {
        subscribeOrderModificationResult(TX_HASH, {
          onConfirmed: () => reject(new Error("Expected timeout")),
          onFailed: (err) => resolve(err),
        });
      });

      trackPendingOrderModification(
        {
          txHash: TX_HASH,
          chainId: foundry.id,
          protocolAddress: PROTOCOL_ADDRESS,
          oldBlueprintHash: OLD_HASH,
          newBlueprintHash: NEW_HASH,
          orderType: "sow",
        },
        {
          config: { getClient: () => client } as never,
          queryClient,
          inBackground: true,
          retryOptions: { maxRetries: 2, baseDelayMs: 10, pollingInterval: 10, rpcCallTimeoutMs: 100, timeout: 100 },
        },
      );

      const err = (await failed) as Error;
      expect(err.name).toBe("ReceiptPollTimeoutError");
      expect(txLookupCalls).toBe(0);
    } finally {
      nowSpy.mockRestore();
    }
  });

  test("rejects late-resolving RPC results that cross the overall deadline (1-conf receipt and Base 2-conf block lookup)", async () => {
    for (const scenario of ["single-conf-receipt", "base-second-conf"] as const) {
      resetPendingOrderModificationsForTests();
      vi.clearAllMocks();

      const realNow = Date.now;
      let clockShift = 0;
      const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => realNow() + clockShift);
      const chain = scenario === "base-second-conf" ? base : foundry;

      try {
        const client = createPublicClient({
          chain,
          transport: custom(
            {
              async request({ method }) {
                if (method === "eth_getTransactionReceipt") {
                  if (scenario === "single-conf-receipt") {
                    clockShift = 250;
                  }
                  return makeRawReceipt("0x1");
                }
                if (method === "eth_blockNumber") {
                  clockShift = 250;
                  return "0x5";
                }
                throw new Error(`Unexpected RPC method: ${method}`);
              },
            },
            { retryCount: 0 },
          ),
        });

        const failed = new Promise<unknown>((resolve, reject) => {
          subscribeOrderModificationResult(TX_HASH, {
            onConfirmed: () => reject(new Error(`Expected timeout for ${scenario}`)),
            onFailed: (err) => resolve(err),
          });
        });

        trackPendingOrderModification(
          {
            txHash: TX_HASH,
            chainId: chain.id,
            protocolAddress: PROTOCOL_ADDRESS,
            oldBlueprintHash: OLD_HASH,
            newBlueprintHash: NEW_HASH,
            orderType: "sow",
          },
          {
            config: { getClient: () => client } as never,
            queryClient,
            inBackground: true,
            retryOptions: { maxRetries: 1, baseDelayMs: 10, pollingInterval: 10, rpcCallTimeoutMs: 100, timeout: 100 },
          },
        );

        const err = (await failed) as Error;
        expect(err.name).toBe("ReceiptPollTimeoutError");
        expect(toastSpy.success).not.toHaveBeenCalled();
        expect(toastSpy.error).toHaveBeenCalledWith(
          "Order modification confirmation timed out. Refresh your orders to check its status.",
        );
      } finally {
        nowSpy.mockRestore();
      }
    }
  });
});
