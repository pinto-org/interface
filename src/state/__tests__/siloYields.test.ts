import { afterEach, describe, expect, it, vi } from "vitest";
import { apySeasonLabel, fetchSiloYields, findTokenYield, siloYieldQueryKey } from "../siloYields";

const token = "0xAbC";
const response = (season: number | string, windows: number[], bean = 0) =>
  Response.json({
    season,
    initType: "NEW",
    ema: Object.fromEntries(windows.map((n) => [n, { effectiveWindow: n, beansPerSeason: "1234" }])),
    yields: Object.fromEntries(windows.map((n) => [n, { [token]: { bean, ownership: 0, stalk: 0 } }])),
  });

afterEach(() => vi.unstubAllGlobals());

describe("Silo APY Seasons", () => {
  it("refreshes at Sunrise and shows the source Season, including when the API lags", () => {
    expect(siloYieldQueryKey(18394)).not.toEqual(siloYieldQueryKey(18395));
    expect(apySeasonLabel(18394, 18394)).toBe("Season 18394");
    expect(apySeasonLabel(18394, 18395)).toBe("Season 18394 · 1 Season behind");
    expect(apySeasonLabel(18394, 18396)).toBe("Season 18394 · 2 Seasons behind");
    expect(apySeasonLabel(18394, 0)).toBe("Season 18394");
    expect(apySeasonLabel(undefined, 18394)).toBe("");
  });

  it("keeps the first matching token, skips other Seasons and does not invent missing tokens", () => {
    const first = { token, season: 74, beanAPY: "0.2", stalkAPY: "0.3" };
    const snapshot = { season: 74, tokenAPYS: [first] };
    expect(findTokenYield(snapshot, token.toLowerCase())).toBe(first);
    expect(findTokenYield(snapshot, "0xdef")).toBeUndefined();
    expect(findTokenYield({ ...snapshot, season: 75 }, token)).toBeUndefined();
  });

  it("normalizes standard windows without requesting 90 days if the 30-day yield is positive", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(response("74", [24, 168, 720], 0.42));
    vi.stubGlobal("fetch", fetch);
    const result = await fetchSiloYields("/test");
    expect(result.season).toBe(74);
    expect(result.yields[720]["0xabc"].bean).toBe(0.42);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([73, 74, 75])("only adds 90-day APY and EMA of the same Season (%s)", async (season) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(response(74, [24, 168, 720]))
      .mockResolvedValueOnce(response(season, [2160], 0.1));
    vi.stubGlobal("fetch", fetch);
    const result = await fetchSiloYields("/test");
    expect(result.season).toBe(74);
    expect(result.yields[720]["0xabc"].bean).toBe(0);
    expect(result.yields[2160]?.["0xabc"].bean).toBe(season === 74 ? 0.1 : undefined);
    expect(result.ema[2160]?.effectiveWindow).toBe(season === 74 ? 2160 : undefined);
  });

  it("keeps valid standard results if the optional window is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(response(74, [24, 168, 720]))
        .mockRejectedValueOnce(new Error("offline")),
    );
    const result = await fetchSiloYields("/test");
    expect(result.season).toBe(74);
    expect(result.yields[2160]).toBeUndefined();
  });

  it("rejects an undated APY response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(0, [24, 168, 720])));
    await expect(fetchSiloYields("/test")).rejects.toThrow(/Season/);
  });
});
