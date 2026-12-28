import { diamondABI } from "@/constants/abi/diamondABI";
import { includeTractorRoute, usesRetiredTractorRoute } from "@/utils/tractorRetirement";
import { type Address, type Hex, encodeFunctionData } from "viem";
import { expect, it } from "vitest";

// Independent cases transcribed from the verified Safe payload and retained policy list.
const removed = [
  ["0x5167ae1ff37be08d9cc9188c7e64db228b6f06ca", "0x0fd2f3ed"],
  ["0xbb0a41927895f8ca2b4eccc659ba158735fcf28b", "0x3ca8e1b2"],
  ["0xd9df9c4c0160401702de1771aaaad886e2375f65", "0xd3936ead"],
  ["0x0d2738867b08102b5dc1a3c4c29e7a9dcfd1576d", "0x271ecf12"],
  ["0x189b68ec3490611d1820476bbd96a25fb8966dce", "0x0fd2f3ed"],
  ["0xeaa2412af3e79ab1f26d0d633755ba975292d7d9", "0x271ecf12"],
  ["0x714edc3051be4e7533799b1e735f634583dc3c3d", "0xd3936ead"],
  ["0xdc9c77cf7c7ff7f78594e140efc308c23279b9d3", "0xa58acd60"],
] as const;
const retained = [
  ["0xfb90d736384f4f8cbcd50a272289d530664a6af7", "0x0fd2f3ed"],
  ["0x0d5ce2b3bc4518a3bb1d87bf082ea2e9cb836b99", "0x271ecf12"],
  ["0x7ce3e74bf8dd4e6ca363ff9dc12318d841be5ad1", "0xd3936ead"],
  ["0xe82c3291be858fbe623a76e273d675b9ae049bbb", "0x271ecf12"],
  ["0x81da894078cd9b0b2605872341ba78f1271b034a", "0x47a59671"],
  ["0x81da894078cd9b0b2605872341ba78f1271b034a", "0x298d92f9"],
  ["0x87ffa775c6c68c452ca6c8baabb381760f0e0845", "0x47a59671"],
  ["0x87ffa775c6c68c452ca6c8baabb381760f0e0845", "0x298d92f9"],
  ["0x35ac5018678a4b385c7789dfbe1fdfbda300d293", "0xa58acd60"],
] as const;

const pipe = (...steps: (readonly [Address, Hex])[]) =>
  encodeFunctionData({
    abi: diamondABI,
    functionName: "advancedPipe",
    args: [steps.map(([target, callData]) => ({ target, callData, clipboard: "0x0000" as const })), 0n],
  });
const farm = (...steps: Hex[]) =>
  encodeFunctionData({
    abi: diamondABI,
    functionName: "advancedFarm",
    args: [steps.map((callData) => ({ callData, clipboard: "0x" as const }))],
  });

it.each(removed)("retired target %s at %s appears only in history", (target, selector) => {
  const signed = pipe([target, selector]);
  expect(usesRetiredTractorRoute(signed)).toBe(true);
  expect(includeTractorRoute(farm(signed), {})).toBe(false);
  expect(includeTractorRoute(farm(signed), { filterOutCompleted: false })).toBe(true);
  expect(includeTractorRoute(farm(signed), { cancelled: true })).toBe(true);
  expect(usesRetiredTractorRoute(farm(pipe([target, "0x12345678"])))).toBe(false);
});

it.each(retained)("keeps current target %s at %s", (target, selector) => {
  expect(includeTractorRoute(farm(pipe([target, selector])), {})).toBe(true);
});

it("looks at every signed Farm step and Pipe target instead of matching addresses in arbitrary bytes", () => {
  expect(usesRetiredTractorRoute(farm("0xdeadbeef", pipe(retained[1], removed[3])))).toBe(true);
  const [target, selector] = removed[3];
  const [current, entry] = retained[1];
  expect(usesRetiredTractorRoute(farm(pipe([current, `${entry}${target.slice(2)}${selector.slice(2)}`])))).toBe(false);
  expect(usesRetiredTractorRoute("0xb452c7ae")).toBe(false);
  expect(usesRetiredTractorRoute("0x")).toBe(false);
});

it("recognizes a Pipe step inside Farm, including multicalls and etherPipe", () => {
  const [target, data] = removed[1];
  const single = encodeFunctionData({ abi: diamondABI, functionName: "pipe", args: [{ target, data }] });
  const multiple = encodeFunctionData({ abi: diamondABI, functionName: "multiPipe", args: [[{ target, data }]] });
  const paid = encodeFunctionData({ abi: diamondABI, functionName: "etherPipe", args: [{ target, data }, 0n] });
  for (const step of [single, multiple, paid]) {
    const outer = encodeFunctionData({ abi: diamondABI, functionName: "farm", args: [["0x12345678", step]] });
    expect(usesRetiredTractorRoute(outer)).toBe(true);
  }
});
