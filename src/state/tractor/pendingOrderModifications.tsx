import {
  type PendingOrderModification,
  validateOrderModificationReceipt,
} from "@/components/Tractor/OrderModificationSuccessState";
import { getExplorerLink } from "@/utils/chain";
import { refreshTractorOrders } from "@/utils/tractorQueryRefresh";
import type { QueryClient } from "@tanstack/react-query";
import type { Config } from "@wagmi/core";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { type Client, TransactionNotFoundError, type TransactionReceipt, TransactionReceiptNotFoundError } from "viem";
import { getBlock, getBlockNumber, getTransaction, getTransactionCount, getTransactionReceipt } from "viem/actions";
import { base } from "viem/chains";

export interface TrackedOrderModification extends PendingOrderModification {
  inBackground: boolean;
}

type ConfirmedListener = (pending: PendingOrderModification, receipt: TransactionReceipt) => void;

interface TxResultListener {
  onConfirmed: (receipt: TransactionReceipt) => void;
  onFailed: (error: unknown) => void;
}

export interface ReceiptPollOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  pollingInterval?: number;
  /** Per-attempt RPC timeout and overall deadline when waiting for receipt confirmation. */
  timeout?: number;
  /** Optional per-RPC-call timeout (defaults to `timeout`). */
  rpcCallTimeoutMs?: number;
}

const RECEIPT_MAX_RETRIES = 3;
const RECEIPT_BASE_RETRY_DELAY_MS = 1_000;
const RECEIPT_POLLING_INTERVAL_MS = 1_000;
const RECEIPT_OVERALL_TIMEOUT_MS = 180_000;
const RECEIPT_RPC_CALL_TIMEOUT_MS = 30_000;
const REPLACEMENT_SCAN_MAX_BLOCKS = 20n;

export interface PendingOrderModificationsSnapshot {
  pending: TrackedOrderModification[];
  lockedOrderHashes: ReadonlySet<string>;
}

const pendingMap = new Map<string, TrackedOrderModification>();
const reservedOrderCounts = new Map<string, number>();
let storeGeneration = 0;
let storeSnapshot: PendingOrderModificationsSnapshot = {
  pending: [],
  lockedOrderHashes: new Set<string>(),
};
const storeListeners = new Set<() => void>();
const confirmedListeners = new Set<ConfirmedListener>();
const txResultListeners = new Map<string, Set<TxResultListener>>();

function emitStoreChange() {
  const pending = Array.from(pendingMap.values());
  const locked = new Set<string>();
  for (const [hash, count] of reservedOrderCounts.entries()) {
    if (count > 0) locked.add(hash);
  }
  for (const item of pending) {
    locked.add(item.oldBlueprintHash.toLowerCase());
  }
  storeSnapshot = { pending, lockedOrderHashes: locked };
  for (const listener of storeListeners) {
    listener();
  }
}

function subscribeStore(listener: () => void) {
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
}

function getStoreSnapshot() {
  return storeSnapshot;
}

/**
 * Checks whether a given order hash already has an in-flight wallet submission
 * or receipt confirmation running anywhere in the app.
 */
export function isOrderModificationLocked(oldBlueprintHash: string): boolean {
  return storeSnapshot.lockedOrderHashes.has(oldBlueprintHash.toLowerCase());
}

/**
 * Reserves an order hash immediately when Step 2 submission begins (before the
 * wallet returns a txHash) so switching tabs and returning cannot open a second
 * modification against the same order. Returns an idempotent release function.
 */
export function reserveOrderModification(oldBlueprintHash: string): () => void {
  const key = oldBlueprintHash.toLowerCase();
  reservedOrderCounts.set(key, (reservedOrderCounts.get(key) ?? 0) + 1);
  emitStoreChange();

  let released = false;
  return () => {
    if (released) return;
    released = true;
    const next = (reservedOrderCounts.get(key) ?? 1) - 1;
    if (next <= 0) {
      reservedOrderCounts.delete(key);
    } else {
      reservedOrderCounts.set(key, next);
    }
    emitStoreChange();
  };
}

/**
 * Returns both tracked modifications and all locked order hashes (including
 * pre-broadcast wallet prompts). Survives tab switches and unmounts.
 */
export function usePendingOrderModifications(): PendingOrderModificationsSnapshot {
  return useSyncExternalStore(subscribeStore, getStoreSnapshot, getStoreSnapshot);
}

/**
 * Subscribes a mounted orders panel to confirmed background modifications so
 * it can trigger local refetches and highlight the replacement order.
 */
export function subscribeOrderModificationConfirmed(listener: ConfirmedListener): () => void {
  confirmedListeners.add(listener);
  return () => {
    confirmedListeners.delete(listener);
  };
}

/**
 * Subscribes the originating review dialog to the outcome of its single-owner
 * tracked transaction.
 */
export function subscribeOrderModificationResult(txHash: `0x${string}`, listener: TxResultListener): () => void {
  const key = txHash.toLowerCase();
  let set = txResultListeners.get(key);
  if (!set) {
    set = new Set();
    txResultListeners.set(key, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set?.size === 0) {
      txResultListeners.delete(key);
    }
  };
}

/**
 * Marks a tracked modification as running in the background (e.g. after the
 * review dialog unmounts when the user clicks Back or closes the outer modal),
 * causing mounted orders panels to close any matching Modify dialog.
 */
export function markOrderModificationBackground(txHash: `0x${string}`): void {
  const key = txHash.toLowerCase();
  const current = pendingMap.get(key);
  if (!current || current.inBackground) return;
  pendingMap.set(key, { ...current, inBackground: true });
  emitStoreChange();
}

function isNotFoundError(error: unknown): boolean {
  if (error instanceof TransactionReceiptNotFoundError || error instanceof TransactionNotFoundError) {
    return true;
  }
  if (!error || typeof error !== "object") return false;
  const name = (error as { name?: string }).name;
  return name === "TransactionReceiptNotFoundError" || name === "TransactionNotFoundError";
}

function withBoundedTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  // Prevent late rejections from becoming unhandled promise rejections after timeout wins.
  promise.catch(() => undefined);
  if (timeoutMs <= 0) {
    return Promise.reject(new Error(`Timed out waiting for ${label}`));
  }
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for ${label}`));
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function sleep(ms: number): Promise<void> {
  if (ms <= 0) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function findReplacementTxHash(
  client: Client,
  from: `0x${string}`,
  nonce: number,
  startBlock: bigint | undefined,
  latestBlock: bigint,
  callTimeoutMs: number,
): Promise<`0x${string}` | undefined> {
  const minBlock =
    startBlock !== undefined
      ? startBlock
      : latestBlock > REPLACEMENT_SCAN_MAX_BLOCKS
        ? latestBlock - REPLACEMENT_SCAN_MAX_BLOCKS
        : 0n;
  const scanFloor =
    latestBlock - minBlock > REPLACEMENT_SCAN_MAX_BLOCKS ? latestBlock - REPLACEMENT_SCAN_MAX_BLOCKS : minBlock;

  for (let bn = latestBlock; bn >= scanFloor; bn -= 1n) {
    const block = await withBoundedTimeout(
      getBlock(client, { blockNumber: bn, includeTransactions: true }),
      callTimeoutMs,
      "block lookup",
    );
    for (const tx of block.transactions) {
      if (typeof tx === "string") continue;
      if (tx.from.toLowerCase() === from.toLowerCase() && tx.nonce === nonce) {
        return tx.hash;
      }
    }
    if (bn === 0n) break;
  }
  return undefined;
}

/**
 * Stateless, cancellable receipt poller using Viem's primitive RPC actions.
 * Avoids Viem 2.33.x's shared `observe()` cache and `_unwatch` timeout race,
 * supports wallet speed-up/cancel replacement detection via sender nonce,
 * enforces per-call & overall timeouts cleanly, retries transient RPC errors
 * with exponential backoff, and returns structured `receipt.status` directly.
 */
async function pollForReceipt(
  config: Config,
  pending: PendingOrderModification,
  generation: number,
  options?: ReceiptPollOptions,
): Promise<TransactionReceipt> {
  const maxRetries = options?.maxRetries ?? RECEIPT_MAX_RETRIES;
  const baseDelayMs = options?.baseDelayMs ?? RECEIPT_BASE_RETRY_DELAY_MS;
  const pollingInterval = options?.pollingInterval ?? RECEIPT_POLLING_INTERVAL_MS;
  const overallTimeoutMs = options?.timeout ?? RECEIPT_OVERALL_TIMEOUT_MS;
  const rpcCallTimeoutMs = Math.min(options?.rpcCallTimeoutMs ?? RECEIPT_RPC_CALL_TIMEOUT_MS, overallTimeoutMs);
  const confirmations = BigInt(pending.chainId === base.id ? 2 : 1);

  const client = config.getClient({ chainId: pending.chainId });
  const deadline = Date.now() + overallTimeoutMs;

  let currentHash: `0x${string}` = pending.txHash;
  let originalTx: { from: `0x${string}`; nonce: number } | undefined;
  let startBlock: bigint | undefined;
  let consecutiveErrors = 0;

  while (true) {
    if (generation !== storeGeneration) {
      throw new Error("Order modification tracking reset");
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new Error("Timed out waiting for transaction receipt");
    }
    const callTimeout = Math.min(rpcCallTimeoutMs, remainingMs);

    try {
      let receipt: TransactionReceipt | undefined;
      try {
        receipt = await withBoundedTimeout(
          getTransactionReceipt(client, { hash: currentHash }),
          callTimeout,
          "transaction receipt",
        );
      } catch (err) {
        if (!isNotFoundError(err)) throw err;
      }

      if (receipt) {
        if (confirmations <= 1n) {
          return receipt;
        }
        const latestBlock = await withBoundedTimeout(getBlockNumber(client), callTimeout, "block number");
        if (receipt.blockNumber !== undefined && latestBlock - receipt.blockNumber + 1n >= confirmations) {
          return receipt;
        }
        // Receipt is mined; waiting for additional confirmations counts as healthy progress.
        consecutiveErrors = 0;
      } else {
        // Not mined yet — capture sender/nonce once so wallet speed-up or cancel replacements are detected.
        if (!originalTx) {
          try {
            const tx = await withBoundedTimeout(
              getTransaction(client, { hash: currentHash }),
              callTimeout,
              "transaction lookup",
            );
            originalTx = { from: tx.from, nonce: tx.nonce };
          } catch (err) {
            if (!isNotFoundError(err)) throw err;
          }
        }

        if (originalTx) {
          const latestBlock = await withBoundedTimeout(getBlockNumber(client), callTimeout, "block number");
          if (startBlock === undefined) {
            startBlock = latestBlock;
          }
          const confirmedNonceCount = await withBoundedTimeout(
            getTransactionCount(client, { address: originalTx.from, blockTag: "latest" }),
            callTimeout,
            "nonce lookup",
          );
          if (confirmedNonceCount > originalTx.nonce) {
            // Re-check original hash first in case it was just mined; otherwise locate replacement.
            let originalReceipt: TransactionReceipt | undefined;
            try {
              originalReceipt = await withBoundedTimeout(
                getTransactionReceipt(client, { hash: currentHash }),
                callTimeout,
                "transaction receipt",
              );
            } catch (err) {
              if (!isNotFoundError(err)) throw err;
            }
            if (originalReceipt) {
              if (confirmations <= 1n || latestBlock - originalReceipt.blockNumber + 1n >= confirmations) {
                return originalReceipt;
              }
            } else {
              const replacementHash = await findReplacementTxHash(
                client,
                originalTx.from,
                originalTx.nonce,
                startBlock,
                latestBlock,
                callTimeout,
              );
              if (replacementHash) {
                currentHash = replacementHash;
                consecutiveErrors = 0;
                continue;
              }
            }
          }
        }

        consecutiveErrors = 0;
      }

      const waitMs = Math.min(pollingInterval, Math.max(0, deadline - Date.now()));
      if (waitMs <= 0) {
        throw new Error("Timed out waiting for transaction receipt");
      }
      await sleep(waitMs);
    } catch (error) {
      if (generation !== storeGeneration) {
        throw error;
      }
      consecutiveErrors += 1;
      if (consecutiveErrors > maxRetries) {
        throw error;
      }
      const backoffMs = Math.min(baseDelayMs * 2 ** (consecutiveErrors - 1), 10_000);
      const waitMs = Math.min(backoffMs, Math.max(0, deadline - Date.now()));
      if (waitMs <= 0) {
        throw error;
      }
      await sleep(waitMs);
    }
  }
}

/**
 * Single receipt-tracking owner for order-modification transactions across both
 * foreground review dialogs and background tab switches. Uses a stateless
 * cancellable poller (zero shared Viem observer leaks), classifies reverts
 * structurally via `receipt.status`, validates CancelBlueprint + PublishRequisition
 * logs, dismisses only the scoped loading toast, refreshes Tractor queries, and
 * notifies listeners.
 */
export function trackPendingOrderModification(
  pending: PendingOrderModification,
  deps: {
    config: Config;
    queryClient: QueryClient;
    inBackground?: boolean;
    retryOptions?: ReceiptPollOptions;
  },
): void {
  const key = pending.txHash.toLowerCase();
  const existing = pendingMap.get(key);
  if (existing) {
    if (deps.inBackground && !existing.inBackground) {
      pendingMap.set(key, { ...existing, inBackground: true });
      emitStoreChange();
    }
    return;
  }

  const generation = storeGeneration;
  pendingMap.set(key, { ...pending, inBackground: Boolean(deps.inBackground) });
  emitStoreChange();

  void pollForReceipt(deps.config, pending, generation, deps.retryOptions)
    .then((receipt) => {
      if (generation !== storeGeneration) return;
      const settled = pendingMap.get(key);
      pendingMap.delete(key);
      emitStoreChange();

      if (pending.loadingToastId !== undefined) {
        toast.dismiss(pending.loadingToastId);
      }

      try {
        validateOrderModificationReceipt(receipt, pending);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to modify order");
        const listeners = txResultListeners.get(key);
        txResultListeners.delete(key);
        if (listeners) {
          for (const listener of listeners) {
            listener.onFailed(error);
          }
        }
        return;
      }

      void refreshTractorOrders(deps.queryClient);

      const confirmedHash = receipt.transactionHash ?? pending.txHash;
      const explorerLink = getExplorerLink(confirmedHash, pending.chainId);
      toast.success(
        <div className="flex flex-row items-center gap-4">
          <span className="text-pinto-sm">Order modified successfully</span>
          <a
            href={explorerLink}
            target="_blank"
            rel="noopener noreferrer"
            className="h-auto text-s text-pinto-green-4 hover:underline"
          >
            View on Basescan
          </a>
        </div>,
      );

      const listeners = txResultListeners.get(key);
      txResultListeners.delete(key);
      if (listeners) {
        for (const listener of listeners) {
          listener.onConfirmed(receipt);
        }
      }

      if (settled?.inBackground) {
        for (const listener of confirmedListeners) {
          listener(pending, receipt);
        }
      }
    })
    .catch((error: unknown) => {
      if (generation !== storeGeneration) return;
      pendingMap.delete(key);
      emitStoreChange();

      if (pending.loadingToastId !== undefined) {
        toast.dismiss(pending.loadingToastId);
      }

      // Transient RPC failures or timeout leave the onchain outcome uncertain;
      // refresh Tractor queries in both foreground and background so users never
      // retry against stale order data.
      void refreshTractorOrders(deps.queryClient);
      toast.error("Unable to confirm order modification due to an RPC error. Refresh your orders before retrying.");

      const listeners = txResultListeners.get(key);
      txResultListeners.delete(key);
      if (listeners) {
        for (const listener of listeners) {
          listener.onFailed(error);
        }
      }
    });
}

export function resetPendingOrderModificationsForTests(): void {
  storeGeneration += 1;
  pendingMap.clear();
  reservedOrderCounts.clear();
  txResultListeners.clear();
  storeSnapshot = { pending: [], lockedOrderHashes: new Set<string>() };
  storeListeners.clear();
  confirmedListeners.clear();
}
