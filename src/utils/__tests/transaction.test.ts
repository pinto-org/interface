import {
  DEFAULT_GAS_BUFFER_PERCENT,
  MAX_SAFE_TX_CALLDATA_BYTES,
  MAX_TX_GAS_LIMIT,
  PerTxGasLimitError,
  applyGasBuffer,
  formatTransactionError,
  getHexByteLength,
  getMaxTxGasLimit,
  isPerTxGasLimitError,
} from "@/utils/transaction";
import {
  ContractFunctionRevertedError,
  HttpRequestError,
  InternalRpcError,
  RpcRequestError,
  createPublicClient,
  createWalletClient,
  custom,
  encodeErrorResult,
  parseAbi,
} from "viem";
import { base } from "viem/chains";
import { getContractError } from "viem/utils";
import { describe, expect, it } from "vitest";

const testAbi = parseAbi(["function farm(bytes[] calls)", "error CustomRevert(string reason)"]);

describe("transaction utilities", () => {
  describe("getHexByteLength", () => {
    it("returns byte count for valid 0x-prefixed hex strings", () => {
      expect(getHexByteLength("0x")).toBe(0);
      expect(getHexByteLength("0xdeadbeef")).toBe(4);
      expect(getHexByteLength(`0x${"ab".repeat(32)}`)).toBe(32);
    });

    it("returns 0 for non-0x strings", () => {
      expect(getHexByteLength("deadbeef" as `0x${string}`)).toBe(0);
    });
  });

  describe("getMaxTxGasLimit", () => {
    it("returns EIP-7825 cap for Ethereum mainnet, Base, and Base forks", () => {
      expect(getMaxTxGasLimit(1)).toBe(MAX_TX_GAS_LIMIT);
      expect(getMaxTxGasLimit(8453)).toBe(MAX_TX_GAS_LIMIT);
      expect(getMaxTxGasLimit(1337)).toBe(MAX_TX_GAS_LIMIT);
      expect(getMaxTxGasLimit(41337)).toBe(MAX_TX_GAS_LIMIT);
    });

    it("returns undefined for Arbitrum and unknown chains", () => {
      expect(getMaxTxGasLimit(42161)).toBeUndefined();
      expect(getMaxTxGasLimit(undefined)).toBeUndefined();
    });
  });

  describe("applyGasBuffer", () => {
    it("applies the default 160% buffer for normal estimates", () => {
      expect(DEFAULT_GAS_BUFFER_PERCENT).toBe(160n);
      expect(applyGasBuffer(100_000n)).toBe(160_000n);
    });

    it("caps buffered gas at EIP-7825 MAX_TX_GAS_LIMIT (16,777,216) when not strict", () => {
      expect(MAX_TX_GAS_LIMIT).toBe(16_777_216n);
      // 12,000,000 * 1.6 = 19,200,000 > 16,777,216 -> clamped to 16,777,216
      expect(applyGasBuffer(12_000_000n)).toBe(MAX_TX_GAS_LIMIT);
      // Boundary: exact cap stays at cap
      expect(applyGasBuffer(MAX_TX_GAS_LIMIT)).toBe(MAX_TX_GAS_LIMIT);
    });

    it("throws when strict is true and buffered gas would exceed MAX_TX_GAS_LIMIT", () => {
      expect(() => applyGasBuffer(12_000_000n, { maxGasLimit: MAX_TX_GAS_LIMIT, strict: true })).toThrow(
        /buffered gas.*exceeds the network per-transaction limit/i,
      );
      expect(applyGasBuffer(10_000_000n, { maxGasLimit: MAX_TX_GAS_LIMIT, strict: true })).toBe(16_000_000n);
    });

    it("does not apply an EIP-7825 cap when maxGasLimit is undefined (e.g. Arbitrum)", () => {
      expect(applyGasBuffer(12_000_000n, { maxGasLimit: getMaxTxGasLimit(42161) })).toBe(19_200_000n);
    });

    it("throws on non-positive estimates", () => {
      expect(() => applyGasBuffer(0n)).toThrow(/no usable estimate/i);
      expect(() => applyGasBuffer(-1n)).toThrow(/no usable estimate/i);
    });

    it("throws when raw estimate already exceeds MAX_TX_GAS_LIMIT", () => {
      expect(() => applyGasBuffer(MAX_TX_GAS_LIMIT + 1n)).toThrow(/exceeds the network per-transaction limit/i);
    });

    it("keeps MAX_SAFE_TX_CALLDATA_BYTES safely below op-geth 128 KiB txpool limit", () => {
      expect(MAX_SAFE_TX_CALLDATA_BYTES).toBe(96 * 1024);
      expect(MAX_SAFE_TX_CALLDATA_BYTES).toBeLessThan(128 * 1024);
    });
  });

  describe("formatTransactionError", () => {
    it("identifies real Viem-wrapped MetaMask -32603 HTTP client errors with neutral guidance", () => {
      const rpcErr = new InternalRpcError(
        new RpcRequestError({
          body: {},
          error: { code: -32603, message: "RPC endpoint returned HTTP client error." },
          url: "https://metamask.example",
        }),
      );
      const viemWrappedError = getContractError(rpcErr, {
        abi: testAbi,
        address: "0x0000000000000000000000000000000000000001",
        functionName: "farm",
        args: [[]],
      });

      expect(viemWrappedError.shortMessage).toContain('The contract function "farm" reverted');

      const formatted = formatTransactionError(viemWrappedError);
      expect(formatted).toMatch(/rpc endpoint returned an http client error/i);
      expect(formatted).toMatch(/check your wallet or block explorer before retrying/i);
      expect(formatted).not.toMatch(/contract did not revert/i);
    });

    it("does NOT misclassify a genuine decoded contract revert whose reason matches RPC text", () => {
      const genuineRevert = new ContractFunctionRevertedError({
        abi: testAbi,
        functionName: "farm",
        data: encodeErrorResult({
          abi: testAbi,
          errorName: "CustomRevert",
          args: ["RPC endpoint returned HTTP client error."],
        }),
      });

      const formatted = formatTransactionError(genuineRevert);
      expect(formatted).toBe(genuineRevert.shortMessage);
      expect(formatted).not.toMatch(/switch your wallet's rpc/i);
    });

    it("does NOT misclassify a genuine estimateGas ExecutionRevertedError (code 3) as a network gas-limit error", async () => {
      const revertAbi = parseAbi(["error Error(string)"]);
      const revertData = encodeErrorResult({
        abi: revertAbi,
        errorName: "Error",
        args: ["transaction gas limit too high"],
      });
      const client = createPublicClient({
        transport: custom(
          {
            request: async (body) => {
              throw new RpcRequestError({
                url: "https://rpc.example",
                body,
                error: { code: 3, message: "execution reverted: transaction gas limit too high", data: revertData },
              });
            },
          },
          { retryCount: 0 },
        ),
      });

      const estimateErr = await client
        .estimateGas({ to: "0x0000000000000000000000000000000000000001" })
        .catch((err) => err);

      expect(isPerTxGasLimitError(estimateErr)).toBe(false);
      expect(formatTransactionError(estimateErr)).toBe(estimateErr.shortMessage);
    });

    it("does NOT misclassify a -32000/-32603 estimateGas revert carrying ABI-encoded revert data as a network gas-limit error", async () => {
      const revertAbi = parseAbi(["error Error(string)"]);
      const revertData = encodeErrorResult({
        abi: revertAbi,
        errorName: "Error",
        args: ["transaction gas limit too high"],
      });

      for (const payload of [revertData, { originalError: { data: revertData } }, { cause: { data: revertData } }]) {
        for (const code of [-32000, -32603]) {
          const client = createPublicClient({
            transport: custom(
              {
                request: async (body) => {
                  throw new RpcRequestError({
                    url: "https://rpc.example",
                    body,
                    error: {
                      code,
                      message: "VM Exception while processing transaction: revert transaction gas limit too high",
                      data: payload,
                    },
                  });
                },
              },
              { retryCount: 0 },
            ),
          });

          const estimateErr = await client
            .estimateGas({ to: "0x0000000000000000000000000000000000000001" })
            .catch((err) => err);

          expect(isPerTxGasLimitError(estimateErr)).toBe(false);
          expect(formatTransactionError(estimateErr)).toBe(estimateErr.shortMessage);
        }
      }
    });

    it("does NOT misclassify a writeContract -32603 explicit revert whose nested data was stripped by Viem", async () => {
      const account = "0x0000000000000000000000000000000000000001" as const;
      const revertAbi = parseAbi(["error Error(string)"]);
      const revertData = encodeErrorResult({
        abi: revertAbi,
        errorName: "Error",
        args: ["transaction gas limit too high"],
      });

      for (const message of [
        "execution reverted: transaction gas limit too high",
        "VM Exception while processing transaction: revert transaction gas limit too high",
      ]) {
        const walletClient = createWalletClient({
          chain: base,
          account,
          transport: custom(
            {
              request: async (body) => {
                if (body.method === "eth_chainId") return "0x2105";
                throw {
                  code: -32603,
                  message,
                  data: { originalError: { code: 3, message, data: revertData } },
                };
              },
            },
            { retryCount: 0 },
          ),
        });

        const writeErr = await walletClient
          .writeContract({
            abi: testAbi,
            address: account,
            functionName: "farm",
            args: [[]],
            gas: 100_000n,
          })
          .catch((err) => err);

        expect(isPerTxGasLimitError(writeErr)).toBe(false);
        expect(formatTransactionError(writeErr)).toBe(writeErr.shortMessage);
      }
    });

    it("does NOT misclassify a -32000/-32603 estimateGas VM Exception revert even without hex revert data", async () => {
      for (const code of [-32000, -32603]) {
        for (const message of [
          "VM Exception while processing transaction: revert transaction gas limit too high",
          "VM Exception while processing transaction: revert rate limit exceeded",
        ]) {
          const client = createPublicClient({
            transport: custom(
              {
                request: async (body) => {
                  throw new RpcRequestError({
                    url: "https://rpc.example",
                    body,
                    error: { code, message },
                  });
                },
              },
              { retryCount: 0 },
            ),
          });

          const estimateErr = await client
            .estimateGas({ to: "0x0000000000000000000000000000000000000001" })
            .catch((err) => err);

          expect(isPerTxGasLimitError(estimateErr)).toBe(false);
          expect(formatTransactionError(estimateErr)).toBe(estimateErr.shortMessage);
        }
      }
    });

    it("identifies real Viem HttpRequestError status 413 and 429 instances without misclassifying as gas limit", () => {
      const err413 = new HttpRequestError({
        url: "https://rpc.example",
        status: 413,
        details: "calldata exceeds per-transaction size limit",
      });
      const err429 = new HttpRequestError({ url: "https://rpc.example", status: 429 });

      expect(isPerTxGasLimitError(err413)).toBe(false);
      expect(isPerTxGasLimitError(err429)).toBe(false);
      expect(formatTransactionError(err413)).toMatch(/too large/i);
      expect(formatTransactionError(err429)).toMatch(/rate-limiting/i);
    });

    it("reports 16.78M only for structured EIP-7825 PerTxGasLimitError and keeps external RPC gas-limit errors chain-neutral", () => {
      expect(formatTransactionError(new Error("oversized data"))).toMatch(/too large/i);
      expect(formatTransactionError(new Error("Too Many Requests"))).toMatch(/rate-limiting/i);

      // Structured PerTxGasLimitError from applyGasBuffer knows the exact ceiling (including when wrapped as a cause).
      let eip7825Error: unknown;
      try {
        applyGasBuffer(MAX_TX_GAS_LIMIT + 1n);
      } catch (err) {
        eip7825Error = err;
      }
      expect(eip7825Error).toBeInstanceOf(PerTxGasLimitError);
      expect((eip7825Error as PerTxGasLimitError).maxGasLimit).toBe(MAX_TX_GAS_LIMIT);
      expect(isPerTxGasLimitError(eip7825Error)).toBe(true);
      expect(formatTransactionError(eip7825Error)).toMatch(/16\.78M gas/i);

      const wrappedEip7825Error = new Error("Outer failure", { cause: eip7825Error });
      expect(isPerTxGasLimitError(wrappedEip7825Error)).toBe(true);
      expect(formatTransactionError(wrappedEip7825Error)).toMatch(/16\.78M gas/i);

      let customCapError: unknown;
      try {
        applyGasBuffer(MAX_TX_GAS_LIMIT, { maxGasLimit: 10_000_000n });
      } catch (err) {
        customCapError = err;
      }
      expect(customCapError).toBeInstanceOf(PerTxGasLimitError);
      expect(isPerTxGasLimitError(customCapError)).toBe(true);
      expect(formatTransactionError(customCapError)).toMatch(/per-transaction gas limit/i);
      expect(formatTransactionError(customCapError)).not.toMatch(/16\.78M/i);

      // External RPC gas-limit messages are recognized symmetrically across chains without guessing cap numbers.
      const externalGasLimitErrors: unknown[] = [
        new Error("tx gas limit (19200000) exceeds max (16777216)"),
        new Error("transaction gas limit exceeds max (32000000)"),
        new Error("gas limit exceeds 16777216"),
        new Error("gas limit exceeds 32000000"),
        new Error("gas limit exceeds the maximum transaction gas limit (16777216)"),
        new Error("gas limit exceeds the per-transaction cap"),
        new Error("transaction gas limit (19200000) is greater than the cap (16777216)"),
        new Error("transaction gas limit (16777216) is greater than the cap (10000000)"),
        new Error("per-transaction gas limit (16777216) is greater than the cap (10000000)"),
        new Error("transaction gas limit exceeds 10000000 (submitted gas limit: 16777216)"),
        new Error("transaction gas limit too high (max: 16777216, tx: 19200000)"),
        new Error("Estimated gas 17000000 exceeds the network per-transaction limit (16777216)"),
        new Error("gas exceeds per-transaction gas limit of 16777216"),
        new RpcRequestError({
          url: "https://rpc.example",
          body: { method: "eth_estimateGas" },
          error: { code: -32000, message: "eth_estimateGas: gas exceeds per-transaction limit (16777216)" },
        }),
        new RpcRequestError({
          url: "https://rpc.example",
          body: { method: "eth_estimateGas" },
          error: { code: -32000, message: "gas limit exceeds maximum transaction gas limit (32000000)" },
        }),
      ];

      for (const err of externalGasLimitErrors) {
        expect(isPerTxGasLimitError(err)).toBe(true);
        const formatted = formatTransactionError(err);
        expect(formatted).toMatch(/per-transaction gas limit/i);
        expect(formatted).not.toMatch(/16\.78M/i);
      }

      // Non-gas RPC errors and ambiguous geth allowance errors must not be misclassified as network per-tx caps.
      const nonGasErrors: unknown[] = [
        new RpcRequestError({
          url: "https://rpc.example",
          body: { method: "eth_estimateGas" },
          error: { code: -32000, message: "eth_estimateGas: calldata exceeds per-transaction size limit" },
        }),
        new Error("eth_estimateGas: max fee per gas exceeds per-transaction fee limit"),
        new Error("max fee per gas limit exceeds 2"),
        new Error("gas required exceeds allowance (16777216)"),
        new Error("gas required exceeds allowance (32000000)"),
        new Error("gas limit exceeds allowance (32000000)"),
        new Error("gas limit exceeds block gas limit (30000000)"),
        new Error("transaction gas limit exceeds block gas limit"),
        new Error("tx gas limit exceeds allowance"),
      ];

      for (const err of nonGasErrors) {
        expect(isPerTxGasLimitError(err)).toBe(false);
        expect(formatTransactionError(err)).not.toMatch(/per-transaction gas limit/i);
      }
    });

    it("handles circular cause references safely", () => {
      const circular: Record<string, unknown> = { message: "Generic failure" };
      circular.cause = circular;
      expect(formatTransactionError(circular)).toBe("Generic failure");
    });

    it("preserves shortMessage for genuine contract reverts", () => {
      const err = {
        shortMessage: 'The contract function "farm" reverted with the following reason:\nSilo: Crate balance too low.',
        message: "Verbose viem message",
      };
      expect(formatTransactionError(err)).toBe(err.shortMessage);
    });

    it("returns plain string errors or fallback message for unknown errors", () => {
      expect(formatTransactionError("User rejected request")).toBe("User rejected request");
      expect(formatTransactionError(null, "Custom fallback")).toBe("Custom fallback");
      expect(formatTransactionError(undefined)).toBe("Transaction failed");
    });
  });
});
