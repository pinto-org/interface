import {
  type AutoConvertSubgraphPayload,
  decodeAutoConvertSubgraphRecords,
  fetchAutoConvertSubgraphHistory,
  isGraphQLSchemaMissingError,
  resetAutoConvertSubgraphStateForTests,
} from "@/state/autoConvertSubgraph";
import { reduceAutoConvertHistoryEntries } from "@/state/useAutoConvertData";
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
});
