import { TIME_TO_BLOCKS } from "@/constants/blocks";
import { getSoilEventQueryOptions } from "@/lib/Tractor/sowOrder/soil-event-query";
import { describe, expect, it } from "vitest";

describe("getSoilEventQueryOptions", () => {
  it("uses post-Denim 200ms one-day and one-month lookbacks on post-Denim heads", () => {
    const latestBlock = 72_000_000n;

    expect(getSoilEventQueryOptions(latestBlock, 12_345)).toEqual({
      fromBlock: latestBlock - TIME_TO_BLOCKS.day,
      toBlock: "latest",
      args: {
        season: 12_345,
      },
    });

    expect(getSoilEventQueryOptions(latestBlock)).toEqual({
      fromBlock: latestBlock - TIME_TO_BLOCKS.month,
      toBlock: "latest",
    });
  });

  it("uses pre-Denim 2s one-day and one-month lookbacks on historical pre-Denim heads", () => {
    const latestBlock = 2_000_000n;

    expect(getSoilEventQueryOptions(latestBlock, 12_345)).toEqual({
      fromBlock: latestBlock - 43_200n,
      toBlock: "latest",
      args: {
        season: 12_345,
      },
    });

    expect(getSoilEventQueryOptions(latestBlock)).toEqual({
      fromBlock: latestBlock - 1_296_000n,
      toBlock: "latest",
    });
  });

  it("clamps low block numbers to zero", () => {
    expect(getSoilEventQueryOptions(100n)).toEqual({
      fromBlock: 0n,
      toBlock: "latest",
    });

    expect(getSoilEventQueryOptions(100n, 12_345)).toEqual({
      fromBlock: 0n,
      toBlock: "latest",
      args: {
        season: 12_345,
      },
    });
  });
});
