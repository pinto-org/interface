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

export const WEBHOOK_BLACKLIST = [
  "validateDOMNesting",
  "UserRejectedRequestError",
  `"level":50,"context":`,
  "User rejected the request",
  "AnalyticsSDKApiError",
  "Cannot safe json parse value of type undefined",
  "Failed to execute inlined telemetry script",
  "Connection interrupted while trying to subscribe",
  "wallet must has at least one account",
] as const;

const EMPTY_UNHANDLED_REJECTION_RE = /(?:^|\n)Unhandled rejection:\s*(?:undefined|null)\s*$/;
const TOP_LEVEL_EIP1193_4001_LINE_RE = /^\s*(?:Unhandled rejection:\s*)?\{[^{}]*"code"\s*:\s*4001(?=[,}\s])/;
const URL_IN_MESSAGE_RE = /https?:\/\/[^\s'"<>]+/g;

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

export function safeSerializeErrorArg(arg: unknown): string {
  if (typeof arg === "string") return arg;
  if (typeof arg === "bigint") return arg.toString();
  if (arg instanceof Error) {
    return typeof arg.message === "string" && arg.message.length > 0 ? arg.message : arg.name || "Error";
  }
  if (typeof arg === "object" && arg !== null) {
    try {
      const ancestors: unknown[] = [];
      const seenErrors = new WeakSet<Error>();
      const serialized = JSON.stringify(arg, function (this: unknown, _key: string, value: unknown) {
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

export function isUserRejectedWalletError(arg: unknown, visited = new WeakSet<object>()): boolean {
  if (typeof arg !== "object" || arg === null) {
    return false;
  }
  if (visited.has(arg)) {
    return false;
  }
  visited.add(arg);

  const record = arg as Record<string, unknown>;
  const code = record.code;
  if (code === 4001 || code === "4001") {
    return true;
  }
  // If an explicit non-4001 error code is present on this object (e.g. -32000 or 40010),
  // do not suppress it based on a nested cause/previous field.
  if (code !== undefined && code !== null) {
    return false;
  }

  if ("cause" in record && record.cause !== undefined) {
    return isUserRejectedWalletError(record.cause, visited);
  }
  return false;
}

function extractErrorMessage(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.message;
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    if (typeof record.message === "string") {
      return record.message;
    }
  }
  return "";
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
    const cleaned = rawUrl.replace(/[.,);:]+$/, "");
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

export function shouldSuppressDiscordError(content: string, rawArgs?: readonly unknown[]): boolean {
  if (staleReloadPending) {
    return true;
  }
  if (rawArgs?.some((arg) => isUserRejectedWalletError(arg))) {
    return true;
  }
  if (WEBHOOK_BLACKLIST.some((pattern) => content.includes(pattern))) {
    return true;
  }
  if (EMPTY_UNHANDLED_REJECTION_RE.test(content)) {
    return true;
  }
  const lines = content.split("\n");
  for (const line of lines) {
    if (TOP_LEVEL_EIP1193_4001_LINE_RE.test(line)) {
      return true;
    }
  }
  return false;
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

        const content =
          `🚨 ${(deployedCommitHash() ?? "").slice(0, 7)} Console error on ${window.location.href}:\n${args.map(safeSerializeErrorArg).join(" ")}`
            // Prevent discord link previews
            .replace(/(https?:\/\/[^\s]+)/g, "<$1>")
            // Hide wallet addresses
            .replace(/0x[a-fA-F0-9]{40}(?=[^a-fA-F0-9]|$)/g, "ADDR");

        if (shouldSuppressDiscordError(content, args)) {
          return;
        }

        // Send to Discord
        fetch(`${API_SERVICES.pinto}/proxy/ui-errors`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: content.slice(0, 1950),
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
