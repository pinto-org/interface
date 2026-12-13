import type { AutoConvertDerivedStatus, AutoConvertTone } from "@/utils/autoConvertStatus";
import { cn } from "@/utils/utils";

const TONE_STYLES: Record<AutoConvertTone, { pill: string; dot: string }> = {
  green: {
    pill: "bg-pinto-green-1 text-pinto-green-4 border-pinto-green-2",
    dot: "bg-pinto-green-4",
  },
  amber: {
    pill: "bg-amber-50 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
  },
  red: {
    pill: "bg-pinto-gray-1 text-pinto-primary border-pinto-gray-3",
    dot: "bg-pinto-primary",
  },
  blue: {
    pill: "bg-sky-50 text-sky-800 border-sky-200",
    dot: "bg-sky-500",
  },
  neutral: {
    pill: "bg-pinto-gray-1 text-pinto-gray-5 border-pinto-gray-2",
    dot: "bg-pinto-gray-4",
  },
};

export interface AutoConvertStatusBadgeProps {
  status: Pick<AutoConvertDerivedStatus, "phase" | "tone" | "badgeLabel" | "shortLabel">;
  compact?: boolean;
  className?: string;
}

export default function AutoConvertStatusBadge({ status, compact = false, className }: AutoConvertStatusBadgeProps) {
  const styles = TONE_STYLES[status.tone];
  return (
    <span
      data-testid="auto-convert-status-badge"
      data-phase={status.phase}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap",
        compact ? "px-2 py-0.5 text-xs" : "h-7 px-3 text-xs sm:text-sm leading-none",
        styles.pill,
        className,
      )}
    >
      <span className={cn("h-2 w-2 rounded-full shrink-0", styles.dot)} />
      <span>{compact ? status.shortLabel : status.badgeLabel}</span>
    </span>
  );
}
