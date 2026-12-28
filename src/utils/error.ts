import { API_SERVICES } from "@/constants/endpoints";
import { deployedCommitHash, exists, isDev, isObject } from "./utils";

interface ErrorIsh {
  message: string;
}
interface ErrorWithShortMessage {
  shortMessage: string;
}

export const isErrorIsh = (val: unknown): val is ErrorIsh => {
  if (!exists(val) || !isObject(val)) return false;
  else if (val instanceof Error) return true;
  return "message" in val && typeof val.message === "string";
};

export const isShortMessageErrorIsh = (val: unknown): val is ErrorWithShortMessage => {
  if (!exists(val) || !isObject(val)) return false;
  return "shortMessage" in val && typeof val.shortMessage === "string";
};

export const tryExtractErrorMessage = (value: unknown, defaultMessage: string): string => {
  if (isShortMessageErrorIsh(value)) {
    return value.shortMessage;
  }
  if (isErrorIsh(value)) {
    return value.message;
  }

  return defaultMessage;
};

export const STALE_CHUNK_ERROR_PATTERNS = [
  "is not a valid JavaScript MIME type for module script",
  "Failed to fetch dynamically imported module",
  "Importing a module script failed",
  "error loading dynamically imported module",
  "Unable to preload CSS for",
] as const;

const EMPTY_UNHANDLED_REJECTION_BODY_RE = /^Unhandled rejection:\s*(?:undefined|null)\s*$/;
const CLOSED_CONNECTION_REJECTION_BODY_RE = /^Unhandled rejection:\s*The connection was closed\.\s*$/;
const CLOSED_CONNECTION_REASON_RE = /^The connection was closed\.$/;
const CONNECTION_INTERRUPTED_BODY_RE =
  /^(?:Unhandled rejection:\s*|(?:\{"context":"(?:client|core)(?:\/[a-zA-Z0-9_-]+)*"\}\s+)+)?Connection interrupted while trying to subscribe\.?\s*$/;
const CONNECTION_INTERRUPTED_REASON_RE = /^Connection interrupted while trying to subscribe\.?$/;
const CANNOT_SAFE_JSON_PARSE_BODY_RE =
  /^(?:Unhandled rejection:\s*|(?:\{"context":"(?:client|core)(?:\/[a-zA-Z0-9_-]+)*"\}\s+)+)?Cannot safe json parse value of type undefined\.?\s*$/;
const CANNOT_SAFE_JSON_PARSE_REASON_RE = /^Cannot safe json parse value of type undefined\.?$/;
const WALLETCONNECT_CONTEXT_STRING_RE = /^\{"context":"(?:client|core)(?:\/[a-zA-Z0-9_-]+)*"\}$/;
const WALLETCONNECT_CONTEXT_VALUE_RE = /^(?:core|client)(?:\/[a-zA-Z0-9_-]+)*$/;
const WALLETCONNECT_CONTEXT_PREFIXES_RE = /^(?:\{"context":"(?:client|core)(?:\/[a-zA-Z0-9_-]+)*"\}\s+)+/;
const METAMASK_IS_UNLOCKED_BODY_RE =
  /^\s*MetaMask:\s*Received invalid isUnlocked parameter\.(?:\s*Please report this bug\.)?\s*$/;
const COOP_REASON_RE =
  /^(?:Failed to fetch|Load failed|The network connection was lost\.|NetworkError when attempting to fetch resource\.|HTTP error!\s*status:\s*\d+)$/;
const COOP_CHECK_BODY_RE =
  /^\s*Error checking Cross-Origin-Opener-Policy:\s*(?:Failed to fetch|Load failed|The network connection was lost\.|NetworkError when attempting to fetch resource\.|HTTP error!\s*status:\s*\d+)\s*$/;
const VIEM_CANCELLED_HEADER_RE =
  /^The contract function "[^"]+" reverted with the following reason:\nOperation cancelled by the user\.?(?:\n|$)/;
const VIEM_CONTRACT_ADDR_LINE_RE = /^ {2}(?:address|sender):[ \t]+(?:ADDR|0x[a-fA-F0-9]{40})$/;
const VIEM_CONTRACT_FN_PREFIX_RE = /^ {2}function:[ \t]+[a-zA-Z_$][\w$]*(?=\()/;
const VIEM_CONTRACT_ARGS_PREFIX_RE = /^ {2}args:[ \t]+(?=\()/;
const VIEM_REQUEST_ARG_LINE_RE =
  /^ {2}(?:(?:from|to):[ \t]+(?:ADDR|0x[a-fA-F0-9]{40})|data:[ \t]+0x[0-9a-fA-F]*|(?:gas|nonce):[ \t]+\d+|value:[ \t]+\d+(?:\.\d+)?[ \t]+[A-Za-z0-9]+|(?:gasPrice|maxFeePerGas|maxPriorityFeePerGas):[ \t]+\d+(?:\.\d+)?[ \t]+gwei|chain:[ \t]+[A-Za-z0-9._-][A-Za-z0-9 ._-]*(?:\(id:[ \t]*\d+\))?)$/;
const VIEM_DOCS_LINE_RE =
  /^Docs: (?:<https:\/\/viem\.sh\/docs\/[a-zA-Z0-9/_-]+(?:#[a-zA-Z0-9_-]+)?>|https:\/\/viem\.sh\/docs\/[a-zA-Z0-9/_-]+(?:#[a-zA-Z0-9_-]+)?)$/;
const VIEM_URL_LINE_RE = /^URL: (?:<(?:https?|wss?):\/\/[^\s<>]+>|(?:https?|wss?):\/\/[^\s<>]+)$/;
const VIEM_VERSION_LINE_RE =
  /^Version: viem@\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const UNHANDLED_REJECTION_PREFIX_RE = /^Unhandled rejection:$/;
const COOP_CHECK_PREFIX_RE = /^Error checking Cross-Origin-Opener-Policy:$/;
const CANCELLATION_PREFIX_RE = /^(?:Unhandled rejection|failed):$/;
const KNOWN_WALLET_LOG_PREFIXES = new Set([
  "unhandled rejection:",
  "failed:",
  "silo claim error:",
  "pods harvest error:",
  "fertilizer rinse error:",
  "fill order error:",
  "error in handlewithdrawconvert:",
  "error in handledepositconvert:",
  "batch cancel failed:",
  "error submitting swap:",
  "useprivysync - failed to connect:",
  "transfer beanstalk pods failed",
  "transfer deposits failed",
  "transfer pods failed",
  "transfer beanstalk silo failed",
  "transfer beanstalk fertilizer failed",
  "transfer farm wallet failed",
  "combine deposits failed",
  "failed to switch chain:",
  "failed to execute order:",
  "error submitting transfer:",
  "failed to update delegation:",
  "failed to reset delegate address:",
  "error publishing requisition:",
  "autoconnectfirstconnector: auto-connect failed",
  "failed to execute plow:",
  "error cancelling blueprint:",
  "error modifying order:",
  "error in handlenext:",
]);
const UNAMBIGUOUS_WALLET_REJECTION_TEXT_RE =
  /^(?:(?:UserRejectedRequestError|MetaMask(?: (?:Tx|Message|Typed Message) Signature)?|Coinbase Wallet|Rabby|Phantom|Trust Wallet|Privy):\s*)?(?:(?:The )?user rejected(?: (?:the )?(?:(?:transaction|signature|connection|account|wallet) )?(?:request|transaction|signature|action|connection|chains|methods|events)| switch after adding network)?|User denied (?:transaction|message|typed message|account) (?:signature|authorization|access)|Operation cancelled by the user|(?:The )?(?:transaction|request|signature|operation) (?:was )?(?:rejected|cancell?ed) by (?:the )?user|Rejected by (?:the )?user|wallet must has at least one account|Connection request reset\. Please try again)\.?$/i;
const WALLET_REJECTION_TEXT_RE =
  /^(?:(?:UserRejectedRequestError|MetaMask(?: (?:Tx|Message|Typed Message) Signature)?|Coinbase Wallet|Rabby|Phantom|Trust Wallet|Privy):\s*)?(?:(?:The )?user (?:rejected|cancell?ed|denied|declined|aborted|dismissed|closed)(?: (?:the )?(?:(?:transaction|signature|connection|account|wallet) )?(?:request|transaction|signature|action|connection|modal|operation|message|typed message|account|chains|methods|events)(?: (?:signature|authorization|access))?| switch after adding network)?|(?:(?:The )?(?:request|signature|transaction|connection|action|operation) )?(?:was )?(?:rejected|cancell?ed|denied|declined)(?: by (?:the )?user)?|rejected (?:the )?(?:(?:transaction|signature|connection|account|wallet) )?(?:request|transaction|signature|connection|chains|methods|events)|denied (?:transaction|message|typed message|account) (?:signature|authorization|access)|wallet must has at least one account|accounts received is empty|Connection request reset(?:\. Please try again)?)\.?$/i;
const WALLETCONNECT_PINO_NOISE_MSG_RE =
  /^(?:No matching key\. proposal: \d+|Pending session not found for topic [a-fA-F0-9]{64}|Cannot safe json parse value of type undefined\.?|Connection interrupted while trying to subscribe\.?|The connection was closed\.?)$/;
const ANALYTICS_SDK_REASON_RE =
  /^(?:Failed to fetch|Load failed|The network connection was lost\.|NetworkError when attempting to fetch resource\.|HTTP error!\s*status:\s*\d+|Request failed with status code \d+)$/i;
const ANALYTICS_SDK_NOISE_BODY_RE =
  /^Analytics SDK:\s*(?:Failed to fetch|Load failed|The network connection was lost\.|NetworkError when attempting to fetch resource\.|HTTP error!\s*status:\s*\d+|Request failed with status code \d+)\s+\{"context":"AnalyticsSDKApiError"\}\s*$/i;
const VALIDATE_DOM_NESTING_LINE1_RE =
  /^(?:Warning:\s*)?validateDOMNesting\(\.\.\.\):\s+(?:(?:%s|<?[a-zA-Z][a-zA-Z0-9._-]*>?|#text|Text nodes|Whitespace text nodes)\s+cannot appear as a (?:descendant|child) of (?:%s|<%s>|<?[a-zA-Z][a-zA-Z0-9._-]*>?)\.(?:\s*Make sure you don't have any extra whitespace between tags on each line of your source code\.)?(?:%s)*(?:\s*(?:See [a-zA-Z0-9<>_.-]+(?: [a-zA-Z0-9<>_.-]+)*|Add a <tbody>, <thead> or <tfoot> to your code to match the DOM tree generated by the browser\.))?)\s*$/;
const INLINED_TELEMETRY_BODY_RE = /^Failed to execute inlined telemetry script\.?\s*$/;

const URL_IN_MESSAGE_RE = /https?:\/\/[^\s'"<>]+/g;

function isWalletConnectPinoContext(context: unknown): boolean {
  return typeof context === "string" && WALLETCONNECT_CONTEXT_VALUE_RE.test(context);
}

function isWalletConnectPinoContextArg(arg: unknown): boolean {
  if (typeof arg === "string") {
    return WALLETCONNECT_CONTEXT_STRING_RE.test(arg.trim());
  }
  if (typeof arg !== "object" || arg === null || Array.isArray(arg) || arg instanceof Error) {
    return false;
  }
  const proto = Object.getPrototypeOf(arg);
  if (proto !== Object.prototype && proto !== null) {
    return false;
  }
  const record = arg as Record<string, unknown>;
  const keys = Object.getOwnPropertyNames(record);
  return keys.length === 1 && keys[0] === "context" && isWalletConnectPinoContext(record.context);
}

function isValidViemRequestBodyLine(line: string): boolean {
  if (!line.startsWith("Request body: ")) {
    return false;
  }
  const parsed = tryParseNestedJsonString(line.slice("Request body: ".length));
  if (parsed === undefined) {
    return false;
  }
  return isJsonRpcRequestPayload(parsed) || isJsonRpcRequestBatch(parsed);
}

function hasOnlyValidViemTailLines(tail: string, allowRejectionDetails = false): boolean {
  if (tail.length === 0) {
    return true;
  }

  let section: "none" | "contractCall" | "requestArgs" = "none";
  for (const line of tail.split("\n")) {
    if (line.trim() === "") {
      section = "none";
      continue;
    }
    if (line === "Contract Call:") {
      section = "contractCall";
      continue;
    }
    if (line === "Request Arguments:" || line === "Estimate Gas Arguments:" || line === "Raw Call Arguments:") {
      section = "requestArgs";
      continue;
    }
    if (section === "contractCall" && line.startsWith("  ")) {
      if (VIEM_CONTRACT_ADDR_LINE_RE.test(line)) {
        continue;
      }
      const fnMatch = VIEM_CONTRACT_FN_PREFIX_RE.exec(line);
      if (fnMatch && isSingleBalancedParenExpr(line.slice(fnMatch[0].length))) {
        continue;
      }
      const argsMatch = VIEM_CONTRACT_ARGS_PREFIX_RE.exec(line);
      if (argsMatch && isSingleBalancedParenExpr(line.slice(argsMatch[0].length), true)) {
        continue;
      }
      return false;
    }
    if (section === "requestArgs" && line.startsWith("  ")) {
      if (VIEM_REQUEST_ARG_LINE_RE.test(line)) {
        continue;
      }
      return false;
    }
    section = "none";
    if (
      VIEM_DOCS_LINE_RE.test(line) ||
      VIEM_VERSION_LINE_RE.test(line) ||
      (allowRejectionDetails && (VIEM_URL_LINE_RE.test(line) || isValidViemRequestBodyLine(line)))
    ) {
      continue;
    }
    if (
      allowRejectionDetails &&
      line.startsWith("Details: ") &&
      WALLET_REJECTION_TEXT_RE.test(line.slice("Details: ".length).trim())
    ) {
      continue;
    }
    return false;
  }
  return true;
}

const VIEM_WRAPPER_ERROR_NAME_PREFIX_RE =
  /^(?:ContractFunctionExecutionError|TransactionExecutionError|EstimateGasExecutionError|CallExecutionError|UserRejectedRequestError|RpcRequestError|UnknownRpcError):\s*/;

function isMatchingWalletRejectionMessage(msg: string, textRe: RegExp): boolean {
  const rest = msg
    .replace(/^(?:(?:Unhandled rejection|failed|Failed to write contract with gas estimation):\s*)?/, "")
    .trim();
  if (textRe.test(rest) || isStandaloneViemUserCancelledBody(rest)) {
    return true;
  }
  const firstNewline = rest.indexOf("\n");
  if (firstNewline === -1) {
    return false;
  }
  const rawFirstLine = rest.slice(0, firstNewline).trim();
  const tail = rest.slice(firstNewline + 1);
  const firstLine = rawFirstLine.replace(VIEM_WRAPPER_ERROR_NAME_PREFIX_RE, "").trim();
  if (
    firstLine === "An unknown RPC error occurred." ||
    (firstLine === "RPC Request failed." && textRe === WALLET_REJECTION_TEXT_RE)
  ) {
    const hasRejectionDetailsLine = tail
      .split("\n")
      .some((line) => line.startsWith("Details: ") && textRe.test(line.slice("Details: ".length).trim()));
    return hasRejectionDetailsLine && hasOnlyValidViemTailLines(tail, true);
  }
  if (!textRe.test(firstLine)) {
    return false;
  }
  return hasOnlyValidViemTailLines(tail, true);
}

function isAllowedWalletRejectionMessage(msg: string): boolean {
  return isMatchingWalletRejectionMessage(msg, WALLET_REJECTION_TEXT_RE);
}

function isUnambiguousWalletRejectionBody(body: string): boolean {
  return isMatchingWalletRejectionMessage(body, UNAMBIGUOUS_WALLET_REJECTION_TEXT_RE);
}

function isSerializedViemUserCancelledRecord(record: Record<string, unknown>): boolean {
  return (
    isViemErrorRecord(record) &&
    typeof record.shortMessage === "string" &&
    isStandaloneViemUserCancelledBody(record.shortMessage)
  );
}

function isStandaloneEip11934001Body(body: string): boolean {
  const rest = body.replace(/^(?:(?:Unhandled rejection|failed):\s*)?/, "").trim();
  if (!rest.startsWith("{") || !rest.endsWith("}")) {
    return false;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rest);
  } catch {
    return false;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return false;
  }
  const record = parsed as Record<string, unknown>;
  if (!isUserRejectedWalletError(record) && !isSerializedViemUserCancelledRecord(record)) {
    return false;
  }
  return (
    !hasNon4001ErrorCodeOrRevertData(record) && !hasUnrelatedNestedErrorMessage(record, isAllowedWalletRejectionMessage)
  );
}

function isWalletConnectPinoNoiseBody(body: string): boolean {
  const trimmed = body.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
    return false;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return false;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return false;
  }
  const record = parsed as Record<string, unknown>;
  if (typeof record.time !== "number" || !Number.isInteger(record.time) || record.time < 0) {
    return false;
  }
  if (record.level !== 50) {
    return false;
  }
  if (hasNon4001ErrorCodeOrRevertData(record)) {
    return false;
  }
  const keys = Object.keys(record);
  if ("context" in record) {
    if (!isWalletConnectPinoContext(record.context)) {
      return false;
    }
    if (keys.some((k) => k !== "time" && k !== "level" && k !== "context" && k !== "msg")) {
      return false;
    }
  } else if (keys.some((k) => k !== "time" && k !== "level" && k !== "msg")) {
    return false;
  }
  if ("msg" in record) {
    if (
      typeof record.msg !== "string" ||
      !(WALLETCONNECT_PINO_NOISE_MSG_RE.test(record.msg) || isUnambiguousWalletRejectionBody(record.msg))
    ) {
      return false;
    }
  }
  return true;
}

function isWalletConnectContextNoiseBody(body: string): boolean {
  const prefixMatch = WALLETCONNECT_CONTEXT_PREFIXES_RE.exec(body);
  if (!prefixMatch) {
    return false;
  }
  const rest = body.slice(prefixMatch[0].length).trim();
  if (WALLETCONNECT_PINO_NOISE_MSG_RE.test(rest) || isUnambiguousWalletRejectionBody(rest)) {
    return true;
  }
  if (rest.startsWith("{") && rest.endsWith("}")) {
    if (isWalletConnectPinoNoiseBody(rest)) {
      return true;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(rest);
    } catch {
      return false;
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return false;
    }
    const record = parsed as Record<string, unknown>;
    const keys = Object.getOwnPropertyNames(record);
    if (
      keys.length === 1 &&
      keys[0] === "msg" &&
      typeof record.msg === "string" &&
      (WALLETCONNECT_PINO_NOISE_MSG_RE.test(record.msg) || isUnambiguousWalletRejectionBody(record.msg))
    ) {
      return true;
    }
  }
  return false;
}

function isSingleBalancedParenExpr(expr: string, respectDoubleQuotes = false): boolean {
  if (!expr.startsWith("(") || !expr.endsWith(")")) {
    return false;
  }
  let depth = 0;
  let inQuotes = false;
  let escaped = false;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (respectDoubleQuotes && inQuotes) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inQuotes = false;
      }
      continue;
    }
    if (respectDoubleQuotes && ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === "(") {
      depth++;
    } else if (ch === ")") {
      depth--;
      if (depth < 0) return false;
      if (depth === 0 && i !== expr.length - 1) return false;
    }
  }
  return depth === 0 && !inQuotes;
}

function isStandaloneViemUserCancelledBody(body: string): boolean {
  const rest = body
    .replace(/^(?:(?:Unhandled rejection|failed|Failed to write contract with gas estimation):\s*)?/, "")
    .trimEnd();
  if (rest === "Operation cancelled by the user." || rest === "Operation cancelled by the user") {
    return true;
  }
  const headerMatch = VIEM_CANCELLED_HEADER_RE.exec(rest);
  if (!headerMatch) {
    return false;
  }
  return hasOnlyValidViemTailLines(rest.slice(headerMatch[0].length), false);
}

function extractDiscordAlertBody(content: string): string {
  // Linear O(n) header stripper (equivalent to /^🚨 [^\n]*Console error on [^\n]+(?::>|>:|:)\n/, without backtracking on repeated markers).
  if (!content.startsWith("🚨 ")) return content;
  const nlIdx = content.indexOf("\n");
  if (nlIdx === -1) return content;
  const firstLine = content.slice(0, nlIdx);
  const marker = "Console error on ";
  const markerIdx = firstLine.indexOf(marker, 3);
  if (markerIdx === -1) return content;
  const afterMarker = firstLine.slice(markerIdx + marker.length);
  if ((afterMarker.endsWith(":>") && afterMarker.length > 2) || (afterMarker.endsWith(":") && afterMarker.length > 1)) {
    return content.slice(nlIdx + 1);
  }
  return content;
}

function hasSingleArgOrPrefix(
  rawArgs: readonly unknown[] | undefined,
  prefixRe?: RegExp,
  allowWalletConnectContextPrefix = false,
): boolean {
  if (!rawArgs) return true;
  if (rawArgs.length === 1) return true;
  if (prefixRe && rawArgs.length === 2 && typeof rawArgs[0] === "string" && prefixRe.test(rawArgs[0].trim())) {
    return true;
  }
  if (
    allowWalletConnectContextPrefix &&
    rawArgs.length >= 2 &&
    rawArgs.slice(0, -1).every(isWalletConnectPinoContextArg)
  ) {
    return true;
  }
  return false;
}

function safeToString(value: unknown): string {
  try {
    return String(value);
  } catch {
    return "[Unserializable]";
  }
}

function serializeErrorLikeObject(err: Error): Record<string, unknown> {
  const result: Record<string, unknown> = {
    name: err.name || "Error",
    message: err.message,
  };
  for (const key of Object.keys(err)) {
    if (!(key in result)) {
      result[key] = (err as unknown as Record<string, unknown>)[key];
    }
  }
  return result;
}

const SAFE_DIAGNOSTIC_KEYS = new Set([
  "name",
  "code",
  "errorCode",
  "status",
  "statusCode",
  "statusText",
  "ok",
  "type",
  "message",
  "shortMessage",
  "details",
  "detail",
  "reason",
  "revertReason",
  "revertMessage",
  "revertData",
  "returnData",
  "raw",
  "result",
  "return",
  "errorName",
  "response",
  "body",
  "receipt",
  "transactionReceipt",
  "cause",
  "previous",
  "error",
  "originalError",
  "errors",
  "data",
]);

function isSafePublicUrlHost(hostWithPort: string): boolean {
  const host = hostWithPort.replace(/:\d+$/, "").toLowerCase();
  return (
    host === "pinto.money" ||
    host.endsWith(".pinto.money") ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "viem.sh" ||
    host === "radix-ui.com" ||
    host === "openchain.xyz" ||
    host === "docs.cloud.coinbase.com"
  );
}

const SENSITIVE_QUERY_PARAM_RE = /(?:token|secret|pass|key|auth|cookie|session|jwt|sig|cred|code)/i;

// Matches each maximal dotted base64url chain once (strictly O(n) even on `"eyJabcdef-".repeat(n)` or `"a.b.".repeat(n)`),
// then scans dot-separated segments for a valid `eyJ...` JWT header at index 0 or immediately after `-` (e.g. `jwt-eyJ...`).
const JWT_DOTTED_CHAIN_RE = /(?<![A-Za-z0-9_-])[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+){2,}(?![A-Za-z0-9_-])/g;

function findJwtHeaderOffset(segment: string): number {
  let idx = segment.indexOf("eyJ");
  while (idx !== -1) {
    if ((idx === 0 || segment[idx - 1] === "-") && segment.length - idx >= 9) {
      return idx;
    }
    idx = segment.indexOf("eyJ", idx + 1);
  }
  return -1;
}

function containsJwtInText(text: string): boolean {
  if (!text.includes("eyJ")) return false;
  JWT_DOTTED_CHAIN_RE.lastIndex = 0;
  let match = JWT_DOTTED_CHAIN_RE.exec(text);
  while (match !== null) {
    const full = match[0];
    if (full.includes("eyJ")) {
      const parts = full.split(".");
      for (let i = 0; i + 2 < parts.length; i++) {
        if (parts[i + 1].length >= 2 && parts[i + 2].length >= 6 && findJwtHeaderOffset(parts[i]) !== -1) {
          return true;
        }
      }
    }
    match = JWT_DOTTED_CHAIN_RE.exec(text);
  }
  return false;
}

function redactJwtsInText(text: string): string {
  if (!text.includes("eyJ")) return text;
  return text.replace(JWT_DOTTED_CHAIN_RE, (full) => {
    if (!full.includes("eyJ")) return full;
    const parts = full.split(".");
    const out: string[] = [];
    let changed = false;
    let i = 0;
    while (i < parts.length) {
      if (i + 2 < parts.length && parts[i + 1].length >= 2 && parts[i + 2].length >= 6) {
        const idx = findJwtHeaderOffset(parts[i]);
        if (idx !== -1) {
          out.push(`${parts[i].slice(0, idx)}[REDACTED_JWT]`);
          changed = true;
          i += 3;
          continue;
        }
      }
      out.push(parts[i]);
      i++;
    }
    return changed ? out.join(".") : full;
  });
}

function hasNestedSensitiveQueryParamOrUrl(text: string): boolean {
  let i = 0;
  while (i < text.length) {
    const sep = text[i];
    if (sep === "?" || sep === "&" || sep === "#") {
      let eq = i + 1;
      while (eq < text.length && text[eq] !== "=" && text[eq] !== "&" && text[eq] !== "#" && text[eq] !== "?") {
        eq++;
      }
      if (eq < text.length && text[eq] === "=" && SENSITIVE_QUERY_PARAM_RE.test(text.slice(i + 1, eq))) {
        return true;
      }
      i = eq;
      continue;
    }
    i++;
  }
  if (!text.includes("://")) return false;
  const schemeRe = /\b([a-z][a-z0-9+.-]{1,24}):\/\//gi;
  let match = schemeRe.exec(text);
  while (match !== null) {
    let p = schemeRe.lastIndex;
    while (p < text.length && !/[\s"'<>\]}]/.test(text[p])) p++;
    const afterScheme = text.slice(schemeRe.lastIndex, p);
    if (afterScheme.includes("@") || afterScheme.includes("?") || afterScheme.includes("#")) {
      return true;
    }
    const slashIdx = afterScheme.indexOf("/");
    if (slashIdx !== -1 && slashIdx < afterScheme.length - 1) {
      return true;
    }
    schemeRe.lastIndex = p;
    match = schemeRe.exec(text);
  }
  return false;
}

function isSensitiveQueryParamValue(value: string): boolean {
  let current = value;
  for (let i = 0; i < 3; i++) {
    if (
      /\bwc(?::|%(?:25)*3a)/i.test(current) ||
      /\b(?:sym[-_]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|password|passwd|secret|jwt|authorization|cookie)\s*[:=]/i.test(
        current,
      ) ||
      containsJwtInText(current) ||
      hasNestedSensitiveQueryParamOrUrl(current)
    ) {
      return true;
    }
    const next = current.replace(/%[0-9a-fA-F]{2}/g, (match) => {
      try {
        return decodeURIComponent(match);
      } catch {
        return match;
      }
    });
    if (next === current) break;
    current = next;
  }
  return false;
}

function redactUrlForDiscord(rawUrl: string, redactAllUrls: boolean): string {
  // Scan trailing punctuation backward in O(k) to avoid quadratic regex backtracking on long dot runs.
  let end = rawUrl.length;
  while (end > 0 && ":,.;)".includes(rawUrl[end - 1])) {
    end--;
  }
  const cleanUrl = rawUrl.slice(0, end);
  const trailing = rawUrl.slice(end);
  try {
    const parsed = new URL(cleanUrl);
    const hasUserinfo = parsed.username !== "" || parsed.password !== "";
    if (!redactAllUrls && isSafePublicUrlHost(parsed.host)) {
      parsed.username = "";
      parsed.password = "";
      const safePathname = isSensitiveQueryParamValue(parsed.pathname) ? "/[REDACTED]" : parsed.pathname;
      const entries = Array.from(parsed.searchParams.entries());
      if (entries.length > 0) {
        const sanitizedParams = entries.map(([k, v]) => {
          if (v === "[REDACTED]" || SENSITIVE_QUERY_PARAM_RE.test(k) || isSensitiveQueryParamValue(v)) {
            return `${encodeURIComponent(k)}=[REDACTED]`;
          }
          return `${encodeURIComponent(k)}=${encodeURIComponent(v)}`;
        });
        const hashPart =
          parsed.hash &&
          (parsed.hash.includes("=") ||
            SENSITIVE_QUERY_PARAM_RE.test(parsed.hash) ||
            isSensitiveQueryParamValue(parsed.hash))
            ? ""
            : parsed.hash;
        return `${parsed.origin}${safePathname}?${sanitizedParams.join("&")}${hashPart}${trailing}`;
      }
      if (
        parsed.hash &&
        (parsed.hash.includes("=") ||
          SENSITIVE_QUERY_PARAM_RE.test(parsed.hash) ||
          isSensitiveQueryParamValue(parsed.hash))
      ) {
        return `${parsed.origin}${safePathname}${trailing}`;
      }
      if (hasUserinfo || safePathname !== parsed.pathname) {
        return `${parsed.origin}${safePathname}${parsed.hash}${trailing}`;
      }
      return rawUrl;
    }
    if (!hasUserinfo && parsed.pathname === "/" && !parsed.search && !parsed.hash) {
      return `${parsed.origin}${trailing}`;
    }
    return `${parsed.origin}/[REDACTED]${trailing}`;
  } catch {
    return rawUrl.replace(/((?:https?|wss?):\/\/)(?:[^@\s/<>]+@)?([^/\s?#<>]+)(?:[^\s"'<>]*)/i, "$1$2/[REDACTED]");
  }
}

const SENSITIVE_STRUCTURED_KEY_RE =
  /(?:token|password|passwd|secret|api[-_]?key|authorization|cookie|credential|session|private[_-]?key|jwt|sym[-_]?key)$/i;

const SPLIT_ARG_SECRET_PREFIX_RE =
  /(?:(?:set-cookie|cookie)\s*[:=]\s*(?:(?:%[sdifFoO]\s*)+|(?:[a-z0-9._-]+\s*=\s*)?)|(?:(?:proxy-)?authorization|x-api-key|x-auth-token|x-access-token|token|password|passwd|secret|api[-_]?key|credential|session|private[_-]?key|jwt|sym[-_]?key)\s*=\s*(?:(?:%[sdifFoO]\s*)+|(?:Bearer|Basic|Token|ApiKey|Digest|OAuth)\s*)?|(?:(?:proxy-)?authorization|x-api-key|x-auth-token|x-access-token|(?:access|refresh|id|auth|csrf|bearer)[_-]?token|api[-_]?key|client[_-]?secret|private[_-]?key|password|passwd|secret|credential|jwt|sym[-_]?key)\s*:\s*(?:(?:%[sdifFoO]\s*)+|(?:Bearer|Basic|Token|ApiKey|Digest|OAuth)\s*)?)$/i;
const SPLIT_ARG_AUTH_NO_SCHEME_RE = /(?:proxy-)?authorization\s*[:=]\s*(?:%[sdifFoO]\s*)*$/i;
const SPLIT_ARG_COOKIE_NO_ASSIGN_RE = /(?:set-cookie|cookie)\s*[:=]\s*(?:%[sdifFoO]\s*)*$/i;
const SPLIT_ARG_AUTH_SCHEME_RE = /^(?:Bearer|Basic|Token|ApiKey|Digest|OAuth)$/i;
const SPLIT_ARG_COOKIE_ASSIGN_RE = /^[a-z0-9._-]+=$/i;

// Non-overlapping branches guarantee strictly linear O(n) matching on pathological backslash & whitespace runs.
const ESCAPED_QUOTED_STR = '\\\\"(?:\\\\\\\\\\\\"|\\\\[^"\\r\\n]|[^"\\\\\\r\\n])*(?:\\\\"|\\\\?$)';

const HEADER_PREFIX_RE =
  /\b(?:(set-cookie|cookie)|((?:proxy-)?authorization|x-api-key|x-auth-token|x-access-token|api-key))(\s*[:=]\s*)/gi;
const KV_SECRET_PREFIX_RE =
  /(?:(token|password|passwd|secret|api[_-]?key|authorization|cookie|credential|session|private[_-]?key|jwt|sym[-_]?key)\s*=\s*|\b((?:access|refresh|id|auth|csrf|bearer)[_-]?token|api[-_]?key|client[_-]?secret|private[_-]?key|password|passwd|secret|credential|jwt|sym[-_]?key)\s*:\s*)/gi;
const JSON_KEY_PREFIX_RE =
  /"([a-z0-9_.-]*(?:token|password|passwd|secret|api[-_]?key|authorization|cookie|credential|session|private[_-]?key|jwt|sym[-_]?key))"\s*:\s*/gi;
const ESCAPED_JSON_KEY_PREFIX_RE =
  /\\"([a-z0-9_.-]*(?:token|password|passwd|secret|api[-_]?key|authorization|cookie|credential|session|private[_-]?key|jwt|sym[-_]?key))\\"\s*:\s*/gi;
const JSON_TUPLE_SECRET_RE =
  /\[\s*"((?:proxy-)?authorization|set-cookie|cookie|x-api-key|x-auth-token|x-access-token|api[-_]?key|[a-z0-9_.-]*(?:token|password|passwd|secret|api[-_]?key|authorization|cookie|credential|session|private[_-]?key|jwt|sym[-_]?key))"\s*,\s*"(?:\\.|[^"\\\r\n])*(?:"(?:\s*\]|\s*$)|\\?$)/gi;
const ESCAPED_JSON_TUPLE_SECRET_RE = new RegExp(
  `\\[\\s*\\\\"((?:proxy-)?authorization|set-cookie|cookie|x-api-key|x-auth-token|x-access-token|api[-_]?key|[a-z0-9_.-]*(?:token|password|passwd|secret|api[-_]?key|authorization|cookie|credential|session|private[_-]?key|jwt|sym[-_]?key))\\\\"\\s*,\\s*${ESCAPED_QUOTED_STR}(?:\\s*\\]|\\s*$)`,
  "gi",
);

const REDACTION_INPUT_MAX_CHARS = 16_384;

// Single-pass O(n) balanced scanner for JSON string, nested array, and nested object values after sensitive keys.
// Handles multiline pretty-printed arrays/objects, nested arrays, escaped JSON layers, and values truncated at REDACTION_INPUT_MAX_CHARS.
function redactJsonKeyValuesInText(text: string, escapedMode: boolean): string {
  const keyRe = escapedMode ? ESCAPED_JSON_KEY_PREFIX_RE : JSON_KEY_PREFIX_RE;
  keyRe.lastIndex = 0;
  let out = "";
  let cursor = 0;
  let match = keyRe.exec(text);
  // Decode one logical character from the outer escaped JSON layer (`\\` -> `\`, `\"` -> `"`) so string/escape rules are unified.
  const readNextChar = (pos: number): [string, number] => {
    if (escapedMode && text[pos] === "\\" && pos + 1 < text.length) {
      return [text[pos + 1], pos + 2];
    }
    return [text[pos], pos + 1];
  };
  while (match !== null) {
    const valStart = keyRe.lastIndex;
    if (valStart >= text.length) break;
    const [firstChar, afterFirst] = readNextChar(valStart);
    if (firstChar !== '"' && firstChar !== "[" && firstChar !== "{") {
      match = keyRe.exec(text);
      continue;
    }
    let end = valStart;
    if (firstChar === '"') {
      end = afterFirst;
      let esc = false;
      while (end < text.length) {
        const [c, nextPos] = readNextChar(end);
        end = nextPos;
        if (esc) {
          esc = false;
          continue;
        }
        if (c === "\\") {
          esc = true;
          continue;
        }
        if (c === '"') break;
      }
    } else {
      const closer = firstChar === "[" ? "]" : "}";
      let d = 1;
      let inStr = false;
      let esc = false;
      end = afterFirst;
      while (end < text.length) {
        const [c, nextPos] = readNextChar(end);
        end = nextPos;
        if (inStr) {
          if (esc) {
            esc = false;
            continue;
          }
          if (c === "\\") {
            esc = true;
            continue;
          }
          if (c === '"') {
            inStr = false;
          }
          continue;
        }
        if (c === '"') {
          inStr = true;
        } else if (c === firstChar) {
          d++;
        } else if (c === closer) {
          d--;
          if (d === 0) break;
        }
      }
    }
    out += `${text.slice(cursor, valStart)}${escapedMode ? '\\"[REDACTED]\\"' : '"[REDACTED]"'}`;
    cursor = end;
    keyRe.lastIndex = end;
    match = keyRe.exec(text);
  }
  return cursor === 0 ? text : `${out}${text.slice(cursor)}`;
}

function isHeaderJsonOpenerChar(ch: string): boolean {
  return ch === "" || ch === "[" || ch === "{" || ch === "," || ch === ":" || ch === "(" || ch === "=";
}

// Linear check for Authorization Digest parameters following a comma: `, <name> = ...`.
// Returns the index immediately after `=` when matched so callers advance past scanned whitespace/name once (O(n) total), or -1.
function findDigestParamAfterEquals(text: string, pos: number): number {
  let k = pos;
  while (k < text.length && (text[k] === " " || text[k] === "\t")) k++;
  const nameStart = k;
  while (k < text.length && /[a-zA-Z0-9_-]/.test(text[k])) k++;
  if (k === nameStart) return -1;
  while (k < text.length && (text[k] === " " || text[k] === "\t")) k++;
  return k < text.length && text[k] === "=" ? k + 1 : -1;
}

// Checks whether `{` at `bracePos` begins a JSON object literal (`{ "key"...` or `{\"key\"...`).
function isJsonObjectLiteralStart(text: string, bracePos: number, escapedMode: boolean): boolean {
  if (bracePos >= text.length || text[bracePos] !== "{") return false;
  let k = bracePos + 1;
  while (k < text.length && (text[k] === " " || text[k] === "\t")) k++;
  if (k >= text.length) return false;
  if (escapedMode) {
    return text[k] === "\\" && k + 1 < text.length && text[k + 1] === '"';
  }
  return text[k] === '"' || (text[k] === "\\" && k + 1 < text.length && text[k + 1] === '"');
}

// Checks whether a `{` inside an Auth/API-key header value begins a separate trailing JSON object (` { "key": ... }`).
// Never applies to Cookie / Set-Cookie headers, which redact through the end of the enclosing string or line.
function isTrailingJsonObjectStart(
  text: string,
  bracePos: number,
  valStart: number,
  isCookie: boolean,
  escapedMode: boolean,
): boolean {
  if (isCookie || bracePos <= valStart) return false;
  const prev = text[bracePos - 1];
  if (prev !== " " && prev !== "\t") return false;
  return isJsonObjectLiteralStart(text, bracePos, escapedMode);
}

function scanBalancedHeaderBraces(text: string, start: number): number {
  let depth = 0;
  let inStr: "" | '"' | 'esc"' | "'" = "";
  let esc = false;
  let pos = start;
  while (pos < text.length) {
    const ch = text[pos];
    if (inStr === '"' || inStr === "'") {
      if (ch === "\r" || ch === "\n") {
        inStr = "";
        esc = false;
        pos++;
        continue;
      }
      if (esc) {
        esc = false;
      } else if (ch === "\\") {
        esc = true;
      } else if (ch === inStr) {
        inStr = "";
      }
      pos++;
      continue;
    }
    if (inStr === 'esc"') {
      if (ch === "\r" || ch === "\n") {
        inStr = "";
        pos++;
        continue;
      }
      if (ch === "\\" && pos + 1 < text.length) {
        if (text[pos + 1] === '"') {
          inStr = "";
        }
        pos += 2;
        continue;
      }
      pos++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = ch;
      esc = false;
    } else if (ch === "\\" && pos + 1 < text.length && text[pos + 1] === '"') {
      inStr = 'esc"';
      pos += 2;
      continue;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) return pos + 1;
    }
    pos++;
  }
  return pos;
}

type EnclosingQuoteContext = "none" | "plain" | "escaped" | "single";

// Incremental O(n) lexical tracker for enclosing JSON / single-quoted string contexts.
// Shared by both header and key-value redaction scanners so neither crosses enclosing JSON string boundaries.
function createQuoteContextTracker(text: string) {
  let scanPos = 0;
  let outerState: EnclosingQuoteContext = "none";
  let outerPrevNonSpace = "";
  let outerEsc = false;
  let outerOpenedAfterCallParen = false;
  let innerDoubleInSingle = false;
  let innerEscapedQuote = false;
  let innerPrevNonSpace = "";
  let innerEsc = false;

  // True only when an opening quote sits immediately after `<identifier>(` (no space before `(` and identifier
  // starts with `[a-zA-Z_$]`), e.g. `log("password=")`, `log2("password=")`, `console.error("password=")`,
  // never `HTTP 500 ("password=")`, `1("password=")`, bare `("password=")`, `:( "password=")`, or `fn(x, "password=")`.
  const isImmediateCallParenOpener = (quoteIdx: number): boolean => {
    let j = quoteIdx - 1;
    while (j >= 0 && (text[j] === " " || text[j] === "\t")) j--;
    if (j <= 0 || text[j] !== "(") return false;
    const idEnd = j - 1;
    if (idEnd < 0 || !/[a-zA-Z0-9_$]/.test(text[idEnd])) return false;
    let idStart = idEnd;
    while (idStart > 0 && /[a-zA-Z0-9_$]/.test(text[idStart - 1])) idStart--;
    return /[a-zA-Z_$]/.test(text[idStart]);
  };

  const advanceTo = (target: number): EnclosingQuoteContext => {
    while (scanPos < target) {
      const ch = text[scanPos];
      if (ch === "\r" || ch === "\n") {
        outerState = "none";
        outerPrevNonSpace = "";
        outerEsc = false;
        outerOpenedAfterCallParen = false;
        innerDoubleInSingle = false;
        innerEscapedQuote = false;
        innerPrevNonSpace = "";
        innerEsc = false;
        scanPos++;
        continue;
      }
      if (outerState === "none") {
        if (ch === '"') {
          const nextCh = scanPos + 1 < text.length ? text[scanPos + 1] : "";
          const prevCh = scanPos > 0 ? text[scanPos - 1] : "";
          const precededBySpaceWithWord =
            (prevCh === " " || prevCh === "\t") && nextCh !== "" && nextCh !== " " && nextCh !== "\t";
          if (isHeaderJsonOpenerChar(outerPrevNonSpace) || precededBySpaceWithWord) {
            outerState = "plain";
            outerEsc = false;
            outerOpenedAfterCallParen = isImmediateCallParenOpener(scanPos);
            innerEscapedQuote = false;
            innerPrevNonSpace = "";
            innerEsc = false;
          } else {
            outerPrevNonSpace = '"';
          }
          scanPos++;
          continue;
        }
        if (ch === "\\" && scanPos + 1 < text.length && text[scanPos + 1] === '"') {
          if (isHeaderJsonOpenerChar(outerPrevNonSpace)) {
            outerState = "escaped";
            outerEsc = false;
            outerOpenedAfterCallParen = isImmediateCallParenOpener(scanPos);
          } else {
            outerPrevNonSpace = '"';
          }
          scanPos += 2;
          continue;
        }
        if (ch === "'") {
          if (isHeaderJsonOpenerChar(outerPrevNonSpace)) {
            outerState = "single";
            outerEsc = false;
            outerOpenedAfterCallParen = isImmediateCallParenOpener(scanPos);
          } else {
            outerPrevNonSpace = "'";
          }
          scanPos++;
          continue;
        }
        if (ch !== " " && ch !== "\t") {
          outerPrevNonSpace = ch;
        }
        scanPos++;
        continue;
      }
      if (outerState === "plain") {
        if (ch === '"') {
          outerState = "none";
          outerPrevNonSpace = '"';
          outerOpenedAfterCallParen = false;
          innerEscapedQuote = false;
          innerPrevNonSpace = "";
          innerEsc = false;
          scanPos++;
          continue;
        }
        let decoded: string;
        if (ch === "\\" && scanPos + 1 < target) {
          decoded = text[scanPos + 1];
          scanPos += 2;
        } else {
          decoded = ch;
          scanPos++;
        }
        if (innerEscapedQuote) {
          if (innerEsc) {
            innerEsc = false;
          } else if (decoded === "\\") {
            innerEsc = true;
          } else if (decoded === '"') {
            innerEscapedQuote = false;
            innerPrevNonSpace = '"';
          }
        } else if (decoded === '"' && isHeaderJsonOpenerChar(innerPrevNonSpace)) {
          innerEscapedQuote = true;
          innerEsc = false;
        } else if (decoded !== " " && decoded !== "\t") {
          innerPrevNonSpace = decoded;
        }
        continue;
      }
      if (outerState === "escaped") {
        let decoded: string;
        if (ch === "\\" && scanPos + 1 < target) {
          decoded = text[scanPos + 1];
          scanPos += 2;
        } else {
          decoded = ch;
          scanPos++;
        }
        if (outerEsc) {
          outerEsc = false;
        } else if (decoded === "\\") {
          outerEsc = true;
        } else if (decoded === '"') {
          outerState = "none";
          outerPrevNonSpace = '"';
          outerOpenedAfterCallParen = false;
        }
        continue;
      }
      if (outerEsc) {
        outerEsc = false;
      } else if (ch === "\\") {
        outerEsc = true;
      } else if (ch === '"') {
        innerDoubleInSingle = !innerDoubleInSingle;
      } else if (ch === "'") {
        outerState = "none";
        outerPrevNonSpace = "'";
        outerOpenedAfterCallParen = false;
        innerDoubleInSingle = false;
      }
      scanPos++;
    }
    return outerState === "escaped" || (outerState === "plain" && innerEscapedQuote) ? "escaped" : outerState;
  };

  return {
    advanceTo,
    isInInnerDoubleQuote() {
      return outerState === "single" && innerDoubleInSingle;
    },
    isInCallParen() {
      return outerState !== "none" && outerOpenedAfterCallParen;
    },
    skipTo(pos: number) {
      scanPos = pos;
    },
    resetToNone(pos: number) {
      scanPos = pos;
      outerState = "none";
      outerEsc = false;
      outerOpenedAfterCallParen = false;
      innerEscapedQuote = false;
      innerDoubleInSingle = false;
      outerPrevNonSpace = "";
    },
  };
}

interface JsonArrayTailMemo {
  validCommas: Set<number>;
  invalidCommas: Set<number>;
  closeBracketRunEnd?: Int32Array;
  nextDoubleQuoteOnLine?: Int32Array;
  nextSingleQuoteOnLine?: Int32Array;
  matchDoubleEven?: Int32Array;
  matchDoubleOdd?: Int32Array;
  matchSingleEven?: Int32Array;
  matchSingleOdd?: Int32Array;
  matchJsonBracketEven?: Int32Array;
  matchJsonBracketOdd?: Int32Array;
  // 0 = invalid, 1 = valid JSON container without raw `"`, 2 = valid JSON container containing raw `"`
  validJsonContainers?: Map<number, 0 | 1 | 2>;
}

function buildNextQuoteOnLineTable(text: string, quoteChar: string): Int32Array {
  const table = new Int32Array(text.length);
  table.fill(-1);
  let esc = false;
  let lastQuote = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\r" || c === "\n") {
      esc = false;
      lastQuote = -1;
      continue;
    }
    if (esc) {
      esc = false;
      continue;
    }
    if (c === "\\") {
      esc = true;
      continue;
    }
    if (c === quoteChar) {
      if (lastQuote !== -1) {
        table[lastQuote] = i;
      }
      lastQuote = i;
    }
  }
  return table;
}

function getNextQuoteOnLine(text: string, quotePos: number, quoteChar: string, memo?: JsonArrayTailMemo): number {
  if (memo) {
    let table = quoteChar === "'" ? memo.nextSingleQuoteOnLine : memo.nextDoubleQuoteOnLine;
    if (!table) {
      table = buildNextQuoteOnLineTable(text, quoteChar);
      if (quoteChar === "'") memo.nextSingleQuoteOnLine = table;
      else memo.nextDoubleQuoteOnLine = table;
    }
    return table[quotePos];
  }
  let esc = false;
  for (let i = quotePos + 1; i < text.length; i++) {
    const c = text[i];
    if (c === "\r" || c === "\n") return -1;
    if (esc) {
      esc = false;
      continue;
    }
    if (c === "\\") {
      esc = true;
      continue;
    }
    if (c === quoteChar) return i;
  }
  return -1;
}

function createJsonArrayTailMemo(): JsonArrayTailMemo {
  return { validCommas: new Set(), invalidCommas: new Set() };
}

function getCloseBracketRunEnd(text: string, bracketPos: number, memo?: JsonArrayTailMemo): number {
  if (memo) {
    if (!memo.closeBracketRunEnd) {
      const arr = new Int32Array(text.length);
      let runEnd = text.length;
      for (let i = text.length - 1; i >= 0; i--) {
        const c = text[i];
        if (c === "]" || c === "}" || c === " " || c === "\t") {
          arr[i] = runEnd;
        } else {
          runEnd = i;
          arr[i] = i;
        }
      }
      memo.closeBracketRunEnd = arr;
    }
    return memo.closeBracketRunEnd[bracketPos];
  }
  let m = bracketPos;
  while (m < text.length && (text[m] === "]" || text[m] === "}" || text[m] === " " || text[m] === "\t")) m++;
  return m;
}

function isValidJsonCloseAfterBracket(
  text: string,
  bracketPos: number,
  quoteChar: string,
  inOppositeQuoteWrapper: boolean,
  memo?: JsonArrayTailMemo,
): boolean {
  const m = getCloseBracketRunEnd(text, bracketPos, memo);
  if (m >= text.length) return true;
  const after = text[m];
  if (after === quoteChar) return false;
  if (after === '"' || after === "'") {
    return inOppositeQuoteWrapper && !(m + 1 < text.length && text[m + 1] === quoteChar);
  }
  const hadSpace = m > bracketPos && (text[m - 1] === " " || text[m - 1] === "\t");
  return hadSpace || after === "," || after === ")" || after === ";" || after === "\r" || after === "\n";
}

function buildMatchingBracketTable(text: string, quoteChar: string, startInStr: boolean): Int32Array {
  const table = new Int32Array(text.length);
  table.fill(-1);
  const stack: number[] = [];
  let inStr = startInStr;
  let esc = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\r" || c === "\n") {
      stack.length = 0;
      inStr = startInStr;
      esc = false;
      continue;
    }
    // Track backslash escapes uniformly across both scans so even/odd quote parities never converge after `\"`.
    if (esc) {
      esc = false;
      continue;
    }
    if (c === "\\") {
      esc = true;
      continue;
    }
    if (inStr) {
      if (c === quoteChar) inStr = false;
      continue;
    }
    if (c === quoteChar) {
      inStr = true;
    } else if (c === "[" || c === "{") {
      stack.push(i);
    } else if (c === "]" || c === "}") {
      if (stack.length > 0) {
        const openIdx = stack.pop() as number;
        const openCh = text[openIdx];
        if ((openCh === "[" && c === "]") || (openCh === "{" && c === "}")) {
          table[openIdx] = i;
        } else {
          stack.length = 0;
        }
      }
    }
  }
  return table;
}

function lookupMatchingBracket(text: string, openPos: number, quoteChar: string, memo?: JsonArrayTailMemo): number {
  let evenTable = quoteChar === "'" ? memo?.matchSingleEven : memo?.matchDoubleEven;
  if (!evenTable) {
    evenTable = buildMatchingBracketTable(text, quoteChar, false);
    if (memo) {
      if (quoteChar === "'") memo.matchSingleEven = evenTable;
      else memo.matchDoubleEven = evenTable;
    }
  }
  if (evenTable[openPos] !== -1) return evenTable[openPos];
  let oddTable = quoteChar === "'" ? memo?.matchSingleOdd : memo?.matchDoubleOdd;
  if (!oddTable) {
    oddTable = buildMatchingBracketTable(text, quoteChar, true);
    if (memo) {
      if (quoteChar === "'") memo.matchSingleOdd = oddTable;
      else memo.matchDoubleOdd = oddTable;
    }
  }
  return oddTable[openPos];
}

function isValidJsonArrayTail(
  text: string,
  commaPos: number,
  quoteChar: string,
  inOppositeQuoteWrapper: boolean,
  memo?: JsonArrayTailMemo,
): boolean {
  const keyBits = (quoteChar === "'" ? 2 : 0) | (inOppositeQuoteWrapper ? 1 : 0);
  const startKey = commaPos * 4 + keyBits;
  if (memo?.validCommas.has(startKey)) return true;
  if (memo?.invalidCommas.has(startKey)) return false;
  const visitedKeys: number[] = [];
  let p = commaPos;
  let result = false;
  while (p < text.length && text[p] === ",") {
    const key = p * 4 + keyBits;
    if (memo?.validCommas.has(key)) {
      result = true;
      break;
    }
    if (memo?.invalidCommas.has(key)) {
      result = false;
      break;
    }
    visitedKeys.push(key);
    p++;
    while (p < text.length && (text[p] === " " || text[p] === "\t")) p++;
    if (p >= text.length) break;
    const ch = text[p];
    if (ch === quoteChar) {
      p++;
      let esc = false;
      let closed = false;
      while (p < text.length) {
        const c = text[p];
        if (c === "\r" || c === "\n") break;
        if (esc) {
          esc = false;
          p++;
          continue;
        }
        if (c === "\\") {
          esc = true;
          p++;
          continue;
        }
        if (c === quoteChar) {
          closed = true;
          p++;
          break;
        }
        p++;
      }
      if (!closed) break;
    } else if (ch === "[" || ch === "{") {
      const closePos = lookupMatchingBracket(text, p, quoteChar, memo);
      if (closePos === -1) break;
      p = closePos + 1;
    } else if (ch === "-" || (ch >= "0" && ch <= "9")) {
      while (p < text.length && /[0-9eE.+_-]/.test(text[p])) p++;
    } else if (text.startsWith("true", p)) {
      p += 4;
    } else if (text.startsWith("false", p)) {
      p += 5;
    } else if (text.startsWith("null", p)) {
      p += 4;
    } else {
      break;
    }
    while (p < text.length && (text[p] === " " || text[p] === "\t")) p++;
    if (p >= text.length) break;
    if (text[p] === "]") {
      result = isValidJsonCloseAfterBracket(text, p, quoteChar, inOppositeQuoteWrapper, memo);
      break;
    }
  }
  if (memo) {
    const targetSet = result ? memo.validCommas : memo.invalidCommas;
    for (const vKey of visitedKeys) targetSet.add(vKey);
  }
  return result;
}

// Determines whether a raw `"` or `'` at `quotePos` closes an enclosing string vs starts an unescaped inner quote
// inside quoted plaintext (e.g. `"Cookie: prefs=[ {"a":" "} ]; sid=S"`, `"Cookie: prefs=[",","b"]; sid=S"`, `'Authorization: {\n host: '::1'\n}'`).
function isClosingEnclosingQuote(
  text: string,
  quotePos: number,
  sawRawInnerQuote: boolean,
  inOppositeQuoteWrapper = false,
  jsonTailMemo?: JsonArrayTailMemo,
  enclosingInCallParen = false,
): boolean {
  const quoteChar = text[quotePos];
  let k = quotePos + 1;
  while (k < text.length && (text[k] === " " || text[k] === "\t")) k++;
  if (k >= text.length) return true;
  const next = text[k];
  if (next === "\r" || next === "\n") return true;
  // Once unescaped inner quotes have been observed inside this string, it is quoted plaintext rather than JSON;
  // only EOL/EOF terminates the outer string.
  if (sawRawInnerQuote) return false;
  if (next === ",") {
    let afterComma = k + 1;
    while (afterComma < text.length && (text[afterComma] === " " || text[afterComma] === "\t")) afterComma++;
    if (afterComma < text.length && text[afterComma] === quoteChar) {
      let m = afterComma + 1;
      while (m < text.length && (text[m] === " " || text[m] === "\t")) m++;
      // Verify the full JSON array tail (memoized for strict O(n)) whenever element 2 starts with punctuation
      // (`["Cookie:",", "]`, `["Cookie: a=b","; ok"]`, vs plaintext `[",",",",","]; sid=S`).
      if (m < text.length && ",}]):;".includes(text[m])) {
        if (isValidJsonArrayTail(text, k, quoteChar, inOppositeQuoteWrapper, jsonTailMemo)) {
          return true;
        }
        if (text[m] === ";") {
          return false;
        }
      }
      let prev = quotePos - 1;
      while (prev >= 0 && (text[prev] === " " || text[prev] === "\t")) prev--;
      const precededByOpener =
        prev >= 0 &&
        (text[prev] === "[" ||
          text[prev] === "(" ||
          text[prev] === "{" ||
          text[prev] === "=" ||
          text[prev] === ":" ||
          text[prev] === ",");
      if (
        precededByOpener &&
        (m >= text.length ||
          text[m] === "," ||
          text[m] === "}" ||
          text[m] === "]" ||
          text[m] === ")" ||
          text[m] === "\r" ||
          text[m] === "\n")
      ) {
        return false;
      }
      return true;
    }
    if (
      afterComma >= text.length ||
      text[afterComma] === "\r" ||
      text[afterComma] === "\n" ||
      isValidJsonArrayTail(text, k, quoteChar, inOppositeQuoteWrapper, jsonTailMemo)
    ) {
      return true;
    }
    // Reject comma-prefixed quoted credentials like `token=",first SECOND""` or `password=[",first SECOND"]"`
    // where `"` opens a value rather than closing an enclosing JSON string or array element.
    let prev = quotePos - 1;
    while (prev >= 0 && (text[prev] === " " || text[prev] === "\t")) prev--;
    if (
      prev >= 0 &&
      (text[prev] === "=" || text[prev] === ":" || text[prev] === "[" || text[prev] === "," || text[prev] === "{") &&
      getNextQuoteOnLine(text, quotePos, quoteChar, jsonTailMemo) !== -1
    ) {
      return false;
    }
    return true;
  }
  if (next === ":") {
    // `"::1"`, a value quote preceded by `:`/`=`/`[`, or an unquoted token running directly into `quoteChar`
    // (e.g. `host: '::1'`, `port: ':8080'`, `foo=["x",":8080 test"]`) is an opening inner quote, not an object key.
    if (k + 1 < text.length && text[k + 1] === ":") return false;
    let p = quotePos - 1;
    while (p >= 0 && (text[p] === " " || text[p] === "\t")) p--;
    if (p >= 0 && (text[p] === ":" || text[p] === "=" || text[p] === "[")) return false;
    let firstAfterColon = k + 1;
    while (firstAfterColon < text.length && (text[firstAfterColon] === " " || text[firstAfterColon] === "\t")) {
      firstAfterColon++;
    }
    if (firstAfterColon < text.length && text[firstAfterColon] !== quoteChar) {
      let n = firstAfterColon;
      while (n < text.length && !/[,}\]):;\r\n]/.test(text[n]) && text[n] !== quoteChar) n++;
      if (n > firstAfterColon && n < text.length && text[n] === quoteChar) return false;
    }
    return true;
  }
  if (next === ")") {
    if (k === quotePos + 1 && k + 1 < text.length && !/[\s,;.\r\n)}\]]/.test(text[k + 1])) {
      return false;
    }
    let prev = quotePos - 1;
    while (prev >= 0 && (text[prev] === " " || text[prev] === "\t")) prev--;
    if (prev >= 0) {
      const prevCh = text[prev];
      const isContainerOpener = prevCh === "[" || prevCh === "," || prevCh === "{";
      const isKvAssign = prevCh === "=" || prevCh === ":";
      if (
        (isContainerOpener || (isKvAssign && !enclosingInCallParen)) &&
        getNextQuoteOnLine(text, quotePos, quoteChar, jsonTailMemo) !== -1
      ) {
        return false;
      }
    }
    return true;
  }
  if (next === "{" && k > quotePos + 1 && isJsonObjectLiteralStart(text, k, false)) return true;
  if (next === "]" || next === "}") {
    return isValidJsonCloseAfterBracket(text, k, quoteChar, inOppositeQuoteWrapper, jsonTailMemo);
  }
  return false;
}

// Linear O(n) scanner for single- or multi-escaped quoted values (`\"...\"`, `\\\"...\\\"`, etc.).
// At nesting level L (bsCount = 2^L - 1), closing quotes have run % (2 * (bsCount + 1)) === bsCount
// (accounting for any preceding escaped backslashes), while inner escaped quotes have run % mod === 2*bsCount + 1.
function scanMultiEscapedQuotedValue(
  text: string,
  start: number,
  bsCount: number,
  stopOnRawDouble: boolean,
  stopOnSingleEscDouble: boolean,
): number {
  const mod = 2 * (bsCount + 1);
  let pos = start + bsCount + 1;
  while (pos < text.length) {
    const ch = text[pos];
    if (ch === "\r" || ch === "\n") break;
    if (ch === '"') {
      if (stopOnRawDouble) break;
      pos++;
      continue;
    }
    if (ch === "\\") {
      let run = 0;
      while (pos + run < text.length && text[pos + run] === "\\") run++;
      if (pos + run < text.length && text[pos + run] === '"') {
        if (stopOnSingleEscDouble && run === 1) {
          break;
        }
        if (run % 2 === 0) {
          if (stopOnRawDouble) return pos + run;
          pos += run + 1;
          continue;
        }
        if (run % mod === bsCount) {
          return pos + run + 1;
        }
        pos += run + 1;
        continue;
      }
      pos += run;
      continue;
    }
    pos++;
  }
  return pos;
}

// Single-pass O(n) quote-context-aware header value scanner for Cookie / Set-Cookie / Authorization / API-key headers.
// Tracks enclosing JSON string quotes (`"`, `\"`, `'`) incrementally so header redaction never crosses JSON boundaries,
// handles quoted punctuation inside cookies (`prefs="]]"`, `prefs=[{"a":"]]"}]`), braced API keys (`abc{foo}SECRET`),
// JSON/JS-object auth values (`x-api-key: { "key": "S" }`, `Authorization: {user:"bob", sig:"S"}`), and trailing JSON objects.
function redactHeaderValuesInText(text: string): string {
  HEADER_PREFIX_RE.lastIndex = 0;
  let out = "";
  let cursor = 0;
  const quoteCtx = createQuoteContextTracker(text);
  const jsonTailMemo = createJsonArrayTailMemo();

  let match = HEADER_PREFIX_RE.exec(text);
  while (match !== null) {
    const isCookie = match[1] !== undefined;
    const valStart = HEADER_PREFIX_RE.lastIndex;
    if (valStart >= text.length) break;

    const rawEnclosing = quoteCtx.advanceTo(match.index);
    const inOppositeQuoteWrapper = rawEnclosing === "single" && quoteCtx.isInInnerDoubleQuote();
    const enclosing: EnclosingQuoteContext = inOppositeQuoteWrapper ? "plain" : rawEnclosing;
    const enclosingInCallParen = quoteCtx.isInCallParen();
    let pos = valStart;
    let stoppedBeforeTrailingObj = false;

    if (enclosing === "escaped") {
      let esc = false;
      let vQuote = false;
      let objDepth = 0;
      let objIsJson = false;
      while (pos < text.length) {
        const raw = text[pos];
        if (raw === '"') break;
        if (raw === "\r" || raw === "\n") {
          if (objDepth === 0) break;
          vQuote = false;
          esc = false;
          pos++;
          continue;
        }
        let decoded: string;
        let nextPos: number;
        if (raw === "\\" && pos + 1 < text.length) {
          decoded = text[pos + 1];
          nextPos = pos + 2;
        } else {
          decoded = raw;
          nextPos = pos + 1;
        }
        if (esc) {
          esc = false;
          if (decoded === '"') {
            vQuote = !vQuote;
          }
          pos = nextPos;
          continue;
        }
        if (decoded === "\\") {
          esc = true;
          pos = nextPos;
          continue;
        }
        if (decoded === '"') {
          break;
        }
        if (!vQuote) {
          if (decoded === "{" && pos === valStart) {
            objDepth = 1;
            objIsJson = isJsonObjectLiteralStart(text, pos, true);
          } else if (objDepth > 0) {
            if (decoded === "{") objDepth++;
            else if (decoded === "}") {
              objDepth--;
              if (objDepth === 0 && !isCookie && objIsJson) {
                pos = nextPos;
                if (pos >= text.length || /[\s;,\r\n"\\]/.test(text[pos])) {
                  break;
                }
                continue;
              }
            }
          } else {
            if (!isCookie) {
              if (decoded === ";") break;
              if (decoded === ",") {
                const afterEq = findDigestParamAfterEquals(text, nextPos);
                if (afterEq === -1) break;
                pos = afterEq;
                continue;
              }
            }
            if (decoded === "{" && isTrailingJsonObjectStart(text, pos, valStart, isCookie, true)) {
              stoppedBeforeTrailingObj = true;
              break;
            }
          }
        }
        pos = nextPos;
      }
    } else if (enclosing === "plain") {
      let vQuote: "" | 'raw"' | 'esc"' | "'" = "";
      let sawRawInnerQuote = false;
      let objDepth = 0;
      let objIsJson = false;
      while (pos < text.length) {
        const ch = text[pos];
        if (ch === "\r" || ch === "\n") {
          if (objDepth === 0) break;
          vQuote = "";
          pos++;
          continue;
        }
        if (ch === "\\") {
          if (pos + 1 < text.length) {
            if (text[pos + 1] === '"') {
              if (vQuote === 'esc"') vQuote = "";
              else if (vQuote === "") vQuote = 'esc"';
            }
            pos += 2;
            continue;
          }
          pos++;
          continue;
        }
        if (ch === '"') {
          if (vQuote === 'raw"') {
            vQuote = "";
            pos++;
            continue;
          }
          if (
            isClosingEnclosingQuote(
              text,
              pos,
              sawRawInnerQuote,
              inOppositeQuoteWrapper,
              jsonTailMemo,
              enclosingInCallParen,
            )
          ) {
            break;
          }
          if (vQuote === "") {
            vQuote = 'raw"';
            sawRawInnerQuote = true;
          }
          pos++;
          continue;
        }
        if (vQuote !== "") {
          if (vQuote === "'" && ch === "'") vQuote = "";
          pos++;
          continue;
        }
        if (ch === "'" && (pos === valStart || /[\s=\[{:,]/.test(text[pos - 1]))) {
          vQuote = "'";
          pos++;
          continue;
        }
        if (ch === "{" && pos === valStart) {
          objDepth = 1;
          objIsJson = isJsonObjectLiteralStart(text, pos, false);
          pos++;
          continue;
        }
        if (objDepth > 0) {
          if (ch === "{") objDepth++;
          else if (ch === "}") {
            objDepth--;
            if (objDepth === 0 && !isCookie && objIsJson) {
              pos++;
              if (pos >= text.length || /[\s;,\r\n"]/.test(text[pos])) {
                break;
              }
              continue;
            }
          }
          pos++;
          continue;
        }
        if (!isCookie) {
          if (ch === ";") break;
          if (ch === ",") {
            const afterEq = findDigestParamAfterEquals(text, pos + 1);
            if (afterEq === -1) break;
            pos = afterEq;
            continue;
          }
        }
        if (ch === "{" && isTrailingJsonObjectStart(text, pos, valStart, isCookie, false)) {
          stoppedBeforeTrailingObj = true;
          break;
        }
        pos++;
      }
    } else if (enclosing === "single") {
      let vQuote: "" | '"' | "raw'" = "";
      let sawRawInnerQuote = false;
      let vEsc = false;
      let objDepth = 0;
      let objIsJson = false;
      while (pos < text.length) {
        const ch = text[pos];
        if (ch === "\r" || ch === "\n") {
          if (objDepth === 0) break;
          vQuote = "";
          vEsc = false;
          pos++;
          continue;
        }
        if (vEsc) {
          vEsc = false;
          pos++;
          continue;
        }
        if (ch === "\\") {
          if (vQuote === "" && (pos === valStart || /[\s=\[{:,]/.test(text[pos - 1]))) {
            let run = 0;
            while (pos + run < text.length && text[pos + run] === "\\") run++;
            if (run % 2 === 1 && pos + run < text.length && text[pos + run] === '"') {
              pos = scanMultiEscapedQuotedValue(text, pos, run, false, false);
              continue;
            }
          }
          vEsc = true;
          pos++;
          continue;
        }
        if (ch === "'") {
          if (vQuote === "raw'") {
            vQuote = "";
            pos++;
            continue;
          }
          if (vQuote === "") {
            if (
              isClosingEnclosingQuote(
                text,
                pos,
                sawRawInnerQuote,
                inOppositeQuoteWrapper,
                jsonTailMemo,
                enclosingInCallParen,
              )
            ) {
              break;
            }
            vQuote = "raw'";
            sawRawInnerQuote = true;
          }
          pos++;
          continue;
        }
        if (vQuote !== "") {
          if (vQuote === '"' && ch === '"') vQuote = "";
          pos++;
          continue;
        }
        if (ch === '"' && (pos === valStart || /[\s=\[{:,]/.test(text[pos - 1]))) {
          vQuote = '"';
          pos++;
          continue;
        }
        if (ch === "{" && pos === valStart) {
          objDepth = 1;
          objIsJson = isJsonObjectLiteralStart(text, pos, false);
          pos++;
          continue;
        }
        if (objDepth > 0) {
          if (ch === "{") objDepth++;
          else if (ch === "}") {
            objDepth--;
            if (objDepth === 0 && !isCookie && objIsJson) {
              pos++;
              if (pos >= text.length || /[\s;,\r\n']/.test(text[pos])) {
                break;
              }
              continue;
            }
          }
          pos++;
          continue;
        }
        if (!isCookie) {
          if (ch === ";") break;
          if (ch === ",") {
            const afterEq = findDigestParamAfterEquals(text, pos + 1);
            if (afterEq === -1) break;
            pos = afterEq;
            continue;
          }
        }
        if (ch === "{" && isTrailingJsonObjectStart(text, pos, valStart, isCookie, false)) {
          stoppedBeforeTrailingObj = true;
          break;
        }
        pos++;
      }
    } else {
      let vQuote: "" | '"' | 'esc"' | "'" = "";
      let vEsc = false;
      if (pos < text.length && text[pos] === "{") {
        const startsJsonObj = isJsonObjectLiteralStart(text, pos, false);
        pos = scanBalancedHeaderBraces(text, pos);
        if (startsJsonObj && !isCookie && (pos >= text.length || /[\s;,\r\n]/.test(text[pos]))) {
          // Entire auth header value is a standalone JSON object (e.g. `x-api-key: { "key": "S" }`).
          out += `${text.slice(cursor, valStart)}[REDACTED]`;
          cursor = pos;
          quoteCtx.skipTo(pos);
          HEADER_PREFIX_RE.lastIndex = pos;
          match = HEADER_PREFIX_RE.exec(text);
          continue;
        }
      }
      while (pos < text.length) {
        const ch = text[pos];
        if (ch === "\r" || ch === "\n") break;
        if (vQuote === 'esc"') {
          if (ch === "\\" && pos + 1 < text.length) {
            if (text[pos + 1] === '"') {
              vQuote = "";
            }
            pos += 2;
            continue;
          }
          pos++;
          continue;
        }
        if (vQuote !== "") {
          if (vEsc) {
            vEsc = false;
          } else if (ch === "\\") {
            vEsc = true;
          } else if (ch === vQuote) {
            vQuote = "";
          }
          pos++;
          continue;
        }
        if (
          ch === "\\" &&
          pos + 1 < text.length &&
          text[pos + 1] === '"' &&
          (pos === valStart || /[\s=\[{:,]/.test(text[pos - 1]))
        ) {
          vQuote = 'esc"';
          pos += 2;
          continue;
        }
        if ((ch === '"' || ch === "'") && (pos === valStart || /[\s=\[{:,]/.test(text[pos - 1]))) {
          vQuote = ch;
          vEsc = false;
          pos++;
          continue;
        }
        if (!isCookie) {
          if (ch === ";") break;
          if (ch === ",") {
            const afterEq = findDigestParamAfterEquals(text, pos + 1);
            if (afterEq === -1) break;
            pos = afterEq;
            continue;
          }
        }
        if (ch === "{" && isTrailingJsonObjectStart(text, pos, valStart, isCookie, false)) {
          stoppedBeforeTrailingObj = true;
          break;
        }
        pos++;
      }
    }

    if (stoppedBeforeTrailingObj) {
      while (pos > valStart && (text[pos - 1] === " " || text[pos - 1] === "\t")) pos--;
    }

    if (pos > valStart) {
      out += `${text.slice(cursor, valStart)}[REDACTED]`;
      cursor = pos;
      quoteCtx.skipTo(pos);
      HEADER_PREFIX_RE.lastIndex = pos;
    } else {
      quoteCtx.skipTo(valStart);
    }
    match = HEADER_PREFIX_RE.exec(text);
  }
  return cursor === 0 ? text : `${out}${text.slice(cursor)}`;
}

const KV_EQ_SENSITIVE_KEY_RE =
  /^(?:token|password|passwd|secret|api[_-]?key|authorization|cookie|credential|session|private[_-]?key|jwt|sym[-_]?key)$/i;
const KV_COLON_SENSITIVE_KEY_RE =
  /^(?:(?:access|refresh|id|auth|csrf|bearer)[_-]?token|api[-_]?key|client[_-]?secret|private[_-]?key|password|passwd|secret|credential|jwt|sym[-_]?key)$/i;

function buildMultilineJsonBracketTable(text: string, startInStr: boolean): Int32Array {
  const table = new Int32Array(text.length);
  table.fill(-1);
  const stack: number[] = [];
  let inStr = startInStr;
  let esc = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\r" || c === "\n") {
      // Preserve opposite string parity (`even` vs `odd`) across newlines while resetting backslash escapes so
      // multiline JSON containers opened in either parity (`"password='x; ctx=[\n 1,2\n]"`) always match in O(n).
      esc = false;
      continue;
    }
    if (esc) {
      esc = false;
      continue;
    }
    if (c === "\\") {
      esc = true;
      continue;
    }
    if (inStr) {
      if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') {
      inStr = true;
    } else if (c === "[" || c === "{") {
      stack.push(i);
    } else if (c === "]" || c === "}") {
      if (stack.length > 0) {
        const openIdx = stack.pop() as number;
        const openCh = text[openIdx];
        if ((openCh === "[" && c === "]") || (openCh === "{" && c === "}")) {
          table[openIdx] = i;
        } else {
          stack.length = 0;
        }
      }
    }
  }
  return table;
}

function lookupMultilineJsonBracket(text: string, openPos: number, memo?: JsonArrayTailMemo): number {
  let evenTable = memo?.matchJsonBracketEven;
  if (!evenTable) {
    evenTable = buildMultilineJsonBracketTable(text, false);
    if (memo) memo.matchJsonBracketEven = evenTable;
  }
  if (evenTable[openPos] !== -1) return evenTable[openPos];
  let oddTable = memo?.matchJsonBracketOdd;
  if (!oddTable) {
    oddTable = buildMultilineJsonBracketTable(text, true);
    if (memo) memo.matchJsonBracketOdd = oddTable;
  }
  return oddTable[openPos];
}

// Validates that `text` at `startPos` is an actual parseable JSON array or object (including empty `{}` and multiline
// arrays like `[\n 1,2\n]`), rejecting invalid bracketed secrets like `[123SECRET_F]`, `[-SECRET_F]`, `[trueSECRET_F]`,
// `[[SECRET_F]]`, `["bad" SECRET_F]`, and `{"a":SECRET_H}` in strictly O(n) via lazy even/odd multiline bracket tables.
// Returns 0 (invalid), 1 (valid without raw `"`), or 2 (valid containing raw `"`).
function getJsonContainerStateAt(text: string, startPos: number, memo?: JsonArrayTailMemo): 0 | 1 | 2 {
  if (startPos >= text.length) return 0;
  const openCh = text[startPos];
  if (openCh !== "[" && openCh !== "{") return 0;
  if (memo?.validJsonContainers?.has(startPos)) {
    return memo.validJsonContainers.get(startPos) as 0 | 1 | 2;
  }
  let k = startPos + 1;
  while (k < text.length && /\s/.test(text[k])) k++;
  if (k >= text.length) return 0;
  const firstInner = text[k];
  const plausibleStart =
    openCh === "{"
      ? firstInner === "}" || firstInner === '"'
      : firstInner === "]" ||
        firstInner === '"' ||
        firstInner === "[" ||
        firstInner === "{" ||
        firstInner === "-" ||
        (firstInner >= "0" && firstInner <= "9") ||
        text.startsWith("true", k) ||
        text.startsWith("false", k) ||
        text.startsWith("null", k);
  let state: 0 | 1 | 2 = 0;
  if (plausibleStart) {
    const closePos = lookupMultilineJsonBracket(text, startPos, memo);
    if (closePos !== -1) {
      const slice = text.slice(startPos, closePos + 1);
      try {
        JSON.parse(slice);
        state = slice.includes('"') ? 2 : 1;
      } catch {
        state = 0;
      }
    }
  }
  if (memo) {
    if (!memo.validJsonContainers) memo.validJsonContainers = new Map();
    memo.validJsonContainers.set(startPos, state);
  }
  return state;
}

function isValidJsonContainerAt(text: string, startPos: number, memo?: JsonArrayTailMemo): boolean {
  return getJsonContainerStateAt(text, startPos, memo) > 0;
}

// Linear O(k) backward check for a trailing assignment (` <key> =` / `(<key>=` / `<key>:`) immediately
// before `quotePos` inside `[valStart + 1, quotePos)`. Requires a valid value start after `quotePos`
// (allowing leading space, `:`, or `;` only for keys that KV_SECRET_PREFIX_RE will redact with that separator),
// and requires either a matching sensitive key or a valid parseable JSON container so non-sensitive inner quotes
// (`user="bob" SECRET_W`, `note:"SECRET_P tail; RPC = '["ok"]'`, `(y='SECRET')`) never leak.
function findTrailingAssignmentBeforeQuote(
  text: string,
  valStart: number,
  quotePos: number,
  isOppositeQuote = false,
  jsonTailMemo?: JsonArrayTailMemo,
  placeholderMarker?: string,
): number {
  const quoteChar = text[quotePos];
  if (quotePos + 1 >= text.length) return -1;
  const afterQuote = text[quotePos + 1];
  if (afterQuote === quoteChar || /[,}\])\r\n]/.test(afterQuote)) return -1;
  const afterIsHorizontalWs = afterQuote === " " || afterQuote === "\t";
  if (!afterIsHorizontalWs && /\s/.test(afterQuote)) return -1;
  let k = quotePos - 1;
  while (k > valStart && (text[k] === " " || text[k] === "\t")) k--;
  if (k <= valStart || (text[k] !== "=" && text[k] !== ":")) return -1;
  const sep = text[k];
  k--;
  // Reject double `==` / `::` (e.g. Base64 padding `==`)
  if (k > valStart && (text[k] === "=" || text[k] === ":")) return -1;
  while (k > valStart && (text[k] === " " || text[k] === "\t")) k--;
  const wordEnd = k + 1;
  while (k > valStart && /[a-zA-Z0-9._-]/.test(text[k])) k--;
  const wordStart = k + 1;
  if (wordStart >= wordEnd || !/[a-zA-Z_]/.test(text[wordStart])) return -1;
  if (k <= valStart) return -1;
  const delim = text[k];
  const isWsDelim = delim === " " || delim === "\t";
  const isStructDelim = delim === "(" || delim === "[" || delim === "{" || delim === "," || delim === ";";
  if (!isWsDelim && !isStructDelim) return -1;
  const word = text.slice(wordStart, wordEnd);
  const wordIsSensitive = sep === "=" ? KV_EQ_SENSITIVE_KEY_RE.test(word) : KV_COLON_SENSITIVE_KEY_RE.test(word);
  if ((afterQuote === ":" || afterQuote === ";" || /[.!?'"]/.test(afterQuote)) && !wordIsSensitive) {
    return -1;
  }
  // If the value after `quotePos` begins with a space, only treat it as a trailing assignment when the key is sensitive
  // (e.g. `token=" SENTINEL"`), avoiding false splits on Base64-padded prose like `YmFy=" end`.
  if (afterIsHorizontalWs && !wordIsSensitive) {
    return -1;
  }
  const startsJsonContainer =
    (placeholderMarker !== undefined &&
      placeholderMarker.length > 0 &&
      text.startsWith(placeholderMarker, quotePos + 1)) ||
    isValidJsonContainerAt(text, quotePos + 1, jsonTailMemo);
  if (!wordIsSensitive && !startsJsonContainer) {
    if (isOppositeQuote || isStructDelim) return -1;
    // Allow a trailing non-sensitive quoted field (`user="bob"`) only when its closing quote terminates the line;
    // anything followed by more text (`user="bob" SECRET_W"`, `note:"SECRET_P tail; RPC = ...`) must fail closed.
    const closeQ = getNextQuoteOnLine(text, quotePos, quoteChar, jsonTailMemo);
    if (closeQ === -1 || (closeQ + 1 < text.length && text[closeQ + 1] !== "\r" && text[closeQ + 1] !== "\n")) {
      return -1;
    }
  }
  if (isStructDelim) {
    // Preserve the structural delimiter (`(`, `[`, `{`, `,`, `;`) instead of swallowing it.
    return k;
  }
  while (k > valStart && (text[k] === " " || text[k] === "\t")) k--;
  return k === valStart ? valStart : k + 1;
}

// Checks whether `text` at `start` begins with an explicit `<word> = <valid-JSON>` or `<word> : <valid-JSON>`
// assignment (e.g. `RPC = '["ok"]'`, `RPC = [1,2]`, `ctx={}`, `ctx=[\n 1,2\n]`, `ctx={"a":"ok"}`), never matching
// bare punctuation (`;;`, `;)`, `;,`), bare `[`/`{`, invalid bracketed secrets (`[123SECRET_F]`), or plain-prose labels.
function isStartsWithJsonOrQuotedAssignment(
  text: string,
  start: number,
  placeholderMarker?: string,
  jsonTailMemo?: JsonArrayTailMemo,
  requireRawDoubleQuoteInJson = false,
): boolean {
  let k = start;
  while (k < text.length && (text[k] === " " || text[k] === "\t")) k++;
  if (k >= text.length || !/[a-zA-Z_]/.test(text[k])) return false;
  let w = k + 1;
  while (w < text.length && /[a-zA-Z0-9._-]/.test(text[w])) w++;
  let s = w;
  while (s < text.length && (text[s] === " " || text[s] === "\t")) s++;
  if (s >= text.length) return false;
  const sep = text[s];
  if (sep !== "=" && sep !== ":") return false;
  if (s + 1 < text.length && text[s + 1] === sep) return false;
  let v = s + 1;
  while (v < text.length && (text[v] === " " || text[v] === "\t")) v++;
  if (v >= text.length) return false;
  const vc = text[v];
  if (requireRawDoubleQuoteInJson) {
    if (getJsonContainerStateAt(text, v, jsonTailMemo) === 2) return true;
    if (vc === "'") {
      if (
        placeholderMarker !== undefined &&
        placeholderMarker.length > 0 &&
        text.startsWith(placeholderMarker, v + 1)
      ) {
        return true;
      }
      return getJsonContainerStateAt(text, v + 1, jsonTailMemo) === 2;
    }
    return false;
  }
  if (placeholderMarker !== undefined && placeholderMarker.length > 0 && text.startsWith(placeholderMarker, v)) {
    return true;
  }
  if (isValidJsonContainerAt(text, v, jsonTailMemo)) return true;
  if (vc === "'" || vc === '"') {
    if (placeholderMarker !== undefined && placeholderMarker.length > 0 && text.startsWith(placeholderMarker, v + 1)) {
      return true;
    }
    return isValidJsonContainerAt(text, v + 1, jsonTailMemo);
  }
  return false;
}

// Scans a raw-quote recovery value (`"password=" hunter2 S"`, `"password="SENTINEL==""`, `"password='x [token=..."`)
// while stopping before a trailing sensitive KV assignment, an enclosing closing quote, or a `; <label> = <valid JSON>`
// boundary, and consuming non-sensitive inner quoted assignments (`token:":first SECOND"`, `note=" SECRET_S"`,
// `note: [1, "bad" SECRET_F]`, `note: {"a":"SECRET_H",}`) completely so nothing leaks.
function scanRawInnerKvQuote(
  text: string,
  valStart: number,
  quoteChar: '"' | "'",
  placeholderMarker?: string,
  jsonTailMemo?: JsonArrayTailMemo,
  enclosingQuote: "" | '"' | "'" = "",
  inOppositeQuoteWrapper = false,
): number {
  let pos = valStart + 1;
  let esc = false;
  let bracketDepth = 0;
  const consumeInnerQuotedString = (openPos: number, innerQ: '"' | "'"): number => {
    let closeQ = openPos + 1;
    let innerEsc = false;
    while (closeQ < text.length && text[closeQ] !== "\r" && text[closeQ] !== "\n") {
      if (innerEsc) {
        innerEsc = false;
      } else if (text[closeQ] === "\\") {
        innerEsc = true;
      } else if (text[closeQ] === innerQ) {
        return closeQ + 1;
      } else if (
        text[closeQ] === ";" &&
        isStartsWithJsonOrQuotedAssignment(text, closeQ + 1, placeholderMarker, jsonTailMemo)
      ) {
        return closeQ;
      }
      closeQ++;
    }
    return closeQ;
  };
  while (pos < text.length) {
    const ch = text[pos];
    if (ch === "\r" || ch === "\n") break;
    if (esc) {
      esc = false;
      pos++;
      continue;
    }
    if (ch === "\\") {
      esc = true;
      pos++;
      continue;
    }
    if (ch === "[" || ch === "{") {
      bracketDepth++;
      pos++;
      continue;
    }
    if (ch === "]" || ch === "}") {
      if (bracketDepth > 0) bracketDepth--;
      pos++;
      continue;
    }
    if (ch === quoteChar) {
      const cutPos = findTrailingAssignmentBeforeQuote(text, valStart, pos, false, jsonTailMemo, placeholderMarker);
      if (cutPos !== -1) {
        return cutPos;
      }
      // Recognize an opening same-quote string inside an invalid bracketed container (`[1, "bad" SECRET_F2]`,
      // `{"a":"SECRET_H",}`) or after a non-sensitive nested assignment (`failed token:":first SECOND"`,
      // `note=" SECRET_S tail"`, `note:"SECRET_P tail`), while never mistaking Base64 padding at the start of our
      // value (`'YWJjZGU='; token=...`) or closing punctuation before valid JSON (`YWJjZGU="; RPC = '["ok"]'`) for
      // an inner opening quote.
      let prevNonWs = pos - 1;
      while (prevNonWs > valStart && (text[prevNonWs] === " " || text[prevNonWs] === "\t")) prevNonWs--;
      if (prevNonWs > valStart && pos + 1 < text.length && text[pos + 1] !== "\r" && text[pos + 1] !== "\n") {
        const prevCh = text[prevNonWs];
        let isInnerOpeningQuote = false;
        let continueAfterInnerClose = false;
        if (
          bracketDepth > 0 &&
          (prevCh === "[" || prevCh === "{" || prevCh === "," || prevCh === ":") &&
          !isClosingEnclosingQuote(text, pos, false, inOppositeQuoteWrapper, jsonTailMemo)
        ) {
          isInnerOpeningQuote = true;
          continueAfterInnerClose = true;
        } else if (text[pos + 1] !== quoteChar && (prevCh === ":" || prevCh === "=")) {
          const closesBeforeJson =
            prevCh === "=" &&
            ((text[pos + 1] === ";" &&
              isStartsWithJsonOrQuotedAssignment(text, pos + 2, placeholderMarker, jsonTailMemo)) ||
              ((text[pos + 1] === " " || text[pos + 1] === "\t") &&
                isStartsWithJsonOrQuotedAssignment(text, pos + 1, placeholderMarker, jsonTailMemo)));
          if (!closesBeforeJson) {
            // Require a word preceded by whitespace/delimiter (not the first token right after `valStart`, which
            // could be Base64 padding like `'YWJjZGU='; token='first SECOND'`).
            let wEnd = prevNonWs - 1;
            while (wEnd > valStart && (text[wEnd] === " " || text[wEnd] === "\t")) wEnd--;
            let wStart = wEnd;
            while (wStart > valStart && /[a-zA-Z0-9._-]/.test(text[wStart])) wStart--;
            if (
              wStart > valStart &&
              wStart < wEnd + 1 &&
              /[a-zA-Z_]/.test(text[wStart + 1]) &&
              (text[wStart] === " " ||
                text[wStart] === "\t" ||
                text[wStart] === "(" ||
                text[wStart] === "[" ||
                text[wStart] === "{" ||
                text[wStart] === "," ||
                text[wStart] === ";")
            ) {
              isInnerOpeningQuote = true;
            }
          }
        }
        if (isInnerOpeningQuote) {
          const innerEnd = consumeInnerQuotedString(pos, quoteChar);
          const closedWithQuote = innerEnd > pos + 1 && text[innerEnd - 1] === quoteChar;
          if (!closedWithQuote) {
            // Unclosed inner quote (`token:":first SECOND`, `note:"SECRET_P tail`, or stopped before `; RPC = ...`)
            return innerEnd;
          }
          if (continueAfterInnerClose) {
            pos = innerEnd;
            continue;
          }
          if (
            innerEnd >= text.length ||
            text[innerEnd] === "\r" ||
            text[innerEnd] === "\n" ||
            isStartsWithJsonOrQuotedAssignment(text, innerEnd, placeholderMarker, jsonTailMemo) ||
            ((text[innerEnd] === ";" || text[innerEnd] === ",") &&
              isStartsWithJsonOrQuotedAssignment(text, innerEnd + 1, placeholderMarker, jsonTailMemo))
          ) {
            return innerEnd;
          }
          // More raw text follows the closed inner quote (e.g. `user="bob" SECRET_W"`) — keep scanning.
          pos = innerEnd;
          continue;
        }
      }
      return pos + 1;
    }
    if (ch === '"' || ch === "'") {
      const cutPos = findTrailingAssignmentBeforeQuote(text, valStart, pos, true, jsonTailMemo, placeholderMarker);
      if (cutPos !== -1) {
        return cutPos;
      }
      if (bracketDepth > 0 && !isClosingEnclosingQuote(text, pos, false, inOppositeQuoteWrapper, jsonTailMemo)) {
        let prevNonWs = pos - 1;
        while (prevNonWs > valStart && (text[prevNonWs] === " " || text[prevNonWs] === "\t")) prevNonWs--;
        const prevCh = prevNonWs > valStart ? text[prevNonWs] : "";
        if (prevCh === "[" || prevCh === "{" || prevCh === "," || prevCh === ":") {
          const innerEnd = consumeInnerQuotedString(pos, ch);
          const closedWithQuote = innerEnd > pos + 1 && text[innerEnd - 1] === ch;
          if (!closedWithQuote) return innerEnd;
          pos = innerEnd;
          continue;
        }
      }
      if (
        enclosingQuote !== "" &&
        ch === enclosingQuote &&
        isClosingEnclosingQuote(text, pos, false, inOppositeQuoteWrapper, jsonTailMemo)
      ) {
        return pos;
      }
    }
    if (ch === ";" && isStartsWithJsonOrQuotedAssignment(text, pos + 1, placeholderMarker, jsonTailMemo)) {
      return pos;
    }
    pos++;
  }
  return pos;
}

function scanBalancedKvContainer(
  text: string,
  start: number,
  openCh: "[" | "{",
  closeCh: "]" | "}",
  stopChar: "" | '"' | "'",
  inOppositeQuoteWrapper: boolean,
  jsonTailMemo?: JsonArrayTailMemo,
  enclosingInCallParen = false,
): number {
  let depth = 0;
  let inStr: "" | '"' | 'esc"' | "'" = "";
  let esc = false;
  let pos = start;
  const matchedClose = lookupMultilineJsonBracket(text, start, jsonTailMemo);
  while (pos < text.length) {
    const ch = text[pos];
    if ((ch === "\r" || ch === "\n") && matchedClose === -1) {
      break;
    }
    if (
      stopChar !== "" &&
      ch === stopChar &&
      inStr !== stopChar &&
      isClosingEnclosingQuote(text, pos, false, inOppositeQuoteWrapper, jsonTailMemo, enclosingInCallParen)
    ) {
      return pos;
    }
    if (inStr === '"' || inStr === "'") {
      if (ch === "\r" || ch === "\n") {
        inStr = "";
        esc = false;
        pos++;
        continue;
      }
      if (esc) {
        esc = false;
      } else if (ch === "\\") {
        esc = true;
      } else if (ch === inStr) {
        inStr = "";
      }
      pos++;
      continue;
    }
    if (inStr === 'esc"') {
      if (ch === "\r" || ch === "\n") {
        inStr = "";
        pos++;
        continue;
      }
      if (ch === "\\" && pos + 1 < text.length) {
        if (text[pos + 1] === '"') {
          inStr = "";
        }
        pos += 2;
        continue;
      }
      pos++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = ch;
      esc = false;
    } else if (ch === "\\" && pos + 1 < text.length && text[pos + 1] === '"') {
      inStr = 'esc"';
      pos += 2;
      continue;
    } else if (ch === openCh) {
      depth++;
    } else if (ch === closeCh) {
      depth--;
      if (depth === 0) return pos + 1;
    }
    pos++;
  }
  return pos;
}

function isStartsWithLabelOrJson(
  text: string,
  start: number,
  placeholderMarker?: string,
  stopChar: "" | '"' | "'" = "",
): boolean {
  let k = start;
  while (k < text.length && (text[k] === " " || text[k] === "\t")) k++;
  if (k >= text.length) return true;
  const ch = text[k];
  if (ch === ";" || ch === "," || ch === "]" || ch === "}" || ch === ")" || ch === "\r" || ch === "\n") return true;
  if (placeholderMarker !== undefined && placeholderMarker.length > 0 && text.startsWith(placeholderMarker, k)) {
    return true;
  }
  if (ch === "[" || (ch === "{" && isJsonObjectLiteralStart(text, k, false))) return true;
  if (/[a-zA-Z_]/.test(ch)) {
    let w = k + 1;
    while (w < text.length && /[a-zA-Z0-9._-]/.test(text[w])) w++;
    let s = w;
    while (s < text.length && (text[s] === " " || text[s] === "\t")) s++;
    if (s < text.length && text[s] === ":" && (s + 1 >= text.length || text[s + 1] !== ":")) {
      return true;
    }
    if (s < text.length && text[s] === "=" && (s + 1 >= text.length || text[s + 1] !== "=")) {
      if (s > w) {
        let v = s + 1;
        while (v < text.length && (text[v] === " " || text[v] === "\t")) v++;
        return v < text.length && text[v] !== "\r" && text[v] !== "\n";
      }
      // For tight `word=`, accept JSON/placeholder values after optional space (`RPC= ["ok"]`), or non-empty
      // unquoted/opposite-quote values, while rejecting same-quote `word="...` so padded Base64 values
      // (`YWJjZGU=""`, `YWJjZGU=".`, `YWJjZGU=": failed"`) never leak.
      if (s + 1 >= text.length) return false;
      const afterEq = text[s + 1];
      if (afterEq === " " || afterEq === "\t") {
        let v = s + 1;
        while (v < text.length && (text[v] === " " || text[v] === "\t")) v++;
        if (v >= text.length) return false;
        if (placeholderMarker !== undefined && placeholderMarker.length > 0 && text.startsWith(placeholderMarker, v)) {
          return true;
        }
        return text[v] === "[" || (text[v] === "{" && isJsonObjectLiteralStart(text, v, false));
      }
      if (/[\s,;}\])\r\n]/.test(afterEq)) return false;
      if (stopChar !== "" && afterEq === stopChar) return false;
      if (afterEq === '"' || afterEq === "'") {
        if (s + 2 >= text.length) return false;
        const afterQ = text[s + 2];
        if (afterQ === afterEq || /[\s,;}\]):.!?\r\n]/.test(afterQ)) return false;
      }
      return true;
    }
  }
  return false;
}

function isWordBeforePosSensitiveKey(text: string, minStart: number, sepPos: number): boolean {
  let k = sepPos - 1;
  while (k >= minStart && (text[k] === " " || text[k] === "\t")) k--;
  const wordEnd = k + 1;
  while (k >= minStart && /[a-zA-Z0-9._-]/.test(text[k])) k--;
  const wordStart = k + 1;
  if (wordStart >= wordEnd || !/[a-zA-Z_]/.test(text[wordStart])) return false;
  return SENSITIVE_STRUCTURED_KEY_RE.test(text.slice(wordStart, wordEnd));
}

// Scans an unquoted KV value tail in O(k) while handling nested `key="value with spaces"` / `key = "value"` / `key : "value"` quotes
// (e.g. `client_secret: password="my pass S"`, `secret: token = "a S"`, `client_secret: password= S`), balanced non-JSON braces,
// protected JSON placeholder boundaries (`placeholderMarker`), and safe backslash handling.
function scanUnquotedKvValue(
  text: string,
  start: number,
  valStart: number,
  stopChar: "" | '"' | "'",
  placeholderMarker?: string,
  inOppositeQuoteWrapper = false,
  jsonTailMemo?: JsonArrayTailMemo,
  outerCloseFlag?: { consumedOuterClosingQuote: boolean },
  enclosingInCallParen = false,
): number {
  let pos = start;
  let braceDepth = 0;
  let innerQuote: "" | '"' | "'" = "";
  let innerEsc = false;
  const isAtPlaceholder = (idx: number): boolean =>
    placeholderMarker !== undefined && placeholderMarker.length > 0 && text.startsWith(placeholderMarker, idx);
  while (pos < text.length) {
    const ch = text[pos];
    if (ch === "\r" || ch === "\n") break;
    if (innerQuote !== "") {
      if (
        stopChar === '"' &&
        ch === '"' &&
        innerQuote === "'" &&
        isClosingEnclosingQuote(text, pos, false, inOppositeQuoteWrapper, jsonTailMemo, enclosingInCallParen)
      ) {
        break;
      }
      if (innerEsc) {
        innerEsc = false;
        pos++;
        continue;
      }
      if (ch === "\\") {
        innerEsc = true;
        pos++;
        continue;
      }
      if (ch === innerQuote) {
        innerQuote = "";
      }
      pos++;
      continue;
    }
    if (stopChar !== "" && ch === stopChar) {
      if (
        pos > valStart &&
        (text[pos - 1] === "=" || text[pos - 1] === ":") &&
        !isClosingEnclosingQuote(text, pos, false, inOppositeQuoteWrapper, jsonTailMemo, enclosingInCallParen) &&
        !(
          !isWordBeforePosSensitiveKey(text, valStart, pos - 1) &&
          isStartsWithLabelOrJson(text, pos + 1, placeholderMarker, stopChar)
        )
      ) {
        const precededBySensitiveKey = isWordBeforePosSensitiveKey(text, valStart, pos - 1);
        const innerEnd = scanRawInnerKvQuote(text, pos, ch, placeholderMarker, jsonTailMemo);
        if (innerEnd > pos) {
          if (outerCloseFlag && !precededBySensitiveKey) {
            outerCloseFlag.consumedOuterClosingQuote = true;
          }
          const stoppedEarly = innerEnd < text.length && text[innerEnd - 1] !== ch;
          pos = innerEnd;
          if (stoppedEarly) {
            break;
          }
          continue;
        }
      }
      break;
    }
    if (ch === "\\") {
      if (pos + 1 < text.length) {
        const next = text[pos + 1];
        if (next === '"' || next === "'" || next === "\\") {
          if (pos > valStart && (text[pos - 1] === "=" || text[pos - 1] === ":")) {
            let run = 0;
            while (pos + run < text.length && text[pos + run] === "\\") run++;
            if (run % 2 === 1 && pos + run < text.length && text[pos + run] === '"') {
              pos = scanMultiEscapedQuotedValue(text, pos, run, stopChar === '"', false);
              continue;
            }
          }
          pos += 2;
          continue;
        }
      }
      pos++;
      continue;
    }
    if ((ch === '"' || ch === "'") && pos > valStart && (text[pos - 1] === "=" || text[pos - 1] === ":")) {
      innerQuote = ch;
      innerEsc = false;
      pos++;
      continue;
    }
    if (ch === " " || ch === "\t") {
      // Allow spaces around `=`/`:` in nested/padded KV values (`password= "a S"`, `token = "a S"`, `client_secret: value= "S"`,
      // `token=abc== S`, `password=hunter2 = S`, `client_secret: password= YWJjZGU= RPC : [1,2]`), stopping cleanly when the next
      // token begins a new label/assignment (`RPC:`, `RPC :`, `foo=bar`) or a protected JSON object placeholder.
      let k = pos;
      while (k < text.length && (text[k] === " " || text[k] === "\t")) k++;
      const prevWasAssign = pos > valStart && (text[pos - 1] === "=" || text[pos - 1] === ":");
      let target = k;
      let hasNestedAssign = prevWasAssign;
      if (!hasNestedAssign && target < text.length && (text[target] === "=" || text[target] === ":")) {
        target++;
        while (target < text.length && (text[target] === " " || text[target] === "\t")) target++;
        hasNestedAssign = true;
      }
      if (hasNestedAssign && target < text.length) {
        const tc = text[target];
        if (tc === '"' || tc === "'") {
          if (stopChar !== "" && tc === stopChar) {
            if (
              isClosingEnclosingQuote(text, target, false, inOppositeQuoteWrapper, jsonTailMemo, enclosingInCallParen)
            ) {
              break;
            }
            const innerEnd = scanRawInnerKvQuote(text, target, tc, placeholderMarker, jsonTailMemo);
            if (innerEnd === target) {
              break;
            }
            pos = innerEnd;
            continue;
          }
          innerQuote = tc;
          innerEsc = false;
          pos = target + 1;
          continue;
        }
        if (tc === "\\") {
          let run = 0;
          while (target + run < text.length && text[target + run] === "\\") run++;
          if (run % 2 === 1 && target + run < text.length && text[target + run] === '"') {
            pos = scanMultiEscapedQuotedValue(text, target, run, stopChar === '"', false);
            continue;
          }
        }
        if (isAtPlaceholder(target) || (tc === "{" && isJsonObjectLiteralStart(text, target, false))) {
          break;
        }
        // Stop before a new label/assignment (`RPC:`, `RPC :`, `foo=bar`, `token= "S"`) while allowing Base64-padded values
        // (`client_secret: password= c2VjcmV0MQ==`, `"client_secret: password= YWJjZGU=" RPC = [1,2]`) and spaced-`=` values
        // (`client_secret: password= hunter2 = SENTINEL`) to be redacted completely.
        if (/[a-zA-Z_]/.test(tc)) {
          let w = target + 1;
          while (w < text.length && /[a-zA-Z0-9._-]/.test(text[w])) w++;
          let s = w;
          while (s < text.length && (text[s] === " " || text[s] === "\t")) s++;
          if (s < text.length && text[s] === ":" && (s + 1 >= text.length || text[s + 1] !== ":")) {
            break;
          }
          if (s < text.length && text[s] === "=" && s + 1 < text.length && text[s + 1] !== "=") {
            const afterEq = text[s + 1];
            const wordIsSensitive = SENSITIVE_STRUCTURED_KEY_RE.test(text.slice(target, w));
            const afterIsClosingEnclosingQuote =
              stopChar !== "" &&
              afterEq === stopChar &&
              (isClosingEnclosingQuote(
                text,
                s + 1,
                false,
                inOppositeQuoteWrapper,
                jsonTailMemo,
                enclosingInCallParen,
              ) ||
                (!wordIsSensitive &&
                  (isStartsWithLabelOrJson(text, s + 2, placeholderMarker, stopChar) ||
                    (s + 2 < text.length && /[\s.!?:;'"]/.test(text[s + 2])))));
            const isTightAssign =
              !afterIsClosingEnclosingQuote &&
              afterEq !== "\r" &&
              afterEq !== "\n" &&
              afterEq !== "&" &&
              afterEq !== ";" &&
              afterEq !== "," &&
              !/\s/.test(afterEq);
            let afterSpacedEq = s + 1;
            while (afterSpacedEq < text.length && (text[afterSpacedEq] === " " || text[afterSpacedEq] === "\t")) {
              afterSpacedEq++;
            }
            const afterSpacedEqIsJsonOrPlaceholder =
              afterSpacedEq < text.length &&
              (isAtPlaceholder(afterSpacedEq) || text[afterSpacedEq] === "[" || text[afterSpacedEq] === "{");
            const prevKeyAwaitingValue = prevWasAssign && isWordBeforePosSensitiveKey(text, valStart, pos - 1);
            // A space BEFORE `=` (`RPC = [1,2]`) is a new assignment unless the preceding sensitive key has not yet
            // consumed its value (`client_secret: password= hunter2 = SENTINEL`).
            const isSpacedAssign = s > w && (!prevKeyAwaitingValue || afterSpacedEqIsJsonOrPlaceholder);
            const isSpacedSensitiveKey = (afterEq === " " || afterEq === "\t") && wordIsSensitive;
            if (isTightAssign || isSpacedAssign || isSpacedSensitiveKey) {
              break;
            }
          }
        }
        if (tc !== "\r" && tc !== "\n" && tc !== "&" && tc !== ";" && tc !== ",") {
          pos = target;
          continue;
        }
      }
      break;
    }
    if (isAtPlaceholder(pos) || ch === "&" || ch === ";" || ch === ",") break;
    if (ch === "{") {
      if (pos > valStart && isJsonObjectLiteralStart(text, pos, false)) break;
      braceDepth++;
    } else if (ch === "}") {
      if (braceDepth === 0) break;
      braceDepth--;
    }
    pos++;
  }
  return pos;
}

// Single-pass O(n) quote-context-aware scanner for key=value and key: value secrets.
// Handles enclosing JSON string boundaries (`RPC: ["password=",null]`), punctuation-prefixed secrets (`password="]]S"`),
// truncated double-escaped JSON (`password=\\\"S\\\"`), nested quoted keys (`secret: token="a S"`),
// braced tokens (`api_key=abc{def}S`, `password={abc}S`), and `[REDACTED]S` tails.
function redactKeyValueSecretsInText(text: string, placeholderMarker?: string): string {
  KV_SECRET_PREFIX_RE.lastIndex = 0;
  let out = "";
  let cursor = 0;
  const quoteCtx = createQuoteContextTracker(text);
  const jsonTailMemo = createJsonArrayTailMemo();

  let match = KV_SECRET_PREFIX_RE.exec(text);
  while (match !== null) {
    const isEq = match[1] !== undefined;
    const key = match[1] ?? match[2];
    const valStart = KV_SECRET_PREFIX_RE.lastIndex;
    if (valStart >= text.length) break;

    const rawEnclosing = quoteCtx.advanceTo(match.index);
    const inOppositeQuoteWrapper = rawEnclosing === "single" && quoteCtx.isInInnerDoubleQuote();
    const enclosing: EnclosingQuoteContext = inOppositeQuoteWrapper ? "plain" : rawEnclosing;
    const enclosingInCallParen = quoteCtx.isInCallParen();
    let pos = valStart;
    const first = text[pos];
    const outerCloseFlag = { consumedOuterClosingQuote: false };

    if (
      first === "\r" ||
      first === "\n" ||
      (placeholderMarker !== undefined && placeholderMarker.length > 0 && text.startsWith(placeholderMarker, pos))
    ) {
      quoteCtx.skipTo(valStart);
      match = KV_SECRET_PREFIX_RE.exec(text);
      continue;
    }

    // Count leading backslashes before a `"` to detect single/multi-escaped opening quotes (`\"`, `\\\"`, ...).
    let bsCount = 0;
    if (first === "\\") {
      while (pos + bsCount < text.length && text[pos + bsCount] === "\\") bsCount++;
    }
    const hasEscapedQuoteAtStart = bsCount > 0 && pos + bsCount < text.length && text[pos + bsCount] === '"';

    if (enclosing === "escaped") {
      if (first === '"') {
        pos = valStart;
      } else if (hasEscapedQuoteAtStart && bsCount === 1) {
        pos = valStart;
      } else if (hasEscapedQuoteAtStart && bsCount % 2 === 1) {
        pos = scanMultiEscapedQuotedValue(text, pos, bsCount, true, true);
      } else if (first === "'") {
        pos++;
        let esc = false;
        while (pos < text.length) {
          const raw = text[pos];
          if (raw === "\r" || raw === "\n" || raw === '"') break;
          let decoded: string;
          let nextPos: number;
          if (raw === "\\" && pos + 1 < text.length) {
            decoded = text[pos + 1];
            nextPos = pos + 2;
          } else {
            decoded = raw;
            nextPos = pos + 1;
          }
          if (esc) {
            esc = false;
            pos = nextPos;
            continue;
          }
          if (decoded === "\\") {
            esc = true;
            pos = nextPos;
            continue;
          }
          if (decoded === '"') break;
          pos = nextPos;
          if (decoded === "'") break;
        }
      } else {
        let braceDepth = 0;
        let bracketDepth = 0;
        let innerQuote = false;
        let prevDecoded = "";
        while (pos < text.length) {
          const raw = text[pos];
          if (raw === "\r" || raw === "\n" || raw === '"') break;
          if (!innerQuote && raw === "\\" && pos > valStart && (prevDecoded === "=" || prevDecoded === ":")) {
            let run = 0;
            while (pos + run < text.length && text[pos + run] === "\\") run++;
            if (run >= 3 && run % 2 === 1 && pos + run < text.length && text[pos + run] === '"') {
              pos = scanMultiEscapedQuotedValue(text, pos, run, true, true);
              prevDecoded = '"';
              continue;
            }
          }
          let decoded: string;
          let nextPos: number;
          if (raw === "\\" && pos + 1 < text.length) {
            decoded = text[pos + 1];
            nextPos = pos + 2;
          } else {
            decoded = raw;
            nextPos = pos + 1;
          }
          if (decoded === '"') break;
          if (decoded === "\\") {
            if (nextPos < text.length) {
              const afterRaw = text[nextPos];
              if (afterRaw === "\\" && nextPos + 1 < text.length) {
                const afterDec = text[nextPos + 1];
                if (afterDec === '"' || afterDec === "'" || afterDec === "\\") {
                  pos = nextPos + 2;
                  prevDecoded = afterDec;
                  continue;
                }
              }
            }
            pos = nextPos;
            prevDecoded = "\\";
            continue;
          }
          if (innerQuote) {
            if (decoded === "'") innerQuote = false;
            pos = nextPos;
            prevDecoded = decoded;
            continue;
          }
          if (decoded === "'" && pos > valStart && (prevDecoded === "=" || prevDecoded === ":")) {
            innerQuote = true;
            pos = nextPos;
            prevDecoded = "'";
            continue;
          }
          if (decoded === "[" && (pos === valStart || bracketDepth > 0)) {
            bracketDepth++;
            pos = nextPos;
            prevDecoded = "[";
            continue;
          }
          if (decoded === "]" && bracketDepth > 0) {
            bracketDepth--;
            pos = nextPos;
            prevDecoded = "]";
            continue;
          }
          if (
            bracketDepth === 0 &&
            (decoded === " " || decoded === "\t" || decoded === "&" || decoded === ";" || decoded === ",")
          ) {
            break;
          }
          if (decoded === "{") {
            if (pos > valStart && bracketDepth === 0 && isJsonObjectLiteralStart(text, pos, true)) break;
            braceDepth++;
          } else if (decoded === "}") {
            if (braceDepth === 0) break;
            braceDepth--;
          }
          pos = nextPos;
          prevDecoded = decoded;
        }
      }
    } else if (enclosing === "plain") {
      if (first === '"') {
        if (isClosingEnclosingQuote(text, pos, false, inOppositeQuoteWrapper, jsonTailMemo, enclosingInCallParen)) {
          pos = valStart;
        } else {
          pos = scanRawInnerKvQuote(text, pos, '"', placeholderMarker, jsonTailMemo);
        }
      } else if (hasEscapedQuoteAtStart && bsCount % 2 === 1) {
        pos = scanMultiEscapedQuotedValue(text, pos, bsCount, true, false);
      } else if (first === "'") {
        pos = scanRawInnerKvQuote(text, pos, "'", placeholderMarker, jsonTailMemo, '"', inOppositeQuoteWrapper);
      } else if (first === "[" || first === "{") {
        pos = scanBalancedKvContainer(
          text,
          pos,
          first,
          first === "[" ? "]" : "}",
          '"',
          inOppositeQuoteWrapper,
          jsonTailMemo,
          enclosingInCallParen,
        );
        if (pos < text.length && text[pos] !== '"' && !/[\s&;,\r\n]/.test(text[pos])) {
          pos = scanUnquotedKvValue(
            text,
            pos,
            valStart,
            '"',
            placeholderMarker,
            inOppositeQuoteWrapper,
            jsonTailMemo,
            outerCloseFlag,
            enclosingInCallParen,
          );
        }
      } else {
        pos = scanUnquotedKvValue(
          text,
          pos,
          valStart,
          '"',
          placeholderMarker,
          inOppositeQuoteWrapper,
          jsonTailMemo,
          outerCloseFlag,
          enclosingInCallParen,
        );
      }
    } else if (enclosing === "single") {
      if (first === "'") {
        if (isClosingEnclosingQuote(text, pos, false, inOppositeQuoteWrapper, jsonTailMemo, enclosingInCallParen)) {
          pos = valStart;
        } else {
          pos = scanRawInnerKvQuote(text, pos, "'", placeholderMarker, jsonTailMemo);
        }
      } else if (first === '"') {
        pos = scanRawInnerKvQuote(text, pos, '"', placeholderMarker, jsonTailMemo, "'", inOppositeQuoteWrapper);
      } else if (hasEscapedQuoteAtStart && bsCount % 2 === 1) {
        pos = scanMultiEscapedQuotedValue(text, pos, bsCount, false, false);
      } else if (first === "[" || first === "{") {
        pos = scanBalancedKvContainer(
          text,
          pos,
          first,
          first === "[" ? "]" : "}",
          "'",
          inOppositeQuoteWrapper,
          jsonTailMemo,
          enclosingInCallParen,
        );
        if (pos < text.length && text[pos] !== "'" && !/[\s&;,\r\n]/.test(text[pos])) {
          pos = scanUnquotedKvValue(
            text,
            pos,
            valStart,
            "'",
            placeholderMarker,
            inOppositeQuoteWrapper,
            jsonTailMemo,
            outerCloseFlag,
            enclosingInCallParen,
          );
        }
      } else {
        pos = scanUnquotedKvValue(
          text,
          pos,
          valStart,
          "'",
          placeholderMarker,
          inOppositeQuoteWrapper,
          jsonTailMemo,
          outerCloseFlag,
          enclosingInCallParen,
        );
      }
    } else if (first === '"' || first === "'") {
      const q = first;
      pos++;
      let esc = false;
      while (pos < text.length) {
        const ch = text[pos];
        if (ch === "\r" || ch === "\n") break;
        if (esc) {
          esc = false;
          pos++;
          continue;
        }
        if (ch === "\\") {
          esc = true;
          pos++;
          continue;
        }
        pos++;
        if (ch === q) break;
      }
    } else if (hasEscapedQuoteAtStart && bsCount % 2 === 1) {
      pos = scanMultiEscapedQuotedValue(text, pos, bsCount, false, false);
    } else if (first === "[" || first === "{") {
      pos = scanBalancedKvContainer(text, pos, first, first === "[" ? "]" : "}", "", false, jsonTailMemo);
      if (pos < text.length && !/[\s&;,\r\n]/.test(text[pos])) {
        pos = scanUnquotedKvValue(text, pos, valStart, "", placeholderMarker, false, jsonTailMemo);
      }
    } else {
      pos = scanUnquotedKvValue(text, pos, valStart, "", placeholderMarker, false, jsonTailMemo);
    }

    if (pos > valStart) {
      out += `${text.slice(cursor, match.index)}${key}${isEq ? "=" : ": "}[REDACTED]`;
      cursor = pos;
      // Synchronize quoteCtx when raw-quote recovery consumed an outer closing quote or stopped right before an
      // embedded `<label> = <valid JSON>` boundary (including `(`, `[`, `{`, `;`, `,`, space/tab). Never reset
      // when legitimately inside a double-quoted JSON string unless the outer closing quote was consumed or the
      // embedded JSON is single-quoted and contains raw `"` (which cannot occur inside a valid JSON string).
      if ((enclosing === "plain" || enclosing === "single") && pos < text.length) {
        const nextCh = text[pos];
        const isStructBoundary = nextCh === ";" || nextCh === "," || nextCh === "(" || nextCh === "[" || nextCh === "{";
        const isWsBoundary = nextCh === " " || nextCh === "\t";
        const requireRawDoubleQuoteInJson = enclosing === "plain" && !outerCloseFlag.consumedOuterClosingQuote;
        const atEmbeddedJsonAssign =
          (isStructBoundary &&
            isStartsWithJsonOrQuotedAssignment(
              text,
              pos + 1,
              placeholderMarker,
              jsonTailMemo,
              requireRawDoubleQuoteInJson,
            )) ||
          (isWsBoundary &&
            isStartsWithJsonOrQuotedAssignment(
              text,
              pos,
              placeholderMarker,
              jsonTailMemo,
              requireRawDoubleQuoteInJson,
            ));
        if (atEmbeddedJsonAssign) {
          quoteCtx.resetToNone(pos);
        } else if (outerCloseFlag.consumedOuterClosingQuote) {
          quoteCtx.advanceTo(pos);
        } else {
          quoteCtx.skipTo(pos);
        }
      } else {
        quoteCtx.skipTo(pos);
      }
      KV_SECRET_PREFIX_RE.lastIndex = pos;
    } else {
      quoteCtx.skipTo(valStart);
    }
    match = KV_SECRET_PREFIX_RE.exec(text);
  }
  return cursor === 0 ? text : `${out}${text.slice(cursor)}`;
}

const URL_SCHEME_PREFIX_RE = /\b([a-z][a-z0-9+.-]{1,24}):\/\//gi;

// Strictly O(n) quote-aware URL scanner that keeps balanced `[...]` / `{...}` query segments (including quoted
// brackets/spaces/NBSP like `?foo=["]"]&sig=S`, `?foo=['ok']&sig=S`, `?foo=["a\u00a0b"]&sig=S`, and double-quoted
// wrappers like `url="https://.../?foo=["a"]&sig=S"`) attached to the URL while respecting JSON string boundaries
// (`RPC: '["https://pinto.money/[","?a=1"]'`) and a single unified rollback watermark (<= 2n iterations worst case).
function redactUrlsInText(text: string, redactAllUrls: boolean): string {
  URL_SCHEME_PREFIX_RE.lastIndex = 0;
  let out = "";
  let cursor = 0;
  const quoteCtx = createQuoteContextTracker(text);
  // Bounded rollback budget guarantees strictly O(n) (<= 5n iterations worst case) even on pathological
  // mixed-bracket inputs (`ab://[""{]`), failing closed on pathological blobs so subsequent URLs never leak.
  const jsonTailMemo = createJsonArrayTailMemo();
  let rollbackBudget = Math.max(2048, text.length * 4);
  let match = URL_SCHEME_PREFIX_RE.exec(text);
  while (match !== null) {
    const scheme = match[1];
    const bodyStart = URL_SCHEME_PREFIX_RE.lastIndex;
    const rawEnclosing = quoteCtx.advanceTo(match.index);
    const inOppositeQuoteWrapper = rawEnclosing === "single" && quoteCtx.isInInnerDoubleQuote();
    const enclosing: EnclosingQuoteContext = inOppositeQuoteWrapper ? "plain" : rawEnclosing;
    let pos = bodyStart;
    let squareDepth = 0;
    let curlyDepth = 0;
    let inQueryQuote: "" | '"' | "'" = "";
    let inQueryEsc = false;
    let firstQuoteInBracket = -1;
    let sawInnerQuoteInUrl = false;
    while (pos < text.length) {
      const ch = text[pos];
      if (ch === "<" || ch === ">" || ch === "\\" || ch === "\r" || ch === "\n") {
        if (inQueryQuote !== "" && ch === "\\") {
          if (pos + 1 < text.length && text[pos + 1] !== "\r" && text[pos + 1] !== "\n") {
            pos += 2;
            continue;
          }
        }
        break;
      }
      if (inQueryQuote !== "") {
        if (inQueryEsc) {
          inQueryEsc = false;
        } else if (ch === inQueryQuote) {
          inQueryQuote = "";
        }
        pos++;
        continue;
      }
      if (/\s/.test(ch)) {
        break;
      }
      if (ch === '"' || ch === "'") {
        const inBrackets = squareDepth > 0 || curlyDepth > 0;
        const blockedByEnclosing =
          (ch === '"' &&
            enclosing === "plain" &&
            isClosingEnclosingQuote(text, pos, sawInnerQuoteInUrl, inOppositeQuoteWrapper, jsonTailMemo)) ||
          (ch === "'" &&
            enclosing === "single" &&
            isClosingEnclosingQuote(text, pos, sawInnerQuoteInUrl, inOppositeQuoteWrapper, jsonTailMemo)) ||
          enclosing === "escaped";
        if (inBrackets && !blockedByEnclosing) {
          if (firstQuoteInBracket === -1) firstQuoteInBracket = pos;
          if ((ch === '"' && enclosing === "plain") || (ch === "'" && enclosing === "single")) {
            sawInnerQuoteInUrl = true;
          }
          inQueryQuote = ch;
          inQueryEsc = false;
          pos++;
          continue;
        }
        break;
      }
      if (ch === "[") {
        squareDepth++;
      } else if (ch === "]") {
        if (squareDepth > 0) {
          squareDepth--;
          if (squareDepth === 0 && curlyDepth === 0) firstQuoteInBracket = -1;
        }
      } else if (ch === "{") {
        curlyDepth++;
      } else if (ch === "}") {
        if (curlyDepth > 0) {
          curlyDepth--;
          if (squareDepth === 0 && curlyDepth === 0) firstQuoteInBracket = -1;
        }
      }
      pos++;
    }
    let failedClosed = false;
    if ((squareDepth > 0 || curlyDepth > 0) && firstQuoteInBracket !== -1) {
      rollbackBudget -= pos - firstQuoteInBracket;
      if (rollbackBudget <= 0) {
        failedClosed = true;
      } else {
        pos = firstQuoteInBracket;
      }
    }
    if (pos === bodyStart) {
      quoteCtx.skipTo(bodyStart);
      match = URL_SCHEME_PREFIX_RE.exec(text);
      continue;
    }
    const rawUrl = text.slice(match.index, pos);
    const lower = scheme.toLowerCase();
    let replacement: string;
    if (lower === "http" || lower === "https" || lower === "ws" || lower === "wss") {
      replacement = redactUrlForDiscord(rawUrl, redactAllUrls || failedClosed);
    } else if (failedClosed || /[?#/@]|wc:|wc%(?:25)*3a|symkey/i.test(rawUrl.slice(scheme.length + 3))) {
      replacement = `${scheme}://[REDACTED]`;
    } else {
      replacement = rawUrl;
    }
    out += `${text.slice(cursor, match.index)}${replacement}`;
    cursor = pos;
    quoteCtx.skipTo(pos);
    URL_SCHEME_PREFIX_RE.lastIndex = pos;
    match = URL_SCHEME_PREFIX_RE.exec(text);
  }
  return cursor === 0 ? text : `${out}${text.slice(cursor)}`;
}

function redactCredentialsInText(
  value: string,
  redactAllUrls: boolean,
  skipLengthCap = false,
  placeholderMarker?: string,
): string {
  const bounded =
    !skipLengthCap && value.length > REDACTION_INPUT_MAX_CHARS ? value.slice(0, REDACTION_INPUT_MAX_CHARS) : value;
  const pass1 = redactUrlsInText(bounded, redactAllUrls)
    // Redact raw and singly/multiply percent-encoded WalletConnect pairing URIs (contain 64-hex symKey)
    .replace(/\bwc:(?!\[REDACTED\])[^\s"'<>),}\\]+/gi, "wc:[REDACTED]")
    .replace(/\bwc%(?:25)*3a[^\s"'<>),}\\]+/gi, "wc:[REDACTED]");

  // Strip escaped and unescaped JSON sensitive key values & tuples before header scanning so
  // malformed or truncated JSON fields can never be masked by an earlier header value.
  const pass2 = redactJsonKeyValuesInText(redactJsonKeyValuesInText(pass1, true), false)
    .replace(ESCAPED_JSON_TUPLE_SECRET_RE, '[\\"$1\\",\\"[REDACTED]\\"]')
    .replace(JSON_TUPLE_SECRET_RE, '["$1","[REDACTED]"]');

  const pass3 = redactJwtsInText(
    redactHeaderValuesInText(pass2).replace(
      /\b(Bearer|Basic|ApiKey|Digest)\s+(?!\[REDACTED\])[A-Za-z0-9._~+/=-]+/gi,
      "$1 [REDACTED]",
    ),
  );

  return (
    redactKeyValueSecretsInText(pass3, placeholderMarker)
      // Redact 20-byte Ethereum addresses
      .replace(/0x[a-fA-F0-9]{40}(?=[^a-fA-F0-9]|$)/g, "ADDR")
  );
}

function redactDiagnosticString(value: string): string {
  const redactedVal = redactStructuredValueForOutbound(value, 0, [], new WeakSet<Error>(), true);
  const redacted = typeof redactedVal === "string" ? redactedVal : redactCredentialsInText(value, true);
  return redacted.length > 200 ? `${redacted.slice(0, 200)}…` : redacted;
}

const EMBEDDED_JSON_COOKIE_LINE_RE = /\b(?:set-cookie|cookie)\s*[:=]/i;
const EMBEDDED_JSON_AUTH_LINE_RE =
  /\b(?:(?:proxy-)?authorization|x-api-key|x-auth-token|x-access-token|api-key)\s*[:=]/i;
const EMBEDDED_JSON_KV_SUFFIX_RE =
  /(?:token|password|passwd|secret|api[-_]?key|authorization|cookie|credential|session|private[_-]?key|jwt|sym[-_]?key)\s*[:=]\s*$|"\s*:\s*$/i;

// Linear O(k) backward token check for embedded JSON inside a URL token (including `url=https://...` and
// malformed intermediate bracketed query params like `?foo=["x"]&mid=["[",]&bar=["b"]`).
// Tracks quotes inside brackets so literal `[` / `{` inside quoted query strings never skew bracket depth.
function nextInUrlTokenState(chunk: string, prevInUrlToken: boolean): boolean {
  let start = chunk.length;
  let squareDepth = 0;
  let curlyDepth = 0;
  let inQuote: "" | '"' | "'" = "";
  while (start > 0) {
    const ch = chunk[start - 1];
    if (ch === "<" || ch === ">" || ch === "\r" || ch === "\n") break;
    if (inQuote !== "") {
      if (ch === inQuote) {
        let bs = 0;
        while (start - 2 - bs >= 0 && chunk[start - 2 - bs] === "\\") bs++;
        if (bs % 2 === 0) {
          inQuote = "";
        }
      }
      start--;
      continue;
    }
    if (ch === "\\") break;
    if ((ch === '"' || ch === "'") && (squareDepth > 0 || curlyDepth > 0)) {
      inQuote = ch;
      start--;
      continue;
    }
    if (ch === "]") {
      squareDepth++;
      start--;
      continue;
    }
    if (ch === "[") {
      if (squareDepth > 0) squareDepth--;
      start--;
      continue;
    }
    if (ch === "}") {
      curlyDepth++;
      start--;
      continue;
    }
    if (ch === "{") {
      if (curlyDepth > 0) curlyDepth--;
      start--;
      continue;
    }
    if (squareDepth === 0 && curlyDepth === 0 && /[\s"'<>\\]/.test(ch)) {
      break;
    }
    start--;
  }
  if (start === 0 && prevInUrlToken) {
    return true;
  }
  if (start === chunk.length) return false;
  return /(?:https?|wss?):\/\/|\bwc:/i.test(chunk.slice(start));
}

// Strictly O(n) collision-free marker selector (colon search bounded to 9 chars after each `\0PSEG`).
function pickCollisionFreeMarker(text: string): string {
  const base = "\u0000PSEG";
  if (!text.includes(base)) return `${base}:`;
  const used = new Set<string>();
  let idx = text.indexOf(base);
  while (idx !== -1) {
    const start = idx + base.length;
    const limit = Math.min(text.length, start + 9);
    for (let k = start; k < limit; k++) {
      if (text[k] === ":") {
        used.add(text.slice(start, k));
        break;
      }
    }
    idx = text.indexOf(base, start);
  }
  for (let n = 0; ; n++) {
    const tag = String(n);
    if (!used.has(tag)) return `${base}${tag}:`;
  }
}

function redactObjectKeyForOutbound(key: string, redactAllUrls: boolean): string {
  if (!/[:=/@?\s%.]|0x[a-fA-F0-9]{40}/i.test(key)) {
    return key;
  }
  return redactCredentialsInText(key, redactAllUrls);
}

// Linear O(n) scanner for top-level balanced JSON segments embedded in mixed text.
// Tracks unclosed `[` and `{` independently so a stray `[` never blocks subsequent `{...}` objects while staying linear (<=3 passes).
// Standalone segments are replaced with collision-free placeholders during plain-text redaction and restored afterwards.
function redactEmbeddedJsonSegments(
  text: string,
  depth: number,
  ancestors: unknown[],
  seenErrors: WeakSet<Error>,
  redactAllUrls: boolean,
): { text: string; protectedSegments: string[]; marker: string } {
  let out = "";
  let cursor = 0;
  let i = 0;
  let skipSquare = false;
  let skipCurly = false;
  const protectedSegments: string[] = [];
  const marker = pickCollisionFreeMarker(text);

  // Incremental O(n) line-context tracker: Cookie headers persist to EOL, Auth headers terminate at `;`/non-Digest `,`,
  // and URL tokens persist across multiple bracketed query params (`?foo=["a"]&bar=["b"]`) until whitespace/delimiter.
  const lineQuoteCtx = createQuoteContextTracker(text);
  let lineHasCookieHeader = false;
  let lineHasActiveAuthOrJsonKey = false;
  let inUrlToken = false;
  const updateLineContext = (chunk: string): void => {
    inUrlToken = nextInUrlTokenState(chunk, inUrlToken);
    const lastNl = Math.max(chunk.lastIndexOf("\n"), chunk.lastIndexOf("\r"));
    const relevant = lastNl >= 0 ? chunk.slice(lastNl + 1) : chunk;
    if (lastNl >= 0) {
      lineHasCookieHeader = false;
      lineHasActiveAuthOrJsonKey = false;
    }
    if (relevant.length === 0) return;
    if (!lineHasCookieHeader && EMBEDDED_JSON_COOKIE_LINE_RE.test(relevant)) {
      lineHasCookieHeader = true;
    }
    const lastSemi = relevant.lastIndexOf(";");
    const authSegment = lastSemi >= 0 ? relevant.slice(lastSemi + 1) : relevant;
    if (lastSemi >= 0) {
      lineHasActiveAuthOrJsonKey = false;
    }
    if (authSegment.length > 0) {
      // A non-Digest comma also terminates an active auth header (e.g. `x-api-key: a, RPC: [...]`).
      const lastComma = authSegment.lastIndexOf(",");
      if (lastComma >= 0 && findDigestParamAfterEquals(authSegment, lastComma + 1) === -1) {
        const afterComma = authSegment.slice(lastComma + 1);
        lineHasActiveAuthOrJsonKey = false;
        if (afterComma.length > 0) {
          JSON_KEY_PREFIX_RE.lastIndex = 0;
          ESCAPED_JSON_KEY_PREFIX_RE.lastIndex = 0;
          if (
            EMBEDDED_JSON_AUTH_LINE_RE.test(afterComma) ||
            JSON_KEY_PREFIX_RE.test(afterComma) ||
            ESCAPED_JSON_KEY_PREFIX_RE.test(afterComma)
          ) {
            lineHasActiveAuthOrJsonKey = true;
          }
        }
      } else if (!lineHasActiveAuthOrJsonKey) {
        if (EMBEDDED_JSON_AUTH_LINE_RE.test(authSegment)) {
          lineHasActiveAuthOrJsonKey = true;
        } else {
          JSON_KEY_PREFIX_RE.lastIndex = 0;
          ESCAPED_JSON_KEY_PREFIX_RE.lastIndex = 0;
          if (JSON_KEY_PREFIX_RE.test(authSegment) || ESCAPED_JSON_KEY_PREFIX_RE.test(authSegment)) {
            lineHasActiveAuthOrJsonKey = true;
          }
        }
      }
    }
  };

  while (i < text.length) {
    const ch = text[i];
    if (ch !== "{" && ch !== "[") {
      i++;
      continue;
    }
    if ((ch === "[" && skipSquare) || (ch === "{" && skipCurly)) {
      i++;
      continue;
    }
    const closer = ch === "{" ? "}" : "]";
    let braceDepth = 0;
    let otherDepth = 0;
    let inString = false;
    let escaped = false;
    let hasString = false;
    let end = -1;
    for (let j = i; j < text.length; j++) {
      const c = text[j];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (c === "\\") {
          escaped = true;
        } else if (c === '"') {
          inString = false;
        }
        continue;
      }
      if (c === '"') {
        inString = true;
        hasString = true;
      } else if (c === ch) {
        braceDepth++;
      } else if (c === closer) {
        braceDepth--;
        if (braceDepth === 0) {
          end = j + 1;
          break;
        }
      } else if (c === "[" || c === "{") {
        otherDepth++;
      } else if (c === "]" || c === "}") {
        otherDepth--;
      }
    }
    if (end === -1) {
      if (ch === "[") skipSquare = true;
      else skipCurly = true;
      if (skipSquare && skipCurly) break;
      i++;
      continue;
    }
    // A net imbalance of the other delimiter outside strings rules out JSON.
    // Leave these segments for plain-text redaction without throwing once per candidate.
    if (!hasString || otherDepth !== 0) {
      i = end;
      continue;
    }
    const candidate = text.slice(i, end);
    const parsed = tryParseNestedJsonString(candidate);
    if (parsed !== undefined) {
      const chunkBefore = text.slice(cursor, i);
      updateLineContext(chunkBefore);
      const quoteAtSeg = lineQuoteCtx.advanceTo(i);
      lineQuoteCtx.skipTo(end);
      let replacement: string;
      if (depth >= 10) {
        replacement = "[Truncated]";
      } else {
        try {
          const redacted = redactStructuredValueForOutbound(parsed, depth + 1, ancestors, seenErrors, redactAllUrls);
          const reserialized = JSON.stringify(redacted);
          replacement = typeof reserialized === "string" ? reserialized : candidate;
        } catch {
          replacement = candidate;
        }
      }
      const isStandalone =
        !lineHasCookieHeader &&
        !lineHasActiveAuthOrJsonKey &&
        quoteAtSeg === "none" &&
        !EMBEDDED_JSON_KV_SUFFIX_RE.test(chunkBefore) &&
        !inUrlToken;
      if (isStandalone) {
        const idx = protectedSegments.length;
        protectedSegments.push(replacement);
        out += `${chunkBefore}${marker}${idx}\u0000`;
      } else {
        out += `${chunkBefore}${replacement}`;
      }
      cursor = end;
      i = end;
      continue;
    }
    i = end;
  }
  return {
    text: cursor === 0 ? text : `${out}${text.slice(cursor)}`,
    protectedSegments,
    marker,
  };
}

function redactStructuredValueForOutbound(
  value: unknown,
  depth = 0,
  ancestors: unknown[] = [],
  seenErrors = new WeakSet<Error>(),
  redactAllUrls = false,
): unknown {
  if (value === undefined || value === null || typeof value === "boolean" || typeof value === "number") {
    return value;
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (typeof value === "string") {
    const parsed = tryParseNestedJsonString(value);
    if (parsed !== undefined) {
      if (depth >= 10) {
        return "[Truncated]";
      }
      try {
        const redactedNested = redactStructuredValueForOutbound(
          parsed,
          depth + 1,
          ancestors,
          seenErrors,
          redactAllUrls,
        );
        const reserialized = JSON.stringify(redactedNested);
        if (typeof reserialized === "string") {
          return reserialized;
        }
      } catch {
        // Fall through to plain-text redaction
      }
    }
    // Bound before scanning so >16KB mixed strings stay O(16KB), structurally redact embedded
    // balanced JSON segments first (protecting standalone already-redacted JSON from plain-text re-scans),
    // then run full-string plain-text redaction for headers, URLs, and truncated/malformed JSON.
    const bounded = value.length > REDACTION_INPUT_MAX_CHARS ? value.slice(0, REDACTION_INPUT_MAX_CHARS) : value;
    const {
      text: jsonRedacted,
      protectedSegments,
      marker,
    } = redactEmbeddedJsonSegments(bounded, depth, ancestors, seenErrors, redactAllUrls);
    const plainRedacted = redactCredentialsInText(
      jsonRedacted,
      redactAllUrls,
      true,
      protectedSegments.length > 0 ? marker : undefined,
    );
    if (protectedSegments.length === 0) {
      return plainRedacted;
    }
    const restoreRe = new RegExp(`${marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\d+)\\u0000`, "g");
    return plainRedacted.replace(restoreRe, (_, idxStr: string) => protectedSegments[Number(idxStr)] ?? "");
  }
  if (typeof value !== "object") {
    return undefined;
  }
  if (depth >= 10) {
    return "[Truncated]";
  }
  if (value instanceof Error) {
    if (seenErrors.has(value)) {
      return "[Circular]";
    }
    seenErrors.add(value);
    const plain = serializeErrorLikeObject(value);
    return redactStructuredValueForOutbound(plain, depth + 1, ancestors, seenErrors, redactAllUrls);
  }
  if (ancestors.includes(value)) {
    return "[Circular]";
  }
  if (typeof URL !== "undefined" && value instanceof URL) {
    return redactUrlForDiscord(value.href, redactAllUrls);
  }
  if (typeof Response !== "undefined" && value instanceof Response) {
    return {
      status: value.status,
      ...(value.statusText ? { statusText: redactCredentialsInText(value.statusText, redactAllUrls) } : {}),
      ok: value.ok,
      ...(value.type && value.type !== "default" ? { type: value.type } : {}),
      ...(value.body !== null ? { hasBody: true } : {}),
    };
  }
  if (typeof Headers !== "undefined" && value instanceof Headers) {
    const entries: Array<[string, string]> = [];
    value.forEach((v, k) => {
      entries.push([
        k,
        SENSITIVE_STRUCTURED_KEY_RE.test(k.trim()) ? "[REDACTED]" : redactCredentialsInText(v, redactAllUrls),
      ]);
    });
    return entries;
  }
  if (value instanceof Map) {
    ancestors.push(value);
    try {
      const entries: Array<[unknown, unknown]> = [];
      for (const [k, v] of value.entries()) {
        if (typeof k === "string" && SENSITIVE_STRUCTURED_KEY_RE.test(k.trim()) && v !== undefined && v !== null) {
          entries.push([redactObjectKeyForOutbound(k, redactAllUrls), "[REDACTED]"]);
        } else {
          entries.push([
            redactStructuredValueForOutbound(k, depth + 1, ancestors, seenErrors, redactAllUrls),
            redactStructuredValueForOutbound(v, depth + 1, ancestors, seenErrors, redactAllUrls),
          ]);
        }
      }
      return entries;
    } finally {
      ancestors.pop();
    }
  }
  ancestors.push(value);
  try {
    if (Array.isArray(value)) {
      if (value.length === 2 && typeof value[0] === "string" && value[1] !== undefined && value[1] !== null) {
        const trimmedTupleKey = value[0].trim();
        if (
          !trimmedTupleKey.includes("=") &&
          !(trimmedTupleKey.includes(":") && /\s/.test(trimmedTupleKey)) &&
          SENSITIVE_STRUCTURED_KEY_RE.test(trimmedTupleKey)
        ) {
          return [redactObjectKeyForOutbound(value[0], redactAllUrls), "[REDACTED]"];
        }
      }
      return value.map((item) =>
        redactStructuredValueForOutbound(item, depth + 1, ancestors, seenErrors, redactAllUrls),
      );
    }
    // Evaluate custom toJSON() before copying keys so custom serializers cannot bypass redaction.
    let customJson: unknown;
    let hasCustomJson = false;
    try {
      const toJsonFn = (value as { toJSON?: unknown }).toJSON;
      if (typeof toJsonFn === "function") {
        customJson = toJsonFn.call(value);
        hasCustomJson = customJson !== value;
      }
    } catch {
      return "[Unserializable]";
    }
    if (hasCustomJson) {
      return redactStructuredValueForOutbound(customJson, depth + 1, ancestors, seenErrors, redactAllUrls);
    }
    const out: Record<string, unknown> = {};
    const rec = value as Record<string, unknown>;
    const keyCounts = new Map<string, number>();
    for (const key of Object.keys(rec)) {
      const safeKey = redactObjectKeyForOutbound(key, redactAllUrls);
      let outKey = safeKey;
      if (Object.prototype.hasOwnProperty.call(out, outKey)) {
        let nextSuffix = (keyCounts.get(safeKey) ?? 1) + 1;
        while (Object.prototype.hasOwnProperty.call(out, `${safeKey}#${nextSuffix}`)) {
          nextSuffix++;
        }
        keyCounts.set(safeKey, nextSuffix);
        outKey = `${safeKey}#${nextSuffix}`;
      } else {
        keyCounts.set(safeKey, 1);
      }
      let v: unknown;
      try {
        v = rec[key];
      } catch {
        out[outKey] = "[ThrowingGetter]";
        continue;
      }
      if (typeof v === "function") {
        continue;
      }
      if (SENSITIVE_STRUCTURED_KEY_RE.test(key.trim()) && v !== undefined && v !== null) {
        out[outKey] = "[REDACTED]";
      } else {
        out[outKey] = redactStructuredValueForOutbound(v, depth + 1, ancestors, seenErrors, redactAllUrls);
      }
    }
    return out;
  } finally {
    ancestors.pop();
  }
}

function safeSerializeErrorArgForOutbound(arg: unknown): string {
  if (typeof arg === "string") {
    const redacted = redactStructuredValueForOutbound(arg);
    return typeof redacted === "string" ? redacted : redactCredentialsInText(arg, false);
  }
  if (typeof arg === "bigint") return arg.toString();
  if (arg instanceof Error) {
    try {
      const rawBase = typeof arg.message === "string" && arg.message.length > 0 ? arg.message : arg.name || "Error";
      const redactedVal = redactStructuredValueForOutbound(rawBase);
      const redactedBase = typeof redactedVal === "string" ? redactedVal : redactCredentialsInText(rawBase, false);
      return appendActionableErrorDetails(arg, redactedBase, true);
    } catch {
      return "[Unserializable Error]";
    }
  }
  if (typeof arg === "object" && arg !== null) {
    try {
      const redacted = redactStructuredValueForOutbound(arg);
      const serialized = JSON.stringify(redacted);
      if (typeof serialized === "string") {
        return serialized;
      }
    } catch {
      return redactCredentialsInText(safeToString(arg), false);
    }
  }
  return redactCredentialsInText(safeToString(arg), false);
}

function shouldContinueSplitRedaction(prev: unknown, current: unknown): boolean {
  if (typeof prev !== "string" || typeof current !== "string") return false;
  const trimmed = current.trim();
  if (SPLIT_ARG_AUTH_NO_SCHEME_RE.test(prev) && SPLIT_ARG_AUTH_SCHEME_RE.test(trimmed)) {
    return true;
  }
  if (SPLIT_ARG_COOKIE_NO_ASSIGN_RE.test(prev) && SPLIT_ARG_COOKIE_ASSIGN_RE.test(trimmed)) {
    return true;
  }
  return false;
}

function serializeSplitArgsForOutbound(args: readonly unknown[], initialPendingRedactions = 0): string {
  const parts: string[] = [];
  let pendingRedactions = 0;
  for (let i = 0; i < args.length; i++) {
    const current = args[i];
    const prev = i > 0 ? args[i - 1] : undefined;
    if (i === 1 && initialPendingRedactions > 0) {
      pendingRedactions = Math.max(pendingRedactions, initialPendingRedactions);
    }
    if (pendingRedactions > 0) {
      parts.push("[REDACTED]");
      pendingRedactions--;
      if (shouldContinueSplitRedaction(prev, current)) {
        pendingRedactions = Math.max(pendingRedactions, 1);
      }
      continue;
    }
    if (typeof prev === "string" && SPLIT_ARG_SECRET_PREFIX_RE.test(prev)) {
      parts.push("[REDACTED]");
      if (shouldContinueSplitRedaction(prev, current)) {
        pendingRedactions = Math.max(pendingRedactions, 1);
      }
      continue;
    }
    if (typeof current === "string" && SPLIT_ARG_SECRET_PREFIX_RE.test(current)) {
      const placeholderMatches = current.match(/%[sdifFoO]/g);
      if (placeholderMatches && placeholderMatches.length > 1) {
        pendingRedactions = placeholderMatches.length;
      }
    }
    parts.push(safeSerializeErrorArgForOutbound(current));
  }
  return parts.join(" ");
}

function serializeArgsForOutbound(args: readonly unknown[]): string {
  if (args.length >= 2 && typeof args[0] === "string" && /%[sdifFoOc]/.test(args[0])) {
    const fmt = args[0];
    let argIndex = 1;
    let lastMatchEnd = 0;
    let activeSecretKind: "none" | "auth" | "cookie" | "other" = "none";
    let trailingContinue = false;
    // Classify each non-overlapping literal segment once with horizontal whitespace collapsed so arbitrary padding
    // and thousands of consecutive `%s` placeholders stay strictly O(|fmt|).
    const classifyLiteralSecretPrefix = (literal: string): "none" | "auth" | "cookie" | "other" => {
      const normalized = literal.replace(/[ \t]+/g, " ");
      if (!SPLIT_ARG_SECRET_PREFIX_RE.test(normalized)) return "none";
      if (SPLIT_ARG_AUTH_NO_SCHEME_RE.test(normalized)) return "auth";
      if (SPLIT_ARG_COOKIE_NO_ASSIGN_RE.test(normalized)) return "cookie";
      return "other";
    };
    const interpolated = fmt.replace(/%%|%[sdifFoOc]/g, (spec, offset: number) => {
      const literal = fmt.slice(lastMatchEnd, offset);
      lastMatchEnd = offset + spec.length;
      const literalIsWhitespaceOnly = /^\s*$/.test(literal);
      if (spec === "%%") {
        activeSecretKind = "none";
        if (!literalIsWhitespaceOnly) {
          trailingContinue = false;
        }
        return "%";
      }
      if (argIndex >= args.length) return spec;
      const nextArg = args[argIndex++];
      if (spec === "%c") {
        if (!literalIsWhitespaceOnly) {
          activeSecretKind = classifyLiteralSecretPrefix(literal);
          trailingContinue = false;
        }
        return "";
      }
      if (!literalIsWhitespaceOnly) {
        activeSecretKind = classifyLiteralSecretPrefix(literal);
        trailingContinue = false;
      }
      if (activeSecretKind !== "none") {
        trailingContinue =
          typeof nextArg === "string" &&
          ((activeSecretKind === "auth" && SPLIT_ARG_AUTH_SCHEME_RE.test(nextArg.trim())) ||
            (activeSecretKind === "cookie" && SPLIT_ARG_COOKIE_ASSIGN_RE.test(nextArg.trim())));
        return "[REDACTED]";
      }
      trailingContinue = false;
      if (typeof nextArg === "string") return nextArg;
      if (typeof nextArg === "number" || typeof nextArg === "boolean" || typeof nextArg === "bigint") {
        return String(nextArg);
      }
      return safeSerializeErrorArgForOutbound(nextArg);
    });
    const finalPending = trailingContinue && /^\s*$/.test(fmt.slice(lastMatchEnd)) ? 1 : 0;
    return serializeSplitArgsForOutbound([interpolated, ...args.slice(argIndex)], finalPending);
  }
  return serializeSplitArgsForOutbound(args);
}

const DIAGNOSTIC_CHILD_KEYS = new Set([
  "cause",
  "data",
  "originalError",
  "previous",
  "error",
  "errors",
  "response",
  "body",
  "receipt",
  "transactionReceipt",
  "raw",
  "revertData",
  "returnData",
  "revertReason",
  "revertMessage",
  "reason",
]);

function isRedundantWrapperText(value: string): boolean {
  const trimmed = value.trim();
  return (
    trimmed === "RPC Request failed." ||
    trimmed === "An unknown RPC error occurred." ||
    isAllowedWalletRejectionMessage(trimmed)
  );
}

function sanitizeDiagnosticValue(val: unknown, depth = 0, seen = new WeakSet<object>(), parentKey = ""): unknown {
  if (val === undefined || val === null || typeof val === "boolean" || typeof val === "number") {
    return val;
  }
  if (typeof val === "bigint") {
    return val.toString();
  }
  if (typeof val === "string") {
    if (parentKey === "data") {
      if (/^0x[0-9a-fA-F]+$/.test(val.trim())) {
        return val.length > 66 ? `${val.slice(0, 66)}…` : val;
      }
      const parsed = tryParseNestedJsonString(val);
      if (parsed !== undefined) {
        return sanitizeDiagnosticValue(parsed, depth + 1, seen, "");
      }
      return val.trim() ? redactDiagnosticString(val) : undefined;
    }
    if (parentKey === "body") {
      const parsed = tryParseNestedJsonString(val);
      if (parsed !== undefined) {
        return sanitizeDiagnosticValue(parsed, depth + 1, seen, "");
      }
      return val.trim() ? redactDiagnosticString(val) : undefined;
    }
    return redactDiagnosticString(val);
  }
  if (typeof val !== "object") {
    return undefined;
  }
  if (seen.has(val)) {
    return "[Circular]";
  }
  if (depth >= 10) {
    return "[Truncated]";
  }
  seen.add(val);
  try {
    if (typeof Response !== "undefined" && val instanceof Response) {
      return {
        status: val.status,
        ...(val.statusText ? { statusText: redactDiagnosticString(val.statusText) } : {}),
        ok: val.ok,
        ...(val.type && val.type !== "default" ? { type: val.type } : {}),
        ...(val.body !== null ? { hasBody: true } : {}),
      };
    }
    if (Array.isArray(val)) {
      if (
        val.length === 2 &&
        typeof val[0] === "string" &&
        SENSITIVE_STRUCTURED_KEY_RE.test(val[0].trim()) &&
        val[1] !== undefined &&
        val[1] !== null
      ) {
        return [val[0], "[REDACTED]"];
      }
      const items = val
        .slice(0, 5)
        .map((item) => sanitizeDiagnosticValue(item, depth + 1, seen, parentKey))
        .filter((item) => item !== undefined);
      return items.length > 0 ? items : undefined;
    }
    const out: Record<string, unknown> = {};
    const rec = val as Record<string, unknown>;
    const deferredText: Array<[string, string]> = [];
    const isRedundantViemWrapper =
      isViemErrorRecord(rec) &&
      typeof rec.shortMessage === "string" &&
      isRedundantWrapperText(rec.shortMessage) &&
      (rec.details === undefined || (typeof rec.details === "string" && isRedundantWrapperText(rec.details))) &&
      "cause" in rec &&
      rec.cause !== undefined &&
      rec.cause !== null;
    if (val instanceof Error) {
      try {
        if (typeof val.name === "string" && val.name && !BENIGN_ERROR_NAMES.has(val.name)) {
          out.name = redactDiagnosticString(val.name);
        }
      } catch {
        // Ignore throwing name getter
      }
      try {
        if (typeof val.message === "string" && val.message) {
          deferredText.push(["message", val.message]);
        }
      } catch {
        out.message = "[ThrowingGetter]";
      }
    }
    let added = 0;
    for (const key of collectInspectableKeys(rec)) {
      if (added >= 10) break;
      if (!SAFE_DIAGNOSTIC_KEYS.has(key)) {
        continue;
      }
      if (key === "name" && (typeof rec.name !== "string" || BENIGN_ERROR_NAMES.has(rec.name) || "name" in out)) {
        continue;
      }
      if (key === "message" && ("message" in out || deferredText.some(([k]) => k === "message"))) continue;
      let v: unknown;
      try {
        v = rec[key];
      } catch {
        out[key] = "[ThrowingGetter]";
        added++;
        continue;
      }
      if (v === undefined || v === null || typeof v === "function") continue;
      if ((key === "message" || key === "shortMessage" || key === "details") && typeof v === "string") {
        deferredText.push([key, v]);
        continue;
      }
      const sanitized = sanitizeDiagnosticValue(v, depth + 1, seen, key);
      if (sanitized !== undefined) {
        out[key] = sanitized;
        added++;
      }
    }
    const hasChild = Object.keys(out).some((k) => DIAGNOSTIC_CHILD_KEYS.has(k));
    for (const [key, rawText] of deferredText) {
      if (key in out) continue;
      if (hasChild && (isRedundantViemWrapper || isRedundantWrapperText(rawText))) {
        continue;
      }
      out[key] = redactDiagnosticString(rawText);
    }
    return Object.keys(out).length > 0 ? out : undefined;
  } catch {
    return "[Unserializable]";
  }
}

function appendActionableErrorDetails(err: Error, baseMessage: string, forceIncludeDetails = false): string {
  try {
    const rec = err as unknown as Record<string, unknown>;
    const hasFailureMeta = hasNon4001ErrorCodeOrRevertData(err);
    const hasUnrelatedNested = !hasFailureMeta && hasUnrelatedNestedErrorMessage(err, isAllowedWalletRejectionMessage);
    if (!forceIncludeDetails && !hasFailureMeta && !hasUnrelatedNested) {
      return baseMessage;
    }
    const details: Record<string, unknown> = {};
    const seen = new WeakSet<object>([err]);
    for (const key of collectInspectableKeys(rec)) {
      if (key === "message" || !SAFE_DIAGNOSTIC_KEYS.has(key)) {
        continue;
      }
      if (key === "name" && (typeof rec.name !== "string" || BENIGN_ERROR_NAMES.has(rec.name))) {
        continue;
      }
      let v: unknown;
      try {
        v = rec[key];
      } catch {
        details[key] = "[ThrowingGetter]";
        continue;
      }
      if (v === undefined || v === null || typeof v === "function") continue;
      if ((key === "shortMessage" || key === "details") && typeof v === "string" && baseMessage.includes(v)) {
        continue;
      }
      if (key === "code" && (v === 4001 || v === "4001") && !hasFailureMeta) continue;
      const sanitized = sanitizeDiagnosticValue(v, 1, seen, key);
      if (sanitized !== undefined) {
        details[key] = sanitized;
      }
    }
    if (Object.keys(details).length === 0) {
      return baseMessage;
    }
    const serialized = JSON.stringify(details);
    if (!serialized || serialized === "{}") {
      return baseMessage;
    }
    const capped = serialized.length > 500 ? `${serialized.slice(0, 500)}…` : serialized;
    // Place compact failure evidence right after the first line so verbose Viem calldata truncation never hides it.
    const firstNewline = baseMessage.indexOf("\n");
    if (firstNewline === -1) {
      return `${baseMessage} [details: ${capped}]`;
    }
    return `${baseMessage.slice(0, firstNewline)} [details: ${capped}]${baseMessage.slice(firstNewline)}`;
  } catch {
    return baseMessage;
  }
}

export function safeSerializeErrorArg(arg: unknown, includeActionableDetails = true): string {
  if (typeof arg === "string") return arg;
  if (typeof arg === "bigint") return arg.toString();
  if (arg instanceof Error) {
    try {
      const base = typeof arg.message === "string" && arg.message.length > 0 ? arg.message : arg.name || "Error";
      return includeActionableDetails ? appendActionableErrorDetails(arg, base) : base;
    } catch {
      return "[Unserializable Error]";
    }
  }
  if (typeof arg === "object" && arg !== null) {
    try {
      const ancestors: unknown[] = [];
      const seenErrors = new WeakSet<Error>();
      const serialized = JSON.stringify(arg, function (this: unknown, key: string, value: unknown) {
        if (key && SENSITIVE_STRUCTURED_KEY_RE.test(key) && value !== undefined && value !== null) {
          return "[REDACTED]";
        }
        if (typeof value === "bigint") {
          return value.toString();
        }
        if (value instanceof Error) {
          if (seenErrors.has(value)) {
            return "[Circular]";
          }
          seenErrors.add(value);
          return serializeErrorLikeObject(value);
        }
        if (typeof value === "object" && value !== null) {
          while (ancestors.length > 0 && ancestors[ancestors.length - 1] !== this) {
            ancestors.pop();
          }
          if (ancestors.includes(value)) {
            return "[Circular]";
          }
          ancestors.push(value);
        }
        return value;
      });
      if (typeof serialized === "string") {
        return serialized;
      }
    } catch {
      return safeToString(arg);
    }
  }
  return safeToString(arg);
}

const BENIGN_HTTP_REASON_PHRASES =
  "continue|switching protocols|processing|early hints|ok|created|accepted|non-authoritative information|no content|reset content|partial content|multi-status|already reported|im used|multiple choices|moved permanently|found|see other|not modified|use proxy|temporary redirect|permanent redirect";
const BENIGN_STATUS_STRING_RE = new RegExp(
  `^(?:[123]\\d{2}(?:\\s+(?:${BENIGN_HTTP_REASON_PHRASES}))?|${BENIGN_HTTP_REASON_PHRASES}|success|succeeded|0x1|1)$`,
  "i",
);

function isFailureStatus(value: unknown): boolean {
  if (value === undefined || value === null || value === true) {
    return false;
  }
  if (value === false) {
    return true;
  }
  if (typeof value === "number") {
    return !Number.isInteger(value) || (value !== 1 && (value < 100 || value >= 400));
  }
  if (typeof value === "bigint") {
    return value !== 1n && (value < 100n || value >= 400n);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") {
      return false;
    }
    return !BENIGN_STATUS_STRING_RE.test(trimmed);
  }
  return true;
}

export function isUserRejectedWalletError(arg: unknown, visited = new WeakSet<object>()): boolean {
  if (typeof arg !== "object" || arg === null) {
    return false;
  }
  if (visited.has(arg)) {
    return false;
  }
  visited.add(arg);

  try {
    const record = arg as Record<string, unknown>;
    const code = record.code;
    if (code === 4001 || code === "4001") {
      return true;
    }
    if (
      WALLETCONNECT_USER_REJECTION_CODES.has(code) &&
      ((typeof record.message === "string" && UNAMBIGUOUS_WALLET_REJECTION_TEXT_RE.test(record.message.trim())) ||
        (typeof record.details === "string" && UNAMBIGUOUS_WALLET_REJECTION_TEXT_RE.test(record.details.trim())))
    ) {
      return true;
    }
    // Viem wraps string code "4001" and WalletConnect 5001-5003 in UnknownRpcError(code: -1).
    // When JSON-serialized, the non-enumerable Error cause may be omitted while Viem's enumerable
    // details/shortMessage/version/name fields remain intact.
    const isUnknownRpcPlaceholder = record.name === "UnknownRpcError" && code === -1;
    if (
      isUnknownRpcPlaceholder &&
      record.cause === undefined &&
      isViemErrorRecord(record) &&
      typeof record.details === "string" &&
      UNAMBIGUOUS_WALLET_REJECTION_TEXT_RE.test(record.details.trim())
    ) {
      return true;
    }
    // If an explicit non-4001 error code or failure status is present on this object (e.g. -32000, 40010, 503, "reverted"),
    // do not suppress it based on a nested cause/previous field.
    if (
      (code !== undefined && code !== null && !isUnknownRpcPlaceholder) ||
      isFailureStatus(record.status) ||
      isFailureStatus(record.statusCode)
    ) {
      return false;
    }

    if ("cause" in record && record.cause !== undefined) {
      return isUserRejectedWalletError(record.cause, visited);
    }
    if (record.jsonrpc === "2.0" && "error" in record && record.error !== undefined && !("result" in record)) {
      return isUserRejectedWalletError(record.error, visited);
    }
    return false;
  } catch {
    return false;
  }
}

function extractErrorMessage(value: unknown): string {
  try {
    if (typeof value === "string") return value;
    if (value instanceof Error) return value.message;
    if (typeof value === "object" && value !== null) {
      const record = value as Record<string, unknown>;
      if (typeof record.message === "string") {
        return record.message;
      }
    }
    return "";
  } catch {
    return "";
  }
}

function resolveCurrentOrigin(explicitOrigin?: string): string | undefined {
  if (explicitOrigin !== undefined) {
    return explicitOrigin || undefined;
  }
  try {
    if (typeof window !== "undefined" && window.location?.origin && window.location.origin.startsWith("http")) {
      return window.location.origin;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function isStaleChunkErrorMessage(message: string, currentOrigin?: string): boolean {
  if (!STALE_CHUNK_ERROR_PATTERNS.some((pattern) => message.includes(pattern))) {
    return false;
  }

  const urls = message.match(URL_IN_MESSAGE_RE);
  if (!urls || urls.length === 0) {
    return true;
  }

  const origin = resolveCurrentOrigin(currentOrigin);
  return urls.some((rawUrl) => {
    let end = rawUrl.length;
    while (end > 0 && ".,);:".includes(rawUrl[end - 1])) {
      end--;
    }
    const cleaned = rawUrl.slice(0, end);
    try {
      const parsed = new URL(cleaned);
      if (origin) {
        return parsed.origin === origin;
      }
      return parsed.pathname.includes("/assets/");
    } catch {
      return false;
    }
  });
}

export function isStaleChunkError(value: unknown, currentOrigin?: string): boolean {
  try {
    const message = extractErrorMessage(value);
    if (message && isStaleChunkErrorMessage(message, currentOrigin)) {
      return true;
    }
    if (typeof value === "object" && value !== null && "error" in value) {
      const nested = (value as { error?: unknown }).error;
      if (nested && nested !== value) {
        return isStaleChunkError(nested, currentOrigin);
      }
    }
    return false;
  } catch {
    return false;
  }
}

const STALE_CHUNK_RELOAD_KEY = "pinto.staleChunkReloadedAt";
const STALE_CHUNK_RELOAD_COOLDOWN_MS = 60_000;
const STALE_CHUNK_MAX_ATTEMPTS_PER_BUILD = 1;

let staleReloadPending = false;

export function isStaleChunkReloadPending(): boolean {
  return staleReloadPending;
}

export function resetStaleChunkReloadStateForTests(): void {
  staleReloadPending = false;
}

function getCurrentBuildId(): string {
  try {
    if (typeof __PINTO_APP_VERSION__ !== "undefined" && __PINTO_APP_VERSION__?.buildId) {
      return __PINTO_APP_VERSION__.buildId;
    }
  } catch {
    // Ignore missing Vite define in non-Vite test contexts
  }
  return deployedCommitHash() || "unknown";
}

interface StoredReloadState {
  buildId: string;
  reloadedAt: number;
  attempts: number;
}

function parseStoredReloadState(raw: string | null): StoredReloadState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed === "number" && Number.isFinite(parsed) && parsed > 0) {
      return { buildId: "unknown", reloadedAt: parsed, attempts: 1 };
    }
    if (typeof parsed === "object" && parsed !== null) {
      const rec = parsed as Record<string, unknown>;
      const reloadedAt = typeof rec.reloadedAt === "number" ? rec.reloadedAt : Number(rec.reloadedAt);
      const attempts = typeof rec.attempts === "number" ? rec.attempts : Number(rec.attempts);
      const buildId = typeof rec.buildId === "string" ? rec.buildId : "unknown";
      if (Number.isFinite(reloadedAt) && reloadedAt > 0) {
        return {
          buildId,
          reloadedAt,
          attempts: Number.isFinite(attempts) && attempts > 0 ? attempts : 1,
        };
      }
    }
  } catch {
    const legacyNum = Number(raw);
    if (Number.isFinite(legacyNum) && legacyNum > 0) {
      return { buildId: "unknown", reloadedAt: legacyNum, attempts: 1 };
    }
  }
  return null;
}

/**
 * Triggers a single guarded reload when a stale open tab tries to load a replaced Vite chunk
 * after a new deployment. Tracks attempts per buildId plus a sessionStorage cooldown so a
 * persistently broken asset or restricted storage environment can never cause a reload loop.
 */
export function tryReloadForStaleChunk(
  nowMs = Date.now(),
  reload: () => void = () => window.location.reload(),
  storage?: Pick<Storage, "getItem" | "setItem"> | null,
  buildId = getCurrentBuildId(),
): boolean {
  if (staleReloadPending) {
    return true;
  }

  try {
    const resolvedStorage =
      storage !== undefined ? storage : typeof window !== "undefined" ? window.sessionStorage : null;
    if (!resolvedStorage) {
      // No storage available — refuse to auto-reload without loop protection.
      return false;
    }

    const prev = parseStoredReloadState(resolvedStorage.getItem(STALE_CHUNK_RELOAD_KEY));
    const hasKnownBuildId = Boolean(buildId && buildId !== "unknown");
    const sameBuild = Boolean(prev && hasKnownBuildId && prev.buildId === buildId);

    if (prev) {
      if (sameBuild && prev.attempts >= STALE_CHUNK_MAX_ATTEMPTS_PER_BUILD) {
        return false;
      }
      // Enforce cooldown only when the stored timestamp is not in the future (guard against clock skew).
      if (nowMs >= prev.reloadedAt && nowMs - prev.reloadedAt < STALE_CHUNK_RELOAD_COOLDOWN_MS) {
        return false;
      }
    }

    const nextState: StoredReloadState = {
      buildId: buildId || "unknown",
      reloadedAt: nowMs,
      attempts: sameBuild && prev ? prev.attempts + 1 : 1,
    };
    resolvedStorage.setItem(STALE_CHUNK_RELOAD_KEY, JSON.stringify(nextState));
  } catch {
    // Restricted storage environment — refuse to auto-reload without loop protection.
    return false;
  }

  staleReloadPending = true;
  try {
    reload();
  } catch {
    staleReloadPending = false;
    return false;
  }
  return true;
}

const BENIGN_ERROR_METADATA_KEYS = new Set([
  "name",
  "stack",
  // Native Safari (JavaScriptCore) and Firefox (SpiderMonkey) Error source metadata
  "sourceURL",
  "line",
  "column",
  "fileName",
  "lineNumber",
  "columnNumber",
]);
const BENIGN_VIEM_ONLY_METADATA_KEYS = new Set([
  "abi",
  "args",
  "formattedArgs",
  "metaMessages",
  "address",
  "contractAddress",
  "sender",
  "from",
  "to",
  "account",
  "chain",
  "url",
  "docsPath",
  "version",
  "functionName",
  "signature",
]);

function isViemErrorRecord(record: Record<string, unknown>): boolean {
  return (
    typeof record.version === "string" &&
    /^(?:viem@)?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(record.version) &&
    typeof record.shortMessage === "string" &&
    typeof record.name === "string" &&
    /^[A-Z][a-zA-Z]*Error$/.test(record.name)
  );
}

function isBenignMetadataKey(record: Record<string, unknown>, key: string): boolean {
  if (BENIGN_ERROR_METADATA_KEYS.has(key)) {
    return true;
  }
  return BENIGN_VIEM_ONLY_METADATA_KEYS.has(key) && isViemErrorRecord(record);
}
const JSON_RPC_REQUEST_KEYS = new Set(["jsonrpc", "id", "method", "params", "chainId", "origin"]);
const OUTGOING_JSON_RPC_REQUEST_FIELD_KEYS = new Set(["request", "requestBody"]);
const OUTGOING_JSON_RPC_METHOD_RE = /^(?:eth|wallet|personal|net|web3|metamask|coinbase|wc)_[a-zA-Z0-9_]+$/;
const COINBASE_WALLETLINK_METHODS = new Set([
  "requestEthereumAccounts",
  "childRequestEthereumAccounts",
  "connectAndSignIn",
  "addEthereumChain",
  "switchEthereumChain",
  "signEthereumMessage",
  "signEthereumTransaction",
  "submitEthereumTransaction",
  "ethereumAddressFromSignedMessage",
  "watchAsset",
  "handshake",
]);
const SUBSCRIPTION_METHOD_RE = /(?:^|_)subscription$/i;

const BENIGN_NUMERIC_FIELD_KEYS = new Set([
  "time",
  "level",
  "id",
  "chainId",
  "gas",
  "nonce",
  "value",
  "blockNumber",
  "gasUsed",
  "line",
  "column",
  "lineNumber",
  "columnNumber",
]);
const RESPONSE_INSPECTABLE_KEYS = ["status", "statusText", "ok", "type"] as const;

function collectInspectableKeys(record: Record<string, unknown>): Set<string> {
  const keys = new Set<string>(Object.getOwnPropertyNames(record));
  if (typeof Response !== "undefined" && record instanceof Response) {
    for (const key of RESPONSE_INSPECTABLE_KEYS) {
      keys.add(key);
    }
    return keys;
  }
  if ("cause" in record) keys.add("cause");
  if ("errors" in record) keys.add("errors");
  let proto = Object.getPrototypeOf(record);
  let hops = 0;
  while (proto && proto !== Object.prototype && proto !== Error.prototype && proto !== Array.prototype && hops < 8) {
    for (const key of Object.getOwnPropertyNames(proto)) {
      if (key === "constructor") continue;
      const desc = Object.getOwnPropertyDescriptor(proto, key);
      if (desc && (typeof desc.get === "function" || (desc.value !== undefined && typeof desc.value !== "function"))) {
        keys.add(key);
      }
    }
    proto = Object.getPrototypeOf(proto);
    hops++;
  }
  return keys;
}

const BENIGN_CHAIN_ID_STR_RE = /^(?:0x[0-9a-fA-F]{1,16}|\d+|eip155:\d+)$/;
const EMBEDDED_FAILURE_TEXT_RE =
  /\b(?:execution reverted|insufficient funds|rpc endpoint returned|http client error|status:\s*[45]\d{2})\b/i;

function isVerifiedBodylessResponse(record: Record<string, unknown>): boolean {
  if (typeof Response !== "undefined" && record instanceof Response) {
    return record.body === null;
  }
  const hasResponseShape = "status" in record || "statusText" in record || "ok" in record;
  return hasResponseShape && (record.body === undefined || record.body === null);
}

function isUninspectedStreamBody(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  if (typeof ReadableStream !== "undefined" && value instanceof ReadableStream) return true;
  const rec = value as Record<string, unknown>;
  return typeof rec.getReader === "function" || typeof rec.pipeTo === "function";
}

function isBenignStringField(key: string, value: string, record?: Record<string, unknown>): boolean {
  if (key === "privyErrorCode" && value === "transaction_failure") return true;
  if (
    key === "type" &&
    (value === "client_error" ||
      value === "provider_error" ||
      ((value === "default" || value === "basic" || value === "cors") &&
        record !== undefined &&
        isVerifiedBodylessResponse(record)))
  ) {
    return true;
  }
  if (key === "detail" && value === "Please try signing again.") return true;
  if (key === "context" && isWalletConnectPinoContext(value)) return true;
  if (key === "jsonrpc" && value === "2.0") return true;
  if (
    key === "method" &&
    ((OUTGOING_JSON_RPC_METHOD_RE.test(value) && !SUBSCRIPTION_METHOD_RE.test(value)) ||
      COINBASE_WALLETLINK_METHODS.has(value))
  ) {
    return true;
  }
  if (key === "chainId" && BENIGN_CHAIN_ID_STR_RE.test(value)) return true;
  if (key === "origin" && /^https?:\/\/[^\s/]+\/?$/.test(value)) return true;
  if (
    key === "url" &&
    record !== undefined &&
    isVerifiedBodylessResponse(record) &&
    (value === "" || HTTP_OR_WS_URL_RE.test(value))
  ) {
    return true;
  }
  if (key === "docUrl" && /^https:\/\/docs\.cloud\.coinbase\.com\/wallet-sdk\/docs\/errors\?[^\s]*$/.test(value)) {
    return true;
  }
  if (/status/i.test(key) && BENIGN_STATUS_STRING_RE.test(value.trim())) return true;
  return false;
}

function isNonEmptyBinaryLikeValue(value: unknown): boolean {
  if ((ArrayBuffer.isView(value) || value instanceof ArrayBuffer) && value.byteLength > 0) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.length > 0 && value.every((v) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 255);
  }
  if (typeof value === "object" && value !== null) {
    const rec = value as Record<string, unknown>;
    if (
      rec.type === "Buffer" &&
      Array.isArray(rec.data) &&
      rec.data.length > 0 &&
      rec.data.every((v) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 255)
    ) {
      return true;
    }
    const keys = Object.getOwnPropertyNames(rec);
    if (
      keys.length > 0 &&
      keys.every((k, idx) => {
        if (k !== String(idx)) return false;
        const v = rec[k];
        return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 255;
      })
    ) {
      return true;
    }
  }
  return false;
}

function isUnambiguousRejectionObject(cause: unknown): boolean {
  if (isUserRejectedWalletError(cause)) {
    return true;
  }
  if (typeof cause !== "object" || cause === null) {
    return false;
  }
  const record = cause as Record<string, unknown>;
  if (typeof record.message === "string" && isUnambiguousWalletRejectionBody(record.message)) {
    return true;
  }
  return false;
}

const HEX_ADDRESS_OR_REDACTED_RE = /^(?:0x[0-9a-fA-F]{40}|ADDR)$/;
const HEX_DATA_RE = /^0x[0-9a-fA-F]*$/;
const HEX_QUANTITY_RE = /^0x[0-9a-fA-F]{1,64}$/;
const BLOCK_TAG_RE = /^(?:latest|pending|earliest|safe|finalized|0x[0-9a-fA-F]{1,64})$/;
const HTTP_OR_WS_URL_RE = /^(?:https?|wss?):\/\/[^\s]+$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isBenignQuantity(val: unknown): boolean {
  return (
    (typeof val === "string" && HEX_QUANTITY_RE.test(val)) ||
    (typeof val === "number" && Number.isInteger(val) && val >= 0) ||
    (typeof val === "bigint" && val >= 0n)
  );
}

function isBenignChainIdValue(val: unknown): boolean {
  return (
    (typeof val === "number" && Number.isInteger(val) && val >= 0) ||
    (typeof val === "bigint" && val >= 0n) ||
    (typeof val === "string" && BENIGN_CHAIN_ID_STR_RE.test(val))
  );
}

const TX_PARAM_KEYS = new Set([
  "from",
  "to",
  "data",
  "input",
  "value",
  "gas",
  "gasPrice",
  "maxFeePerGas",
  "maxPriorityFeePerGas",
  "maxFeePerBlobGas",
  "nonce",
  "chainId",
  "type",
  "accessList",
  "authorizationList",
  "blobs",
  "blobVersionedHashes",
]);
const AUTH_LIST_ENTRY_KEYS = new Set(["address", "contractAddress", "chainId", "nonce", "yParity", "v", "r", "s"]);

function isValidAuthorizationListEntry(entry: unknown): boolean {
  if (!isPlainObject(entry)) return false;
  for (const key of Object.getOwnPropertyNames(entry)) {
    if (!AUTH_LIST_ENTRY_KEYS.has(key)) return false;
    const val = entry[key];
    if (val === undefined) continue;
    if (key === "address" || key === "contractAddress") {
      if (typeof val !== "string" || !HEX_ADDRESS_OR_REDACTED_RE.test(val)) return false;
    } else if (key === "chainId") {
      if (!isBenignChainIdValue(val)) return false;
    } else if (key === "r" || key === "s") {
      if (typeof val !== "string" || !HEX_QUANTITY_RE.test(val)) return false;
    } else if (!isBenignQuantity(val)) {
      return false;
    }
  }
  return true;
}

function isValidTxParamObject(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  for (const key of Object.getOwnPropertyNames(value)) {
    if (!TX_PARAM_KEYS.has(key)) return false;
    const val = value[key];
    if (val === undefined) continue;
    if (key === "from" || key === "to") {
      if (val !== null && !(typeof val === "string" && HEX_ADDRESS_OR_REDACTED_RE.test(val))) return false;
    } else if (key === "data" || key === "input") {
      if (!(typeof val === "string" && HEX_DATA_RE.test(val))) return false;
    } else if (key === "chainId") {
      if (!isBenignChainIdValue(val)) return false;
    } else if (key === "accessList") {
      if (
        !Array.isArray(val) ||
        !val.every(
          (entry) =>
            isPlainObject(entry) &&
            Object.getOwnPropertyNames(entry).every((k) => k === "address" || k === "storageKeys") &&
            typeof entry.address === "string" &&
            HEX_ADDRESS_OR_REDACTED_RE.test(entry.address) &&
            Array.isArray(entry.storageKeys) &&
            entry.storageKeys.every((sk) => typeof sk === "string" && /^0x[0-9a-fA-F]{64}$/.test(sk)),
        )
      ) {
        return false;
      }
    } else if (key === "authorizationList") {
      if (!Array.isArray(val) || !val.every(isValidAuthorizationListEntry)) return false;
    } else if (key === "blobs" || key === "blobVersionedHashes") {
      if (!Array.isArray(val) || !val.every((b) => typeof b === "string" && HEX_DATA_RE.test(b))) return false;
    } else if (!isBenignQuantity(val)) {
      return false;
    }
  }
  return true;
}

function isValidWatchAssetParam(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  if (!Object.getOwnPropertyNames(value).every((k) => k === "type" || k === "options")) return false;
  if (typeof value.type !== "string" || !/^(?:ERC20|ERC721|ERC1155)$/.test(value.type)) return false;
  if (!isPlainObject(value.options)) return false;
  const opt = value.options;
  const allowedOpt = new Set(["address", "symbol", "decimals", "image", "tokenId"]);
  if (!Object.getOwnPropertyNames(opt).every((k) => allowedOpt.has(k))) return false;
  if (typeof opt.address !== "string" || !HEX_ADDRESS_OR_REDACTED_RE.test(opt.address)) return false;
  if (opt.symbol !== undefined && (typeof opt.symbol !== "string" || opt.symbol.length > 32)) return false;
  if (
    opt.decimals !== undefined &&
    !(typeof opt.decimals === "number" && Number.isInteger(opt.decimals) && opt.decimals >= 0 && opt.decimals <= 36)
  ) {
    return false;
  }
  if (opt.image !== undefined && !(typeof opt.image === "string" && HTTP_OR_WS_URL_RE.test(opt.image))) return false;
  if (opt.tokenId !== undefined && !(typeof opt.tokenId === "string" && /^(?:\d+|0x[0-9a-fA-F]+)$/.test(opt.tokenId))) {
    return false;
  }
  return true;
}

function isValidAddChainParam(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  const allowed = new Set(["chainId", "chainName", "nativeCurrency", "rpcUrls", "blockExplorerUrls", "iconUrls"]);
  if (!Object.getOwnPropertyNames(value).every((k) => allowed.has(k))) return false;
  if (!isBenignChainIdValue(value.chainId)) return false;
  if (value.chainName !== undefined && (typeof value.chainName !== "string" || value.chainName.length > 128)) {
    return false;
  }
  if (value.nativeCurrency !== undefined) {
    if (!isPlainObject(value.nativeCurrency)) return false;
    const nc = value.nativeCurrency;
    if (!Object.getOwnPropertyNames(nc).every((k) => k === "name" || k === "symbol" || k === "decimals")) {
      return false;
    }
    if (typeof nc.name !== "string" || nc.name.length > 64) return false;
    if (typeof nc.symbol !== "string" || nc.symbol.length > 32) return false;
    if (!(typeof nc.decimals === "number" && Number.isInteger(nc.decimals) && nc.decimals >= 0 && nc.decimals <= 36)) {
      return false;
    }
  }
  for (const urlKey of ["rpcUrls", "blockExplorerUrls", "iconUrls"] as const) {
    const urls = value[urlKey];
    if (
      urls !== undefined &&
      (!Array.isArray(urls) || !urls.every((u) => typeof u === "string" && HTTP_OR_WS_URL_RE.test(u)))
    ) {
      return false;
    }
  }
  return true;
}

const HEX_32_BYTES_RE = /^0x[0-9a-fA-F]{64}$/;
const STATE_OVERRIDE_KEYS = new Set(["balance", "nonce", "code", "state", "stateDiff"]);
const EIP712_TOP_KEYS = new Set(["types", "primaryType", "domain", "message"]);
const EIP712_DOMAIN_KEYS = new Set(["name", "version", "chainId", "verifyingContract", "salt"]);

function isValidStateSlotMap(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  for (const slot of Object.getOwnPropertyNames(value)) {
    if (!HEX_32_BYTES_RE.test(slot)) return false;
    const val = value[slot];
    if (typeof val !== "string" || !HEX_32_BYTES_RE.test(val)) return false;
  }
  return true;
}

function isValidStateOverrideMap(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  for (const addr of Object.getOwnPropertyNames(value)) {
    if (!HEX_ADDRESS_OR_REDACTED_RE.test(addr)) return false;
    const entry = value[addr];
    if (!isPlainObject(entry)) return false;
    for (const key of Object.getOwnPropertyNames(entry)) {
      if (!STATE_OVERRIDE_KEYS.has(key)) return false;
      const val = entry[key];
      if (val === undefined) continue;
      if (key === "balance" || key === "nonce") {
        if (!isBenignQuantity(val)) return false;
      } else if (key === "code") {
        if (typeof val !== "string" || !HEX_DATA_RE.test(val)) return false;
      } else if (!isValidStateSlotMap(val)) {
        return false;
      }
    }
  }
  return true;
}

type Eip712TypeSpec =
  | { kind: "array"; elem: Eip712TypeSpec }
  | { kind: "address" | "bool" | "bytes" | "int" | "string" | "invalid" }
  | { kind: "struct"; fields: Map<string, Eip712TypeSpec> };

function isValidEip712Value(val: unknown, spec: Eip712TypeSpec, depth = 0): boolean {
  if (depth > 6) return false;
  switch (spec.kind) {
    case "array":
      return Array.isArray(val) && val.every((item) => isValidEip712Value(item, spec.elem, depth + 1));
    case "address":
      return typeof val === "string" && HEX_ADDRESS_OR_REDACTED_RE.test(val);
    case "bool":
      return typeof val === "boolean";
    case "bytes":
      return typeof val === "string" && HEX_DATA_RE.test(val);
    case "int":
      return (
        (typeof val === "number" && Number.isInteger(val)) ||
        typeof val === "bigint" ||
        (typeof val === "string" && /^-?(?:\d+|0x[0-9a-fA-F]+)$/.test(val))
      );
    case "string":
      return (
        typeof val === "string" && !EMBEDDED_FAILURE_TEXT_RE.test(val) && tryParseNestedJsonString(val) === undefined
      );
    case "struct": {
      if (!isPlainObject(val)) return false;
      for (const k of Object.getOwnPropertyNames(val)) {
        const ft = spec.fields.get(k);
        if (ft === undefined) return false;
        if (val[k] !== undefined && !isValidEip712Value(val[k], ft, depth + 1)) return false;
      }
      return true;
    }
    default:
      return false;
  }
}

function isValidEip712TypedData(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  if (!Object.getOwnPropertyNames(value).every((k) => EIP712_TOP_KEYS.has(k))) return false;
  if (typeof value.primaryType !== "string" || !/^[a-zA-Z_$][\w$]*$/.test(value.primaryType)) return false;
  if (!isPlainObject(value.types) || !isPlainObject(value.domain) || !isPlainObject(value.message)) return false;
  if (!Object.prototype.hasOwnProperty.call(value.types, value.primaryType)) return false;
  const rawTypeNames = Object.getOwnPropertyNames(value.types);
  const structFieldMaps = new Map<string, Map<string, Eip712TypeSpec>>();
  const rawFieldsByType = new Map<string, Array<{ name: string; type: string }>>();
  for (const typeName of rawTypeNames) {
    const fields = value.types[typeName];
    if (!Array.isArray(fields)) return false;
    const validated: Array<{ name: string; type: string }> = [];
    for (const f of fields) {
      if (
        !isPlainObject(f) ||
        !Object.getOwnPropertyNames(f).every((k) => k === "name" || k === "type") ||
        typeof f.name !== "string" ||
        typeof f.type !== "string"
      ) {
        return false;
      }
      validated.push({ name: f.name, type: f.type });
    }
    structFieldMaps.set(typeName, new Map());
    rawFieldsByType.set(typeName, validated);
  }
  const parsedSpecs = new Map<string, Eip712TypeSpec>();
  const parseTypeSpec = (rawType: string): Eip712TypeSpec => {
    const cached = parsedSpecs.get(rawType);
    if (cached !== undefined) return cached;
    let end = rawType.length;
    let arrayDimensions = 0;
    while (end >= 2 && rawType[end - 1] === "]") {
      let open = end - 2;
      while (open >= 0 && rawType[open] >= "0" && rawType[open] <= "9") open--;
      if (open < 0 || rawType[open] !== "[") break;
      end = open;
      arrayDimensions++;
    }
    const baseType = arrayDimensions > 0 ? rawType.slice(0, end) : rawType;
    let spec: Eip712TypeSpec;
    if (baseType === "address") {
      spec = { kind: "address" };
    } else if (baseType === "bool") {
      spec = { kind: "bool" };
    } else if (baseType === "bytes" || /^bytes(?:[1-9]|[12]\d|3[0-2])$/.test(baseType)) {
      spec = { kind: "bytes" };
    } else if (
      /^u?int(?:8|16|24|32|40|48|56|64|72|80|88|96|104|112|120|128|136|144|152|160|168|176|184|192|200|208|216|224|232|240|248|256)?$/.test(
        baseType,
      )
    ) {
      spec = { kind: "int" };
    } else if (baseType === "string") {
      spec = { kind: "string" };
    } else {
      const fields = structFieldMaps.get(baseType);
      spec = fields !== undefined ? { kind: "struct", fields } : { kind: "invalid" };
    }
    for (let d = 0; d < arrayDimensions; d++) {
      spec = { kind: "array", elem: spec };
    }
    parsedSpecs.set(rawType, spec);
    return spec;
  };
  for (const [typeName, fields] of rawFieldsByType) {
    const fieldMap = structFieldMaps.get(typeName) as Map<string, Eip712TypeSpec>;
    for (const f of fields) {
      fieldMap.set(f.name, parseTypeSpec(f.type));
    }
  }
  for (const dk of Object.getOwnPropertyNames(value.domain)) {
    if (!EIP712_DOMAIN_KEYS.has(dk)) return false;
    const dv = value.domain[dk];
    if (dv === undefined) continue;
    if (dk === "chainId") {
      if (!isBenignChainIdValue(dv)) return false;
    } else if (dk === "verifyingContract") {
      if (typeof dv !== "string" || !HEX_ADDRESS_OR_REDACTED_RE.test(dv)) return false;
    } else if (dk === "salt") {
      if (typeof dv !== "string" || !HEX_32_BYTES_RE.test(dv)) return false;
    } else if (typeof dv !== "string" || dv.length > 128 || EMBEDDED_FAILURE_TEXT_RE.test(dv)) {
      return false;
    }
  }
  return isValidEip712Value(value.message, parseTypeSpec(value.primaryType), 0);
}

function isValidOutgoingJsonRpcParams(method: string, params: unknown): boolean {
  if (params === undefined) return true;
  if (method === "wallet_watchAsset") {
    return (
      isValidWatchAssetParam(params) ||
      (Array.isArray(params) && params.length === 1 && isValidWatchAssetParam(params[0]))
    );
  }
  if (!Array.isArray(params)) return false;
  if (params.length === 0) return true;

  if (
    method === "eth_sendTransaction" ||
    method === "wallet_sendTransaction" ||
    method === "eth_signTransaction" ||
    method === "eth_call" ||
    method === "eth_estimateGas"
  ) {
    if (params.length === 1) return isValidTxParamObject(params[0]);
    if (params.length === 2) {
      return isValidTxParamObject(params[0]) && typeof params[1] === "string" && BLOCK_TAG_RE.test(params[1]);
    }
    if (params.length === 3 && (method === "eth_call" || method === "eth_estimateGas")) {
      return (
        isValidTxParamObject(params[0]) &&
        typeof params[1] === "string" &&
        BLOCK_TAG_RE.test(params[1]) &&
        isValidStateOverrideMap(params[2])
      );
    }
    return false;
  }
  if (method === "wallet_addEthereumChain") {
    return params.length === 1 && isValidAddChainParam(params[0]);
  }
  if (method === "wallet_switchEthereumChain") {
    return (
      params.length === 1 &&
      isPlainObject(params[0]) &&
      Object.getOwnPropertyNames(params[0]).every((k) => k === "chainId") &&
      isBenignChainIdValue(params[0].chainId)
    );
  }
  if (method === "wallet_requestPermissions" || method === "wallet_revokePermissions") {
    return (
      params.length === 1 &&
      isPlainObject(params[0]) &&
      Object.getOwnPropertyNames(params[0]).every(
        (k) =>
          /^[a-zA-Z0-9_]+$/.test(k) &&
          isPlainObject(params[0][k]) &&
          Object.getOwnPropertyNames(params[0][k]).length === 0,
      )
    );
  }
  if (method === "personal_sign" || method === "eth_sign") {
    return (
      params.length === 2 &&
      typeof params[0] === "string" &&
      typeof params[1] === "string" &&
      ((HEX_ADDRESS_OR_REDACTED_RE.test(params[0]) && HEX_DATA_RE.test(params[1])) ||
        (HEX_DATA_RE.test(params[0]) && HEX_ADDRESS_OR_REDACTED_RE.test(params[1])))
    );
  }
  if (/^eth_signTypedData(?:_v[134])?$/.test(method)) {
    if (
      params.length !== 2 ||
      typeof params[0] !== "string" ||
      !HEX_ADDRESS_OR_REDACTED_RE.test(params[0]) ||
      typeof params[1] !== "string" ||
      EMBEDDED_FAILURE_TEXT_RE.test(params[1])
    ) {
      return false;
    }
    const parsedTypedData = tryParseNestedJsonString(params[1]);
    return parsedTypedData !== undefined && isValidEip712TypedData(parsedTypedData);
  }
  if (method === "wallet_getCapabilities" || method === "wallet_getPermissions") {
    if (params.length === 1) {
      return typeof params[0] === "string" && HEX_ADDRESS_OR_REDACTED_RE.test(params[0]);
    }
    if (method === "wallet_getCapabilities" && params.length === 2) {
      return (
        typeof params[0] === "string" &&
        HEX_ADDRESS_OR_REDACTED_RE.test(params[0]) &&
        Array.isArray(params[1]) &&
        params[1].every(isBenignChainIdValue)
      );
    }
    return false;
  }
  if (method === "wallet_sendCalls") {
    if (params.length !== 1 || !isPlainObject(params[0])) return false;
    const p = params[0];
    const allowed = new Set(["version", "chainId", "from", "calls", "atomicRequired", "capabilities", "id"]);
    if (!Object.getOwnPropertyNames(p).every((k) => allowed.has(k))) return false;
    if (p.version !== undefined && (typeof p.version !== "string" || !/^[0-9.]+$/.test(p.version))) return false;
    if (p.chainId !== undefined && !isBenignChainIdValue(p.chainId)) return false;
    if (p.from !== undefined && !(typeof p.from === "string" && HEX_ADDRESS_OR_REDACTED_RE.test(p.from))) return false;
    if (p.atomicRequired !== undefined && typeof p.atomicRequired !== "boolean") return false;
    if (p.id !== undefined && !(typeof p.id === "string" && /^[a-zA-Z0-9._-]{1,128}$/.test(p.id))) return false;
    if (p.capabilities !== undefined) {
      if (
        !isPlainObject(p.capabilities) ||
        !Object.getOwnPropertyNames(p.capabilities).every((capKey) => {
          if (!/^[a-zA-Z0-9_]+$/.test(capKey)) return false;
          const capVal = (p.capabilities as Record<string, unknown>)[capKey];
          if (capVal === undefined) return true;
          if (!isPlainObject(capVal)) return false;
          return Object.getOwnPropertyNames(capVal).every((k) => {
            const v = capVal[k];
            if (v === undefined) return true;
            if (k === "url") return typeof v === "string" && HTTP_OR_WS_URL_RE.test(v);
            if (k === "optional") return typeof v === "boolean";
            return false;
          });
        })
      ) {
        return false;
      }
    }
    if (
      !Array.isArray(p.calls) ||
      !p.calls.every(
        (c) =>
          isPlainObject(c) &&
          Object.getOwnPropertyNames(c).every((k) => k === "to" || k === "data" || k === "value") &&
          (c.to === undefined || (typeof c.to === "string" && HEX_ADDRESS_OR_REDACTED_RE.test(c.to))) &&
          (c.data === undefined || (typeof c.data === "string" && HEX_DATA_RE.test(c.data))) &&
          (c.value === undefined || isBenignQuantity(c.value)),
      )
    ) {
      return false;
    }
    return true;
  }
  return false;
}

const JSON_RPC_ID_STR_RE = /^(?:0x[0-9a-fA-F]{1,64}|[a-zA-Z0-9._-]{1,64})$/;

function isJsonRpcRequestPayload(value: unknown): boolean {
  if (!isPlainObject(value)) {
    return false;
  }
  const keys = Object.getOwnPropertyNames(value);
  if (
    typeof value.method !== "string" ||
    !/^[a-zA-Z0-9_]+$/.test(value.method) ||
    SUBSCRIPTION_METHOD_RE.test(value.method)
  ) {
    return false;
  }
  if (!keys.every((key) => JSON_RPC_REQUEST_KEYS.has(key))) {
    return false;
  }
  if (value.jsonrpc !== undefined && value.jsonrpc !== "2.0") {
    return false;
  }
  if (
    value.id !== undefined &&
    !(
      (typeof value.id === "number" && Number.isFinite(value.id)) ||
      (typeof value.id === "string" && JSON_RPC_ID_STR_RE.test(value.id))
    )
  ) {
    return false;
  }
  if (!isValidOutgoingJsonRpcParams(value.method, value.params)) {
    return false;
  }
  if (value.chainId !== undefined && !isBenignChainIdValue(value.chainId)) {
    return false;
  }
  if (
    value.origin !== undefined &&
    !(typeof value.origin === "string" && /^https?:\/\/[^\s/]+\/?$/.test(value.origin))
  ) {
    return false;
  }
  return true;
}

function isJsonRpcRequestBatch(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0 && value.every(isJsonRpcRequestPayload);
}

function tryParseNestedJsonString(value: string): unknown | undefined {
  const trimmed = value.trim();
  if (!((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]")))) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return typeof parsed === "object" && parsed !== null ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function collectInspectableNestedEntries(record: Record<string, unknown>): Array<[string, unknown]> {
  const entries: Array<[string, unknown]> = [];
  const seenKeys = new Set<string>();
  const pushNestedValue = (key: string, val: unknown, depth = 0) => {
    if (val === undefined || val === null) return;
    if (depth > 8) {
      throw new Error("Nested error inspection depth exceeded");
    }
    const isOutgoingRequestField =
      OUTGOING_JSON_RPC_REQUEST_FIELD_KEYS.has(key) || (key === "body" && isViemErrorRecord(record));
    if (isOutgoingRequestField && (isJsonRpcRequestPayload(val) || isJsonRpcRequestBatch(val))) {
      return;
    }
    if (isNonEmptyBinaryLikeValue(val)) {
      entries.push([key, val]);
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) {
        pushNestedValue(key, item, depth + 1);
      }
      return;
    }
    if (
      (typeof val === "number" || typeof val === "bigint") &&
      !BENIGN_NUMERIC_FIELD_KEYS.has(key) &&
      !/code$/i.test(key) &&
      !/status/i.test(key) &&
      val !== 4001 &&
      val !== 4001n
    ) {
      entries.push([key, val]);
      return;
    }
    if (typeof val === "object") {
      entries.push([key, val]);
      return;
    }
    if (typeof val === "string") {
      const parsed = tryParseNestedJsonString(val);
      if (parsed !== undefined) {
        pushNestedValue(key, parsed, depth + 1);
      } else if (
        !/code$/i.test(key) &&
        !(key === "id" && record.jsonrpc === "2.0" && JSON_RPC_ID_STR_RE.test(val.trim())) &&
        !isBenignStringField(key, val, record) &&
        (depth > 0 || (key !== "message" && key !== "shortMessage" && key !== "details"))
      ) {
        entries.push([key, val]);
      }
    }
  };
  const addKey = (key: string) => {
    if (seenKeys.has(key) || isBenignMetadataKey(record, key)) return;
    seenKeys.add(key);
    pushNestedValue(key, record[key]);
  };

  // Include own properties and non-method prototype getters (e.g. Response, ErrorEvent, AbortSignal, custom Error subclasses).
  for (const key of collectInspectableKeys(record)) {
    addKey(key);
  }
  return entries;
}

function isRevertedReceiptStatus(value: unknown): boolean {
  if (value === 0 || value === 0n || value === false) {
    return true;
  }
  if (typeof value === "string") {
    const trimmed = value.trim().toLowerCase();
    return /^0x0+$/.test(trimmed) || trimmed === "0" || trimmed === "false" || trimmed === "reverted";
  }
  return isFailureStatus(value);
}

const WALLETCONNECT_USER_REJECTION_CODES = new Set<unknown>([5000, "5000", 5001, "5001", 5002, "5002", 5003, "5003"]);

function isExplicitRevertEvidenceKey(key: string): boolean {
  return /revert/i.test(key) || /^returnData$/i.test(key);
}

const BENIGN_ERROR_NAMES = new Set([
  "Error",
  "TypeError",
  "DOMException",
  "AbortError",
  "UserRejectedRequestError",
  "Provider.UserRejectedRequestError",
  "ContractFunctionExecutionError",
  "TransactionExecutionError",
  "EstimateGasExecutionError",
  "CallExecutionError",
  "RpcRequestError",
  "UnknownRpcError",
  "ProviderRpcError",
  "EthereumProviderError",
  "EthereumRpcError",
  "PrivyError",
  "PrivyClientError",
  "PrivyProviderError",
  "WalletConnectError",
]);

function isNonEmptyRevertValue(val: unknown): boolean {
  if (val === true) return true;
  if (typeof val === "number") return val !== 0;
  if (typeof val === "bigint") return val !== 0n;
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed.length > 0 && trimmed.toLowerCase() !== "0x";
  }
  if (isNonEmptyBinaryLikeValue(val)) return true;
  if (Array.isArray(val)) {
    return val.some(isNonEmptyRevertValue);
  }
  if (typeof val === "object" && val !== null) {
    return collectInspectableKeys(val as Record<string, unknown>).size > 0;
  }
  return false;
}

function hasNon4001ErrorCodeOrRevertData(
  arg: unknown,
  visited = new WeakSet<object>(),
  allowWalletConnectRejectionCode = false,
  isReceiptContext = false,
): boolean {
  if (typeof arg === "number") {
    return arg !== 4001;
  }
  if (typeof arg === "bigint") {
    return arg !== 4001n;
  }
  if (typeof arg === "string") {
    if (/^0x[0-9a-fA-F]+$/.test(arg.trim())) {
      return true;
    }
    const parsed = tryParseNestedJsonString(arg);
    if (parsed !== undefined) {
      return hasNon4001ErrorCodeOrRevertData(parsed, visited, allowWalletConnectRejectionCode, isReceiptContext);
    }
    if (arg.includes("\n")) {
      for (const line of arg.split("\n")) {
        const lineParsed = tryParseNestedJsonString(line);
        if (
          lineParsed !== undefined &&
          hasNon4001ErrorCodeOrRevertData(lineParsed, visited, allowWalletConnectRejectionCode, isReceiptContext)
        ) {
          return true;
        }
      }
    }
    return false;
  }
  if (typeof arg !== "object" || arg === null) {
    return false;
  }
  if (visited.has(arg)) {
    return false;
  }
  visited.add(arg);

  try {
    if (isNonEmptyBinaryLikeValue(arg)) {
      return true;
    }
    if (Array.isArray(arg)) {
      return arg.some((item) => hasNon4001ErrorCodeOrRevertData(item, visited, false, isReceiptContext));
    }
    const record = arg as Record<string, unknown>;
    const isCode4001 = record.code === 4001 || record.code === "4001";
    const isDirectWalletConnectRejection =
      WALLETCONNECT_USER_REJECTION_CODES.has(record.code) &&
      ((typeof record.message === "string" && UNAMBIGUOUS_WALLET_REJECTION_TEXT_RE.test(record.message.trim())) ||
        (typeof record.details === "string" && UNAMBIGUOUS_WALLET_REJECTION_TEXT_RE.test(record.details.trim())));
    const isAllowedWalletConnectRejection =
      isDirectWalletConnectRejection ||
      (allowWalletConnectRejectionCode && WALLETCONNECT_USER_REJECTION_CODES.has(record.code));
    const isUnknownRpcWrappingRejection =
      record.name === "UnknownRpcError" &&
      record.code === -1 &&
      (isUnambiguousRejectionObject(record.cause) ||
        (record.cause === undefined &&
          isViemErrorRecord(record) &&
          typeof record.details === "string" &&
          UNAMBIGUOUS_WALLET_REJECTION_TEXT_RE.test(record.details.trim())));

    const isResponseLike =
      !isViemErrorRecord(record) &&
      ((typeof Response !== "undefined" && arg instanceof Response) ||
        "status" in record ||
        "statusText" in record ||
        "ok" in record);
    if ((isResponseLike && record.body !== undefined && record.body !== null) || isUninspectedStreamBody(arg)) {
      return true;
    }
    if (typeof record.name === "string") {
      const isViemCancelledContractRevert =
        record.name === "ContractFunctionRevertedError" && isSerializedViemUserCancelledRecord(record);
      if (!isViemCancelledContractRevert && !BENIGN_ERROR_NAMES.has(record.name)) {
        return true;
      }
    }
    if ("abiItem" in record || "errorName" in record) {
      return true;
    }
    if (isViemErrorRecord(record) && record.metaMessages !== undefined) {
      if (
        !Array.isArray(record.metaMessages) ||
        !record.metaMessages.every((m) => typeof m === "string") ||
        !hasOnlyValidViemTailLines(record.metaMessages.join("\n"), true)
      ) {
        return true;
      }
    }
    const rawReceipt = record.receipt;
    const receipt = typeof rawReceipt === "string" ? tryParseNestedJsonString(rawReceipt) : rawReceipt;
    if (
      typeof receipt === "object" &&
      receipt !== null &&
      !Array.isArray(receipt) &&
      isRevertedReceiptStatus((receipt as Record<string, unknown>).status)
    ) {
      return true;
    }

    const keys = collectInspectableKeys(record);
    const hasTxHash = "transactionHash" in record;

    for (const key of keys) {
      if (isBenignMetadataKey(record, key)) {
        continue;
      }
      const val = record[key];
      if (val === undefined || val === null || typeof val === "function") {
        continue;
      }
      if (key === "type") {
        if (val === "error") {
          return true;
        }
        continue;
      }
      if (/receipt$/i.test(key)) {
        const parsedReceipt = typeof val === "string" ? tryParseNestedJsonString(val) : val;
        if (
          typeof parsedReceipt === "object" &&
          parsedReceipt !== null &&
          !Array.isArray(parsedReceipt) &&
          isRevertedReceiptStatus((parsedReceipt as Record<string, unknown>).status)
        ) {
          return true;
        }
      }
      if (isExplicitRevertEvidenceKey(key) && isNonEmptyRevertValue(val)) {
        return true;
      }
      if (
        (val === true && /(?:revert|fail|error)/i.test(key)) ||
        (val === false && /(?:^ok$|success|succeeded)/i.test(key))
      ) {
        return true;
      }
      if (/status/i.test(key)) {
        if (isFailureStatus(val) || ((isReceiptContext || hasTxHash) && isRevertedReceiptStatus(val))) {
          return true;
        }
        continue;
      }
      if (/code$/i.test(key)) {
        if (key === "privyErrorCode") {
          if (val !== "transaction_failure") {
            return true;
          }
          continue;
        }
        if (key === "code") {
          if (!isCode4001 && !isAllowedWalletConnectRejection && !isUnknownRpcWrappingRejection) {
            return true;
          }
          continue;
        }
        if (val !== 4001 && val !== "4001") {
          return true;
        }
        continue;
      }
      if (
        (typeof val === "number" && !BENIGN_NUMERIC_FIELD_KEYS.has(key) && val !== 4001) ||
        (typeof val === "bigint" && !BENIGN_NUMERIC_FIELD_KEYS.has(key) && val !== 4001n)
      ) {
        return true;
      }
      if (typeof val === "string" && /^0x[0-9a-fA-F]+$/.test(val)) {
        if (key === "chainId" && /^0x[0-9a-fA-F]{1,16}$/.test(val)) {
          continue;
        }
        if (key === "id" && record.jsonrpc === "2.0" && /^0x[0-9a-fA-F]{1,64}$/.test(val)) {
          continue;
        }
        return true;
      }
      if (isNonEmptyBinaryLikeValue(val)) {
        return true;
      }
      if (
        Array.isArray(val) &&
        val.some(
          (v) =>
            (typeof v === "number" && !BENIGN_NUMERIC_FIELD_KEYS.has(key) && v !== 4001) ||
            (typeof v === "bigint" && !BENIGN_NUMERIC_FIELD_KEYS.has(key) && v !== 4001n) ||
            (typeof v === "string" && /^0x[0-9a-fA-F]+$/.test(v)) ||
            isNonEmptyBinaryLikeValue(v),
        )
      ) {
        return true;
      }
    }

    for (const [nestedKey, nested] of collectInspectableNestedEntries(record)) {
      // Viem wraps WalletConnect's 5000-5003 rejections inside a code-4001 UserRejectedRequestError
      // (for 5000) or UnknownRpcError(-1) (for 5001-5003); allow those codes on that immediate cause
      // while still checking for revert data / HTTP errors.
      const allowWcCodeOnChild = nestedKey === "cause" && (isCode4001 || isUnknownRpcWrappingRejection);
      const childIsReceipt = isReceiptContext || /receipt$/i.test(nestedKey);
      if (hasNon4001ErrorCodeOrRevertData(nested, visited, allowWcCodeOnChild, childIsReceipt)) {
        return true;
      }
    }
    return false;
  } catch {
    // Fail safe: if reading error metadata throws, never suppress or abandon the alert.
    return true;
  }
}

function extractNestedErrorTexts(value: unknown): string[] {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed && trimmed.toLowerCase() !== "0x" ? [trimmed] : [];
  }
  if (typeof value !== "object" || value === null) {
    return [];
  }
  const texts: string[] = [];
  const record = value as Record<string, unknown>;
  const hasRejectionDetails =
    typeof record.details === "string" && WALLET_REJECTION_TEXT_RE.test(record.details.trim());
  const isViemErr = isViemErrorRecord(record);

  const textKeys = collectInspectableKeys(record);

  for (const key of textKeys) {
    if (isBenignMetadataKey(record, key) || /code$/i.test(key)) {
      continue;
    }
    if (
      key === "id" &&
      record.jsonrpc === "2.0" &&
      typeof record.id === "string" &&
      JSON_RPC_ID_STR_RE.test(record.id.trim())
    ) {
      continue;
    }
    if (
      key === "shortMessage" &&
      isViemErr &&
      hasRejectionDetails &&
      (record[key] === "RPC Request failed." || record[key] === "An unknown RPC error occurred.")
    ) {
      continue;
    }
    const field = record[key];
    if (typeof field === "string") {
      const trimmed = field.trim();
      if (
        trimmed &&
        trimmed.toLowerCase() !== "0x" &&
        !isBenignStringField(key, trimmed, record) &&
        tryParseNestedJsonString(trimmed) === undefined
      ) {
        texts.push(trimmed);
      }
    } else if (Array.isArray(field)) {
      for (const item of field) {
        if (typeof item === "string") {
          const trimmed = item.trim();
          if (
            trimmed &&
            trimmed.toLowerCase() !== "0x" &&
            !isBenignStringField(key, trimmed, record) &&
            tryParseNestedJsonString(trimmed) === undefined
          ) {
            texts.push(trimmed);
          }
        }
      }
    }
  }
  return texts;
}

function hasUnrelatedNestedErrorMessage(
  arg: unknown,
  isAllowedMessage: (msg: string) => boolean,
  visited = new WeakSet<object>(),
): boolean {
  if (typeof arg !== "object" || arg === null) {
    return false;
  }
  if (visited.has(arg)) {
    return false;
  }
  visited.add(arg);

  try {
    if (Array.isArray(arg)) {
      return arg.some((item) => hasUnrelatedNestedErrorMessage(item, isAllowedMessage, visited));
    }
    const record = arg as Record<string, unknown>;
    for (const rootText of extractNestedErrorTexts(record)) {
      if (!isAllowedMessage(rootText)) {
        return true;
      }
    }
    for (const [, nested] of collectInspectableNestedEntries(record)) {
      for (const nestedText of extractNestedErrorTexts(nested)) {
        if (!isAllowedMessage(nestedText)) {
          return true;
        }
      }
      if (hasUnrelatedNestedErrorMessage(nested, isAllowedMessage, visited)) {
        return true;
      }
    }
    return false;
  } catch {
    // Fail safe: if reading nested error properties throws, never suppress the alert.
    return true;
  }
}

function canSuppressNoiseArgs(
  rawArgs: readonly unknown[] | undefined,
  isAllowedNestedMessage: (msg: string) => boolean,
  prefixRe?: RegExp,
  allowWalletConnectContextPrefix = false,
): boolean {
  if (!hasSingleArgOrPrefix(rawArgs, prefixRe, allowWalletConnectContextPrefix)) {
    return false;
  }
  if (!rawArgs) {
    return true;
  }
  return !rawArgs.some(
    (arg) => hasNon4001ErrorCodeOrRevertData(arg) || hasUnrelatedNestedErrorMessage(arg, isAllowedNestedMessage),
  );
}

function hasSingleArgOrKnownWalletPrefix(rawArgs: readonly unknown[] | undefined): boolean {
  if (!rawArgs) return true;
  if (rawArgs.length === 1) return true;
  if (rawArgs.length === 2 && typeof rawArgs[0] === "string") {
    if (KNOWN_WALLET_LOG_PREFIXES.has(rawArgs[0].trim().toLowerCase())) {
      return true;
    }
  }
  if (rawArgs.length >= 2 && rawArgs.slice(0, -1).every(isWalletConnectPinoContextArg)) {
    return true;
  }
  return false;
}

function extractWalletErrorArg(rawArgs: readonly unknown[] | undefined): { found: boolean; arg: unknown } {
  if (!rawArgs || rawArgs.length === 0) return { found: false, arg: undefined };
  if (hasSingleArgOrKnownWalletPrefix(rawArgs)) {
    return { found: true, arg: rawArgs[rawArgs.length - 1] };
  }
  if (
    rawArgs.length === 4 &&
    rawArgs[0] === "Unhandled error:" &&
    (typeof rawArgs[2] === "string" || rawArgs[2] === undefined) &&
    (typeof rawArgs[3] === "number" || rawArgs[3] === undefined)
  ) {
    return { found: true, arg: rawArgs[1] };
  }
  return { found: false, arg: undefined };
}

export function shouldSuppressDiscordError(content: string, rawArgs?: readonly unknown[]): boolean {
  try {
    if (staleReloadPending) {
      return true;
    }
    const walletArg = extractWalletErrorArg(rawArgs);
    if (walletArg.found) {
      const errorArg = walletArg.arg;
      if (
        isUserRejectedWalletError(errorArg) &&
        !hasNon4001ErrorCodeOrRevertData(errorArg) &&
        !hasUnrelatedNestedErrorMessage(errorArg, isAllowedWalletRejectionMessage)
      ) {
        return true;
      }
      const errorRec =
        typeof errorArg === "object" && errorArg !== null ? (errorArg as Record<string, unknown>) : undefined;
      const errorMsg =
        errorRec !== undefined && typeof errorRec.message === "string"
          ? errorRec.message
          : errorRec !== undefined && isSerializedViemUserCancelledRecord(errorRec)
            ? (errorRec.shortMessage as string)
            : undefined;
      if (
        errorMsg !== undefined &&
        (isStandaloneViemUserCancelledBody(errorMsg) ||
          isUnambiguousWalletRejectionBody(errorMsg) ||
          isStandaloneEip11934001Body(errorMsg)) &&
        !hasNon4001ErrorCodeOrRevertData(errorArg) &&
        !hasUnrelatedNestedErrorMessage(
          errorArg,
          (msg) =>
            isStandaloneViemUserCancelledBody(msg) ||
            isUnambiguousWalletRejectionBody(msg) ||
            isStandaloneEip11934001Body(msg),
        )
      ) {
        return true;
      }
      if (
        typeof errorArg === "string" &&
        (isStandaloneViemUserCancelledBody(errorArg) ||
          isUnambiguousWalletRejectionBody(errorArg) ||
          isStandaloneEip11934001Body(errorArg))
      ) {
        return true;
      }
    }
    const body = extractDiscordAlertBody(content);
    const trimmedBody = body.trim();
    const isCleanAnalyticsSdkNoise =
      ANALYTICS_SDK_NOISE_BODY_RE.test(trimmedBody) &&
      !hasNon4001ErrorCodeOrRevertData(body) &&
      (!rawArgs ||
        !rawArgs.some(
          (arg) =>
            hasNon4001ErrorCodeOrRevertData(arg) ||
            hasUnrelatedNestedErrorMessage(
              arg,
              (msg) =>
                ANALYTICS_SDK_NOISE_BODY_RE.test(msg) ||
                ANALYTICS_SDK_REASON_RE.test(msg.replace(/^Analytics SDK:\s*/i, "")) ||
                msg === "AnalyticsSDKApiError",
            ),
        ));
    const domNestingSource =
      rawArgs && rawArgs.length >= 1 && typeof rawArgs[0] === "string" ? rawArgs[0].trim() : trimmedBody;
    const domNestingLines = domNestingSource.split("\n");
    const hasOnlyValidateDomNestingLines =
      VALIDATE_DOM_NESTING_LINE1_RE.test(domNestingLines[0]) &&
      domNestingLines.slice(1).every((line) => line.trim() === "" || /^[ \t]+at [^\n]+$/.test(line));
    const isCleanValidateDomNestingNoise =
      hasOnlyValidateDomNestingLines &&
      !hasNon4001ErrorCodeOrRevertData(body) &&
      (!rawArgs ||
        (rawArgs.length >= 1 &&
          typeof rawArgs[0] === "string" &&
          !rawArgs.some((arg) => hasNon4001ErrorCodeOrRevertData(arg)) &&
          rawArgs.length - 1 <= (rawArgs[0].match(/%[sdfoO]/g)?.length ?? 0) &&
          rawArgs
            .slice(1)
            .every(
              (arg) =>
                typeof arg === "string" &&
                (arg === "" ||
                  /^(?:<?[a-zA-Z][a-zA-Z0-9._-]*>?|#text|Text nodes|Whitespace text nodes)$/.test(arg.trim()) ||
                  arg ===
                    " Add a <tbody>, <thead> or <tfoot> to your code to match the DOM tree generated by the browser." ||
                  arg ===
                    " Make sure you don't have any extra whitespace between tags on each line of your source code." ||
                  /^ See [a-zA-Z0-9<> _.-]+$/.test(arg) ||
                  (arg.includes("at ") &&
                    arg
                      .split("\n")
                      .every((line, idx) => (idx === 0 && line === "") || /^[ \t]+at [^\n]+$/.test(line)))),
            )));
    if (
      (INLINED_TELEMETRY_BODY_RE.test(trimmedBody) &&
        canSuppressNoiseArgs(rawArgs, (msg) => INLINED_TELEMETRY_BODY_RE.test(msg))) ||
      isCleanAnalyticsSdkNoise ||
      isCleanValidateDomNestingNoise
    ) {
      return true;
    }
    const isEmptyRejectionArgs =
      !rawArgs || rawArgs.every((arg) => arg === undefined || arg === null || typeof arg === "string");
    if (
      (EMPTY_UNHANDLED_REJECTION_BODY_RE.test(body) && isEmptyRejectionArgs) ||
      (CLOSED_CONNECTION_REJECTION_BODY_RE.test(body) &&
        canSuppressNoiseArgs(rawArgs, (msg) => CLOSED_CONNECTION_REASON_RE.test(msg), UNHANDLED_REJECTION_PREFIX_RE)) ||
      (CONNECTION_INTERRUPTED_BODY_RE.test(body) &&
        canSuppressNoiseArgs(
          rawArgs,
          (msg) => CONNECTION_INTERRUPTED_REASON_RE.test(msg),
          UNHANDLED_REJECTION_PREFIX_RE,
          true,
        )) ||
      (CANNOT_SAFE_JSON_PARSE_BODY_RE.test(body) &&
        canSuppressNoiseArgs(
          rawArgs,
          (msg) => CANNOT_SAFE_JSON_PARSE_REASON_RE.test(msg),
          UNHANDLED_REJECTION_PREFIX_RE,
          true,
        )) ||
      (METAMASK_IS_UNLOCKED_BODY_RE.test(body) &&
        canSuppressNoiseArgs(rawArgs, (msg) => METAMASK_IS_UNLOCKED_BODY_RE.test(msg))) ||
      (COOP_CHECK_BODY_RE.test(body) &&
        canSuppressNoiseArgs(
          rawArgs,
          (msg) => COOP_CHECK_BODY_RE.test(msg) || COOP_REASON_RE.test(msg),
          COOP_CHECK_PREFIX_RE,
        )) ||
      (isStandaloneViemUserCancelledBody(body) &&
        canSuppressNoiseArgs(rawArgs, isStandaloneViemUserCancelledBody, CANCELLATION_PREFIX_RE)) ||
      (isUnambiguousWalletRejectionBody(body) &&
        canSuppressNoiseArgs(
          rawArgs,
          (msg) => isStandaloneViemUserCancelledBody(msg) || isUnambiguousWalletRejectionBody(msg),
          CANCELLATION_PREFIX_RE,
        )) ||
      (isWalletConnectPinoNoiseBody(body) &&
        canSuppressNoiseArgs(
          rawArgs,
          (msg) =>
            isWalletConnectPinoNoiseBody(msg) ||
            WALLETCONNECT_PINO_NOISE_MSG_RE.test(msg) ||
            isUnambiguousWalletRejectionBody(msg),
        )) ||
      (isWalletConnectContextNoiseBody(body) &&
        canSuppressNoiseArgs(
          rawArgs,
          (msg) =>
            isWalletConnectPinoNoiseBody(msg) ||
            WALLETCONNECT_PINO_NOISE_MSG_RE.test(msg) ||
            isUnambiguousWalletRejectionBody(msg),
          undefined,
          true,
        )) ||
      (isStandaloneEip11934001Body(body) &&
        canSuppressNoiseArgs(
          rawArgs,
          (msg) => isAllowedWalletRejectionMessage(msg) || isStandaloneEip11934001Body(msg),
          CANCELLATION_PREFIX_RE,
        ))
    ) {
      return true;
    }
    return false;
  } catch {
    // Never throw out of suppression checks into the outer logger catch (which would drop the alert).
    return false;
  }
}

export interface GlobalErrorHandlerOptions {
  targetWindow?: Window;
  origin?: string;
  reload?: () => void;
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  buildId?: string;
  now?: () => number;
}

/**
 * Registers window-level listeners for Vite preload failures, unhandled errors, and unhandled
 * promise rejections. Only triggers a guarded reload for recognized stale-chunk failures and
 * never cancels vite:preloadError (which would resolve React.lazy imports to undefined).
 */
export function registerGlobalErrorHandlers(options: GlobalErrorHandlerOptions = {}): () => void {
  const targetWindow = options.targetWindow ?? window;
  const now = options.now ?? Date.now;

  const attemptRecovery = () => tryReloadForStaleChunk(now(), options.reload, options.storage, options.buildId);

  const onVitePreloadError = (event: Event) => {
    const payload = (event as Event & { payload?: unknown }).payload;
    if (!isStaleChunkError(payload, options.origin)) {
      return;
    }
    // Intentionally do NOT call event.preventDefault(): in Vite 6, preventing the default
    // suppresses the rethrow and resolves dynamic imports to `undefined`, causing React.lazy
    // to throw a secondary `Cannot read properties of undefined (reading 'default')` error
    // before window.location.reload() unloads the page. Setting staleReloadPending inside
    // attemptRecovery silences the rethrown stale-chunk error during unload.
    attemptRecovery();
  };

  const onWindowError = (event: ErrorEvent) => {
    if (isStaleChunkReloadPending()) {
      event.preventDefault();
      return;
    }
    const isStale = isStaleChunkError(event.error, options.origin) || isStaleChunkError(event.message, options.origin);
    if (isStale && attemptRecovery()) {
      event.preventDefault();
      return;
    }
    console.error("Unhandled error:", event.error ?? event.message, event.filename, event.lineno);
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    if (event.reason === undefined || event.reason === null) {
      return;
    }
    if (isStaleChunkReloadPending()) {
      event.preventDefault();
      return;
    }
    if (isStaleChunkError(event.reason, options.origin) && attemptRecovery()) {
      event.preventDefault();
      return;
    }
    console.error("Unhandled rejection:", event.reason);
  };

  targetWindow.addEventListener("vite:preloadError", onVitePreloadError);
  targetWindow.addEventListener("error", onWindowError);
  targetWindow.addEventListener("unhandledrejection", onUnhandledRejection);

  return () => {
    targetWindow.removeEventListener("vite:preloadError", onVitePreloadError);
    targetWindow.removeEventListener("error", onWindowError);
    targetWindow.removeEventListener("unhandledrejection", onUnhandledRejection);
  };
}

export interface DiscordLoggingOptions {
  origin?: string;
  reload?: () => void;
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  buildId?: string;
  now?: () => number;
  isDevOverride?: () => boolean;
}

// Discord webhook for logging site-wide errors
export const activateDiscordLogging = (options: DiscordLoggingOptions = {}) => {
  const originalConsoleError = console.error;
  const checkIsDev = options.isDevOverride ?? isDev;
  const now = options.now ?? Date.now;

  // biome-ignore lint/suspicious/noExplicitAny:
  console.error = (...args: any[]) => {
    // Keep printing errors in the console
    originalConsoleError.apply(console, args);

    try {
      if (!checkIsDev()) {
        if (isStaleChunkReloadPending()) {
          return;
        }

        if (
          args.some((arg) => isStaleChunkError(arg, options.origin)) &&
          tryReloadForStaleChunk(now(), options.reload, options.storage, options.buildId)
        ) {
          return;
        }

        const commitPrefix = `🚨 ${(deployedCommitHash() ?? "").slice(0, 7)} Console error on`;
        const rawContent =
          `${commitPrefix} ${window.location.href}:\n${args.map((a) => safeSerializeErrorArg(a, false)).join(" ")}`
            // Prevent discord link previews
            .replace(/(https?:\/\/[^\s]+)/g, "<$1>")
            // Hide wallet addresses
            .replace(/0x[a-fA-F0-9]{40}(?=[^a-fA-F0-9]|$)/g, "ADDR");

        if (shouldSuppressDiscordError(rawContent, args)) {
          return;
        }

        // Send to Discord (redact structured keys, tuples, nested JSON, credentials, cookies, pairing URIs, and RPC URL paths before serialization)
        const safePageUrl = redactUrlForDiscord(window.location.href, false);
        const outboundBody = serializeArgsForOutbound(args);
        const outboundContent = `${commitPrefix} <${safePageUrl}>:\n${outboundBody}`
          .replace(/(?<!<)(https?:\/\/[^\s<>"'\\]+)(?!>)/g, "<$1>")
          .replace(/0x[a-fA-F0-9]{40}(?=[^a-fA-F0-9]|$)/g, "ADDR");

        fetch(`${API_SERVICES.pinto}/proxy/ui-errors`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: outboundContent.slice(0, 1950),
          }),
        }).catch(() => {});
      }
    } catch {
      // Never allow error reporting itself to throw into caller catch blocks
    }
  };

  return () => {
    console.error = originalConsoleError;
  };
};
