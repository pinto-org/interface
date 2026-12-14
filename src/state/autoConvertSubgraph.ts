import request, { gql } from "graphql-request";

/** Base mainnet block where AutoConvert diamondCut, FeeWells, and PintoStable2 executed. */
export const BASE_AUTO_CONVERT_UPGRADE_BLOCK = 69_998_926n;

/** First Base mainnet Season whose Sunrise executed with AutoConvert live. */
export const BASE_AUTO_CONVERT_START_SEASON = 18077;

const PAGE_SIZE = 1000;
const MAX_CURSOR_PAGES = 50;
const UNSUPPORTED_COOLDOWN_MS = 5 * 60 * 1000;

export interface AutoConvertDecodedEntry {
  eventName: string;
  args: Record<string, unknown>;
  blockNumber: bigint;
  logIndex: number;
  txHash?: string;
}

interface SubgraphMeta {
  block?: {
    number?: number | string;
    hash?: string;
  };
}

interface SubgraphBaseRecord {
  id: string;
  transactionHash: string;
  logIndex: string;
  blockNumber: string;
  programId: string;
}

interface SubgraphFlowStateRecord extends SubgraphBaseRecord {
  season: string;
  phase: string;
  state_requiredChillFactor: string;
  state_chillFactor: string;
  state_qualified: boolean;
  state_measurementValid: boolean;
  state_outflowPaused: boolean;
  state_observationProcessed: boolean;
  state_status: string;
  state_observationAllowanceUsd: string;
  state_adverseUsd: string;
  state_openingValid: boolean;
  state_pintoPriceUsd: string;
  state_openingAllowanceUsd: string;
}

interface SubgraphBatchRecord extends SubgraphBaseRecord {
  observationSeason: string;
  wellCount: string;
  bdvConverted: string;
  details_targetPriceWad: string;
  details_marketTargetWad: string;
  details_inventoryLimited: boolean;
}

interface SubgraphWellRecord extends SubgraphBaseRecord {
  observationSeason: string;
  bdvConverted: string;
  plan_currentPriceWad: string;
  plan_postPriceWad: string;
  plan_valueUsd: string;
}

interface SubgraphDecisionRecord extends SubgraphBaseRecord {
  season: string;
  outcome: string;
  reason: string;
  gasUsed: string;
}

interface SubgraphActivatedRecord extends SubgraphBaseRecord {
  activationSeason: string;
}

interface SubgraphSeasonLifecycleRecord extends SubgraphBaseRecord {
  season?: string;
  pauseUntilSeason?: string;
  paused?: boolean;
}

export interface AutoConvertSubgraphPayload {
  _meta?: SubgraphMeta;
  autoConvertFlowStateRecords?: SubgraphFlowStateRecord[];
  autoConvertBatchRecords?: SubgraphBatchRecord[];
  autoConvertWellRecords?: SubgraphWellRecord[];
  autoConvertDecisionRecords?: SubgraphDecisionRecord[];
  autoConvertActivatedRecords?: SubgraphActivatedRecord[];
  autoConvertScheduleStartedRecords?: SubgraphSeasonLifecycleRecord[];
  autoConvertScheduleResetRecords?: SubgraphSeasonLifecycleRecord[];
  autoConvertResetPauseStartedRecords?: SubgraphSeasonLifecycleRecord[];
  autoConvertResetPauseClearedByCompletionRecords?: SubgraphSeasonLifecycleRecord[];
  autoConvertResetPauseExpiredRecords?: SubgraphSeasonLifecycleRecord[];
  autoConvertPauseChangedRecords?: SubgraphSeasonLifecycleRecord[];
  autoConvertEndedRecords?: SubgraphSeasonLifecycleRecord[];
}

export interface AutoConvertSubgraphHistoryResult {
  entries: AutoConvertDecodedEntry[];
  indexedBlock: bigint;
  indexedBlockHash: `0x${string}` | null;
  oldestBlock: bigint;
  truncated: boolean;
}

const AUTO_CONVERT_META_PROBE_QUERY = gql`
  query AutoConvertSubgraphMetaProbe {
    _meta {
      block {
        number
        hash
      }
    }
    autoConvertFlowStateRecords(first: 1) {
      id
    }
  }
`;

function buildEntityCursorQuery(fieldName: string, selection: string): string {
  return gql`
    query AutoConvertCursorPage($blockNumber: Int!, $first: Int!, $lastId: ID!) {
      items: ${fieldName}(
        block: { number: $blockNumber }
        first: $first
        where: { id_gt: $lastId }
        orderBy: id
        orderDirection: asc
      ) {
        id
        ${selection}
      }
    }
  `;
}

const ENTITY_QUERIES: Array<{
  key: keyof Omit<AutoConvertSubgraphPayload, "_meta">;
  query: string;
}> = [
  {
    key: "autoConvertFlowStateRecords",
    query: buildEntityCursorQuery(
      "autoConvertFlowStateRecords",
      `transactionHash
       logIndex
       blockNumber
       programId
       season
       phase
       state_requiredChillFactor
       state_chillFactor
       state_qualified
       state_measurementValid
       state_outflowPaused
       state_observationProcessed
       state_status
       state_observationAllowanceUsd
       state_adverseUsd
       state_openingValid
       state_pintoPriceUsd
       state_openingAllowanceUsd`,
    ),
  },
  {
    key: "autoConvertBatchRecords",
    query: buildEntityCursorQuery(
      "autoConvertBatchRecords",
      `transactionHash
       logIndex
       blockNumber
       programId
       observationSeason
       wellCount
       bdvConverted
       details_targetPriceWad
       details_marketTargetWad
       details_inventoryLimited`,
    ),
  },
  {
    key: "autoConvertWellRecords",
    query: buildEntityCursorQuery(
      "autoConvertWellRecords",
      `transactionHash
       logIndex
       blockNumber
       programId
       observationSeason
       bdvConverted
       plan_currentPriceWad
       plan_postPriceWad
       plan_valueUsd`,
    ),
  },
  {
    key: "autoConvertDecisionRecords",
    query: buildEntityCursorQuery(
      "autoConvertDecisionRecords",
      `transactionHash
       logIndex
       blockNumber
       programId
       season
       outcome
       reason
       gasUsed`,
    ),
  },
  {
    key: "autoConvertActivatedRecords",
    query: buildEntityCursorQuery(
      "autoConvertActivatedRecords",
      `transactionHash logIndex blockNumber programId activationSeason`,
    ),
  },
  {
    key: "autoConvertScheduleStartedRecords",
    query: buildEntityCursorQuery(
      "autoConvertScheduleStartedRecords",
      `transactionHash logIndex blockNumber programId season`,
    ),
  },
  {
    key: "autoConvertScheduleResetRecords",
    query: buildEntityCursorQuery(
      "autoConvertScheduleResetRecords",
      `transactionHash logIndex blockNumber programId season`,
    ),
  },
  {
    key: "autoConvertResetPauseStartedRecords",
    query: buildEntityCursorQuery(
      "autoConvertResetPauseStartedRecords",
      `transactionHash logIndex blockNumber programId season pauseUntilSeason`,
    ),
  },
  {
    key: "autoConvertResetPauseClearedByCompletionRecords",
    query: buildEntityCursorQuery(
      "autoConvertResetPauseClearedByCompletionRecords",
      `transactionHash logIndex blockNumber programId pauseUntilSeason`,
    ),
  },
  {
    key: "autoConvertResetPauseExpiredRecords",
    query: buildEntityCursorQuery(
      "autoConvertResetPauseExpiredRecords",
      `transactionHash logIndex blockNumber programId pauseUntilSeason`,
    ),
  },
  {
    key: "autoConvertPauseChangedRecords",
    query: buildEntityCursorQuery(
      "autoConvertPauseChangedRecords",
      `transactionHash logIndex blockNumber programId paused`,
    ),
  },
  {
    key: "autoConvertEndedRecords",
    query: buildEntityCursorQuery("autoConvertEndedRecords", `transactionHash logIndex blockNumber programId`),
  },
];

const SUNRISE_BLOCKS_CURSOR_QUERY = gql`
  query AutoConvertSunriseBlocksCursor($first: Int!, $minSeason: Int!) {
    seasons(first: $first, where: { season_gte: $minSeason }, orderBy: season, orderDirection: asc) {
      season
      sunriseBlock
    }
  }
`;

const unsupportedUntilByUrl = new Map<string, number>();

export function resetAutoConvertSubgraphStateForTests() {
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
 * Only treat explicit GraphQL schema-validation errors as "upgraded subgraph not deployed yet".
 * Avoids matching serialized query strings inside graphql-request ClientError messages on HTTP 503/network errors.
 */
export function isGraphQLSchemaMissingError(err: unknown): boolean {
  const response = (err as { response?: { errors?: Array<{ message?: unknown }>; message?: unknown } })?.response;
  if (Array.isArray(response?.errors) && response.errors.length > 0) {
    return response.errors.some((e) => /has no field|Cannot query field/i.test(String(e?.message ?? "")));
  }
  if (typeof response?.message === "string" && /has no field|Cannot query field/i.test(response.message)) {
    return true;
  }
  const rawMsg = err instanceof Error ? err.message : String(err ?? "");
  const prefix = rawMsg.split(': {"response"')[0] ?? rawMsg;
  return /has no field|Cannot query field/i.test(prefix);
}

export function decodeAutoConvertSubgraphRecords(payload: AutoConvertSubgraphPayload): AutoConvertDecodedEntry[] {
  const entries: AutoConvertDecodedEntry[] = [];

  for (const r of payload.autoConvertFlowStateRecords ?? []) {
    entries.push({
      eventName: "AutoConvertFlowState",
      blockNumber: toBigInt(r.blockNumber),
      logIndex: Number(r.logIndex ?? 0),
      txHash: r.transactionHash,
      args: {
        programId: toBigInt(r.programId),
        season: Number(r.season),
        phase: Number(r.phase),
        state: {
          requiredChillFactor: toBigInt(r.state_requiredChillFactor),
          chillFactor: toBigInt(r.state_chillFactor),
          qualified: Boolean(r.state_qualified),
          measurementValid: Boolean(r.state_measurementValid),
          outflowPaused: Boolean(r.state_outflowPaused),
          observationProcessed: Boolean(r.state_observationProcessed),
          status: Number(r.state_status),
          observationAllowanceUsd: toBigInt(r.state_observationAllowanceUsd),
          adverseUsd: toBigInt(r.state_adverseUsd),
          openingValid: Boolean(r.state_openingValid),
          pintoPriceUsd: toBigInt(r.state_pintoPriceUsd),
          openingAllowanceUsd: toBigInt(r.state_openingAllowanceUsd),
        },
      },
    });
  }

  for (const r of payload.autoConvertBatchRecords ?? []) {
    entries.push({
      eventName: "AutoConvertBatch",
      blockNumber: toBigInt(r.blockNumber),
      logIndex: Number(r.logIndex ?? 0),
      txHash: r.transactionHash,
      args: {
        programId: toBigInt(r.programId),
        observationSeason: Number(r.observationSeason),
        wellCount: Number(r.wellCount),
        bdvConverted: toBigInt(r.bdvConverted),
        details: {
          targetPriceWad: toBigInt(r.details_targetPriceWad),
          marketTargetWad: toBigInt(r.details_marketTargetWad),
          inventoryLimited: Boolean(r.details_inventoryLimited),
        },
      },
    });
  }

  for (const r of payload.autoConvertWellRecords ?? []) {
    entries.push({
      eventName: "AutoConvertWell",
      blockNumber: toBigInt(r.blockNumber),
      logIndex: Number(r.logIndex ?? 0),
      txHash: r.transactionHash,
      args: {
        programId: toBigInt(r.programId),
        observationSeason: Number(r.observationSeason),
        bdvConverted: toBigInt(r.bdvConverted),
        plan: {
          currentPriceWad: toBigInt(r.plan_currentPriceWad),
          postPriceWad: toBigInt(r.plan_postPriceWad),
          valueUsd: toBigInt(r.plan_valueUsd),
        },
      },
    });
  }

  for (const r of payload.autoConvertDecisionRecords ?? []) {
    entries.push({
      eventName: "AutoConvertDecision",
      blockNumber: toBigInt(r.blockNumber),
      logIndex: Number(r.logIndex ?? 0),
      txHash: r.transactionHash,
      args: {
        programId: toBigInt(r.programId),
        season: Number(r.season),
        outcome: Number(r.outcome),
        reason: Number(r.reason),
        gasUsed: toBigInt(r.gasUsed),
      },
    });
  }

  for (const r of payload.autoConvertActivatedRecords ?? []) {
    entries.push({
      eventName: "AutoConvertActivated",
      blockNumber: toBigInt(r.blockNumber),
      logIndex: Number(r.logIndex ?? 0),
      txHash: r.transactionHash,
      args: {
        programId: toBigInt(r.programId),
        activationSeason: Number(r.activationSeason),
      },
    });
  }

  for (const r of payload.autoConvertScheduleStartedRecords ?? []) {
    entries.push({
      eventName: "AutoConvertScheduleStarted",
      blockNumber: toBigInt(r.blockNumber),
      logIndex: Number(r.logIndex ?? 0),
      txHash: r.transactionHash,
      args: {
        programId: toBigInt(r.programId),
        season: Number(r.season ?? 0),
      },
    });
  }

  for (const r of payload.autoConvertScheduleResetRecords ?? []) {
    entries.push({
      eventName: "AutoConvertScheduleReset",
      blockNumber: toBigInt(r.blockNumber),
      logIndex: Number(r.logIndex ?? 0),
      txHash: r.transactionHash,
      args: {
        programId: toBigInt(r.programId),
        season: Number(r.season ?? 0),
      },
    });
  }

  for (const r of payload.autoConvertResetPauseStartedRecords ?? []) {
    entries.push({
      eventName: "AutoConvertResetPauseStarted",
      blockNumber: toBigInt(r.blockNumber),
      logIndex: Number(r.logIndex ?? 0),
      txHash: r.transactionHash,
      args: {
        programId: toBigInt(r.programId),
        season: Number(r.season ?? 0),
        pauseUntilSeason: Number(r.pauseUntilSeason ?? 0),
      },
    });
  }

  for (const r of payload.autoConvertResetPauseClearedByCompletionRecords ?? []) {
    entries.push({
      eventName: "AutoConvertResetPauseClearedByCompletion",
      blockNumber: toBigInt(r.blockNumber),
      logIndex: Number(r.logIndex ?? 0),
      txHash: r.transactionHash,
      args: {
        programId: toBigInt(r.programId),
        pauseUntilSeason: Number(r.pauseUntilSeason ?? 0),
      },
    });
  }

  for (const r of payload.autoConvertResetPauseExpiredRecords ?? []) {
    entries.push({
      eventName: "AutoConvertResetPauseExpired",
      blockNumber: toBigInt(r.blockNumber),
      logIndex: Number(r.logIndex ?? 0),
      txHash: r.transactionHash,
      args: {
        programId: toBigInt(r.programId),
        pauseUntilSeason: Number(r.pauseUntilSeason ?? 0),
      },
    });
  }

  for (const r of payload.autoConvertPauseChangedRecords ?? []) {
    entries.push({
      eventName: "AutoConvertPauseChanged",
      blockNumber: toBigInt(r.blockNumber),
      logIndex: Number(r.logIndex ?? 0),
      txHash: r.transactionHash,
      args: {
        programId: toBigInt(r.programId),
        paused: Boolean(r.paused),
      },
    });
  }

  for (const r of payload.autoConvertEndedRecords ?? []) {
    entries.push({
      eventName: "AutoConvertEnded",
      blockNumber: toBigInt(r.blockNumber),
      logIndex: Number(r.logIndex ?? 0),
      txHash: r.transactionHash,
      args: {
        programId: toBigInt(r.programId),
      },
    });
  }

  return entries;
}

async function fetchAllByIdCursor<T extends { id: string }>(
  subgraphUrl: string,
  query: string,
  blockNumber: number,
): Promise<{ items: T[]; truncated: boolean }> {
  const items: T[] = [];
  let lastId = "";
  let truncated = false;

  for (let page = 0; page < MAX_CURSOR_PAGES; page++) {
    const res = await request<{ items?: T[] }>(subgraphUrl, query, {
      blockNumber,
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

export async function fetchAutoConvertSubgraphHistory(
  subgraphUrl: string,
): Promise<AutoConvertSubgraphHistoryResult | null> {
  const unsupportedUntil = unsupportedUntilByUrl.get(subgraphUrl);
  if (unsupportedUntil !== undefined && Date.now() < unsupportedUntil) {
    return null;
  }

  try {
    const probe = await request<{
      _meta?: SubgraphMeta;
      autoConvertFlowStateRecords?: Array<{ id: string }>;
    }>(subgraphUrl, AUTO_CONVERT_META_PROBE_QUERY);

    if (!Array.isArray(probe.autoConvertFlowStateRecords)) {
      unsupportedUntilByUrl.set(subgraphUrl, Date.now() + UNSUPPORTED_COOLDOWN_MS);
      return null;
    }

    const indexedBlock = toBigInt(probe._meta?.block?.number);
    const indexedBlockHash = normalizeHexHash(probe._meta?.block?.hash);
    if (indexedBlock < BASE_AUTO_CONVERT_UPGRADE_BLOCK || indexedBlock > BigInt(Number.MAX_SAFE_INTEGER)) {
      return null;
    }

    const pinnedBlockNumber = Number(indexedBlock);
    const payload: AutoConvertSubgraphPayload = { _meta: probe._meta };
    let truncated = false;

    // Fetch all 12 entity tables pinned to the single canonical indexedBlock using id_gt cursors.
    const results = await Promise.all(
      ENTITY_QUERIES.map(async ({ key, query }) => {
        const res = await fetchAllByIdCursor<SubgraphBaseRecord>(subgraphUrl, query, pinnedBlockNumber);
        return { key, ...res };
      }),
    );

    for (const res of results) {
      (payload as Record<string, unknown>)[res.key] = res.items;
      if (res.truncated) truncated = true;
    }

    const entries = decodeAutoConvertSubgraphRecords(payload);
    let oldestBlock = BASE_AUTO_CONVERT_UPGRADE_BLOCK;
    for (const e of entries) {
      if (e.blockNumber > 0n && e.blockNumber < oldestBlock) {
        oldestBlock = e.blockNumber;
      }
    }

    return {
      entries,
      indexedBlock,
      indexedBlockHash,
      oldestBlock,
      truncated,
    };
  } catch (err) {
    if (isGraphQLSchemaMissingError(err)) {
      unsupportedUntilByUrl.set(subgraphUrl, Date.now() + UNSUPPORTED_COOLDOWN_MS);
    }
    return null;
  }
}

export async function fetchBaseSunriseBlocks(
  subgraphUrl: string,
  minSeason = BASE_AUTO_CONVERT_START_SEASON,
): Promise<bigint[]> {
  try {
    const blocks: bigint[] = [];
    let cursorSeason = minSeason;

    for (let page = 0; page < MAX_CURSOR_PAGES; page++) {
      const res = await request<{ seasons?: Array<{ season: number; sunriseBlock: string }> }>(
        subgraphUrl,
        SUNRISE_BLOCKS_CURSOR_QUERY,
        {
          first: PAGE_SIZE,
          minSeason: cursorSeason,
        },
      );
      const batch = res.seasons ?? [];
      for (const s of batch) {
        const bn = toBigInt(s.sunriseBlock);
        if (bn > 0n) blocks.push(bn);
      }
      if (batch.length < PAGE_SIZE) break;
      const lastSeason = Number(batch[batch.length - 1]?.season ?? 0);
      if (lastSeason < cursorSeason) break;
      cursorSeason = lastSeason + 1;
    }

    return blocks;
  } catch {
    return [];
  }
}
