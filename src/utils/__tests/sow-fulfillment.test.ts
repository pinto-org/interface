import { diamondABI } from "@/constants/abi/diamondABI";
import type { TractorRequisitionEvent } from "@/lib/Tractor/core";
import { fetchFulfilledSowOrderHashes, isSowOrderFulfilled } from "@/lib/Tractor/sowOrder/sowFulfillment";
import type { SowBlueprintData } from "@/lib/Tractor/sowOrder/tractor-sow-types";
import { FarmFromMode } from "@/utils/types";
import { type Address, type PublicClient, encodeFunctionData, maxUint256 } from "viem";
import { describe, expect, test, vi } from "vitest";

const LEGACY_SOW = "0xbb0a41927895F8ca2b4ECCc659ba158735fCF28B" as Address;
const RELEASE_SOW = "0xEAa2412af3E79Ab1f26D0D633755BA975292D7D9" as Address;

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
  test("treats unexecuted (0n), exact-min, and partial-fill orders as unfulfilled", () => {
    expect(isSowOrderFulfilled(53_498_016_508n, 25_000_000n, 0n)).toBe(false);
    expect(isSowOrderFulfilled(53_498_016_508n, 25_000_000n, 53_228_818_444n)).toBe(false);
    expect(isSowOrderFulfilled(53_498_016_508n, 25_000_000n, 25_000_000n)).toBe(false);
  });

  test("treats maxUint256 sentinel, sub-minimum dust, and zero total as fulfilled", () => {
    expect(isSowOrderFulfilled(53_498_016_508n, 25_000_000n, maxUint256)).toBe(true);
    expect(isSowOrderFulfilled(53_498_016_508n, 25_000_000n, 24_999_999n)).toBe(true);
    expect(isSowOrderFulfilled(0n, 25_000_000n, 0n)).toBe(true);
  });
});

describe("fetchFulfilledSowOrderHashes", () => {
  test("batches legacy and release targets via multicall and fails open on read/decode errors", async () => {
    const orders = [
      makeOrder("0x000000000000000000000000000000000000000000000000000000000000000A", LEGACY_SOW, 100n, 25n),
      makeOrder("0x000000000000000000000000000000000000000000000000000000000000000B", LEGACY_SOW, 100n, 25n),
      makeOrder("0x000000000000000000000000000000000000000000000000000000000000000C", RELEASE_SOW, 100n, 25n),
      makeOrder("0x000000000000000000000000000000000000000000000000000000000000000D", RELEASE_SOW, 100n, 25n),
      makeOrder("0x000000000000000000000000000000000000000000000000000000000000000E", "malformed", 100n, 25n),
      makeOrder("0x000000000000000000000000000000000000000000000000000000000000000F", LEGACY_SOW, 100n, 25n, true),
    ];

    const multicall = vi.fn().mockResolvedValue([
      { status: "success", result: maxUint256 }, // A: completed sentinel -> fulfilled
      { status: "success", result: 10n }, // B: sub-min dust (10 < 25) -> fulfilled
      { status: "success", result: 80n }, // C: active partial fill -> keep
      { status: "failure", error: new Error("rpc hiccup") }, // D: failed read -> fail open (keep)
    ]);

    const client = { multicall } as unknown as PublicClient;
    const fulfilled = await fetchFulfilledSowOrderHashes(client, orders);

    expect(multicall).toHaveBeenCalledOnce();
    const sentContracts = multicall.mock.calls[0][0].contracts;
    expect(sentContracts).toHaveLength(4);
    expect(sentContracts.map((c: { address: Address }) => c.address)).toEqual([
      LEGACY_SOW,
      LEGACY_SOW,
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

  test("falls back to individual readContract calls when multicall is unavailable", async () => {
    const orders = [
      makeOrder("0x0000000000000000000000000000000000000000000000000000000000000001", LEGACY_SOW, 100n, 25n),
      makeOrder("0x0000000000000000000000000000000000000000000000000000000000000002", RELEASE_SOW, 100n, 25n),
    ];

    const multicall = vi.fn().mockRejectedValue(new Error("Multicall3 not deployed"));
    const readContract = vi.fn().mockResolvedValueOnce(maxUint256).mockResolvedValueOnce(0n);

    const client = { multicall, readContract } as unknown as PublicClient;
    const fulfilled = await fetchFulfilledSowOrderHashes(client, orders);

    expect(readContract).toHaveBeenCalledTimes(2);
    expect(fulfilled).toEqual(new Set(["0x0000000000000000000000000000000000000000000000000000000000000001"]));
  });
});
