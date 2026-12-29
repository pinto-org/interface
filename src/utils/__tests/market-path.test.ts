import { describe, expect, it } from "vitest";
import { fillMarketPath } from "../marketPath";

describe("fillMarketPath", () => {
  it("opens entries of the Pinto Pod Market", () => {
    expect(fillMarketPath("LISTING", "0xabc-1", false)).toBe("/market/pods/buy/fill?listingId=0xabc-1");
    expect(fillMarketPath("ORDER", "0xdef", false)).toBe("/market/pods/sell/fill?orderId=0xdef");
  });

  it("stays on the Beanstalk Pod Market", () => {
    for (const type of ["LISTING", "ORDER"] as const) {
      const url = new URL(fillMarketPath(type, "0xabc-1", true), "https://pinto.money");
      expect(url.searchParams.get("beanstalk")).toBe("true");
      expect(url.searchParams.get(type === "LISTING" ? "listingId" : "orderId")).toBe("0xabc-1");
    }
  });
});
