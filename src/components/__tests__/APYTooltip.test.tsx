import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import APYTooltip from "../APYTooltip";

const state = vi.hoisted(() => ({ season: 18395, source: 18394 }));
vi.mock("@/state/useSunData", () => ({ useSeason: () => state.season }));
vi.mock("@/state/useTokenData", () => ({ default: () => ({ mainToken: { decimals: 6 } }) }));
vi.mock("@/state/useSiloAPYs", () => ({
  useSiloYieldsQuery: () => ({ data: { season: state.source, ema: { 720: { beansPerSeason: "0" } } } }),
}));
vi.mock("../ui/IconImage", () => ({ default: () => null }));

it("labels the APY by its own Season and does not imply a missing 90-day window is current", () => {
  const html = renderToStaticMarkup(<APYTooltip />);
  expect(html).toContain("Season 18394 · 1 Season behind");
  expect(html).toContain("90-day APY is unavailable");
  expect(html).not.toContain("Season 18395");
});
