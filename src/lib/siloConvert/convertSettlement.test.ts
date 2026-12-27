import { Clipboard } from "@/classes/Clipboard";
import { diamondABI } from "@/constants/abi/diamondABI";
import { abiSnippets } from "@/constants/abiSnippets";
import {
  decodeFunctionData,
  encodeAbiParameters,
  encodeFunctionData,
  encodeFunctionResult,
  parseAbiParameters,
} from "viem";
import { describe, expect, it } from "vitest";
import { buildConvertPreview, decodeConvertPreview } from "./convertSettlement";

const account = "0x1111111111111111111111111111111111111111";
const source = "0x2222222222222222222222222222222222222222";
const target = "0x3333333333333333333333333333333333333333";
const tip = 100n;
const stem = (n: bigint) => encodeAbiParameters(parseAbiParameters("int96"), [n]);
const deposit = (amount: bigint, pdv: bigint) =>
  encodeAbiParameters(parseAbiParameters("uint256, uint256"), [amount, pdv]);
const header = [stem(tip), stem(90n), deposit(700n, 400n)];
const convert = (toStem: bigint, toAmount: bigint, toBdv: bigint) =>
  encodeFunctionResult({
    abi: abiSnippets.silo.convert,
    functionName: "convert",
    result: [toStem, 1_000n, toAmount, 500n, toBdv],
  });
const minOut = 925n;
const direct = {
  callData: encodeFunctionData({
    abi: abiSnippets.silo.convert,
    functionName: "convert",
    args: [
      encodeAbiParameters(parseAbiParameters("uint256, uint256, uint256, address"), [5n, 1_000n, minOut, target]),
      [1n],
      [1_000n],
    ],
  }),
  clipboard: Clipboard.encode([]),
};
const pipeline = {
  callData: encodeFunctionData({
    abi: abiSnippets.silo.pipelineConvert,
    functionName: "pipelineConvert",
    args: [
      source,
      [1n],
      [1_000n],
      target,
      [{ target, callData: "0x01020304", clipboard: Clipboard.encodeSlot(0, 0, 1) }],
    ],
  }),
  clipboard: Clipboard.encode([]),
};

describe("PI-18 Convert preview", () => {
  it("only augments the simulation, preserving the wallet calldata, minimum output and nested clipboard", () => {
    const steps = Object.freeze([Object.freeze(direct), Object.freeze(pipeline)]);
    const { calls, indexes } = buildConvertPreview(steps, [0, 1], account, target);
    expect(indexes).toEqual([3, 5]);
    expect(calls[3]).toEqual(direct);
    expect(calls[5]).toEqual(pipeline);
    expect(steps).toEqual([direct, pipeline]);
    expect(
      calls.slice(0, 2).map((c) => decodeFunctionData({ abi: diamondABI, data: c.callData }).functionName),
    ).toEqual(["stemTipForToken", "getGerminatingStem"]);
    for (const i of [2, 4, 6]) {
      expect(decodeFunctionData({ abi: diamondABI, data: calls[i].callData })).toMatchObject({
        functionName: "getDeposit",
        args: [account, target, 0n],
      });
      expect(calls[i].clipboard).toBe(Clipboard.encodeSlot(0, 0, 2));
    }
  });

  it("adds fresh output to a direct Convert without assigning it historical growth or counting the previous Deposit", () => {
    const [result] = decodeConvertPreview([...header, convert(40n, 900n, 500n), deposit(800n, 450n)], [3], "LPAndMain");
    expect(result).toMatchObject({
      toAmount: 1000n,
      toBdv: 550n,
      fromAmount: 1000n,
      fromBdv: 500n,
      grownStalk: 30_000n,
      oneSeasonBdv: 0n,
      twoSeasonBdv: 50n,
    });
  });

  it("counts a Pipeline result at the tip only once, whether merged or fresh-only", () => {
    const [result] = decodeConvertPreview(
      [...header, convert(tip, 980n, 500n), deposit(1680n, 900n)],
      [3],
      "LP2MainPipeline",
    );
    expect(result).toMatchObject({ toAmount: 980n, toBdv: 500n, twoSeasonBdv: 500n, grownStalk: 0n });
  });

  it("preserves separate strategy outputs, partial germination and transfer offsets", () => {
    const steps = [direct, pipeline, pipeline];
    const { indexes } = buildConvertPreview(steps, [1, 2], account, target);
    expect(indexes).toEqual([4, 6]);
    const results = decodeConvertPreview(
      [...header, "0x", convert(90n, 820n, 410n), deposit(880n, 490n), convert(-2n, 600n, 300n), deposit(920n, 510n)],
      indexes,
      "LP2LP",
    );
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      toAmount: 1000n,
      toBdv: 500n,
      oneSeasonBdv: 410n,
      twoSeasonBdv: 90n,
      grownStalk: 4100n,
    });
    expect(results[1]).toMatchObject({
      toAmount: 640n,
      toBdv: 320n,
      oneSeasonBdv: 0n,
      twoSeasonBdv: 20n,
      grownStalk: 30600n,
    });
  });

  it("leaves unsplit quotes unchanged and uses integer precision", () => {
    const n = 2n ** 72n;
    const [result] = decodeConvertPreview([...header, convert(-1n, n, 500n), deposit(700n, 400n)], [3], "LPAndMain");
    expect(result).toMatchObject({ toAmount: n, toBdv: 500n, oneSeasonBdv: 0n, twoSeasonBdv: 0n, grownStalk: 50_500n });
  });

  it("rejects incomplete or inconsistent simulations instead of underquoting", () => {
    expect(() => decodeConvertPreview([...header, convert(40n, 800n, 500n)], [3], "LPAndMain")).toThrow();
    expect(() =>
      decodeConvertPreview([...header, convert(40n, 800n, 500n), deposit(699n, 399n)], [3], "LPAndMain"),
    ).toThrow();
    expect(() =>
      decodeConvertPreview([...header, convert(tip, 800n, 500n), deposit(701n, 402n)], [3], "LP2LP"),
    ).toThrow();
    expect(() =>
      buildConvertPreview([{ ...direct, clipboard: Clipboard.encodeSlot(0, 0, 1) }], [0], account, target),
    ).toThrow();
  });
});
