// @vitest-environment jsdom
import type { PublisherTractorExecution } from "@/lib/Tractor";
import { queryKeys } from "@/state/queryKeys";
import { mergeExecutionsWithApi } from "@/state/tractor/useTractorExecutions";
import {
  resetTractorApiSyncState,
  useSyncTractorChainQuery,
  useTractorApiSync,
} from "@/state/tractor/useTractorQueryState";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  resetTractorApiSyncState();
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("useSyncTractorChainQuery", () => {
  it("refetches on fresher API snapshots, skips duplicate 0 -> 0 outage scans across consumers, and reconciles recovery to the same positive cursor", () => {
    const refetchA = vi.fn();
    const refetchB = vi.fn();
    let recordA: (() => void) | undefined;

    function Consumer({
      scopeKey,
      apiDataUpdatedAt,
      apiLastUpdated,
      chainIsFetching,
      chainDataUpdatedAt,
      refetchChain,
      onRecordRef,
    }: {
      scopeKey: string;
      apiDataUpdatedAt: number;
      apiLastUpdated: number;
      chainIsFetching: boolean;
      chainDataUpdatedAt: number;
      refetchChain: () => void;
      onRecordRef?: (fn: () => void) => void;
    }) {
      const sync = useTractorApiSync(scopeKey, { lastUpdated: apiLastUpdated }, apiDataUpdatedAt, apiLastUpdated);
      onRecordRef?.(() => {
        sync.recordAttempt();
      });
      useSyncTractorChainQuery(sync, {
        enabled: true,
        chainOnly: false,
        chainIsFetching,
        chainDataUpdatedAt,
        chainErrorUpdatedAt: 0,
        refetchChain,
      });
      return null;
    }

    // 1. Initial outage (cursor 0 at t=1000); chain runs and records attempt at t=1000
    act(() =>
      root.render(
        <Consumer
          scopeKey="sow:8453"
          apiDataUpdatedAt={1000}
          apiLastUpdated={0}
          chainIsFetching={false}
          chainDataUpdatedAt={1200}
          refetchChain={refetchA}
          onRecordRef={(fn) => {
            recordA = fn;
          }}
        />,
      ),
    );
    recordA?.();
    expect(refetchA).not.toHaveBeenCalled();

    // 2. Second consumer mounts during the same outage; API refreshes with 0 -> 0 at t=2000
    // Neither consumer should launch a duplicate full-history scan
    act(() =>
      root.render(
        <>
          <Consumer
            scopeKey="sow:8453"
            apiDataUpdatedAt={2000}
            apiLastUpdated={0}
            chainIsFetching={false}
            chainDataUpdatedAt={1200}
            refetchChain={refetchA}
            onRecordRef={(fn) => {
              recordA = fn;
            }}
          />
          <Consumer
            scopeKey="sow:8453"
            apiDataUpdatedAt={2000}
            apiLastUpdated={0}
            chainIsFetching={false}
            chainDataUpdatedAt={1200}
            refetchChain={refetchB}
          />
        </>,
      ),
    );
    expect(refetchA).not.toHaveBeenCalled();
    expect(refetchB).not.toHaveBeenCalled();

    // 3. API recovers to positive cursor 72_580_000 at t=3000 -> triggers reconciliation
    act(() =>
      root.render(
        <Consumer
          scopeKey="sow:8453"
          apiDataUpdatedAt={3000}
          apiLastUpdated={72_580_000}
          chainIsFetching={false}
          chainDataUpdatedAt={1200}
          refetchChain={refetchA}
          onRecordRef={(fn) => {
            recordA = fn;
          }}
        />,
      ),
    );
    expect(refetchA).toHaveBeenCalledTimes(1);
    recordA?.();

    // 4. Outage returns (72_580_000 -> 0 at t=4000) -> triggers fresh full scan
    act(() =>
      root.render(
        <Consumer
          scopeKey="sow:8453"
          apiDataUpdatedAt={4000}
          apiLastUpdated={0}
          chainIsFetching={false}
          chainDataUpdatedAt={3200}
          refetchChain={refetchA}
          onRecordRef={(fn) => {
            recordA = fn;
          }}
        />,
      ),
    );
    expect(refetchA).toHaveBeenCalledTimes(2);
    recordA?.();

    // 5. API recovers to the SAME positive cursor 72_580_000 at t=5000 -> still triggers fresh reconciliation
    act(() =>
      root.render(
        <Consumer
          scopeKey="sow:8453"
          apiDataUpdatedAt={5000}
          apiLastUpdated={72_580_000}
          chainIsFetching={false}
          chainDataUpdatedAt={4200}
          refetchChain={refetchA}
          onRecordRef={(fn) => {
            recordA = fn;
          }}
        />,
      ),
    );
    expect(refetchA).toHaveBeenCalledTimes(3);
  });

  it("normalizes publisher casing across query keys and stays monotonic when consumers observe older timestamps", () => {
    const lower = "0xabcdef0123456789abcdef0123456789abcdef01" as const;
    const checksummed = "0xabCDeF0123456789AbcdEf0123456789aBCDEF01" as const;

    expect(queryKeys.tractor.sowOrdersV0({ publisher: lower })).toEqual(
      queryKeys.tractor.sowOrdersV0({ publisher: checksummed }),
    );
    expect(queryKeys.tractor.convertUpOrders({ publisher: lower })).toEqual(
      queryKeys.tractor.convertUpOrders({ publisher: checksummed }),
    );
    expect(queryKeys.tractor.tractorExecutions(lower)).toEqual(queryKeys.tractor.tractorExecutions(checksummed));
    expect(queryKeys.tractor.tractorExecutionsChain(lower, 0)).toEqual(
      queryKeys.tractor.tractorExecutionsChain(checksummed, 0),
    );

    const refetchOlder = vi.fn();
    const refetchNewer = vi.fn();
    let recordNewer: (() => void) | undefined;

    function Consumer({
      apiDataUpdatedAt,
      refetchChain,
      onRecordRef,
    }: {
      apiDataUpdatedAt: number;
      refetchChain: () => void;
      onRecordRef?: (fn: () => void) => void;
    }) {
      const sync = useTractorApiSync("sow:same", { lastUpdated: 100 }, apiDataUpdatedAt, 100);
      onRecordRef?.(() => {
        sync.recordAttempt();
      });
      useSyncTractorChainQuery(sync, {
        enabled: true,
        chainOnly: false,
        chainIsFetching: false,
        chainDataUpdatedAt: 1500,
        chainErrorUpdatedAt: 0,
        refetchChain,
      });
      return null;
    }

    act(() =>
      root.render(
        <>
          <Consumer
            apiDataUpdatedAt={2000}
            refetchChain={refetchNewer}
            onRecordRef={(fn) => {
              recordNewer = fn;
            }}
          />
          <Consumer apiDataUpdatedAt={1999} refetchChain={refetchOlder} />
        </>,
      ),
    );
    recordNewer?.();
    refetchOlder.mockClear();
    refetchNewer.mockClear();

    // Re-rendering with an older timestamp (1999 < 2000) must never re-trigger a refetch
    act(() =>
      root.render(
        <>
          <Consumer apiDataUpdatedAt={2000} refetchChain={refetchNewer} />
          <Consumer apiDataUpdatedAt={1999} refetchChain={refetchOlder} />
        </>,
      ),
    );
    expect(refetchOlder).not.toHaveBeenCalled();
    expect(refetchNewer).not.toHaveBeenCalled();
  });

  it("isolates API snapshot refs per scope and rejects stale async updates after scope switch", () => {
    let handleA:
      | {
          isCurrentScope: () => boolean;
          recordAttempt: () => { data: { publisher: string } | undefined; lastUpdated: number };
          updateSnapshot: (data: { publisher: string } | undefined, updatedAt?: number, lastUpdated?: number) => void;
        }
      | undefined;

    function Harness({
      scopeKey,
      publisher,
      lastUpdated,
      onCapture,
    }: {
      scopeKey: string;
      publisher: string;
      lastUpdated: number;
      onCapture?: (handle: NonNullable<typeof handleA>) => void;
    }) {
      const sync = useTractorApiSync(scopeKey, { publisher }, 1000, lastUpdated);
      onCapture?.(sync);
      return null;
    }

    // Mount for publisher A and capture its queryFn/refetch callbacks
    act(() =>
      root.render(
        <Harness
          scopeKey="sow:0xpuba"
          publisher="0xPubA"
          lastUpdated={100}
          onCapture={(h) => {
            handleA = h;
          }}
        />,
      ),
    );
    expect(handleA?.isCurrentScope()).toBe(true);

    // Switch to publisher B before publisher A's paused query/refetch resumes
    act(() => root.render(<Harness scopeKey="sow:0xpubb" publisher="0xPubB" lastUpdated={200} />));
    expect(handleA?.isCurrentScope()).toBe(false);

    // Attempting to write B's result through A's stale updateSnapshot is ignored
    handleA?.updateSnapshot({ publisher: "0xPubB" }, 2000, 200);

    // Publisher A's delayed query resumes and must still read publisher A's own snapshot
    const snapshotA = handleA?.recordAttempt();
    expect(snapshotA).toEqual({
      data: { publisher: "0xPubA" },
      dataUpdatedAt: 1000,
      lastUpdated: 100,
    });
  });

  it("synchronously reports pending chain sync during the render before refetchChain starts", () => {
    const refetchChain = vi.fn();
    const observedPending: boolean[] = [];

    function Harness({
      apiDataUpdatedAt,
      apiLastUpdated,
      chainIsFetching,
      chainDataUpdatedAt,
    }: {
      apiDataUpdatedAt: number;
      apiLastUpdated: number;
      chainIsFetching: boolean;
      chainDataUpdatedAt: number;
    }) {
      const sync = useTractorApiSync("sow:pending-sync", { v: apiDataUpdatedAt }, apiDataUpdatedAt, apiLastUpdated);
      const pending = useSyncTractorChainQuery(sync, {
        enabled: true,
        chainOnly: false,
        chainIsFetching,
        chainDataUpdatedAt,
        chainErrorUpdatedAt: 0,
        refetchChain,
      });
      observedPending.push(pending);
      return null;
    }

    // Initial settled state: API and chain aligned
    act(() =>
      root.render(
        <Harness apiDataUpdatedAt={1000} apiLastUpdated={500} chainIsFetching={false} chainDataUpdatedAt={1000} />,
      ),
    );
    expect(observedPending.at(-1)).toBe(false);
    expect(refetchChain).not.toHaveBeenCalled();

    // Background API refresh lands with fresher timestamp while chainIsFetching is still false
    act(() =>
      root.render(
        <Harness apiDataUpdatedAt={2000} apiLastUpdated={600} chainIsFetching={false} chainDataUpdatedAt={1000} />,
      ),
    );
    expect(observedPending.at(-1)).toBe(true);
    expect(refetchChain).toHaveBeenCalledTimes(1);

    // Once chain refetch completes with updated chainDataUpdatedAt, pending clears
    act(() =>
      root.render(
        <Harness apiDataUpdatedAt={2000} apiLastUpdated={600} chainIsFetching={false} chainDataUpdatedAt={2100} />,
      ),
    );
    expect(observedPending.at(-1)).toBe(false);
  });

  it("does not let a stale cursor-0 consumer overwrite a fresher recovered attempt in the same commit", () => {
    const refetchRecovered = vi.fn();
    const refetchStale = vi.fn();

    function Consumer({
      apiDataUpdatedAt,
      apiLastUpdated,
      refetchChain,
      recordOnRefetch,
    }: {
      apiDataUpdatedAt: number;
      apiLastUpdated: number;
      refetchChain: () => unknown;
      recordOnRefetch?: boolean;
    }) {
      const sync = useTractorApiSync("sow:shared-mono", { v: apiDataUpdatedAt }, apiDataUpdatedAt, apiLastUpdated);
      const wrappedRefetch = () => {
        if (recordOnRefetch) {
          sync.recordAttempt();
        }
        return refetchChain();
      };
      useSyncTractorChainQuery(sync, {
        enabled: true,
        chainOnly: false,
        chainIsFetching: false,
        chainDataUpdatedAt: 1000,
        chainErrorUpdatedAt: 0,
        refetchChain: wrappedRefetch,
      });
      return null;
    }

    // Seed shared map with cursor 0 at timestamp 1000
    function Seed() {
      const sync = useTractorApiSync("sow:shared-mono", { v: 1000 }, 1000, 0);
      sync.recordAttempt();
      return null;
    }
    act(() => root.render(<Seed />));

    // Render recovered consumer (ts=3000, cursor=900) BEFORE stale outage consumer (ts=2000, cursor=0).
    // Recovered effect runs first and records { updatedAt: 3000, cursor: 900 };
    // stale effect must re-read shared map and NOT overwrite it with { updatedAt: 2000, cursor: 0 }.
    act(() =>
      root.render(
        <>
          <Consumer apiDataUpdatedAt={3000} apiLastUpdated={900} refetchChain={refetchRecovered} recordOnRefetch />
          <Consumer apiDataUpdatedAt={2000} apiLastUpdated={0} refetchChain={refetchStale} />
        </>,
      ),
    );
    expect(refetchRecovered).toHaveBeenCalledTimes(1);
    expect(refetchStale).not.toHaveBeenCalled();

    // A subsequent outage at ts=4000 must trigger a full scan (because cursor is 900, not 0!)
    const refetchNextOutage = vi.fn();
    act(() => root.render(<Consumer apiDataUpdatedAt={4000} apiLastUpdated={0} refetchChain={refetchNextOutage} />));
    expect(refetchNextOutage).toHaveBeenCalledTimes(1);
  });
});

describe("mergeExecutionsWithApi", () => {
  it("deduplicates by (transactionHash, blueprintHash) so multi-blueprint txs do not mask each other", () => {
    const sowExec = {
      type: "sow",
      blockNumber: 100,
      transactionHash: "0xSharedTx",
      blueprintHash: "0xSowBlueprint",
    } as unknown as PublisherTractorExecution;

    const convertUpChainExec = {
      type: "convertUp",
      blockNumber: 100,
      transactionHash: "0xsharedtx",
      blueprintHash: "0xConvertUpBlueprint",
    } as unknown as PublisherTractorExecution;

    const duplicateSowChainExec = {
      type: "sow",
      blockNumber: 100,
      transactionHash: "0xsharedtx",
      blueprintHash: "0xsowblueprint",
    } as unknown as PublisherTractorExecution;

    const merged = mergeExecutionsWithApi({ sowBlueprintv0: [sowExec], convertUpBlueprint: [], unknown: [] }, [
      convertUpChainExec,
      duplicateSowChainExec,
    ]);

    expect(merged).toHaveLength(2);
    expect(merged.map((e) => e.blueprintHash)).toEqual(["0xSowBlueprint", "0xConvertUpBlueprint"]);
  });
});
