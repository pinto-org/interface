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
import type { TransactionReceipt } from "viem";
import { waitForTransactionReceipt as viemWaitForTransactionReceipt } from "viem/actions";
import { base } from "viem/chains";

export interface TrackedOrderModification extends PendingOrderModification {
  inBackground: boolean;
}

type ConfirmedListener = (pending: PendingOrderModification, receipt: TransactionReceipt) => void;

interface TxResultListener {
  onConfirmed: (receipt: TransactionReceipt) => void;
  onFailed: (error: unknown) => void;
}

const RECEIPT_MAX_RETRIES = 3;
const RECEIPT_BASE_RETRY_DELAY_MS = 1_000;
const RECEIPT_ATTEMPT_TIMEOUT_MS = 120_000;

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
 * tracked transaction without creating a second Viem receipt observer.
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

async function waitForReceiptWithRetry(
  config: Config,
  pending: PendingOrderModification,
  generation: number,
  options?: { maxRetries?: number; baseDelayMs?: number; pollingInterval?: number; timeout?: number },
): Promise<TransactionReceipt> {
  const maxRetries = options?.maxRetries ?? RECEIPT_MAX_RETRIES;
  const baseDelayMs = options?.baseDelayMs ?? RECEIPT_BASE_RETRY_DELAY_MS;
  const pollingInterval = options?.pollingInterval ?? 1_000;
  const timeout = options?.timeout ?? RECEIPT_ATTEMPT_TIMEOUT_MS;
  const confirmations = pending.chainId === base.id ? 2 : 1;

  // Use viem's waitForTransactionReceipt directly (as the sole observer for this
  // txHash) so: (1) reverted transactions return structured receipt.status === "reverted"
  // instead of Wagmi's ambiguous string errors, and (2) transient RPC errors cleanly
  // release the single Viem observer so subsequent retries start a fresh poller.
  const client = config.getClient({ chainId: pending.chainId });

  let attempt = 0;
  while (true) {
    try {
      return await viemWaitForTransactionReceipt(client, {
        hash: pending.txHash,
        confirmations,
        pollingInterval,
        timeout,
      });
    } catch (error) {
      if (generation !== storeGeneration || attempt >= maxRetries) {
        throw error;
      }
      const delayMs = Math.min(baseDelayMs * 2 ** attempt, 10_000);
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      if (generation !== storeGeneration) {
        throw error;
      }
    }
  }
}

/**
 * Single receipt-tracking owner for order-modification transactions across both
 * foreground review dialogs and background tab switches. Retries transient RPC
 * errors without Viem observer collisions, classifies reverts structurally via
 * `receipt.status`, validates CancelBlueprint + PublishRequisition logs, dismisses
 * only the scoped loading toast, refreshes Tractor queries, and notifies listeners.
 */
export function trackPendingOrderModification(
  pending: PendingOrderModification,
  deps: {
    config: Config;
    queryClient: QueryClient;
    inBackground?: boolean;
    retryOptions?: { maxRetries?: number; baseDelayMs?: number; pollingInterval?: number; timeout?: number };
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

  void waitForReceiptWithRetry(deps.config, pending, generation, deps.retryOptions)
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

      // Transient RPC failures after retries leave the onchain outcome uncertain;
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
