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
import { foundry } from "viem/chains";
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
      "Unable to confirm order modification due to an RPC error. Refresh your orders before retrying.",
    );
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
});
