import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PRIMARY_HOST = "base-mainnet.g.alchemy.com";
const BACKUP_HOST = "mainnet.base.org";

const rpcResponse = (status: number, body: object) =>
  new Response(JSON.stringify({ id: 1, jsonrpc: "2.0", ...body }), {
    status,
    headers: { "content-type": "application/json" },
  });

describe("Base RPC transport", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_ALCHEMY_API_KEY", "test-key");
    vi.stubEnv("VITE_CHAINS", "8453");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("uses the backup on an RPC outage and returns to the primary when it recovers", async () => {
    const fetchRpc = vi
      .fn<(url: string) => Promise<Response>>()
      .mockResolvedValueOnce(rpcResponse(429, { error: { code: 429, message: "Too many requests" } }))
      .mockResolvedValueOnce(rpcResponse(200, { result: "0x1234" }))
      .mockResolvedValueOnce(rpcResponse(200, { result: "0x5678" }));
    vi.stubGlobal("fetch", fetchRpc);
    const { baseNetwork, baseRpcTransport } = await import("../chains");
    const transport = baseRpcTransport({ chain: baseNetwork });

    await expect(transport.request({ method: "eth_call", params: [{}, "latest"] })).resolves.toBe("0x1234");
    await expect(transport.request({ method: "eth_call", params: [{}, "latest"] })).resolves.toBe("0x5678");
    expect(fetchRpc.mock.calls.map(([url]) => new URL(url).hostname)).toEqual([
      PRIMARY_HOST,
      BACKUP_HOST,
      PRIMARY_HOST,
    ]);
  });

  it("keeps transaction submission on the configured endpoint", async () => {
    const fetchRpc = vi
      .fn<(url: string) => Promise<Response>>()
      .mockImplementation(async () => rpcResponse(401, { error: { code: 401, message: "Unauthorized" } }));
    vi.stubGlobal("fetch", fetchRpc);
    const { baseNetwork, baseRpcTransport } = await import("../chains");
    const transport = baseRpcTransport({ chain: baseNetwork });

    await expect(transport.request({ method: "eth_sendRawTransaction", params: ["0x00"] })).rejects.toThrow();
    expect(fetchRpc.mock.calls.length).toBeGreaterThan(0);
    expect(fetchRpc.mock.calls.every(([url]) => new URL(url).hostname === PRIMARY_HOST)).toBe(true);
  });
});
