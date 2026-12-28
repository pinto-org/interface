import { Button } from "@/components/ui/Button";
import { getExplorerLink, getOverrideAllowanceStateOverride } from "@/utils/chain";
import {
  applyGasBuffer,
  formatTransactionError,
  getMaxTxGasLimit,
  markTransactionErrorReported,
} from "@/utils/transaction";
import { Token } from "@/utils/types";
import { HashString, Prettify } from "@/utils/types.generic";
import { exists } from "@/utils/utils";
import { getIsProdNetwork } from "@/utils/wagmi/chains";
import { CopyIcon } from "@radix-ui/react-icons";
import { estimateGas } from "@wagmi/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { encodeFunctionData } from "viem";
import {
  Config,
  UseWaitForTransactionReceiptReturnType,
  useAccount,
  useChainId,
  useConfig,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { WriteContractMutateAsync } from "wagmi/query";
import useClearTokenAllowances from "./useClearAllowances";

type TxnReceipt = UseWaitForTransactionReceiptReturnType["data"];

type ConstrictedWriteContractParams = Omit<Parameters<WriteContractMutateAsync<Config, unknown>>[0], "value">;

type WriteContractParams = Prettify<Omit<ConstrictedWriteContractParams, "account"> & { value?: bigint | undefined }>;

export interface UseTransactionParams {
  /** Keep confirmation tracking on the submission chain if the wallet switches. */
  confirmationChainId?: number;
  /** Optional operation-specific receipt check (e.g. a wallet cancellation is not a Tractor execution). */
  validateReceipt?: (receipt: NonNullable<TxnReceipt>) => void;
  /** Optional scoped toast dismissal callback to avoid dismissing unrelated toasts globally. */
  dismissLoadingToast?: () => void;
  /** Skip internal receipt polling when an external single-owner tracker watches the tx hash. */
  skipReceiptTracking?: boolean;
  /**
   * message to be shown on error. Overrides the error message from the error returned txn submissions.
   * If this is not provided, the error message from the error returned txn submissions will be used.
   * If the error cannot be parsed, "Transaction failed" will be shown on the toast.
   */
  errorMessage?: string;
  /**
   * message to be shown on successful transaction.
   * If this is not provided, "Transaction successful" will be shown on the toast.
   */
  successMessage?: string;
  /**
   * The token to clear allowances for after a successful transaction.
   */
  token?: Token;
  /**
   * callback to be called on successful transaction.
   */
  successCallback?: (receipt: TxnReceipt) => void;
  /**
   * callback to override the default error behavior.
   * Use this parameter to handle errors in a custom way.
   * @returns true if the error was handled & toast was sent. (This hook doesn't have to handle it.)
   */
  onError?: (e: any) => boolean | undefined;
  /**
   * callback to be called on gas estimation.
   */
  onEstimateGas?: (gas: bigint) => void;
}

const parseError = (error: unknown, errMessage?: string) => formatTransactionError(error, errMessage);

const sendErrorToast = (error: any, errMessage?: string, dismissLoadingToast?: () => void) => {
  console.error(error);
  let errorMessage = errMessage ?? "Transaction failed";
  try {
    errorMessage = parseError(error, errMessage);
  } catch {
    // Fall back to default message if error metadata formatting throws
  }
  if (dismissLoadingToast) {
    dismissLoadingToast();
  } else {
    toast.dismiss();
  }
  toast.error(errorMessage);
};

export default function useTransaction({
  confirmationChainId,
  validateReceipt,
  dismissLoadingToast,
  skipReceiptTracking,
  errorMessage,
  successMessage,
  token,
  successCallback,
  onEstimateGas,
  onError,
}: UseTransactionParams) {
  // state to prevent double submission before the txn is
  const [submitting, setSubmitting] = useState(false);

  const chainId = useChainId();
  const config = useConfig();
  const account = useAccount();

  const clearAllowances = useClearTokenAllowances();

  // Keep the latest successMessage readable inside the confirmation effect without re-running it.
  const successMessageRef = useRef(successMessage);
  successMessageRef.current = successMessage;

  // Set of hashes that are waiting for confirmation.
  // Keep a reference of hashes to prevent toasts being shown more than once.
  const hashes = useRef<Set<HashString> | null>(null);

  // Initialize hook on mount
  useEffect(() => {
    hashes.current = new Set<HashString>();
    return () => {
      // cleanup
      hashes.current = null;
    };
  }, []);

  const invokeOnError = useCallback(
    (err: unknown) => {
      try {
        return Boolean(onError?.(err));
      } catch {
        return false;
      }
    },
    [onError],
  );

  const {
    writeContractAsync,
    data: hash,
    ...mutation
  } = useWriteContract({
    mutation: {
      onError: (error) => {
        markTransactionErrorReported(error);
        const errorHandled = invokeOnError(error);
        if (!errorHandled) {
          // if txn is has been prepared but not submitted and it errors, there is no hash. Handle it here.
          sendErrorToast(error, errorMessage, dismissLoadingToast);
        } else {
          console.error("failed: ", error);
        }
      },
    },
  });

  const receipt = useWaitForTransactionReceipt({
    hash: skipReceiptTracking ? undefined : hash,
    chainId: confirmationChainId ?? chainId,
    // 2 confirmation on production networks
    confirmations: getIsProdNetwork(confirmationChainId ?? chainId) ? 2 : 1,
    pollingInterval: 1_000,
  });

  // Add hash to cached hashes when a new hash is set.
  useEffect(() => {
    if (!hash || !hashes?.current || hashes.current.has(hash)) return;
    hashes.current.add(hash);
  }, [hash]);

  // On Successful confirmation of transaction
  // biome-ignore lint/correctness/useExhaustiveDependencies: Run only when hash changes or txn was successful.
  useEffect(() => {
    if (receipt.isSuccess && exists(hash) && hashes.current?.has(hash)) {
      setSubmitting(false);
      hashes.current.delete(hash);
      if (dismissLoadingToast) {
        dismissLoadingToast();
      } else {
        toast.dismiss();
      }
      try {
        if (receipt.data) validateReceipt?.(receipt.data);
      } catch (error) {
        if (!invokeOnError(error)) sendErrorToast(error, errorMessage, dismissLoadingToast);
        return;
      }
      successCallback?.(receipt.data);
      const confirmedHash = receipt.data?.transactionHash ?? hash;
      const explorerLink = getExplorerLink(confirmedHash, confirmationChainId ?? chainId);
      toast.success(
        <div className="flex flex-row items-center gap-4">
          <span className="text-pinto-sm">{successMessageRef.current ?? "Transaction successful"}</span>
          <div className="flex flex-row items-center gap-2">
            <div className="h-auto text-s text-pinto-green-4 hover:underline">
              <a href={explorerLink} target="_blank" rel="noopener noreferrer">
                View on Basescan
              </a>
            </div>
            <div
              className="h-auto text-s text-pinto-green-4 cursor-pointer"
              onClick={() => {
                navigator.clipboard.writeText(explorerLink);
                toast.success("Link copied to clipboard");
              }}
            >
              <CopyIcon className="w-4 h-4" />
            </div>
          </div>
        </div>,
      );
      if (token && !token.isNative) {
        clearAllowances(token);
      }
    }
  }, [
    chainId,
    confirmationChainId,
    receipt.isSuccess,
    hash,
    successCallback,
    validateReceipt,
    dismissLoadingToast,
    invokeOnError,
    errorMessage,
    token,
    clearAllowances,
  ]);

  // on Error
  useEffect(() => {
    if (!receipt.error) return;
    if (hash && hashes.current && hashes.current.has(hash)) {
      setSubmitting(false);
      hashes.current.delete(hash);
      if (dismissLoadingToast) {
        dismissLoadingToast();
      } else {
        toast.dismiss();
      }

      const errorHandled = invokeOnError(receipt.error);
      if (!errorHandled) {
        sendErrorToast(receipt.error, errorMessage, dismissLoadingToast);
      }
    }
  }, [receipt.error, hash, errorMessage, invokeOnError, dismissLoadingToast]);

  const writeWithEstimateGas = useCallback(
    async (args: WriteContractParams) => {
      let gasWithBuffer: bigint;
      try {
        const gas = await estimateGas(config, {
          to: args.address,
          data: encodeFunctionData({
            abi: args.abi,
            functionName: args.functionName,
            args: args.args,
          }),
          account: account.address,
          value: args.value,
          blockTag: "latest",
          chainId,
          stateOverride: getOverrideAllowanceStateOverride(chainId, token, account.address),
        });
        // A revert or RPC failure must never turn into a blind fallback send.
        // Cap the buffered limit at EIP-7825's per-tx ceiling on networks that enforce it.
        gasWithBuffer = applyGasBuffer(gas, { maxGasLimit: getMaxTxGasLimit(chainId) });
        onEstimateGas?.(gas);
      } catch (e: any) {
        setSubmitting(false);
        if (dismissLoadingToast) {
          dismissLoadingToast();
        } else {
          toast.dismiss();
        }
        const parsedError = parseError(e, errorMessage);
        toast.error(errorMessage ?? parsedError);
        const enrichedError = new Error(`Failed to write contract with gas estimation: ${parsedError}`, { cause: e });
        markTransactionErrorReported(enrichedError);
        console.error(enrichedError);
        throw enrichedError;
      }

      const value = args.value;
      const rest = { ...args } as any; // Not sure how to type this

      return await writeContractAsync({
        ...rest,
        address: args.address,
        account: account.address,
        abi: args.abi,
        functionName: args.functionName,
        args: args.args,
        value: value as any, // TODO: For some reason value is typed as undefined, so casting it to any
        gas: gasWithBuffer,
      }).catch((e) => {
        markTransactionErrorReported(e);
        throw e;
      });
    },
    [token, account.address, config, chainId, errorMessage, writeContractAsync, onEstimateGas, dismissLoadingToast],
  );

  const error = mutation.error || receipt.error;
  const isConfirming = (receipt.isLoading || mutation.isPending) && !error;
  const confirmed = receipt.isSuccess;

  return { writeContractAsync, writeWithEstimateGas, setSubmitting, isConfirming, confirmed, error, submitting };
}
