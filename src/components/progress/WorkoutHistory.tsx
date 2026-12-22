import { useState, type FC } from "react";
import { ChevronRight } from "lucide-react";
import type { PlannedExercise, RecentSession } from "@/hooks/useGymData";
import { formatVolume } from "@/hooks/useGymData";
import { GLASS, SURFACE, TEXT, TYPE } from "@/design/tokens";
import { PROGRESS_LABELS } from "@/lib/i18n";
import {
  SessionDetailSheet,
  type SessionDetailData,
} from "@/components/progress/SessionDetailSheet";

export interface WorkoutHistoryProps {
  recent: RecentSession[];
  onRepeatSession?: (session: SessionDetailData, planned: PlannedExercise[]) => void;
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
  fontSize: TYPE.callout.size,
  lineHeight: TYPE.callout.lineHeight,
  fontWeight: 600,
  color: TEXT.primary,
  minWidth: 0,
};

const subtitleStyle: React.CSSProperties = {
  fontSize: TYPE.caption.size,
  lineHeight: TYPE.caption.lineHeight,
  fontWeight: TYPE.caption.weight,
  color: TEXT.tertiary,
  marginTop: 2,
};

const volumeStyle: React.CSSProperties = {
  fontSize: TYPE.caption.size,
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
  letterSpacing: TYPE.label.tracking,
  color: TEXT.tertiary,
  textTransform: "uppercase",
  marginBottom: "10px",
};

export const WorkoutHistory: FC<WorkoutHistoryProps> = ({ recent, onRepeatSession }) => {
  const [selectedSession, setSelectedSession] = useState<SessionDetailData | null>(null);
  const sessions = recent.filter((session) => session.sets > 0 || session.volume > 0);

  return (
    <div>
      <h3 style={sectionTitleStyle} className="px-0.5">{PROGRESS_LABELS.history}</h3>
      {sessions.length === 0 ? (
        <div
          className="rounded-3xl border p-4"
          style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
        >
          <p style={{ ...subtitleStyle, color: TEXT.secondary, marginTop: 0 }}>
            {PROGRESS_LABELS.historyEmpty}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {sessions.map((session) => {
            const title = session.routineTitle || fallbackSessionTitle(session.started_at);
            return (
              <button
                key={session.id}
                type="button"
                aria-label={`Ver detalle de ${title}`}
                onClick={() =>
                  setSelectedSession({
                    id: session.id,
                    title,
                    startedAt: session.started_at,
                    completedAt: session.completed_at ?? null,
                    routineId: session.routine_id ?? null,
                    notes: session.notes ?? null,
                    totalVolumeKg: session.volume,
                    sets: (session.details ?? []).map((d) => ({
                      exerciseId: d.exerciseId,
                      setNumber: d.setNumber,
                      weight: d.weight,
                      reps: d.reps,
                      rpe: d.rpe,
                      isWarmup: d.isWarmup,
                      notes: d.notes ?? null,
                    })),
                  })
                }
                className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-transform active:scale-[0.99]"
                style={{
                  backgroundColor: SURFACE.l1,
                  borderColor: GLASS.border,
                  cursor: "pointer",
                }}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate" style={titleStyle}>
                    {title}
                  </p>
                  <p style={subtitleStyle}>
                    {formatSessionDate(session.started_at)} ·{" "}
                    {PROGRESS_LABELS.sessionSets(session.sets)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    style={{
                      ...volumeStyle,
                      borderColor: GLASS.border,
                      backgroundColor: GLASS.fillSubtle,
                    }}
                    className="rounded-full border px-2.5 py-1"
                  >
                    {formatVolume(session.volume)}
                  </span>
                  <ChevronRight size={15} style={{ color: TEXT.tertiary }} aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      <SessionDetailSheet
        session={selectedSession}
        onClose={() => setSelectedSession(null)}
        onRepeat={
          onRepeatSession
            ? (detail, planned) => {
                setSelectedSession(null);
                onRepeatSession(detail, planned);
              }
            : undefined
        }
      />
    </div>
  );
};

export default WorkoutHistory;
