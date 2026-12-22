import { useState } from "react";
import { ChevronRight, History } from "lucide-react";
import { Link } from "react-router-dom";
import { PROGRESS_PATH } from "@/components/shell/navItems";
import { ACCENT, GLASS, SURFACE, TEXT } from "@/design/tokens";
import type { PlannedExercise } from "@/hooks/useGymData";
import type { DashboardSession } from "@/lib/dashboard/dashboardMetrics";
import {
  SessionDetailSheet,
  type SessionDetailData,
} from "@/components/progress/SessionDetailSheet";

function formatSessionDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("es-MX", {
    day: "numeric", month: "short",
  });
}

function duration(startedAt: string, completedAt: string | null): string {
  if (!completedAt) return "En curso";
  const minutes = Math.round((Date.parse(completedAt) - Date.parse(startedAt)) / 60000);
  return Number.isFinite(minutes) && minutes > 0 ? `${minutes} min` : "—";
}

export function HistorySection({
  sessions,
  className,
  maxVisible = 3,
  onRepeatSession,
}: {
  sessions: readonly DashboardSession[];
  className?: string;
  maxVisible?: number;
  onRepeatSession?: (session: SessionDetailData, planned: PlannedExercise[]) => void;
}) {
  const [selectedSession, setSelectedSession] = useState<SessionDetailData | null>(null);
  const nonEmptySessions = sessions.filter((s) => s.sets.length > 0);
  const filteredSessions = nonEmptySessions.length > 0 ? nonEmptySessions : sessions;
  const visible = filteredSessions.slice(0, Math.min(maxVisible, 3));
  return (
    <section aria-label="Historial reciente" className={className}>
      <header className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold" style={{ color: TEXT.primary }}>
          <History size={16} style={{ color: ACCENT.base }} aria-hidden="true" /> Historial reciente
        </h2>
        <Link to={PROGRESS_PATH} className="text-xs font-semibold" style={{ color: ACCENT.text }}>
          Ver todo ›
        </Link>
      </header>
      {visible.length === 0 ? (
        <p className="text-sm" style={{ color: TEXT.tertiary }}>
          Cuando completes sesiones, verás aquí tu actividad más reciente.
        </p>
      ) : (
        <div
          className="divide-y divide-white/10 overflow-hidden rounded-2xl border"
          style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
        >
          {visible.map((session) => {
            const workingSets = session.sets.filter((set) => !set.isWarmup);
            const title = session.routineTitle?.trim() || "Sesión";
            return (
              <button
                key={session.id}
                type="button"
                aria-label={`Ver detalle de ${title}`}
                onClick={() =>
                  setSelectedSession({
                    id: session.id,
                    title,
                    startedAt: session.startedAt,
                    completedAt: session.completedAt,
                    routineId: session.routineId,
                    sets: session.sets.map((s, idx) => ({
                      exerciseId: s.exerciseId,
                      exerciseName: s.exerciseName,
                      setNumber: idx + 1,
                      weight: s.weight,
                      reps: s.reps,
                      isWarmup: s.isWarmup,
                    })),
                  })
                }
                className="flex min-h-[68px] w-full min-w-0 items-center justify-between gap-3 px-4 py-3 text-left transition-transform active:scale-[0.99]"
                style={{ cursor: "pointer" }}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold" style={{ color: TEXT.primary }}>
                    {title}
                  </p>
                  <p className="truncate font-mono text-xs tabular-nums" style={{ color: TEXT.secondary }}>
                    {formatSessionDate(session.startedAt)} · {duration(session.startedAt, session.completedAt)} · {workingSets.length} series
                  </p>
                </div>
                <span className="flex shrink-0 items-center gap-1 text-xs" style={{ color: TEXT.tertiary }}>
                  {session.completedAt ? "Completada" : "Incompleta"}
                  <ChevronRight size={14} aria-hidden="true" />
                </span>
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
    </section>
  );
}
