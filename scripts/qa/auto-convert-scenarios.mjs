// Local-only QA middleware for exercising real on-chain AutoConvert states on Anvil.
// Never imported by production builds.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  createPublicClient,
  createWalletClient,
  encodeAbiParameters,
  encodeDeployData,
  encodeFunctionData,
  http,
  keccak256,
  maxUint256,
  pad,
  parseAbi,
  parseAbiParameters,
  toHex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { localhost } from "viem/chains";

export const DIAMOND = "0xD1A0D188E861ed9d15773a2F3574a2e94134bA8f";
export const PINTO = "0xb170000aeeFa790fa61D6e837d1035906839a3c8";
// Default Anvil account #0 (local fork only)
const ANVIL_ACCOUNT = privateKeyToAccount(
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
);
const GAS_LIMIT = 24_000_000n;

const PROTOCOL_ABI = parseAbi([
  "function owner() view returns (address)",
  "function season() view returns (uint32)",
  "function time() view returns ((uint32 current, uint32 lastSop, uint32 lastSopSeason, uint32 rainStart, bool raining, uint64 sunriseBlock, bool abovePeg, uint256 start, uint256 period, uint256 timestamp, uint256 standardMintedBeans, bytes32[8] _buffer))",
  "function sunrise() external",
  "function setAutoConvertPaused(bool paused) external",
  "function endAutoConvert() external",
  "function configureAutoConvert((address[] wells, uint256[] minLpPerWell, uint256[] maxLpPerWell) config) external",
  "function activateAutoConvert() external",
  "function getAutoConvertState() view returns ((bool configured, bool active, bool paused, uint32 autoConvertCycleId, uint32 configVersion, uint32 activationSeason, uint32 lastUsedObservationSeason, uint256 totalBdvConverted, address[] wells))",
  "function getAutoConvertFlowState() view returns ((bool enabled, uint8 priceAggregation, (uint256 eligibility, uint64 lastConsumedSeason, uint40 lastClosedAt, bool initialized, bool activated) counter, (bool valid, uint32 season, uint32 configVersion, uint40 timestamp, uint256 pintoPriceUsd, (address well, bytes32 configuration, int256 cumulative, uint256 invalidity, uint256 quotePriceUsd, uint256 tokenUnit, uint256 completedQuoteReserve)[] wells) opening, (uint8 status, uint256 liquidityUsd, uint256 supplyUsd, uint256 minimumUsd, uint256 allowanceUsd) values, uint256 pintoSupply, uint256 unharvestablePods, uint256 requiredChillFactor, bool outflowPaused, bool outflowMeasurementValid, uint40 outflowObservedAt, uint256 outflowAverageUsd, uint256 outflowAllowanceUsd, bool launchCreditPending))",
  "function getAutoConvertFlowWindow() view returns ((bool ready, uint8 samples, uint40 openedAt, uint40 closedAt, int256 netFlowUsd, int256 averageHourlyFlowUsd))",
  "function getAutoConvertSchedule() view returns ((uint32 referenceSeason, uint256 referencePriceUsd, uint256 durationSeasons, uint256 hourlyPriceFactor))",
  "function getAutoConvertResetPause() view returns (bool paused, uint40 pauseUntilSeason)",
  "function getAutoConvertWellMaxLp(address well) view returns (uint256)",
  "function getAutoConvertWellMinLp(address well) view returns (uint256)",
  "function configureAutoConvertWaitingPolicy(uint16[4][4] waitingObservations, uint16 launchRemaining) external",
  "function configureAutoConvertResetPauseDuration(uint32 durationSunrises) external",
]);

const WELL_ABI = parseAbi([
  "function tokens() view returns (address[])",
  "function getReserves() view returns (uint256[])",
  "function swapFrom(address fromToken, address toToken, uint256 amountIn, uint256 minAmountOut, address recipient, uint256 deadline) returns (uint256)",
]);

const ERC20_ABI = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function mint(address to, uint256 amount) external",
]);

const FEED_ABI = parseAbi([
  "function decimals() view returns (uint8)",
  "function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)",
]);

const QUOTE_FEEDS = [
  "0xd7818272B9e248357d13057AAb0B417aF31E817d", // cbETH/USD
  "0x07DA0E54543a844a80ABE69c8A12F22B3aA59f9D", // cbBTC/USD
  "0x7e860098F58bBFC8648a4311b374B1D669a2bc6B", // USDC/USD
];

function loadHeartbeatArtifact() {
  const protocolRoot = process.env.PINTO_QA_PROTOCOL_ROOT || "/Users/ash/pinto/protocol-audit-combined";
  const json = JSON.parse(
    readFileSync(resolve(protocolRoot, "out/MockConstantHeartbeat.sol/MockConstantHeartbeat.json"), "utf8"),
  );
  return { abi: json.abi, bytecode: json.bytecode.object };
}

async function triggerPegRestoration(rpc, publicClient, walletClient, { restoreFeeds = true } = {}) {
  const heartbeat = loadHeartbeatArtifact();
  const savedCodes = [];
  try {
    for (const feed of QUOTE_FEEDS) {
      const [code, decimals, round] = await Promise.all([
        publicClient.getCode({ address: feed }),
        publicClient.readContract({ address: feed, abi: FEED_ABI, functionName: "decimals" }),
        publicClient.readContract({ address: feed, abi: FEED_ABI, functionName: "latestRoundData" }),
      ]);
      savedCodes.push({ feed, code });
      const boostedAnswer = round[1] * 40n;
      const deployData = encodeDeployData({
        abi: heartbeat.abi,
        bytecode: heartbeat.bytecode,
        args: [boostedAnswer, decimals],
      });
      const hash = await walletClient.sendTransaction({ data: deployData, gas: 2_000_000n });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const runtime = await publicClient.getCode({ address: receipt.contractAddress });
      await rpcCall(rpc, "anvil_setCode", [feed, runtime]);
    }

    // Advance 1 Sunrise with Pinto > $1 (deltaB > 0) -> triggers real CycleCompleted!
    await advanceOneSeason(rpc, publicClient, walletClient);
  } finally {
    if (restoreFeeds) {
      for (const { feed, code } of savedCodes) {
        await rpcCall(rpc, "anvil_setCode", [feed, code]);
      }
    }
  }
}

export const SCENARIOS = [
  { id: "active_100", label: "Active (100 Seasons)" },
  { id: "warming_up", label: "Warming Up (24h Window)" },
  { id: "about_to_start", label: "About to Start" },
  { id: "stopped_gov_pause", label: "Stopped: Gov Paused" },
  { id: "stopped_reset_pause", label: "Stopped: Reset Pause" },
  { id: "stopped_outflow_pause", label: "Stopped: Outflow Pause" },
  { id: "stopped_ended", label: "Stopped: Ended" },
  { id: "completed", label: "Completed (Peg Restored)" },
];

export async function rpcCall(rpc, method, params = []) {
  const response = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = await response.json();
  if (body.error) throw new Error(`${method} failed: ${JSON.stringify(body.error)}`);
  return body.result;
}

export async function sendImpersonatedTx(rpc, publicClient, from, to, data) {
  await rpcCall(rpc, "anvil_impersonateAccount", [from]);
  await rpcCall(rpc, "anvil_setBalance", [from, toHex(10n * 10n ** 18n)]);
  try {
    const hash = await rpcCall(rpc, "eth_sendTransaction", [
      { from, to, data, gas: toHex(GAS_LIMIT) },
    ]);
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") {
      throw new Error(`Impersonated tx to ${to} reverted (${hash})`);
    }
    return receipt;
  } finally {
    await rpcCall(rpc, "anvil_stopImpersonatingAccount", [from]);
  }
}

export async function dealErc20(rpc, publicClient, token, recipient, amount) {
  const probeValue = pad(toHex(amount), { size: 32 });
  // Check common ERC-20 balanceOf mapping slots (incl. USDC FiatTokenV2 slot 9 & OpenZeppelin slots)
  const candidateSlots = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 51, 52, 53, 101, 102];
  for (const slot of candidateSlots) {
    const key = keccak256(
      encodeAbiParameters(parseAbiParameters("address, uint256"), [recipient, BigInt(slot)]),
    );
    const prev = await rpcCall(rpc, "eth_getStorageAt", [token, key, "latest"]);
    await rpcCall(rpc, "anvil_setStorageAt", [token, key, probeValue]);
    const bal = await publicClient.readContract({
      address: token,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [recipient],
    });
    if (bal === amount) {
      return;
    }
    await rpcCall(rpc, "anvil_setStorageAt", [token, key, prev]);
  }
  throw new Error(`Could not locate balanceOf storage slot for token ${token}`);
}

export async function advanceOneSeason(rpc, publicClient, walletClient) {
  const [clock, latest] = await Promise.all([
    publicClient.readContract({ address: DIAMOND, abi: PROTOCOL_ABI, functionName: "time" }),
    publicClient.getBlock({ blockTag: "latest" }),
  ]);
  const scheduled = clock.start + clock.period * BigInt(clock.current + 1);
  const nextTs = scheduled > latest.timestamp + 1n ? scheduled : latest.timestamp + 1n;
  await rpcCall(rpc, "evm_setNextBlockTimestamp", [toHex(nextTs)]);
  const hash = await walletClient.writeContract({
    address: DIAMOND,
    abi: PROTOCOL_ABI,
    functionName: "sunrise",
    gas: GAS_LIMIT,
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") {
    throw new Error(`sunrise() reverted (${hash})`);
  }
  return Number(clock.current) + 1;
}

export async function sellPintoAcrossWells(rpc, publicClient, walletClient, fractionBps = 2500n) {
  const ac = await publicClient.readContract({
    address: DIAMOND,
    abi: PROTOCOL_ABI,
    functionName: "getAutoConvertState",
  });
  let totalMint = 0n;
  const plan = [];
  for (const well of ac.wells) {
    const [tokens, reserves] = await Promise.all([
      publicClient.readContract({ address: well, abi: WELL_ABI, functionName: "tokens" }),
      publicClient.readContract({ address: well, abi: WELL_ABI, functionName: "getReserves" }),
    ]);
    const amountIn = (reserves[0] * fractionBps) / 10_000n;
    if (amountIn > 0n) {
      totalMint += amountIn;
      plan.push({ well, quote: tokens[1], amountIn });
    }
  }
  if (totalMint === 0n) return;
  const mintData = encodeFunctionData({
    abi: ERC20_ABI,
    functionName: "mint",
    args: [ANVIL_ACCOUNT.address, totalMint],
  });
  await sendImpersonatedTx(rpc, publicClient, DIAMOND, PINTO, mintData);
  for (const leg of plan) {
    const approveHash = await walletClient.writeContract({
      address: PINTO,
      abi: ERC20_ABI,
      functionName: "approve",
      args: [leg.well, maxUint256],
    });
    await publicClient.waitForTransactionReceipt({ hash: approveHash });
    const swapHash = await walletClient.writeContract({
      address: leg.well,
      abi: WELL_ABI,
      functionName: "swapFrom",
      args: [PINTO, leg.quote, leg.amountIn, 0n, ANVIL_ACCOUNT.address, maxUint256],
      gas: 4_000_000n,
    });
    await publicClient.waitForTransactionReceipt({ hash: swapHash });
  }
}

export async function buyPintoAbovePegAcrossWells(rpc, publicClient, walletClient, multiplier = 7n) {
  const ac = await publicClient.readContract({
    address: DIAMOND,
    abi: PROTOCOL_ABI,
    functionName: "getAutoConvertState",
  });
  for (const well of ac.wells) {
    const [tokens, reserves] = await Promise.all([
      publicClient.readContract({ address: well, abi: WELL_ABI, functionName: "tokens" }),
      publicClient.readContract({ address: well, abi: WELL_ABI, functionName: "getReserves" }),
    ]);
    const quote = tokens[1];
    // For constant-product Wells trading far below peg (e.g. ~$0.03), adding 7x quote reserves
    // pushes spot price well above $1.00 so TWA deltaB > 0 at the next Sunrise.
    const amountIn = reserves[1] * multiplier;
    if (amountIn === 0n) continue;
    await dealErc20(rpc, publicClient, quote, ANVIL_ACCOUNT.address, amountIn * 2n);
    const approveHash = await walletClient.writeContract({
      address: quote,
      abi: ERC20_ABI,
      functionName: "approve",
      args: [well, maxUint256],
    });
    await publicClient.waitForTransactionReceipt({ hash: approveHash });
    const swapHash = await walletClient.writeContract({
      address: well,
      abi: WELL_ABI,
      functionName: "swapFrom",
      args: [quote, PINTO, amountIn, 0n, ANVIL_ACCOUNT.address, maxUint256],
      gas: 4_000_000n,
    });
    await publicClient.waitForTransactionReceipt({ hash: swapHash });
  }
}

export function createAutoConvertScenariosMiddleware({ rpc, anchorSnapshot, fixturePath }) {
  const chain = { ...localhost, id: 1337, rpcUrls: { default: { http: [rpc] } } };
  const publicClient = createPublicClient({ chain, transport: http(rpc) });
  const walletClient = createWalletClient({ account: ANVIL_ACCOUNT, chain, transport: http(rpc) });

  let baseSnapshot = anchorSnapshot || null;
  let currentScenario = "active_100";
  let busy = false;

  function persistSnapshot(snap) {
    if (!fixturePath) return;
    try {
      const f = JSON.parse(readFileSync(fixturePath, "utf8"));
      f.anchorSnapshot = snap;
      writeFileSync(fixturePath, `${JSON.stringify(f, null, 2)}\n`);
    } catch {
      // Ignore persistence errors in read-only contexts
    }
  }

  async function ensureBaseSnapshot() {
    if (!baseSnapshot) {
      baseSnapshot = await rpcCall(rpc, "evm_snapshot");
      persistSnapshot(baseSnapshot);
    }
  }

  async function resetToAnchor() {
    await ensureBaseSnapshot();
    const ok = await rpcCall(rpc, "evm_revert", [baseSnapshot]);
    if (!ok) {
      throw new Error("Failed to revert to AutoConvert anchor snapshot");
    }
    baseSnapshot = await rpcCall(rpc, "evm_snapshot");
    persistSnapshot(baseSnapshot);
  }

  async function assertScenarioPostcondition(scenarioId) {
    const [ac, flow, win, rp] = await Promise.all([
      publicClient.readContract({ address: DIAMOND, abi: PROTOCOL_ABI, functionName: "getAutoConvertState" }),
      publicClient.readContract({ address: DIAMOND, abi: PROTOCOL_ABI, functionName: "getAutoConvertFlowState" }),
      publicClient.readContract({ address: DIAMOND, abi: PROTOCOL_ABI, functionName: "getAutoConvertFlowWindow" }),
      publicClient.readContract({ address: DIAMOND, abi: PROTOCOL_ABI, functionName: "getAutoConvertResetPause" }),
    ]);

    switch (scenarioId) {
      case "active_100":
        if (!ac.active || ac.paused || rp[0] || flow.outflowPaused || !flow.counter.activated) {
          throw new Error("Postcondition failed for active_100: AutoConvert is not actively qualified");
        }
        break;
      case "stopped_gov_pause":
        if (!ac.active || !ac.paused) {
          throw new Error("Postcondition failed for stopped_gov_pause: expected active && paused");
        }
        break;
      case "stopped_ended":
        if (ac.active || ac.activationSeason === 0) {
          throw new Error("Postcondition failed for stopped_ended: expected !active && activationSeason > 0");
        }
        break;
      case "stopped_reset_pause":
        if (!ac.active || !rp[0]) {
          throw new Error("Postcondition failed for stopped_reset_pause: reset pause did not trigger");
        }
        break;
      case "stopped_outflow_pause":
        if (!ac.active || rp[0] || !flow.outflowPaused) {
          throw new Error("Postcondition failed for stopped_outflow_pause: pure outflow pause did not trigger");
        }
        break;
      case "completed":
        if (!ac.active || flow.counter.activated || flow.counter.eligibility !== 0n) {
          throw new Error("Postcondition failed for completed: cycle did not complete and reset Chill Factor");
        }
        break;
      case "about_to_start": {
        const remaining = flow.requiredChillFactor - flow.counter.eligibility;
        if (
          !ac.active ||
          flow.counter.activated ||
          flow.outflowPaused ||
          !win.ready ||
          flow.requiredChillFactor === 0n ||
          remaining <= 0n ||
          remaining > 2n
        ) {
          throw new Error(
            `Postcondition failed for about_to_start: chill=${flow.counter.eligibility}/${flow.requiredChillFactor} winReady=${win.ready} qualified=${flow.counter.activated}`,
          );
        }
        break;
      }
      case "warming_up":
        if (!ac.active || flow.counter.activated || win.ready) {
          throw new Error(
            `Postcondition failed for warming_up: qualified=${flow.counter.activated} winReady=${win.ready}`,
          );
        }
        break;
      default:
        break;
    }
  }

  async function applyScenario(scenarioId) {
    await resetToAnchor();
    const owner = await publicClient.readContract({
      address: DIAMOND,
      abi: PROTOCOL_ABI,
      functionName: "owner",
    });

    try {
      switch (scenarioId) {
      case "active_100":
        break;

      case "stopped_gov_pause": {
        const data = encodeFunctionData({
          abi: PROTOCOL_ABI,
          functionName: "setAutoConvertPaused",
          args: [true],
        });
        await sendImpersonatedTx(rpc, publicClient, owner, DIAMOND, data);
        break;
      }

      case "stopped_ended": {
        const data = encodeFunctionData({
          abi: PROTOCOL_ABI,
          functionName: "endAutoConvert",
        });
        await sendImpersonatedTx(rpc, publicClient, owner, DIAMOND, data);
        break;
      }

      case "stopped_reset_pause": {
        // Sell enough Pinto to drop price >= 5% below schedule referencePriceUsd, then advance Sunrise
        await sellPintoAcrossWells(rpc, publicClient, walletClient, 2500n);
        await advanceOneSeason(rpc, publicClient, walletClient);
        // Verify reset pause engaged; if price wasn't low enough, push once more
        const [resetPaused] = await publicClient.readContract({
          address: DIAMOND,
          abi: PROTOCOL_ABI,
          functionName: "getAutoConvertResetPause",
        });
        if (!resetPaused) {
          await sellPintoAcrossWells(rpc, publicClient, walletClient, 3500n);
          await advanceOneSeason(rpc, publicClient, walletClient);
        }
        break;
      }

      case "stopped_outflow_pause": {
        // Disable reset-pause duration first so the pure OutflowPause state is isolated
        // (ResetPause takes priority over OutflowPause in LibAutoConvertSunrise._skipReason).
        await sendImpersonatedTx(
          rpc,
          publicClient,
          owner,
          DIAMOND,
          encodeFunctionData({
            abi: PROTOCOL_ABI,
            functionName: "configureAutoConvertResetPauseDuration",
            args: [0],
          }),
        );
        await sellPintoAcrossWells(rpc, publicClient, walletClient, 1500n);
        await advanceOneSeason(rpc, publicClient, walletClient);
        const flow = await publicClient.readContract({
          address: DIAMOND,
          abi: PROTOCOL_ABI,
          functionName: "getAutoConvertFlowState",
        });
        if (!flow.outflowPaused) {
          await sellPintoAcrossWells(rpc, publicClient, walletClient, 3000n);
          await advanceOneSeason(rpc, publicClient, walletClient);
        }
        break;
      }

      case "completed": {
        // Restore Pinto above $1 via Chainlink feed scale on local Anvil and run 1 Sunrise -> CycleCompleted!
        // Then restore feeds so wellConfigurationHash stays intact for any further inspection.
        await triggerPegRestoration(rpc, publicClient, walletClient, { restoreFeeds: true });
        break;
      }

      case "about_to_start": {
        // 1. Complete current cycle (resets Chill Factor to 0 while keeping 24h window ready).
        // 2. Restore feeds (Pinto is back below $1, zero outflow spike!).
        // 3. Configure a 12-Season waiting policy and advance 10 Sunrises -> Chill Factor 10/12 (2 Seasons left!).
        await triggerPegRestoration(rpc, publicClient, walletClient, { restoreFeeds: true });
        const matrix = [
          [12, 12, 12, 12],
          [12, 12, 12, 12],
          [12, 12, 12, 12],
          [12, 12, 12, 12],
        ];
        const waitData = encodeFunctionData({
          abi: PROTOCOL_ABI,
          functionName: "configureAutoConvertWaitingPolicy",
          args: [matrix, 12],
        });
        await sendImpersonatedTx(rpc, publicClient, owner, DIAMOND, waitData);
        for (let i = 0; i < 45; i++) {
          await advanceOneSeason(rpc, publicClient, walletClient);
          const flow = await publicClient.readContract({
            address: DIAMOND,
            abi: PROTOCOL_ABI,
            functionName: "getAutoConvertFlowState",
          });
          if (flow.counter.activated) break;
          const remaining = flow.requiredChillFactor - flow.counter.eligibility;
          if (!flow.outflowPaused && flow.requiredChillFactor > 0n && remaining <= 2n && remaining > 0n) {
            break;
          }
        }
        break;
      }

      case "warming_up": {
        // 1. Complete current cycle so counter.activated resets to false.
        // 2. Restore feeds and start a fresh cycle (Cycle #2) so the 24-hour flow window resets and warms up.
        await triggerPegRestoration(rpc, publicClient, walletClient, { restoreFeeds: true });
        const ac = await publicClient.readContract({
          address: DIAMOND,
          abi: PROTOCOL_ABI,
          functionName: "getAutoConvertState",
        });
        const minLpPerWell = [];
        const maxLpPerWell = [];
        for (const well of ac.wells) {
          const [minLp, maxLp] = await Promise.all([
            publicClient.readContract({ address: DIAMOND, abi: PROTOCOL_ABI, functionName: "getAutoConvertWellMinLp", args: [well] }),
            publicClient.readContract({ address: DIAMOND, abi: PROTOCOL_ABI, functionName: "getAutoConvertWellMaxLp", args: [well] }),
          ]);
          minLpPerWell.push(minLp > 0n ? minLp : 1n);
          maxLpPerWell.push(maxLp > 0n ? maxLp : 10n ** 24n);
        }
        await sendImpersonatedTx(
          rpc,
          publicClient,
          owner,
          DIAMOND,
          encodeFunctionData({ abi: PROTOCOL_ABI, functionName: "endAutoConvert" }),
        );
        await sendImpersonatedTx(
          rpc,
          publicClient,
          owner,
          DIAMOND,
          encodeFunctionData({
            abi: PROTOCOL_ABI,
            functionName: "configureAutoConvert",
            args: [{ wells: [...ac.wells], minLpPerWell, maxLpPerWell }],
          }),
        );
        await sendImpersonatedTx(
          rpc,
          publicClient,
          owner,
          DIAMOND,
          encodeFunctionData({ abi: PROTOCOL_ABI, functionName: "activateAutoConvert" }),
        );
        // Advance 10 Sunrises -> 24h flow window has ~9 samples (~9h / 24h), ready === false, qualified === false
        for (let i = 0; i < 10; i++) {
          await advanceOneSeason(rpc, publicClient, walletClient);
        }
        break;
      }

        default:
          throw new Error(`Unknown scenario: ${scenarioId}`);
      }

      await assertScenarioPostcondition(scenarioId);
      currentScenario = scenarioId;
    } catch (error) {
      try {
        await resetToAnchor();
        currentScenario = "active_100";
      } catch (rollbackError) {
        currentScenario = "unknown";
        const msg = error instanceof Error ? error.message : String(error);
        const rbMsg = rollbackError instanceof Error ? rollbackError.message : String(rollbackError);
        throw new Error(`${msg} (rollback to anchor also failed: ${rbMsg})`);
      }
      throw error;
    }
  }

  async function readSummary() {
    const [season, ac, flow, win, rp] = await Promise.all([
      publicClient.readContract({ address: DIAMOND, abi: PROTOCOL_ABI, functionName: "season" }),
      publicClient.readContract({ address: DIAMOND, abi: PROTOCOL_ABI, functionName: "getAutoConvertState" }),
      publicClient.readContract({ address: DIAMOND, abi: PROTOCOL_ABI, functionName: "getAutoConvertFlowState" }),
      publicClient.readContract({ address: DIAMOND, abi: PROTOCOL_ABI, functionName: "getAutoConvertFlowWindow" }),
      publicClient.readContract({ address: DIAMOND, abi: PROTOCOL_ABI, functionName: "getAutoConvertResetPause" }),
    ]);
    return {
      scenario: currentScenario,
      scenarios: SCENARIOS,
      season: Number(season),
      cycleId: Number(ac.autoConvertCycleId),
      active: ac.active,
      paused: ac.paused,
      resetPaused: rp[0],
      resetPauseUntilSeason: Number(rp[1]),
      outflowPaused: flow.outflowPaused,
      qualified: flow.counter.activated,
      chillFactor: flow.counter.eligibility.toString(),
      requiredChillFactor: flow.requiredChillFactor.toString(),
      windowReady: win.ready,
      windowSamples: Number(win.samples),
      totalBdvConverted: ac.totalBdvConverted.toString(),
    };
  }

  return async function autoConvertScenariosMiddleware(req, res, next) {
    if (!req.url?.startsWith("/__qa/auto-convert")) return next();
    res.setHeader("Content-Type", "application/json");

    try {
      if (req.method === "GET" && req.url === "/__qa/auto-convert/status") {
        await ensureBaseSnapshot();
        res.end(JSON.stringify(await readSummary()));
        return;
      }

      if (req.method === "POST") {
        if (busy) {
          res.statusCode = 409;
          res.end(JSON.stringify({ error: "Another scenario transition is already running" }));
          return;
        }
        busy = true;
        try {
          let rawBody = "";
          for await (const chunk of req) rawBody += chunk;
          const payload = rawBody ? JSON.parse(rawBody) : {};

          if (req.url === "/__qa/auto-convert/scenario") {
            await applyScenario(payload.scenario);
            res.end(JSON.stringify(await readSummary()));
            return;
          }

          if (req.url === "/__qa/auto-convert/advance") {
            await ensureBaseSnapshot();
            const count = Math.max(1, Math.min(25, Number(payload.seasons ?? 1)));
            for (let i = 0; i < count; i++) {
              await advanceOneSeason(rpc, publicClient, walletClient);
            }
            res.end(JSON.stringify(await readSummary()));
            return;
          }
        } finally {
          busy = false;
        }
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ error: "Unknown QA AutoConvert endpoint" }));
    } catch (error) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
    }
  };
}
