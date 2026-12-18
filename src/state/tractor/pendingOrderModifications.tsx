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

const pendingMap = new Map<string, PendingOrderModification>();
let pendingSnapshot: PendingOrderModification[] = [];
const storeListeners = new Set<() => void>();
const confirmedListeners = new Set<ConfirmedListener>();

function emitStoreChange() {
  pendingSnapshot = Array.from(pendingMap.values());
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

function getPendingSnapshot() {
  return pendingSnapshot;
}

/**
 * Returns all currently confirming background order-modification transactions.
 * Survives tab switches and panel unmounts so the card stays locked and
 * tracking never drops mid-confirmation.
 */
export function usePendingOrderModifications(): PendingOrderModification[] {
  return useSyncExternalStore(subscribeStore, getPendingSnapshot, getPendingSnapshot);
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

/**
 * Tracks a broadcast order-modification transaction independently of dialog or
 * tab mount lifecycles. Validates CancelBlueprint + PublishRequisition logs on
 * confirmation, dismisses only the scoped loading toast, refreshes Tractor
 * queries, and notifies any mounted orders panels.
 */
export function trackPendingOrderModification(
  pending: PendingOrderModification,
  deps: { config: Config; queryClient: QueryClient },
): void {
  const key = pending.txHash.toLowerCase();
  if (pendingMap.has(key)) return;

  pendingMap.set(key, pending);
  emitStoreChange();

  void waitForTransactionReceipt(deps.config, {
    hash: pending.txHash,
    chainId: pending.chainId,
    confirmations: pending.chainId === base.id ? 2 : 1,
    pollingInterval: 1_000,
  })
    .then((receipt) => {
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
      pendingMap.delete(key);
      emitStoreChange();

      if (pending.loadingToastId !== undefined) {
        toast.dismiss(pending.loadingToastId);
      }

      const err = error as { shortMessage?: string; message?: string } | undefined;
      toast.error(err?.shortMessage || err?.message || "Failed to modify order");
    });
}

export function resetPendingOrderModificationsForTests(): void {
  pendingMap.clear();
  pendingSnapshot = [];
  storeListeners.clear();
  confirmedListeners.clear();
}
