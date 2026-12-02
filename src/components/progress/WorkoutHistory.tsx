import type { FC } from "react";
import type { RecentSession } from "@/hooks/useGymData";
import { formatVolume } from "@/hooks/useGymData";
import { TEXT, TYPE } from "@/design/tokens";
import { PROGRESS_LABELS } from "@/lib/i18n";

export interface WorkoutHistoryProps {
  recent: RecentSession[];
}

function formatSessionDate(iso: string): string {
  return new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "short" })
    .format(new Date(iso))
    .replace(".", "");
}

function fallbackSessionTitle(iso: string): string {
  const weekday = new Intl.DateTimeFormat("es-MX", { weekday: "long" })
    .format(new Date(iso));
  const name = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return PROGRESS_LABELS.sessionFallback(name);
}

const titleStyle: React.CSSProperties = {
  fontSize: "15px",
  lineHeight: "1.3",
  fontWeight: 600,
  color: TEXT.primary,
  minWidth: 0,
};

const subtitleStyle: React.CSSProperties = {
  fontSize: "12px",
  lineHeight: TYPE.caption.lineHeight,
  fontWeight: TYPE.caption.weight,
  color: TEXT.tertiary,
  marginTop: 2,
};

const volumeStyle: React.CSSProperties = {
  fontSize: "12px",
  lineHeight: TYPE.mono.lineHeight,
  fontWeight: 700,
  fontFamily: TYPE.mono.font,
  letterSpacing: TYPE.mono.tracking,
  color: TEXT.primary,
  fontVariantNumeric: "tabular-nums",
};

const sectionTitleStyle: React.CSSProperties = {
  fontSize: TYPE.subhead.size,
  lineHeight: TYPE.subhead.lineHeight,
  fontWeight: 700,
  letterSpacing: "0.05em",
  color: TEXT.tertiary,
  textTransform: "uppercase",
  marginBottom: "10px",
};

export const WorkoutHistory: FC<WorkoutHistoryProps> = ({ recent }) => {
  const sessions = recent.filter((session) => session.sets > 0 || session.volume > 0);

  return (
    <div>
      <h3 style={sectionTitleStyle} className="px-0.5">{PROGRESS_LABELS.history}</h3>
      {sessions.length === 0 ? (
        <div className="rounded-[22px] border border-white/[0.08] bg-[#141416] p-4">
          <p style={{ ...subtitleStyle, color: TEXT.secondary, marginTop: 0 }}>
            {PROGRESS_LABELS.historyEmpty}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {sessions.map((session) => (
            <div
              key={session.id}
              className="flex items-center justify-between gap-3 rounded-[20px] border border-white/[0.08] bg-[#141416] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
            >
              <div className="min-w-0">
                <p className="truncate" style={titleStyle}>
                  {session.routineTitle || fallbackSessionTitle(session.started_at)}
                </p>
                <p style={subtitleStyle}>
                  {formatSessionDate(session.started_at)} ·{" "}
                  {PROGRESS_LABELS.sessionSets(session.sets)}
                </p>
              </div>
              <span
                style={volumeStyle}
                className="shrink-0 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1"
              >
                {formatVolume(session.volume)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default WorkoutHistory;
