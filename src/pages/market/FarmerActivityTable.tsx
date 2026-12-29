import { useBeanstalkMarket } from "@/context/BeanstalkMarketContext";
import { useFarmerMarket } from "@/state/market/useFarmerMarket";
import { useAccount } from "wagmi";
import { MarketActivityTable } from "./MarketActivityTable";

export function FarmerActivityTable() {
  const account = useAccount();
  const { podMarketplaceId } = useBeanstalkMarket();
  const marketData = useFarmerMarket(account.address, podMarketplaceId);

  return <MarketActivityTable marketData={marketData} titleText="Your transactions" farmer={account.address} />;
}
