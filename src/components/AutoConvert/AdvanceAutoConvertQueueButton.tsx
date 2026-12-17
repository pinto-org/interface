import TooltipSimple from "@/components/TooltipSimple";
import { autoConvertABI } from "@/constants/abi/autoConvertABI";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { AUTO_CONVERT_PRIORITY_ADVANCE_STEPS, type AutoConvertWellSnapshot } from "@/utils/autoConvertStatus";
import { getExplorerLink } from "@/utils/chain";
import { tryExtractErrorMessage } from "@/utils/error";
import { truncateHex } from "@/utils/format";
import { cn } from "@/utils/utils";
import { DoubleArrowRightIcon } from "@radix-ui/react-icons";
import { useQueryClient } from "@tanstack/react-query";
import { estimateGas } from "@wagmi/core";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { encodeFunctionData } from "viem";
import { useAccount, useChainId, useConfig, useWaitForTransactionReceipt, useWriteContract } from "wagmi";

interface AdvanceAutoConvertQueueButtonProps {
  wells: readonly AutoConvertWellSnapshot[];
  wellLabels: ReadonlyMap<string, string>;
}

/**
 * Permissionless maintenance button shown next to the AutoConvert "Active" badge whenever
 * one or more Wells have `getAutoConvertNextCandidate(well).ready === false` (dust/ineligible
 * deposits ahead of the next candidate). Calls `advanceAutoConvertPriority(well, 64)`.
 */
export default function AdvanceAutoConvertQueueButton({ wells, wellLabels }: AdvanceAutoConvertQueueButtonProps) {
  const { address } = useAccount();
  const chainId = useChainId();
  const config = useConfig();
  const diamond = useProtocolAddress();
  const queryClient = useQueryClient();

  const [submitting, setSubmitting] = useState(false);
  const handledHashesRef = useRef(new Set<string>());
  const activeTargetNameRef = useRef<string>("Well");

  const targetWell = wells[0];
  const wellNames = wells.map((w) => wellLabels.get(w.well.toLowerCase()) ?? truncateHex(w.well));
  const targetName = wellNames[0] ?? "Well";

  const { writeContractAsync, data: hash } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId,
    confirmations: chainId === 8453 ? 2 : 1,
    pollingInterval: 1_000,
  });

  useEffect(() => {
    if (!hash || handledHashesRef.current.has(hash)) return;
    if (receipt.isSuccess) {
      handledHashesRef.current.add(hash);
      setSubmitting(false);
      toast.dismiss();
      void queryClient.invalidateQueries({ queryKey: ["autoConvertSnapshot"] });
      const explorerLink = getExplorerLink(hash, chainId);
      const completedName = activeTargetNameRef.current;
      toast.success(
        <div className="flex flex-row items-center gap-3">
          <span className="text-pinto-sm">Advanced {completedName} queue</span>
          <a
            href={explorerLink}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-pinto-green-4 hover:underline"
          >
            View on Basescan
          </a>
        </div>,
      );
    } else if (receipt.isError) {
      handledHashesRef.current.add(hash);
      setSubmitting(false);
      toast.dismiss();
      toast.error(tryExtractErrorMessage(receipt.error, `Failed to advance ${activeTargetNameRef.current} queue`));
    }
  }, [hash, receipt.isSuccess, receipt.isError, receipt.error, chainId, queryClient]);

  if (!targetWell) return null;

  const busy = submitting || receipt.isLoading;

  const handleAdvance = async () => {
    if (busy) return;
    if (!address) {
      toast.info("Connect a wallet to advance the AutoConvert queue.");
      return;
    }
    if (!diamond) {
      toast.error("Protocol address unavailable on the connected network.");
      return;
    }

    activeTargetNameRef.current = targetName;
    setSubmitting(true);
    toast.loading(`Advancing ${targetName} queue…`);

    try {
      const data = encodeFunctionData({
        abi: autoConvertABI,
        functionName: "advanceAutoConvertPriority",
        args: [targetWell.well, AUTO_CONVERT_PRIORITY_ADVANCE_STEPS],
      });
      const estimatedGas = await estimateGas(config, {
        to: diamond,
        data,
        account: address,
      });
      const gas = (estimatedGas * 120n) / 100n;
      await writeContractAsync({
        address: diamond,
        abi: autoConvertABI,
        functionName: "advanceAutoConvertPriority",
        args: [targetWell.well, AUTO_CONVERT_PRIORITY_ADVANCE_STEPS],
        gas,
      });
    } catch (error) {
      setSubmitting(false);
      toast.dismiss();
      toast.error(tryExtractErrorMessage(error, `Failed to advance ${targetName} queue`));
    }
  };

  return (
    <TooltipSimple
      side="top"
      align="start"
      sideOffset={6}
      showOnMobile
      content={
        <div className="flex flex-col gap-1 text-xs max-w-[290px] whitespace-normal text-left">
          <div className="font-medium text-pinto-primary">Speed Up AutoConvert Queue</div>
          <div className="text-pinto-secondary">
            Scans up to {AUTO_CONVERT_PRIORITY_ADVANCE_STEPS.toString()} small deposits below the position floor in{" "}
            <span className="font-medium text-pinto-primary">{wellNames.join(", ")}</span> so AutoConvert doesn&apos;t
            skip upcoming Sunrise hours while clearing dust.
          </div>
          <div className="text-pinto-gray-4">
            Permissionless &amp; optional (gas only, no reward). Repeat if more deposits remain ahead of the queue.
          </div>
        </div>
      }
    >
      <button
        type="button"
        onClick={handleAdvance}
        disabled={busy}
        data-testid="advance-autoconvert-queue-button"
        className={cn(
          "pinto-orbit-pill h-7 whitespace-nowrap transition-transform active:scale-[0.98]",
          busy && "opacity-60 cursor-not-allowed",
        )}
      >
        <span className="inline-flex h-full items-center gap-1.5 rounded-full bg-pinto-green-1 px-3 text-xs sm:text-sm leading-none font-medium text-pinto-green-4 hover:bg-[#cae9d6] transition-colors">
          <DoubleArrowRightIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{busy ? "Advancing…" : wells.length > 1 ? `Advance Queue (${wells.length})` : "Advance Queue"}</span>
        </span>
      </button>
    </TooltipSimple>
  );
}
