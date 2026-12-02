import type { FC } from "react";
import { Award, CalendarDays, Dumbbell, TrendingUp } from "lucide-react";
import { formatVolume, formatWeight, type ProgressStats } from "@/hooks/useGymData";
import { ACCENT, TEXT, TYPE } from "@/design/tokens";
import { PROGRESS_LABELS } from "@/lib/i18n";
import { HypertrophyInsightsPanel } from "./HypertrophyInsightsPanel";

export interface ProgressChartsProps {
  stats: ProgressStats;
}

const labelStyle: React.CSSProperties = {
  fontSize: "10px",
  lineHeight: "1.2",
  fontWeight: 700,
  letterSpacing: "0.06em",
  color: TEXT.tertiary,
  textTransform: "uppercase",
};

const valueStyle: React.CSSProperties = {
  fontFamily: TYPE.mono.font,
  fontWeight: 700,
  letterSpacing: TYPE.mono.tracking,
  color: TEXT.primary,
  fontVariantNumeric: "tabular-nums",
};

const hintStyle: React.CSSProperties = {
  fontSize: "11px",
  lineHeight: TYPE.caption.lineHeight,
  fontWeight: TYPE.caption.weight,
  color: TEXT.tertiary,
};

export const ProgressCharts: FC<ProgressChartsProps> = ({ stats }) => {
  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <MetricCard
          icon={<CalendarDays className="h-3.5 w-3.5 shrink-0" style={{ color: ACCENT.base }} />}
          label={PROGRESS_LABELS.metrics.workouts}
          value={String(stats.workoutsThisMonth)}
          hint={PROGRESS_LABELS.hints.thisMonth}
        />
        <MetricCard
          icon={<Award className="h-3.5 w-3.5 shrink-0" style={{ color: ACCENT.base }} />}
          label={PROGRESS_LABELS.metrics.bestWeight}
          value={formatWeight(stats.bestWeight)}
          hint={PROGRESS_LABELS.hints.validSet}
        />
        <MetricCard
          icon={<Dumbbell className="h-3.5 w-3.5 shrink-0" style={{ color: ACCENT.base }} />}
          label={PROGRESS_LABELS.metrics.volume}
          value={formatVolume(stats.monthlyVolume)}
          hint={PROGRESS_LABELS.hints.thisMonth}
        />
        <MetricCard
          icon={<TrendingUp className="h-3.5 w-3.5 shrink-0" style={{ color: ACCENT.base }} />}
          label={PROGRESS_LABELS.metrics.total}
          value={String(stats.totalWorkouts)}
          hint={PROGRESS_LABELS.hints.completed}
        />
      </div>

      <HypertrophyInsightsPanel workoutsThisMonth={stats.workoutsThisMonth} />
    </div>
  );
};

function MetricCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="flex min-w-0 flex-col justify-between gap-2.5 overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#141416] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-5">
      <div className="flex min-w-0 items-center gap-2">
        <span
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
          style={{
            background: "rgba(255, 59, 48, 0.14)",
            border: "1px solid rgba(255, 59, 48, 0.22)",
          }}
        >
          {icon}
        </span>
        <p style={labelStyle} className="min-w-0 flex-1 break-words leading-tight">
          {label}
        </p>
      </div>
      <div className="min-w-0">
        <p style={valueStyle} className="truncate text-[21px] leading-tight sm:text-2xl">
          {value}
        </p>
        <p style={hintStyle} className="mt-1 truncate">
          {hint}
        </p>
      </div>
    </div>
  );
}

export default ProgressCharts;
