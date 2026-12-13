import { correlateAutoConvertedPintoDeposits } from "@/hooks/useAutoConvertedPintoDeposits";
import type { Address } from "viem";
import { describe, expect, it } from "vitest";

const ACCOUNT: Address = "0x539fFBC53d6cFF49b03eda2365eA36faa3DaFF39";
const PINTO: Address = "0xb170000aeeFa790fa61D6e837d1035906839a3c8";
const WELL_ETH: Address = "0x3e111115A82dF6190e36ADf0d552880663A4dBF1";
const WELL_USDC: Address = "0x3e1133aC082716DDC3114bbEFEeD8B1731eA9cb1";

describe("correlateAutoConvertedPintoDeposits", () => {
  it("matches AutoConvertPosition to its preceding Pinto AddDeposit stem and calculates exact conversion price", () => {
    const map = correlateAutoConvertedPintoDeposits({
      addDepositLogs: [
        // Unrelated user deposit in a different tx
        {
          blockNumber: 100n,
          logIndex: 5,
          transactionHash: "0xmanual",
          account: ACCOUNT,
          token: PINTO,
          stem: 111n,
          amount: 500_000_000n,
          bdv: 500_000_000n,
        },
        // AutoConvert destination deposit in tx 0xac1
        {
          blockNumber: 105n,
          logIndex: 61,
          transactionHash: "0xac1",
          account: ACCOUNT,
          token: PINTO,
          stem: 72634009044n,
          amount: 1_186_697_443n,
          bdv: 1_186_697_443n,
        },
      ],
      positionLogs: [
        {
          blockNumber: 105n,
          logIndex: 63,
          transactionHash: "0xac1",
          autoConvertCycleId: 1,
          account: ACCOUNT,
          well: WELL_ETH,
          sourceStem: 9729307546n,
          lpAmount: 2_312_469_973_583_290_987n,
          beanAmount: 1_186_697_443n,
          bdv: 468_731_936n,
        },
      ],
      wellLogs: [
        {
          blockNumber: 105n,
          logIndex: 64,
          transactionHash: "0xac1",
          autoConvertCycleId: 1,
          observationSeason: 17306,
          well: WELL_ETH,
          beanAmount: 1_186_697_443n,
          currentPriceWad: 38_650_218_370_684_975n,
          postPriceWad: 38_742_240_783_023_605n,
          valueUsd: 45_894_312n,
        },
      ],
    });

    expect(map.has("111")).toBe(false);
    const origin = map.get("72634009044");
    expect(origin).toBeDefined();
    expect(origin?.latestSeason).toBe(17306);
    expect(origin?.latestSourceWell).toBe(WELL_ETH);
    // 45_894_312 / 1_186_697_443 ≈ $0.038674
    const priceNum = Number(origin!.averagePriceWad) / 1e18;
    expect(priceNum).toBeGreaterThan(0.03865);
    expect(priceNum).toBeLessThan(0.03875);
  });

  it("computes weighted average conversion price when multiple AutoConverts land on the same Pinto stem", () => {
    const map = correlateAutoConvertedPintoDeposits({
      addDepositLogs: [
        {
          blockNumber: 110n,
          logIndex: 10,
          transactionHash: "0xtx1",
          account: ACCOUNT,
          token: PINTO,
          stem: 999n,
          amount: 100_000_000n,
          bdv: 100_000_000n,
        },
        {
          blockNumber: 111n,
          logIndex: 10,
          transactionHash: "0xtx2",
          account: ACCOUNT,
          token: PINTO,
          stem: 999n,
          amount: 300_000_000n,
          bdv: 300_000_000n,
        },
      ],
      positionLogs: [
        {
          blockNumber: 110n,
          logIndex: 12,
          transactionHash: "0xtx1",
          autoConvertCycleId: 1,
          account: ACCOUNT,
          well: WELL_ETH,
          sourceStem: 1n,
          lpAmount: 10n,
          beanAmount: 100_000_000n,
          bdv: 100_000_000n,
        },
        {
          blockNumber: 111n,
          logIndex: 12,
          transactionHash: "0xtx2",
          autoConvertCycleId: 1,
          account: ACCOUNT,
          well: WELL_USDC,
          sourceStem: 2n,
          lpAmount: 20n,
          beanAmount: 300_000_000n,
          bdv: 300_000_000n,
        },
      ],
      wellLogs: [
        {
          blockNumber: 110n,
          logIndex: 13,
          transactionHash: "0xtx1",
          autoConvertCycleId: 1,
          observationSeason: 17305,
          well: WELL_ETH,
          beanAmount: 100_000_000n,
          currentPriceWad: 40_000_000_000_000_000n,
          postPriceWad: 40_000_000_000_000_000n,
          valueUsd: 4_000_000n, // $0.04
        },
        {
          blockNumber: 111n,
          logIndex: 13,
          transactionHash: "0xtx2",
          autoConvertCycleId: 1,
          observationSeason: 17306,
          well: WELL_USDC,
          beanAmount: 300_000_000n,
          currentPriceWad: 80_000_000_000_000_000n,
          postPriceWad: 80_000_000_000_000_000n,
          valueUsd: 24_000_000n, // $0.08
        },
      ],
    });

    const origin = map.get("999");
    expect(origin?.events).toHaveLength(2);
    expect(origin?.latestSeason).toBe(17306);
    expect(origin?.latestSourceWell).toBe(WELL_USDC);
    // Weighted avg: (100 * 0.04 + 300 * 0.08) / 400 = 0.07
    expect(Number(origin!.averagePriceWad) / 1e18).toBeCloseTo(0.07, 6);
  });
});
