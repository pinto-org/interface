import { TokenValue } from "@/classes/TokenValue";
import { createContext, useContext } from "react";

export interface BeanstalkMarketContextValue {
  isBeanstalkMarketplace: boolean;
  fieldId: bigint;
  podMarketplaceId: string | undefined;
  /** Harvest position of the selected market's Pod Line. */
  harvestableIndex: TokenValue;
}

export const BeanstalkMarketContext = createContext<BeanstalkMarketContextValue>({
  isBeanstalkMarketplace: false,
  fieldId: 0n,
  podMarketplaceId: undefined,
  harvestableIndex: TokenValue.ZERO,
});

export function useBeanstalkMarket() {
  return useContext(BeanstalkMarketContext);
}
