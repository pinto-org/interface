import { HighlightedCallData } from "@/components/Tractor/HighlightedCallData";
import { diamondABI } from "@/constants/abi/diamondABI";
import { mowPlantHarvestABI, sowTimestampABI, sowTimestampReferralABI } from "@/constants/abi/tractorOrderTypesABI";
import { MORNING_AUCTION_BLOCKS, MORNING_AUCTION_DURATION } from "@/constants/morning";
import { decodeSowTractorData, decodeTractorBlueprint, unwrapSowBlueprintData } from "@/lib/Tractor";
import { decodeBlueprintCallData } from "@/lib/Tractor/blueprint-decoders";
import { renderToStaticMarkup } from "react-dom/server";
import { type Hex, encodeFunctionData, zeroAddress } from "viem";
import { base } from "viem/chains";
import { expect, test } from "vitest";

const SOW_TIMESTAMP = "0x81Da894078CD9B0b2605872341bA78f1271B034a";
const SOW_REDEMPTION_TIMESTAMP = "0x87fFA775c6c68c452cA6C8baABB381760F0E0845";
const MOW_PLANT_HARVEST = "0x35ac5018678a4b385c7789DfBe1FDfbDA300d293";
const referral = "0x0000000000000000000000000000000000000001";

const wrap = (target: Hex, callData: Hex) => {
  const pipe = encodeFunctionData({
    abi: diamondABI,
    functionName: "advancedPipe",
    args: [[{ target, callData, clipboard: "0x0000" }], 0n],
  });
  return encodeFunctionData({
    abi: diamondABI,
    functionName: "advancedFarm",
    args: [[{ callData: pipe, clipboard: "0x" }]],
  });
};

const opParams = { whitelistedOperators: [], tipAddress: zeroAddress, operatorTipAmount: 200_000n } as const;
const sowOrder = (runSecondsAfterSunrise: bigint) => ({
  sowParams: {
    sourceTokenIndices: [0],
    sowAmounts: {
      totalAmountToSow: 9_000_000n,
      minAmountToSowPerSeason: 1_000_000n,
      maxAmountToSowPerSeason: 5_000_000n,
    },
    minTemp: 1_000_000n,
    maxPodlineLength: 90_000_000_000_000n,
    maxGrownStalkPerBdv: 10n ** 24n,
    runSecondsAfterSunrise,
    slippageRatio: 10n ** 18n,
  },
  opParams,
});

const timestampOrder = (seconds: bigint, target: Hex = SOW_TIMESTAMP) =>
  wrap(target, encodeFunctionData({ abi: sowTimestampABI, args: [sowOrder(seconds)] }));
const timestampReferralOrder = (seconds: bigint) =>
  wrap(
    SOW_TIMESTAMP,
    encodeFunctionData({ abi: sowTimestampReferralABI, args: [{ params: sowOrder(seconds), referral }] }),
  );
const mowPlantHarvestOrder = wrap(
  MOW_PLANT_HARVEST,
  encodeFunctionData({
    abi: mowPlantHarvestABI,
    args: [
      {
        mowPlantHarvestParams: {
          minMowAmount: 11n,
          minTwaDeltaB: 12n,
          minPlantAmount: 13n,
          fieldHarvestConfigs: [{ fieldId: 1n, minHarvestAmount: 14n }],
          sourceTokenIndices: [255],
          maxGrownStalkPerBdv: 15n,
          slippageRatio: 16n,
        },
        opParams: { baseOpParams: opParams, mowTipAmount: 21n, plantTipAmount: 22n, harvestTipAmount: 23n },
      },
    ],
  }),
);

test("the entry points match the deployed Blueprints", () => {
  const selector = (data: Hex) => decodeBlueprintCallData(data)?.functionName;
  expect(timestampOrder(1n)).toContain("47a59671");
  expect(timestampReferralOrder(1n)).toContain("298d92f9");
  expect(mowPlantHarvestOrder).toContain("a58acd60");
  expect(selector(timestampOrder(1n))).toBe("sowBlueprintTimestamp");
  expect(selector(timestampReferralOrder(1n))).toBe("sowBlueprintTimestampReferral");
  expect(selector(mowPlantHarvestOrder)).toBe("mowPlantHarvestBlueprint");
});

test.each([SOW_TIMESTAMP, SOW_REDEMPTION_TIMESTAMP] as const)("timestamp orders for %s are Sow orders", (target) => {
  const data = timestampOrder(30n, target);
  const expected = {
    sowAmounts: { totalAmountToSow: 9_000_000n },
    runSecondsAfterSunrise: 30n,
    runBlocksAfterSunrise: 150n,
  };
  expect(decodeSowTractorData(data)).toMatchObject(expected);
  expect(decodeTractorBlueprint(data)).toMatchObject({ type: "sowBlueprintv0", data: expected });
});

test("timestamp orders with a referral keep the referral address", () => {
  const data = timestampReferralOrder(30n);
  expect(decodeSowTractorData(data, base.id)).toMatchObject({ referralAddress: referral });
  expect(unwrapSowBlueprintData(decodeSowTractorData(data))).toMatchObject({ runSecondsAfterSunrise: 30n });
  expect(decodeTractorBlueprint(data)).toMatchObject({ type: "sowBlueprintv0", data: { runSecondsAfterSunrise: 30n } });
});

test("waits in seconds and in blocks agree on the Morning Auction", () => {
  const blocks = (seconds: number) =>
    Number(unwrapSowBlueprintData(decodeSowTractorData(timestampOrder(BigInt(seconds))))?.runBlocksAfterSunrise);
  expect(blocks(0)).toBe(0);
  expect(blocks(MORNING_AUCTION_DURATION - 1)).toBeLessThan(MORNING_AUCTION_BLOCKS);
  expect(blocks(MORNING_AUCTION_DURATION)).toBe(MORNING_AUCTION_BLOCKS);
});

test("Mow, Plant and Harvest orders are never taken for a Sow or Convert order", () => {
  expect(decodeTractorBlueprint(mowPlantHarvestOrder)).toBeNull();
  expect(decodeSowTractorData(mowPlantHarvestOrder)).toBeNull();
});

test("the decoded call shows the signed function and its values", () => {
  const show = (data: Hex) =>
    renderToStaticMarkup(<HighlightedCallData blueprintData={data} targetData={data} decodeAbi />).replace(
      /<[^>]+>/g,
      " ",
    );
  expect(show(timestampOrder(30n))).toMatch(/Function: sowBlueprintTimestamp .*runSecondsAfterSunrise: 30 /);
  expect(show(timestampOrder(30n))).not.toContain("runBlocksAfterSunrise");
  expect(show(timestampReferralOrder(31n))).toMatch(
    /Function: sowBlueprintTimestampReferral .*runSecondsAfterSunrise: 31 /,
  );
  const mow = show(mowPlantHarvestOrder);
  expect(mow).toMatch(/minMowAmount: 11 .*minTwaDeltaB: 12 .*minPlantAmount: 13 .*fieldId: 1, minHarvestAmount: 14 /);
  expect(mow).toMatch(/operatorTipAmount: 200000 .*mowTipAmount: 21 .*plantTipAmount: 22 .*harvestTipAmount: 23 /);
});
