import {
  type SwapFeesSubgraphPayload,
  computeFeeBurn24hBoundaryHourStart,
  computeFeeBurnHourlyBoundary,
  decodeSwapFeesSubgraphPayload,
  fetchSwapFeesBurnedFromSubgraph,
  resetSwapFeesSubgraphStateForTests,
} from "@/state/swapFeesSubgraph";
import { summarizeSwapFeesBurned } from "@/state/useSwapFeesBurned";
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

describe("Swap Fees Burned subgraph decoding and fallback", () => {
  afterEach(() => {
    mockedRequest.mockReset();
    resetSwapFeesSubgraphStateForTests();
  });

  it("preserves exact rolling 1D boundary burns while reconciling daily + hourly snapshots to Well totals", () => {
    // 2026-12-14T12:30:00Z
    const nowSec = Date.UTC(2026, 11, 14, 12, 30, 0) / 1000;
    const hourlyBoundary = computeFeeBurnHourlyBoundary(nowSec); // 2026-12-13T00:00:00Z
    const boundaryHourStart = computeFeeBurn24hBoundaryHourStart(nowSec); // 2026-12-13T12:00:00Z
    const wellA = "0x3e1133ac082716ddc3114bbefeed8b1731ea9cb1";
    const wellB = "0x3e111115a82df6190e36adf0d552880663a4dbf1";

    const payload: SwapFeesSubgraphPayload = {
      _meta: { block: { number: 70417188, hash: `0x${"cd".repeat(32)}` } },
      pintoFeeBurnWellTotals: [
        {
          well: { id: wellA },
          cumulativeBurned: "62000000",
          burnCount: 7,
          lastUpdatedBlock: "70417188",
          lastUpdatedTimestamp: String(nowSec - 600),
        },
        {
          well: { id: wellB },
          cumulativeBurned: "20000000",
          burnCount: 2,
          lastUpdatedBlock: "70417188",
          lastUpdatedTimestamp: String(nowSec - 1200),
        },
      ],
      pintoFeeBurnDailySnapshots: [
        {
          id: `${wellA}-20799`,
          well: { id: wellA },
          timestamp: String(hourlyBoundary - 86_400), // 2026-12-12T00:00:00Z
          deltaBurned: "30000000",
          burnCount: 3,
        },
      ],
      pintoFeeBurnHourlySnapshots: [
        {
          id: `${wellA}-499235`,
          well: { id: wellA },
          timestamp: String(Date.UTC(2026, 11, 14, 11, 0, 0) / 1000), // hour-aligned
          deltaBurned: "15000000",
          burnCount: 2,
        },
        {
          id: `${wellB}-499236`,
          well: { id: wellB },
          timestamp: String(Date.UTC(2026, 11, 14, 12, 0, 0) / 1000), // hour-aligned
          deltaBurned: "20000000",
          burnCount: 2,
        },
      ],
      // Exact records inside the 1D boundary hour [12:00, 13:00) on 2026-12-13:
      // 12:15 is OUTSIDE past 24h; 12:45 is INSIDE past 24h.
      pintoFeeBurnBoundaryRecords: [
        {
          id: "0x1-1",
          well: { id: wellA },
          amount: "7000000",
          blockNumber: "70010000",
          timestamp: String(boundaryHourStart + 15 * 60),
        },
        {
          id: "0x2-2",
          well: { id: wellA },
          amount: "10000000",
          blockNumber: "70019000",
          timestamp: String(boundaryHourStart + 45 * 60),
        },
      ],
    };

    const decoded = decodeSwapFeesSubgraphPayload(payload);
    expect(decoded.reconciled).toBe(true);
    expect(decoded.indexedBlock).toBe(70_417_188n);
    expect(decoded.indexedBlockHash).toBe(`0x${"cd".repeat(32)}`);

    const allSummary = summarizeSwapFeesBurned(decoded.events, nowSec, "ALL");
    expect(allSummary.totalPinto).toBe(82_000_000n);
    expect(allSummary.eventCount).toBe(9);
    expect(allSummary.byWell[wellA]).toEqual({ amount: 62_000_000n, count: 7 });
    expect(allSummary.byWell[wellB]).toEqual({ amount: 20_000_000n, count: 2 });
    expect(allSummary.buckets.reduce((acc, b) => acc + b.count, 0)).toBe(9);

    // 1D includes the 12:45 boundary burn (10M) + 15M + 20M = 45M, and excludes the 12:15 burn (7M).
    const daySummary = summarizeSwapFeesBurned(decoded.events, nowSec, "1D");
    expect(daySummary.totalPinto).toBe(45_000_000n);
    expect(daySummary.eventCount).toBe(5);
    expect(daySummary.buckets.reduce((acc, b) => acc + b.count, 0)).toBe(5);
  });

  it("marks payload unreconciled when snapshots disagree with pintoFeeBurnWellTotals", () => {
    const wellA = "0x3e1133ac082716ddc3114bbefeed8b1731ea9cb1";
    const decoded = decodeSwapFeesSubgraphPayload({
      _meta: { block: { number: 70417188 } },
      pintoFeeBurnWellTotals: [
        {
          well: { id: wellA },
          cumulativeBurned: "99999999",
          burnCount: 5,
          lastUpdatedBlock: "70417188",
          lastUpdatedTimestamp: "1797250000",
        },
      ],
      pintoFeeBurnDailySnapshots: [],
      pintoFeeBurnHourlySnapshots: [],
      pintoFeeBurnBoundaryRecords: [],
    });
    expect(decoded.reconciled).toBe(false);
  });

  it("caches a cooldown only on schema-missing GraphQL errors, not transient HTTP 503", async () => {
    const http503 = new ClientError(
      { status: 503, error: "Service Unavailable" },
      { query: "{ pintoFeeBurnWellTotals { well { id } } }" },
    );
    mockedRequest.mockRejectedValueOnce(http503).mockRejectedValueOnce(http503);
    expect(await fetchSwapFeesBurnedFromSubgraph("https://graph.pinto.money/exchange", 1_797_250_000)).toBeNull();
    expect(await fetchSwapFeesBurnedFromSubgraph("https://graph.pinto.money/exchange", 1_797_250_000)).toBeNull();
    expect(mockedRequest).toHaveBeenCalledTimes(2);

    const schemaErr = new ClientError(
      { status: 200, errors: [{ message: "Type `Query` has no field `pintoFeeBurnWellTotals`" }] as never },
      { query: "{ pintoFeeBurnWellTotals { well { id } } }" },
    );
    mockedRequest.mockRejectedValueOnce(schemaErr);
    expect(await fetchSwapFeesBurnedFromSubgraph("https://graph.pinto.money/exchange", 1_797_250_000)).toBeNull();
    expect(await fetchSwapFeesBurnedFromSubgraph("https://graph.pinto.money/exchange", 1_797_250_000)).toBeNull();
    expect(mockedRequest).toHaveBeenCalledTimes(3);
  });
});
