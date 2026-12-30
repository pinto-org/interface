import { diamondABI } from "@/constants/abi/diamondABI";
import { mowPlantHarvestABI } from "@/constants/abi/tractorOrderTypesABI";
import { TIME_TO_BLOCKS } from "@/constants/blocks";
import { MOW_PLANT_HARVEST_BLUEPRINT, MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK } from "@/constants/tractorDeployments";
import { type Address, type Hex, type PublicClient, decodeFunctionData, encodeFunctionData, isHash } from "viem";
import TractorAPI from "../api/tractor-api";
import { fetchPublishRequisitionEventsByHashes } from "./tractor-events";

export type MowPlantHarvestExecution = {
  blueprintHash: Hex;
  transactionHash: Hex;
  nonce: string;
  blockNumber: number;
};

const staticClipboard = (value: Hex) => /^0x(?:00|0000|0{64})?$/.test(value);

// A Plant or Harvest event alone does not identify the signed order. Accept only the single,
// static call to the deployed Blueprint, with no appended data or dynamic operator substitutions.
export function isMowPlantHarvestBlueprint(blueprint: { data: Hex; operatorPasteInstrs: readonly Hex[] }) {
  if (blueprint.operatorPasteInstrs.length) return false;
  try {
    const farm = decodeFunctionData({ abi: diamondABI, data: blueprint.data });
    if (farm.functionName !== "advancedFarm" || farm.args[0].length !== 1) return false;
    const [outer] = farm.args[0];
    if (!staticClipboard(outer.clipboard)) return false;
    const pipe = decodeFunctionData({ abi: diamondABI, data: outer.callData });
    if (pipe.functionName !== "advancedPipe" || pipe.args[0].length !== 1 || pipe.args[1] !== 0n) return false;
    const [inner] = pipe.args[0];
    if (inner.target.toLowerCase() !== MOW_PLANT_HARVEST_BLUEPRINT.toLowerCase() || !staticClipboard(inner.clipboard)) {
      return false;
    }
    const call = decodeFunctionData({ abi: mowPlantHarvestABI, data: inner.callData });
    return (
      encodeFunctionData({ abi: mowPlantHarvestABI, args: call.args }) === inner.callData.toLowerCase() &&
      encodeFunctionData({ abi: diamondABI, functionName: "advancedPipe", args: pipe.args }) ===
        outer.callData.toLowerCase() &&
      encodeFunctionData({ abi: diamondABI, functionName: "advancedFarm", args: farm.args }) ===
        blueprint.data.toLowerCase()
    );
  } catch {
    return false;
  }
}

/**
 * Like the publication backfill, walk backwards in bounded ranges. A deployment-to-head request can exceed the RPC's
 * log limit when the API is down or behind. Returns whether the whole range was read.
 */
export async function scanBlocksBackwards(
  fromBlock: bigint,
  toBlock: bigint,
  readRange: (start: bigint, end: bigint) => Promise<void>,
): Promise<boolean> {
  let end = toBlock;
  let span = 1_000_000n;
  for (let request = 0; end >= fromBlock && request < 16; request++) {
    const start = end - span + 1n > fromBlock ? end - span + 1n : fromBlock;
    try {
      await readRange(start, end);
      end = start - 1n;
    } catch {
      if (end - start + 1n <= 50_000n) break;
      const half = (end - start + 1n) / 2n;
      span = half > 50_000n ? half : 50_000n;
    }
  }
  return end < fromBlock;
}

export async function fetchMowPlantHarvestHistory(client: PublicClient, diamond: Address, publisher: Address) {
  const [snapshot, latest] = await Promise.all([
    TractorAPI.getUntypedExecutions(publisher).catch(() => undefined),
    client.getBlockNumber().catch(() => undefined),
  ]);
  const matches = new Set<string>();
  const candidates = new Map<string, MowPlantHarvestExecution>();
  const add = (row: MowPlantHarvestExecution) => {
    const key = `${row.blueprintHash}:${row.nonce}:${row.transactionHash}`.toLowerCase();
    candidates.set(key, row);
  };

  let fromBlock = MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK;
  // Discard the whole snapshot on mismatch. A partial API result must never shorten the chain scan.
  if (
    snapshot?.lastUpdated &&
    (latest === undefined || BigInt(snapshot.lastUpdated) <= latest) &&
    snapshot.executions.every(
      (row) =>
        typeof row.orderInfo.publisher === "string" &&
        row.orderInfo.publisher.toLowerCase() === publisher.toLowerCase() &&
        isHash(row.executedTxn) &&
        isHash(row.blueprintHash) &&
        Number.isSafeInteger(row.executedBlock) &&
        row.executedBlock > 0 &&
        row.executedBlock <= snapshot.lastUpdated &&
        typeof row.nonce === "string" &&
        /^(0|[1-9][0-9]*)$/.test(row.nonce),
    )
  ) {
    const overlap = BigInt(snapshot.lastUpdated) - TIME_TO_BLOCKS.minute * 2n;
    if (overlap > fromBlock) fromBlock = overlap;
    for (const row of snapshot.executions) {
      if (BigInt(row.executedBlock) < MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK) continue;
      add({
        blueprintHash: row.blueprintHash,
        transactionHash: row.executedTxn,
        nonce: row.nonce,
        blockNumber: row.executedBlock,
      });
      if (row.orderInfo.blueprintType === "MOW_PLANT_HARVEST") matches.add(row.blueprintHash.toLowerCase());
    }
  }

  let incomplete = latest === undefined;
  if (latest !== undefined && fromBlock <= latest) {
    const scanned = await scanBlocksBackwards(fromBlock, latest, async (start, end) => {
      const events = await client.getContractEvents({
        address: diamond,
        abi: diamondABI,
        eventName: "Tractor",
        args: { publisher },
        fromBlock: start,
        toBlock: end,
        strict: true,
      });
      for (const event of events) {
        if (event.args.publisher.toLowerCase() !== publisher.toLowerCase()) continue;
        add({
          blueprintHash: event.args.blueprintHash,
          transactionHash: event.transactionHash,
          nonce: event.args.nonce.toString(),
          blockNumber: Number(event.blockNumber),
        });
      }
    });
    incomplete = !scanned;

    // Legacy API rows and new Tractor logs only contain a hash. Resolve their published calldata once per hash.
    const remaining = new Set(Array.from(candidates.values(), (row) => row.blueprintHash.toLowerCase()));
    for (const hash of matches) remaining.delete(hash);
    const published = await fetchPublishRequisitionEventsByHashes(
      client,
      diamond,
      remaining,
      MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK,
      latest,
    );
    for (const event of published) {
      const req = event.args.requisition;
      if (!req || req.blueprint.publisher.toLowerCase() !== publisher.toLowerCase()) continue;
      const hash = req.blueprintHash.toLowerCase();
      remaining.delete(hash);
      if (isMowPlantHarvestBlueprint(req.blueprint)) matches.add(hash);
    }
    incomplete ||= remaining.size > 0;
  }

  const executions = Array.from(candidates.values())
    .filter((row) => matches.has(row.blueprintHash.toLowerCase()))
    .sort((a, b) => b.blockNumber - a.blockNumber);
  return { executions, incomplete };
}
