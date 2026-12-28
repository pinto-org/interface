// @vitest-environment jsdom

import { TokenValue } from "@/classes/TokenValue";
import ClaimRewards from "@/components/ClaimRewards";
import { useClaimRewards } from "@/hooks/useClaimRewards";
import useTransaction, { type UseTransactionParams } from "@/hooks/useTransaction";
import {
  MAX_SAFE_TX_CALLDATA_BYTES,
  MAX_TX_GAS_LIMIT,
  getHexByteLength,
  isTransactionErrorReported,
} from "@/utils/transaction";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { HttpRequestError, InternalRpcError, RpcRequestError, encodeFunctionData, parseAbi } from "viem";
import { getContractError } from "viem/utils";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  estimate: vi.fn(),
  write: vi.fn(),
  combineCalls: vi.fn<() => `0x${string}`[]>(() => []),
  grownStalkReward: undefined as TokenValue | undefined,
  earnedBeansBalance: undefined as TokenValue | undefined,
  isLoading: false,
  chainId: 1337,
  receiptSuccess: false,
  writeContractOptionsByCall: [] as Array<{ mutation?: { onError?: (error: unknown) => void } } | undefined>,
  toast: { dismiss: vi.fn(), error: vi.fn(), loading: vi.fn(), success: vi.fn() },
  account: "0x0000000000000000000000000000000000000001" as const,
}));
vi.mock("@wagmi/core", () => ({ estimateGas: (...args: unknown[]) => fixture.estimate(...args) }));
vi.mock("wagmi", () => ({
  useAccount: () => ({ address: fixture.account }),
  useChainId: () => fixture.chainId,
  useConfig: () => ({}),
  useWaitForTransactionReceipt: (params?: { hash?: string }) => ({
    isSuccess: Boolean(params?.hash && fixture.receiptSuccess),
    isLoading: false,
    data: params?.hash && fixture.receiptSuccess ? { transactionHash: params.hash } : undefined,
  }),
  useWriteContract: (options?: { mutation?: { onError?: (error: unknown) => void } }) => {
    fixture.writeContractOptionsByCall.push(options);
    const [hash, setHash] = React.useState<string | undefined>(undefined);
    return {
      writeContractAsync: async (...writeArgs: unknown[]) => {
        try {
          const result = await fixture.write(...writeArgs);
          setHash(result);
          return result;
        } catch (err) {
          options?.mutation?.onError?.(err);
          throw err;
        }
      },
      data: hash,
      isPending: false,
    };
  },
}));
vi.mock("@/hooks/useClearAllowances", () => ({ default: () => vi.fn() }));
vi.mock("@/utils/chain", () => ({ getExplorerLink: () => "", getOverrideAllowanceStateOverride: () => undefined }));
vi.mock("@/utils/wagmi/chains", () => ({ getIsProdNetwork: () => false }));
vi.mock("sonner", () => ({ toast: fixture.toast }));
vi.mock("@/generated/contractHooks", async () => {
  const { parseAbi } = await import("viem");
  return {
    beanstalkAddress: {
      1337: "0x0000000000000000000000000000000000000002",
      42161: "0x0000000000000000000000000000000000000002",
    },
    beanstalkAbi: parseAbi([
      "function plant()",
      "function mowMultiple(address account, address[] tokens)",
      "function farm(bytes[] calls)",
    ]),
  };
});
vi.mock("@/state/useFarmerSilo", () => ({
  useFarmerSilo: () => ({
    deposits: new Map(),
    queryKeys: [],
    isLoading: fixture.isLoading,
    grownStalkReward: fixture.grownStalkReward,
    earnedBeansBalance: fixture.earnedBeansBalance,
  }),
}));
vi.mock("@/state/useSiloData", () => ({ useSiloData: () => ({ queryKeys: [] }) }));
vi.mock("@/state/useSunData", () => ({ useSunData: () => ({ raining: false }), useInvalidateSun: () => vi.fn() }));
vi.mock("@/state/useTokenData", () => ({
  default: () => ({
    mainToken: { address: "0x0000000000000000000000000000000000000003", symbol: "PINTO", logoURI: "" },
    whitelistedTokens: [],
    mayBeWhitelistedTokens: [],
  }),
}));
vi.mock("@/hooks/useFarmerActions", () => ({
  default: () => ({
    claimRewards: {
      enabled: true,
      outputs: {
        beanGain: TokenValue.ZERO,
        bdvGain: TokenValue.ZERO,
        stalkGain: TokenValue.ONE,
        seedGain: TokenValue.ZERO,
        podGain: TokenValue.ZERO,
      },
    },
    updateDeposits: {
      enabled: false,
      totalGains: {
        beanGain: TokenValue.ZERO,
        bdvGain: TokenValue.ZERO,
        stalkGain: TokenValue.ZERO,
        seedGain: TokenValue.ZERO,
        podGain: TokenValue.ZERO,
      },
    },
  }),
}));
vi.mock("@/lib/claim/depositUtils", () => ({
  generateCombineAndL2LCallData: () => fixture.combineCalls(),
}));
vi.mock("@/utils/analytics", () => ({ trackClick: () => vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));

let root: Root;
let container: HTMLDivElement;
let transaction: ReturnType<typeof useTransaction>;
let claim: ReturnType<typeof useClaimRewards>;

function Harness({ txParams = {} }: { txParams?: UseTransactionParams }) {
  transaction = useTransaction(txParams);
  claim = useClaimRewards();
  return null;
}

function renderHarness(txParams: UseTransactionParams = {}) {
  fixture.writeContractOptionsByCall = [];
  act(() => root.render(<Harness txParams={txParams} />));
}

beforeEach(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  fixture.estimate.mockReset();
  fixture.write.mockReset().mockResolvedValue("0x1234");
  fixture.combineCalls.mockReset().mockReturnValue([]);
  fixture.grownStalkReward = TokenValue.ONE;
  fixture.earnedBeansBalance = TokenValue.ZERO;
  fixture.isLoading = false;
  fixture.chainId = 1337;
  fixture.receiptSuccess = false;
  fixture.writeContractOptionsByCall = [];
  fixture.toast.dismiss.mockReset();
  fixture.toast.error.mockReset();
  fixture.toast.loading.mockReset();
  fixture.toast.success.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  container = document.createElement("div");
  root = createRoot(container);
  renderHarness();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const args = {
  address: "0x0000000000000000000000000000000000000002" as const,
  abi: parseAbi(["function run()"]),
  functionName: "run",
};

const farmAbi = parseAbi(["function farm(bytes[] calls)"]);

test.each(["ordinary", "claim"])("%s never sends after a revert, RPC error or zero estimate", async (route) => {
  for (const result of [new Error("execution reverted"), new Error("RPC unavailable"), 0n]) {
    if (typeof result === "bigint") fixture.estimate.mockResolvedValue(result);
    else fixture.estimate.mockRejectedValue(result);
    await act(async () => {
      await expect(
        route === "claim" ? claim.submitClaimRewards() : transaction.writeWithEstimateGas(args),
      ).rejects.toThrow();
    });
    expect(fixture.write).not.toHaveBeenCalled();
    expect(transaction.submitting).toBe(false);
    expect(claim.isSubmitting).toBe(false);
  }
});

test.each(["ordinary", "claim"])("%s sends after a valid estimate with the existing buffer", async (route) => {
  fixture.estimate.mockResolvedValue(100_000n);
  await act(async () => {
    await (route === "claim" ? claim.submitClaimRewards() : transaction.writeWithEstimateGas(args));
  });
  expect(fixture.write).toHaveBeenCalledOnce();
  expect(fixture.write.mock.calls[0][0].gas).toBe(160_000n);
});

test.each(["ordinary", "claim"])(
  "%s caps buffered gas at EIP-7825 MAX_TX_GAS_LIMIT (16,777,216) when 1.6x buffer would exceed it",
  async (route) => {
    fixture.estimate.mockResolvedValue(12_000_000n);
    await act(async () => {
      await (route === "claim" ? claim.submitClaimRewards() : transaction.writeWithEstimateGas(args));
    });
    expect(fixture.write).toHaveBeenCalledOnce();
    expect(fixture.write.mock.calls[0][0].gas).toBe(MAX_TX_GAS_LIMIT);
  },
);

test.each(["ordinary", "claim"])("%s refuses to send when raw gas estimate exceeds MAX_TX_GAS_LIMIT", async (route) => {
  fixture.estimate.mockResolvedValue(MAX_TX_GAS_LIMIT + 1n);
  await act(async () => {
    await expect(
      route === "claim" ? claim.submitClaimRewards() : transaction.writeWithEstimateGas(args),
    ).rejects.toThrow(/per-transaction.*limit/i);
  });
  expect(fixture.write).not.toHaveBeenCalled();
  expect(fixture.toast.error).toHaveBeenCalledWith(expect.stringMatching(/16\.78M gas/i));
});

test("non-EIP-7825 chains (Arbitrum 42161) are not capped at 16,777,216", async () => {
  fixture.chainId = 42161;
  renderHarness();
  fixture.estimate.mockResolvedValue(12_000_000n);

  await act(async () => {
    await transaction.writeWithEstimateGas(args);
  });

  expect(fixture.write).toHaveBeenCalledOnce();
  expect(fixture.write.mock.calls[0][0].gas).toBe(19_200_000n);
});

test("claim passes explicit account, chainId, and blockTag to estimateGas", async () => {
  fixture.estimate.mockResolvedValue(200_000n);
  await act(async () => {
    await claim.submitClaimRewards();
  });
  expect(fixture.estimate).toHaveBeenCalledOnce();
  expect(fixture.estimate.mock.calls[0][1]).toMatchObject({
    account: fixture.account,
    chainId: 1337,
    blockTag: "latest",
  });
});

test("claim falls back to core plant + mow when optional combine calls would clip the 1.6x gas buffer", async () => {
  fixture.combineCalls.mockReturnValue(["0xdeadbeef", "0xcafebabe"]);
  // 12M * 1.6 = 19.2M > 16.78M: optional combines must drop rather than broadcast with a clipped buffer.
  fixture.estimate.mockResolvedValueOnce(12_000_000n).mockResolvedValueOnce(250_000n);

  await act(async () => {
    await claim.submitClaimRewards();
  });

  expect(fixture.estimate).toHaveBeenCalledTimes(2);
  expect(fixture.write).toHaveBeenCalledOnce();
  const sentArgs = fixture.write.mock.calls[0][0];
  expect(sentArgs.args[0]).toHaveLength(2); // core [plant, mow] only
  expect(sentArgs.gas).toBe(400_000n);

  // Confirm the receipt and verify the user is told deposit updates were skipped.
  fixture.receiptSuccess = true;
  renderHarness();
  expect(fixture.toast.success).toHaveBeenCalledOnce();
  const successElement = fixture.toast.success.mock.calls[0][0] as React.ReactElement;
  expect(JSON.stringify(successElement)).toContain("Some deposit updates were skipped");
});

test("claim falls back to core plant + mow when combine calldata generation throws", async () => {
  fixture.combineCalls.mockImplementation(() => {
    throw new Error("Division by zero in combine builder");
  });
  fixture.estimate.mockResolvedValueOnce(200_000n);

  await act(async () => {
    await claim.submitClaimRewards();
  });

  expect(fixture.estimate).toHaveBeenCalledOnce();
  expect(fixture.write).toHaveBeenCalledOnce();
  expect(fixture.write.mock.calls[0][0].args[0]).toHaveLength(2);
});

test("claim refuses to submit a no-op core tx when all deposit updates are dropped and there are no core rewards", async () => {
  fixture.grownStalkReward = TokenValue.ZERO;
  fixture.earnedBeansBalance = TokenValue.ZERO;
  fixture.combineCalls.mockReturnValue(["0xdeadbeef"]);
  fixture.estimate.mockResolvedValueOnce(12_000_000n);
  renderHarness();

  await act(async () => {
    await expect(claim.submitClaimRewards()).rejects.toThrow(/no other rewards to claim/i);
  });

  expect(fixture.estimate).toHaveBeenCalledOnce();
  expect(fixture.write).not.toHaveBeenCalled();
  expect(fixture.toast.error).toHaveBeenCalledWith(expect.stringMatching(/no other rewards to claim/i));
});

test("claim refuses to submit a no-op core tx when combine builder returns empty and there are no core rewards (even while silo queries are loading)", async () => {
  fixture.grownStalkReward = TokenValue.ZERO;
  fixture.earnedBeansBalance = TokenValue.ZERO;
  fixture.isLoading = true;
  fixture.combineCalls.mockReturnValue([]);
  renderHarness();

  await act(async () => {
    await expect(claim.submitClaimRewards()).rejects.toThrow(/no claimable rewards/i);
  });

  expect(fixture.estimate).not.toHaveBeenCalled();
  expect(fixture.write).not.toHaveBeenCalled();
});

test("claim preserves real RPC 413 and 429 errors instead of misreporting gas limit when no core rewards exist", async () => {
  fixture.grownStalkReward = TokenValue.ZERO;
  fixture.earnedBeansBalance = TokenValue.ZERO;
  fixture.combineCalls.mockReturnValue(["0xdeadbeef"]);
  fixture.estimate.mockRejectedValueOnce(new HttpRequestError({ url: "https://rpc.example", status: 429 }));
  renderHarness();

  await act(async () => {
    await expect(claim.submitClaimRewards()).rejects.toThrow();
  });

  expect(fixture.estimate).toHaveBeenCalledOnce();
  expect(fixture.write).not.toHaveBeenCalled();
  expect(fixture.toast.error).toHaveBeenCalledWith(expect.stringMatching(/rate-limiting/i));
  expect(fixture.toast.error).not.toHaveBeenCalledWith(expect.stringMatching(/gas limit/i));

  fixture.toast.error.mockReset();
  fixture.estimate.mockRejectedValueOnce(
    new HttpRequestError({
      url: "https://rpc.example",
      status: 413,
      details: "calldata exceeds per-transaction size limit",
    }),
  );

  await act(async () => {
    await expect(claim.submitClaimRewards()).rejects.toThrow();
  });

  expect(fixture.write).not.toHaveBeenCalled();
  expect(fixture.toast.error).toHaveBeenCalledWith(expect.stringMatching(/too large/i));
  expect(fixture.toast.error).not.toHaveBeenCalledWith(expect.stringMatching(/gas limit/i));

  fixture.toast.error.mockReset();
  fixture.estimate.mockRejectedValueOnce(
    new RpcRequestError({
      url: "https://rpc.example",
      body: { method: "eth_estimateGas" },
      error: { code: -32000, message: "eth_estimateGas: calldata exceeds per-transaction size limit" },
    }),
  );

  await act(async () => {
    await expect(claim.submitClaimRewards()).rejects.toThrow();
  });

  expect(fixture.write).not.toHaveBeenCalled();
  expect(fixture.toast.error).not.toHaveBeenCalledWith(expect.stringMatching(/gas limit/i));
});

test("claim does not send if both full claim+combine and fallback core plant+mow estimation fail", async () => {
  fixture.combineCalls.mockReturnValue(["0xdeadbeef"]);
  fixture.estimate.mockRejectedValue(new Error("RPC unavailable"));

  await act(async () => {
    await expect(claim.submitClaimRewards()).rejects.toThrow(/RPC unavailable/i);
  });

  expect(fixture.estimate).toHaveBeenCalledTimes(2);
  expect(fixture.write).not.toHaveBeenCalled();
  expect(claim.isSubmitting).toBe(false);
});

test("claim bounds opportunistic combine calldata under MAX_SAFE_TX_CALLDATA_BYTES while keeping smaller calls", async () => {
  const oversizedCall = `0x${"aa".repeat(100 * 1024)}` as `0x${string}`; // 100 KiB > 96 KiB cap
  const smallCall = `0x${"bb".repeat(1024)}` as `0x${string}`; // 1 KiB
  fixture.combineCalls.mockReturnValue([oversizedCall, smallCall]);
  fixture.estimate.mockResolvedValue(300_000n);

  await act(async () => {
    await claim.submitClaimRewards();
  });

  expect(fixture.write).toHaveBeenCalledOnce();
  const sentCalls = fixture.write.mock.calls[0][0].args[0] as `0x${string}`[];
  expect(sentCalls).toHaveLength(3); // [plant, mow, smallCall]
  expect(sentCalls[2]).toBe(smallCall);

  const encoded = encodeFunctionData({
    abi: farmAbi,
    functionName: "farm",
    args: [sentCalls],
  });
  expect(getHexByteLength(encoded)).toBeLessThanOrEqual(MAX_SAFE_TX_CALLDATA_BYTES);
});

test("claim shows a single formatted error toast (no double-toast) when MetaMask rejects writeContractAsync with -32603", async () => {
  const rpcErr = new InternalRpcError(
    new RpcRequestError({
      body: {},
      error: { code: -32603, message: "RPC endpoint returned HTTP client error." },
      url: "https://metamask.example",
    }),
  );
  const viemError = getContractError(rpcErr, {
    abi: farmAbi,
    address: "0x0000000000000000000000000000000000000002",
    functionName: "farm",
    args: [[]],
  });

  fixture.estimate.mockResolvedValue(200_000n);
  fixture.write.mockRejectedValueOnce(viemError);

  await act(async () => {
    await expect(claim.submitClaimRewards()).rejects.toThrow();
  });

  expect(fixture.toast.error).toHaveBeenCalledTimes(1);
  expect(fixture.toast.error.mock.calls[0][0]).toMatch(/rpc endpoint returned an http client error/i);
  expect(console.error).toHaveBeenCalledTimes(1);
});

test("useTransaction honors caller errorMessage override on writeWithEstimateGas preflight failure", async () => {
  renderHarness({ errorMessage: "Combine failed" });
  fixture.estimate.mockRejectedValue(new Error("execution reverted"));

  await act(async () => {
    await expect(transaction.writeWithEstimateGas(args)).rejects.toThrow();
  });

  expect(fixture.toast.error).toHaveBeenCalledWith("Combine failed");
});

test("ClaimRewards click handler logs once, toasts once, and causes zero unhandled rejections on async wallet failure", async () => {
  const rpcErr = new InternalRpcError(
    new RpcRequestError({
      body: {},
      error: { code: -32603, message: "RPC endpoint returned HTTP client error." },
      url: "https://metamask.example",
    }),
  );
  const viemError = getContractError(rpcErr, {
    abi: farmAbi,
    address: "0x0000000000000000000000000000000000000002",
    functionName: "farm",
    args: [[]],
  });

  fixture.estimate.mockResolvedValue(200_000n);
  fixture.write.mockRejectedValueOnce(viemError);

  const unhandledRejections: unknown[] = [];
  const onNodeUnhandled = (reason: unknown) => {
    unhandledRejections.push(reason);
  };
  const onWindowUnhandled = (event: PromiseRejectionEvent) => {
    unhandledRejections.push(event.reason);
  };
  process.on("unhandledRejection", onNodeUnhandled);
  window.addEventListener("unhandledrejection", onWindowUnhandled);

  const uiContainer = document.createElement("div");
  document.body.appendChild(uiContainer);
  const uiRoot = createRoot(uiContainer);

  try {
    act(() => {
      uiRoot.render(<ClaimRewards trigger={<button type="button">Open Claim Modal</button>} />);
    });

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const triggerButton = Array.from(uiContainer.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Open Claim Modal"),
    );
    expect(triggerButton).toBeTruthy();
    act(() => {
      triggerButton?.click();
    });

    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();

    const submitButton = Array.from(document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')).find(
      (b) => b.textContent?.includes("Claim"),
    );
    expect(submitButton).toBeTruthy();

    await act(async () => {
      submitButton?.click();
      // Drain microtasks + macrotask so any unhandled rejection would surface.
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(unhandledRejections).toEqual([]);
    expect(fixture.toast.error).toHaveBeenCalledTimes(1);
    expect(fixture.toast.error.mock.calls[0][0]).toMatch(/rpc endpoint returned an http client error/i);
    expect(console.error).toHaveBeenCalledTimes(1);
  } finally {
    process.off("unhandledRejection", onNodeUnhandled);
    window.removeEventListener("unhandledrejection", onWindowUnhandled);
    act(() => uiRoot.unmount());
    uiContainer.remove();
  }
});

test("ClaimRewards click handler still logs, dismisses loading toast, and shows fallback toast if error formatting throws", async () => {
  const hostileErr = Object.assign(new Error("Wallet write failed"), { code: -32000 });
  Object.defineProperty(hostileErr, "data", {
    get() {
      throw new Error("getter exploded");
    },
  });

  fixture.estimate.mockResolvedValue(200_000n);
  fixture.write.mockRejectedValueOnce(hostileErr);

  const unhandledRejections: unknown[] = [];
  const onNodeUnhandled = (reason: unknown) => {
    unhandledRejections.push(reason);
  };
  const onWindowUnhandled = (event: PromiseRejectionEvent) => {
    unhandledRejections.push(event.reason);
  };
  process.on("unhandledRejection", onNodeUnhandled);
  window.addEventListener("unhandledrejection", onWindowUnhandled);

  const uiContainer = document.createElement("div");
  document.body.appendChild(uiContainer);
  const uiRoot = createRoot(uiContainer);

  try {
    act(() => {
      uiRoot.render(<ClaimRewards trigger={<button type="button">Open Claim Modal</button>} />);
    });

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const triggerButton = Array.from(uiContainer.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Open Claim Modal"),
    );
    expect(triggerButton).toBeTruthy();
    act(() => {
      triggerButton?.click();
    });

    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();

    const submitButton = Array.from(document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')).find(
      (b) => b.textContent?.includes("Claim"),
    );
    expect(submitButton).toBeTruthy();

    await act(async () => {
      submitButton?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(unhandledRejections).toEqual([]);
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(fixture.toast.dismiss).toHaveBeenCalled();
    expect(fixture.toast.error).toHaveBeenCalledTimes(1);
  } finally {
    process.off("unhandledRejection", onNodeUnhandled);
    window.removeEventListener("unhandledrejection", onWindowUnhandled);
    act(() => uiRoot.unmount());
    uiContainer.remove();
  }
});

test("ClaimRewards click handler still logs, dismisses loading toast, and shows fallback toast if gas estimation rejects with a throwing getter", async () => {
  const hostileErr = Object.assign(new Error("Gas estimation failed"), { code: -32000 });
  Object.defineProperty(hostileErr, "data", {
    get() {
      throw new Error("getter exploded");
    },
  });

  fixture.estimate.mockRejectedValueOnce(hostileErr);

  const unhandledRejections: unknown[] = [];
  const onNodeUnhandled = (reason: unknown) => {
    unhandledRejections.push(reason);
  };
  const onWindowUnhandled = (event: PromiseRejectionEvent) => {
    unhandledRejections.push(event.reason);
  };
  process.on("unhandledRejection", onNodeUnhandled);
  window.addEventListener("unhandledrejection", onWindowUnhandled);

  const uiContainer = document.createElement("div");
  document.body.appendChild(uiContainer);
  const uiRoot = createRoot(uiContainer);

  try {
    act(() => {
      uiRoot.render(<ClaimRewards trigger={<button type="button">Open Claim Modal</button>} />);
    });

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const triggerButton = Array.from(uiContainer.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Open Claim Modal"),
    );
    expect(triggerButton).toBeTruthy();
    act(() => {
      triggerButton?.click();
    });

    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();

    const submitButton = Array.from(document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')).find(
      (b) => b.textContent?.includes("Claim"),
    );
    expect(submitButton).toBeTruthy();

    await act(async () => {
      submitButton?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(unhandledRejections).toEqual([]);
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(fixture.toast.dismiss).toHaveBeenCalled();
    expect(fixture.toast.error).toHaveBeenCalledTimes(1);
  } finally {
    process.off("unhandledRejection", onNodeUnhandled);
    window.removeEventListener("unhandledrejection", onWindowUnhandled);
    act(() => uiRoot.unmount());
    uiContainer.remove();
  }
});

test("useTransaction still logs once and shows fallback error toast if custom onError callback throws", async () => {
  renderHarness({
    errorMessage: "Swap failed",
    onError: () => {
      throw new TypeError("Cannot use 'in' operator to search for 'message' in primitive");
    },
  });

  fixture.estimate.mockResolvedValue(200_000n);
  fixture.write.mockRejectedValueOnce("primitive rpc rejection");

  await act(async () => {
    await expect(transaction.writeWithEstimateGas(args)).rejects.toBe("primitive rpc rejection");
  });

  expect(console.error).toHaveBeenCalledTimes(1);
  expect(console.error).toHaveBeenCalledWith("primitive rpc rejection");
  expect(fixture.toast.dismiss).toHaveBeenCalled();
  expect(fixture.toast.error).toHaveBeenCalledTimes(1);
});

test("useTransaction guards throwing onError during receipt validation failure", async () => {
  renderHarness({
    errorMessage: "Receipt validation failed",
    validateReceipt: () => {
      throw new Error("Invalid receipt");
    },
    onError: () => {
      throw new Error("onError callback crashed");
    },
  });

  fixture.receiptSuccess = true;
  fixture.estimate.mockResolvedValue(200_000n);
  fixture.write.mockResolvedValueOnce("0x1111111111111111111111111111111111111111111111111111111111111111");

  await act(async () => {
    await transaction.writeWithEstimateGas(args);
  });

  expect(fixture.toast.error).toHaveBeenCalledTimes(1);
});

test("useTransaction marks asynchronous writeContractAsync rejections as reported so callers do not double-log or overwrite the toast", async () => {
  renderHarness({ errorMessage: "Swap failed" });
  fixture.estimate.mockResolvedValue(200_000n);
  const walletRejection = new Error("User rejected the request.");
  fixture.write.mockRejectedValueOnce(walletRejection);

  let caught: unknown;
  await act(async () => {
    try {
      await transaction.writeWithEstimateGas(args);
    } catch (e) {
      caught = e;
    }
  });

  expect(caught).toBe(walletRejection);
  expect(isTransactionErrorReported(caught)).toBe(true);
  expect(console.error).toHaveBeenCalledTimes(1);
  expect(fixture.toast.error).toHaveBeenCalledTimes(1);
});

test("useTransaction marks primitive string writeContractAsync rejections as reported so callers do not double-log or overwrite the toast", async () => {
  renderHarness({ errorMessage: "Swap failed" });
  fixture.estimate.mockResolvedValue(200_000n);
  const primitiveRejection = "User rejected primitive wallet call";
  fixture.write.mockRejectedValueOnce(primitiveRejection);

  let caught: unknown;
  await act(async () => {
    try {
      await transaction.writeWithEstimateGas(args);
    } catch (e) {
      caught = e;
    }
  });

  expect(caught).toBe(primitiveRejection);
  expect(isTransactionErrorReported(caught)).toBe(true);
  expect(console.error).toHaveBeenCalledTimes(1);
  expect(fixture.toast.error).toHaveBeenCalledTimes(1);
});

test("useTransaction marks null and undefined writeContractAsync rejections as reported", async () => {
  for (const rejection of [null, undefined] as const) {
    renderHarness({ errorMessage: "Swap failed" });
    fixture.estimate.mockResolvedValue(200_000n);
    fixture.write.mockRejectedValueOnce(rejection);

    let caught: unknown = "unset";
    await act(async () => {
      try {
        await transaction.writeWithEstimateGas(args);
      } catch (e) {
        caught = e;
      }
    });

    expect(caught).toBe(rejection);
    expect(isTransactionErrorReported(caught)).toBe(true);
  }
});
