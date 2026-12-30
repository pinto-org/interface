import { transformSowOrderToUnified } from "@/components/Tractor/farmer-orders/TractorFarmerMixedOrders.utils";
import { getTokenIndexesFromTractorTokenStrategy, tractorTokenStrategyUtil } from "@/lib/Tractor/core/token-strategy";
import { createSowTractorData, decodeSowTractorData } from "@/lib/Tractor/sowOrder/tractor-sow";
import { unwrapSowBlueprintData } from "@/lib/Tractor/sowOrder/tractor-sow";
import { getTokenNameByIndex } from "@/utils/token";
import type { PublicClient } from "viem";
import { expect, test, vi } from "vitest";

vi.mock("@/utils/tractorDeployment", async (original) => ({
  ...(await original<object>()),
  assertTractorDeploymentReady: vi.fn(),
}));

const client = {} as PublicClient;

// LOWEST_SEED_STRATEGY() and LOWEST_PRICE_STRATEGY() of the deployed SiloHelpers
// 0x5F889d9D2282e8c97C2F9B606C97bdF3133b51a4, which every order type uses.
const strategies = [
  { type: "LOWEST_SEEDS", index: 254, name: "PINTO Seeds", listed: "Lowest Seeds" },
  { type: "LOWEST_PRICE", index: 255, name: "PINTO Price", listed: "Best Price" },
] as const;

test.each(strategies)("$type is $index, as the contract defines it", async ({ type, index, name }) => {
  await expect(getTokenIndexesFromTractorTokenStrategy(client, { type })).resolves.toEqual([index]);
  expect(tractorTokenStrategyUtil.getStrategyFromIndicies([index])).toBe(type);
  expect(tractorTokenStrategyUtil.getSowOrderTokenStrategy([index])).toBe(type);
  expect(getTokenNameByIndex(index)).toBe(name);
});

test.each(strategies)("a Sow order with $type signs $index and is listed with that choice", async (strategy) => {
  const { data } = await createSowTractorData({
    totalAmountToSow: "100",
    temperature: "10",
    minAmountPerSeason: "1",
    maxAmountToSowPerSeason: "10",
    maxPodlineLength: "1000",
    maxGrownStalkPerBdv: "10",
    runBlocksAfterSunrise: "0",
    operatorTip: "0.1",
    whitelistedOperators: [],
    tokenStrategy: { type: strategy.type },
    publicClient: client,
    protocolAddress: "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f",
  });

  const decodedData = unwrapSowBlueprintData(decodeSowTractorData(data));
  expect(decodedData?.sourceTokenIndices).toEqual([strategy.index]);
  expect(decodedData?.slippageRatio).toBe(10n ** 16n);

  const order = transformSowOrderToUnified({ decodedData, requisition: { blueprint: {} } } as never, []);
  expect(order.orderData).toMatchObject({ type: "sow", strategy: strategy.listed });
});
