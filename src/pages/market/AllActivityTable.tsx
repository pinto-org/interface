import { useBeanstalkMarket } from "@/context/BeanstalkMarketContext";
import { useAllMarket } from "@/state/market/useAllMarket";
import { MarketActivityTable } from "./MarketActivityTable";

export function AllActivityTable() {
  const { podMarketplaceId } = useBeanstalkMarket();
  const marketData = useAllMarket(podMarketplaceId);

  return <MarketActivityTable marketData={marketData} titleText="All Pod Market transactions" />;
}
