import { useEffect, useMemo } from "react";
import { Calendar, Clock, Dumbbell, Flame, Play, X } from "lucide-react";
import {
  ACCENT,
  GLASS,
  RADIUS,
  SCRIM,
  STATUS,
  SURFACE,
  TEXT,
  TYPE,
  Z_INDEX,
} from "@/design/tokens";
import type { PlannedExercise } from "@/hooks/useGymData";
import { formatVolume } from "@/hooks/useGymData";
import { useExerciseCatalog } from "@/hooks/useExerciseCatalog";
import { epley } from "@/lib/workout/cronosSmartEngine";
import type { Exercise } from "@/types/supabase";
import { getExerciseDisplayName } from "@/utils/exerciseTranslation";

export interface SessionDetailSet {
  exerciseId: string;
  exerciseName?: string;
  setNumber: number;
  weight: number | null;
  reps: number | null;
  rpe?: number | null;
  isWarmup: boolean;
  notes?: string | null;
}

export interface SessionDetailData {
  id: string;
  title: string;
  startedAt: string;
  completedAt?: string | null;
  routineId?: string | null;
  notes?: string | null;
  sets: readonly SessionDetailSet[];
  totalVolumeKg?: number;
}

export interface SessionDetailSheetProps {
  session: SessionDetailData | null;
  onClose: () => void;
  onRepeat?: (session: SessionDetailData, planned: PlannedExercise[]) => void;
}

function cleanExerciseName(name: string): string {
  return name.replace(/\s*[•·-]\s*\d{3,5}$/, "");
}

function formatFullDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("es-MX", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  })
    .format(date)
    .replace(/\./g, "");
}

function formatDuration(startedAt: string, completedAt?: string | null): string | null {
  if (!completedAt) return null;
  const minutes = Math.round((Date.parse(completedAt) - Date.parse(startedAt)) / 60000);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  return `${minutes} min`;
}

export function buildRepeatPlannedExercises(
  session: SessionDetailData,
  catalogById: Map<string, Exercise>,
): PlannedExercise[] {
  const order: string[] = [];
  const workingCountById = new Map<string, number>();
  const totalCountById = new Map<string, number>();
  const fallbackNameById = new Map<string, string>();

  for (const s of session.sets) {
    if (!s.exerciseId) continue;
    if (!totalCountById.has(s.exerciseId)) {
      order.push(s.exerciseId);
    }
    totalCountById.set(s.exerciseId, (totalCountById.get(s.exerciseId) ?? 0) + 1);
    if (!s.isWarmup) {
      workingCountById.set(s.exerciseId, (workingCountById.get(s.exerciseId) ?? 0) + 1);
    }
    if (s.exerciseName && !fallbackNameById.has(s.exerciseId)) {
      fallbackNameById.set(s.exerciseId, s.exerciseName);
    }
  }

  return order.map((exerciseId, idx) => {
    const fromCatalog = catalogById.get(exerciseId);
    const fallbackName = fallbackNameById.get(exerciseId) ?? exerciseId;
    const exercise: Exercise = fromCatalog ?? {
      id: exerciseId,
      name: fallbackName,
      name_es: fallbackName,
      body_part: "general",
      target: "general",
      equipment: "body weight",
      gif_url: "",
      instructions: [],
      is_active: true,
      is_hidden: false,
    };
    const workingCount = workingCountById.get(exerciseId) ?? 0;
    const targetSets = Math.max(1, workingCount || totalCountById.get(exerciseId) || 3);
    return {
      rowId: `repeat-${session.id}-${exerciseId}-${idx}`,
      order_index: idx,
      target_sets: targetSets,
      target_reps_min: null,
      target_reps_max: null,
      rest_seconds: 90,
      dayIndex: null,
      dayLabel: "",
      exercise,
    };
  });
}

export function SessionDetailSheet({ session, onClose, onRepeat }: SessionDetailSheetProps) {
  const { exercises: catalogExercises } = useExerciseCatalog();

  useEffect(() => {
    if (!session) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [session, onClose]);

  const catalogById = useMemo(() => {
    const map = new Map<string, Exercise>();
    for (const ex of catalogExercises ?? []) {
      map.set(ex.id, ex);
    }
    return map;
  }, [catalogExercises]);

  const grouped = useMemo(() => {
    if (!session) return [];
    const order: string[] = [];
    const byExercise = new Map<
      string,
      { exerciseId: string; name: string; sets: SessionDetailSet[]; bestE1rm: number | null }
    >();
    for (const set of session.sets) {
      const cat = catalogById.get(set.exerciseId);
      const resolvedName = cleanExerciseName(
        cat ? getExerciseDisplayName(cat) : set.exerciseName || set.exerciseId,
      );
      let group = byExercise.get(set.exerciseId);
      if (!group) {
        group = { exerciseId: set.exerciseId, name: resolvedName, sets: [], bestE1rm: null };
        byExercise.set(set.exerciseId, group);
        order.push(set.exerciseId);
      }
      group.sets.push(set);
      if (!set.isWarmup && (set.weight ?? 0) > 0 && (set.reps ?? 0) > 0) {
        const est = Math.round(epley(set.weight ?? 0, set.reps ?? 0));
        group.bestE1rm = group.bestE1rm === null ? est : Math.max(group.bestE1rm, est);
      }
    }
    return order.map((id) => byExercise.get(id)!);
  }, [session, catalogById]);

  if (!session) return null;

  const workingSets = session.sets.filter((s) => !s.isWarmup);
  const computedVolume = workingSets.reduce(
    (sum, s) => sum + (s.weight ?? 0) * (s.reps ?? 0),
    0,
  );
  const volumeKg = session.totalVolumeKg ?? Math.round(computedVolume);
  const durationStr = formatDuration(session.startedAt, session.completedAt);
  const canRepeat = Boolean(onRepeat && grouped.length > 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detalle de sesión: ${session.title}`}
      className="fixed inset-0 flex items-end justify-center p-3 sm:items-center sm:p-4"
      style={{
        zIndex: Z_INDEX.modal,
        backgroundColor: SCRIM.modal,
        backdropFilter: GLASS.blurPlain12,
        WebkitBackdropFilter: GLASS.blurPlain12,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-y-auto rounded-3xl border p-4 shadow-2xl"
        style={{
          backgroundColor: SURFACE.l1,
          borderColor: GLASS.borderStrong,
          maxHeight: "85vh",
          paddingBottom: "max(16px, env(safe-area-inset-bottom))",
        }}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3
              className="m-0 truncate font-bold"
              style={{ fontSize: TYPE.title2.size, color: TEXT.primary }}
            >
              {session.title}
            </h3>
            <div
              className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
              style={{ color: TEXT.tertiary }}
            >
              <span className="inline-flex items-center gap-1 capitalize">
                <Calendar size={12} aria-hidden="true" />
                {formatFullDate(session.startedAt)}
              </span>
              {durationStr && (
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Clock size={12} aria-hidden="true" />
                  {durationStr}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Cerrar detalle de sesión"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: SURFACE.l2,
              borderColor: GLASS.border,
              color: TEXT.secondary,
              cursor: "pointer",
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div
            className="min-w-0 rounded-2xl border p-2.5 text-center"
            style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
          >
            <div style={{ fontSize: TYPE.caption.size, color: TEXT.tertiary }}>Series ef.</div>
            <div
              className="mt-0.5 font-mono font-bold tabular-nums"
              style={{ fontSize: TYPE.headline.size, color: TEXT.primary }}
            >
              {workingSets.length}
            </div>
          </div>
          <div
            className="min-w-0 rounded-2xl border p-2.5 text-center"
            style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
          >
            <div style={{ fontSize: TYPE.caption.size, color: TEXT.tertiary }}>Volumen</div>
            <div
              className="mt-0.5 truncate font-mono font-bold tabular-nums"
              style={{ fontSize: TYPE.subhead.size, color: TEXT.primary }}
            >
              {formatVolume(volumeKg)}
            </div>
          </div>
          <div
            className="min-w-0 rounded-2xl border p-2.5 text-center"
            style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
          >
            <div style={{ fontSize: TYPE.caption.size, color: TEXT.tertiary }}>Ejercicios</div>
            <div
              className="mt-0.5 font-mono font-bold tabular-nums"
              style={{ fontSize: TYPE.headline.size, color: TEXT.primary }}
            >
              {grouped.length}
            </div>
          </div>
        </div>

        {session.notes && session.notes.trim().length > 0 && (
          <div
            className="mt-3 rounded-2xl border px-3 py-2 text-xs"
            style={{
              backgroundColor: SURFACE.sunken,
              borderColor: GLASS.border,
              color: TEXT.secondary,
            }}
          >
            {session.notes}
          </div>
        )}

        <div className="mt-4 space-y-2.5">
          {grouped.length === 0 ? (
            <div
              className="rounded-2xl border p-4 text-center text-xs"
              style={{
                backgroundColor: SURFACE.sunken,
                borderColor: GLASS.border,
                color: TEXT.tertiary,
              }}
            >
              No hay detalle de series guardado para esta sesión.
            </div>
          ) : (
            grouped.map((group) => (
              <div
                key={group.exerciseId}
                className="overflow-hidden rounded-2xl border p-3"
                style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="flex min-w-0 items-center gap-1.5 truncate text-sm font-semibold"
                    style={{ color: TEXT.primary }}
                  >
                    <Dumbbell
                      size={13}
                      className="shrink-0"
                      style={{ color: ACCENT.text }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{group.name}</span>
                  </span>
                  {group.bestE1rm != null && (
                    <span
                      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums"
                      style={{
                        backgroundColor: ACCENT.subtle,
                        color: ACCENT.text,
                      }}
                    >
                      <Flame size={11} aria-hidden="true" />
                      {group.bestE1rm} kg 1RM
                    </span>
                  )}
                </div>

                <div className="mt-2 divide-y divide-white/5">
                  {group.sets.map((s, idx) => (
                    <div
                      key={`${group.exerciseId}-${s.setNumber}-${idx}`}
                      className="flex items-center justify-between gap-2 py-1.5 text-xs"
                    >
                      <span
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold tabular-nums"
                        style={{
                          backgroundColor: s.isWarmup ? STATUS.warning.muted : SURFACE.l2,
                          color: s.isWarmup ? STATUS.warning.text : TEXT.secondary,
                        }}
                      >
                        {s.isWarmup ? "W" : idx + 1}
                      </span>
                      <span
                        className="min-w-0 flex-1 font-mono font-semibold tabular-nums"
                        style={{ color: TEXT.primary }}
                      >
                        {s.weight != null ? `${s.weight} kg` : "—"} × {s.reps ?? "—"}
                      </span>
                      {s.rpe != null && (
                        <span
                          className="shrink-0 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums"
                          style={{
                            borderColor: GLASS.border,
                            backgroundColor: SURFACE.l2,
                            color: TEXT.secondary,
                          }}
                        >
                          RPE {s.rpe}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {canRepeat && (
          <button
            type="button"
            onClick={() => {
              const planned = buildRepeatPlannedExercises(session, catalogById);
              onRepeat?.(session, planned);
            }}
            className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: ACCENT.base,
              color: TEXT.onAccent,
              border: `1px solid ${ACCENT.border}`,
              borderRadius: RADIUS.control,
              cursor: "pointer",
            }}
          >
            <Play size={15} fill="currentColor" aria-hidden="true" />
            Repetir sesión hoy
          </button>
        )}
      </div>
    </div>
  );
}
