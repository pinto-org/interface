/**
 * EIP-7825 per-transaction gas limit cap enforced on Base and Ethereum mainnet (2^24 = 16,777,216).
 * Submitting a transaction with `gas` above this ceiling is rejected by RPC nodes on broadcast,
 * even when `eth_estimateGas` succeeded below the cap before applying a safety buffer.
 */
export const MAX_TX_GAS_LIMIT = 16_777_216n;

/**
 * Chain IDs that enforce EIP-7825's 16,777,216 per-transaction gas cap:
 * - 1: Ethereum mainnet
 * - 8453: Base mainnet
 * - 1337 / 41337: local & Tenderly Base forks
 * Chains with different gas models (e.g. Arbitrum 42161) are intentionally excluded.
 */
const EIP_7825_CHAIN_IDS = new Set<number>([1, 8453, 1337, 41337]);

/**
 * Conservative calldata ceiling (96 KiB) keeping transactions safely below op-geth's
 * 128 KiB txpool `MaxTxSize` limit after RLP and envelope overhead.
 */
export const MAX_SAFE_TX_CALLDATA_BYTES = 96 * 1024;

export const DEFAULT_GAS_BUFFER_PERCENT = 160n;

/**
 * Structured error thrown by `applyGasBuffer` when an estimated or buffered gas limit exceeds
 * the configured per-transaction ceiling. Carrying `maxGasLimit` lets error formatting report
 * the exact EIP-7825 ceiling without heuristically parsing numbers out of RPC strings.
 */
export class PerTxGasLimitError extends Error {
  readonly maxGasLimit: bigint;

  constructor(message: string, maxGasLimit: bigint) {
    super(message);
    this.name = "PerTxGasLimitError";
    this.maxGasLimit = maxGasLimit;
  }
}

export interface ApplyGasBufferOptions {
  bufferPercent?: bigint;
  /** Per-transaction gas cap for the target chain, or `undefined` if no EIP-7825 cap applies. */
  maxGasLimit?: bigint;
  /**
   * When true, throw instead of clamping if the buffered gas would exceed `maxGasLimit`.
   * Use this for optional batched work (e.g. opportunistic deposit combines) that should
   * fall back rather than broadcast with a reduced safety buffer.
   */
  strict?: boolean;
}

/**
 * Returns the per-transaction EIP-7825 gas cap for networks that enforce it,
 * or `undefined` for networks with different gas ceilings (e.g. Arbitrum).
 */
export function getMaxTxGasLimit(chainId?: number): bigint | undefined {
  if (chainId === undefined) return undefined;
  return EIP_7825_CHAIN_IDS.has(chainId) ? MAX_TX_GAS_LIMIT : undefined;
}

/**
 * Returns the byte length of a `0x`-prefixed hex calldata string.
 */
export function getHexByteLength(hex: `0x${string}`): number {
  if (!hex.startsWith("0x")) return 0;
  return Math.floor((hex.length - 2) / 2);
}

/**
 * Applies the transaction gas buffer while enforcing any chain per-transaction gas cap.
 * Throws if the raw estimate is non-positive, exceeds `maxGasLimit`, or (when `strict` is true)
 * if the buffered gas would exceed `maxGasLimit`.
 */
export function applyGasBuffer(estimatedGas: bigint, options: ApplyGasBufferOptions = {}): bigint {
  const bufferPercent = options.bufferPercent ?? DEFAULT_GAS_BUFFER_PERCENT;
  const maxGasLimit = "maxGasLimit" in options ? options.maxGasLimit : MAX_TX_GAS_LIMIT;

  if (estimatedGas <= 0n) {
    throw new Error("Gas estimation returned no usable estimate; transaction not sent");
  }
  if (maxGasLimit !== undefined && estimatedGas > maxGasLimit) {
    throw new PerTxGasLimitError(
      `Estimated gas (${estimatedGas.toString()}) exceeds the network per-transaction limit (${maxGasLimit.toString()})`,
      maxGasLimit,
    );
  }

  const buffered = (estimatedGas * bufferPercent) / 100n;
  if (maxGasLimit !== undefined && buffered > maxGasLimit) {
    if (options.strict) {
      throw new PerTxGasLimitError(
        `Buffered gas (${buffered.toString()}) exceeds the network per-transaction limit (${maxGasLimit.toString()})`,
        maxGasLimit,
      );
    }
    return maxGasLimit;
  }

  return buffered;
}

interface ErrorMetadata {
  texts: string[];
  httpStatuses: Set<number>;
  hasContractRevert: boolean;
  perTxGasLimitError: PerTxGasLimitError | null;
}

const EXPLICIT_REVERT_REASON_PATTERN = /\bexecution reverted\b|\bvm exception\b[^.\n]*\brevert\b/i;

function isHexRevertData(value: unknown): boolean {
  return typeof value === "string" && /^0x(?:[0-9a-fA-F]{2}){4,}$/.test(value);
}

function containsHexRevertData(value: unknown, depth = 0): boolean {
  if (depth > 3 || value == null) return false;
  if (isHexRevertData(value)) return true;
  if (typeof value !== "object") return false;
  const obj = value as Record<string, unknown>;
  return (
    containsHexRevertData(obj.data, depth + 1) ||
    containsHexRevertData(obj.raw, depth + 1) ||
    containsHexRevertData(obj.originalError, depth + 1) ||
    containsHexRevertData(obj.cause, depth + 1)
  );
}

function hasRpcRevertData(obj: Record<string, unknown>): boolean {
  const isRpcNode =
    typeof obj.code === "number" ||
    obj.name === "RpcRequestError" ||
    obj.name === "InvalidInputRpcError" ||
    obj.name === "InternalRpcError";
  if (!isRpcNode) return false;
  return containsHexRevertData(obj.data) || containsHexRevertData(obj.raw);
}

function collectErrorMetadata(error: unknown): ErrorMetadata {
  const texts: string[] = [];
  const httpStatuses = new Set<number>();
  let hasContractRevert = false;
  let perTxGasLimitError: PerTxGasLimitError | null = null;
  const visited = new Set<unknown>();
  let current: unknown = error;
  let depth = 0;

  while (current && typeof current === "object" && !visited.has(current) && depth < 8) {
    visited.add(current);
    depth += 1;

    if (!perTxGasLimitError && current instanceof PerTxGasLimitError) {
      perTxGasLimitError = current;
    }

    const obj = current as Record<string, unknown>;

    if (
      (obj.name === "ContractFunctionRevertedError" && (obj.data !== undefined || isHexRevertData(obj.raw))) ||
      obj.name === "ExecutionRevertedError" ||
      obj.code === 3 ||
      hasRpcRevertData(obj)
    ) {
      hasContractRevert = true;
    }

    if (typeof obj.status === "number") {
      httpStatuses.add(obj.status);
    }

    for (const key of ["shortMessage", "details", "message", "reason"] as const) {
      const val = obj[key];
      if (typeof val === "string" && val.length > 0) {
        if (EXPLICIT_REVERT_REASON_PATTERN.test(val)) {
          hasContractRevert = true;
        }
        texts.push(val);
      }
    }

    current = obj.cause;
  }

  if (typeof error === "string" && error.length > 0) {
    texts.push(error);
  }

  return { texts, httpStatuses, hasContractRevert, perTxGasLimitError };
}

const PAYLOAD_TOO_LARGE_PATTERN = /oversized data|payload too large|entity too large|\b(?:http|status:?)\s*413\b/i;
const RATE_LIMIT_PATTERN = /too many requests|rate limit|\b(?:http|status:?)\s*429\b/i;
const PER_TX_GAS_LIMIT_PATTERN =
  /\b(?:estimated|buffered)\s+gas\b[^.\n]*\bexceeds\b[^.\n]*\bper-transaction\b(?:\s+gas)?\s+\blimit\b|(?<!\bper\s)\bgas(?:\s+limit)?(?:\s*\(?\d+\)?)?\s+exceeds\b[^.\n]*\bper-transaction\b(?:\s+gas)?\s+\blimit\b|\b(?:tx|transaction)\s+gas\s+limit\b[^.\n]*(?:\btoo\s+high\b|\bexceeds\s+(?:the\s+)?(?:\bmax(?:imum)?\b|\bper-transaction\b|\bcap\b|\(?\d+\)?)|\bis\s+greater\s+than\s+the\s+cap\b)|(?<!\bper\s)\bgas\s+limit\b[^.\n]*\bexceeds\s+(?:the\s+)?(?:\bmax(?:imum)?\b|\bper-transaction\b|\bcap\b|\(?\d+\)?)/i;
const RPC_HTTP_CLIENT_ERROR_PATTERN = /rpc endpoint returned http client error/i;

type TransactionErrorKind =
  | "payload_too_large"
  | "rate_limited"
  | "gas_limit_eip7825"
  | "gas_limit"
  | "rpc_http_client";

function classifyTransactionError(error: unknown): TransactionErrorKind | null {
  try {
    const { texts, httpStatuses, hasContractRevert, perTxGasLimitError } = collectErrorMetadata(error);
    if (hasContractRevert) return null;

    const combined = texts.join("\n");

    if (httpStatuses.has(413) || PAYLOAD_TOO_LARGE_PATTERN.test(combined)) {
      return "payload_too_large";
    }

    if (httpStatuses.has(429) || RATE_LIMIT_PATTERN.test(combined)) {
      return "rate_limited";
    }

    if (perTxGasLimitError) {
      return perTxGasLimitError.maxGasLimit === MAX_TX_GAS_LIMIT ? "gas_limit_eip7825" : "gas_limit";
    }

    if (PER_TX_GAS_LIMIT_PATTERN.test(combined)) {
      // External RPC strings vary by client and chain; keep guidance chain-neutral rather than
      // heuristically guessing whether a number in the message is the ceiling or the submitted gas.
      return "gas_limit";
    }

    if (RPC_HTTP_CLIENT_ERROR_PATTERN.test(combined)) {
      return "rpc_http_client";
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Returns true if the error is classified as a per-transaction gas limit failure
 * (prioritizing HTTP status/payload/rate-limit errors and ignoring genuine contract reverts).
 */
export function isPerTxGasLimitError(error: unknown): boolean {
  const kind = classifyTransactionError(error);
  return kind === "gas_limit_eip7825" || kind === "gas_limit";
}

/**
 * Formats transaction / RPC errors for user-facing toasts.
 *
 * Viem wraps MetaMask JSON-RPC `-32603` ("RPC endpoint returned HTTP client error.") inside
 * `ContractFunctionRevertedError` (with no decoded revert data/raw bytes) when thrown from
 * `writeContract`, making an RPC HTTP 4xx look like a contract revert. This helper preserves
 * genuine decoded contract reverts while surfacing actionable messages for RPC transport,
 * payload-size, rate-limit, and per-transaction gas-cap errors.
 */
const reportedTransactionErrors = new WeakSet<object>();
const reportedPrimitiveTransactionErrors = new Map<string, number>();
const PRIMITIVE_ERROR_TTL_MS = 2_000;
const MAX_REPORTED_PRIMITIVE_ERRORS = 32;

function primitiveErrorKey(error: unknown): string | undefined {
  if (error === null) return "null:null";
  if (error === undefined) return "undefined:undefined";
  if (typeof error === "object") {
    return undefined;
  }
  return `${typeof error}:${String(error)}`;
}

export function markTransactionErrorReported(error: unknown): void {
  if (typeof error === "object" && error !== null) {
    reportedTransactionErrors.add(error);
    return;
  }
  const key = primitiveErrorKey(error);
  if (!key) return;
  const now = Date.now();
  for (const [k, ts] of reportedPrimitiveTransactionErrors) {
    if (now - ts >= PRIMITIVE_ERROR_TTL_MS) {
      reportedPrimitiveTransactionErrors.delete(k);
    }
  }
  if (reportedPrimitiveTransactionErrors.size >= MAX_REPORTED_PRIMITIVE_ERRORS) {
    const oldestKey = reportedPrimitiveTransactionErrors.keys().next().value;
    if (oldestKey !== undefined) {
      reportedPrimitiveTransactionErrors.delete(oldestKey);
    }
  }
  reportedPrimitiveTransactionErrors.set(key, now);
}

export function isTransactionErrorReported(error: unknown): boolean {
  if (typeof error === "object" && error !== null) {
    return reportedTransactionErrors.has(error);
  }
  const key = primitiveErrorKey(error);
  if (!key) return false;
  const ts = reportedPrimitiveTransactionErrors.get(key);
  if (ts === undefined) return false;
  if (Date.now() - ts >= PRIMITIVE_ERROR_TTL_MS) {
    reportedPrimitiveTransactionErrors.delete(key);
    return false;
  }
  return true;
}

export function formatTransactionError(error: unknown, fallbackMessage?: string): string {
  switch (classifyTransactionError(error)) {
    case "payload_too_large":
      return "Transaction data was too large for the RPC endpoint. Please try again with fewer deposits or operations in a single transaction.";
    case "rate_limited":
      return "The RPC endpoint is rate-limiting requests. Please wait a moment and retry, or switch your wallet's RPC endpoint.";
    case "gas_limit_eip7825":
      return "Transaction exceeds the network's per-transaction gas limit (16.78M gas). Please try again with fewer operations in a single transaction.";
    case "gas_limit":
      return "Transaction exceeds the network's per-transaction gas limit. Please try again with fewer operations in a single transaction.";
    case "rpc_http_client":
      return "RPC endpoint returned an HTTP client error. Check your wallet or block explorer before retrying; if the transaction was not sent, wait a moment or switch your wallet's RPC endpoint and try again.";
    case null:
      break;
  }

  if (typeof error === "string" && error.trim().length > 0) {
    return error;
  }

  if (error && typeof error === "object") {
    try {
      const obj = error as { shortMessage?: unknown; message?: unknown };
      if (typeof obj.shortMessage === "string" && obj.shortMessage.length > 0) {
        return obj.shortMessage;
      }
      if (typeof obj.message === "string" && obj.message.length > 0) {
        return obj.message;
      }
    } catch {
      return fallbackMessage || "Transaction failed";
    }
  }

  return fallbackMessage || "Transaction failed";
}
