import { sowBlueprintv0ABI } from "@/constants/abi/SowBlueprintv0ABI";
import { diamondABI } from "@/constants/abi/diamondABI";
import type { TractorRequisitionEvent } from "@/lib/Tractor/core";
import { fetchFulfilledSowOrderHashes, isSowOrderFulfilled } from "@/lib/Tractor/sowOrder/sowFulfillment";
import type { SowBlueprintData } from "@/lib/Tractor/sowOrder/tractor-sow-types";
import { FarmFromMode } from "@/utils/types";
import { type Address, type PublicClient, encodeFunctionData, encodeFunctionResult, maxUint256 } from "viem";
import { describe, expect, test, vi } from "vitest";

const LEGACY_SOW = "0xbb0a41927895F8ca2b4ECCc659ba158735fCF28B" as Address;
const REFERRAL_SOW = "0x714EdC3051bE4E7533799b1E735F634583dc3C3D" as Address;
const RELEASE_SOW = "0xEAa2412af3E79Ab1f26D0D633755BA975292D7D9" as Address;

function encodeUint256Result(value: bigint): `0x${string}` {
  return encodeFunctionResult({
    abi: sowBlueprintv0ABI,
    functionName: "getPintosLeftToSow",
    result: value,
  });
}

function encodeBlueprintTarget(target: Address): `0x${string}` {
  const pipe = encodeFunctionData({
    abi: diamondABI,
    functionName: "advancedPipe",
    args: [[{ target, callData: "0x271ecf12", clipboard: "0x0000" }], 0n],
  });
  return encodeFunctionData({
    abi: diamondABI,
    functionName: "advancedFarm",
    args: [[{ callData: pipe, clipboard: "0x" }]],
  });
}

function makeOrder(
  hash: `0x${string}`,
  target: Address | "malformed",
  total: bigint,
  min: bigint,
  isCancelled = false,
): TractorRequisitionEvent<SowBlueprintData> {
  return {
    requisition: {
      blueprint: {
        publisher: "0x3C43674dfa916d791614827a50353fe65227B7f3",
        data: target === "malformed" ? "0x1234" : encodeBlueprintTarget(target),
        operatorPasteInstrs: [],
        maxNonce: maxUint256,
        startTime: 0n,
        endTime: maxUint256,
      },
      blueprintHash: hash,
      signature: "0x",
    },
    blockNumber: 1,
    timestamp: 1,
    isCancelled,
    requisitionType: "sowBlueprintv0",
    decodedData: {
      sourceTokenIndices: [0],
      sowAmounts: {
        totalAmountToSow: total,
        totalAmountToSowAsString: String(total),
        minAmountToSowPerSeason: min,
        minAmountToSowPerSeasonAsString: String(min),
        maxAmountToSowPerSeason: total,
        maxAmountToSowPerSeasonAsString: String(total),
      },
      minTemp: 1_000_000n,
      minTempAsString: "1",
      maxPodlineLength: 1_000_000n,
      maxPodlineLengthAsString: "1",
      maxGrownStalkPerBdv: 10n ** 22n,
      maxGrownStalkPerBdvAsString: "10000000000000000",
      runBlocksAfterSunrise: 300n,
      runBlocksAfterSunriseAsString: "300",
      slippageRatio: 10n ** 18n,
      slippageRatioAsString: "1",
      operatorParams: {
        whitelistedOperators: [],
        tipAddress: "0x0000000000000000000000000000000000000000",
        operatorTipAmount: 6_000_000n,
        operatorTipAmountAsString: "6",
      },
      fromMode: FarmFromMode.INTERNAL,
    },
  };
}

describe("isSowOrderFulfilled", () => {
  test("treats unexecuted (0n), exact-min, partial-fill, and zero-min orders as unfulfilled", () => {
    expect(isSowOrderFulfilled(53_498_016_508n, 25_000_000n, 0n)).toBe(false);
    expect(isSowOrderFulfilled(53_498_016_508n, 25_000_000n, 53_228_818_444n)).toBe(false);
    expect(isSowOrderFulfilled(53_498_016_508n, 25_000_000n, 25_000_000n)).toBe(false);
    expect(isSowOrderFulfilled(100n, 0n, 1n)).toBe(false);
  });

  test("treats maxUint256 sentinel, sub-minimum dust, zero total, and unexecuted total < min as fulfilled", () => {
    expect(isSowOrderFulfilled(53_498_016_508n, 25_000_000n, maxUint256)).toBe(true);
    expect(isSowOrderFulfilled(53_498_016_508n, 25_000_000n, 24_999_999n)).toBe(true);
    expect(isSowOrderFulfilled(0n, 25_000_000n, 0n)).toBe(true);
    expect(isSowOrderFulfilled(10n, 25n, 0n)).toBe(true);
  });
});

describe("fetchFulfilledSowOrderHashes", () => {
  test("batches legacy, referral, and release targets via multicall and fails open on read/decode errors", async () => {
    const orders = [
      makeOrder("0x000000000000000000000000000000000000000000000000000000000000000A", LEGACY_SOW, 100n, 25n),
      makeOrder("0x000000000000000000000000000000000000000000000000000000000000000B", REFERRAL_SOW, 100n, 25n),
      makeOrder("0x000000000000000000000000000000000000000000000000000000000000000C", RELEASE_SOW, 100n, 25n),
      makeOrder("0x000000000000000000000000000000000000000000000000000000000000000D", RELEASE_SOW, 100n, 25n),
      makeOrder("0x000000000000000000000000000000000000000000000000000000000000000E", "malformed", 100n, 25n),
      makeOrder("0x000000000000000000000000000000000000000000000000000000000000000F", LEGACY_SOW, 100n, 25n, true),
    ];

    const multicall = vi.fn().mockResolvedValue([
      { status: "success", result: maxUint256 }, // A: completed sentinel -> fulfilled
      { status: "success", result: 10n }, // B: sub-min dust (10 < 25) -> fulfilled
      { status: "success", result: 80n }, // C: active partial fill -> keep
      { status: "failure", error: new Error("rpc hiccup") }, // D: failed read -> retried via call -> fails open
    ]);
    const call = vi.fn().mockRejectedValue(new Error("rpc hiccup"));

    const client = { multicall, call } as unknown as PublicClient;
    const fulfilled = await fetchFulfilledSowOrderHashes(client, orders);

    expect(multicall).toHaveBeenCalledOnce();
    expect(call).toHaveBeenCalledOnce();
    expect(call.mock.calls[0][0].batch).toBe(false);
    const sentContracts = multicall.mock.calls[0][0].contracts;
    expect(sentContracts).toHaveLength(4);
    expect(sentContracts.map((c: { address: Address }) => c.address)).toEqual([
      LEGACY_SOW,
      REFERRAL_SOW,
      RELEASE_SOW,
      RELEASE_SOW,
    ]);
    expect(fulfilled).toEqual(
      new Set([
        "0x000000000000000000000000000000000000000000000000000000000000000a",
        "0x000000000000000000000000000000000000000000000000000000000000000b",
      ]),
    );
  });

  test("retries only failed indices via unbatched eth_call on partial multicall batch failure", async () => {
    const orders = [
      makeOrder("0x0000000000000000000000000000000000000000000000000000000000000001", LEGACY_SOW, 100n, 25n),
      makeOrder("0x0000000000000000000000000000000000000000000000000000000000000002", REFERRAL_SOW, 100n, 25n),
      makeOrder("0x0000000000000000000000000000000000000000000000000000000000000003", RELEASE_SOW, 100n, 25n),
    ];

    // Simulate chunk 1 failing while chunk 2 succeeds (viem splits >1024B calldata)
    const multicall = vi.fn().mockResolvedValue([
      { status: "failure", error: new Error("chunk 1 failed") },
      { status: "failure", error: new Error("chunk 1 failed") },
      { status: "success", result: maxUint256 },
    ]);
    const call = vi
      .fn()
      .mockResolvedValueOnce({ data: encodeUint256Result(maxUint256) }) // 0x...01 recovered -> fulfilled
      .mockRejectedValueOnce(new Error("0x...02 still failing")); // 0x...02 fails open

    const client = { multicall, call } as unknown as PublicClient;
    const fulfilled = await fetchFulfilledSowOrderHashes(client, orders);

    expect(call).toHaveBeenCalledTimes(2);
    expect(call.mock.calls.map(([arg]) => arg.to)).toEqual([LEGACY_SOW, REFERRAL_SOW]);
    for (const [arg] of call.mock.calls) {
      expect(arg.batch).toBe(false);
    }
    expect(fulfilled).toEqual(
      new Set([
        "0x0000000000000000000000000000000000000000000000000000000000000001",
        "0x0000000000000000000000000000000000000000000000000000000000000003",
      ]),
    );
  });

  test("falls back to unbatched eth_call (batch: false) when multicall throws and fails open on call error", async () => {
    const orders = [
      makeOrder("0x0000000000000000000000000000000000000000000000000000000000000001", LEGACY_SOW, 100n, 25n),
      makeOrder("0x0000000000000000000000000000000000000000000000000000000000000002", RELEASE_SOW, 100n, 25n),
      makeOrder("0x0000000000000000000000000000000000000000000000000000000000000003", REFERRAL_SOW, 100n, 25n),
    ];

    const multicall = vi.fn().mockRejectedValue(new Error("Multicall3 not deployed"));
    const call = vi
      .fn()
      .mockResolvedValueOnce({ data: encodeUint256Result(maxUint256) })
      .mockResolvedValueOnce({ data: encodeUint256Result(0n) })
      .mockRejectedValueOnce(new Error("transient node error"));

    const client = { multicall, call } as unknown as PublicClient;
    const fulfilled = await fetchFulfilledSowOrderHashes(client, orders);

    expect(call).toHaveBeenCalledTimes(3);
    for (const [args] of call.mock.calls) {
      expect(args.batch).toBe(false);
    }
    expect(fulfilled).toEqual(new Set(["0x0000000000000000000000000000000000000000000000000000000000000001"]));
  });

  test("falls back to unbatched eth_call when viem multicall returns all failures on aggregate RPC error", async () => {
    const orders = [
      makeOrder("0x0000000000000000000000000000000000000000000000000000000000000001", LEGACY_SOW, 100n, 25n),
      makeOrder("0x0000000000000000000000000000000000000000000000000000000000000002", RELEASE_SOW, 100n, 25n),
    ];

    const multicall = vi.fn().mockResolvedValue([
      { status: "failure", error: new Error("aggregate multicall failed") },
      { status: "failure", error: new Error("aggregate multicall failed") },
    ]);
    const call = vi
      .fn()
      .mockResolvedValueOnce({ data: encodeUint256Result(10n) }) // dust -> fulfilled
      .mockResolvedValueOnce({ data: encodeUint256Result(50n) }); // active

    const client = { multicall, call } as unknown as PublicClient;
    const fulfilled = await fetchFulfilledSowOrderHashes(client, orders);

    expect(call).toHaveBeenCalledTimes(2);
    expect(call.mock.calls[0][0].batch).toBe(false);
    expect(call.mock.calls[1][0].batch).toBe(false);
    expect(fulfilled).toEqual(new Set(["0x0000000000000000000000000000000000000000000000000000000000000001"]));
  });

  test("skips fallback eth_call RPCs when the abort signal is triggered before multicall settles", async () => {
    const orders = [
      makeOrder("0x0000000000000000000000000000000000000000000000000000000000000001", LEGACY_SOW, 100n, 25n),
      makeOrder("0x0000000000000000000000000000000000000000000000000000000000000002", RELEASE_SOW, 100n, 25n),
    ];

    const controller = new AbortController();
    let resolveMulticall!: (value: unknown) => void;
    const multicall = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveMulticall = resolve;
        }),
    );
    const call = vi.fn();

    const client = { multicall, call } as unknown as PublicClient;
    const pending = fetchFulfilledSowOrderHashes(client, orders, controller.signal);

    controller.abort();
    resolveMulticall([
      { status: "failure", error: new Error("aggregate failed") },
      { status: "failure", error: new Error("aggregate failed") },
    ]);

    const fulfilled = await pending;
    expect(call).not.toHaveBeenCalled();
    expect(fulfilled.size).toBe(0);
  });
});
