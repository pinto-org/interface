// @vitest-environment jsdom

import { TV } from "@/classes/TokenValue";
import { BeanstalkMarketContext } from "@/context/BeanstalkMarketContext";
import { AllActivityTable } from "@/pages/market/AllActivityTable";
import { FarmerActivityTable } from "@/pages/market/FarmerActivityTable";
import useMyPodListings from "@/state/market/useMyPodListings";
import useMyPodOrders from "@/state/market/useMyPodOrders";
import { print } from "graphql";
import React, { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
const fixture = vi.hoisted(() => ({ queries: [] as any[], request: vi.fn() }));
vi.mock("wagmi", () => ({ useChainId: () => 1337, useAccount: () => ({ address: "0xAbCd" }) }));
vi.mock("@/pages/market/MarketActivityTable", () => ({ MarketActivityTable: () => null }));
vi.mock("@/constants/subgraph", () => ({ subgraphs: { 1337: { beanstalk: "https://example.invalid" } } }));
vi.mock("@/state/useFieldData", () => ({ useHarvestableIndex: () => TV.ONE }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (query: any) => {
    fixture.queries.push(query);
    return {};
  },
}));
vi.mock("graphql-request", () => ({ default: (...args: unknown[]) => fixture.request(...args) }));
let root: Root;
let container: HTMLDivElement;
function Harness({ account }: { account?: string }) {
  useMyPodListings({ account });
  useMyPodOrders({ account });
  return null;
}
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  fixture.queries = [];
  fixture.request.mockReset().mockResolvedValue({});
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
test("disconnected queries are disabled and cannot send undefined owners on a manual refetch", async () => {
  act(() => root.render(<Harness />));
  for (const query of fixture.queries) {
    expect(query.enabled).toBe(false);
    await expect(query.queryFn()).rejects.toThrow("account is required");
  }
  expect(fixture.request).not.toHaveBeenCalled();
});
test("connected market queries use the normalized definite owner", async () => {
  act(() => root.render(<Harness account="0xAbCd" />));
  for (const query of fixture.queries) {
    expect(query.enabled).toBe(true);
    await query.queryFn();
  }
  expect(fixture.request).toHaveBeenCalledTimes(2);
  for (const call of fixture.request.mock.calls) expect(call[2].account).toBe("0xabcd");
});

test("Activity and My Activity scope every event and query key to the selected market", async () => {
  for (const podMarketplaceId of ["0", "1"]) {
    const fieldId = BigInt(podMarketplaceId);
    fixture.queries = [];
    act(() =>
      root.render(
        <BeanstalkMarketContext.Provider
          value={{ fieldId, podMarketplaceId, isBeanstalkMarketplace: fieldId === 1n, harvestableIndex: TV.ONE }}
        >
          <AllActivityTable />
          <FarmerActivityTable />
        </BeanstalkMarketContext.Provider>,
      ),
    );
    expect(fixture.queries).toHaveLength(2);
    for (const query of fixture.queries) {
      expect(query.queryKey).toContainEqual({ podMarketplaceId });
      await query.queryFn();
      const [, document, variables] = fixture.request.mock.lastCall ?? [];
      expect(variables.podMarketplace).toBe(podMarketplaceId);
      expect(print(document).match(/podMarketplace: \$podMarketplace\b/g)).toHaveLength(3);
      if (query.queryKey[0] === "farmerMarket") expect(variables.account).toBe("0xabcd");
    }
  }
});
