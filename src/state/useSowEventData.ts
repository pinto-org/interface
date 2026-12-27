import { diamondABI } from "@/constants/abi/diamondABI";
import { useProtocolAddress } from "@/hooks/pinto/useProtocolAddress";
import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";

export interface UseSowEventDataReturn {
  isFetching: boolean;
  isError: boolean;
  data: SowEvent[];
}

export interface SowEvent {
  eventName: "Sow";
  address: string;
  data: string;
  args: {
    account: string;
    fieldId: bigint;
    index: bigint;
    beans: bigint;
    pods: bigint;
  };
  blockHash: string;
  blockNumber: bigint;
  logIndex: number;
  removed: boolean;
  topics: string[];
  transactionHash: string;
  transactionIndex: number;
}

export default function useSowEventData(fromBlock: number, toBlock: number): UseSowEventDataReturn {
  const protocolAddress = useProtocolAddress();
  const publicClient = usePublicClient();
  const { data, isFetching, isError } = useQuery({
    queryKey: ["sowEvents", publicClient?.chain?.id, protocolAddress, fromBlock, toBlock],
    enabled: !!publicClient && fromBlock > 0 && toBlock >= fromBlock,
    staleTime: 60_000,
    queryFn: async () => {
      if (!publicClient) throw new Error("Missing Base client");
      return (await publicClient.getContractEvents({
        address: protocolAddress,
        abi: diamondABI,
        eventName: "Sow",
        fromBlock: BigInt(fromBlock),
        toBlock: BigInt(toBlock),
      })) as SowEvent[];
    },
  });
  return { isFetching, isError, data: data ?? [] };
}
