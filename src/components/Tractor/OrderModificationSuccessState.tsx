import { Col, Row } from "@/components/Container";
import { Button } from "@/components/ui/Button";
import { getExplorerLink } from "@/utils/chain";
import { CheckCircledIcon, ExternalLinkIcon } from "@radix-ui/react-icons";
import { useEffect, useRef, useState } from "react";

export const MODIFY_ORDER_AUTO_CLOSE_MS = 3_000;

interface OrderModificationSuccessStateProps {
  orderLabel: string;
  txHash?: `0x${string}`;
  chainId: number;
  autoCloseMs?: number;
  onDone: () => void;
}

/**
 * Displayed inside "Review Order Modification" once the replacement transaction
 * has confirmed on-chain. Counts down and automatically closes both the review
 * dialog and the underlying modify dialog (or immediately when clicking Done).
 */
export function OrderModificationSuccessState({
  orderLabel,
  txHash,
  chainId,
  autoCloseMs = MODIFY_ORDER_AUTO_CLOSE_MS,
  onDone,
}: OrderModificationSuccessStateProps) {
  const [remainingMs, setRemainingMs] = useState(autoCloseMs);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    setRemainingMs(autoCloseMs);
    const startedAt = Date.now();

    const interval = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setRemainingMs(Math.max(0, autoCloseMs - elapsed));
    }, 100);

    const timer = setTimeout(() => {
      onDoneRef.current();
    }, autoCloseMs);

    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [autoCloseMs]);

  const secondsLeft = Math.max(1, Math.ceil(remainingMs / 1000));
  const progressPercent = autoCloseMs > 0 ? Math.max(0, Math.min(100, (remainingMs / autoCloseMs) * 100)) : 0;
  const explorerLink = txHash ? getExplorerLink(txHash, chainId) : undefined;

  return (
    <Col className="items-center text-center gap-4 py-4" role="status" aria-live="polite">
      <div className="flex items-center justify-center w-14 h-14 rounded-full bg-pinto-green-1 text-pinto-green-4">
        <CheckCircledIcon className="w-8 h-8" />
      </div>

      <Col className="gap-1.5 items-center max-w-[28rem]">
        <div className="pinto-h4 font-medium text-pinto-secondary">Order Modified Onchain</div>
        <div className="pinto-sm-light text-pinto-light">
          Your previous {orderLabel} has been cancelled and replaced with your updated order.
        </div>
      </Col>

      {explorerLink && (
        <a
          href={explorerLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 pinto-sm text-pinto-green-4 hover:text-pinto-green-5 hover:underline"
        >
          <span>View transaction on Basescan</span>
          <ExternalLinkIcon className="w-3.5 h-3.5" />
        </a>
      )}

      <Col className="w-full gap-2 pt-2">
        <div className="w-full h-1.5 rounded-full bg-pinto-gray-2 overflow-hidden">
          <div
            className="h-full bg-pinto-green-4 transition-[width] duration-100 ease-linear"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <Row className="justify-between items-center w-full pt-1">
          <span className="pinto-xs text-pinto-light">Closing automatically in {secondsLeft}s...</span>
          <Button variant="gradient" size="lg" rounded="full" onClick={() => onDoneRef.current()} className="px-6">
            Done
          </Button>
        </Row>
      </Col>
    </Col>
  );
}
