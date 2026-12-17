import { sowBlueprintv0ABI } from "@/constants/abi/SowBlueprintv0ABI";
import { sowOrderProgress } from "@/utils/tractorDisplay";
import type { PublicClient } from "viem";
import { type TractorRequisitionEvent, tractorBlueprintTarget } from "../core";
import type { SowBlueprintData } from "./tractor-sow-types";

/**
 * Determines whether a Sow blueprint order can no longer execute because it has
 * already completed (sentinel maxUint256) or its remaining Pinto is below its
 * per-season minimum (which reverts with "Sow order already fulfilled" on-chain).
 */
export function isSowOrderFulfilled(
  totalAmountToSow: bigint,
  minAmountToSowPerSeason: bigint,
  pintosLeft: bigint,
): boolean {
  const progress = sowOrderProgress(totalAmountToSow, pintosLeft);
  if (progress.complete || progress.remaining <= 0n) {
    return true;
  }
  return minAmountToSowPerSeason > 0n && progress.remaining < minAmountToSowPerSeason;
}

type FulfillmentTarget = {
  hash: `0x${string}`;
  target: `0x${string}`;
  totalAmountToSow: bigint;
  minAmountToSowPerSeason: bigint;
};

/**
 * Batch-reads on-chain `getPintosLeftToSow(blueprintHash)` against each order's
 * signed blueprint target contract (covering legacy, referral, and new-release
 * SowBlueprint deployments) and returns the set of lowercase blueprint hashes
 * that are already fulfilled.
 *
 * Fails open per-order when target decoding or an individual RPC read fails so
 * an executable order is never silently hidden.
 */
export async function fetchFulfilledSowOrderHashes(
  publicClient: PublicClient,
  orders: readonly TractorRequisitionEvent<SowBlueprintData>[],
): Promise<Set<string>> {
  const targets: FulfillmentTarget[] = [];

  for (const order of orders) {
    if (order.isCancelled || !order.decodedData) continue;
    try {
      const target = tractorBlueprintTarget(order.requisition.blueprint.data);
      targets.push({
        hash: order.requisition.blueprintHash,
        target,
        totalAmountToSow: order.decodedData.sowAmounts.totalAmountToSow,
        minAmountToSowPerSeason: order.decodedData.sowAmounts.minAmountToSowPerSeason,
      });
    } catch {
      // Fail open for malformed blueprint data; downstream filters handle it.
    }
  }

  if (targets.length === 0) {
    return new Set();
  }

  const contracts = targets.map((item) => ({
    address: item.target,
    abi: sowBlueprintv0ABI,
    functionName: "getPintosLeftToSow" as const,
    args: [item.hash] as const,
  }));

  let results: Array<{ status: "success"; result: bigint } | { status: "failure" }>;
  try {
    const multicallResults = await publicClient.multicall({
      contracts,
      allowFailure: true,
    });
    results = multicallResults.map((entry) =>
      entry.status === "success" && typeof entry.result === "bigint"
        ? { status: "success", result: entry.result }
        : { status: "failure" },
    );
  } catch {
    // Fallback for chains/nodes without Multicall3 support.
    const settled = await Promise.allSettled(contracts.map((contract) => publicClient.readContract(contract)));
    results = settled.map((entry) =>
      entry.status === "fulfilled" && typeof entry.value === "bigint"
        ? { status: "success", result: entry.value }
        : { status: "failure" },
    );
  }

  const fulfilled = new Set<string>();
  for (let i = 0; i < targets.length; i++) {
    const entry = results[i];
    if (entry?.status !== "success") continue;
    const item = targets[i];
    if (isSowOrderFulfilled(item.totalAmountToSow, item.minAmountToSowPerSeason, entry.result)) {
      fulfilled.add(item.hash.toLowerCase());
    }
  }

  return fulfilled;
}
