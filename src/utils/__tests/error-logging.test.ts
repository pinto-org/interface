import {
  isStaleChunkErrorMessage,
  safeSerializeErrorArg,
  shouldSuppressDiscordError,
  tryReloadForStaleChunk,
} from "@/utils/error";
import { describe, expect, it, vi } from "vitest";

describe("Discord error filtering and stale-chunk recovery", () => {
  it("suppresses known external, wallet, empty-rejection, and stale-deploy chunk alert noise", () => {
    const noisyAlerts = [
      `🚨 0331f88 Console error on <https://pinto.money/>:\n'text/html' is not a valid JavaScript MIME type for module script '<https://pinto.money/assets/Landing-BKbB29ME.js>'.`,
      `🚨 c58b0f4 Console error on <https://pinto.money/silo?tab=orders>:\nUnhandled error: TypeError: 'text/html' is not a valid JavaScript MIME type for module script '<https://pinto.money/assets/ProtectedLayout-BgICZ5N-.js>'.`,
      `🚨 228326f Console error on <https://pinto.money/>:\nFailed to execute inlined telemetry script`,
      `🚨 228326f Console error on <https://pinto.money/>:\nUnhandled rejection: undefined`,
      `🚨 228326f Console error on <https://pinto.money/explorer/auto-convert>:\nUnhandled rejection: Connection interrupted while trying to subscribe`,
      `🚨 d274515 Console error on <https://pinto.money/>:\nUnhandled rejection: {"code":4001,"message":"wallet must has at least one account"}`,
      `🚨 d274515 Console error on <https://pinto.money/silo>:\nFailed to fetch dynamically imported module: <https://pinto.money/assets/Silo-123.js>`,
    ];

    for (const msg of noisyAlerts) {
      expect(shouldSuppressDiscordError(msg)).toBe(true);
    }
  });

  it("preserves actionable application errors", () => {
    const realAlerts = [
      `🚨 d274515 Console error on <https://pinto.money/silo>:\nUnhandled error: TypeError: Cannot read properties of undefined (reading 'bdv')`,
      `🚨 d274515 Console error on <https://pinto.money/field>:\nExecution reverted with reason: Silo: Crate balance too low.`,
      `🚨 d274515 Console error on <https://pinto.money/explorer/auto-convert>:\nUnhandled rejection: {"code":-32000,"message":"execution reverted"}`,
    ];

    for (const msg of realAlerts) {
      expect(shouldSuppressDiscordError(msg)).toBe(false);
    }
  });

  it("detects stale chunk module/CSS preload errors across browsers", () => {
    expect(
      isStaleChunkErrorMessage(
        "TypeError: 'text/html' is not a valid JavaScript MIME type for module script 'https://pinto.money/assets/Landing-BKbB29ME.js'.",
      ),
    ).toBe(true);
    expect(isStaleChunkErrorMessage("TypeError: Failed to fetch dynamically imported module")).toBe(true);
    expect(isStaleChunkErrorMessage("TypeError: Importing a module script failed.")).toBe(true);
    expect(isStaleChunkErrorMessage("TypeError: Cannot read properties of null")).toBe(false);
  });

  it("reloads once per cooldown window and prevents infinite reload loops", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    const reload = vi.fn();

    expect(tryReloadForStaleChunk(100_000, reload, storage)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);

    // Within 60s cooldown -> must NOT reload again
    expect(tryReloadForStaleChunk(120_000, reload, storage)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    // After 60s cooldown -> allowed to reload again
    expect(tryReloadForStaleChunk(165_000, reload, storage)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);

    // Restricted storage that throws -> refuses auto-reload so it cannot loop
    const throwingStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(tryReloadForStaleChunk(200_000, reload, throwingStorage)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("safely serializes errors, objects, null/undefined, and circular references", () => {
    expect(safeSerializeErrorArg(new Error("boom"))).toBe("boom");
    expect(safeSerializeErrorArg({ code: 4001 })).toBe('{"code":4001}');
    expect(safeSerializeErrorArg(undefined)).toBe("undefined");
    expect(safeSerializeErrorArg(null)).toBe("null");
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => safeSerializeErrorArg(circular)).not.toThrow();
  });
});
