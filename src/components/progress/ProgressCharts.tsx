import type { FC } from "react";
import { Award, CalendarDays, Dumbbell, TrendingUp } from "lucide-react";
import { formatVolume, formatWeight, type ProgressStats } from "@/hooks/useGymData";
import { ACCENT, GLASS, SURFACE, TEXT, TYPE } from "@/design/tokens";
import { PROGRESS_LABELS } from "@/lib/i18n";
import { HypertrophyInsightsPanel } from "./HypertrophyInsightsPanel";

export interface ProgressChartsProps {
  stats: ProgressStats;
}

const labelStyle: React.CSSProperties = {
  fontSize: TYPE.label.size,
  lineHeight: TYPE.label.lineHeight,
  fontWeight: 700,
  letterSpacing: TYPE.label.tracking,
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
  fontSize: TYPE.caption.size,
  lineHeight: TYPE.caption.lineHeight,
  fontWeight: TYPE.caption.weight,
  color: TEXT.tertiary,
};

export const ProgressCharts: FC<ProgressChartsProps> = ({ stats }) => {
  return (
    <div className="min-w-0 max-w-full space-y-4 sm:space-y-5">
      <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:gap-3">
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

      <HypertrophyInsightsPanel
        sets={stats.analyticsSets ?? []}
        workoutsThisMonth={stats.workoutsThisMonth}
      />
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
    <div
      className="flex min-w-0 max-w-full flex-col justify-between gap-2.5 overflow-hidden rounded-3xl border p-3.5 sm:p-5"
      style={{
        backgroundColor: SURFACE.l1,
        borderColor: GLASS.border,
      }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
          style={{
            backgroundColor: ACCENT.subtle,
            border: `1px solid ${ACCENT.border}`,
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
