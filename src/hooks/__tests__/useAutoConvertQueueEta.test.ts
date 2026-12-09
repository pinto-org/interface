import {
  type OrderedDepositEntry,
  computeWellQueueEtas,
  formatQueueLpAmount,
  formatSeasonsEta,
  formatSeasonsEtaCompact,
} from "@/hooks/useAutoConvertQueueEta";
import type { Address } from "viem";
import { describe, expect, it } from "vitest";

const USER: Address = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const OTHER: Address = "0x16726aF09e99d5189A3c76eAfcCdAc89f431E01A";

describe("computeWellQueueEtas", () => {
  const entries: OrderedDepositEntry[] = [
    // Oldest (stem 100) — USER, eligible
    { account: USER, stem: 100n, amount: 500n, bdv: 500n },
    // Mid (stem 200) — OTHER, eligible (1000 LP)
    { account: OTHER, stem: 200n, amount: 1000n, bdv: 1000n },
    // Mid (stem 250) — USER, below floor (50 < 100)
    { account: USER, stem: 250n, amount: 50n, bdv: 50n },
    // Newest eligible (stem 300) — USER, eligible (250 LP)
    { account: USER, stem: 300n, amount: 250n, bdv: 250n },
    // Germinating (stem 400 >= 350) — USER
    { account: USER, stem: 400n, amount: 800n, bdv: 800n },
  ];

  it("calculates exact ranks, LP ahead, and Season ETAs in newest-first order", () => {
    const res = computeWellQueueEtas({
      entries,
      account: USER,
      newestFirst: true,
      minPositionLp: 100n,
      germinatingStem: 350n,
      lpPerSeason: 100n,
      isActive: true,
    });

    expect(res.totalEligibleCrates).toBe(3);

    // Stem 400: germinating
    expect(res.etaByStem.get("400")).toMatchObject({ status: "germinating" });

    // Stem 300: #1 (next), 0 LP ahead, 250 LP at 100 LP/Season -> starts Season 1, finishes Season 3
    expect(res.etaByStem.get("300")).toMatchObject({
      status: "next",
      queueRank: 1,
      lpAhead: 0n,
      estSeasonsStart: 1,
      estSeasonsEnd: 3,
    });
    expect(res.earliestEligible?.stem).toBe("300");

    // Stem 250: below floor
    expect(res.etaByStem.get("250")).toMatchObject({ status: "below_floor" });

    // Stem 100: #3 (behind USER's 250 + OTHER's 1000 = 1250 LP ahead)
    // Starts at floor(1250/100) + 1 = 13, finishes at floor((1250 + 500 - 1)/100) + 1 = 18
    expect(res.etaByStem.get("100")).toMatchObject({
      status: "queued",
      queueRank: 3,
      lpAhead: 1250n,
      estSeasonsStart: 13,
      estSeasonsEnd: 18,
    });
  });

  it("omits Season ETA while keeping exact queue rank when AutoConvert is paused", () => {
    const res = computeWellQueueEtas({
      entries,
      account: USER,
      newestFirst: true,
      minPositionLp: 100n,
      germinatingStem: 350n,
      lpPerSeason: 100n,
      isActive: false,
    });

    expect(res.etaByStem.get("300")).toMatchObject({
      status: "next",
      queueRank: 1,
      estSeasonsStart: undefined,
      estSeasonsEnd: undefined,
    });
    expect(res.etaByStem.get("100")).toMatchObject({
      status: "queued",
      queueRank: 3,
      lpAhead: 1250n,
      estSeasonsStart: undefined,
    });
  });

  it("formats single-Season, multi-Season, and multi-day ETAs clearly", () => {
    expect(formatSeasonsEta(1, 1)).toBe("~1 Season");
    expect(formatSeasonsEta(1, 3)).toBe("~1–3 Seasons");
    expect(formatSeasonsEta(12, 12)).toBe("~12 Seasons");
    expect(formatSeasonsEta(72, 72)).toBe("~72 Seasons (~3d)");
    expect(formatSeasonsEta(undefined)).toBe("Pace unavailable");
    expect(formatSeasonsEtaCompact(1, 1)).toBe("~1 Season");
    expect(formatSeasonsEtaCompact(2, 6)).toBe("~2–6 Seasons");
    expect(formatSeasonsEtaCompact(undefined)).toBeUndefined();
    expect(formatQueueLpAmount(368_934500000000000000n, 18)).toBe("368.93");
    expect(formatQueueLpAmount(2_102474193092n, 18)).toBe("0.0000021");
    expect(formatQueueLpAmount(0n, 18)).toBe("0");
  });

  it("supports oldest-first priority order", () => {
    const res = computeWellQueueEtas({
      entries,
      account: USER,
      newestFirst: false,
      minPositionLp: 100n,
      germinatingStem: 350n,
      lpPerSeason: 100n,
      isActive: true,
    });

    expect(res.etaByStem.get("100")).toMatchObject({
      status: "next",
      queueRank: 1,
      lpAhead: 0n,
      estSeasonsStart: 1,
      estSeasonsEnd: 5,
    });
    expect(res.etaByStem.get("300")).toMatchObject({
      status: "queued",
      queueRank: 3,
      lpAhead: 1500n,
      estSeasonsStart: 16,
      estSeasonsEnd: 18,
    });
  });
});
