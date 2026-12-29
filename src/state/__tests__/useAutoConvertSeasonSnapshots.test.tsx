// @vitest-environment jsdom

import {
  BASE_AUTO_CONVERT_START_SEASON,
  fetchAutoConvertSubgraphRecentHistory,
  resetAutoConvertSubgraphStateForTests,
} from "@/state/autoConvertSubgraph";
import useAutoConvertSeasonSnapshots from "@/state/useAutoConvertSeasonSnapshots";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { getBlock } from "viem/actions";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CANONICAL_HASH = `0x${"aa".repeat(32)}` as const;
const FORKED_HASH = `0x${"bb".repeat(32)}` as const;
const MOCK_DIAMOND = "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f";

let mockChainId = 8453;
let mockSeason = 18458;
let mockSunriseBlock = 76_900_000;

vi.mock("wagmi", () => ({
  useChainId: () => mockChainId,
  useConfig: () => ({ getClient: () => ({}) }),
}));
vi.mock("@/hooks/pinto/useProtocolAddress", () => ({
  useProtocolAddress: () => MOCK_DIAMOND,
}));
vi.mock("@/state/useSunData", () => ({
  useSunData: () => ({ current: mockSeason, sunriseBlock: mockSunriseBlock }),
}));
vi.mock("viem/actions", () => ({
  getBlock: vi.fn(),
}));
vi.mock("@/state/autoConvertSubgraph", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/state/autoConvertSubgraph")>();
  return {
    ...actual,
    fetchAutoConvertSubgraphRecentHistory: vi.fn(),
  };
});

const mockedFetchRecent = vi.mocked(fetchAutoConvertSubgraphRecentHistory);
const mockedGetBlock = vi.mocked(getBlock);

function makeSubgraphResult(season: number, indexedBlock: bigint, hash: `0x${string}` = CANONICAL_HASH) {
  return {
    entries: [
      {
        eventName: "AutoConvertBatch",
        blockNumber: indexedBlock,
        logIndex: 10,
        txHash: "0xabc",
        args: {
          programId: 1n,
          observationSeason: season,
          wellCount: 3,
          bdvConverted: 500_000_000n,
        },
      },
      {
        eventName: "AutoConvertDecision",
        blockNumber: indexedBlock,
        logIndex: 11,
        txHash: "0xabc",
        args: {
          programId: 1n,
          season,
          outcome: 3,
          reason: 0,
          gasUsed: 200_000n,
        },
      },
    ],
    indexedBlock,
    indexedBlockHash: hash,
    oldestBlock: indexedBlock,
    truncated: false,
  };
}

describe("useAutoConvertSeasonSnapshots", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;
  let latest: ReturnType<typeof useAutoConvertSeasonSnapshots> | undefined;

  function Harness({ waitForCurrent = false }: { waitForCurrent?: boolean }) {
    latest = useAutoConvertSeasonSnapshots(waitForCurrent);
    return null;
  }

  beforeEach(() => {
    mockChainId = 8453;
    mockSeason = 18458;
    mockSunriseBlock = 76_900_000;
    latest = undefined;
    mockedFetchRecent.mockReset();
    mockedGetBlock.mockReset();
    mockedGetBlock.mockResolvedValue({ hash: CANONICAL_HASH } as never);
    resetAutoConvertSubgraphStateForTests();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, retryDelay: 0 } },
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    queryClient.clear();
    container.remove();
  });

  function renderHarness(waitForCurrent = false) {
    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness waitForCurrent={waitForCurrent} />
        </QueryClientProvider>,
      );
    });
  }

  async function flushQueries(ms = 15) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  }

  it("prefetches canonical recent AutoConvert seasons on Base mainnet even when waitForCurrent is false", async () => {
    mockedFetchRecent.mockResolvedValueOnce(makeSubgraphResult(18458, 76_900_100n));

    renderHarness(false);
    expect(latest?.enabled).toBe(true);
    expect(latest?.needsFallback).toBe(false);

    await flushQueries();

    expect(mockedFetchRecent).toHaveBeenCalledTimes(1);
    expect(mockedFetchRecent).toHaveBeenCalledWith(
      expect.any(String),
      18458 - 55,
      expect.objectContaining({ throwOnTransientError: true }),
    );
    expect(mockedGetBlock).toHaveBeenCalledWith(expect.anything(), { blockNumber: 76_900_100n });
    expect(latest?.needsFallback).toBe(false);
    expect(latest?.isLagging).toBe(false);
    expect(latest?.rows).toHaveLength(1);
    expect(latest?.rows?.[0]?.season).toBe(18458);
    expect(latest?.rows?.[0]?.bdvConverted).toBe(500_000_000n);
  });

  it("rejects noncanonical subgraph block hashes and activates fallback", async () => {
    vi.useFakeTimers();
    try {
      mockedFetchRecent.mockResolvedValue(makeSubgraphResult(18458, 76_900_100n, FORKED_HASH));
      mockedGetBlock.mockResolvedValue({ hash: CANONICAL_HASH } as never);

      renderHarness(true);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_000);
      });

      expect(mockedFetchRecent).toHaveBeenCalledTimes(2);
      expect(latest?.rows).toBeNull();
      expect(latest?.needsFallback).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("retries transient errors and recovers cleanly on the retry", async () => {
    vi.useFakeTimers();
    try {
      mockedFetchRecent
        .mockRejectedValueOnce(new Error("HTTP 503"))
        .mockResolvedValueOnce(makeSubgraphResult(18458, 76_900_100n));

      renderHarness(true);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_000);
      });

      expect(mockedFetchRecent).toHaveBeenCalledTimes(2);
      expect(latest?.needsFallback).toBe(false);
      expect(latest?.rows?.[0]?.season).toBe(18458);
    } finally {
      vi.useRealTimers();
    }
  });

  it("polls every 15s while open and lagging behind Sunrise, then stops once caught up", async () => {
    vi.useFakeTimers();
    try {
      mockedFetchRecent
        .mockResolvedValueOnce(makeSubgraphResult(18457, 76_899_500n))
        .mockResolvedValueOnce(makeSubgraphResult(18457, 76_899_800n))
        .mockResolvedValueOnce(makeSubgraphResult(18458, 76_900_050n));

      renderHarness(true);
      // Initial fetch + immediate lag check both return lagging blocks -> persistentLag activates fallback
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(mockedFetchRecent).toHaveBeenCalledTimes(2);
      expect(latest?.isLagging).toBe(true);
      expect(latest?.needsFallback).toBe(true);

      // 15s poll catches up -> isLagging & needsFallback clear
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15_050);
      });
      expect(mockedFetchRecent).toHaveBeenCalledTimes(3);
      expect(latest?.isLagging).toBe(false);
      expect(latest?.needsFallback).toBe(false);
      expect(latest?.rows?.[0]?.season).toBe(18458);

      // Further 60s passes -> polling has stopped
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });
      expect(mockedFetchRecent).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("preserves previous season rows across Sunrise via placeholderData so the column does not disappear", async () => {
    mockedFetchRecent.mockResolvedValueOnce(makeSubgraphResult(18458, 76_900_100n));
    renderHarness(true);
    await flushQueries();
    expect(latest?.rows?.[0]?.season).toBe(18458);

    // Advance season while the next fetch is still pending
    let resolveNext!: (val: ReturnType<typeof makeSubgraphResult>) => void;
    mockedFetchRecent.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveNext = resolve;
        }),
    );
    mockSeason = 18459;
    mockSunriseBlock = 76_918_000;
    renderHarness(true);

    // Previous season's rows remain visible with needsFallback=false while fetching
    expect(latest?.rows?.[0]?.season).toBe(18458);
    expect(latest?.needsFallback).toBe(false);

    resolveNext(makeSubgraphResult(18459, 76_918_050n));
    await flushQueries();
    expect(latest?.rows?.[0]?.season).toBe(18459);
  });

  it("immediately refetches on panel open when prefetched snapshot is behind Sunrise and catches up without fallback", async () => {
    // Closed prefetch lags behind sunriseBlock (76_900_000)
    mockedFetchRecent
      .mockResolvedValueOnce(makeSubgraphResult(18457, 76_899_500n))
      .mockResolvedValueOnce(makeSubgraphResult(18458, 76_900_050n));

    renderHarness(false);
    await flushQueries();
    expect(latest?.isLagging).toBe(true);
    expect(latest?.needsFallback).toBe(false);
    expect(mockedFetchRecent).toHaveBeenCalledTimes(1);

    // Open panel -> immediate refetch catches up with no fallback
    renderHarness(true);
    await flushQueries();
    expect(mockedFetchRecent).toHaveBeenCalledTimes(2);
    expect(latest?.isLagging).toBe(false);
    expect(latest?.needsFallback).toBe(false);
    expect(latest?.rows?.[0]?.season).toBe(18458);
  });

  it("activates bounded fallback when indexing remains behind Sunrise after opening", async () => {
    mockedFetchRecent
      .mockResolvedValueOnce(makeSubgraphResult(18457, 76_899_500n))
      .mockResolvedValueOnce(makeSubgraphResult(18457, 76_899_800n));

    renderHarness(false);
    await flushQueries();
    expect(latest?.isLagging).toBe(true);
    expect(latest?.needsFallback).toBe(false);

    // Open panel -> immediate refetch still behind Sunrise -> activates fallback
    renderHarness(true);
    await flushQueries();
    expect(mockedFetchRecent).toHaveBeenCalledTimes(2);
    expect(latest?.isLagging).toBe(true);
    expect(latest?.needsFallback).toBe(true);
  });

  it("retains fallback protection across a null refresh followed by a still-lagging recovery poll", async () => {
    vi.useFakeTimers();
    try {
      mockedFetchRecent
        // Closed prefetch lags behind Sunrise
        .mockResolvedValueOnce(makeSubgraphResult(18457, 76_899_500n))
        // Immediate open refresh returns null
        .mockResolvedValueOnce(null)
        // 30s recovery poll returns still-lagging data -> must KEEP needsFallback=true
        .mockResolvedValueOnce(makeSubgraphResult(18457, 76_899_900n))
        // Next 15s lag poll catches up to Sunrise -> clears needsFallback
        .mockResolvedValueOnce(makeSubgraphResult(18458, 76_900_050n));

      renderHarness(false);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(latest?.isLagging).toBe(true);
      expect(latest?.needsFallback).toBe(false);

      // Open panel -> immediate refresh returns null -> fallback active
      renderHarness(true);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(latest?.needsFallback).toBe(true);

      // 30s recovery poll returns still-lagging data -> fallback MUST remain active
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_050);
      });
      expect(mockedFetchRecent).toHaveBeenCalledTimes(3);
      expect(latest?.isLagging).toBe(true);
      expect(latest?.needsFallback).toBe(true);

      // 15s lag poll finally catches up -> fallback clears
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15_050);
      });
      expect(mockedFetchRecent).toHaveBeenCalledTimes(4);
      expect(latest?.isLagging).toBe(false);
      expect(latest?.needsFallback).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("revalidates stale snapshots on panel open without requiring mouse hover", async () => {
    vi.useFakeTimers();
    try {
      mockedFetchRecent
        .mockResolvedValueOnce(makeSubgraphResult(18458, 76_900_100n))
        .mockResolvedValueOnce(makeSubgraphResult(18458, 76_900_250n));

      renderHarness(false);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(mockedFetchRecent).toHaveBeenCalledTimes(1);

      // Wait past the 60s staleTime while closed, then open without hovering
      await act(async () => {
        await vi.advanceTimersByTimeAsync(65_000);
      });
      expect(mockedFetchRecent).toHaveBeenCalledTimes(1);

      renderHarness(true);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(mockedFetchRecent).toHaveBeenCalledTimes(2);
      expect(latest?.indexedBlock).toBe(76_900_250n);
    } finally {
      vi.useRealTimers();
    }
  });

  it("re-arms lag fallback if indexing catches up on open and later regresses behind Sunrise", async () => {
    vi.useFakeTimers();
    try {
      mockedFetchRecent
        // Initial closed prefetch lags behind Sunrise
        .mockResolvedValueOnce(makeSubgraphResult(18457, 76_899_500n))
        // Immediate open refresh catches up to Sunrise -> resets lag guard
        .mockResolvedValueOnce(makeSubgraphResult(18458, 76_900_050n))
        // Later refresh regresses behind Sunrise and stays behind
        .mockResolvedValue(makeSubgraphResult(18457, 76_899_800n));

      renderHarness(false);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      renderHarness(true);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(latest?.isLagging).toBe(false);
      expect(latest?.needsFallback).toBe(false);

      // Force a refresh that regresses behind Sunrise while panel stays open
      await act(async () => {
        await queryClient.invalidateQueries({
          queryKey: ["autoConvertSeasonSnapshots"],
          refetchType: "active",
        });
        await vi.advanceTimersByTimeAsync(100);
      });
      expect(latest?.isLagging).toBe(true);
      expect(latest?.needsFallback).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("sets needsFallback=true on local Anvil forks without hitting mainnet subgraph", () => {
    mockChainId = 31337;
    renderHarness(true);
    expect(latest?.enabled).toBe(false);
    expect(latest?.needsFallback).toBe(true);
    expect(latest?.rows).toBeNull();
    expect(mockedFetchRecent).not.toHaveBeenCalled();
  });

  it("does not trigger spurious fallback while season is still 0 on Base mainnet", () => {
    mockSeason = 0;
    renderHarness(true);
    expect(latest?.enabled).toBe(false);
    expect(latest?.needsFallback).toBe(false);
    expect(mockedFetchRecent).not.toHaveBeenCalled();
  });

  it("falls back when the fast subgraph query returns null or truncated", async () => {
    mockedFetchRecent.mockResolvedValueOnce(null);
    renderHarness(true);
    await flushQueries();
    expect(latest?.rows).toBeNull();
    expect(latest?.needsFallback).toBe(true);
  });

  it("falls back when the fast subgraph query returns truncated results", async () => {
    mockedFetchRecent.mockResolvedValueOnce({
      ...makeSubgraphResult(18458, 76_900_100n),
      truncated: true,
    });
    renderHarness(true);
    await flushQueries();
    expect(latest?.rows).toBeNull();
    expect(latest?.needsFallback).toBe(true);
  });

  it("does not request fallback for seasons prior to BASE_AUTO_CONVERT_START_SEASON", () => {
    mockSeason = BASE_AUTO_CONVERT_START_SEASON - 1;
    renderHarness(true);
    expect(latest?.enabled).toBe(false);
    expect(latest?.needsFallback).toBe(false);
    expect(mockedFetchRecent).not.toHaveBeenCalled();
  });
});
