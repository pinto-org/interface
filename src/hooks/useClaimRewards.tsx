import { ANALYTICS_EVENTS } from "@/constants/analytics-events";
import { beanstalkAbi, beanstalkAddress } from "@/generated/contractHooks";
import { generateCombineAndL2LCallData } from "@/lib/claim/depositUtils";
import { useFarmerSilo } from "@/state/useFarmerSilo";
import { useSiloData } from "@/state/useSiloData";
import { useInvalidateSun } from "@/state/useSunData";
import useTokenData from "@/state/useTokenData";
import { trackClick } from "@/utils/analytics";
import {
  MAX_SAFE_TX_CALLDATA_BYTES,
  applyGasBuffer,
  formatTransactionError,
  getHexByteLength,
  getMaxTxGasLimit,
  isPerTxGasLimitError,
} from "@/utils/transaction";
import { useQueryClient } from "@tanstack/react-query";
import { estimateGas } from "@wagmi/core";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { encodeFunctionData } from "viem";
import { useAccount, useChainId, useConfig } from "wagmi";
import useTransaction from "./useTransaction";

const DEFAULT_CLAIM_SUCCESS_MESSAGE = "Claim complete!";
const PARTIAL_CLAIM_SUCCESS_MESSAGE =
  "Rewards claimed! Some deposit updates were skipped and can be combined separately on the Silo page.";

interface BoundedFarmSelection {
  calls: `0x${string}`[];
  omittedCount: number;
}

function selectBoundedFarmCalls(
  coreCalls: readonly `0x${string}`[],
  optionalCalls: readonly `0x${string}`[],
): BoundedFarmSelection {
  const coreEncoded = encodeFunctionData({
    abi: beanstalkAbi,
    functionName: "farm",
    args: [coreCalls],
  });
  if (getHexByteLength(coreEncoded) > MAX_SAFE_TX_CALLDATA_BYTES) {
    throw new Error("Core claim calldata exceeds the safe transaction size limit.");
  }

  const selected: `0x${string}`[] = [...coreCalls];
  let omittedCount = 0;

  for (const call of optionalCalls) {
    const candidate = [...selected, call];
    const encoded = encodeFunctionData({
      abi: beanstalkAbi,
      functionName: "farm",
      args: [candidate],
    });
    if (getHexByteLength(encoded) > MAX_SAFE_TX_CALLDATA_BYTES) {
      omittedCount += 1;
      continue;
    }
    selected.push(call);
  }

  return { calls: selected, omittedCount };
}

export function useClaimRewards() {
  const config = useConfig();
  const chainId = useChainId();
  const queryClient = useQueryClient();
  const account = useAccount().address;
  const data = useFarmerSilo();
  const siloData = useSiloData();
  const { mayBeWhitelistedTokens } = useTokenData();
  const farmerDeposits = data.deposits;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [claimSuccessMessage, setClaimSuccessMessage] = useState(DEFAULT_CLAIM_SUCCESS_MESSAGE);
  const invalidateSun = useInvalidateSun();

  // Require confirmed positive Stalk or Earned Pinto rewards before submitting a core-only
  // plant+mow transaction so zero-reward or unrelated-loading states never send a no-op tx.
  const hasCoreRewards = Boolean(data.grownStalkReward?.gt(0) || data.earnedBeansBalance?.gt(0));

  const onSuccess = useCallback(() => {
    const allQueryKeys = [...data.queryKeys, ...siloData.queryKeys];
    allQueryKeys.forEach((query) => queryClient.invalidateQueries({ queryKey: query }));
    invalidateSun("all", { refetchType: "active" });
  }, [queryClient, data.queryKeys, siloData.queryKeys, invalidateSun]);

  const { isConfirming, writeContractAsync } = useTransaction({
    successMessage: claimSuccessMessage,
    successCallback: onSuccess,
  });

  const submitClaimRewards = useCallback(async () => {
    try {
      if (!account) {
        throw new Error("No account connected");
      }

      const diamondAddress = beanstalkAddress[chainId as keyof typeof beanstalkAddress];
      if (!diamondAddress) {
        throw new Error("Unsupported network for claiming rewards");
      }

      setIsSubmitting(true);
      toast.loading("Claiming rewards...");

      trackClick(ANALYTICS_EVENTS.SILO.CLAIM_REWARDS_SUBMIT)();

      const plant = encodeFunctionData({
        abi: beanstalkAbi,
        functionName: "plant",
      });

      const tokensToMow = mayBeWhitelistedTokens.map((token) => token.address);
      const mow = encodeFunctionData({
        abi: beanstalkAbi,
        functionName: "mowMultiple",
        args: [account, tokensToMow],
      });

      const coreCalls: `0x${string}`[] = [plant, mow];

      // Prepare opportunistic deposit combine calls in isolation so a combine-encoding error
      // cannot block core Stalk/Pinto claiming, and bound calldata safely below 128 KiB.
      let optionalCalls: `0x${string}`[] = [];
      let omittedOptionalCalls = false;
      try {
        optionalCalls = generateCombineAndL2LCallData(farmerDeposits);
      } catch (combineBuildError) {
        console.warn(
          "Failed to prepare optional deposit combine calls; falling back to core claim:",
          combineBuildError,
        );
        omittedOptionalCalls = true;
      }

      const selection = selectBoundedFarmCalls(coreCalls, optionalCalls);
      let farmCalls = selection.calls;
      if (selection.omittedCount > 0) {
        omittedOptionalCalls = true;
      }

      if (farmCalls.length <= coreCalls.length && !hasCoreRewards) {
        throw new Error(
          omittedOptionalCalls
            ? "Your deposit updates could not fit in a single claim transaction and there are no other rewards to claim. Please combine deposits per token on the Silo page."
            : "There are no claimable rewards or combinable deposit updates right now.",
        );
      }

      const maxGasLimit = getMaxTxGasLimit(chainId);

      const estimateFarmCalls = async (calls: `0x${string}`[], strictBuffer: boolean) => {
        const gas = await estimateGas(config, {
          to: diamondAddress,
          data: encodeFunctionData({
            abi: beanstalkAbi,
            functionName: "farm",
            args: [calls],
          }),
          account,
          chainId,
          blockTag: "latest",
        });
        return applyGasBuffer(gas, { maxGasLimit, strict: strictBuffer });
      };

      let gasWithBuffer: bigint;
      try {
        const hasOptionalCalls = farmCalls.length > coreCalls.length;
        // Require the full 1.6x buffer when optional combines are included so we fall back to
        // core plant+mow instead of broadcasting optional combines with a clipped buffer.
        gasWithBuffer = await estimateFarmCalls(farmCalls, hasOptionalCalls);
      } catch (fullEstimateError) {
        if (farmCalls.length <= coreCalls.length) {
          throw fullEstimateError;
        }
        omittedOptionalCalls = true;
        if (!hasCoreRewards) {
          if (isPerTxGasLimitError(fullEstimateError)) {
            console.warn(
              "Deposit updates exceeded safe claim gas limit with no core rewards to claim:",
              fullEstimateError,
            );
            throw new Error(
              "Your deposit updates exceed the safe gas limit for a single claim transaction and there are no other rewards to claim. Please combine deposits per token on the Silo page.",
            );
          }
          // Preserve genuine RPC/rate-limit/revert failures instead of misreporting them as gas limits.
          throw fullEstimateError;
        }
        console.warn("Claim+combine gas estimation failed; retrying with core plant+mow claim:", fullEstimateError);
        farmCalls = coreCalls;
        gasWithBuffer = await estimateFarmCalls(coreCalls, false);
      }

      setClaimSuccessMessage(omittedOptionalCalls ? PARTIAL_CLAIM_SUCCESS_MESSAGE : DEFAULT_CLAIM_SUCCESS_MESSAGE);
      setIsSubmitting(false);
      return writeContractAsync({
        address: diamondAddress,
        account,
        chainId,
        abi: beanstalkAbi,
        functionName: "farm",
        args: [farmCalls],
        gas: gasWithBuffer,
      });
    } catch (e: unknown) {
      console.error(e);
      setIsSubmitting(false);
      toast.dismiss();
      toast.error(formatTransactionError(e, "Transaction failed."));
      throw e;
    }
  }, [account, chainId, config, farmerDeposits, hasCoreRewards, mayBeWhitelistedTokens, writeContractAsync]);

  return {
    submitClaimRewards,
    isSubmitting: isSubmitting || isConfirming,
  };
}
