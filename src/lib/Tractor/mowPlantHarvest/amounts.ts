import { formatUnits } from "viem";

/** Larger entries are typing errors, and must never come close to the "never" value of the contract. */
const MAX_WHOLE_UNITS = 10n ** 15n;

export type ParsedAmount = { value: bigint; error?: undefined } | { value?: undefined; error: string };

/**
 * Reads an amount exactly as typed, or explains why it cannot be read. Nothing is stripped, rounded or cut off:
 * "0,5" is an error and not 5, and a digit that the contract cannot store is an error and not dropped.
 */
export function parseExactAmount(input: string, decimals: number): ParsedAmount {
  const text = input.trim();
  if (!text) return { error: "Enter an amount" };
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) return { error: "Use only digits and a dot for decimals" };
  const [whole, fraction = ""] = text.split(".");
  const digits = fraction.replace(/0+$/, "");
  if (digits.length > decimals) return { error: `Use at most ${decimals} decimals` };
  const value = BigInt(whole || "0") * 10n ** BigInt(decimals) + BigInt(digits.padEnd(decimals, "0") || "0");
  if (value > MAX_WHOLE_UNITS * 10n ** BigInt(decimals)) return { error: "This amount is too large" };
  return { value };
}

/** Every digit of the signed amount, with separators for thousands. */
export function formatExactAmount(value: bigint, decimals: number): string {
  const [whole, fraction] = formatUnits(value, decimals).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction ? `${grouped}.${fraction}` : grouped;
}
