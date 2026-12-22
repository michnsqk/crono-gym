import type { FC } from "react";
import { useMemo, useState } from "react";
import { Activity } from "lucide-react";
import type { WeekPoint } from "@/hooks/useGymData";
import { ACCENT, GLASS, RADIUS, SURFACE, TEXT, TYPE } from "@/design/tokens";
import { PROGRESS_LABELS } from "@/lib/i18n";

export interface ConsistencyTrackerProps {
  week: WeekPoint[];
  fourWeeks?: WeekPoint[];
}

type TimeframeKey = "7d" | "4w";

const TIMEFRAME_OPTIONS: readonly { value: TimeframeKey; label: string }[] = [
  { value: "7d", label: "7D" },
  { value: "4w", label: "4S" },
];

const EMPTY_FOUR_WEEKS: WeekPoint[] = [
  { label: "S1", date: "empty-w1", count: 0 },
  { label: "S2", date: "empty-w2", count: 0 },
  { label: "S3", date: "empty-w3", count: 0 },
  { label: "S4", date: "empty-w4", count: 0 },
];

const pillStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 2,
  backgroundColor: GLASS.fillSubtle,
  border: `1px solid ${GLASS.border}`,
  borderRadius: RADIUS.pill,
  padding: "2px",
};

const pillButtonStyle = (active: boolean): React.CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 44,
  minHeight: 44,
  borderRadius: RADIUS.pill,
  border: "none",
  backgroundColor: active ? ACCENT.base : "transparent",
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
  fontSize: TYPE.label.size,
  lineHeight: TYPE.caption.lineHeight,
  fontWeight: 500,
  color: TEXT.tertiary,
  textTransform: "capitalize",
};

export const ConsistencyTracker: FC<ConsistencyTrackerProps> = ({ week, fourWeeks }) => {
  const [timeframe, setTimeframe] = useState<TimeframeKey>("7d");

  const displayWeek = useMemo(() => {
    if (timeframe === "4w") {
      if (fourWeeks && fourWeeks.length > 0) {
        return fourWeeks;
      }
      return EMPTY_FOUR_WEEKS;
    }
    return week;
  }, [week, fourWeeks, timeframe]);

  const displayPeak = Math.max(1, ...displayWeek.map((point) => point.count));

  return (
    <div
      className="flex min-w-0 max-w-full flex-col gap-4 overflow-hidden rounded-3xl border p-4 sm:p-5"
      style={{
        backgroundColor: SURFACE.l1,
        borderColor: GLASS.border,
      }}
    >
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: ACCENT.subtle,
              border: `1px solid ${ACCENT.border}`,
            }}
          >
            <Activity className="h-3.5 w-3.5" style={{ color: ACCENT.base }} aria-hidden="true" />
          </span>
          <h3 style={sectionTitleStyle} className="truncate">
            {PROGRESS_LABELS.week}
          </h3>
        </div>
        <div style={pillStyle} role="radiogroup" aria-label="Periodo de tiempo" className="shrink-0">
          {TIMEFRAME_OPTIONS.map((option) => {
            const active = option.value === timeframe;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTimeframe(option.value)}
                className="transition-transform duration-fast active:scale-95"
                style={pillButtonStyle(active)}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex h-36 min-w-0 items-end gap-2 sm:h-40">
        {displayWeek.map((point) => {
          const isFilled = point.count > 0;
          return (
            <div key={point.date} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <span style={countStyle}>{point.count || ""}</span>
              <div
                data-active={isFilled ? "true" : "false"}
                className="w-full rounded-t-xl transition-all"
                style={{
                  height: `${Math.max(4, (point.count / displayPeak) * 110)}px`,
                  backgroundColor: isFilled ? ACCENT.base : GLASS.fillSubtle,
                  border: isFilled
                    ? `1px solid ${ACCENT.border}`
                    : `1px solid ${GLASS.border}`,
                }}
              />
              <span style={dayLabelStyle} className="truncate">
                {point.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ConsistencyTracker;
