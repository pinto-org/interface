import { TokenValue } from "@/classes/TokenValue";
import { diamondABI } from "@/constants/abi/diamondABI";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { useReadContracts } from "wagmi";

export function useSunriseTemperature(active: boolean, season: number, sunriseBlock: number) {
  const address = useProtocolAddress();
  const blockNumber = Number.isSafeInteger(sunriseBlock) && sunriseBlock > 0 ? BigInt(sunriseBlock) : undefined;
  const enabled = Boolean(active && address && season > 0 && blockNumber);
  const { data } = useReadContracts({
    contracts: [
      { address, abi: diamondABI, functionName: "time" },
      { address, abi: diamondABI, functionName: "maxTemperature" },
    ],
    blockNumber,
    allowFailure: false,
    query: { enabled, retry: false, staleTime: 60_000 },
  });

  // A new live reading must never be applied to a lagging or mismatched indexed Season.
  if (!enabled || !data || data[0].current !== season || data[0].sunriseBlock !== blockNumber) return undefined;
  return { block: sunriseBlock, temperature: TokenValue.fromBigInt(data[1], 6).toNumber() };
}
