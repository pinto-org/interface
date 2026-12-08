import { useAutoConvertData } from "@/state/useAutoConvertData";
import { useFarmerSilo } from "@/state/useFarmerSilo";
import { formatPdv6 } from "@/utils/autoConvertStatus";
import { Link } from "react-router-dom";
import AutoConvertStatusBadge from "./AutoConvertStatusBadge";

export default function AutoConvertOverviewBanner() {
  const { data } = useAutoConvertData();
  const farmerSilo = useFarmerSilo();

  if (!data || !data.supported || !data.state.configured) {
    return null;
  }

  const { state, status, wells } = data;
  const trackedSet = new Set(wells.map((w) => w.well.toLowerCase()));
  let userTrackedLpDeposits = 0;
  for (const [token, depositData] of farmerSilo.deposits.entries()) {
    if (trackedSet.has(token.address.toLowerCase()) && depositData.amount.gt(0)) {
      userTrackedLpDeposits += 1;
    }
  }

  return (
    <div
      data-testid="auto-convert-overview-banner"
      data-phase={status.phase}
      className="w-full rounded-[1rem] border border-pinto-gray-2 bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
    >
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <span className="pinto-sm font-medium text-pinto-primary">AutoConvert</span>
        <AutoConvertStatusBadge status={status} compact />
        <span className="pinto-xs sm:pinto-sm text-pinto-secondary truncate">{status.headline}</span>
        {userTrackedLpDeposits > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-pinto-gray-1 text-[11px] text-pinto-gray-5">
            {userTrackedLpDeposits} LP {userTrackedLpDeposits === 1 ? "position" : "positions"} in tracked Wells
          </span>
        )}
      </div>
      <div className="flex items-center gap-3 shrink-0 text-xs sm:text-sm">
        {state.totalBdvConverted > 0n && (
          <span className="text-pinto-gray-4 whitespace-nowrap">
            {formatPdv6(state.totalBdvConverted)} PDV converted
          </span>
        )}
        <Link to="/silo" className="text-pinto-green-4 hover:underline whitespace-nowrap">
          Silo
        </Link>
        <Link to="/explorer/auto-convert" className="text-pinto-green-4 hover:underline whitespace-nowrap">
          History →
        </Link>
      </div>
    </div>
  );
}
