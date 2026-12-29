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

interface EntitySpec {
  key: keyof Omit<AutoConvertSubgraphPayload, "_meta">;
  selection: string;
  recentSeasonField?: "season" | "observationSeason";
}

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

function buildRecentEntityCursorQuery(
  fieldName: string,
  seasonField: "season" | "observationSeason",
  selection: string,
): string {
  return gql`
    query AutoConvertRecentCursorPage($blockNumber: Int!, $first: Int!, $minSeason: BigInt!, $lastId: ID!) {
      items: ${fieldName}(
        block: { number: $blockNumber }
        first: $first
        where: { ${seasonField}_gte: $minSeason, id_gt: $lastId }
        orderBy: id
        orderDirection: asc
      ) {
        id
        ${selection}
      }
    }
  `;
}

const ENTITY_SPECS: EntitySpec[] = [
  {
    key: "autoConvertFlowStateRecords",
    recentSeasonField: "season",
    selection: `transactionHash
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
  },
  {
    key: "autoConvertBatchRecords",
    recentSeasonField: "observationSeason",
    selection: `transactionHash
       logIndex
       blockNumber
       programId
       observationSeason
       wellCount
       bdvConverted
       details_targetPriceWad
       details_marketTargetWad
       details_inventoryLimited`,
  },
  {
    key: "autoConvertWellRecords",
    recentSeasonField: "observationSeason",
    selection: `transactionHash
       logIndex
       blockNumber
       programId
       observationSeason
       bdvConverted
       plan_currentPriceWad
       plan_postPriceWad
       plan_valueUsd`,
  },
  {
    key: "autoConvertDecisionRecords",
    recentSeasonField: "season",
    selection: `transactionHash
       logIndex
       blockNumber
       programId
       season
       outcome
       reason
       gasUsed`,
  },
  {
    key: "autoConvertActivatedRecords",
    selection: `transactionHash logIndex blockNumber programId activationSeason`,
  },
  {
    key: "autoConvertScheduleStartedRecords",
    selection: `transactionHash logIndex blockNumber programId season`,
  },
  {
    key: "autoConvertScheduleResetRecords",
    selection: `transactionHash logIndex blockNumber programId season`,
  },
  {
    key: "autoConvertResetPauseStartedRecords",
    selection: `transactionHash logIndex blockNumber programId season pauseUntilSeason`,
  },
  {
    key: "autoConvertResetPauseClearedByCompletionRecords",
    selection: `transactionHash logIndex blockNumber programId pauseUntilSeason`,
  },
  {
    key: "autoConvertResetPauseExpiredRecords",
    selection: `transactionHash logIndex blockNumber programId pauseUntilSeason`,
  },
  {
    key: "autoConvertPauseChangedRecords",
    selection: `transactionHash logIndex blockNumber programId paused`,
  },
  {
    key: "autoConvertEndedRecords",
    selection: `transactionHash logIndex blockNumber programId`,
  },
];

const ENTITY_QUERIES = ENTITY_SPECS.map((spec) => ({
  key: spec.key,
  query: buildEntityCursorQuery(spec.key, spec.selection),
}));

const RECENT_ENTITY_SPECS = ENTITY_SPECS.filter(
  (spec): spec is EntitySpec & { recentSeasonField: "season" | "observationSeason" } =>
    spec.recentSeasonField !== undefined,
);

const RECENT_ENTITY_QUERIES = RECENT_ENTITY_SPECS.map((spec) => ({
  key: spec.key,
  query: buildRecentEntityCursorQuery(spec.key, spec.recentSeasonField, spec.selection),
}));

const AUTO_CONVERT_INITIAL_HISTORY_QUERY = gql`
  query AutoConvertInitialHistory($first: Int!) {
    _meta {
      block {
        number
        hash
      }
    }
    ${ENTITY_SPECS.map(
      (spec) => `
    ${spec.key}(first: $first, orderBy: id, orderDirection: asc) {
      id
      ${spec.selection}
    }`,
    ).join("\n")}
  }
`;

const AUTO_CONVERT_RECENT_HISTORY_QUERY = gql`
  query AutoConvertRecentHistory($first: Int!, $minSeason: BigInt!) {
    _meta {
      block {
        number
        hash
      }
    }
    ${RECENT_ENTITY_SPECS.map(
      (spec) => `
    ${spec.key}(
      first: $first
      where: { ${spec.recentSeasonField}_gte: $minSeason }
      orderBy: id
      orderDirection: asc
    ) {
      id
      ${spec.selection}
    }`,
    ).join("\n")}
  }
`;

const SUNRISE_BLOCKS_CURSOR_QUERY = gql`
  query AutoConvertSunriseBlocksCursor($first: Int!, $minSeason: Int!) {
    seasons(first: $first, where: { season_gte: $minSeason }, orderBy: season, orderDirection: asc) {
      season
      sunriseBlock
    }
  }
`;

type SubgraphCooldownScope = "full" | "recent";

const unsupportedUntilByScopeAndUrl = new Map<string, number>();

function getCooldownKey(scope: SubgraphCooldownScope, subgraphUrl: string): string {
  return `${scope}:${subgraphUrl}`;
}

export function isAutoConvertSubgraphUnsupported(
  subgraphUrl: string | undefined,
  scope: SubgraphCooldownScope,
): boolean {
  if (!subgraphUrl) return false;
  const unsupportedUntil = unsupportedUntilByScopeAndUrl.get(getCooldownKey(scope, subgraphUrl));
  return unsupportedUntil !== undefined && Date.now() < unsupportedUntil;
}

export function resetAutoConvertSubgraphStateForTests() {
  unsupportedUntilByScopeAndUrl.clear();
}

function executeSubgraphRequest<T>(
  subgraphUrl: string,
  document: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  if (signal) {
    return request<T>({ url: subgraphUrl, document, variables, signal });
  }
  return request<T>(subgraphUrl, document, variables);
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

async function fetchRemainingByIdCursor<T extends { id: string }>(
  subgraphUrl: string,
  query: string,
  initialItems: T[],
  baseVariables: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<{ items: T[]; truncated: boolean }> {
  if (initialItems.length < PAGE_SIZE) {
    return { items: initialItems, truncated: false };
  }

  const items = [...initialItems];
  let lastId = items[items.length - 1]?.id ?? "";
  if (!lastId) {
    return { items, truncated: true };
  }

  for (let page = 1; page < MAX_CURSOR_PAGES; page++) {
    const res = await executeSubgraphRequest<{ items?: T[] }>(
      subgraphUrl,
      query,
      {
        ...baseVariables,
        first: PAGE_SIZE,
        lastId,
      },
      signal,
    );
    if (!Array.isArray(res.items)) {
      return { items, truncated: true };
    }
    const batch = res.items;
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
      return { items, truncated: true };
    }
  }

  return { items, truncated: true };
}

function finalizeSubgraphHistoryResult(
  payload: AutoConvertSubgraphPayload,
  indexedBlock: bigint,
  indexedBlockHash: `0x${string}` | null,
  truncated: boolean,
): AutoConvertSubgraphHistoryResult {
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
}

export async function fetchAutoConvertSubgraphHistory(
  subgraphUrl: string,
  options?: { signal?: AbortSignal },
): Promise<AutoConvertSubgraphHistoryResult | null> {
  if (isAutoConvertSubgraphUnsupported(subgraphUrl, "full")) {
    return null;
  }

  try {
    // Fetch _meta + page 1 of all 12 entity tables in a single consistent GraphQL snapshot request.
    const initial = await executeSubgraphRequest<AutoConvertSubgraphPayload>(
      subgraphUrl,
      AUTO_CONVERT_INITIAL_HISTORY_QUERY,
      { first: PAGE_SIZE },
      options?.signal,
    );

    if (!Array.isArray(initial.autoConvertFlowStateRecords)) {
      unsupportedUntilByScopeAndUrl.set(getCooldownKey("full", subgraphUrl), Date.now() + UNSUPPORTED_COOLDOWN_MS);
      return null;
    }

    const indexedBlock = toBigInt(initial._meta?.block?.number);
    const indexedBlockHash = normalizeHexHash(initial._meta?.block?.hash);
    if (indexedBlock < BASE_AUTO_CONVERT_UPGRADE_BLOCK || indexedBlock > BigInt(Number.MAX_SAFE_INTEGER)) {
      return null;
    }

    const pinnedBlockNumber = Number(indexedBlock);
    const payload: AutoConvertSubgraphPayload = { _meta: initial._meta };
    let truncated = false;

    // Validate every requested collection is present and only paginate tables that hit PAGE_SIZE.
    const overflowing: Array<{
      key: keyof Omit<AutoConvertSubgraphPayload, "_meta">;
      query: string;
      initialItems: SubgraphBaseRecord[];
    }> = [];

    for (const { key, query } of ENTITY_QUERIES) {
      const raw = (initial as Record<string, unknown>)[key];
      if (!Array.isArray(raw)) {
        return null;
      }
      const initialItems = raw as SubgraphBaseRecord[];
      if (initialItems.length >= PAGE_SIZE) {
        overflowing.push({ key, query, initialItems });
      } else {
        (payload as Record<string, unknown>)[key] = initialItems;
      }
    }

    if (overflowing.length > 0) {
      const results = await Promise.all(
        overflowing.map(async ({ key, query, initialItems }) => {
          const res = await fetchRemainingByIdCursor<SubgraphBaseRecord>(
            subgraphUrl,
            query,
            initialItems,
            { blockNumber: pinnedBlockNumber },
            options?.signal,
          );
          return { key, ...res };
        }),
      );

      for (const res of results) {
        (payload as Record<string, unknown>)[res.key] = res.items;
        if (res.truncated) truncated = true;
      }
    }

    return finalizeSubgraphHistoryResult(payload, indexedBlock, indexedBlockHash, truncated);
  } catch (err) {
    if (isGraphQLSchemaMissingError(err)) {
      unsupportedUntilByScopeAndUrl.set(getCooldownKey("full", subgraphUrl), Date.now() + UNSUPPORTED_COOLDOWN_MS);
    }
    return null;
  }
}

export async function fetchAutoConvertSubgraphRecentHistory(
  subgraphUrl: string,
  minSeason: number,
  options?: { signal?: AbortSignal; throwOnTransientError?: boolean },
): Promise<AutoConvertSubgraphHistoryResult | null> {
  if (isAutoConvertSubgraphUnsupported(subgraphUrl, "recent")) {
    return null;
  }

  const effectiveMinSeason = Math.max(
    BASE_AUTO_CONVERT_START_SEASON,
    Number.isFinite(minSeason) ? Math.floor(minSeason) : BASE_AUTO_CONVERT_START_SEASON,
  );
  const minSeasonVar = String(effectiveMinSeason);

  try {
    // Single lightweight GraphQL query covering only the 4 season-table entities for recent seasons.
    const initial = await executeSubgraphRequest<AutoConvertSubgraphPayload>(
      subgraphUrl,
      AUTO_CONVERT_RECENT_HISTORY_QUERY,
      { first: PAGE_SIZE, minSeason: minSeasonVar },
      options?.signal,
    );

    if (!Array.isArray(initial.autoConvertFlowStateRecords)) {
      unsupportedUntilByScopeAndUrl.set(getCooldownKey("recent", subgraphUrl), Date.now() + UNSUPPORTED_COOLDOWN_MS);
      return null;
    }

    const indexedBlock = toBigInt(initial._meta?.block?.number);
    const indexedBlockHash = normalizeHexHash(initial._meta?.block?.hash);
    if (indexedBlock < BASE_AUTO_CONVERT_UPGRADE_BLOCK || indexedBlock > BigInt(Number.MAX_SAFE_INTEGER)) {
      return null;
    }

    const pinnedBlockNumber = Number(indexedBlock);
    const payload: AutoConvertSubgraphPayload = { _meta: initial._meta };
    let truncated = false;

    const overflowing: Array<{
      key: keyof Omit<AutoConvertSubgraphPayload, "_meta">;
      query: string;
      initialItems: SubgraphBaseRecord[];
    }> = [];

    for (const { key, query } of RECENT_ENTITY_QUERIES) {
      const raw = (initial as Record<string, unknown>)[key];
      if (!Array.isArray(raw)) {
        return null;
      }
      const initialItems = raw as SubgraphBaseRecord[];
      if (initialItems.length >= PAGE_SIZE) {
        overflowing.push({ key, query, initialItems });
      } else {
        (payload as Record<string, unknown>)[key] = initialItems;
      }
    }

    if (overflowing.length > 0) {
      const results = await Promise.all(
        overflowing.map(async ({ key, query, initialItems }) => {
          const res = await fetchRemainingByIdCursor<SubgraphBaseRecord>(
            subgraphUrl,
            query,
            initialItems,
            {
              blockNumber: pinnedBlockNumber,
              minSeason: minSeasonVar,
            },
            options?.signal,
          );
          return { key, ...res };
        }),
      );

      for (const res of results) {
        (payload as Record<string, unknown>)[res.key] = res.items;
        if (res.truncated) truncated = true;
      }
    }

    return finalizeSubgraphHistoryResult(payload, indexedBlock, indexedBlockHash, truncated);
  } catch (err) {
    if (isGraphQLSchemaMissingError(err)) {
      unsupportedUntilByScopeAndUrl.set(getCooldownKey("recent", subgraphUrl), Date.now() + UNSUPPORTED_COOLDOWN_MS);
      return null;
    }
    if (options?.throwOnTransientError) {
      throw err;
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
