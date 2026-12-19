import { TV } from "@/classes/TokenValue";
import {
  BASE_DENIM_ACTIVATION_BLOCK,
  TIME_TO_BLOCKS,
  estimateBaseBlockTimestampMs,
  getBaseLookbackFromBlock,
} from "@/constants/blocks";
import {
  type SowContractEvent,
  type SunriseContractEvent,
  estimateSeasonFromBlock,
  getFieldActivityLogs,
  parseBlockTimestampMsToSeconds,
  parseBlockTimestampSeconds,
  resolveEventTimestampSeconds,
  selectFieldSowEvents,
} from "@/state/events/useFieldSowEvents";
import { type Address, type PublicClient } from "viem";
import { describe, expect, it, vi } from "vitest";

const DIAMOND = "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f" as Address;
const ACCOUNT = "0x9c695f0000000000000000000000000000000f10" as Address;
const HARVESTABLE_INDEX = TV.fromHuman("3155543", 6);

const makeSowEvent = (
  overrides: Partial<SowContractEvent> & { beans?: bigint; pods?: bigint; index?: bigint } = {},
): SowContractEvent => ({
  args: {
    account: ACCOUNT,
    fieldId: 0n,
    index: overrides.index ?? 47_140_434_710_000n,
    beans: overrides.beans ?? 427_910_000n,
    pods: overrides.pods ?? 21_844_170_000n,
    ...overrides.args,
  },
  blockNumber: overrides.blockNumber ?? 72_513_189n,
  logIndex: overrides.logIndex ?? 1,
  transactionHash: overrides.transactionHash ?? "0x9cac709b00000000000000000000000000000000000000000000000000000c71",
  blockTimestamp: overrides.blockTimestamp,
  blockTimestampMs: overrides.blockTimestampMs,
});

const makeSunriseEvent = (season: number, blockNumber: bigint, logIndex = 0): SunriseContractEvent => ({
  args: { season: BigInt(season) },
  blockNumber,
  logIndex,
});

describe("useFieldSowEvents helpers", () => {
  it("computes post-Denim 200ms timestamps accurately when blockTimestamp is absent", () => {
    const latestBlock = { number: 72_521_891n, timestamp: 1_797_694_753n }; // 2026-12-19 08:39:13 MST
    const sow810am = makeSowEvent({ blockNumber: 72_513_189n, transactionHash: "0xaaa" }); // 8,702 blocks earlier = 1,740.4s
    const sow703am = makeSowEvent({ blockNumber: 72_493_179n, transactionHash: "0xbbb" }); // 28,712 blocks earlier = 5,742.4s

    expect(resolveEventTimestampSeconds(sow810am, Number(latestBlock.number), Number(latestBlock.timestamp))).toBe(
      1_797_693_013,
    );
    expect(resolveEventTimestampSeconds(sow703am, Number(latestBlock.number), Number(latestBlock.timestamp))).toBe(
      1_797_689_011,
    );
  });

  it("prefers exact blockTimestamp from RPC logs when present", () => {
    const latestBlock = { number: 72_521_891n, timestamp: 1_797_694_753n };
    const eventWithHexTs = makeSowEvent({
      blockNumber: 72_513_189n,
      blockTimestamp: "0x6b269e55", // 1797693013
    });
    const eventWithBigIntTs = makeSowEvent({
      blockNumber: 72_513_189n,
      blockTimestamp: 1_797_693_000n,
    });

    expect(
      resolveEventTimestampSeconds(eventWithHexTs, Number(latestBlock.number), Number(latestBlock.timestamp)),
    ).toBe(1_797_693_013);
    expect(
      resolveEventTimestampSeconds(eventWithBigIntTs, Number(latestBlock.number), Number(latestBlock.timestamp)),
    ).toBe(1_797_693_000);
    expect(parseBlockTimestampSeconds("0x0")).toBeNull();
    expect(parseBlockTimestampSeconds("")).toBeNull();
    expect(parseBlockTimestampSeconds("not-a-timestamp")).toBeNull();
  });

  it("assigns exact seasons from Sunrise logs across consecutive overnight hours and same-block boundaries", () => {
    const latestBlock = { number: 72_521_891n, timestamp: 1_797_694_753n };
    const sunrises = [
      makeSunriseEvent(18214, 72_474_469n, 2),
      makeSunriseEvent(18215, 72_492_448n, 5),
      makeSunriseEvent(18216, 72_510_454n, 10),
    ];

    const events = [
      // Same block as Sunrise 18215, but BEFORE Sunrise (logIndex 3 < 5) -> Season 18214
      makeSowEvent({ blockNumber: 72_492_448n, logIndex: 3, transactionHash: "0xbefore" }),
      // Same block as Sunrise 18215, AFTER Sunrise (logIndex 7 > 5) -> Season 18215
      makeSowEvent({ blockNumber: 72_492_448n, logIndex: 7, transactionHash: "0xafter" }),
      // Normal sow in Season 18216
      makeSowEvent({ blockNumber: 72_513_189n, logIndex: 1, transactionHash: "0xlatest" }),
    ];

    // Even if currentSeason has already rolled to 18217 while cached logs end at 18216,
    // seasons remain pinned to the actual onchain Sunrise events.
    const result = selectFieldSowEvents(events, latestBlock, 18217, HARVESTABLE_INDEX, {
      sunriseEvents: sunrises,
      currentSunriseBlock: 72_528_454,
      order: "desc",
    });

    expect(result?.map((item) => [item.txHash, item.season])).toEqual([
      ["0xlatest", 18216],
      ["0xafter", 18215],
      ["0xbefore", 18214],
    ]);
  });

  it("anchors fallback season estimation to currentSunriseBlock across post-Denim and pre-Denim eras", () => {
    const currentSunriseBlock = 72_510_454;
    // At or after current sunrise -> current season
    expect(estimateSeasonFromBlock(72_513_189, 72_521_891, 18216, currentSunriseBlock)).toBe(18216);
    expect(estimateSeasonFromBlock(72_510_454, 72_521_891, 18216, currentSunriseBlock)).toBe(18216);
    // 1 block before current sunrise -> previous season (no phase error!)
    expect(estimateSeasonFromBlock(72_510_453, 72_521_891, 18216, currentSunriseBlock)).toBe(18215);
    // 7:03 AM sow (17,275 blocks before 8:00 AM sunrise) -> Season 18215
    expect(estimateSeasonFromBlock(72_493_179, 72_521_891, 18216, currentSunriseBlock)).toBe(18215);
    // 6:03 AM sow (35,255 blocks before 8:00 AM sunrise) -> Season 18214
    expect(estimateSeasonFromBlock(72_475_199, 72_521_891, 18216, currentSunriseBlock)).toBe(18214);
    // Pre-Denim head: 18,000 blocks before Sunrise at 2s/block = 10 hours = 10 seasons ago (not 1!)
    expect(estimateSeasonFromBlock(50_000_000 - 18_000, 50_000_100, 15000, 50_000_000)).toBe(14990);
    // Subsecond floor consistency: head at 08:00:00.000 (block % 5 === denim % 5), 1 block earlier -> 07:59:59
    const exactSecondHeadBlock = 72_510_452n; // (72510452 - 53556127) % 5 === 0
    const oneBlockBefore = makeSowEvent({ blockNumber: exactSecondHeadBlock - 1n });
    expect(resolveEventTimestampSeconds(oneBlockBefore, Number(exactSecondHeadBlock), 1_797_692_400)).toBe(
      1_797_692_399,
    );
  });

  it("filters zero-bean referral Sow events before applying the amount limit", () => {
    const latestBlock = { number: 72_521_891n, timestamp: 1_797_694_753n };
    const sunrises = [makeSunriseEvent(18215, 72_492_448n), makeSunriseEvent(18216, 72_510_454n)];

    const events = [
      // Season 18215: 1 real sow + 2 zero-bean referral bonus events
      makeSowEvent({ blockNumber: 72_493_179n, logIndex: 1, beans: 423_270_000n, transactionHash: "0xsow1" }),
      makeSowEvent({ blockNumber: 72_493_179n, logIndex: 2, beans: 0n, transactionHash: "0xsow1" }),
      makeSowEvent({ blockNumber: 72_493_179n, logIndex: 3, beans: 0n, transactionHash: "0xsow1" }),
      // Season 18216: 1 real sow + 2 zero-bean referral bonus events
      makeSowEvent({ blockNumber: 72_513_189n, logIndex: 1, beans: 427_910_000n, transactionHash: "0xsow2" }),
      makeSowEvent({ blockNumber: 72_513_189n, logIndex: 2, beans: 0n, transactionHash: "0xsow2" }),
      makeSowEvent({ blockNumber: 72_513_189n, logIndex: 3, beans: 0n, transactionHash: "0xsow2" }),
    ];

    const result = selectFieldSowEvents(events, latestBlock, 18216, HARVESTABLE_INDEX, {
      amount: 2,
      order: "desc",
      sunriseEvents: sunrises,
    });

    expect(result).toHaveLength(2);
    expect(result?.map((item) => item.txHash)).toEqual(["0xsow2", "0xsow1"]);
    expect(result?.map((item) => item.id)).toEqual(["0xsow2-1", "0xsow1-1"]);
  });

  it("returns an empty array for empty events instead of undefined", () => {
    const latestBlock = { number: 72_521_891n, timestamp: 1_797_694_753n };
    expect(selectFieldSowEvents([], latestBlock, 18216, HARVESTABLE_INDEX)).toEqual([]);
  });

  it("reads Base Denim blockTimestampMs before falling back to block arithmetic", () => {
    // 07:59:59.800 (1797692399800ms) one block before an 08:00:00.000 (1797692400s) head:
    // block arithmetic rounds 200ms to 0s (08:00:00), while blockTimestampMs preserves 07:59:59.
    const latestBlock = { number: 72_510_454n, timestamp: 1_797_692_400n };
    const eventWithHexMs = makeSowEvent({
      blockNumber: 72_510_453n,
      blockTimestampMs: `0x${(1_797_692_399_800).toString(16)}`, // 1797692399800ms
    });
    const eventWithNumericMs = makeSowEvent({
      blockNumber: 72_513_189n,
      blockTimestampMs: 1_797_693_013_400,
    });

    expect(
      resolveEventTimestampSeconds(eventWithHexMs, Number(latestBlock.number), Number(latestBlock.timestamp)),
    ).toBe(1_797_692_399);
    expect(
      resolveEventTimestampSeconds(eventWithNumericMs, Number(latestBlock.number), Number(latestBlock.timestamp)),
    ).toBe(1_797_693_013);
    expect(parseBlockTimestampMsToSeconds("0x0")).toBeNull();
    expect(parseBlockTimestampMsToSeconds(500)).toBeNull();
  });

  it("assigns previous season when a Sow precedes the earliest available Sunrise in the same block", () => {
    const latestBlock = { number: 72_521_891n, timestamp: 1_797_694_753n };
    // Only the later Sunrise (18215 at block 72_492_448, logIndex 5) is present.
    const sunrises = [makeSunriseEvent(18215, 72_492_448n, 5)];
    const events = [
      makeSowEvent({ blockNumber: 72_492_448n, logIndex: 2, transactionHash: "0xbefore-earliest" }),
      makeSowEvent({ blockNumber: 72_492_448n, logIndex: 7, transactionHash: "0xafter-earliest" }),
    ];

    const result = selectFieldSowEvents(events, latestBlock, 18216, HARVESTABLE_INDEX, {
      sunriseEvents: sunrises,
      order: "desc",
    });

    expect(result?.map((item) => [item.txHash, item.season])).toEqual([
      ["0xafter-earliest", 18215],
      ["0xbefore-earliest", 18214],
    ]);
  });

  it("computes Denim-aware Base lookbacks and timestamps across block 53,556,127", () => {
    const latestBlock = 72_522_000n;
    // 30 days stays entirely post-Denim (200ms blocks)
    expect(getBaseLookbackFromBlock(latestBlock, 30n * 86_400n)).toBe(latestBlock - TIME_TO_BLOCKS.month);
    // 60 days from Dec 19, 2026 crosses Denim activation (200ms above, 2,000ms below)
    const sixtyDaysFromBlock = getBaseLookbackFromBlock(latestBlock, 60n * 86_400n);
    expect(sixtyDaysFromBlock).toBe(52_860_715n);
    expect(sixtyDaysFromBlock).toBeLessThan(BASE_DENIM_ACTIVATION_BLOCK);
    // Pre-Denim head uses 2,000ms blocks
    expect(getBaseLookbackFromBlock(50_000_000n, 86_400n)).toBe(50_000_000n - 43_200n);

    // Timestamp estimation across Denim activation: 100 post-Denim blocks (20s) + 10 pre-Denim blocks (20s) = 40s
    const denim = Number(BASE_DENIM_ACTIVATION_BLOCK);
    expect(estimateBaseBlockTimestampMs(denim - 10, denim + 100, 1_800_000_000_000)).toBe(1_800_000_000_000 - 40_000);
    // Same-era pre-Denim head uses 2,000ms blocks (1,800 blocks = 1 hour)
    expect(estimateBaseBlockTimestampMs(50_000_000 - 1_800, 50_000_000, 1_780_000_000_000)).toBe(
      1_780_000_000_000 - 3_600_000,
    );
  });

  it("bounds Field Activity queries into newest-first 7-day chunks, stops early when enough sows are found, and gracefully handles Sunrise failure", async () => {
    const latestBlock = { number: 72_521_891n, timestamp: 1_797_694_753n };
    const sowInNewestChunk = makeSowEvent({ blockNumber: 72_513_189n });
    const getContractEvents = vi
      .fn()
      .mockResolvedValueOnce([sowInNewestChunk])
      .mockRejectedValueOnce(new Error("RPC error on Sunrise"));

    const client = { getContractEvents } as unknown as PublicClient;

    const { sowEvents, sunriseEvents } = await getFieldActivityLogs(client, DIAMOND, latestBlock, {
      targetNonZeroCount: 1,
    });

    expect(sowEvents).toHaveLength(1);
    expect(sunriseEvents).toEqual([]);
    // Only 1 bounded 7-day Sow chunk + 1 Sunrise call bounded to earliestSowBlock - 2h
    expect(getContractEvents).toHaveBeenCalledTimes(2);
    expect(getContractEvents).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        address: DIAMOND,
        eventName: "Sow",
        fromBlock: latestBlock.number - 1_296_000n,
        toBlock: latestBlock.number,
      }),
    );
    expect(getContractEvents).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        address: DIAMOND,
        eventName: "Sunrise",
        fromBlock: 72_513_189n - TIME_TO_BLOCKS.hour * 2n,
        toBlock: latestBlock.number,
      }),
    );
  });

  it("keeps newest contiguous Sow chunks when an older chunk fails and uses pre-Denim lookbacks on historical heads", async () => {
    const latestBlock = { number: 50_000_000n, timestamp: 1_780_000_000n };
    const newestSow = makeSowEvent({ blockNumber: 49_990_000n, transactionHash: "0xnewest" });
    const oldestSow = makeSowEvent({ blockNumber: 49_000_000n, transactionHash: "0xskipped-gap" });
    const getContractEvents = vi.fn().mockImplementation(async ({ eventName, toBlock }: any) => {
      if (eventName === "Sunrise") return [makeSunriseEvent(15000, 49_989_000n)];
      if (toBlock === 50_000_000n) return [newestSow];
      // Second chunk (immediately older) fails -> third chunk must NOT be appended across the gap
      if (toBlock === 50_000_000n - 302_400n - 1n) throw new Error("RPC range failure");
      return [oldestSow];
    });

    const client = { getContractEvents } as unknown as PublicClient;
    const { sowEvents, sunriseEvents } = await getFieldActivityLogs(client, DIAMOND, latestBlock, {
      targetNonZeroCount: 100,
    });

    expect(sowEvents.map((e) => e.transactionHash)).toEqual(["0xnewest"]);
    expect(sunriseEvents).toHaveLength(1);
    // First Sow call on a pre-Denim head spans 7 days at 2s/block = 302,400 blocks (not 3,024,000)
    expect(getContractEvents).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        eventName: "Sow",
        fromBlock: 50_000_000n - 302_400n,
        toBlock: 50_000_000n,
      }),
    );
  });
});
