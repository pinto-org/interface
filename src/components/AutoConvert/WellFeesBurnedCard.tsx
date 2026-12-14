import { formatBurnedPinto, formatCleanPct } from "@/components/AutoConvert/SwapFeesBurnedPanel";
import TooltipSimple from "@/components/TooltipSimple";
import { usePriceData } from "@/state/usePriceData";
import { useWellSwapFeesBurned } from "@/state/useSwapFeesBurned";
import type { Token } from "@/utils/types";
import { Link } from "react-router-dom";

function formatUsdFromPinto(value: bigint, pintoPriceUsd: number): string {
  if (!Number.isFinite(pintoPriceUsd) || pintoPriceUsd <= 0) return "";
  const usd = (Number(value) / 1e6) * pintoPriceUsd;
  return `$${usd.toLocaleString("en-US", {
    minimumFractionDigits: usd > 0 && usd < 1 ? 4 : 2,
    maximumFractionDigits: usd > 0 && usd < 1 ? 4 : 2,
  })}`;
}

export default function WellFeesBurnedCard({ token }: { token: Token }) {
  const stats = useWellSwapFeesBurned(token.isLP ? token.address : undefined);
  const { price } = usePriceData();
  const pintoPriceUsd = price ? price.toNumber() : 0;

  if (!token.isLP || !stats.isFeeWell) {
    return null;
  }

  const totalUsd = formatUsdFromPinto(stats.totalPinto, pintoPriceUsd);
  const dayUsd = formatUsdFromPinto(stats.past24hPinto, pintoPriceUsd);
  const weekUsd = formatUsdFromPinto(stats.past7dPinto, pintoPriceUsd);

  return (
    <div
      data-testid="well-fees-burned-card"
      className="w-full rounded-[1rem] border border-pinto-gray-2 bg-white p-4 sm:p-5 flex flex-col gap-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="pinto-body font-medium text-pinto-primary">Swap Fees Burned</span>
          <TooltipSimple
            content={`Swap and single-sided liquidity fees (${formatCleanPct((stats.feeBps ?? 0) / 100, 2)}) in ${token.name} are permanently burned as PINTO from the pool.`}
          />
          {stats.feeBps !== undefined && (
            <span className="px-2 py-0.5 rounded-full bg-pinto-gray-1 border border-pinto-gray-2 text-[11px] font-medium text-pinto-secondary">
              {formatCleanPct(stats.feeBps / 100, 2)} swap fee
            </span>
          )}
        </div>
        <Link
          to="/explorer/pinto"
          className="pinto-xs sm:pinto-sm text-pinto-green-4 hover:underline whitespace-nowrap"
        >
          All Wells breakdown →
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-pinto-gray-2 bg-pinto-off-white/60 p-3 flex flex-col gap-0.5">
          <div className="pinto-xs text-pinto-gray-4">Total Burned So Far</div>
          <div className="pinto-body font-medium text-pinto-green-4">{formatBurnedPinto(stats.totalPinto)} PINTO</div>
          <div className="text-[11px] text-pinto-gray-4">
            {totalUsd ? `${totalUsd} · ` : ""}
            {stats.eventCount} {stats.eventCount === 1 ? "burn" : "burns"} · {formatCleanPct(stats.sharePct, 1)} of all
            Wells
          </div>
        </div>

        <div className="rounded-xl border border-pinto-gray-2 bg-pinto-off-white/60 p-3 flex flex-col gap-0.5">
          <div className="pinto-xs text-pinto-gray-4">Past 24 Hours</div>
          <div className="pinto-body font-medium text-pinto-primary">{formatBurnedPinto(stats.past24hPinto)} PINTO</div>
          <div className="text-[11px] text-pinto-gray-4">{dayUsd || "—"}</div>
        </div>

        <div className="rounded-xl border border-pinto-gray-2 bg-pinto-off-white/60 p-3 flex flex-col gap-0.5">
          <div className="pinto-xs text-pinto-gray-4">Past 7 Days</div>
          <div className="pinto-body font-medium text-pinto-primary">{formatBurnedPinto(stats.past7dPinto)} PINTO</div>
          <div className="text-[11px] text-pinto-gray-4">{weekUsd || "—"}</div>
        </div>
      </div>

      {stats.logError && (
        <div className="text-xs text-amber-800">
          Partial RPC log error while scanning burn history; displayed figures may be incomplete.
        </div>
      )}
    </div>
  );
}
