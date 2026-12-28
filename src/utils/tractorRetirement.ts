import { type Hex, decodeFunctionData, parseAbi } from "viem";

// Base block 75,996,939, PCM nonce 33, eight TractorPipePolicySet deletions.
// https://basescan.org/tx/0x19a7a7ed7ca154cf961cd0b9061e118993ea06e92b61cd829bfc9b45dcf777b6
// These are signed target/selector pairs. Historical event lists must retain the old deployments.
// If a later policy restores one, update this list when releasing the corresponding UI.
const retired = new Map<string, Hex>([
  ["0x5167ae1ff37be08d9cc9188c7e64db228b6f06ca", "0x0fd2f3ed"],
  ["0xbb0a41927895f8ca2b4eccc659ba158735fcf28b", "0x3ca8e1b2"],
  ["0xd9df9c4c0160401702de1771aaaad886e2375f65", "0xd3936ead"],
  ["0x0d2738867b08102b5dc1a3c4c29e7a9dcfd1576d", "0x271ecf12"],
  ["0x189b68ec3490611d1820476bbd96a25fb8966dce", "0x0fd2f3ed"],
  ["0xeaa2412af3e79ab1f26d0d633755ba975292d7d9", "0x271ecf12"],
  ["0x714edc3051be4e7533799b1e735f634583dc3c3d", "0xd3936ead"],
  ["0xdc9c77cf7c7ff7f78594e140efc308c23279b9d3", "0xa58acd60"],
]);

const wrappers = parseAbi([
  "function advancedFarm((bytes callData, bytes clipboard)[] calls)",
  "function farm(bytes[] calls)",
  "function advancedPipe((address target, bytes callData, bytes clipboard)[] pipes, uint256 value)",
  "function multiPipe((address target, bytes data)[] pipes)",
  "function pipe((address target, bytes data) p)",
  "function etherPipe((address target, bytes data) p, uint256 value)",
]);

const matches = (address: string, calldata: Hex) =>
  retired.get(address.toLowerCase()) === calldata.slice(0, 10).toLowerCase();

function containsRetiredCall(data: Hex, depth: number): boolean {
  if (!data || data.length < 10 || depth > 4) return false;
  try {
    const call = decodeFunctionData({ abi: wrappers, data });
    switch (call.functionName) {
      case "advancedFarm":
        return call.args[0].some((step) => containsRetiredCall(step.callData, depth + 1));
      case "farm":
        return call.args[0].some((step) => containsRetiredCall(step, depth + 1));
      case "advancedPipe":
        return call.args[0].some((step) => matches(step.target, step.callData));
      case "multiPipe":
        return call.args[0].some((step) => matches(step.target, step.data));
      case "pipe":
      case "etherPipe":
        return matches(call.args[0].target, call.args[0].data);
    }
  } catch {
    // Other Farm steps may use unrelated ABIs. Never infer retirement from arbitrary bytes.
    return false;
  }
}

/** Absence from this snapshot does not establish eligibility. All existing checks still apply. */
export function usesRetiredTractorRoute(data: Hex) {
  return containsRetiredCall(data, 0);
}

export function includeTractorRoute(
  data: Hex,
  options: { cancelled?: boolean; filterOutCompleted?: boolean },
): boolean {
  // History and cancellation views still need the original signed order, amounts and counters.
  return options.cancelled === true || options.filterOutCompleted === false || !usesRetiredTractorRoute(data);
}
