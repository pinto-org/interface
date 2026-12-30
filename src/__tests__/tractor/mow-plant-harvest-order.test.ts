import {
  type MowPlantHarvestFormValues,
  defaultMowPlantHarvestValues,
  mowPlantHarvestSchema,
  readMowPlantHarvestForm,
  suggestMowPlantHarvestAmounts,
} from "@/components/Tractor/form/schema/mowPlantHarvest.schema";
import { diamondABI } from "@/constants/abi/diamondABI";
import { mowPlantHarvestABI } from "@/constants/abi/tractorOrderTypesABI";
import { SILO_HELPERS_ADDRESS, TRACTOR_HELPERS_ADDRESS } from "@/constants/address";
import { TIME_TO_BLOCKS } from "@/constants/blocks";
import { PINTO } from "@/constants/tokens";
import { MOW_PLANT_HARVEST_BLUEPRINT, MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK } from "@/constants/tractorDeployments";
import {
  type MowPlantHarvestOrder,
  createMowPlantHarvestTractorData,
  decodeMowPlantHarvestOrder,
  describeMowPlantHarvest,
  encodeMowPlantHarvestCall,
  formatExactAmount,
  loadMowPlantHarvestOrders,
  mowPlantHarvestCosts,
  parseExactAmount,
  resolveTipSource,
  tipTokenName,
  toMowPlantHarvestStruct,
} from "@/lib/Tractor/mowPlantHarvest";
import { WHITELISTED_TOKEN_ADDRESSES } from "@/utils/token";
import {
  type Address,
  type Hex,
  type PublicClient,
  decodeFunctionData,
  encodeFunctionData,
  maxInt256,
  maxUint256,
  zeroAddress,
} from "viem";
import { afterEach, describe, expect, test, vi } from "vitest";

const user = "0xabcdef1234567890abcdef1234567890abcdef12" as Address;
const diamond = "0x0000000000000000000000000000000000000001" as Address;

const wrap = (callData: Hex, target: Address = MOW_PLANT_HARVEST_BLUEPRINT) => {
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

const form = (values: Partial<MowPlantHarvestFormValues>): MowPlantHarvestFormValues => ({
  ...defaultMowPlantHarvestValues,
  ...values,
});
const everything = form({
  mow: true,
  minGrownStalk: "12.3456789012345678",
  minDeltaP: "1500.000001",
  mowTip: "0.150001",
  plant: true,
  minEarnedPinto: "25.000001",
  plantTip: "0.200002",
  harvest: true,
  minPods: "100.5",
  harvestTip: "0.3",
  tipSource: "PINTO_THEN_LP",
  maxGrownStalkPerPdv: "4.0000000001",
  slippage: "0.25",
});
const toOrder = (values: MowPlantHarvestFormValues, sourceTokenIndices = [0]): MowPlantHarvestOrder => {
  const { order, errors } = readMowPlantHarvestForm(values);
  if (!order) throw new Error(JSON.stringify(errors));
  return { ...order, sourceTokenIndices };
};
const toTerms = (values: MowPlantHarvestFormValues, sourceTokenIndices?: number[]) => {
  const terms = decodeMowPlantHarvestOrder(
    wrap(encodeMowPlantHarvestCall(toMowPlantHarvestStruct(toOrder(values, sourceTokenIndices)))),
  );
  if (!terms) throw new Error("not decoded");
  return terms;
};
const text = (values: MowPlantHarvestFormValues, indices?: number[]) =>
  describeMowPlantHarvest(toTerms(values, indices), tipTokenName);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("amounts", () => {
  test.each([
    ["1", 6, 1_000_000n],
    ["0.000001", 6, 1n],
    [".5", 6, 500_000n],
    ["7.", 6, 7_000_000n],
    [" 12.340000000 ", 6, 12_340_000n],
    ["0.0000000000000001", 16, 1n],
    ["123456789012.1234567890123456", 16, 1234567890121234567890123456n],
    ["1000000000000000", 6, 10n ** 21n],
  ])("reads %s with %i decimals exactly", (input, decimals, value) => {
    expect(parseExactAmount(input, decimals)).toEqual({ value });
  });

  test.each(["", " ", ".", "0,5", "1,000", "-1", "+1", "1e3", "0x10", "1.2.3", "1 000", "ten", "NaN", "Infinity"])(
    "rejects %j instead of guessing",
    (input) => {
      expect(parseExactAmount(input, 6).error).toBeTruthy();
    },
  );

  test("rejects digits that the contract cannot store, and absurd amounts", () => {
    expect(parseExactAmount("0.0000001", 6).error).toBe("Use at most 6 decimals");
    expect(parseExactAmount("1000000000000000.1", 6).error).toBe("This amount is too large");
  });

  test("shows every digit", () => {
    expect(formatExactAmount(1234567890121234567890123456n, 16)).toBe("123,456,789,012.1234567890123456");
    expect(formatExactAmount(1_000_000n, 6)).toBe("1");
    expect(formatExactAmount(1n, 6)).toBe("0.000001");
  });
});

describe("form", () => {
  const errorsOf = (values: Partial<MowPlantHarvestFormValues>) => {
    const result = mowPlantHarvestSchema.safeParse(form(values));
    return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]));
  };
  const plant = { plant: true, minEarnedPinto: "10", plantTip: "0.2" };
  const mow = { mow: true, minGrownStalk: "1", mowTip: "0.2" };
  const harvest = { harvest: true, minPods: "10", harvestTip: "0.2" };

  test("accepts each action on its own and all of them together", () => {
    for (const values of [mow, plant, harvest, { ...mow, ...plant, ...harvest }]) expect(errorsOf(values)).toEqual({});
  });

  test("needs an action", () => {
    expect(errorsOf({})).toEqual({ mow: "Choose at least one action" });
  });

  test("ignores the entries of actions that are not selected", () => {
    expect(errorsOf({ ...plant, minGrownStalk: "abc", mowTip: "-1", minPods: "" })).toEqual({});
  });

  test("a minimum must be more than the tips of that run, including the Mow tip", () => {
    expect(errorsOf({ ...plant, minEarnedPinto: "0.2" })).toHaveProperty("minEarnedPinto");
    expect(errorsOf({ ...plant, minEarnedPinto: "0.200001" })).toEqual({});
    expect(errorsOf({ ...mow, ...plant, minEarnedPinto: "0.4" }).minEarnedPinto).toBe(
      "Enter more than 0.4 PINTO, the tip for one Plant",
    );
    expect(errorsOf({ ...mow, ...harvest, minPods: "0.400001" })).toEqual({});
    expect(errorsOf({ ...harvest, minPods: "0" })).toHaveProperty("minPods");
  });

  test("a Mow needs a minimum above 0 and every run needs a tip", () => {
    expect(errorsOf({ ...mow, minGrownStalk: "0" })).toHaveProperty("minGrownStalk");
    expect(errorsOf({ ...mow, mowTip: "0" })).toHaveProperty("mowTip");
    expect(errorsOf({ ...plant, plantTip: "0" })).toHaveProperty("plantTip");
    // The Mow tip already pays for this Plant.
    expect(errorsOf({ ...mow, ...plant, plantTip: "0" })).toEqual({});
  });

  test.each(["-0.1", "1e2", "0,5", "0.0000001", ""])("rejects %j as a tip, a minimum and an average ΔP", (value) => {
    expect(errorsOf({ ...plant, plantTip: value })).toHaveProperty("plantTip");
    expect(errorsOf({ ...harvest, minPods: value })).toHaveProperty("minPods");
    expect(errorsOf({ ...mow, minDeltaP: value })).toHaveProperty("minDeltaP");
  });

  test("limits slippage only where LP tokens can be used", () => {
    expect(errorsOf({ ...plant, tipSource: "BEST_PRICE", slippage: "5" })).toEqual({});
    expect(errorsOf({ ...plant, tipSource: "BEST_PRICE", slippage: "5.01" })).toHaveProperty("slippage");
    expect(errorsOf({ ...plant, tipSource: "LEAST_SEEDS", slippage: "0" })).toHaveProperty("slippage");
    expect(errorsOf({ ...plant, tipSource: "PINTO", slippage: "abc" })).toEqual({});
    expect(errorsOf({ ...plant, tipSource: "PINTO0" as never })).toHaveProperty("tipSource");
  });

  test("limits the Grown Stalk per PDV", () => {
    expect(errorsOf({ ...plant, maxGrownStalkPerPdv: "0" })).toHaveProperty("maxGrownStalkPerPdv");
    expect(errorsOf({ ...plant, maxGrownStalkPerPdv: "0.0099999999" })).toHaveProperty("maxGrownStalkPerPdv");
    expect(errorsOf({ ...plant, maxGrownStalkPerPdv: "0.01" })).toEqual({});
    expect(errorsOf({ ...plant, maxGrownStalkPerPdv: "100000" })).toHaveProperty("maxGrownStalkPerPdv");
  });

  test.each([
    [0.183, 1234.5],
    [0.2, 0],
    [0, 1],
    [3.999, 98765432.1],
  ])("starting values for an average tip of %d and %d Stalk are valid", (averageTip, stalk) => {
    const suggested = suggestMowPlantHarvestAmounts(averageTip, stalk);
    const minGrownStalk = suggested.minGrownStalk || "1";
    expect(errorsOf({ mow: true, plant: true, harvest: true, ...suggested, minGrownStalk })).toEqual({});
    expect(Number(suggested.minEarnedPinto)).toBeGreaterThanOrEqual(Number(suggested.plantTip) * 2 * 20);
  });
});

describe("encoding", () => {
  test("puts exactly what was typed into the signed data", () => {
    const data = encodeMowPlantHarvestCall(toMowPlantHarvestStruct(toOrder(everything, [0, 2, 3])));
    expect(decodeFunctionData({ abi: mowPlantHarvestABI, data }).args[0]).toEqual({
      mowPlantHarvestParams: {
        minMowAmount: 123456789012345678n,
        minTwaDeltaB: 1_500_000_001n,
        minPlantAmount: 25_000_001n,
        fieldHarvestConfigs: [{ fieldId: 0n, minHarvestAmount: 100_500_000n }],
        sourceTokenIndices: [0, 2, 3],
        maxGrownStalkPerBdv: 40_000_000_001n,
        slippageRatio: 2_500_000_000_000_000n,
      },
      opParams: {
        baseOpParams: { whitelistedOperators: [], tipAddress: zeroAddress, operatorTipAmount: 0n },
        mowTipAmount: 150_001n,
        plantTipAmount: 200_002n,
        harvestTipAmount: 300_000n,
      },
    });
  });

  test.each([
    ["mow", { minPlantAmount: maxUint256, fieldHarvestConfigs: [] }, { plantTipAmount: 0n, harvestTipAmount: 0n }],
    [
      "plant",
      { minMowAmount: maxUint256, minTwaDeltaB: maxUint256, fieldHarvestConfigs: [] },
      { mowTipAmount: 0n, harvestTipAmount: 0n },
    ],
    [
      "harvest",
      { minMowAmount: maxUint256, minTwaDeltaB: maxUint256, minPlantAmount: maxUint256 },
      { mowTipAmount: 0n, plantTipAmount: 0n },
    ],
  ])("only %s: the other actions can never start and cost nothing", (action, params, tips) => {
    const values = { ...everything, mow: false, plant: false, harvest: false, [action]: true };
    const struct = toMowPlantHarvestStruct(toOrder(values));
    expect(struct.mowPlantHarvestParams).toMatchObject(params);
    expect(struct.opParams).toMatchObject(tips);
    const terms = toTerms(values);
    expect([!!terms.mow, !!terms.plant, terms.harvests.length > 0]).toEqual([
      action === "mow",
      action === "plant",
      action === "harvest",
    ]);
  });

  test("refuses limits that mean something else to the contract", () => {
    const order = toOrder(everything);
    const { mow, plant } = order;
    if (!mow || !plant) throw new Error();
    const invalid: Partial<MowPlantHarvestOrder>[] = [
      { mow: undefined, plant: undefined, harvest: undefined },
      { plant: { ...plant, minEarnedPinto: maxUint256 } },
      { mow: { ...mow, minDeltaP: maxInt256 } },
      { mow: { ...mow, tip: -1n } },
      { sourceTokenIndices: [] },
      { sourceTokenIndices: [256] },
      { slippageRatio: 10n ** 18n + 1n },
    ];
    for (const change of invalid) expect(() => toMowPlantHarvestStruct({ ...order, ...change })).toThrow();
  });

  test("reads the terms back, and nothing from another contract or with operator changes", () => {
    const callData = encodeMowPlantHarvestCall(toMowPlantHarvestStruct(toOrder(everything, [255])));
    expect(decodeMowPlantHarvestOrder(wrap(callData))).toEqual({
      mow: { minGrownStalk: 123456789012345678n, minDeltaP: 1_500_000_001n },
      plant: { minEarnedPinto: 25_000_001n },
      harvests: [{ fieldId: 0n, minPods: 100_500_000n }],
      tips: { mow: 150_001n, plant: 200_002n, harvest: 300_000n },
      sourceTokenIndices: [255],
      maxGrownStalkPerPdv: 40_000_000_001n,
      slippageRatio: 2_500_000_000_000_000n,
      whitelistedOperators: [],
      tipAddress: zeroAddress,
    });
    expect(decodeMowPlantHarvestOrder(wrap(callData, user))).toBeNull();
    expect(decodeMowPlantHarvestOrder(wrap(callData), ["0x1234"])).toBeNull();
    expect(decodeMowPlantHarvestOrder("0x1234")).toBeNull();
  });

  test("merges repeated Fields like the contract", () => {
    const struct = toMowPlantHarvestStruct(toOrder(everything));
    const withFields = (configs: { fieldId: bigint; minHarvestAmount: bigint }[]) =>
      decodeMowPlantHarvestOrder(
        wrap(
          encodeMowPlantHarvestCall({
            ...struct,
            mowPlantHarvestParams: { ...struct.mowPlantHarvestParams, fieldHarvestConfigs: configs },
          }),
        ),
      )?.harvests;
    expect(
      withFields([
        { fieldId: 0n, minHarvestAmount: 5n },
        { fieldId: 1n, minHarvestAmount: 1n },
        { fieldId: 0n, minHarvestAmount: 9n },
      ]),
    ).toEqual([
      { fieldId: 0n, minPods: 9n },
      { fieldId: 1n, minPods: 1n },
    ]);
    expect(
      withFields([
        { fieldId: 0n, minHarvestAmount: 5n },
        { fieldId: 0n, minHarvestAmount: maxUint256 },
      ]),
    ).toEqual([]);
  });
});

describe("tip source", () => {
  const statuses = WHITELISTED_TOKEN_ADDRESSES.map((token, index) => ({
    token,
    isWhitelisted: index !== 1 && index !== 5,
    isWhitelistedLp: index !== 0 && index !== 1 && index !== 5,
  }));

  test("uses the numbers of the deployed SiloHelpers", () => {
    // LOWEST_SEED_STRATEGY() and LOWEST_PRICE_STRATEGY() of 0x5F889d9D2282e8c97C2F9B606C97bdF3133b51a4.
    expect(resolveTipSource("LEAST_SEEDS", statuses, PINTO.address)).toEqual([254]);
    expect(resolveTipSource("BEST_PRICE", statuses, PINTO.address)).toEqual([255]);
  });

  test("uses positions in the token list of the protocol", () => {
    expect(resolveTipSource("PINTO", statuses, PINTO.address)).toEqual([0]);
    expect(resolveTipSource("PINTO_THEN_LP", statuses, PINTO.address)).toEqual([0, 2, 3, 4]);
    expect(resolveTipSource(WHITELISTED_TOKEN_ADDRESSES[4], statuses, PINTO.address)).toEqual([4]);
  });

  test("refuses tokens that are not whitelisted and an unexpected list", () => {
    expect(() => resolveTipSource(WHITELISTED_TOKEN_ADDRESSES[1], statuses, PINTO.address)).toThrow();
    expect(() => resolveTipSource(user, statuses, PINTO.address)).toThrow();
    expect(() => resolveTipSource("PINTO", statuses.slice(1), PINTO.address)).toThrow();
    expect(() => resolveTipSource("PINTO", [], PINTO.address)).toThrow();
  });
});

describe("review text", () => {
  test("states every condition and cost with all digits", () => {
    const { actions, excluded, runs, tips } = text(everything, [0, 4]);
    expect(actions.map(({ title, condition, cost }) => [title, condition, cost])).toEqual([
      [
        "Mow",
        "When your Grown Stalk is more than 12.3456789012345678, the average ΔP of the current Season is above 1,500.000001, and at least 55 minutes of the Season have passed.",
        "0.150001 PINTO",
      ],
      [
        "Plant",
        "When your Earned Pinto is at least 25.000001.",
        "0.350003 PINTO (0.150001 PINTO for the Mow and 0.200002 PINTO for the Plant)",
      ],
      [
        "Harvest",
        "When you have at least 100.5 harvestable Pods.",
        "0.450001 PINTO (0.150001 PINTO for the Mow and 0.3 PINTO for the Harvest)",
      ],
    ]);
    expect(excluded).toBeUndefined();
    expect(runs).toContain("When Plant and Harvest are both due, they share one run that costs 0.650003 PINTO.");
    expect(runs).toContain("Tips are at most 0.650003 PINTO per run and at most 15.600072 PINTO per day.");
    expect(actions[2].result).toContain("It is not sent to your wallet.");
    expect(tips).toEqual([
      "Tips come from the harvested Pinto of the same run, then from the planted Pinto of the same run, then from your PINTO Deposits, then from your PINTOUSDC LP Deposits.".replace(
        "PINTOUSDC LP",
        tipTokenName(4),
      ),
      "Paying from a Deposit gives up its Stalk. Deposits with the least Grown Stalk are used first, and only those with at most 4.0000000001 Grown Stalk per PDV.",
      "LP tokens are exchanged for PINTO to pay a tip, which also costs the fee of the pool. This only happens while the pool price is within 0.25% of its recent average.",
      "Tips go to the Operator who runs the order.",
    ]);
  });

  test("an order without Mow says that a Plant still Mows, and what is left out", () => {
    const { actions, excluded, runs } = text({ ...everything, mow: false, harvest: false });
    expect(actions.map(({ id }) => id)).toEqual(["plant"]);
    expect(actions[0].cost).toBe("0.200002 PINTO");
    expect(actions[0].result).toContain("Your Grown Stalk is Mown in the same run.");
    expect(excluded).toBe(
      "This order never starts a Mow or Harvest on its own. A Plant or Harvest still Mows first, at no extra cost.",
    );
    expect(runs.join()).not.toContain("both due");
  });

  test.each([
    [[254], "the least Seeds"],
    [[255], "the best price"],
  ])("names the token choice of source %j", (indices, words) => {
    expect(text(everything, indices).tips[0]).toContain(words);
  });

  test("an LP source leaves harvested Pinto Deposited, and Pinto alone has no slippage", () => {
    const lp = text(everything, [4]).tips;
    expect(lp[0]).toBe(`Tips come from your ${tipTokenName(4)} Deposits.`);
    expect(lp[1]).toBe("Harvested Pinto is not used for tips. All of it is Deposited.");
    expect(text(everything, [0]).tips.join()).not.toContain("LP tokens");
  });

  test("describes orders from elsewhere by their signed values", () => {
    const struct = toMowPlantHarvestStruct(toOrder(everything));
    const terms = decodeMowPlantHarvestOrder(
      wrap(
        encodeMowPlantHarvestCall({
          mowPlantHarvestParams: { ...struct.mowPlantHarvestParams, minMowAmount: maxUint256, minPlantAmount: 0n },
          opParams: { ...struct.opParams, baseOpParams: { ...struct.opParams.baseOpParams, tipAddress: user } },
        }),
      ),
    );
    if (!terms) throw new Error();
    const result = describeMowPlantHarvest(terms, tipTokenName);
    expect(result.actions[0].condition).toBe("When you have any Earned Pinto.");
    // The signed Mow tip is still paid with every Plant.
    expect(result.actions[0].cost).toContain("0.350003 PINTO");
    expect(result.excluded).toBe("This order never starts a Mow on its own. A Plant or Harvest still Mows first.");
    expect(result.tips.join().toLowerCase()).toContain(`tips go to ${user}`);
    expect(mowPlantHarvestCosts(terms).mow).toBeUndefined();
  });
});

describe("creating an order", () => {
  const statuses = WHITELISTED_TOKEN_ADDRESSES.map((token, index) => ({
    token,
    isWhitelisted: true,
    isWhitelistedLp: index !== 0,
    isWhitelistedWell: index !== 0,
    isSoppable: index !== 0,
  }));
  const clientWith = (overrides: Record<string, unknown> = {}) => {
    const reads: Record<string, unknown> = {
      getWhitelistStatuses: statuses,
      beanstalk: diamond,
      siloHelpers: SILO_HELPERS_ADDRESS,
      tractorHelpers: TRACTOR_HELPERS_ADDRESS,
      facetAddress: user,
      ...overrides,
    };
    return {
      getChainId: async () => 8453,
      getBlockNumber: async () => 1n,
      getCode: async () => "0x01",
      readContract: async ({ functionName }: { functionName: string }) => reads[functionName],
    } as unknown as PublicClient;
  };
  const create = (client: PublicClient) => {
    const { order } = readMowPlantHarvestForm(everything);
    if (!order) throw new Error();
    return createMowPlantHarvestTractorData({
      client,
      protocolAddress: diamond,
      userAddress: user,
      order,
      tipSource: everything.tipSource,
    });
  };
  const configure = () => {
    vi.stubEnv("VITE_TRACTOR_HELPERS_ADDRESS", TRACTOR_HELPERS_ADDRESS);
    vi.stubEnv("VITE_SILO_HELPERS_ADDRESS", SILO_HELPERS_ADDRESS);
  };

  test("returns a plain call to the live contract and terms read from it", async () => {
    configure();
    const result = await create(clientWith());
    expect(result.operatorPasteInstrs).toEqual([]);
    expect(result.terms).toEqual(decodeMowPlantHarvestOrder(result.data));
    expect(result.terms.sourceTokenIndices).toEqual([0, 1, 2, 3, 4, 5]);
    expect(result.data.toLowerCase()).toContain(MOW_PLANT_HARVEST_BLUEPRINT.slice(2).toLowerCase());
  });

  test("refuses when the deployment check fails", async () => {
    // Not configured while the protocol already uses the new contracts.
    vi.stubEnv("VITE_TRACTOR_HELPERS_ADDRESS", "");
    vi.stubEnv("VITE_SILO_HELPERS_ADDRESS", "");
    await expect(create(clientWith())).rejects.toThrow("not configured");
    vi.stubEnv("VITE_SILO_HELPERS_ADDRESS", SILO_HELPERS_ADDRESS);
    await expect(create(clientWith())).rejects.toThrow("incomplete");
    configure();
    await expect(create(clientWith({ siloHelpers: user }))).rejects.toThrow("does not match");
    await expect(create(clientWith({ beanstalk: user }))).rejects.toThrow("does not match");
  });
});

describe("loading orders", () => {
  const latest = {
    number: MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK + TIME_TO_BLOCKS.minute * 60n,
    timestamp: 1_800_000_000n,
  };
  const data = wrap(encodeMowPlantHarvestCall(toMowPlantHarvestStruct(toOrder(everything))));
  const requisition = (id: string, blueprint: Partial<{ publisher: Address; data: Hex; endTime: bigint }> = {}) => ({
    blueprintHash: `0x${id.repeat(32)}` as Hex,
    signature: "0x01" as Hex,
    blueprint: {
      publisher: user,
      data,
      operatorPasteInstrs: [] as Hex[],
      maxNonce: maxUint256,
      startTime: 0n,
      endTime: latest.timestamp + 1n,
      ...blueprint,
    },
  });
  type Published = { requisition: ReturnType<typeof requisition>; block: bigint };
  const clientWith = (published: Published[], nonces: Record<string, bigint> = {}) => {
    const getContractEvents = vi.fn(async ({ fromBlock, toBlock }: { fromBlock: bigint; toBlock: bigint }) =>
      published
        .filter(({ block }) => block >= fromBlock && block <= toBlock)
        .map(({ requisition, block }) => ({ args: { requisition }, blockNumber: block })),
    );
    return {
      getContractEvents,
      client: {
        getBlock: async () => latest,
        getContractEvents,
        multicall: async ({ contracts }: { contracts: { args: [Hex] }[] }) =>
          contracts.map(({ args }) => nonces[args[0]] ?? 0n),
      } as unknown as PublicClient,
    };
  };
  const apiReturns = (body: unknown, ok = true) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body })),
    );
  const quiet = () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "debug").mockImplementation(() => {});
  };

  test("finds open orders on chain when the API is down", async () => {
    quiet();
    apiReturns({}, false);
    const block = MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK + 5n;
    const { client } = clientWith(
      [
        { requisition: requisition("aa"), block },
        { requisition: requisition("bb"), block },
        { requisition: requisition("cc", { publisher: diamond }), block },
        { requisition: requisition("dd", { data: "0x1234" }), block },
        { requisition: requisition("ee", { endTime: latest.timestamp }), block },
      ],
      { [requisition("aa").blueprintHash]: 3n, [requisition("bb").blueprintHash]: maxUint256 },
    );
    const { orders, incomplete } = await loadMowPlantHarvestOrders(client, diamond, user);
    expect(incomplete).toBe(false);
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({
      requisition: requisition("aa"),
      requisitionType: "mowPlantHarvestBlueprint",
      executionCount: 3,
      blockNumber: Number(block),
    });
    expect(orders[0].decodedData).toEqual(toTerms(everything));
  });

  test("uses the API to find older orders and reads the signed order from chain", async () => {
    quiet();
    const older = requisition("aa");
    const block = MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK + 7n;
    const lastUpdated = Number(latest.number) - 10;
    const row = (cancelled: boolean, id: string) => ({
      blueprintHash: requisition(id).blueprintHash,
      orderType: null,
      publisher: user,
      data,
      // The API writes an empty list like this.
      operatorPasteInstrs: [""],
      publishedBlock: Number(block),
      // Not what was signed.
      endTime: "+275760-09-13T00:00:00.000Z",
      cancelled,
    });
    apiReturns({ lastUpdated, totalRecords: 2, orders: [row(false, "aa"), row(true, "bb")] });
    const { client, getContractEvents } = clientWith([
      { requisition: older, block },
      { requisition: requisition("cc"), block: latest.number },
    ]);
    const { orders, incomplete } = await loadMowPlantHarvestOrders(client, diamond, user);
    expect(incomplete).toBe(false);
    expect(orders.map((order) => order.requisition)).toEqual([older, requisition("cc")]);
    const ranges = getContractEvents.mock.calls.map(([{ fromBlock, toBlock }]) => [fromBlock, toBlock]);
    expect(ranges).toEqual([
      [block, block],
      [BigInt(lastUpdated) - TIME_TO_BLOCKS.minute * 2n, latest.number],
    ]);
  });

  test("says so when an open order has a form it cannot explain", async () => {
    quiet();
    apiReturns({}, false);
    const block = MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK + 5n;
    const other = requisition("aa");
    other.blueprint.operatorPasteInstrs = [`0x${"01".repeat(32)}`];
    const published = [{ requisition: other, block }];
    expect(await loadMowPlantHarvestOrders(clientWith(published).client, diamond, user)).toEqual({
      orders: [],
      incomplete: true,
    });
    // Not once it is cancelled.
    const cancelled = clientWith(published, { [other.blueprintHash]: maxUint256 });
    expect(await loadMowPlantHarvestOrders(cancelled.client, diamond, user)).toEqual({ orders: [], incomplete: false });
  });

  test("says so when an order could not be read", async () => {
    quiet();
    const block = Number(MOW_PLANT_HARVEST_DEPLOYMENT_BLOCK + 7n);
    apiReturns({
      lastUpdated: Number(latest.number) - 10,
      totalRecords: 1,
      orders: [
        {
          blueprintHash: requisition("aa").blueprintHash,
          publisher: user,
          data,
          operatorPasteInstrs: [],
          publishedBlock: block,
          cancelled: false,
        },
      ],
    });
    const { client } = clientWith([]);
    expect(await loadMowPlantHarvestOrders(client, diamond, user)).toEqual({ orders: [], incomplete: true });
  });
});
