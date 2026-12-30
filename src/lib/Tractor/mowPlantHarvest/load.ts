import { diamondABI } from "@/constants/abi/diamondABI";
import { TIME_TO_BLOCKS, estimateBaseBlockTimestampMs } from "@/constants/blocks";
import { MOW_PLANT_HARVEST_BLUEPRINT, MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK } from "@/constants/tractorDeployments";
import { type Address, type Hex, type PublicClient, maxUint256 } from "viem";
import TractorAPI from "../api/tractor-api";
import type { RequisitionData, TractorRequisitionEvent } from "../core";
import { scanBlocksBackwards } from "../events/mow-plant-harvest";
import { fetchPublishRequisitionEventsByHashes } from "../events/tractor-events";
import { type MowPlantHarvestTerms, decodeMowPlantHarvestOrder } from "./order";

export interface MowPlantHarvestOrderEntry extends TractorRequisitionEvent<MowPlantHarvestTerms> {
  requisitionType: "mowPlantHarvestBlueprint";
  decodedData: MowPlantHarvestTerms;
  /** How often the order ran. Unknown for a cancelled order. */
  executionCount: number;
}

const callsBlueprint = (data: Hex) => data.toLowerCase().includes(MOW_PLANT_HARVEST_BLUEPRINT.slice(2).toLowerCase());

/**
 * The open Mow, Plant and Harvest orders of one publisher. The API only says where to look: the orders and their state
 * are read from chain, so an order can be cancelled with exactly the data that was signed.
 */
export async function loadMowPlantHarvestOrders(client: PublicClient, diamond: Address, publisher: Address) {
  const [snapshot, latest] = await Promise.all([
    TractorAPI.getUntypedOrders(publisher),
    client.getBlock({ blockTag: "latest" }),
  ]);
  const isPublisher = (address: Address) => address.toLowerCase() === publisher.toLowerCase();
  const published = new Map<
    string,
    { requisition: RequisitionData; terms: MowPlantHarvestTerms | null; blockNumber: bigint }
  >();
  const add = (requisition: RequisitionData | undefined, blockNumber: bigint) => {
    if (!requisition || !isPublisher(requisition.blueprint.publisher)) return;
    if (!callsBlueprint(requisition.blueprint.data)) return;
    const terms = decodeMowPlantHarvestOrder(requisition.blueprint.data, requisition.blueprint.operatorPasteInstrs);
    published.set(requisition.blueprintHash.toLowerCase(), { requisition, terms, blockNumber });
  };

  let fromBlock = MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK;
  let missing = false;
  if (
    snapshot.lastUpdated > 0 &&
    BigInt(snapshot.lastUpdated) <= latest.number &&
    snapshot.orders.every((order) => isPublisher(order.publisher) && Number.isSafeInteger(order.publishedBlock))
  ) {
    const overlap = BigInt(snapshot.lastUpdated) - TIME_TO_BLOCKS.minute * 2n;
    if (overlap > fromBlock) fromBlock = overlap;
    const candidates = snapshot.orders.filter((order) => !order.cancelled && callsBlueprint(order.data));
    await Promise.all(
      candidates.map(async (order) => {
        const block = BigInt(order.publishedBlock);
        const hash = order.blueprintHash.toLowerCase();
        const [event] = await fetchPublishRequisitionEventsByHashes(client, diamond, new Set([hash]), block, block);
        if (event) add(event.args.requisition, block);
        else missing = true;
      }),
    );
  }

  const scanned = await scanBlocksBackwards(fromBlock, latest.number, async (start, end) => {
    const events = await client.getContractEvents({
      address: diamond,
      abi: diamondABI,
      eventName: "PublishRequisition",
      fromBlock: start,
      toBlock: end,
    });
    for (const event of events) add(event.args.requisition, event.blockNumber);
  });

  const entries = Array.from(published.values());
  // Cancelling sets the counter to its highest value. Each run adds one.
  const nonces = await client.multicall({
    allowFailure: false,
    contracts: entries.map(({ requisition }) => ({
      address: diamond,
      abi: diamondABI,
      functionName: "getBlueprintNonce" as const,
      args: [requisition.blueprintHash as Hex] as const,
    })),
  });

  const orders = entries.flatMap(({ requisition, terms, blockNumber }, index): MowPlantHarvestOrderEntry[] => {
    const nonce = nonces[index];
    const { maxNonce, endTime } = requisition.blueprint;
    if (nonce === maxUint256 || nonce >= maxNonce || endTime <= latest.timestamp) return [];
    // An open order made elsewhere, in a form this website cannot explain. Say so instead of leaving it out silently.
    if (!terms) {
      missing = true;
      return [];
    }
    return [
      {
        requisitionType: "mowPlantHarvestBlueprint",
        requisition,
        decodedData: terms,
        executionCount: Number(nonce),
        isCancelled: false,
        blockNumber: Number(blockNumber),
        timestamp: estimateBaseBlockTimestampMs(
          Number(blockNumber),
          Number(latest.number),
          Number(latest.timestamp) * 1000,
        ),
      },
    ];
  });

  return { orders, incomplete: !scanned || missing };
}
