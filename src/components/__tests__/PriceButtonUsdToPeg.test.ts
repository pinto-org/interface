import { TokenValue } from "@/classes/TokenValue";
import { estimatePoolUsdToPeg, estimateTotalUsdToPeg } from "@/components/nav/PriceButton";
import type { PoolData } from "@/state/usePriceData";
import type { Token } from "@/utils/types";
import { describe, expect, it } from "vitest";

const PINTO = { address: "0x1", symbol: "PINTO", isMain: true, decimals: 6 } as unknown as Token;
const USDC = { address: "0x2", symbol: "USDC", isMain: false, decimals: 6 } as unknown as Token;
const CBETH = { address: "0x3", symbol: "cbETH", isMain: false, decimals: 18 } as unknown as Token;

describe("PriceButton USD-to-peg estimation", () => {
  it("computes exact USD buying needed below peg on a Constant Product Well", () => {
    // B = 414,520 PINTO, Q = 16,220 USDC ($1), p = $0.03913
    // B* = Q* = sqrt(414520 * 16220) = 81,997.04 -> deltaB = -332,522.96, USD buy = 81,997.04 - 16,220 = $65,777.04
    const pool = {
      tokens: [PINTO, USDC],
      balances: [TokenValue.fromHuman(414_520, 6), TokenValue.fromHuman(16_220, 6)],
      deltaB: TokenValue.fromHuman(-332_522.96, 6),
      price: TokenValue.fromHuman(0.03913, 6),
      liquidity: TokenValue.fromHuman(32_440, 6),
    } as unknown as PoolData;

    const prices = new Map<Token, { instant: TokenValue; twa: TokenValue }>([
      [USDC, { instant: TokenValue.fromHuman(1, 6), twa: TokenValue.fromHuman(1, 6) }],
    ]);

    const usd = estimatePoolUsdToPeg(pool, prices);
    expect(usd).toBeCloseTo(65_777.04, 1);
  });

  it("computes exact USD selling needed above peg (negative value) and sums across multiple Wells", () => {
    // Above peg: B = 80,000, Q = 50 cbETH @ $2,500 = $125,000 -> B* = Q* = 100,000, deltaB = +20,000
    // Net USD buy = 100,000 - 125,000 = -$25,000 (i.e. $25,000 of selling)
    const ethPool = {
      tokens: [PINTO, CBETH],
      balances: [TokenValue.fromHuman(80_000, 6), TokenValue.fromHuman(50, 18)],
      deltaB: TokenValue.fromHuman(20_000, 6),
      price: TokenValue.fromHuman(1.5625, 6),
      liquidity: TokenValue.fromHuman(250_000, 6),
    } as unknown as PoolData;

    const usdcPool = {
      tokens: [PINTO, USDC],
      balances: [TokenValue.fromHuman(100_000, 6), TokenValue.fromHuman(100_000, 6)],
      deltaB: TokenValue.ZERO,
      price: TokenValue.fromHuman(1, 6),
      liquidity: TokenValue.fromHuman(200_000, 6),
    } as unknown as PoolData;

    const prices = new Map<Token, { instant: TokenValue; twa: TokenValue }>([
      [CBETH, { instant: TokenValue.fromHuman(2_500, 6), twa: TokenValue.fromHuman(2_500, 6) }],
      [USDC, { instant: TokenValue.fromHuman(1, 6), twa: TokenValue.fromHuman(1, 6) }],
    ]);

    expect(estimatePoolUsdToPeg(ethPool, prices)).toBeCloseTo(-25_000, 1);
    expect(estimatePoolUsdToPeg(usdcPool, prices)).toBeCloseTo(0, 2);
    expect(estimateTotalUsdToPeg([ethPool, usdcPool], prices)).toBeCloseTo(-25_000, 1);
  });
});
