import { type FeeBurnEvent, summarizeSwapFeesBurned } from "@/state/useSwapFeesBurned";
import type { Address } from "viem";
import { describe, expect, it } from "vitest";

const WELL_A: Address = "0x3e111115A82dF6190e36ADf0d552880663A4dBF1";
const WELL_B: Address = "0x3e1133aC082716DDC3114bbEFEeD8B1731eA9cb1";

describe("summarizeSwapFeesBurned", () => {
  const now = 1_800_000_000;
  const day = 86_400;
  const events: FeeBurnEvent[] = [
    // 2 hours ago (in 1D, 1W, 1M, 1Y, ALL)
    { well: WELL_A, amount: 100_000_000n, blockNumber: 500n, timestamp: now - 7_200 },
    // 3 days ago (in 1W, 1M, 1Y, ALL)
    { well: WELL_B, amount: 250_000_000n, blockNumber: 400n, timestamp: now - 3 * day },
    // 15 days ago (in 1M, 1Y, ALL)
    { well: WELL_A, amount: 400_000_000n, blockNumber: 300n, timestamp: now - 15 * day },
    // 90 days ago (in 1Y, ALL)
    { well: WELL_B, amount: 600_000_000n, blockNumber: 200n, timestamp: now - 90 * day },
    // 400 days ago (only in ALL)
    { well: WELL_A, amount: 1_000_000_000n, blockNumber: 100n, timestamp: now - 400 * day },
  ];

  it("computes accurate totals and event counts across 1D, 1W, 1M, 1Y, and ALL", () => {
    expect(summarizeSwapFeesBurned(events, now, "1D")).toMatchObject({
      totalPinto: 100_000_000n,
      eventCount: 1,
    });
    expect(summarizeSwapFeesBurned(events, now, "1W")).toMatchObject({
      totalPinto: 350_000_000n,
      eventCount: 2,
    });
    expect(summarizeSwapFeesBurned(events, now, "1M")).toMatchObject({
      totalPinto: 750_000_000n,
      eventCount: 3,
    });
    expect(summarizeSwapFeesBurned(events, now, "1Y")).toMatchObject({
      totalPinto: 1_350_000_000n,
      eventCount: 4,
    });
    expect(summarizeSwapFeesBurned(events, now, "ALL")).toMatchObject({
      totalPinto: 2_350_000_000n,
      eventCount: 5,
    });
  });

  it("tracks per-Well breakdown and monotonic cumulative chart buckets", () => {
    const monthly = summarizeSwapFeesBurned(events, now, "1M");
    expect(monthly.byWell[WELL_A.toLowerCase()]).toEqual({ amount: 500_000_000n, count: 2 });
    expect(monthly.byWell[WELL_B.toLowerCase()]).toEqual({ amount: 250_000_000n, count: 1 });
    expect(monthly.buckets.length).toBeGreaterThan(0);
    expect(monthly.buckets[monthly.buckets.length - 1].cumulativeAmount).toBe(750_000_000n);
    expect(monthly.buckets[monthly.buckets.length - 1].cumulativeByWell[WELL_A.toLowerCase()]).toBe(500_000_000n);
    expect(monthly.buckets[monthly.buckets.length - 1].cumulativeByWell[WELL_B.toLowerCase()]).toBe(250_000_000n);
    const bucketSum = monthly.buckets.reduce((sum, b) => sum + b.amount, 0n);
    expect(bucketSum).toBe(750_000_000n);
  });

  it("handles empty burn history cleanly", () => {
    const empty = summarizeSwapFeesBurned([], now, "1D");
    expect(empty.totalPinto).toBe(0n);
    expect(empty.eventCount).toBe(0);
    expect(empty.buckets).toEqual([]);
  });
});
