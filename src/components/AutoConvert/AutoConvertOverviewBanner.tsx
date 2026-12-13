import { useAutoConvertData } from "@/state/useAutoConvertData";
import { useFarmerSilo } from "@/state/useFarmerSilo";
import { Link } from "react-router-dom";

export default function AutoConvertOverviewBanner() {
  const { data } = useAutoConvertData();
  const farmerSilo = useFarmerSilo();

  if (!data || !data.supported || !data.state.configured) {
    return null;
  }

  const { status, wells } = data;
  // Count once per Well. The queue applies the minimum to each mature Deposit separately.
  const floors = new Map(
    wells
      .filter((w) => w.priority.complete && !w.flowInvalidated)
      .map((w) => [w.well.toLowerCase(), w.priority.minPositionLp]),
  );
  let eligiblePositions = 0;
  for (const [token, { convertibleDeposits }] of farmerSilo.deposits) {
    const floor = floors.get(token.address.toLowerCase());
    if (!floor || floor <= 0n) continue;
    if (convertibleDeposits.some((d) => d.depositBdv.gt(0) && d.amount.toBigInt() >= floor)) {
      eligiblePositions++;
    }
  }

  return (
    <div
      data-testid="auto-convert-overview-banner"
      data-phase={status.phase}
      className="flex w-full flex-col gap-2 rounded-[1rem] border border-pinto-gray-2 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:px-5"
    >
      <div className="flex min-w-0 flex-col gap-1 lg:flex-row lg:items-center lg:gap-4">
        <span className="text-balance text-sm font-medium leading-5 text-pinto-primary">{status.headline}</span>
        {eligiblePositions > 0 && (
          <span className="text-xs leading-5 text-pinto-secondary lg:shrink-0 lg:border-l lg:border-pinto-gray-2 lg:pl-4">
            {eligiblePositions} LP {eligiblePositions === 1 ? "position" : "positions"} eligible for Auto Convert
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-5 text-xs font-medium text-pinto-green-3 sm:text-sm">
        <Link to="/silo" className="py-1 hover:underline">
          Silo
        </Link>
        <Link to="/explorer/auto-convert" className="py-1 hover:underline">
          History →
        </Link>
      </div>
    </div>
  );
}
