import { readFileSync } from "node:fs";
import { OPERATOR_REWARD_SOURCES, SOW_BLUEPRINT_DEPLOYMENTS } from "@/constants/tractorDeployments";
import { getAverageTipPaid } from "@/lib/Tractor/core/tractor-operator";
import { type PublicClient, encodeAbiParameters, encodeEventTopics, getAddress, parseAbi } from "viem";
import { expect, test, vi } from "vitest";

const buildScript = readFileSync(new URL("../../../scripts/build-netlify.sh", import.meta.url), "utf8");
const configured = (name: string) => buildScript.match(new RegExp(`^export ${name}=(0x[0-9a-fA-F]{40})$`, "m"))?.[1];

test("production builds pin a complete set of checksummed Tractor addresses", () => {
  const names = ["TRACTOR_HELPERS", "SILO_HELPERS", "SOW_BLUEPRINT", "SOW_REFERRAL_BLUEPRINT", "CONVERT_UP_BLUEPRINT"];
  const addresses = names.map((name) => configured(`VITE_${name}_ADDRESS`));
  for (const address of addresses) expect(address).toBe(getAddress(address ?? ""));
  expect(new Set(addresses).size).toBe(names.length);
});

test("orders and tips of the configured blueprints are read, along with earlier deployments", () => {
  for (const name of ["VITE_SOW_BLUEPRINT_ADDRESS", "VITE_SOW_REFERRAL_BLUEPRINT_ADDRESS"]) {
    expect(SOW_BLUEPRINT_DEPLOYMENTS).toContain(configured(name));
    expect(OPERATOR_REWARD_SOURCES).toContain(configured(name));
  }
  expect(OPERATOR_REWARD_SOURCES).toContain(configured("VITE_CONVERT_UP_BLUEPRINT_ADDRESS"));
  for (const list of [SOW_BLUEPRINT_DEPLOYMENTS, OPERATOR_REWARD_SOURCES]) {
    expect(new Set(list).size).toBe(list.length);
    for (const address of list) expect(address).toBe(getAddress(address));
  }
});

test("the average tip counts tips paid by blueprints and by earlier helpers", async () => {
  const account = "0x0000000000000000000000000000000000000001";
  const abi = parseAbi([
    "event OperatorReward(uint8 rewardType, address indexed publisher, address indexed operator, address token, int256 amount)",
  ]);
  const reward = (amount: bigint) => ({
    topics: encodeEventTopics({ abi, eventName: "OperatorReward", args: { publisher: account, operator: account } }),
    data: encodeAbiParameters([{ type: "uint8" }, { type: "address" }, { type: "int256" }], [0, account, amount]),
  });
  const getContractEvents = vi.fn(async (_: { address: string[] }) => [reward(1_000_000n), reward(3_000_000n)]);
  const client = { getContractEvents } as unknown as PublicClient;
  await expect(getAverageTipPaid(client, { number: 74_800_000n, timestamp: 0n } as any)).resolves.toBe(2);
  expect(getContractEvents.mock.calls[0][0].address).toEqual(OPERATOR_REWARD_SOURCES);
});
