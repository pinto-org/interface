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
  ...STALE_CHUNK_ERROR_PATTERNS,
  "Failed to execute inlined telemetry script",
  "Connection interrupted while trying to subscribe",
  "wallet must has at least one account",
  '"code":4001',
  "Unhandled rejection: undefined",
  "Unhandled rejection: null",
] as const;

export function safeSerializeErrorArg(arg: unknown): string {
  if (arg instanceof Error) return arg.message;
  if (typeof arg === "object" && arg !== null) {
    try {
      return JSON.stringify(arg);
    } catch {
      return String(arg);
    }
  }
  return String(arg);
}

export function isStaleChunkErrorMessage(message: string): boolean {
  return STALE_CHUNK_ERROR_PATTERNS.some((pattern) => message.includes(pattern));
}

export function shouldSuppressDiscordError(content: string): boolean {
  return WEBHOOK_BLACKLIST.some((pattern) => content.includes(pattern));
}

const STALE_CHUNK_RELOAD_KEY = "pinto.staleChunkReloadedAt";
const STALE_CHUNK_RELOAD_COOLDOWN_MS = 60_000;

/**
 * Triggers a single guarded reload when a stale open tab tries to load a replaced Vite chunk
 * after a new deployment. Uses sessionStorage cooldown so a broken asset can never cause a reload loop.
 */
export function tryReloadForStaleChunk(
  nowMs = Date.now(),
  reload: () => void = () => window.location.reload(),
  storage: Pick<Storage, "getItem" | "setItem"> | null = typeof window !== "undefined" ? window.sessionStorage : null,
): boolean {
  try {
    if (storage) {
      const lastRaw = storage.getItem(STALE_CHUNK_RELOAD_KEY);
      const lastMs = lastRaw ? Number(lastRaw) : 0;
      if (Number.isFinite(lastMs) && lastMs > 0 && nowMs - lastMs < STALE_CHUNK_RELOAD_COOLDOWN_MS) {
        return false;
      }
      storage.setItem(STALE_CHUNK_RELOAD_KEY, String(nowMs));
    }
  } catch {
    // Restricted storage environment — refuse to auto-reload without loop protection.
    return false;
  }

  reload();
  return true;
}

// Discord webhook for logging site-wide errors
export const activateDiscordLogging = () => {
  const originalConsoleError = console.error;

  // biome-ignore lint/suspicious/noExplicitAny:
  console.error = (...args: any[]) => {
    // Keep printing errors in the console
    originalConsoleError.apply(console, args);

    if (!isDev()) {
      const content =
        `🚨 ${(deployedCommitHash() ?? "").slice(0, 7)} Console error on ${window.location.href}:\n${args.map(safeSerializeErrorArg).join(" ")}`
          // Prevent discord link previews
          .replace(/(https?:\/\/[^\s]+)/g, "<$1>")
          // Hide wallet addresses
          .replace(/0x[a-fA-F0-9]{40}(?=[^a-fA-F0-9]|$)/g, "ADDR");

      if (shouldSuppressDiscordError(content)) {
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
  };
};
