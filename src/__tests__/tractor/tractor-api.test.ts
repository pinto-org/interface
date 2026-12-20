import type { UnifiedTractorOrder } from "@/components/Tractor/farmer-orders/TractorFarmerMixedOrders.types";
import { filterUnifiedOrders } from "@/components/Tractor/farmer-orders/TractorFarmerMixedOrders.utils";
import { TIME_TO_BLOCKS } from "@/constants/blocks";
import TractorAPI from "@/lib/Tractor/api/tractor-api";
import { getLookbackBlocks as getConvertUpLookbackBlocks } from "@/state/tractor/useTractorConvertUpOrders";
import { getLookbackBlocks as getExecutionsLookbackBlocks } from "@/state/tractor/useTractorExecutions";
import { getLookbackBlocks as getSowLookbackBlocks } from "@/state/tractor/useTractorSowOrders";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockFlags = vi.hoisted(() => ({ isDev: false }));

vi.mock("@/utils/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/utils/utils")>();
  return {
    ...actual,
    isDev: () => mockFlags.isDev,
  };
});

const LOWERCASE_PUBLISHER = "0xabcdef0123456789abcdef0123456789abcdef01" as const;
const UPPERCASE_PUBLISHER = "0xABCDEF0123456789ABCDEF0123456789ABCDEF01" as const;
const CHECKSUMMED_PUBLISHER = "0xabCDeF0123456789AbcdEf0123456789aBCDEF01" as const;

afterEach(() => {
  mockFlags.isDev = false;
  vi.restoreAllMocks();
});

describe("TractorAPI", () => {
  it("checksums lowercase publisher addresses and preserves lastUpdated/totalRecords on getOrders", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          lastUpdated: 72_567_278,
          totalRecords: 1,
          orders: [
            {
              blueprintHash: "0x1111111111111111111111111111111111111111111111111111111111111111",
              publisher: CHECKSUMMED_PUBLISHER,
              orderType: "SOW",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const res = await TractorAPI.getOrders<"SOW">({
      publisher: LOWERCASE_PUBLISHER,
      orderType: "SOW",
      cancelled: false,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(requestBody.publisher).toBe(CHECKSUMMED_PUBLISHER);
    expect(res.lastUpdated).toBe(72_567_278);
    expect(res.totalRecords).toBe(1);
    expect(res.orders).toHaveLength(1);
  });

  it("queries SOW and CONVERT_UP executions separately, checksums publisher, preserves lastUpdated, and avoids shared array mutation", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.orderType === "SOW") {
        return new Response(
          JSON.stringify({
            lastUpdated: 72_567_278,
            totalRecords: 1,
            executions: [
              {
                id: 1,
                blueprintHash: "0xaaaa",
                nonce: "0",
                executedTxn: "0x1111",
                orderInfo: { orderType: "SOW", publisher: CHECKSUMMED_PUBLISHER },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          lastUpdated: 72_567_270,
          totalRecords: 1,
          executions: [
            {
              id: 2,
              blueprintHash: "0xbbbb",
              nonce: "0",
              executedTxn: "0x2222",
              orderInfo: { orderType: "CONVERT_UP", publisher: CHECKSUMMED_PUBLISHER },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const first = await TractorAPI.getExecutions({ publisher: LOWERCASE_PUBLISHER });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const bodies = fetchMock.mock.calls.map((call) => JSON.parse(String(call[1]?.body)));
    expect(bodies.map((b) => b.orderType).sort()).toEqual(["CONVERT_UP", "SOW"]);
    expect(bodies.every((b) => b.publisher === CHECKSUMMED_PUBLISHER)).toBe(true);
    expect(first.lastUpdated).toBe(72_567_270);
    expect(first.totalRecords).toBe(2);
    expect(first.sowBlueprintV0).toHaveLength(1);
    expect(first.convertUpBlueprintV0).toHaveLength(1);

    // Second call with empty executions must not inherit items from the first call.
    fetchMock.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            lastUpdated: 72_567_300,
            totalRecords: 0,
            executions: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );
    const second = await TractorAPI.getExecutions({ publisher: LOWERCASE_PUBLISHER });
    expect(second.lastUpdated).toBe(72_567_300);
    expect(second.totalRecords).toBe(0);
    expect(second.sowBlueprintV0).toHaveLength(0);
    expect(second.convertUpBlueprintV0).toHaveLength(0);
  });

  it("drops lastUpdated to 0 when executions count does not match totalRecords", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.orderType === "SOW") {
        return new Response(
          JSON.stringify({
            lastUpdated: 72_567_278,
            totalRecords: 3,
            executions: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          lastUpdated: 72_567_278,
          totalRecords: 0,
          executions: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const res = await TractorAPI.getExecutions({ publisher: LOWERCASE_PUBLISHER });
    expect(res).toEqual({
      sowBlueprintV0: [],
      convertUpBlueprintV0: [],
      unknown: [],
      lastUpdated: 0,
      totalRecords: 0,
    });
  });

  it("discards partial execution results when one typed request fails", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.orderType === "SOW") {
        return new Response(
          JSON.stringify({
            lastUpdated: 72_567_278,
            totalRecords: 1,
            executions: [
              {
                id: 10,
                blueprintHash: "0x1",
                nonce: "0",
                executedTxn: "0xsharedtx",
                orderInfo: { orderType: "SOW", publisher: CHECKSUMMED_PUBLISHER },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Service Unavailable", { status: 503 });
    });

    const res = await TractorAPI.getExecutions({ publisher: LOWERCASE_PUBLISHER });
    expect(res).toEqual({
      sowBlueprintV0: [],
      convertUpBlueprintV0: [],
      unknown: [],
      lastUpdated: 0,
      totalRecords: 0,
    });
  });

  it("invalidates executions cursor and discards result when paginated execution pages overlap", async () => {
    const page1Executions = Array.from({ length: 5_000 }, (_, i) => ({
      id: i + 1,
      blueprintHash: "0x1",
      nonce: String(i),
      executedTxn: `0xtx${i}`,
      orderInfo: { orderType: "SOW", publisher: CHECKSUMMED_PUBLISHER },
    }));
    // Overlapping page 2 repeats id: 5000 instead of returning id: 5001
    const overlappingPage2 = [page1Executions[4_999]];
    const sowSkips: number[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.orderType === "CONVERT_UP") {
        return new Response(JSON.stringify({ lastUpdated: 72_567_278, totalRecords: 0, executions: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      const skip = body.skip ?? 0;
      sowSkips.push(skip);
      if (skip === 0) {
        return new Response(
          JSON.stringify({ lastUpdated: 72_567_278, totalRecords: 5_001, executions: page1Executions }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({ lastUpdated: 72_567_278, totalRecords: 5_001, executions: overlappingPage2 }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const res = await TractorAPI.getExecutions({ publisher: LOWERCASE_PUBLISHER });
    expect(sowSkips).toEqual([0, 5_000]);
    expect(res).toEqual({
      sowBlueprintV0: [],
      convertUpBlueprintV0: [],
      unknown: [],
      lastUpdated: 0,
      totalRecords: 0,
    });
  });

  it("preserves page 1, uses row offsets, and retries when pagination snapshot drifts", async () => {
    const page1Orders = Array.from({ length: 5_000 }, (_, i) => ({ blueprintHash: `0xpage1_${i}` }));
    const page2Orders = [{ blueprintHash: "0xpage2_0" }];

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      // Attempt 1: page 1 at cursor 72_567_278, page 2 drifted to 72_567_279
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            lastUpdated: 72_567_278,
            totalRecords: 5_001,
            orders: page1Orders,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            lastUpdated: 72_567_279,
            totalRecords: 5_002,
            orders: page2Orders,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      // Attempt 2: consistent snapshot at cursor 72_567_279
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            lastUpdated: 72_567_279,
            totalRecords: 5_001,
            orders: page1Orders,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            lastUpdated: 72_567_279,
            totalRecords: 5_001,
            orders: page2Orders,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    const res = await TractorAPI.getOrders<"SOW">({ orderType: "SOW" });

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body)).skip).toBe(5_000);
    expect(JSON.parse(String(fetchMock.mock.calls[3][1]?.body)).skip).toBe(5_000);
    expect(res.orders).toHaveLength(5_001);
    expect(res.lastUpdated).toBe(72_567_279);
    expect(res.totalRecords).toBe(5_001);
  });

  it("discards partial orders and resets lastUpdated when paginated order pages overlap", async () => {
    const page1Orders = Array.from({ length: 5_000 }, (_, i) => ({ blueprintHash: `0xorder_${i}` }));
    // Page 2 duplicates the last hash from page 1 instead of returning a 5,001st unique order
    const overlappingPage2 = [page1Orders[4_999]];
    const skips: number[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      const skip = body.skip ?? 0;
      skips.push(skip);
      return new Response(
        JSON.stringify({
          lastUpdated: 72_567_278,
          totalRecords: 5_001,
          orders: skip === 0 ? page1Orders : overlappingPage2,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const res = await TractorAPI.getOrders<"SOW">({ orderType: "SOW" });
    expect(skips).toEqual([0, 5_000]);
    expect(res).toEqual({ lastUpdated: 0, totalRecords: 0, orders: [] });
  });

  it("checksums all-uppercase publisher addresses on getOrders and getExecutions", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/tractor/orders")) {
        return new Response(
          JSON.stringify({
            lastUpdated: 72_567_278,
            totalRecords: 1,
            orders: [{ blueprintHash: "0xabc", publisher: CHECKSUMMED_PUBLISHER, orderType: "SOW" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          lastUpdated: 72_567_278,
          totalRecords: 0,
          executions: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    await TractorAPI.getOrders<"SOW">({ publisher: UPPERCASE_PUBLISHER, orderType: "SOW" });
    await TractorAPI.getExecutions({ publisher: UPPERCASE_PUBLISHER });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (const call of fetchMock.mock.calls) {
      expect(JSON.parse(String(call[1]?.body)).publisher).toBe(CHECKSUMMED_PUBLISHER);
    }
  });

  it("discards partial orders even when lastUpdated is 0", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          lastUpdated: 0,
          totalRecords: 2,
          orders: [{ blueprintHash: "0xpartial", publisher: CHECKSUMMED_PUBLISHER, orderType: "SOW" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const res = await TractorAPI.getOrders<"SOW">({ publisher: LOWERCASE_PUBLISHER, orderType: "SOW" });
    expect(res).toEqual({ lastUpdated: 0, totalRecords: 0, orders: [] });
  });

  it("discards executions if a typed response returns a mismatched orderType or overlapping IDs across types", async () => {
    // Mismatched orderType: CONVERT_UP query returns a SOW execution
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({
          lastUpdated: 72_567_278,
          totalRecords: 1,
          executions: [
            {
              id: body.orderType === "SOW" ? 1 : 2,
              blueprintHash: "0x1",
              nonce: "0",
              executedTxn: "0xtx1",
              orderInfo: { orderType: "SOW", publisher: CHECKSUMMED_PUBLISHER },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const mismatchedRes = await TractorAPI.getExecutions({ publisher: LOWERCASE_PUBLISHER });
    expect(mismatchedRes).toEqual({
      sowBlueprintV0: [],
      convertUpBlueprintV0: [],
      unknown: [],
      lastUpdated: 0,
      totalRecords: 0,
    });

    // Overlapping execution ID across SOW and CONVERT_UP responses
    // Duplicate canonical on-chain identity with different DB IDs inside one typed response
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.orderType === "CONVERT_UP") {
        return new Response(JSON.stringify({ lastUpdated: 72_567_278, totalRecords: 0, executions: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          lastUpdated: 72_567_278,
          totalRecords: 2,
          executions: [
            {
              id: 41,
              blueprintHash: "0x1",
              nonce: "0",
              executedTxn: "0xtx42",
              orderInfo: { orderType: "SOW", publisher: CHECKSUMMED_PUBLISHER },
            },
            {
              id: 42,
              blueprintHash: "0x1",
              nonce: "0",
              executedTxn: "0xtx42",
              orderInfo: { orderType: "SOW", publisher: CHECKSUMMED_PUBLISHER },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const overlappingRes = await TractorAPI.getExecutions({ publisher: LOWERCASE_PUBLISHER });
    expect(overlappingRes).toEqual({
      sowBlueprintV0: [],
      convertUpBlueprintV0: [],
      unknown: [],
      lastUpdated: 0,
      totalRecords: 0,
    });
  });

  it("discards order snapshots containing missing blueprintHash", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          lastUpdated: 72_567_278,
          totalRecords: 1,
          orders: [{ publisher: CHECKSUMMED_PUBLISHER, orderType: "SOW" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const res = await TractorAPI.getOrders<"SOW">({ publisher: LOWERCASE_PUBLISHER, orderType: "SOW" });
    expect(res).toEqual({ lastUpdated: 0, totalRecords: 0, orders: [] });
  });

  it("discards executions missing required blueprintHash or executedTxn", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.orderType === "CONVERT_UP") {
        return new Response(JSON.stringify({ lastUpdated: 72_567_278, totalRecords: 0, executions: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          lastUpdated: 72_567_278,
          totalRecords: 1,
          executions: [
            { id: 9, executedTxn: "0xtx9", orderInfo: { orderType: "SOW", publisher: CHECKSUMMED_PUBLISHER } },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const res = await TractorAPI.getExecutions({ publisher: LOWERCASE_PUBLISHER });
    expect(res).toEqual({
      sowBlueprintV0: [],
      convertUpBlueprintV0: [],
      unknown: [],
      lastUpdated: 0,
      totalRecords: 0,
    });
  });

  it("discards snapshots when lastUpdated is missing, nonnumeric, or fractional", async () => {
    for (const invalidCursor of [undefined, null, "72567278", 72_567_278.5, Number.NaN]) {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            lastUpdated: invalidCursor,
            totalRecords: 1,
            orders: [{ blueprintHash: "0xpartial", publisher: CHECKSUMMED_PUBLISHER, orderType: "SOW" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

      const orderRes = await TractorAPI.getOrders<"SOW">({ publisher: LOWERCASE_PUBLISHER, orderType: "SOW" });
      expect(orderRes).toEqual({ lastUpdated: 0, totalRecords: 0, orders: [] });
    }

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          lastUpdated: 72_567_278.25,
          totalRecords: 0,
          executions: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const execRes = await TractorAPI.getExecutions({ publisher: LOWERCASE_PUBLISHER });
    expect(execRes).toEqual({
      sowBlueprintV0: [],
      convertUpBlueprintV0: [],
      unknown: [],
      lastUpdated: 0,
      totalRecords: 0,
    });
  });

  it("falls back to lastUpdated 0 on non-OK API responses", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("Service Unavailable", { status: 503 }));

    const res = await TractorAPI.getOrders<"SOW">({ publisher: LOWERCASE_PUBLISHER, orderType: "SOW" });
    expect(res).toEqual({ lastUpdated: 0, totalRecords: 0, orders: [] });
  });
});

describe("Tractor lookback blocks and publisher filtering", () => {
  it("never falls back to full deployment scan when currentBlock <= lastUpdatedBlock", () => {
    const twoMinBlocks = TIME_TO_BLOCKS.minute * 2n;

    expect(getSowLookbackBlocks(false, false, 72_567_200n, 72_567_278)).toBe(twoMinBlocks);
    expect(getSowLookbackBlocks(false, false, 72_567_378n, 72_567_278)).toBe(100n + twoMinBlocks);
    expect(getExecutionsLookbackBlocks(false, false, 72_567_200n, 72_567_278)).toBe(twoMinBlocks);
    expect(getConvertUpLookbackBlocks(false, false, 72_567_200n, 72_567_278)).toBe(twoMinBlocks);

    // Still returns undefined when API failed or has no lastUpdated cursor
    expect(getSowLookbackBlocks(false, false, 72_567_200n, 0)).toBeUndefined();
    expect(getSowLookbackBlocks(false, true, 72_567_200n, 72_567_278)).toBeUndefined();
  });

  it("keeps dev lookback as a minimum without truncating stale cursors", () => {
    mockFlags.isDev = true;
    const twoMinBlocks = TIME_TO_BLOCKS.minute * 2n;

    // Local fork behind mainnet cursor -> uses minimum dev lookback
    expect(getSowLookbackBlocks(false, false, 70_000_000n, 72_567_278)).toBe(TIME_TO_BLOCKS.day);
    expect(getConvertUpLookbackBlocks(false, false, 70_000_000n, 72_567_278)).toBe(TIME_TO_BLOCKS.day);
    expect(getExecutionsLookbackBlocks(false, false, 70_000_000n, 72_567_278)).toBe(TIME_TO_BLOCKS.week);

    // Zero cursor (API failure or discarded incomplete snapshot) -> full deployment scan even in dev
    expect(getSowLookbackBlocks(false, false, 70_000_000n, 0)).toBeUndefined();
    expect(getConvertUpLookbackBlocks(false, false, 70_000_000n, 0)).toBeUndefined();
    expect(getExecutionsLookbackBlocks(false, false, 70_000_000n, 0)).toBeUndefined();

    // Stale API cursor (> 1 day / > 1 week behind RPC) -> preserves full required lookback
    const twoDaysDiff = TIME_TO_BLOCKS.day * 2n;
    const twoWeeksDiff = TIME_TO_BLOCKS.week * 2n;
    expect(getSowLookbackBlocks(false, false, 72_567_278n + twoDaysDiff, 72_567_278)).toBe(twoDaysDiff + twoMinBlocks);
    expect(getConvertUpLookbackBlocks(false, false, 72_567_278n + twoDaysDiff, 72_567_278)).toBe(
      twoDaysDiff + twoMinBlocks,
    );
    expect(getExecutionsLookbackBlocks(false, false, 72_567_278n + twoWeeksDiff, 72_567_278)).toBe(
      twoWeeksDiff + twoMinBlocks,
    );
  });

  it("matches publisherFilter case-insensitively in filterUnifiedOrders", () => {
    const orders = [
      {
        id: "0x11111111",
        type: "sow" as const,
        publisher: CHECKSUMMED_PUBLISHER,
        isCancelled: false,
        isComplete: false,
        orderData: { operatorTip: "0.2" },
      },
    ] as unknown as UnifiedTractorOrder[];

    const filtered = filterUnifiedOrders(orders, {
      orderTypes: ["sow"],
      showCompleted: true,
      showCancelled: false,
      publisherFilter: LOWERCASE_PUBLISHER,
    });
    expect(filtered).toHaveLength(1);
  });
});
