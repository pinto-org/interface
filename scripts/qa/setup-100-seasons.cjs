// Local-only script: deploys protocol-audit-combined AutoConvert release onto a running
// local Anvil Base fork (chainId 1337), completes OrderedDeposits migration, installs
// constant-heartbeat Chainlink mocks, runs N real Sunrise seasons (default 100), and
// writes a QA fixture JSON with an anchor snapshot for interactive scenario testing.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function parseArgs(argv) {
  const args = {
    rpc: process.env.PINTO_QA_RPC || "http://127.0.0.1:18569",
    protocol: process.env.PINTO_QA_PROTOCOL_ROOT || "/Users/ash/pinto/protocol-audit-combined",
    inventory:
      process.env.PINTO_QA_INVENTORY ||
      "/Users/ash/pinto/protocol-pcm-rehearsal-20261106/rehearsal/discovery/inventory.json",
    seasons: Number(process.env.PINTO_QA_SEASONS || 100),
    out: path.resolve(__dirname, "../../qa-100-seasons.fixture.local"),
  };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--rpc") args.rpc = argv[++i];
    else if (argv[i] === "--protocol") args.protocol = path.resolve(argv[++i]);
    else if (argv[i] === "--inventory") args.inventory = path.resolve(argv[++i]);
    else if (argv[i] === "--seasons") args.seasons = Number(argv[++i]);
    else if (argv[i] === "--out") args.out = path.resolve(argv[++i]);
  }
  return args;
}

const FEEDS = [
  "0xd7818272B9e248357d13057AAb0B417aF31E817d",
  "0x07DA0E54543a844a80ABE69c8A12F22B3aA59f9D",
  "0x7e860098F58bBFC8648a4311b374B1D669a2bc6B",
  "0x71041dddad3595f9ced3dccfbe3d1f4b0a16bb70",
  "0x43a5c292a453a3bf3606fa856197f09d7b74251a",
];
const GAS = 16_777_216;
const UPGRADE_GAS = 28_000_000;

async function main() {
  const args = parseArgs(process.argv);
  assert.ok(Number.isInteger(args.seasons) && args.seasons >= 1 && args.seasons <= 500, "Invalid seasons count");
  process.chdir(args.protocol);

  const { ethers } = require(path.join(args.protocol, "node_modules/ethers"));
  const { artifacts } = require(path.join(args.protocol, "node_modules/hardhat"));
  const { read } = require(path.join(args.protocol, "scripts/ordered-deposits/files"));
  const { Chain } = require(path.join(args.protocol, "scripts/ordered-deposits/rpc"));
  const { unseal } = require(path.join(args.protocol, "scripts/ordered-deposits/migration"));
  const { DIAMOND } = require(path.join(args.protocol, "scripts/tractor/deploy-redemption-helpers-anvil"));
  const { prepare } = require(path.join(args.protocol, "scripts/wallet-release/deploy"));
  const walletConfig = read(path.join(args.protocol, "scripts/wallet-release/wallet.json"));

  const provider = new ethers.providers.JsonRpcProvider(args.rpc);
  provider.pollingInterval = 50;
  const clientVersion = await provider.send("web3_clientVersion", []);
  assert.match(clientVersion, /^anvil\//, "Target RPC must be local Anvil");
  assert.equal(await provider.send("eth_chainId", []), "0x539", "Anvil chainId must be 1337 (0x539)");

  const inventory = read(args.inventory);
  unseal(inventory);
  assert.equal(inventory.chainId, 8453);
  assert.ok(inventory.tokens.every((t) => t.reconciled), "Inventory must be reconciled");

  const forkAnchor = await provider.getBlock(inventory.block);
  assert.equal(forkAnchor.hash, inventory.hash, `Anvil fork block hash mismatch for block ${inventory.block}`);

  const defaultWallet = ethers.Wallet.fromMnemonic(
    "test test test test test test test test test test test junk",
  ).connect(provider);
  const operatorWallet = ethers.Wallet.fromMnemonic(
    "test test test test test test test test test test test junk",
    "m/44'/60'/0'/0/20",
  ).connect(provider);

  // Plan against chainId 31337 (which protocol-audit-combined's helper binder expects for local forks)
  // while reading exact fork state from our local 1337 Anvil instance.
  const prepProvider = new Proxy(provider, {
    get(target, prop) {
      if (prop === "getNetwork") {
        return async () => ({ chainId: 31337, name: "unknown" });
      }
      if (prop === "send") {
        return async (method, params) => {
          if (method === "eth_chainId") return "0x7a69";
          return target.send(method, params);
        };
      }
      const value = target[prop];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const prepChain = new Chain(prepProvider, DIAMOND);
  const effectiveConfig = { ...walletConfig, backfillOperator: operatorWallet.address };
  console.log(`[1/6] Preparing protocol-audit-combined release plan at block ${inventory.block}...`);
  const plan = await prepare(prepChain, artifacts, effectiveConfig, inventory.block, 31337);

  const allDeployments = [...plan.core.deployments, ...plan.helper.deployments];
  console.log(`[2/6] Deploying ${allDeployments.length} audit-fixed contracts on Anvil (chainId 1337)...`);
  await provider.send("anvil_impersonateAccount", [plan.deployer]);
  await provider.send("anvil_setBalance", [plan.deployer, ethers.utils.hexValue(ethers.utils.parseEther("10"))]);
  await provider.send("anvil_setNonce", [plan.deployer, ethers.utils.hexValue(plan.nonce)]);
  try {
    for (const d of allDeployments) {
      const existingCode = await provider.getCode(d.address);
      if (existingCode !== "0x" && (!d.codeHash || ethers.utils.keccak256(existingCode) === d.codeHash)) {
        continue;
      }
      const hash = await provider.send("eth_sendTransaction", [
        {
          from: plan.deployer,
          data: d.transaction.data,
          nonce: ethers.utils.hexValue(d.transaction.nonce),
          gas: ethers.utils.hexValue(GAS),
        },
      ]);
      const receipt = await provider.waitForTransaction(hash);
      assert.equal(receipt.status, 1, `Deployment failed: ${d.name}`);
      assert.equal(
        receipt.contractAddress.toLowerCase(),
        d.address.toLowerCase(),
        `CREATE address mismatch for ${d.name}`,
      );
      if (d.codeHash) {
        const code = await provider.getCode(d.address);
        assert.equal(ethers.utils.keccak256(code), d.codeHash, `Runtime codeHash mismatch for ${d.name}`);
      }
    }
  } finally {
    await provider.send("anvil_stopImpersonatingAccount", [plan.deployer]);
  }
  console.log(`      Verified all ${allDeployments.length} deployed contracts.`);

  console.log("[3/6] Installing MockConstantHeartbeat on Chainlink feeds before PCM-1 cut...");
  const heartbeat = await artifacts.readArtifact("MockConstantHeartbeat");
  for (const address of FEEDS) {
    const feed = new ethers.Contract(
      address,
      [
        "function decimals() view returns(uint8)",
        "function latestRoundData() view returns(uint80,int256,uint256,uint256,uint80)",
      ],
      provider,
    );
    const answer = (await feed.latestRoundData())[1];
    const decimals = await feed.decimals();
    const mock = await new ethers.ContractFactory(heartbeat.abi, heartbeat.bytecode, defaultWallet).deploy(
      answer,
      decimals,
    );
    await mock.deployTransaction.wait();
    await provider.send("anvil_setCode", [address, await provider.getCode(mock.address)]);
  }

  console.log("[4/6] Executing PCM-1 release cuts & AutoConvert initialization...");
  const owner = plan.core.upgrade.from;
  const checkAcAbi = (await artifacts.readArtifact("AutoConvertViewFacet")).abi;
  const acCheck = new ethers.Contract(DIAMOND, checkAcAbi, provider);
  let cutBlock = await provider.getBlockNumber();
  let alreadyCut = false;
  try {
    const existingAc = await acCheck.getAutoConvertState();
    alreadyCut = Boolean(existingAc.configured);
  } catch {
    alreadyCut = false;
  }
  const executeOwnerTx = async (label, txReq) => {
    const from = txReq.from || owner;
    await provider.send("anvil_impersonateAccount", [from]);
    await provider.send("anvil_setBalance", [from, ethers.utils.hexValue(ethers.utils.parseEther("5"))]);
    try {
      const hash = await provider.send("eth_sendTransaction", [
        {
          from,
          to: txReq.to,
          data: txReq.data,
          value: ethers.utils.hexValue(ethers.BigNumber.from(txReq.value || 0)),
          gas: ethers.utils.hexValue(UPGRADE_GAS),
        },
      ]);
      const receipt = await provider.waitForTransaction(hash);
      assert.equal(receipt.status, 1, `${label} reverted`);
      console.log(`      ${label} executed at block ${receipt.blockNumber} (${receipt.transactionHash})`);
      return receipt;
    } finally {
      await provider.send("anvil_stopImpersonatingAccount", [from]);
    }
  };

  if (!alreadyCut) {
    if (plan.core.preUpgrade) {
      await executeOwnerTx("Stage-1 pre-upgrade cut", plan.core.preUpgrade);
    }
    const cut = await executeOwnerTx("PCM-1 upgrade cut", plan.core.upgrade);
    cutBlock = cut.blockNumber;
  } else {
    console.log("      PCM-1 cut already applied on this Anvil instance.");
  }

  // Verify & apply helper.tractorPipeCut independently of core configuration by checking
  // actual emitted TractorPipePolicySet logs since the fork anchor block.
  if (plan.helper.tractorPipeCut?.transaction) {
    const pipeTopic = ethers.utils.id("TractorPipePolicySet(address,bytes4,bytes32)");
    const pipeIface = new ethers.utils.Interface([
      "event TractorPipePolicySet(address indexed target, bytes4 indexed selector, bytes32 codeHash)",
    ]);
    const expectedPolicies = plan.helper.tractorPipePolicies || [];
    const hasAllPolicies = (logs) => {
      const seen = new Set();
      for (const log of logs) {
        if (log.topics?.[0] !== pipeTopic) continue;
        const parsed = pipeIface.parseLog(log);
        seen.add(
          `${parsed.args.target.toLowerCase()}:${parsed.args.selector.toLowerCase()}:${parsed.args.codeHash.toLowerCase()}`,
        );
      }
      return expectedPolicies.every((p) =>
        seen.has(`${p.target.toLowerCase()}:${p.selector.toLowerCase()}:${p.codeHash.toLowerCase()}`),
      );
    };

    const existingLogs = await provider.getLogs({
      address: DIAMOND,
      fromBlock: inventory.block,
      toBlock: "latest",
      topics: [pipeTopic],
    });
    if (!hasAllPolicies(existingLogs)) {
      const pipeCut = await executeOwnerTx("Tractor Pipe policy cut", plan.helper.tractorPipeCut.transaction);
      assert.ok(hasAllPolicies(pipeCut.logs), "Tractor Pipe policy cut did not emit all expected policies");
      cutBlock = pipeCut.blockNumber;
    } else {
      console.log("      Verified all Tractor Pipe policies are already installed.");
    }
  }
  prepChain.release = plan.core;
  await prepChain.assertRelease(plan.core.digest, await prepChain.topology(cutBlock), cutBlock);
  console.log(`      Verified installed diamond topology at block ${cutBlock}.`);

  console.log("[5/6] Running OrderedDeposits backfill & PCM-2 finalization...");
  const orderedAbi = (await artifacts.readArtifact("OrderedDepositsFacet")).abi;
  const orderedContract = new ethers.Contract(DIAMOND, orderedAbi, provider);
  await provider.send("anvil_impersonateAccount", [operatorWallet.address]);
  await provider.send("anvil_setBalance", [
    operatorWallet.address,
    ethers.utils.hexValue(ethers.utils.parseEther("5")),
  ]);
  try {
    const opSigner = provider.getSigner(operatorWallet.address);
    for (const entry of inventory.tokens) {
      const preStatus = await orderedContract.getOrderedDepositStatus(entry.token);
      if (!preStatus.complete) {
        const batchSize = 25;
        for (let offset = 0; offset < entry.deposits.length; offset += batchSize) {
          const batch = entry.deposits.slice(offset, offset + batchSize).map((d) => ({
            account: d.account,
            stem: d.stem,
          }));
          const tx = await orderedContract
            .connect(opSigner)
            .indexExistingDeposits(entry.token, batch, { gasLimit: GAS });
          const r = await tx.wait();
          assert.equal(r.status, 1, `Backfill failed for ${entry.token} at offset ${offset}`);
        }
      }
      const status = await orderedContract.getOrderedDepositStatus(entry.token);
      assert.equal(status.complete, true, `Ordered deposit coverage incomplete for ${entry.token}`);
    }
  } finally {
    await provider.send("anvil_stopImpersonatingAccount", [operatorWallet.address]);
  }

  const firstMig = await orderedContract.getOrderedDepositMigration(inventory.tokens[0].token);
  if (!firstMig.verified) {
    await provider.send("anvil_impersonateAccount", [owner]);
    try {
      const ownerSigner = provider.getSigner(owner);
      const tx = await orderedContract
        .connect(ownerSigner)
        .finalizeOrderedDepositMigration(
          inventory.tokens.map((t) => t.token),
          ethers.utils.id("pinto-qa-100-seasons-verification"),
          { gasLimit: GAS },
        );
      const finalReceipt = await tx.wait();
      assert.equal(finalReceipt.status, 1, "finalizeOrderedDepositMigration reverted");
      console.log(`      PCM-2 finalized at block ${finalReceipt.blockNumber} (${finalReceipt.transactionHash})`);
    } finally {
      await provider.send("anvil_stopImpersonatingAccount", [owner]);
    }
  } else {
    console.log("      PCM-2 already finalized.");
  }

  // Build combined protocol ABI for Sunrise & AutoConvert reads
  const combinedAbi = [
    ...new Map(
      (
        await Promise.all(
          [
            "SeasonFacet",
            "SeasonGettersFacet",
            "AutoConvertViewFacet",
            "AutoConvertAdminFacet",
            "AutoConvertPolicyFacet",
            "LibAutoConvertFlowActivation",
            "LibAutoConvertSunrise",
            "LibAutoConvertExecution",
          ].map(async (n) => (await artifacts.readArtifact(n)).abi),
        )
      )
        .flat()
        .map((x) => [JSON.stringify(x), x]),
    ).values(),
  ];
  const protocol = new ethers.Contract(DIAMOND, combinedAbi, defaultWallet);

  console.log(`[6/6] Running ${args.seasons} real Sunrise seasons on local Anvil...`);
  const firstSeason = Number(await protocol.season());
  let executedCount = 0;
  let qualifiedSeason = null;
  let firstConversionSeason = null;

  for (let i = 1; i <= args.seasons; i++) {
    const clock = await protocol.time();
    const latest = await provider.getBlock("latest");
    const scheduled = Number(clock.start) + Number(clock.period) * (Number(clock.current) + 1);
    const nextTs = Math.max(scheduled, latest.timestamp + 1);
    await provider.send("evm_setNextBlockTimestamp", [nextTs]);
    const tx = await protocol.sunrise({ gasLimit: GAS });
    const receipt = await tx.wait();

    const parsed = receipt.logs.flatMap((l) => {
      try {
        return [protocol.interface.parseLog(l)];
      } catch {
        return [];
      }
    });
    const decision = parsed.find((e) => e.name === "AutoConvertDecision");
    const ac = await protocol.getAutoConvertState();
    const flow = await protocol.getAutoConvertFlowState();
    const win = await protocol.getAutoConvertFlowWindow();
    const currentSeason = Number(await protocol.season());

    if (flow.counter.activated && qualifiedSeason === null) {
      qualifiedSeason = currentSeason;
    }
    if (decision && Number(decision.args.outcome) === 3) {
      executedCount += 1;
      if (firstConversionSeason === null) firstConversionSeason = currentSeason;
    }

    if (
      i === 1 ||
      i % 10 === 0 ||
      i === args.seasons ||
      (decision && Number(decision.args.outcome) === 3 && executedCount <= 2)
    ) {
      console.log(
        `      [${String(i).padStart(3, " ")}/${args.seasons}] Season ${currentSeason} | win=${win.samples}${win.ready ? "(ready)" : ""} | chill=${flow.counter.eligibility}/${flow.requiredChillFactor} | qual=${flow.counter.activated} | outPause=${flow.outflowPaused} | outcome=${decision ? Number(decision.args.outcome) : "-"} reason=${decision ? Number(decision.args.reason) : "-"} | totalPDV=${(Number(ac.totalBdvConverted) / 1e6).toFixed(2)}`,
      );
    }
  }

  const finalSeason = Number(await protocol.season());
  const finalAc = await protocol.getAutoConvertState();
  const finalFlow = await protocol.getAutoConvertFlowState();
  const finalSchedule = await protocol.getAutoConvertSchedule();
  const anchorSnapshot = await provider.send("evm_snapshot", []);

  const addrByName = Object.fromEntries(allDeployments.map((d) => [d.name, d.address]));
  const stable2Addr = addrByName.PintoStable2 || addrByName.Stable2;
  const stable2Code = stable2Addr ? await provider.getCode(stable2Addr) : undefined;

  const fixture = {
    chainId: 1337,
    noLiveWrites: true,
    startBlock: cutBlock,
    forkBlock: inventory.block,
    rpc: args.rpc,
    publisher: defaultWallet.address,
    wstethDewhitelisted: true,
    anchorSnapshot,
    ...(stable2Addr && stable2Code && stable2Code !== "0x"
      ? {
          stable2: {
            address: stable2Addr,
            codeHash: ethers.utils.keccak256(stable2Code),
          },
        }
      : {}),
    deployments: {
      LibSiloHelpers: addrByName.LibSiloHelpers,
      BeanstalkPrice: addrByName.BeanstalkPrice,
      PriceManipulation: addrByName.PriceManipulation,
      TractorHelpers: addrByName.TractorHelpers,
      SiloHelpers: addrByName.SiloHelpers,
      SiloRedemptionHelpers: addrByName.SiloRedemptionHelpers,
      SowRedemptionBlueprint: addrByName.SowRedemptionBlueprint,
      ConvertUpBlueprint: addrByName.ConvertUpBlueprint,
      SowBlueprint: addrByName.SowBlueprint,
    },
    summary: {
      seasonsRun: args.seasons,
      firstSeason,
      finalSeason,
      qualifiedSeason,
      firstConversionSeason,
      executedCount,
      autoConvertCycleId: Number(finalAc.autoConvertCycleId),
      active: finalAc.active,
      qualified: finalFlow.counter.activated,
      chillFactor: finalFlow.counter.eligibility.toString(),
      requiredChillFactor: finalFlow.requiredChillFactor.toString(),
      hourlyPriceFactor: finalSchedule.hourlyPriceFactor.toString(),
      totalBdvConverted: finalAc.totalBdvConverted.toString(),
    },
  };

  fs.writeFileSync(args.out, `${JSON.stringify(fixture, null, 2)}\n`);
  console.log(`\nDone! Wrote fixture to ${args.out}`);
  console.log(JSON.stringify(fixture.summary, null, 2));
}

main().catch((err) => {
  console.error("setup-100-seasons failed:", err);
  process.exit(1);
});
