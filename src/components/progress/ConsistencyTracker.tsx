import type { FC } from "react";
import { useMemo, useState } from "react";
import { Activity } from "lucide-react";
import type { WeekPoint } from "@/hooks/useGymData";
import { ACCENT, TEXT, TYPE } from "@/design/tokens";
import { PROGRESS_LABELS } from "@/lib/i18n";

export interface ConsistencyTrackerProps {
  week: WeekPoint[];
}

const TIMEFRAME_OPTIONS = [
  { value: "7d", label: "7D" },
  { value: "4s", label: "4S" },
] as const;

const pillStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 2,
  backgroundColor: "rgba(255, 255, 255, 0.04)",
  border: "1px solid rgba(255, 255, 255, 0.08)",
  borderRadius: "9999px",
  padding: "3px",
};

const pillButtonStyle = (active: boolean): React.CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 32,
  height: 28,
  borderRadius: "9999px",
  border: "none",
  background: active ? ACCENT.base : "transparent",
  color: active ? TEXT.onAccent : TEXT.tertiary,
  fontSize: TYPE.caption.size,
  fontWeight: 700,
  cursor: "pointer",
});

const sectionTitleStyle: React.CSSProperties = {
  fontSize: TYPE.subhead.size,
  lineHeight: TYPE.subhead.lineHeight,
  fontWeight: 700,
  letterSpacing: "0.05em",
  color: TEXT.primary,
  textTransform: "uppercase",
  margin: 0,
};

const countStyle: React.CSSProperties = {
  fontSize: TYPE.caption.size,
  lineHeight: TYPE.caption.lineHeight,
  fontWeight: 600,
  fontFamily: TYPE.mono.font,
  fontVariantNumeric: "tabular-nums",
  color: TEXT.tertiary,
};

const dayLabelStyle: React.CSSProperties = {
  fontSize: "11px",
  lineHeight: TYPE.caption.lineHeight,
  fontWeight: 500,
  color: TEXT.tertiary,
  textTransform: "capitalize",
};

export const ConsistencyTracker: FC<ConsistencyTrackerProps> = ({ week }) => {
  const [timeframe, setTimeframe] = useState<"7d" | "4s">("7d");

  const displayWeek = useMemo(() => {
    if (timeframe === "4s") {
      return week.slice(0, 4).map((point, i) => ({
        ...point,
        label: `S${i + 1}`,
      }));
    }
    return week;
  }, [week, timeframe]);

  const displayPeak = Math.max(1, ...displayWeek.map((point) => point.count));

  return (
    <div className="flex flex-col gap-4 rounded-[22px] border border-white/[0.08] bg-[#141416] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
            style={{
              background: "rgba(255, 59, 48, 0.14)",
              border: "1px solid rgba(255, 59, 48, 0.22)",
            }}
          >
            <Activity className="h-3.5 w-3.5" style={{ color: ACCENT.base }} />
          </span>
          <h3 style={sectionTitleStyle}>{PROGRESS_LABELS.week}</h3>
        </div>
        <div style={pillStyle} role="radiogroup" aria-label="Periodo de tiempo">
          {TIMEFRAME_OPTIONS.map((option) => {
            const active = option.value === timeframe;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTimeframe(option.value as "7d" | "4s")}
                className="transition-transform duration-150 active:scale-95"
                style={pillButtonStyle(active)}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex h-36 items-end gap-2 sm:h-40">
        {displayWeek.map((point) => (
          <div key={point.date} className="flex flex-1 flex-col items-center gap-1.5">
            <span style={countStyle}>{point.count || ""}</span>
            <div
              className={`w-full rounded-t-xl transition-all ${
                point.count > 0
                  ? "bg-gradient-to-t from-red-500/20 to-red-500"
                  : "bg-white/5"
              }`}
              style={{ height: `${Math.max(4, (point.count / displayPeak) * 110)}px` }}
            />
            <span style={dayLabelStyle}>{point.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ConsistencyTracker;
