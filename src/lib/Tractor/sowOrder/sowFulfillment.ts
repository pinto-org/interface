import { sowBlueprintv0ABI } from "@/constants/abi/SowBlueprintv0ABI";
import { sowOrderProgress } from "@/utils/tractorDisplay";
import { type PublicClient, decodeFunctionResult, encodeFunctionData } from "viem";
import { type TractorRequisitionEvent, tractorBlueprintTarget } from "../core";
import type { SowBlueprintData } from "./tractor-sow-types";

const FALLBACK_CONCURRENCY = 8;

/**
 * Determines whether a Sow blueprint order can no longer execute because it has
 * already completed (sentinel maxUint256) or its remaining Pinto is below its
 * per-season minimum (which reverts on-chain with "Sow order already fulfilled"
 * or "Field: Soil Slippage").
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

type FulfillmentReadResult = { status: "success"; result: bigint } | { status: "failure" };

async function readPintosLeftUnbatched(
  publicClient: PublicClient,
  targets: readonly FulfillmentTarget[],
  signal?: AbortSignal,
): Promise<FulfillmentReadResult[]> {
  const results: FulfillmentReadResult[] = new Array(targets.length).fill({ status: "failure" });
  if (signal?.aborted) {
    return results;
  }
  let nextIndex = 0;

  const worker = async () => {
    while (nextIndex < targets.length && !signal?.aborted) {
      const i = nextIndex++;
      const item = targets[i];
      try {
        const data = encodeFunctionData({
          abi: sowBlueprintv0ABI,
          functionName: "getPintosLeftToSow",
          args: [item.hash],
        });
        // Explicitly disable viem's client-level batch.multicall so fallback calls
        // execute as direct eth_call requests instead of re-entering Multicall3.
        const response = await publicClient.call({
          to: item.target,
          data,
          batch: false,
        });
        if (signal?.aborted) {
          return;
        }
        if (!response.data || response.data === "0x") {
          results[i] = { status: "failure" };
          continue;
        }
        const decoded = decodeFunctionResult({
          abi: sowBlueprintv0ABI,
          functionName: "getPintosLeftToSow",
          data: response.data,
        });
        results[i] = typeof decoded === "bigint" ? { status: "success", result: decoded } : { status: "failure" };
      } catch {
        results[i] = { status: "failure" };
      }
    }
  };

  const workerCount = Math.min(FALLBACK_CONCURRENCY, targets.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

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
  signal?: AbortSignal,
): Promise<Set<string>> {
  if (signal?.aborted) {
    return new Set();
  }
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

  let results: FulfillmentReadResult[];
  try {
    const multicallResults = await publicClient.multicall({
      contracts,
      allowFailure: true,
    });
    if (signal?.aborted) {
      return new Set();
    }
    results = multicallResults.map((entry) =>
      entry.status === "success" && typeof entry.result === "bigint"
        ? { status: "success", result: entry.result }
        : { status: "failure" },
    );
    // With allowFailure: true, viem returns per-entry failures on aggregate
    // Multicall3 RPC errors (including partial chunk failures when viem splits
    // large batches) rather than throwing. Retry any failed entries via direct
    // unbatched eth_call while preserving successful multicall results.
    if (results.length !== targets.length) {
      results = await readPintosLeftUnbatched(publicClient, targets, signal);
    } else {
      const failedIndices: number[] = [];
      for (let i = 0; i < results.length; i++) {
        if (results[i]?.status !== "success") {
          failedIndices.push(i);
        }
      }
      if (failedIndices.length > 0) {
        const retried = await readPintosLeftUnbatched(
          publicClient,
          failedIndices.map((index) => targets[index]),
          signal,
        );
        for (let j = 0; j < failedIndices.length; j++) {
          results[failedIndices[j]] = retried[j];
        }
      }
    }
  } catch {
    if (signal?.aborted) {
      return new Set();
    }
    results = await readPintosLeftUnbatched(publicClient, targets, signal);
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
