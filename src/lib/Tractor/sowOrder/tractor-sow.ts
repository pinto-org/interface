import { TokenValue } from "@/classes/TokenValue";
import { siloHelpersABI } from "@/constants/abi/SiloHelpersABI";
import { sowBlueprintReferralV0ABI } from "@/constants/abi/SowBlueprintReferralV0ABI";
import { sowBlueprintv0ABI } from "@/constants/abi/SowBlueprintv0ABI";
import { tractorHelpersABI } from "@/constants/abi/TractorHelpersABI";
import { diamondABI } from "@/constants/abi/diamondABI";
import {
  SILO_HELPERS_ADDRESS,
  SOW_BLUEPRINT_REFERRAL_V0_ADDRESS,
  SOW_BLUEPRINT_REFERRAL_V0_SELECTOR,
  SOW_BLUEPRINT_V0_ADDRESS,
  SOW_BLUEPRINT_V0_SELECTOR,
  TRACTOR_HELPERS_ADDRESS,
} from "@/constants/address";
import { TIME_TO_BLOCKS } from "@/constants/blocks";
import { PODS } from "@/constants/internalTokens";
import { SOW_BLUEPRINT_DEPLOYMENTS } from "@/constants/tractorDeployments";
import { beanstalkAbi } from "@/generated/contractHooks";
import { TRACTOR_DEPLOYMENT_BLOCK, TRACTOR_TOKEN_STRATEGY_INDICIES } from "@/lib/Tractor/core/constants";
import { getTokenIndexesFromTractorTokenStrategy } from "@/lib/Tractor/core/token-strategy";
import { TractorTokenStrategy } from "@/lib/Tractor/types";
import { TEMPERATURE_DECIMALS } from "@/state/protocol/field";
import { sanitizeNumericInputValue } from "@/utils/string";
import { assertTractorDeploymentReady } from "@/utils/tractorDeployment";
import { sowOrderProgress } from "@/utils/tractorDisplay";
import { includeTractorRoute } from "@/utils/tractorRetirement";
import {
  SOW_RELEASE_SELECTOR,
  SOW_TIMESTAMP_REFERRAL_SELECTOR,
  SOW_TIMESTAMP_SELECTOR,
  sowCompatibleABI,
  sowEntryPoint,
  sowReferralCompatibleABI,
} from "@/utils/tractorSowABI";
import { AdvancedPipeCall, FarmFromMode, Token, TokenDepositData } from "@/utils/types";
import { PublicClient, decodeFunctionData, encodeFunctionData } from "viem";
import { base } from "viem/chains";
import { generateBatchSortDepositsCallData } from "../../claim/depositUtils";
import {
  CreateTractorDataReturnType,
  WithdrawalPlan,
  decodeEncodedTractorDataToAdvancedPipeCalls,
  tractorBlueprintTarget,
} from "../core";
import { loadPublishedRequisitions, loadPublishedRequisitionsByHashes } from "../requisitions/tractor-requisition";
import { LowStalkDepositsMode, WithdrawalPlanFilterParams } from "./../core/shared-tractor-types";
import { getSoilEventQueryOptions } from "./soil-event-query";
import { OrderbookEntry, SowBlueprintData, SowBlueprintDisplayData, TractorSowOrderParams } from "./tractor-sow-types";

// ────────────────────────────────────────────────────────────────────────────────
// CREATE ORDER
// ────────────────────────────────────────────────────────────────────────────────

// Add a helper function to convert SowBlueprintData to display data
export function getSowBlueprintDisplayData(data: SowBlueprintData): SowBlueprintDisplayData {
  return {
    totalAmount: data.sowAmounts.totalAmountToSowAsString,
    minAmount: data.sowAmounts.minAmountToSowPerSeasonAsString,
    maxAmount: data.sowAmounts.maxAmountToSowPerSeasonAsString,
    minTemp: data.minTempAsString,
    maxPodlineLength: data.maxPodlineLengthAsString,
    maxGrownStalkPerBdv: data.maxGrownStalkPerBdvAsString,
    runBlocksAfterSunrise: data.runBlocksAfterSunriseAsString,
    slippageRatio: data.slippageRatioAsString,
    operatorTip: data.operatorParams.operatorTipAmountAsString,
    whitelistedOperators: data.operatorParams.whitelistedOperators,
    tipAddress: data.operatorParams.tipAddress,
  };
}

/** 1% with 18 decimals, the default of the contract. LP tokens are not used while the pool price is further off. */
export const SOW_SLIPPAGE_RATIO = 10n ** 16n;

/**
 * Creates blueprint data from Tractor inputs
 */
export async function createSowTractorData({
  totalAmountToSow,
  temperature,
  minAmountPerSeason,
  maxAmountToSowPerSeason,
  maxPodlineLength,
  maxGrownStalkPerBdv,
  runBlocksAfterSunrise,
  operatorTip,
  whitelistedOperators,
  tokenStrategy,
  publicClient, // Add this parameter
  farmerDeposits,
  userAddress,
  protocolAddress,
  referralAddress, // Add referral address parameter
}: {
  totalAmountToSow: string;
  temperature: string;
  minAmountPerSeason: string;
  maxAmountToSowPerSeason: string;
  maxPodlineLength: string;
  maxGrownStalkPerBdv: string;
  runBlocksAfterSunrise: string;
  operatorTip: string;
  whitelistedOperators: `0x${string}`[];
  tokenStrategy: TractorTokenStrategy;
  publicClient: PublicClient;
  farmerDeposits?: Map<Token, TokenDepositData>;
  userAddress?: `0x${string}`;
  protocolAddress?: `0x${string}`;
  referralAddress?: `0x${string}`; // Optional referral address
}): Promise<CreateTractorDataReturnType> {
  if (!protocolAddress) throw new Error("Protocol address is required to prepare an order");
  const hasTractorHelpers = Boolean(import.meta.env.VITE_TRACTOR_HELPERS_ADDRESS);
  const hasSiloHelpers = Boolean(import.meta.env.VITE_SILO_HELPERS_ADDRESS);
  const hasSowBlueprint = Boolean(
    referralAddress ? import.meta.env.VITE_SOW_REFERRAL_BLUEPRINT_ADDRESS : import.meta.env.VITE_SOW_BLUEPRINT_ADDRESS,
  );
  const explicitSowRelease = hasTractorHelpers && hasSiloHelpers && hasSowBlueprint;
  const partialSowRelease = (hasTractorHelpers || hasSiloHelpers || hasSowBlueprint) && !explicitSowRelease;
  await assertTractorDeploymentReady(publicClient, protocolAddress, {
    explicit: explicitSowRelease,
    partial: partialSowRelease,
    blueprint: referralAddress ? SOW_BLUEPRINT_REFERRAL_V0_ADDRESS : SOW_BLUEPRINT_V0_ADDRESS,
    silo: SILO_HELPERS_ADDRESS,
    tractor: TRACTOR_HELPERS_ADDRESS,
  });
  // Add more detailed debug logs
  // console.debug("tokenStrategy received:", tokenStrategy);
  // console.debug("tokenStrategy.type:", tokenStrategy.type);
  // console.debug(
  //   "tokenStrategy.address:",
  //   tokenStrategy.type === "SPECIFIC_TOKEN" ? tokenStrategy.addresses?.[0] : "N/A",
  // );

  // Convert inputs to appropriate types
  const totalAmount = sanitizeNumericInputValue(totalAmountToSow, 6).tv.toBigInt();
  const minAmount = sanitizeNumericInputValue(minAmountPerSeason, 6).tv.toBigInt();
  const maxAmount = sanitizeNumericInputValue(maxAmountToSowPerSeason, 6).tv.toBigInt();

  // Fix for maxPodlineLength - convert to a full number without truncation
  // Remove commas, parse as float, multiply by 1e6 to get the raw value without truncation
  const maxPodlineBigInt = sanitizeNumericInputValue(maxPodlineLength, 6).tv.toBigInt();
  const maxGrownStalk = sanitizeNumericInputValue(maxGrownStalkPerBdv, 6).tv.toBigInt();
  const runBlocks = BigInt(runBlocksAfterSunrise); // Direct block number value
  const temp = sanitizeNumericInputValue(temperature, 6).tv.toBigInt();
  const tip = sanitizeNumericInputValue(operatorTip, 6).tv.toBigInt();

  // Get source token indices based on strategy
  let sourceTokenIndices: number[];
  if (tokenStrategy.type === "LOWEST_SEEDS") {
    // console.debug("Using LOWEST_SEEDS strategy");
    sourceTokenIndices = [TRACTOR_TOKEN_STRATEGY_INDICIES.LOWEST_SEEDS];
  } else if (tokenStrategy.type === "LOWEST_PRICE") {
    // console.debug("Using LOWEST_PRICE strategy");
    sourceTokenIndices = [TRACTOR_TOKEN_STRATEGY_INDICIES.LOWEST_PRICE];
  } else if (tokenStrategy.type === "SPECIFIC_TOKEN") {
    // console.debug("Using SPECIFIC_TOKEN strategy with address:", tokenStrategy.addresses?.[0]);
    const indexes = await getTokenIndexesFromTractorTokenStrategy(publicClient, tokenStrategy);
    console.debug("Got token index:", indexes);
    sourceTokenIndices = indexes;
  } else {
    console.debug("Unknown strategy type:", tokenStrategy);
    sourceTokenIndices = [];
  }

  // Log the final indices
  // console.debug("Final sourceTokenIndices:", sourceTokenIndices);

  // Create the SowBlueprintStruct
  const sowBlueprintStruct = {
    sowParams: {
      sourceTokenIndices,
      sowAmounts: {
        totalAmountToSow: totalAmount,
        minAmountToSowPerSeason: minAmount,
        maxAmountToSowPerSeason: maxAmount,
      },
      minTemp: temp,
      maxPodlineLength: maxPodlineBigInt,
      maxGrownStalkPerBdv: maxGrownStalk,
      runBlocksAfterSunrise: runBlocks,
      slippageRatio: SOW_SLIPPAGE_RATIO,
    },
    opParams: {
      whitelistedOperators: whitelistedOperators as readonly `0x${string}`[],
      tipAddress: "0x0000000000000000000000000000000000000000" as `0x${string}`,
      operatorTipAmount: tip,
    },
  };

  // console.debug("Struct before encoding:", {
  //   sowParams: {
  //     sourceTokenIndices: sowBlueprintStruct.sowParams.sourceTokenIndices,
  //     sowAmounts: {
  //       totalAmountToSow: sowBlueprintStruct.sowParams.sowAmounts.totalAmountToSow.toString(),
  //       minAmountToSowPerSeason: sowBlueprintStruct.sowParams.sowAmounts.minAmountToSowPerSeason.toString(),
  //       maxAmountToSowPerSeason: sowBlueprintStruct.sowParams.sowAmounts.maxAmountToSowPerSeason.toString(),
  //     },
  //     minTemp: sowBlueprintStruct.sowParams.minTemp.toString(),
  //     maxPodlineLength: sowBlueprintStruct.sowParams.maxPodlineLength.toString(),
  //     maxGrownStalkPerBdv: sowBlueprintStruct.sowParams.maxGrownStalkPerBdv.toString(),
  //     runBlocksAfterSunrise: sowBlueprintStruct.sowParams.runBlocksAfterSunrise.toString(),
  //   },
  //   opParams: {
  //     whitelistedOperators: sowBlueprintStruct.opParams.whitelistedOperators,
  //     tipAddress: sowBlueprintStruct.opParams.tipAddress,
  //     operatorTipAmount: sowBlueprintStruct.opParams.operatorTipAmount.toString(),
  //   },
  // });

  // Encode the blueprint call - use referral version if referralAddress is provided
  const blueprintAddress = referralAddress ? SOW_BLUEPRINT_REFERRAL_V0_ADDRESS : SOW_BLUEPRINT_V0_ADDRESS;

  const sowBlueprintCall = referralAddress
    ? encodeFunctionData({
        abi: sowBlueprintReferralV0ABI,
        functionName: "sowBlueprintReferral",
        args: [
          {
            params: sowBlueprintStruct,
            referral: referralAddress,
          },
        ],
      })
    : encodeFunctionData({
        abi: sowCompatibleABI,
        functionName: sowEntryPoint(explicitSowRelease),
        args: [sowBlueprintStruct],
      });

  // console.debug("Using blueprint:", referralAddress ? "sowBlueprintReferral" : "sowBlueprintv0");
  // console.debug("Blueprint address:", blueprintAddress);
  // if (referralAddress) {
  //   console.debug("Referral address:", referralAddress);
  // }

  // Step 1: Wrap the blueprint call in an advancedPipe call
  const pipeCall = encodeFunctionData({
    abi: beanstalkAbi,
    functionName: "advancedPipe",
    args: [
      [
        {
          target: blueprintAddress,
          callData: sowBlueprintCall,
          clipboard: "0x0000" as `0x${string}`, // Minimal clipboard data
        },
      ],
      0n, // outputIndex parameter as BigInt
    ],
  });

  const advFarmCall = encodeFunctionData({
    abi: beanstalkAbi,
    functionName: "advancedFarm",
    args: [
      [
        {
          callData: pipeCall,
          clipboard: "0x" as `0x${string}`, // Empty clipboard
        },
      ],
    ],
  });

  // Step 3: Generate deposit optimization calls separately (for the user transaction)
  let depositOptimizationCalls: `0x${string}`[] | undefined;

  if (farmerDeposits && userAddress && protocolAddress) {
    // console.debug("Generating deposit optimization calls for user transaction");

    try {
      depositOptimizationCalls = await generateBatchSortDepositsCallData(
        userAddress,
        farmerDeposits,
        publicClient,
        protocolAddress,
      );

      // console.debug(`Generated ${depositOptimizationCalls.length} deposit optimization calls for user transaction`);
    } catch (error) {
      console.warn("Failed to generate deposit optimization calls:", error);
      // Continue without optimization calls - don't fail the entire transaction
    }
  }

  // console.debug("Raw sowBlueprintv0 call:", sowBlueprintCall);
  // console.debug("advancedPipe call:", pipeCall);
  // console.debug("Final blueprint data:", advFarmCall);

  return {
    data: advFarmCall,
    operatorPasteInstrs: [], // TODO: Update if needed
    rawCall: sowBlueprintCall, // Return the raw call data
    depositOptimizationCalls, // Return optimization calls for user transaction
  };
}

// ────────────────────────────────────────────────────────────────────────────────
// DECODE / TRANSFORM BLUEPRINT DATA
// ────────────────────────────────────────────────────────────────────────────────

export function handleDecodeSowV0BlueprintFromAdvancedPipe(
  calls: readonly AdvancedPipeCall[] | undefined,
  chainId: number,
): SowBlueprintData | null {
  if (!calls?.length) {
    // console.debug("[Tractor/handleDecodeBlueprintFromAdvancedPipe] No calls provided. Returning null.");
    return null;
  }

  const sowBlueprintData = calls[0].callData;

  try {
    const sowDecoded = decodeFunctionData({
      abi: sowCompatibleABI,
      data: sowBlueprintData,
    });

    const params = sowDecoded.args?.[0];

    return transformSowRequisitionEvent(params, chainId);
  } catch (error) {
    console.error("Failed to decode sowBlueprintv0 data:", error);
  }

  return null;
}

export function handleDecodeSowReferralBlueprintFromAdvancedPipe(
  calls: readonly AdvancedPipeCall[] | undefined,
  chainId: number,
): { blueprintData: SowBlueprintData; referralAddress: `0x${string}` } | null {
  if (!calls?.length) {
    // console.debug("[Tractor/handleDecodeSowReferralBlueprintFromAdvancedPipe] No calls provided. Returning null.");
    return null;
  }

  const sowBlueprintData = calls[0].callData;

  try {
    const sowDecoded = decodeFunctionData({
      abi: sowReferralCompatibleABI,
      data: sowBlueprintData,
    });

    const referralStruct = sowDecoded.args?.[0];

    if (!referralStruct || typeof referralStruct !== "object" || !("params" in referralStruct)) {
      console.error("Invalid referral struct");
      return null;
    }

    const params = referralStruct.params;
    const referralAddress = referralStruct.referral as `0x${string}`;

    const blueprintData = transformSowRequisitionEvent(params, chainId);

    if (!blueprintData) {
      return null;
    }

    return {
      blueprintData,
      referralAddress,
    };
  } catch (error) {
    console.error("Failed to decode sowBlueprintReferral data:", error);
  }

  return null;
}

export function transformSowRequisitionEvent(params: unknown | null, chainId: number) {
  try {
    if (!shallowCheckIsSowParams(params)) {
      // console.debug("[Tractor/transformSowRequisitionEvent] Invalid parameters");
      return null;
    }

    const { sowParams: sp, opParams: op } = params;
    const runBlocksAfterSunrise =
      sp.runSecondsAfterSunrise !== undefined
        ? sp.runSecondsAfterSunrise * TIME_TO_BLOCKS.second
        : sp.runBlocksAfterSunrise;

    return {
      sourceTokenIndices: sp.sourceTokenIndices,
      sowAmounts: {
        totalAmountToSow: sp.sowAmounts.totalAmountToSow,
        totalAmountToSowAsString: TokenValue.fromBlockchain(sp.sowAmounts.totalAmountToSow, 6).toHuman(),
        minAmountToSowPerSeason: sp.sowAmounts.minAmountToSowPerSeason,
        minAmountToSowPerSeasonAsString: TokenValue.fromBlockchain(sp.sowAmounts.minAmountToSowPerSeason, 6).toHuman(),
        maxAmountToSowPerSeason: sp.sowAmounts.maxAmountToSowPerSeason,
        maxAmountToSowPerSeasonAsString: TokenValue.fromBlockchain(sp.sowAmounts.maxAmountToSowPerSeason, 6).toHuman(),
      },
      minTemp: sp.minTemp,
      minTempAsString: TokenValue.fromBlockchain(sp.minTemp, 6).toHuman(),
      maxPodlineLength: sp.maxPodlineLength,
      maxPodlineLengthAsString: TokenValue.fromBlockchain(sp.maxPodlineLength, 6).toHuman(),
      maxGrownStalkPerBdv: sp.maxGrownStalkPerBdv,
      maxGrownStalkPerBdvAsString: TokenValue.fromBlockchain(sp.maxGrownStalkPerBdv, 6).toHuman(),
      runBlocksAfterSunrise,
      runBlocksAfterSunriseAsString: runBlocksAfterSunrise.toString(),
      runSecondsAfterSunrise: sp.runSecondsAfterSunrise,
      slippageRatio: sp.slippageRatio,
      slippageRatioAsString: TokenValue.fromBlockchain(sp.slippageRatio, 18).toHuman(),
      operatorParams: {
        whitelistedOperators: op.whitelistedOperators,
        tipAddress: op.tipAddress,
        operatorTipAmount: op.operatorTipAmount,
        operatorTipAmountAsString: TokenValue.fromBlockchain(op.operatorTipAmount, 6).toHuman(),
      },
      fromMode: FarmFromMode.INTERNAL,
    };
  } catch (e) {
    console.debug("[Tractor/transformSowRequisitionEvent] Failed to transform sowParams:", e);
  }

  return null;
}

/**
 * Unwraps decoded sow data if it's in the referral format
 * Returns just the SowBlueprintData regardless of whether it came from v0 or referral blueprint
 */
export function unwrapSowBlueprintData(
  decodedResult: SowBlueprintData | { blueprintData: SowBlueprintData; referralAddress: `0x${string}` } | null,
): SowBlueprintData | null {
  if (!decodedResult) return null;

  if ("blueprintData" in decodedResult) {
    // Wrapped referral format
    return decodedResult.blueprintData;
  }

  // Already unwrapped v0 format
  return decodedResult;
}

/**
 * Decodes sow data from encoded function call
 * Supports the v0, release and timestamp blueprints, with or without a referral
 */
export function decodeSowTractorData(
  encodedData: `0x${string}`,
  chainId: number = base.id,
): SowBlueprintData | { blueprintData: SowBlueprintData; referralAddress: `0x${string}` } | null {
  try {
    const calls = decodeEncodedTractorDataToAdvancedPipeCalls(encodedData, "sowV0");

    if (calls?.length) {
      const callData = calls[0].callData;

      // Check the function selector (first 4 bytes) to determine which ABI to use
      const selector = callData.slice(0, 10) as `0x${string}`;

      if (selector === SOW_BLUEPRINT_REFERRAL_V0_SELECTOR || selector === SOW_TIMESTAMP_REFERRAL_SELECTOR) {
        // Use referral blueprint ABI
        return handleDecodeSowReferralBlueprintFromAdvancedPipe(calls, chainId);
      } else if (
        selector === SOW_BLUEPRINT_V0_SELECTOR ||
        selector === SOW_RELEASE_SELECTOR ||
        selector === SOW_TIMESTAMP_SELECTOR
      ) {
        // Use v0 blueprint ABI
        return handleDecodeSowV0BlueprintFromAdvancedPipe(calls, chainId);
      } else {
        console.warn(
          `Unknown blueprint selector: ${selector}.`,
          `Expected ${SOW_BLUEPRINT_V0_SELECTOR} (v0) or ${SOW_BLUEPRINT_REFERRAL_V0_SELECTOR} (referral)`,
          "This order will be skipped.",
        );
        return null; // Make explicit
      }
    }
  } catch (e) {
    console.error("Failed to decode Sow Tractor Data:", e);
  }

  return null;
}

// ────────────────────────────────────────────────────────────────────────────────
// FETCH ORDERS
// ────────────────────────────────────────────────────────────────────────────────

export interface LoadOrderbookDataOptions {
  cancelled?: boolean;
  filterOutCompleted?: boolean;
  currentSeason?: number;
  /** Defaults to true. History-only consumers may omit the Soil allocation pass;
   * they must not use amountSowableNextSeasonConsideringAvailableSoil as a forecast. */
  includeSoilForecast?: boolean;
}

export async function loadOrderbookData(
  address: string | undefined,
  protocolAddress: `0x${string}` | undefined,
  publicClient: PublicClient | null,
  latestBlock?: { number: bigint; timestamp: bigint } | null,
  maxTemperature?: number,
  activeApiEntries?: OrderbookEntry[],
  lookbackBlocks?: bigint,
  options?: LoadOrderbookDataOptions,
): Promise<OrderbookEntry[]> {
  if (!protocolAddress || !publicClient) return [];

  const loadOptions = { filterOutCompleted: true, ...options };

  const knownBlueprintHashes = new Set<string>(
    activeApiEntries?.map((order) => order.requisition.blueprintHash.toLowerCase()) ?? [],
  );

  const rawFromBlock =
    lookbackBlocks && latestBlock?.number ? latestBlock.number - lookbackBlocks : TRACTOR_DEPLOYMENT_BLOCK;
  const fromBlock = rawFromBlock > TRACTOR_DEPLOYMENT_BLOCK ? rawFromBlock : TRACTOR_DEPLOYMENT_BLOCK;

  try {
    // First, get the current pod line from the protocol
    let currentPodLine = TokenValue.ZERO;

    // Fetch SowOrderComplete events to identify completed orders
    // console.debug("[TRACTOR/loadOrderbookData] Fetching...");

    const [podIndexResult, harvestableIndexResult, sowOrderCompleteEvents, _requisitions] = await Promise.all([
      publicClient.readContract({ address: protocolAddress, abi: diamondABI, args: [0n], functionName: "podIndex" }),
      publicClient.readContract({
        address: protocolAddress,
        abi: diamondABI,
        args: [0n],
        functionName: "harvestableIndex",
      }),
      publicClient.getContractEvents({
        address: [...SOW_BLUEPRINT_DEPLOYMENTS],
        abi: sowBlueprintv0ABI,
        eventName: "SowOrderComplete",
        fromBlock: fromBlock,
        toBlock: "latest",
      }),
      loadPublishedRequisitions(address, protocolAddress, publicClient, latestBlock, "sowBlueprintv0", fromBlock),
    ]);

    let requisitions = _requisitions?.sowBlueprintv0 ?? [];
    const cancelledHashes = _requisitions?.cancelledHashes ?? new Set<string>();
    const allWindowPublishedHashes = _requisitions?.allPublishedHashes ?? new Set<string>();

    // When loading cancelled orders, an order published before the lookback window and
    // cancelled after the API cursor appears in cancelledHashes without a matching
    // PublishRequisition event in the window. Resolve only those unresolved hashes in bounded ranges.
    if (loadOptions.cancelled && fromBlock > TRACTOR_DEPLOYMENT_BLOCK) {
      const unresolvedCancelledHashes = new Set(
        Array.from(cancelledHashes).filter(
          (hash) => !knownBlueprintHashes.has(hash) && !allWindowPublishedHashes.has(hash),
        ),
      );
      if (unresolvedCancelledHashes.size > 0) {
        const backfilled = await loadPublishedRequisitionsByHashes(
          address,
          protocolAddress,
          publicClient,
          latestBlock,
          "sowBlueprintv0",
          unresolvedCancelledHashes,
          TRACTOR_DEPLOYMENT_BLOCK,
          fromBlock - 1n,
        );
        if (backfilled?.sowBlueprintv0.length) {
          requisitions = [...requisitions, ...backfilled.sowBlueprintv0];
        }
      }
    }

    if (podIndexResult && harvestableIndexResult) {
      // Pod line is podIndex - harvestableIndex
      currentPodLine = TokenValue.fromBlockchain(podIndexResult - harvestableIndexResult, 6);
    } else {
      // console.error("[TRACTOR/loadOrderbookData] Failed to get current pod line");
      // Continue with zero if we can't get the current pod line
    }

    // Create a set of completed blueprint hashes
    const completedOrders = new Set<`0x${string}`>(
      loadOptions.filterOutCompleted
        ? sowOrderCompleteEvents
            .map((event) => event.args?.blueprintHash)
            .filter((hash): hash is `0x${string}` => hash !== undefined)
        : [],
    );

    // Filter requisitions according to requested cancellation mode and completion status
    const activeRequisitions = requisitions.filter((req) => {
      if (!includeTractorRoute(req.requisition.blueprint.data, loadOptions)) return false;
      const hash = req.requisition.blueprintHash;
      if (knownBlueprintHashes.has(hash.toLowerCase())) {
        return false;
      }
      if (loadOptions.cancelled) {
        return Boolean(req.isCancelled);
      }
      return !req.isCancelled && !completedOrders.has(req.requisition.blueprintHash);
    });

    // Decode data and sort requisitions by temperature (lowest first)
    const requisitionsWithTemperature = activeRequisitions
      .map((requisition) => {
        const decodedResult = decodeSowTractorData(requisition.requisition.blueprint.data);

        // Handle both v0 and referral blueprint formats
        let blueprintData: SowBlueprintData | null = null;
        let referralAddress: `0x${string}` | undefined;

        if (decodedResult) {
          if ("blueprintData" in decodedResult) {
            // Referral blueprint
            blueprintData = decodedResult.blueprintData;
            referralAddress = decodedResult.referralAddress;
          } else {
            // Regular v0 blueprint
            blueprintData = decodedResult;
          }
        }

        return {
          requisition,
          temperature: blueprintData?.minTemp || 0n,
          decodedData: blueprintData,
          referralAddress,
        };
      })
      .filter((item) => {
        // Filter out requisitions that failed to decode
        if (!item.decodedData) {
          console.warn(
            `Skipping requisition ${item.requisition.requisition.blueprintHash} - failed to decode blueprint data`,
          );
          return false;
        }
        return true;
      });

    // Sort requisitions by temperature
    requisitionsWithTemperature.sort((a, b) => Number(a.temperature - b.temperature));

    // console.debug("[TRACTOR/loadOrderbookData] initial fetch results: ", {
    //   raw: {
    //     podIndexResult,
    //     harvestableIndexResult,
    //     completedOrders,
    //     activeRequisitions,
    //     requisitionsWithTemperature,
    //   },
    //   currentPodLine: currentPodLine.toHuman(),
    //   activeRequisitions: activeRequisitions?.length,
    //   completedOrders: completedOrders.size,
    // });

    // Track used withdrawal plans per publisher for allocation priority
    const publisherWithdrawalPlans: { [publisher: string]: any[] } = {};

    // Process requisitions in a single loop (already sorted by temperature)
    const completedOrdersLower = new Set(Array.from(completedOrders, (h) => h.toLowerCase()));
    const orderbookData: OrderbookEntry[] = (activeApiEntries ?? []).filter((entry) => {
      if (!includeTractorRoute(entry.requisition.blueprint.data, loadOptions)) return false;
      const hashLower = entry.requisition.blueprintHash.toLowerCase();
      if (!loadOptions.cancelled && cancelledHashes.has(hashLower)) return false;
      if (!!loadOptions.filterOutCompleted && (entry.isComplete || completedOrdersLower.has(hashLower))) return false;
      return true;
    });

    // console.debug("\nProcessing orderbook data:");

    for (let i = 0; i < requisitionsWithTemperature.length; i++) {
      const { requisition, decodedData, referralAddress } = requisitionsWithTemperature[i];
      const publisher = requisition.requisition.blueprint.publisher;

      // console.debug(`\n--- Processing Order #${i + 1} ---`);
      // if (decodedData) {
      //   console.debug(`Temperature: ${decodedData.minTempAsString}%`);
      // }
      // console.debug(`Publisher: ${publisher}`);

      try {
        // Get pintos left to sow from the appropriate contract
        const pintosLeft = await publicClient.readContract({
          address: tractorBlueprintTarget(requisition.requisition.blueprint.data),
          abi: sowBlueprintv0ABI,
          functionName: "getPintosLeftToSow",
          args: [requisition.requisition.blueprintHash],
        });

        const progress = sowOrderProgress(decodedData?.sowAmounts.totalAmountToSow ?? 0n, pintosLeft);
        const finalPintosLeft = TokenValue.fromBlockchain(progress.remaining, 6);
        if (progress.complete) {
          if (!loadOptions.filterOutCompleted)
            orderbookData.push({
              ...requisition,
              decodedData: decodedData ?? undefined,
              referralAddress,
              isComplete: true,
              pintosLeftToSow: TokenValue.ZERO,
              totalAvailablePinto: TokenValue.ZERO,
              currentlySowable: TokenValue.ZERO,
              amountSowableNextSeason: TokenValue.ZERO,
              amountSowableNextSeasonConsideringAvailableSoil: TokenValue.ZERO,
              estimatedPlaceInLine: TokenValue.ZERO,
              minTemp: TokenValue.fromBlockchain(decodedData?.minTemp ?? 0n, TEMPERATURE_DECIMALS),
            });
          continue;
        }

        // console.debug(`Pintos Left to Sow: ${finalPintosLeft.toHuman()}`);

        // Handle withdrawal plan calculation with temperature priority
        let withdrawalPlan: WithdrawalPlan | null = null;
        let totalAvailablePinto = TokenValue.ZERO;

        if (decodedData) {
          // Get existing withdrawal plans for this publisher
          const existingPlans = publisherWithdrawalPlans[publisher] || [];
          // console.debug("Existing plans for publisher:", existingPlans.length);

          let combinedExistingPlan = null;

          // If we have existing plans, combine them
          if (existingPlans.length > 0) {
            try {
              // Combine all existing withdrawal plans for this publisher
              const combinedPlan = (await publicClient.readContract({
                address: TRACTOR_HELPERS_ADDRESS,
                abi: tractorHelpersABI,
                functionName: "combineWithdrawalPlans",
                args: [existingPlans],
              })) as any;

              combinedExistingPlan = combinedPlan;

              // console.debug("Combined existing plans for publisher:", publisher);
              // console.debug(
              //   "Total available PINTO in combined plan:",
              //   TokenValue.fromBlockchain(combinedPlan.totalAvailableBeans, 6).toHuman(),
              // );
            } catch (error) {
              console.error("Failed to combine withdrawal plans:", error);
              combinedExistingPlan = null;
            }
          }

          const filterParams: WithdrawalPlanFilterParams = {
            maxGrownStalkPerBdv: decodedData.maxGrownStalkPerBdv,
            minStem: 0n,
            excludeGerminatingDeposits: false,
            excludeBean: false,
            lowStalkDeposits: LowStalkDepositsMode.USE,
            lowGrownStalkPerBdv: 0n,
            maxStem: TokenValue.MAX_INT96.toBigInt(),
            seedDifference: 0n,
          };

          // Get a new withdrawal plan that excludes deposits already allocated to other orders
          try {
            const emptyPlan = {
              sourceTokens: [] as readonly `0x${string}`[],
              stems: [] as readonly (readonly bigint[])[],
              amounts: [] as readonly (readonly bigint[])[],
              availableBeans: [] as readonly bigint[],
              totalAvailableBeans: 0n,
            };

            withdrawalPlan = await publicClient.readContract({
              address: SILO_HELPERS_ADDRESS,
              abi: siloHelpersABI,
              functionName: "getWithdrawalPlanExcludingPlan",
              args: [
                publisher,
                decodedData.sourceTokenIndices,
                decodedData.sowAmounts.totalAmountToSow,
                filterParams as never,
                // decodedData.maxGrownStalkPerBdv,
                combinedExistingPlan || emptyPlan,
              ],
            });

            // console.debug("Got updated withdrawal plan excluding existing orders");
            totalAvailablePinto = TokenValue.fromBlockchain(withdrawalPlan.totalAvailableBeans, 6);

            // Add this plan to the list of existing plans for future orders
            if (withdrawalPlan.sourceTokens.length > 0) {
              if (!publisherWithdrawalPlans[publisher]) {
                publisherWithdrawalPlans[publisher] = [];
              }
              publisherWithdrawalPlans[publisher].push(withdrawalPlan);
            }
          } catch (error) {
            // console.error("Failed to get updated withdrawal plan:", error);
            // If the error is "No beans available", set the plan to empty
            if (error instanceof Error && error.message?.includes("No beans available")) {
              // console.debug("No beans available for this order, setting available PINTO to 0");
              withdrawalPlan = {
                sourceTokens: [] as readonly `0x${string}`[],
                stems: [] as readonly (readonly bigint[])[],
                amounts: [] as readonly (readonly bigint[])[],
                availableBeans: [] as readonly bigint[],
                totalAvailableBeans: 0n,
              };
              totalAvailablePinto = TokenValue.ZERO;
            }
          }
        }

        // Calculate how much PINTO this order can use
        const currentlySowable = TokenValue.min(finalPintosLeft, totalAvailablePinto);
        // console.debug(`Total available PINTO: ${totalAvailablePinto.toHuman()}`);
        // console.debug(`Currently sowable: ${currentlySowable.toHuman()}`);

        // Calculate amountSowableNextSeason as the greater of currentlySowable and minAmountToSowPerSeason
        let amountSowableNextSeason = currentlySowable;
        if (decodedData?.sowAmounts.maxAmountToSowPerSeason) {
          const maxAmountToSowPerSeason = TokenValue.fromBlockchain(decodedData.sowAmounts.maxAmountToSowPerSeason, 6);
          amountSowableNextSeason = TokenValue.min(currentlySowable, maxAmountToSowPerSeason);
          // console.debug(`Min amount to sow per season: ${maxAmountToSowPerSeason.toHuman()}`);
          // console.debug(`Amount sowable next season: ${amountSowableNextSeason.toHuman()}`);
        }

        if (!withdrawalPlan) {
          console.warn(
            `[Tractor/loadOrderbookData] No withdrawal plan available for requisition ${requisition.requisition.blueprintHash}; treating available PINTO as 0`,
          );
          orderbookData.push({
            ...requisition,
            pintosLeftToSow: finalPintosLeft,
            totalAvailablePinto: TokenValue.ZERO,
            currentlySowable: TokenValue.ZERO,
            amountSowableNextSeason: TokenValue.ZERO,
            amountSowableNextSeasonConsideringAvailableSoil: TokenValue.ZERO,
            estimatedPlaceInLine: TokenValue.fromBlockchain(0n, 6),
            minTemp: TokenValue.ZERO,
            withdrawalPlan: undefined,
            decodedData: decodedData ?? undefined,
            referralAddress,
          } as any);
          continue;
        }

        orderbookData.push({
          ...requisition,
          pintosLeftToSow: finalPintosLeft,
          totalAvailablePinto,
          currentlySowable,
          amountSowableNextSeason,
          amountSowableNextSeasonConsideringAvailableSoil: TokenValue.ZERO, // Initialize to zero, will be set in second pass
          estimatedPlaceInLine: TokenValue.ZERO, // Initialize to zero, will be set in second pass
          minTemp: TokenValue.fromBigInt(decodedData?.minTemp || 0n, TEMPERATURE_DECIMALS),
          withdrawalPlan,
          decodedData: decodedData ?? undefined,
          referralAddress, // Add referral address if present
        } as any);
      } catch (error) {
        console.error(`Failed to get data for requisition ${requisition.requisition.blueprintHash}:`, error);
        orderbookData.push({
          ...requisition,
          pintosLeftToSow: TokenValue.ZERO,
          progressUnknown: true,
          totalAvailablePinto: TokenValue.ZERO,
          currentlySowable: TokenValue.ZERO,
          amountSowableNextSeason: TokenValue.ZERO,
          amountSowableNextSeasonConsideringAvailableSoil: TokenValue.ZERO,
          estimatedPlaceInLine: TokenValue.fromBlockchain(0n, 6),
          minTemp: TokenValue.ZERO,
          withdrawalPlan: undefined,
          decodedData: decodedData ?? undefined,
          referralAddress, // Add referral address if present
        } as any);
      }
    }

    // Running total of place in line, starting with current pod line
    let runningPlaceInLine = currentPodLine;

    orderbookData.sort((a, b) => a.minTemp.sub(b.minTemp).toNumber());

    for (let i = 0; i < orderbookData.length; i++) {
      const entry = orderbookData[i];
      // If this order will have some pods sown next season, update the running place in line
      // for future orders by adding this order's pod amount
      if (entry.amountSowableNextSeason.gt(0)) {
        entry.estimatedPlaceInLine = TokenValue.fromBlockchain(runningPlaceInLine.toBigInt(), PODS.decimals);
        const podsToMint = entry.amountSowableNextSeason.mul(entry.minTemp.add(1).div(100)).reDecimal(PODS.decimals);
        runningPlaceInLine = runningPlaceInLine.add(podsToMint);
      }
    }

    // Publisher cards use signed terms and execution history, not a Soil forecast.
    // An empty orderbook also needs no historical Soil read or allocation.
    if (loadOptions.includeSoilForecast === false || orderbookData.length === 0) return orderbookData;

    let availableSoil = TokenValue.ZERO;
    // Get the total amount of soil available from the protocol
    try {
      // Query for the most recent Soil event
      const soilQueryOptions = getSoilEventQueryOptions(latestBlock?.number, loadOptions.currentSeason);
      const soilEvents = await publicClient.getContractEvents({
        address: protocolAddress,
        abi: diamondABI,
        eventName: "Soil",
        ...soilQueryOptions,
      });

      // Get the most recent event (should be the last one)
      if (soilEvents.length > 0) {
        const latestSoilEvent = soilEvents[soilEvents.length - 1];
        const soilAmount = latestSoilEvent.args?.soil;

        if (soilAmount) {
          availableSoil = TokenValue.fromBlockchain(soilAmount, 6);
          // console.debug(`\nCurrent soil from latest Soil event: ${availableSoil.toHuman()}`);
        }
      } else {
        // console.debug(`No Soil events found, falling back to estimation`);
      }

      // If we couldn't get soil from events, fall back to estimate
      if (availableSoil.eq(0)) {
        availableSoil = orderbookData.reduce((total, entry) => total.add(entry.currentlySowable), TokenValue.ZERO);
        // console.debug(`\nEstimated soil from orderbook data: ${availableSoil.toHuman()}`);
      }
    } catch (error) {
      // console.error("Failed to get soil from on chain:", error);
      // Fall back to estimating soil as the sum of all currentlySowable values
      availableSoil = orderbookData.reduce((total, entry) => total.add(entry.currentlySowable), TokenValue.ZERO);
      // console.debug(`\nFalling back to estimated soil: ${availableSoil.toHuman()}`);
    }

    // Sort orderbook entries by operator tip amount (highest first)
    const orderbookDataWithTips = orderbookData.map((entry) => {
      const decodedResult = decodeSowTractorData(entry.requisition.blueprint.data);

      // Handle both v0 and referral blueprint formats
      let decodedData: SowBlueprintData | null = null;
      if (decodedResult) {
        if ("blueprintData" in decodedResult) {
          // Referral blueprint format
          decodedData = decodedResult.blueprintData;
        } else {
          // Regular v0 blueprint format
          decodedData = decodedResult;
        }
      }

      console.debug("[TRACTOR/loadOrderbookData] Decoded data:", {
        hash: entry.requisition.blueprintHash,
        hasData: !!decodedData,
        hasOperatorParams: !!decodedData?.operatorParams,
        tipAmount: decodedData?.operatorParams?.operatorTipAmount?.toString(),
      });

      const tipAmount = decodedData?.operatorParams?.operatorTipAmount || 0n;
      return {
        decodedData,
        entry,
        tipAmount,
      };
    });

    // Sort by tip amount (highest first)
    orderbookDataWithTips.sort((a, b) => Number(b.tipAmount - a.tipAmount));

    // console.debug("\nAllocating available soil based on operator tip priority:");

    // Track remaining soil as we allocate it
    let remainingSoil = availableSoil;

    // Second pass: allocate soil based on tip priority
    for (let i = 0; i < orderbookDataWithTips.length; i++) {
      const { entry, tipAmount, decodedData } = orderbookDataWithTips[i];
      const tipAmountFormatted = TokenValue.fromBlockchain(tipAmount, 6).toHuman();
      const orderTemp = decodedData ? parseFloat(decodedData.minTempAsString) : 0;

      // console.debug(
      //   `Order #${i + 1} - Tip: ${tipAmountFormatted}, Temp: ${orderTemp}%, Requested: ${entry.amountSowableNextSeason.toHuman()}`,
      // );

      // Skip orders with temperature higher than the max temperature (if provided)
      if (maxTemperature !== undefined && orderTemp > maxTemperature) {
        // console.debug(`  Temperature too high (max: ${maxTemperature}%), allocated: 0`);
        entry.amountSowableNextSeasonConsideringAvailableSoil = TokenValue.ZERO;
        continue;
      }

      // If no soil left, set to zero
      if (remainingSoil.lte(0)) {
        entry.amountSowableNextSeasonConsideringAvailableSoil = TokenValue.ZERO;
        // console.debug(`  No soil remaining, allocated: 0`);
        continue;
      }

      // Calculate how much this order can sow considering available soil
      const allocatedAmount = TokenValue.min(entry.amountSowableNextSeason, remainingSoil);
      entry.amountSowableNextSeasonConsideringAvailableSoil = allocatedAmount;

      // Subtract from remaining soil
      remainingSoil = remainingSoil.sub(allocatedAmount);

      // console.debug(`  Allocated: ${allocatedAmount.toHuman()}, Remaining soil: ${remainingSoil.toHuman()}`);
    }

    return orderbookData;
  } catch (error) {
    console.error("Error loading orderbook data:", error);
    throw new Error("Failed to load orderbook data");
  }
}

export function shallowCheckIsSowParams(data: unknown): data is TractorSowOrderParams {
  return typeof data === "object" && data !== null && "sowParams" in data && "opParams" in data;
}
