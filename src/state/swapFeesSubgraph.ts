import { isGraphQLSchemaMissingError } from "@/state/autoConvertSubgraph";
import { BASE_FEE_WELL_UPGRADE_BLOCK, type FeeBurnEvent } from "@/state/useSwapFeesBurned";
import request, { gql } from "graphql-request";
import type { Address } from "viem";

const PAGE_SIZE = 1000;
const MAX_CURSOR_PAGES = 50;
const UNSUPPORTED_COOLDOWN_MS = 5 * 60 * 1000;

interface SubgraphMeta {
  block?: {
    number?: number | string;
    hash?: string;
  };
}

export interface SubgraphWellTotal {
  well: { id: string };
  cumulativeBurned: string;
  burnCount: number;
  lastUpdatedBlock: string;
  lastUpdatedTimestamp: string;
}

export interface SubgraphFeeBurnSnapshot {
  id?: string;
  well: { id: string };
  timestamp: string;
  deltaBurned: string;
  burnCount: number;
}

export interface SubgraphFeeBurnRecord {
  id?: string;
  well: { id: string };
  amount: string;
  blockNumber: string;
  timestamp: string;
  transactionHash?: string;
}

export interface SwapFeesSubgraphPayload {
  _meta?: SubgraphMeta;
  pintoFeeBurnWellTotals?: SubgraphWellTotal[];
  pintoFeeBurnHourlySnapshots?: SubgraphFeeBurnSnapshot[];
  pintoFeeBurnDailySnapshots?: SubgraphFeeBurnSnapshot[];
  pintoFeeBurnBoundaryRecords?: SubgraphFeeBurnRecord[];
}

export interface SwapFeesSubgraphResult {
  events: FeeBurnEvent[];
  indexedBlock: bigint;
  indexedBlockHash: `0x${string}` | null;
  canonicalWells: Address[];
  reconciled: boolean;
}

const SWAP_FEES_META_PROBE_QUERY = gql`
  query PintoFeeBurnMetaProbe {
    _meta {
      block {
        number
        hash
      }
    }
    pintoFeeBurnWellTotals(first: 100) {
      well {
        id
      }
      cumulativeBurned
      burnCount
      lastUpdatedBlock
      lastUpdatedTimestamp
    }
  }
`;

const SWAP_FEES_DAILY_CURSOR_QUERY = gql`
  query PintoFeeBurnDailyCursor($blockNumber: Int!, $hourlySince: BigInt!, $first: Int!, $lastId: ID!) {
    items: pintoFeeBurnDailySnapshots(
      block: { number: $blockNumber }
      first: $first
      where: { timestamp_lt: $hourlySince, id_gt: $lastId }
      orderBy: id
      orderDirection: asc
    ) {
      id
      well {
        id
      }
      timestamp
      deltaBurned
      burnCount
    }
  }
`;

const SWAP_FEES_HOURLY_CURSOR_QUERY = gql`
  query PintoFeeBurnHourlyCursor(
    $blockNumber: Int!
    $hourlySince: BigInt!
    $boundaryHourStart: BigInt!
    $first: Int!
    $lastId: ID!
  ) {
    items: pintoFeeBurnHourlySnapshots(
      block: { number: $blockNumber }
      first: $first
      where: { timestamp_gte: $hourlySince, timestamp_not: $boundaryHourStart, id_gt: $lastId }
      orderBy: id
      orderDirection: asc
    ) {
      id
      well {
        id
      }
      timestamp
      deltaBurned
      burnCount
    }
  }
`;

const SWAP_FEES_BOUNDARY_RECORDS_CURSOR_QUERY = gql`
  query PintoFeeBurnBoundaryRecordsCursor(
    $blockNumber: Int!
    $boundaryStart: BigInt!
    $boundaryEnd: BigInt!
    $first: Int!
    $lastId: ID!
  ) {
    items: pintoFeeBurnRecords(
      block: { number: $blockNumber }
      first: $first
      where: { timestamp_gte: $boundaryStart, timestamp_lt: $boundaryEnd, id_gt: $lastId }
      orderBy: id
      orderDirection: asc
    ) {
      id
      well {
        id
      }
      amount
      blockNumber
      timestamp
      transactionHash
    }
  }
`;

const unsupportedUntilByUrl = new Map<string, number>();

export function resetSwapFeesSubgraphStateForTests() {
  unsupportedUntilByUrl.clear();
}

function toBigInt(value: string | number | bigint | undefined | null): bigint {
  if (value === undefined || value === null || value === "") return 0n;
  try {
    return BigInt(value);
  } catch {
    return 0n;
  }
}

function normalizeHexHash(value: string | undefined | null): `0x${string}` | null {
  if (!value || !/^0x[0-9a-fA-F]{64}$/.test(value)) return null;
  return value.toLowerCase() as `0x${string}`;
}

/**
 * Computes the UTC day boundary separating daily snapshots (< boundary) from hourly snapshots (>= boundary)
 * so recent 24H/48H queries keep hourly precision without overlapping daily totals.
 */
export function computeFeeBurnHourlyBoundary(nowSec: number): number {
  const utcDayStart = Math.floor(nowSec / 86_400) * 86_400;
  return Math.max(0, utcDayStart - 86_400);
}

/**
 * Computes the exact UTC hour containing `nowSec - 86_400` so the 1D rolling cutoff is evaluated
 * against raw `PintoFeeBurnRecord` events rather than a coarse hour-start snapshot timestamp.
 */
export function computeFeeBurn24hBoundaryHourStart(nowSec: number): number {
  const cutoff24h = Math.max(0, nowSec - 86_400);
  return Math.floor(cutoff24h / 3_600) * 3_600;
}

export function decodeSwapFeesSubgraphPayload(payload: SwapFeesSubgraphPayload): SwapFeesSubgraphResult {
  const indexedBlock = toBigInt(payload._meta?.block?.number);
  const indexedBlockHash = normalizeHexHash(payload._meta?.block?.hash);
  const events: FeeBurnEvent[] = [];

  for (const snap of payload.pintoFeeBurnDailySnapshots ?? []) {
    const amount = toBigInt(snap.deltaBurned);
    if (amount <= 0n || !snap.well?.id) continue;
    events.push({
      well: snap.well.id.toLowerCase() as Address,
      amount,
      blockNumber: indexedBlock,
      timestamp: Number(snap.timestamp),
      eventCount: Math.max(1, Number(snap.burnCount ?? 1)),
      bucketSpanSec: 86_400,
    });
  }

  for (const snap of payload.pintoFeeBurnHourlySnapshots ?? []) {
    const amount = toBigInt(snap.deltaBurned);
    if (amount <= 0n || !snap.well?.id) continue;
    events.push({
      well: snap.well.id.toLowerCase() as Address,
      amount,
      blockNumber: indexedBlock,
      timestamp: Number(snap.timestamp),
      eventCount: Math.max(1, Number(snap.burnCount ?? 1)),
      bucketSpanSec: 3_600,
    });
  }

  for (const rec of payload.pintoFeeBurnBoundaryRecords ?? []) {
    const amount = toBigInt(rec.amount);
    if (amount <= 0n || !rec.well?.id) continue;
    events.push({
      well: rec.well.id.toLowerCase() as Address,
      amount,
      blockNumber: toBigInt(rec.blockNumber) || indexedBlock,
      timestamp: Number(rec.timestamp),
      txHash: rec.transactionHash,
      eventCount: 1,
    });
  }

  events.sort((a, b) => a.timestamp - b.timestamp || (a.blockNumber < b.blockNumber ? -1 : 1));

  // Reconcile summed snapshots + boundary records against authoritative per-Well cumulative totals.
  const expectedByWell = new Map<string, { amount: bigint; count: number }>();
  const canonicalWells: Address[] = [];
  for (const total of payload.pintoFeeBurnWellTotals ?? []) {
    if (!total.well?.id) continue;
    const wellKey = total.well.id.toLowerCase() as Address;
    canonicalWells.push(wellKey);
    expectedByWell.set(wellKey, {
      amount: toBigInt(total.cumulativeBurned),
      count: Number(total.burnCount ?? 0),
    });
  }

  const actualByWell = new Map<string, { amount: bigint; count: number }>();
  for (const ev of events) {
    const key = ev.well.toLowerCase();
    const cur = actualByWell.get(key) ?? { amount: 0n, count: 0 };
    cur.amount += ev.amount;
    cur.count += ev.eventCount ?? 1;
    actualByWell.set(key, cur);
  }

  let reconciled = true;
  for (const [wellKey, expected] of expectedByWell.entries()) {
    const actual = actualByWell.get(wellKey) ?? { amount: 0n, count: 0 };
    if (actual.amount !== expected.amount || actual.count !== expected.count) {
      reconciled = false;
      break;
    }
  }
  if (reconciled) {
    for (const [wellKey, actual] of actualByWell.entries()) {
      if (!expectedByWell.has(wellKey) && actual.amount > 0n) {
        reconciled = false;
        break;
      }
    }
  }

  return { events, indexedBlock, indexedBlockHash, canonicalWells, reconciled };
}

async function fetchAllFeeCursor<T extends { id?: string }>(
  subgraphUrl: string,
  query: string,
  variables: Record<string, unknown>,
): Promise<{ items: T[]; truncated: boolean }> {
  const items: T[] = [];
  let lastId = "";
  let truncated = false;

  for (let page = 0; page < MAX_CURSOR_PAGES; page++) {
    const res = await request<{ items?: T[] }>(subgraphUrl, query, {
      ...variables,
      first: PAGE_SIZE,
      lastId,
    });
    const batch = res.items ?? [];
    items.push(...batch);
    if (batch.length < PAGE_SIZE) {
      return { items, truncated: false };
    }
    const nextCursor = batch[batch.length - 1]?.id ?? "";
    if (!nextCursor || nextCursor === lastId) {
      return { items, truncated: true };
    }
    lastId = nextCursor;
    if (page === MAX_CURSOR_PAGES - 1) {
      truncated = true;
    }
  }

  return { items, truncated };
}

export async function fetchSwapFeesBurnedFromSubgraph(
  subgraphUrl: string,
  nowSec: number,
): Promise<SwapFeesSubgraphResult | null> {
  const unsupportedUntil = unsupportedUntilByUrl.get(subgraphUrl);
  if (unsupportedUntil !== undefined && Date.now() < unsupportedUntil) {
    return null;
  }

  try {
    const probe = await request<{
      _meta?: SubgraphMeta;
      pintoFeeBurnWellTotals?: SubgraphWellTotal[];
    }>(subgraphUrl, SWAP_FEES_META_PROBE_QUERY);

    if (!Array.isArray(probe.pintoFeeBurnWellTotals)) {
      unsupportedUntilByUrl.set(subgraphUrl, Date.now() + UNSUPPORTED_COOLDOWN_MS);
      return null;
    }

    const indexedBlock = toBigInt(probe._meta?.block?.number);
    if (indexedBlock < BASE_FEE_WELL_UPGRADE_BLOCK || indexedBlock > BigInt(Number.MAX_SAFE_INTEGER)) {
      return null;
    }

    const pinnedBlockNumber = Number(indexedBlock);
    const hourlySince = computeFeeBurnHourlyBoundary(nowSec);
    const boundaryHourStart = computeFeeBurn24hBoundaryHourStart(nowSec);

    const [dailyRes, hourlyRes, boundaryRes] = await Promise.all([
      fetchAllFeeCursor<SubgraphFeeBurnSnapshot>(subgraphUrl, SWAP_FEES_DAILY_CURSOR_QUERY, {
        blockNumber: pinnedBlockNumber,
        hourlySince: String(hourlySince),
      }),
      fetchAllFeeCursor<SubgraphFeeBurnSnapshot>(subgraphUrl, SWAP_FEES_HOURLY_CURSOR_QUERY, {
        blockNumber: pinnedBlockNumber,
        hourlySince: String(hourlySince),
        boundaryHourStart: String(boundaryHourStart),
      }),
      fetchAllFeeCursor<SubgraphFeeBurnRecord>(subgraphUrl, SWAP_FEES_BOUNDARY_RECORDS_CURSOR_QUERY, {
        blockNumber: pinnedBlockNumber,
        boundaryStart: String(boundaryHourStart),
        boundaryEnd: String(boundaryHourStart + 3_600),
      }),
    ]);

    if (dailyRes.truncated || hourlyRes.truncated || boundaryRes.truncated) {
      return null;
    }

    const decoded = decodeSwapFeesSubgraphPayload({
      _meta: probe._meta,
      pintoFeeBurnWellTotals: probe.pintoFeeBurnWellTotals,
      pintoFeeBurnDailySnapshots: dailyRes.items,
      pintoFeeBurnHourlySnapshots: hourlyRes.items,
      pintoFeeBurnBoundaryRecords: boundaryRes.items,
    });

    if (!decoded.reconciled) {
      return null;
    }

    return decoded;
  } catch (err) {
    if (isGraphQLSchemaMissingError(err)) {
      unsupportedUntilByUrl.set(subgraphUrl, Date.now() + UNSUPPORTED_COOLDOWN_MS);
    }
    return null;
  }
}
