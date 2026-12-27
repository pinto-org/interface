import { stringEq } from "@/utils/string";
import type { EmaWindow, SiloYieldsAPIResponse } from "./useSiloAPYs";

export const siloYieldQueryKey = (season: number) => ["api", "silo", "yields", season] as const;

export function apySeasonLabel(source: number | undefined, current: number) {
  if (!source) return "";
  const lag = current - source;
  const suffix = lag > 0 ? ` · ${lag} Season${lag === 1 ? "" : "s"} behind` : "";
  return `Season ${source}${suffix}`;
}

export function findTokenYield<T extends { token: string; season: number }>(
  snapshot: { season: number; tokenAPYS: T[] } | undefined,
  address: string,
) {
  return snapshot?.tokenAPYS?.find((entry) => entry.season === snapshot.season && stringEq(entry.token, address));
}

async function requestWindows(url: string, emaWindows: EmaWindow[], signal?: AbortSignal) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emaWindows }),
    signal,
  });
  if (!response.ok) throw new Error(`Silo APY request failed (${response.status})`);
  const result: SiloYieldsAPIResponse = await response.json();
  if (typeof result.season === "string" && /^\d+$/.test(result.season)) result.season = Number(result.season);
  if (!Number.isSafeInteger(result.season) || result.season <= 0) throw new Error("Missing APY Season");
  for (const window of emaWindows) {
    if (!result.ema?.[window] || !result.yields?.[window]) throw new Error("Missing APY window");
    result.yields[window] = Object.fromEntries(
      Object.entries(result.yields[window]).map(([address, yields]) => [address.toLowerCase(), yields]),
    );
  }
  return result;
}

export async function fetchSiloYields(url: string, signal?: AbortSignal) {
  const result = await requestWindows(url, [24, 168, 720], signal);
  if (Object.values(result.yields[720]).some((value) => value?.bean > 0)) return result;

  // Both latest requests can be cached independently, including across Sunrise.
  try {
    const fallback = await requestWindows(url, [2160], signal);
    if (fallback.season === result.season) {
      result.yields[2160] = fallback.yields[2160];
      result.ema[2160] = fallback.ema[2160];
    }
  } catch (error) {
    if (signal?.aborted) throw error;
    // A missing optional 90-day window should not hide the standard windows.
  }
  return result;
}
