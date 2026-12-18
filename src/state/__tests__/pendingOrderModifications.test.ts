import { diamondABI } from "@/constants/abi/diamondABI";
import {
  isOrderModificationLocked,
  resetPendingOrderModificationsForTests,
  subscribeOrderModificationResult,
  trackPendingOrderModification,
} from "@/state/tractor/pendingOrderModifications";
import { QueryClient } from "@tanstack/react-query";
import { createPublicClient, custom, encodeAbiParameters, encodeEventTopics } from "viem";
import { foundry } from "viem/chains";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const PROTOCOL_ADDRESS = "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f" as `0x${string}`;
const OLD_HASH = `0x${"aa".repeat(32)}` as `0x${string}`;
const NEW_HASH = `0x${"bb".repeat(32)}` as `0x${string}`;
const TX_HASH = `0x${"cc".repeat(32)}` as `0x${string}`;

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

function makeRawSuccessLogs() {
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
      transactionHash: TX_HASH,
      transactionIndex: "0x0",
    },
    {
      address: PROTOCOL_ADDRESS,
      topics: encodeEventTopics({ abi: diamondABI, eventName: "PublishRequisition" }),
      data: encodeAbiParameters(publishEvent.inputs, [
        {
          blueprint: {
            publisher: "0x0000000000000000000000000000000000000001",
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
      transactionHash: TX_HASH,
      transactionIndex: "0x0",
    },
  ];
}

function makeRawReceipt(status: "0x1" | "0x0", logs = makeRawSuccessLogs()) {
  return {
    blockHash: `0x${"00".repeat(32)}`,
    blockNumber: "0x1",
    contractAddress: null,
    cumulativeGasUsed: "0x5208",
    effectiveGasPrice: "0x1",
    from: "0x0000000000000000000000000000000000000001",
    gasUsed: "0x5208",
    logs,
    logsBloom: `0x${"00".repeat(256)}`,
    status,
    to: PROTOCOL_ADDRESS,
    transactionHash: TX_HASH,
    transactionIndex: "0x0",
    type: "0x2",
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

describe("pendingOrderModifications real-Viem receipt tracking", () => {
  test("recovers from a transient RPC error using real Viem waitForTransactionReceipt without observer lockup", async () => {
    let receiptCalls = 0;
    let blockCalls = 0;

    const client = createPublicClient({
      chain: foundry,
      transport: custom({
        async request({ method }) {
          if (method === "eth_blockNumber") {
            blockCalls += 1;
            return `0x${blockCalls.toString(16)}`;
          }
          if (method === "eth_getTransactionReceipt") {
            receiptCalls += 1;
            // Initial check (call 1) returns null; first block poll (call 2) throws a transient RPC error;
            // after backoff retry, call 3 returns the mined receipt!
            if (receiptCalls === 1) return null;
            if (receiptCalls === 2) throw new Error("RPC request canceled");
            return makeRawReceipt("0x1");
          }
          if (method === "eth_getTransactionByHash") {
            return {
              hash: TX_HASH,
              nonce: "0x1",
              from: "0x0000000000000000000000000000000000000001",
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
          throw new Error(`Unexpected RPC method: ${method}`);
        },
      }),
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
        retryOptions: { maxRetries: 2, baseDelayMs: 25, pollingInterval: 20, timeout: 5_000 },
      },
    );

    expect(isOrderModificationLocked(OLD_HASH)).toBe(true);
    await confirmed;

    expect(receiptCalls).toBeGreaterThanOrEqual(3);
    expect(isOrderModificationLocked(OLD_HASH)).toBe(false);
    expect(toastSpy.dismiss).toHaveBeenCalledWith("toast-viem-retry");
    expect(toastSpy.success).toHaveBeenCalledOnce();
    expect(toastSpy.error).not.toHaveBeenCalled();
    expect(refreshSpy).toHaveBeenCalledOnce();
  });

  test("classifies a reverted transaction structurally on the first attempt with zero retries", async () => {
    let receiptCalls = 0;

    const client = createPublicClient({
      chain: foundry,
      transport: custom({
        async request({ method }) {
          if (method === "eth_getTransactionReceipt") {
            receiptCalls += 1;
            return makeRawReceipt("0x0", []);
          }
          if (method === "eth_blockNumber") return "0x2";
          throw new Error(`Unexpected RPC method: ${method}`);
        },
      }),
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
        retryOptions: { maxRetries: 3, baseDelayMs: 25, pollingInterval: 20, timeout: 5_000 },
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

  test("refreshes Tractor queries when transient RPC retries exhaust in foreground mode", async () => {
    let receiptCalls = 0;

    const client = createPublicClient({
      chain: foundry,
      transport: custom({
        async request({ method }) {
          if (method === "eth_blockNumber") return "0x1";
          if (method === "eth_getTransactionReceipt") {
            receiptCalls += 1;
            // First call inside observe returns null; onBlockNumber poll throws transient error
            if (receiptCalls % 2 === 1) return null;
            throw new Error("RPC node unavailable");
          }
          if (method === "eth_getTransactionByHash") {
            return {
              hash: TX_HASH,
              nonce: "0x1",
              from: "0x0000000000000000000000000000000000000001",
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
          throw new Error(`Unexpected RPC method: ${method}`);
        },
      }),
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
        retryOptions: { maxRetries: 1, baseDelayMs: 20, pollingInterval: 20, timeout: 5_000 },
      },
    );

    await failed;
    expect(isOrderModificationLocked(OLD_HASH)).toBe(false);
    expect(toastSpy.dismiss).toHaveBeenCalledWith("toast-viem-exhaust");
    expect(refreshSpy).toHaveBeenCalledOnce();
    expect(toastSpy.error).toHaveBeenCalledWith(
      "Unable to confirm order modification due to an RPC error. Refresh your orders before retrying.",
    );
  });
});
