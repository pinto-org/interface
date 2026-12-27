import { TV } from "@/classes/TokenValue";
import { abiSnippets } from "@/constants/abiSnippets";
import { PINTO, PINTO_USDC_TOKEN } from "@/constants/tokens";
import { beanstalkAddress } from "@/generated/contractHooks";
import { useSiloConvertResult } from "@/hooks/silo/useSiloConvertResult";
import { createConfig } from "@wagmi/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  type Hex,
  custom,
  decodeAbiParameters,
  decodeFunctionData,
  encodeAbiParameters,
  encodeFunctionResult,
  parseAbiParameters,
} from "viem";
import { base } from "viem/chains";
import { afterEach, expect, it, vi } from "vitest";
import { SiloConvert } from "./SiloConvert";
import { SiloConvertPriceCache } from "./SiloConvert.cache";
import { SiloConvertStrategizer } from "./siloConvert.strategizer";
import { DefaultConvertStrategy } from "./strategies/implementations";

vi.mock("@/state/useSiloData", () => ({
  useSiloData: () => ({
    tokenData: new Map([
      [PINTO_USDC_TOKEN[base.id], {}],
      [PINTO, { rewards: { seeds: TV.fromHuman(2, 6) } }],
    ]),
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

it("quotes both Deposits while leaving the full slippage-protected output in the wallet call", async () => {
  const lp = PINTO_USDC_TOKEN[base.id];
  const input = TV.fromHuman(1, lp.decimals);
  const pdv = TV.fromHuman(90, 6);
  const initial = pdv.reDecimal(16);
  const account = "0x1111111111111111111111111111111111111111";
  const deposit = {
    token: lp,
    id: 1n,
    idHex: "0x01",
    season: 1,
    stem: TV.ZERO,
    lastStem: TV.ZERO,
    stemTipForToken: TV.ZERO,
    amount: input,
    depositBdv: pdv,
    currentBdv: pdv,
    seeds: TV.ZERO,
    isGerminating: false,
    stalk: { initial, base: initial, total: initial, germinating: TV.ZERO, grown: TV.ZERO, grownSinceDeposit: TV.ZERO },
  };

  // The first eth_call quotes 100 Pinto. The second returns only the 90
  // carried at an older Stem, plus the observed change at the current tip.
  const output = (result: readonly Hex[]) =>
    encodeFunctionResult({
      abi: abiSnippets.advancedFarm,
      functionName: "advancedFarm",
      result,
    });
  const uint = (value: bigint) => encodeAbiParameters(parseAbiParameters("uint256"), [value]);
  const snapshot = (balance: bigint) => encodeAbiParameters(parseAbiParameters("uint256, uint256"), [balance, balance]);
  const request = vi.fn(async ({ method, params }) => {
    if (method !== "eth_call") throw new Error("Unexpected RPC method");
    const {
      args: [steps],
    } = decodeFunctionData({ abi: abiSnippets.advancedFarm, data: params[0].data });
    if (steps.length === 1) return output([uint(100_000_000n)]);
    expect(steps).toHaveLength(6);
    return output([
      uint(100n),
      uint(90n),
      snapshot(1_000_000n),
      encodeFunctionResult({
        abi: abiSnippets.silo.convert,
        functionName: "convert",
        result: [40n, input.toBigInt(), 90_000_000n, 90_000_000n, 90_000_000n],
      }),
      snapshot(11_000_000n),
      encodeFunctionResult({ abi: abiSnippets.advancedPipe, functionName: "advancedPipe", result: [] }),
    ]);
  });
  const config = createConfig({ chains: [base], transports: { [base.id]: custom({ request }, { retryCount: 0 }) } });
  const converter = new SiloConvert(beanstalkAddress[base.id], account, config, base.id);
  vi.spyOn(SiloConvertPriceCache.prototype, "update").mockResolvedValue();
  vi.spyOn(SiloConvertStrategizer.prototype, "strategize").mockResolvedValue([
    {
      source: lp,
      target: PINTO,
      convertType: "LPAndMain",
      strategies: [{ strategy: new DefaultConvertStrategy(lp, PINTO, converter.context), amount: input }],
    },
  ]);
  const [quote] = await converter.quote(lp, PINTO, [deposit], input, 0.25);
  expect(request).toHaveBeenCalledTimes(2);
  expect(quote.totalAmountOut.toBigInt()).toBe(100_000_000n);
  expect(quote.reducedResults.toBdv.toBigInt()).toBe(100_000_000n);
  expect(quote.results[0].twoSeasonBdv.toBigInt()).toBe(10_000_000n);
  expect(quote.workflow.getSteps()).toHaveLength(1);
  const {
    args: [data],
  } = decodeFunctionData({ abi: abiSnippets.silo.convert, data: quote.workflow.getSteps()[0].callData });
  const [, amountIn, minimum] = decodeAbiParameters(parseAbiParameters("uint256, uint256, uint256, address"), data);
  expect(amountIn).toBe(input.toBigInt());
  expect(minimum).toBe(99_750_000n);

  // A 95 PDV alternative would win if the preview counted only the 90 carried.
  const otherOutput = TV.fromHuman(95, 6);
  const alternative = {
    ...quote,
    totalAmountOut: otherOutput,
    results: [{ ...quote.results[0], toAmount: otherOutput, toBdv: otherOutput, twoSeasonBdv: TV.ZERO }],
  };
  function Preview() {
    const { results, sortedIndexes } = useSiloConvertResult(lp, PINTO, [alternative, quote]);
    expect(sortedIndexes).toEqual([1, 0]);
    expect(results?.[1].toSeed.eq(200)).toBe(true);
    expect(results?.[1].germinatingStalk.eq(10)).toBe(true);
    expect(results?.[1].toGrownStalk.toBigInt()).toBe(90_000_000n * 60n);
    expect(results?.[1].toTotalStalk.sub(results[1].toGrownStalk).eq(90)).toBe(true);
    return null;
  }
  renderToStaticMarkup(createElement(Preview));
});
