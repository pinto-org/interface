import {
  type AutoConvertSubgraphPayload,
  BASE_AUTO_CONVERT_START_SEASON,
  decodeAutoConvertSubgraphRecords,
  fetchAutoConvertSubgraphHistory,
  fetchAutoConvertSubgraphRecentHistory,
  isGraphQLSchemaMissingError,
  resetAutoConvertSubgraphStateForTests,
} from "@/state/autoConvertSubgraph";
import { reduceAutoConvertHistoryEntries, verifyCanonicalSubgraphBlock } from "@/state/useAutoConvertData";
import request, { ClientError } from "graphql-request";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("graphql-request", async (importOriginal) => {
  const actual = await importOriginal<typeof import("graphql-request")>();
  return {
    ...actual,
    default: vi.fn(),
  };
});

const mockedRequest = vi.mocked(request);

describe("AutoConvert subgraph decoding and fallback", () => {
  afterEach(() => {
    mockedRequest.mockReset();
    resetAutoConvertSubgraphStateForTests();
  });

  it("maps subgraph AutoConvert records into full multi-season Chill Factor & conversion history and deduplicates Well valueUsd", () => {
    const payload: AutoConvertSubgraphPayload = {
      _meta: { block: { number: 70404524, hash: `0x${"ab".repeat(32)}` } },
      autoConvertFlowStateRecords: [
        {
          id: "0xaaa1-10",
          transactionHash: "0xaaa1",
          logIndex: "10",
          blockNumber: "70008429",
          programId: "1",
          season: "18077",
          phase: "0",
          state_requiredChillFactor: "288",
          state_chillFactor: "1",
          state_qualified: false,
          state_measurementValid: true,
          state_outflowPaused: false,
          state_observationProcessed: true,
          state_status: "0",
          state_observationAllowanceUsd: "100000000",
          state_adverseUsd: "5000000",
          state_openingValid: false,
          state_pintoPriceUsd: "0",
          state_openingAllowanceUsd: "0",
        },
        {
          id: "0xaaa1-12",
          transactionHash: "0xaaa1",
          logIndex: "12",
          blockNumber: "70008429",
          programId: "1",
          season: "18077",
          phase: "1",
          state_requiredChillFactor: "288",
          state_chillFactor: "1",
          state_qualified: false,
          state_measurementValid: false,
          state_outflowPaused: false,
          state_observationProcessed: false,
          state_status: "0",
          state_observationAllowanceUsd: "0",
          state_adverseUsd: "0",
          state_openingValid: true,
          state_pintoPriceUsd: "15500",
          state_openingAllowanceUsd: "100000000",
        },
        {
          id: "0xbbb2-20",
          transactionHash: "0xbbb2",
          logIndex: "20",
          blockNumber: "70026444",
          programId: "1",
          season: "18078",
          phase: "0",
          state_requiredChillFactor: "288",
          state_chillFactor: "2",
          state_qualified: true,
          state_measurementValid: true,
          state_outflowPaused: false,
          state_observationProcessed: true,
          state_status: "5",
          state_observationAllowanceUsd: "120000000",
          state_adverseUsd: "1000000",
          state_openingValid: false,
          state_pintoPriceUsd: "0",
          state_openingAllowanceUsd: "0",
        },
      ],
      autoConvertBatchRecords: [
        {
          id: "0xbbb2-25",
          transactionHash: "0xbbb2",
          logIndex: "25",
          blockNumber: "70026444",
          programId: "1",
          observationSeason: "18078",
          wellCount: "1",
          bdvConverted: "500000000",
          details_targetPriceWad: "16000000000000000",
          details_marketTargetWad: "16000000000000000",
          details_inventoryLimited: false,
        },
      ],
      autoConvertWellRecords: [
        {
          id: "0xbbb2-24",
          transactionHash: "0xbbb2",
          logIndex: "24",
          blockNumber: "70026444",
          programId: "1",
          observationSeason: "18078",
          bdvConverted: "500000000",
          plan_currentPriceWad: "15000000000000000",
          plan_postPriceWad: "15300000000000000",
          plan_valueUsd: "7500000",
        },
      ],
      autoConvertDecisionRecords: [
        {
          id: "0xbbb2-26",
          transactionHash: "0xbbb2",
          logIndex: "26",
          blockNumber: "70026444",
          programId: "1",
          season: "18078",
          outcome: "3",
          reason: "0",
          gasUsed: "450000",
        },
      ],
    };

    const entries = decodeAutoConvertSubgraphRecords(payload);
    // Duplicate the non-idempotent AutoConvertWell entry to verify deduplication prevents doubling valueUsd.
    const wellEntry = entries.find((e) => e.eventName === "AutoConvertWell");
    expect(wellEntry).toBeDefined();
    const reduced = reduceAutoConvertHistoryEntries(wellEntry ? [...entries, wellEntry] : entries);

    expect(reduced.rows).toHaveLength(2);
    const s18078 = reduced.rows[0];
    const s18077 = reduced.rows[1];

    expect(s18077.season).toBe(18077);
    expect(s18077.chillFactor).toBe(1n);
    expect(s18077.requiredChillFactor).toBe(288n);
    expect(s18077.pintoPriceUsd).toBe(15_500n);
    expect(s18077.adverseUsd).toBe(5_000_000n);
    expect(s18077.allowanceUsd).toBe(100_000_000n);

    expect(s18078.season).toBe(18078);
    expect(s18078.chillFactor).toBe(2n);
    expect(s18078.qualified).toBe(true);
    expect(s18078.bdvConverted).toBe(500_000_000n);
    expect(s18078.cumulativeBdvConverted).toBe(500_000_000n);
    expect(s18078.valueUsd).toBe(7_500_000n);
    expect(s18078.priceDeltaPct).toBeCloseTo(2, 4);
    expect(reduced.latestFlowTransition).toEqual({ cycleId: 1, season: 18078, status: 5 });
    expect(reduced.latestDecision).toEqual({ cycleId: 1, season: 18078, outcome: 3, reason: 0 });
  });

  it("caches a cooldown on actual schema-missing GraphQL errors", async () => {
    const schemaErr = new ClientError(
      {
        status: 200,
        errors: [{ message: "Type `Query` has no field `autoConvertFlowStateRecords`" }] as never,
      },
      { query: "{ autoConvertFlowStateRecords { id } }" },
    );
    mockedRequest.mockRejectedValueOnce(schemaErr);

    const first = await fetchAutoConvertSubgraphHistory("https://graph.pinto.money/pintostalk");
    const second = await fetchAutoConvertSubgraphHistory("https://graph.pinto.money/pintostalk");

    expect(isGraphQLSchemaMissingError(schemaErr)).toBe(true);
    expect(first).toBeNull();
    expect(second).toBeNull();
    expect(mockedRequest).toHaveBeenCalledTimes(1);
  });

  it("does NOT trigger the unsupported-schema cooldown on transient HTTP 503 errors", async () => {
    const http503 = new ClientError(
      { status: 503, error: "Service Unavailable" },
      { query: "{ autoConvertFlowStateRecords(first: 1) { id } }" },
    );
    mockedRequest.mockRejectedValueOnce(http503).mockRejectedValueOnce(http503);

    expect(isGraphQLSchemaMissingError(http503)).toBe(false);
    expect(await fetchAutoConvertSubgraphHistory("https://graph.pinto.money/pintostalk")).toBeNull();
    expect(await fetchAutoConvertSubgraphHistory("https://graph.pinto.money/pintostalk")).toBeNull();
    expect(mockedRequest).toHaveBeenCalledTimes(2);
  });

  it("rejects subgraph responses still syncing below BASE_AUTO_CONVERT_UPGRADE_BLOCK", async () => {
    mockedRequest.mockResolvedValueOnce({
      _meta: { block: { number: 69_000_000, hash: `0x${"11".repeat(32)}` } },
      autoConvertFlowStateRecords: [],
    });

    const result = await fetchAutoConvertSubgraphHistory("https://graph.pinto.money/pintostalk");
    expect(result).toBeNull();
  });

  it("fetches all-time history in a single combined request when all tables are under page size", async () => {
    mockedRequest.mockResolvedValueOnce({
      _meta: { block: { number: 76_900_000, hash: `0x${"22".repeat(32)}` } },
      autoConvertFlowStateRecords: [
        {
          id: "0xaaa1-10",
          transactionHash: "0xaaa1",
          logIndex: "10",
          blockNumber: "76899000",
          programId: "1",
          season: "18450",
          phase: "0",
          state_requiredChillFactor: "288",
          state_chillFactor: "288",
          state_qualified: true,
          state_measurementValid: true,
          state_outflowPaused: false,
          state_observationProcessed: true,
          state_status: "5",
          state_observationAllowanceUsd: "100000000",
          state_adverseUsd: "0",
          state_openingValid: false,
          state_pintoPriceUsd: "0",
          state_openingAllowanceUsd: "0",
        },
      ],
      autoConvertBatchRecords: [],
      autoConvertWellRecords: [],
      autoConvertDecisionRecords: [],
      autoConvertActivatedRecords: [],
      autoConvertScheduleStartedRecords: [],
      autoConvertScheduleResetRecords: [],
      autoConvertResetPauseStartedRecords: [],
      autoConvertResetPauseClearedByCompletionRecords: [],
      autoConvertResetPauseExpiredRecords: [],
      autoConvertPauseChangedRecords: [],
      autoConvertEndedRecords: [],
    });

    const result = await fetchAutoConvertSubgraphHistory("https://graph.pinto.money/pintostalk");
    expect(result).not.toBeNull();
    expect(result?.truncated).toBe(false);
    expect(result?.entries).toHaveLength(1);
    expect(mockedRequest).toHaveBeenCalledTimes(1);
  });

  it("only paginates overflowing tables pinned to the initial _meta block", async () => {
    const fullPage = Array.from({ length: 1000 }, (_, i) => ({
      id: `id-${String(i).padStart(4, "0")}`,
      transactionHash: "0xaaa1",
      logIndex: String(i),
      blockNumber: "76899000",
      programId: "1",
      observationSeason: "18450",
      bdvConverted: "1000000",
      plan_currentPriceWad: "15000000000000000",
      plan_postPriceWad: "15100000000000000",
      plan_valueUsd: "15000",
    }));

    mockedRequest
      .mockResolvedValueOnce({
        _meta: { block: { number: 76_900_000, hash: `0x${"33".repeat(32)}` } },
        autoConvertFlowStateRecords: [],
        autoConvertBatchRecords: [],
        autoConvertWellRecords: fullPage,
        autoConvertDecisionRecords: [],
        autoConvertActivatedRecords: [],
        autoConvertScheduleStartedRecords: [],
        autoConvertScheduleResetRecords: [],
        autoConvertResetPauseStartedRecords: [],
        autoConvertResetPauseClearedByCompletionRecords: [],
        autoConvertResetPauseExpiredRecords: [],
        autoConvertPauseChangedRecords: [],
        autoConvertEndedRecords: [],
      })
      .mockResolvedValueOnce({
        items: [
          {
            id: "id-1000",
            transactionHash: "0xaaa2",
            logIndex: "1000",
            blockNumber: "76899500",
            programId: "1",
            observationSeason: "18451",
            bdvConverted: "2000000",
            plan_currentPriceWad: "15100000000000000",
            plan_postPriceWad: "15200000000000000",
            plan_valueUsd: "30000",
          },
        ],
      });

    const result = await fetchAutoConvertSubgraphHistory("https://graph.pinto.money/pintostalk");
    expect(result).not.toBeNull();
    expect(result?.truncated).toBe(false);
    expect(result?.entries).toHaveLength(1001);
    expect(mockedRequest).toHaveBeenCalledTimes(2);
    expect(mockedRequest.mock.calls[1]?.[2]).toEqual({
      blockNumber: 76_900_000,
      first: 1000,
      lastId: "id-0999",
    });
  });

  it("fetches recent AutoConvert season history in one query and clamps minSeason to BASE_AUTO_CONVERT_START_SEASON", async () => {
    mockedRequest.mockResolvedValueOnce({
      _meta: { block: { number: 76_900_000, hash: `0x${"44".repeat(32)}` } },
      autoConvertFlowStateRecords: [],
      autoConvertBatchRecords: [
        {
          id: "0xbbb2-25",
          transactionHash: "0xbbb2",
          logIndex: "25",
          blockNumber: "76899000",
          programId: "1",
          observationSeason: "18450",
          wellCount: "3",
          bdvConverted: "500000000",
          details_targetPriceWad: "16000000000000000",
          details_marketTargetWad: "16000000000000000",
          details_inventoryLimited: false,
        },
      ],
      autoConvertWellRecords: [],
      autoConvertDecisionRecords: [
        {
          id: "0xbbb2-26",
          transactionHash: "0xbbb2",
          logIndex: "26",
          blockNumber: "76899000",
          programId: "1",
          season: "18450",
          outcome: "3",
          reason: "0",
          gasUsed: "450000",
        },
      ],
    });

    const result = await fetchAutoConvertSubgraphRecentHistory("https://graph.pinto.money/pintostalk", 17000);
    expect(result).not.toBeNull();
    expect(result?.truncated).toBe(false);
    expect(result?.entries).toHaveLength(2);
    expect(mockedRequest).toHaveBeenCalledTimes(1);
    expect(mockedRequest.mock.calls[0]?.[2]).toEqual({
      first: 1000,
      minSeason: String(BASE_AUTO_CONVERT_START_SEASON),
    });
  });

  it("applies the unsupported-schema cooldown scoped to recent queries without disabling all-time queries", async () => {
    const schemaErr = new ClientError(
      {
        status: 200,
        errors: [{ message: "Type `Query` has no field `autoConvertBatchRecords`" }] as never,
      },
      { query: "{ autoConvertBatchRecords { id } }" },
    );
    mockedRequest.mockRejectedValueOnce(schemaErr).mockResolvedValueOnce({
      _meta: { block: { number: 76_900_000, hash: `0x${"55".repeat(32)}` } },
      autoConvertFlowStateRecords: [],
      autoConvertBatchRecords: [],
      autoConvertWellRecords: [],
      autoConvertDecisionRecords: [],
      autoConvertActivatedRecords: [],
      autoConvertScheduleStartedRecords: [],
      autoConvertScheduleResetRecords: [],
      autoConvertResetPauseStartedRecords: [],
      autoConvertResetPauseClearedByCompletionRecords: [],
      autoConvertResetPauseExpiredRecords: [],
      autoConvertPauseChangedRecords: [],
      autoConvertEndedRecords: [],
    });

    expect(await fetchAutoConvertSubgraphRecentHistory("https://graph.pinto.money/pintostalk", 18400)).toBeNull();
    // Second recent call hits recent cooldown without a network call
    expect(await fetchAutoConvertSubgraphRecentHistory("https://graph.pinto.money/pintostalk", 18400)).toBeNull();
    // All-time query uses a separate cooldown scope and still runs
    const full = await fetchAutoConvertSubgraphHistory("https://graph.pinto.money/pintostalk");
    expect(full).not.toBeNull();
    expect(mockedRequest).toHaveBeenCalledTimes(2);
  });

  it("rejects incomplete payloads missing requested collections instead of returning truncated: false", async () => {
    mockedRequest.mockResolvedValueOnce({
      _meta: { block: { number: 76_900_000, hash: `0x${"66".repeat(32)}` } },
      autoConvertFlowStateRecords: [],
      // Missing autoConvertBatchRecords, autoConvertWellRecords, autoConvertDecisionRecords
    });

    const result = await fetchAutoConvertSubgraphRecentHistory("https://graph.pinto.money/pintostalk", 18400);
    expect(result).toBeNull();
  });

  it("paginates simultaneous overflowing recent tables with both blockNumber and minSeason and catches non-progressing cursors", async () => {
    const makePage = (prefix: string, seasonField: "season" | "observationSeason") =>
      Array.from({ length: 1000 }, (_, i) => ({
        id: `${prefix}-${String(i).padStart(4, "0")}`,
        transactionHash: "0xaaa1",
        logIndex: String(i),
        blockNumber: "76899000",
        programId: "1",
        [seasonField]: "18450",
        bdvConverted: "1000000",
        plan_currentPriceWad: "15000000000000000",
        plan_postPriceWad: "15100000000000000",
        plan_valueUsd: "15000",
        outcome: "3",
        reason: "0",
        gasUsed: "100000",
      }));

    mockedRequest
      .mockResolvedValueOnce({
        _meta: { block: { number: 76_900_000, hash: `0x${"77".repeat(32)}` } },
        autoConvertFlowStateRecords: [],
        autoConvertBatchRecords: [],
        autoConvertWellRecords: makePage("well", "observationSeason"),
        autoConvertDecisionRecords: makePage("dec", "season"),
      })
      // Well cursor returns 1 final item
      .mockResolvedValueOnce({
        items: [
          {
            id: "well-1000",
            transactionHash: "0xaaa2",
            logIndex: "1000",
            blockNumber: "76899500",
            programId: "1",
            observationSeason: "18451",
            bdvConverted: "2000000",
            plan_currentPriceWad: "15100000000000000",
            plan_postPriceWad: "15200000000000000",
            plan_valueUsd: "30000",
          },
        ],
      })
      // Decision cursor returns missing `items` array -> marks truncated: true
      .mockResolvedValueOnce({});

    const result = await fetchAutoConvertSubgraphRecentHistory("https://graph.pinto.money/pintostalk", 18400);
    expect(result).not.toBeNull();
    expect(result?.truncated).toBe(true);
    expect(mockedRequest).toHaveBeenCalledTimes(3);
    expect(mockedRequest.mock.calls[1]?.[2]).toEqual({
      blockNumber: 76_900_000,
      minSeason: "18400",
      first: 1000,
      lastId: "well-0999",
    });
    expect(mockedRequest.mock.calls[2]?.[2]).toEqual({
      blockNumber: 76_900_000,
      minSeason: "18400",
      first: 1000,
      lastId: "dec-0999",
    });
  });

  it("rethrows transient HTTP errors when throwOnTransientError is enabled while still returning null on schema errors", async () => {
    const http503 = new ClientError(
      { status: 503, error: "Service Unavailable" },
      { query: "{ autoConvertFlowStateRecords { id } }" },
    );
    const schemaErr = new ClientError(
      { status: 200, errors: [{ message: "Type `Query` has no field `autoConvertFlowStateRecords`" }] as never },
      { query: "{ autoConvertFlowStateRecords { id } }" },
    );
    mockedRequest.mockRejectedValueOnce(http503).mockRejectedValueOnce(schemaErr);

    await expect(
      fetchAutoConvertSubgraphRecentHistory("https://graph.pinto.money/pintostalk", 18400, {
        throwOnTransientError: true,
      }),
    ).rejects.toThrow();

    expect(
      await fetchAutoConvertSubgraphRecentHistory("https://graph.pinto.money/pintostalk", 18400, {
        throwOnTransientError: true,
      }),
    ).toBeNull();
  });

  it("rejects missing canonical block hashes in verifyCanonicalSubgraphBlock", async () => {
    const validHash = `0x${"aa".repeat(32)}` as const;
    const latestBlock = { number: 76_900_000n, hash: validHash };

    expect(await verifyCanonicalSubgraphBlock({} as never, 76_900_000n, null, latestBlock)).toBe(false);
    expect(await verifyCanonicalSubgraphBlock({} as never, 76_900_000n, validHash, latestBlock)).toBe(true);
    expect(
      await verifyCanonicalSubgraphBlock({} as never, 76_900_000n, `0x${"bb".repeat(32)}` as const, latestBlock),
    ).toBe(false);
  });
});
