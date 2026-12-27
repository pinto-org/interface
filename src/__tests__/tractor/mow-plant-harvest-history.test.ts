import { diamondABI } from "@/constants/abi/diamondABI";
import { mowPlantHarvestABI } from "@/constants/abi/tractorOrderTypesABI";
import { TIME_TO_BLOCKS } from "@/constants/blocks";
import { MOW_PLANT_HARVEST_BLUEPRINT, MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK } from "@/constants/tractorDeployments";
import { fetchMowPlantHarvestHistory, isMowPlantHarvestBlueprint } from "@/lib/Tractor/events/mow-plant-harvest";
import { type Hex, type PublicClient, encodeFunctionData, getAddress, zeroAddress } from "viem";
import { afterEach, expect, test, vi } from "vitest";

const publisher = "0xabcdef1234567890abcdef1234567890abcdef12";
const diamond = "0x0000000000000000000000000000000000000001";
const blueprintHash = `0x${"ab".repeat(32)}` as Hex;
const transactionHash = `0x${"cd".repeat(32)}` as Hex;
const latest = MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK + TIME_TO_BLOCKS.minute * 3n;
const lastUpdated = Number(latest) - 1;
const callData = encodeFunctionData({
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
      opParams: {
        baseOpParams: { whitelistedOperators: [], tipAddress: zeroAddress, operatorTipAmount: 200_000n },
        mowTipAmount: 21n,
        plantTipAmount: 22n,
        harvestTipAmount: 23n,
      },
    },
  ],
});
const call = { target: MOW_PLANT_HARVEST_BLUEPRINT, callData, clipboard: "0x0000" } as const;
function wrap(calls: { target: Hex; callData: Hex; clipboard: Hex }[], value = 0n, repeat = false) {
  const pipe = encodeFunctionData({ abi: diamondABI, functionName: "advancedPipe", args: [calls, value] });
  const step = { callData: pipe, clipboard: "0x" } as const;
  return encodeFunctionData({ abi: diamondABI, functionName: "advancedFarm", args: [repeat ? [step, step] : [step]] });
}

const blueprint = { publisher, data: wrap([call]), operatorPasteInstrs: [] };
const apiExecution = {
  orderInfo: { publisher: getAddress(publisher), orderType: null, blueprintType: "MOW_PLANT_HARVEST" },
  blueprintHash,
  nonce: "1",
  executedBlock: lastUpdated,
  executedTxn: transactionHash,
};
const chainExecution = (nonce: bigint) => ({
  args: { publisher, blueprintHash, nonce },
  transactionHash,
  blockNumber: latest - 1n,
});
const publication = (data: Hex) => ({
  args: { requisition: { blueprintHash, blueprint: { ...blueprint, data } } },
});

function fixture(
  executions: unknown[],
  logs: unknown[],
  published: unknown[],
  totalRecords = executions.length,
  head = latest,
) {
  const request = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ lastUpdated, totalRecords, executions }),
  });
  vi.stubGlobal("fetch", request);
  const getContractEvents = vi.fn(async ({ eventName }: { eventName: string; fromBlock: bigint; toBlock: bigint }) =>
    eventName === "Tractor" ? logs : published,
  );
  const client = { getBlockNumber: async () => head, getContractEvents } as unknown as PublicClient;
  return { request, getContractEvents, history: () => fetchMowPlantHarvestHistory(client, diamond, publisher) };
}

afterEach(() => vi.unstubAllGlobals());

test("matches only the canonical static call to the deployed contract", () => {
  expect(isMowPlantHarvestBlueprint(blueprint)).toBe(true);
  expect(isMowPlantHarvestBlueprint({ ...blueprint, operatorPasteInstrs: [blueprintHash] })).toBe(false);
  for (const data of [
    wrap([{ ...call, target: zeroAddress }]),
    wrap([{ ...call, callData: "0xa58acd60" }]),
    wrap([{ ...call, clipboard: "0x0100" }]),
    wrap([call, call]),
    wrap([call], 1n),
    wrap([call], 0n, true),
    `${blueprint.data}00` as Hex,
  ]) {
    expect(isMowPlantHarvestBlueprint({ ...blueprint, data })).toBe(false);
  }
});

test("queries UNKNOWN by publisher and merges labelled API and chain overlap without collapsing distinct nonces", async () => {
  const { request, getContractEvents, history } = fixture([apiExecution], [chainExecution(1n), chainExecution(2n)], []);
  const result = await history();
  expect(result.incomplete).toBe(false);
  expect(result.executions.map((row) => row.nonce)).toEqual(["1", "2"]);
  expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({
    publisher: getAddress(publisher),
    orderType: "UNKNOWN",
  });
  expect(getContractEvents).toHaveBeenCalledTimes(1);
  expect(getContractEvents).toHaveBeenCalledWith(
    expect.objectContaining({
      address: diamond,
      args: { publisher },
      eventName: "Tractor",
      fromBlock: BigInt(lastUpdated) - TIME_TO_BLOCKS.minute * 2n,
      toBlock: latest,
    }),
  );
});

test("identifies unlabelled legacy rows only by their matching publication", async () => {
  const legacy = { ...apiExecution, orderInfo: { publisher, orderType: null } };
  const result = await fixture([legacy], [], [publication(blueprint.data)]).history();
  expect(result.executions).toHaveLength(1);
  const custom = await fixture([legacy], [], [publication(wrap([{ ...call, target: zeroAddress }]))]).history();
  expect(custom).toEqual({ executions: [], incomplete: false });
  const missing = await fixture([legacy], [], []).history();
  expect(missing).toEqual({ executions: [], incomplete: true });
});

test("discards incomplete snapshots and falls back to chain from deployment", async () => {
  const { history, getContractEvents } = fixture(
    [apiExecution],
    [chainExecution(3n)],
    [publication(blueprint.data)],
    2,
  );
  const result = await history();
  expect(result.executions.map((row) => row.nonce)).toEqual(["3"]);
  expect(getContractEvents).toHaveBeenCalledWith(
    expect.objectContaining({ fromBlock: MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK, eventName: "Tractor" }),
  );
});

test("keeps API labels on RPC failure and rejects rows belonging to another publisher", async () => {
  const { history, getContractEvents } = fixture([apiExecution], [], []);
  getContractEvents.mockRejectedValueOnce(new Error("RPC unavailable"));
  expect(await history()).toMatchObject({ incomplete: true, executions: [{ transactionHash }] });
  const other = { ...apiExecution, orderInfo: { ...apiExecution.orderInfo, publisher: zeroAddress } };
  const result = await fixture([other], [], []).history();
  expect(result.executions).toEqual([]);
});

test("recovers a verified chain execution when the API is unavailable", async () => {
  const { request, history } = fixture([], [chainExecution(4n)], [publication(blueprint.data)]);
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    request.mockRejectedValueOnce(new Error("API unavailable"));
    expect(await history()).toMatchObject({ incomplete: false, executions: [{ nonce: "4", transactionHash }] });
  } finally {
    error.mockRestore();
  }
});

test("scans disjoint bounded ranges and retries a rejected log range without skipping blocks", async () => {
  const head = MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK + 1_000_000n;
  const { history, getContractEvents } = fixture([], [], [publication(blueprint.data)], 1, head);
  getContractEvents
    .mockRejectedValueOnce(new Error("too many blocks"))
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([chainExecution(9n)])
    .mockResolvedValueOnce([]);
  const result = await history();
  expect(result).toMatchObject({ incomplete: false, executions: [{ nonce: "9" }] });
  const ranges = getContractEvents.mock.calls
    .map(([args]) => args)
    .filter((args) => args.eventName === "Tractor")
    .map((args) => [args.fromBlock, args.toBlock]);
  expect(ranges).toEqual([
    [head - 999_999n, head],
    [head - 499_999n, head],
    [head - 999_999n, head - 500_000n],
    [head - 1_000_000n, head - 1_000_000n],
  ]);
});
