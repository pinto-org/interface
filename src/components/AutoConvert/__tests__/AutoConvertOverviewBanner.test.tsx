import AutoConvertOverviewBanner from "@/components/AutoConvert/AutoConvertOverviewBanner";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it, vi } from "vitest";

const headline = "AutoConvert is active — targeting $0.0376 next Sunrise";
const wells = ["0xA", "0xB", "0xC"].map((well) => ({
  well,
  priority: { complete: true, minPositionLp: 100n },
}));

vi.mock("@/state/useAutoConvertData", () => ({
  useAutoConvertData: () => ({
    data: {
      supported: true,
      state: { configured: true, totalBdvConverted: 72533000000n },
      status: { phase: "active", tone: "green", isActive: true, shortLabel: "Active", headline },
      wells,
    },
  }),
}));

const deposits = new Map();
vi.mock("@/state/useFarmerSilo", () => ({ useFarmerSilo: () => ({ deposits }) }));

function renderBanner(...positions: [string, bigint[]][]) {
  deposits.clear();
  for (const [address, amounts] of positions) {
    const convertibleDeposits = amounts.map((amount) => ({
      amount: { toBigInt: () => amount },
      depositBdv: { gt: () => true },
    }));
    deposits.set({ address }, { convertibleDeposits, amount: { gt: () => true } });
  }
  return renderToStaticMarkup(
    <StaticRouter location="/overview">
      <AutoConvertOverviewBanner />
    </StaticRouter>,
  );
}

describe("AutoConvert Overview banner", () => {
  it("shows one position per eligible Well and keeps both links without repeating status or volume", () => {
    const html = renderBanner(["0xa", [100n, 200n]], ["0xb", [200n]], ["0xc", [120n]]);
    expect(html).toContain(headline);
    expect(html).toContain("3 LP positions eligible for Auto Convert");
    expect(html).toContain('href="/silo"');
    expect(html).toContain('href="/explorer/auto-convert"');
    expect(html).not.toMatch(/>AutoConvert<|>Active<|PDV converted|tracked Wells/);
  });

  it("excludes Wells without a single mature Deposit at the floor and handles singular and empty counts", () => {
    const html = renderBanner(["0xa", []], ["0xb", [75n, 75n]], ["0xc", [100n]], ["0xd", [400n]]);
    expect(html).toContain("1 LP position eligible for Auto Convert");
    expect(renderBanner(["0xa", [99n]])).not.toContain("eligible for Auto Convert");
  });
});
