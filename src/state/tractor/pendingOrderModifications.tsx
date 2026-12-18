import {
  type PendingOrderModification,
  validateOrderModificationReceipt,
} from "@/components/Tractor/OrderModificationSuccessState";
import { getExplorerLink } from "@/utils/chain";
import { refreshTractorOrders } from "@/utils/tractorQueryRefresh";
import type { QueryClient } from "@tanstack/react-query";
import { type Config, waitForTransactionReceipt } from "@wagmi/core";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { base } from "viem/chains";

type ConfirmedListener = (pending: PendingOrderModification) => void;

const RECEIPT_MAX_RETRIES = 3;
const RECEIPT_BASE_RETRY_DELAY_MS = 1_000;

export interface PendingOrderModificationsSnapshot {
  pending: PendingOrderModification[];
  lockedOrderHashes: ReadonlySet<string>;
}

const pendingMap = new Map<string, PendingOrderModification>();
const reservedOrderCounts = new Map<string, number>();
let storeGeneration = 0;
let storeSnapshot: PendingOrderModificationsSnapshot = {
  pending: [],
  lockedOrderHashes: new Set<string>(),
};
const storeListeners = new Set<() => void>();
const confirmedListeners = new Set<ConfirmedListener>();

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
 * or background confirmation running anywhere in the app.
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
 * Returns both background-tracked modifications and all locked order hashes
 * (including pre-broadcast wallet prompts). Survives tab switches and unmounts.
 */
export function usePendingOrderModifications(): PendingOrderModificationsSnapshot {
  return useSyncExternalStore(subscribeStore, getStoreSnapshot, getStoreSnapshot);
}

/**
 * Subscribes a mounted orders panel to background modification confirmations so
 * it can trigger local refetches and highlight the replacement order.
 */
export function subscribeOrderModificationConfirmed(listener: ConfirmedListener): () => void {
  confirmedListeners.add(listener);
  return () => {
    confirmedListeners.delete(listener);
  };
}

function isDefinitiveReceiptError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: string; shortMessage?: string; message?: string };
  const text = `${err.name ?? ""} ${err.shortMessage ?? ""} ${err.message ?? ""}`.toLowerCase();
  return (
    text.includes("reverted") ||
    text.includes("replaced") ||
    text.includes("cancelled") ||
    text.includes("canceled") ||
    text.includes("without replacing your order")
  );
}

async function waitForReceiptWithRetry(
  config: Config,
  pending: PendingOrderModification,
  generation: number,
  maxRetries = RECEIPT_MAX_RETRIES,
  baseDelayMs = RECEIPT_BASE_RETRY_DELAY_MS,
) {
  let attempt = 0;
  while (true) {
    try {
      return await waitForTransactionReceipt(config, {
        hash: pending.txHash,
        chainId: pending.chainId,
        confirmations: pending.chainId === base.id ? 2 : 1,
        pollingInterval: 1_000,
      });
    } catch (error) {
      if (generation !== storeGeneration || isDefinitiveReceiptError(error) || attempt >= maxRetries) {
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
 * Tracks a broadcast order-modification transaction independently of dialog or
 * tab mount lifecycles. Retries transient RPC errors, validates CancelBlueprint +
 * PublishRequisition logs on confirmation, dismisses only the scoped loading
 * toast, refreshes Tractor queries, and notifies any mounted orders panels.
 */
export function trackPendingOrderModification(
  pending: PendingOrderModification,
  deps: { config: Config; queryClient: QueryClient },
): void {
  const key = pending.txHash.toLowerCase();
  if (pendingMap.has(key)) return;

  const generation = storeGeneration;
  pendingMap.set(key, pending);
  emitStoreChange();

  void waitForReceiptWithRetry(deps.config, pending, generation)
    .then((receipt) => {
      if (generation !== storeGeneration) return;
      pendingMap.delete(key);
      emitStoreChange();

      if (pending.loadingToastId !== undefined) {
        toast.dismiss(pending.loadingToastId);
      }

      try {
        validateOrderModificationReceipt(receipt, pending);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to modify order");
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

      for (const listener of confirmedListeners) {
        listener(pending);
      }
    })
    .catch((error: unknown) => {
      if (generation !== storeGeneration) return;
      pendingMap.delete(key);
      emitStoreChange();

      if (pending.loadingToastId !== undefined) {
        toast.dismiss(pending.loadingToastId);
      }

      if (isDefinitiveReceiptError(error)) {
        const err = error as { shortMessage?: string; message?: string };
        toast.error(err.shortMessage || err.message || "Failed to modify order");
      } else {
        // Transient RPC failures after retries leave tx outcome uncertain; refresh queries
        // so the panel reflects true onchain state before the user retries.
        void refreshTractorOrders(deps.queryClient);
        toast.error("Unable to confirm order modification due to an RPC error. Refresh your orders before retrying.");
      }
    });
}

export function resetPendingOrderModificationsForTests(): void {
  storeGeneration += 1;
  pendingMap.clear();
  reservedOrderCounts.clear();
  storeSnapshot = { pending: [], lockedOrderHashes: new Set<string>() };
  storeListeners.clear();
  confirmedListeners.clear();
}
