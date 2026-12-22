/**
 * WorkoutSummaryModal.tsx — what the session just did, and the button that saves it.
 *
 * Volume total (kg / lbs), elapsed time, sets completed, PR badges. The save
 * hand-off goes through `queueAndSync`/`pushSession`, which write
 * `workout_logs` + `completed_sets` -- no new migration, no new table.
 */

import { useCallback, useMemo, useState } from "react";
import { Check, Clock, Flame, Share2, TrendingUp, X } from "lucide-react";
import { newSessionId, type DraftExercise } from "../../lib/offlineStore";
import { queueAndSync } from "../../lib/sessionSync";
import { epley } from "@/lib/workout/cronosSmartEngine";
import { kgToLb } from "../../lib/profile";
import { useGymSettings } from "../../context/GymSettingsContext";
import {
  buildShareCardInput,
  pendingSets as pendingSetsOf,
} from "../../lib/workout/shareCardModel";
import {
  ACCENT,
  GLASS,
  MOTION,
  RADIUS,
  SPACE,
  STATUS,
  SURFACE,
  TEXT,
  TYPE,
  SCRIM,
  Z_INDEX,
} from "../../design/tokens";
import { supabase } from "@lib/supabase";
import { SUMMARY_PENDING_LABELS } from "../../lib/i18n";
import { getExerciseDisplayName } from "@/utils/exerciseTranslation";
import { getTonnageEquivalence } from "@/lib/workout/cronosWrappedEngine";
import { WorkoutShareStudio } from "./WorkoutShareStudio";

const POST_JOINTS = ["Hombro", "Rodilla", "Espalda baja", "Muñeca", "Codo"] as const;

export interface WorkoutSummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  routineTitle: string;
  /** Client UUID v4 of the active workout log so saving from the summary is idempotent. */
  logId?: string;
  /** Session-level notes captured during the workout. */
  notes?: string | null;
  startedAt: string;
  completedAt: string;
  exercises: readonly DraftExercise[];
  userId: string;
  routineId: string | null;
  onSaved: () => void;
  /** `LISTO` on the share step: the session is closed and the app returns home. */
  onDone: () => void;
}

type SummaryTab = "resumen" | "compartir";

export function WorkoutSummaryModal({
  isOpen,
  onClose,
  routineTitle,
  logId: propLogId,
  notes: propNotes = null,
  startedAt,
  completedAt,
  exercises,
  userId,
  routineId,
  onSaved,
  onDone,
}: WorkoutSummaryModalProps) {
  const { weightUnit } = useGymSettings();
  const [fallbackLogId] = useState(() => newSessionId());
  const effectiveLogId = propLogId && propLogId.trim().length > 0 ? propLogId : fallbackLogId;
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [tab, setTab] = useState<SummaryTab>("resumen");
  const [postEnergy, setPostEnergy] = useState<number | null>(null);
  const [postSleep, setPostSleep] = useState<number>(7);
  const [postJoints, setPostJoints] = useState<string[]>([]);
  /**
   * What the athlete decided about the unchecked rows.
   *
   * `null` means "not asked yet"; the banner is the question. Once answered the
   * numbers below follow that answer and never flip back on a re-render.
   */
  const [includePending, setIncludePending] = useState<boolean | null>(null);

  const pending = useMemo(() => pendingSetsOf(exercises), [exercises]);
  const pendingCount = pending.length;
  // Until the athlete answers, the summary shows the session that was actually
  // checked: promising volume for work nobody marked would be the lie.
  const pendingIncluded = includePending === true;

  const countedExercises = useMemo(() => {
    if (!pendingIncluded) return exercises;
    // Only the rows that were *pending* come back: a row with nothing typed in
    // it is empty, and marking it complete would invent a set.
    const pendingKeys = new Set(pending.map(({ exercise, setNumber }) => `${exercise.key}#${setNumber}`));
    return exercises.map((exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set, index) =>
        pendingKeys.has(`${exercise.key}#${index + 1}`) ? { ...set, completed: true } : set,
      ),
    }));
  }, [exercises, pendingIncluded, pending]);

  const totalSets = useMemo(
    () => countedExercises.reduce((n, e) => n + e.sets.filter((s) => s.completed).length, 0),
    [countedExercises],
  );
  const totalRows = useMemo(
    () => countedExercises.reduce((n, e) => n + e.sets.length, 0),
    [countedExercises],
  );
  const completedSets = totalSets;
  const totalVolumeKg = useMemo(
    () =>
      countedExercises.reduce(
        (n, e) =>
          n +
          e.sets.reduce(
            (m, s) =>
              m +
              (s.completed ? (Number.parseFloat(s.weight) || 0) * (Number.parseInt(s.reps, 10) || 0) : 0),
            0,
          ),
        0,
      ),
    [countedExercises],
  );
  const started = new Date(startedAt);
  const completed = new Date(completedAt);
  const elapsedSeconds = Math.round((completed.getTime() - started.getTime()) / 1000);
  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  const elapsedRemainder = elapsedSeconds % 60;
  const volumeLabel = weightUnit === "kg"
    ? `${totalVolumeKg.toFixed(1)} kg`
    : `${kgToLb(totalVolumeKg).toFixed(1)} lbs`;
  const tonnageEquivalence = useMemo(
    () => getTonnageEquivalence(totalVolumeKg),
    [totalVolumeKg],
  );

  const prExercises = useMemo(
    () =>
      countedExercises.filter((e) =>
        e.sets.some(
          (s) => s.completed && (s.weight && Number.parseFloat(s.weight) > 0),
        ),
      ),
    [countedExercises],
  );

  /**
   * A session of nothing.
   *
   * Saving an empty payload is worse than refusing: it writes a `workout_logs`
   * row with zero sets and no volume, which then shows up in history as a
   * training day that never happened. The athlete has to say what the rows are
   * first -- include them, or mark the ones they did.
   */
  const nothingCounted = completedSets === 0 && totalRows > 0;
  /** The rows were typed but never checked: that is the decision still open. */
  const awaitingPendingDecision = nothingCounted && pendingCount > 0 && includePending === null;

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      const normalizedNotes =
        typeof propNotes === "string" && propNotes.trim().length > 0 ? propNotes : null;
      const payload = {
        logId: effectiveLogId,
        userId,
        routineId,
        startedAt,
        completedAt,
        notes: normalizedNotes,
        sets: countedExercises.flatMap((e) =>
          e.sets
            .map((s, setIndex) => ({ s, setIndex }))
            .filter(({ s }) => s.completed)
            .map(({ s, setIndex }) => {
              const weightNum = Number.parseFloat(s.weight) || 0;
              const repsNum = Number.parseInt(s.reps, 10) || 0;
              const rpeParsed = s.rpe ? Number.parseFloat(s.rpe) : Number.NaN;
              const rpeNum = Number.isFinite(rpeParsed) ? rpeParsed : null;
              const isWarmup = s.kind === "warmup";
              const e1rmKg =
                !isWarmup && weightNum > 0 && repsNum > 0
                  ? Math.round(epley(weightNum, repsNum) * 10) / 10
                  : null;
              return {
                exercise_id: e.exercise.id,
                set_number: setIndex + 1,
                weight: weightNum,
                reps: repsNum,
                rpe: rpeNum,
                is_warmup: isWarmup,
                set_kind: s.kind ?? "normal",
                e1rm_kg: e1rmKg,
                notes: s.notes ?? null,
                created_at: completedAt,
              };
            }),
        ),
      };
      await queueAndSync(payload);
      if (postEnergy !== null || postJoints.length > 0) {
        const checkedOn = completedAt.slice(0, 10);
        try {
          window.localStorage.setItem(
            `cronos:last_post_checkin_v1:${userId}`,
            JSON.stringify({
              checkedOn,
              phase: "post",
              energy: postEnergy ?? 3,
              sleepHours: postSleep,
              jointDiscomfort: postJoints,
            }),
          );
        } catch {
          // Ignore storage quota failure.
        }
        try {
          void Promise.resolve(
            supabase.from("session_checkins").upsert(
              {
                user_id: userId,
                checked_on: checkedOn,
                phase: "post",
                energy: postEnergy ?? 3,
                sleep_hours: postSleep,
                soreness: postEnergy !== null && postEnergy <= 2 ? 4 : 2,
                joint_discomfort: postJoints,
              },
              { onConflict: "user_id,checked_on" },
            ),
          ).catch(() => {});
        } catch {
          // Fail-silent offline or mocked environments.
        }
      }
      setSaved(true);
      onSaved();
    } catch {
      // The queue persists; the surface can retry. The modal stays open so the
      // athlete can try again rather than losing the session.
    } finally {
      setSaving(false);
    }
  }, [countedExercises, effectiveLogId, propNotes, userId, routineId, startedAt, completedAt, onSaved, postEnergy, postSleep, postJoints]);

  const shareInput = useMemo(
    () =>
      buildShareCardInput(countedExercises, {
        routineTitle,
        startedAt,
        completedAt,
        includePending: pendingIncluded,
      }),
    [countedExercises, routineTitle, startedAt, completedAt, pendingIncluded],
  );

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: Z_INDEX.modal,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: SCRIM.modal,
        backdropFilter: "blur(8px)",
      }}
    >
      <div
        style={{
          width: "90vw",
          maxWidth: 420,
          maxHeight: "85vh",
          borderRadius: RADIUS.modal,
          background: GLASS.fill,
          border: `1px solid ${GLASS.border}`,
          boxShadow: GLASS.shadow,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: SPACE.sm,
            padding: `${SPACE.md} ${SPACE.lg}`,
            borderBottom: `1px solid ${GLASS.border}`,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: SPACE.sm,
            }}
          >
            <h3
              style={{
                margin: 0,
                fontSize: TYPE.title2.size,
                fontWeight: TYPE.title2.weight,
                color: TEXT.primary,
              }}
            >
              ¡Entrenamiento Completado!
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar resumen"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                minWidth: MOTION.minTouchTarget,
                minHeight: MOTION.minTouchTarget,
                borderRadius: RADIUS.control,
                border: `1px solid ${GLASS.border}`,
                background: "transparent",
                color: TEXT.secondary,
                cursor: "pointer",
              }}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div role="tablist" aria-label="Secciones del resumen" style={{ display: "flex", gap: SPACE.xs }}>
            {(["resumen", "compartir"] as const).map((value) => {
              const selected = tab === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(value)}
                  style={{
                    flex: "1 1 0",
                    minHeight: 44,
                    padding: `0 ${SPACE.sm}px`,
                    borderRadius: RADIUS.pill,
                    border: `1px solid ${selected ? ACCENT.base : GLASS.border}`,
                    background: selected ? ACCENT.subtle : "transparent",
                    color: selected ? TEXT.primary : TEXT.secondary,
                    fontSize: TYPE.caption.size,
                    fontWeight: 600,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: SPACE.xs,
                    cursor: "pointer",
                  }}
                >
                  {value === "compartir" ? <Share2 size={14} aria-hidden="true" /> : null}
                  {value === "compartir" ? "Compartir Story" : "Resumen"}
                </button>
              );
            })}
          </div>
        </div>

        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: tab === "compartir" ? 0 : SPACE.md,
            display: "flex",
            flexDirection: "column",
            gap: SPACE.md,
          }}
        >
          {tab === "compartir" ? (
            <WorkoutShareStudio input={shareInput} onDone={onDone} />
          ) : (
            <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: SPACE.sm,
            }}
          >
            <StatCard
              label="Volumen total"
              value={volumeLabel}
              icon={<TrendingUp size={18} aria-hidden="true" />}
            />
            <StatCard
              label="Tiempo"
              value={`${elapsedMinutes}m ${elapsedRemainder.toString().padStart(2, "0")}s`}
              icon={<Clock size={18} aria-hidden="true" />}
            />
            <StatCard
              label="Series"
              value={`${completedSets} de ${totalRows}`}
              icon={<Check size={18} aria-hidden="true" />}
            />
            <StatCard
              label="Ejercicios"
              value={String(exercises.length)}
              icon={<Flame size={18} aria-hidden="true" />}
            />
          </div>

          {pendingCount > 0 && (
            <div
              role="group"
              aria-label={SUMMARY_PENDING_LABELS.title(pendingCount)}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: SPACE.sm,
                padding: SPACE.md,
                borderRadius: RADIUS.card,
                border: `1px solid ${ACCENT.border}`,
                background: ACCENT.subtle,
              }}
            >
              <p style={{ margin: 0, fontSize: TYPE.subhead.size, fontWeight: 600, color: TEXT.primary }}>
                {SUMMARY_PENDING_LABELS.title(pendingCount)}
              </p>
              <p style={{ margin: 0, fontSize: TYPE.caption.size, color: TEXT.secondary }}>
                {includePending === null
                  ? "Decide qué pasa con ellas antes de guardar."
                  : pendingIncluded
                    ? SUMMARY_PENDING_LABELS.included
                    : SUMMARY_PENDING_LABELS.omitted}
              </p>
              <div style={{ display: "flex", gap: SPACE.sm, flexWrap: "wrap" }}>
                <button
                  type="button"
                  aria-pressed={pendingIncluded}
                  onClick={() => setIncludePending(true)}
                  style={{
                    flex: "1 1 auto",
                    minHeight: MOTION.minTouchTarget,
                    padding: `0 ${SPACE.md}px`,
                    borderRadius: RADIUS.control,
                    border: `1px solid ${pendingIncluded ? ACCENT.base : GLASS.border}`,
                    background: pendingIncluded ? ACCENT.base : "transparent",
                    color: pendingIncluded ? TEXT.onAccent : TEXT.primary,
                    fontSize: TYPE.caption.size,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  ✓ {SUMMARY_PENDING_LABELS.include}
                </button>
                <button
                  type="button"
                  aria-pressed={includePending === false}
                  onClick={() => setIncludePending(false)}
                  style={{
                    flex: "1 1 auto",
                    minHeight: MOTION.minTouchTarget,
                    padding: `0 ${SPACE.md}px`,
                    borderRadius: RADIUS.control,
                    border: `1px solid ${includePending === false ? ACCENT.base : GLASS.border}`,
                    background: includePending === false ? ACCENT.base : "transparent",
                    color: includePending === false ? TEXT.onAccent : TEXT.primary,
                    fontSize: TYPE.caption.size,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {SUMMARY_PENDING_LABELS.omit}
                </button>
              </div>
            </div>
          )}

          {prExercises.length > 0 && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: SPACE.xs,
              }}
            >
              <h4
                style={{
                  margin: 0,
                  fontSize: TYPE.caption.size,
                  fontWeight: TYPE.caption.weight,
                  letterSpacing: TYPE.caption.tracking,
                  color: TEXT.secondary,
                  textTransform: "uppercase",
                }}
              >
                Récords de esta sesión
              </h4>
              <ul
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "flex",
                  flexDirection: "column",
                  gap: SPACE.xs,
                }}
              >
                {prExercises.map((e) => {
                  const best = e.sets
                    .filter((s) => s.completed)
                    .reduce(
                      (best, s) => {
                        const w = Number.parseFloat(s.weight) || 0;
                        return w > best.weight ? { weight: w, reps: Number.parseInt(s.reps, 10) || 0 } : best;
                      },
                      { weight: 0, reps: 0 },
                    );
                  return (
                    <li
                      key={e.exercise.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: SPACE.sm,
                        fontSize: TYPE.body.size,
                        color: TEXT.primary,
                      }}
                    >
                      <span style={{ flex: 1, minWidth: 0 }}>
                        {getExerciseDisplayName(e.exercise)}
                      </span>
                      <span
                        style={{
                          fontFamily: TYPE.mono.font,
                          fontVariantNumeric: "tabular-nums",
                          color: ACCENT.text,
                        }}
                      >
                        {best.weight.toFixed(1)} kg × {best.reps}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div
            style={{
              padding: SPACE.sm,
              borderRadius: RADIUS.control,
              border: `1px solid ${STATUS.warning.border}`,
              background: STATUS.warning.muted,
              color: STATUS.warning.text,
              fontSize: TYPE.caption.size,
              fontWeight: 600,
            }}
          >
            {tonnageEquivalence.headline}
          </div>

          <div
            aria-label="Check-in post-entreno 3 segundos"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: SPACE.xs,
              padding: SPACE.sm,
              borderRadius: RADIUS.card,
              border: `1px solid ${GLASS.border}`,
              background: SURFACE.l1,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: TYPE.caption.size, fontWeight: 700, color: TEXT.primary }}>
                Check-in post-entreno (rápido)
              </span>
              <span style={{ fontSize: TYPE.caption.size, color: TEXT.tertiary }}>
                Alimenta tu IA
              </span>
            </div>
            <div style={{ display: "flex", gap: SPACE.xs, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: TYPE.caption.size, color: TEXT.secondary }}>Energía:</span>
              {[1, 2, 3, 4, 5].map((lvl) => {
                const active = postEnergy === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPostEnergy(lvl)}
                    style={{
                      minWidth: MOTION.minTouchTarget,
                      minHeight: MOTION.minTouchTarget,
                      borderRadius: RADIUS.control,
                      border: `1px solid ${active ? ACCENT.border : GLASS.border}`,
                      background: active ? ACCENT.subtle : SURFACE.l2,
                      color: active ? ACCENT.text : TEXT.primary,
                      fontFamily: TYPE.mono.font,
                      fontVariantNumeric: "tabular-nums",
                      fontSize: TYPE.caption.size,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {lvl}
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={postSleep <= 5}
                onClick={() => setPostSleep((prev) => (prev <= 5 ? 7 : 5))}
                style={{
                  minHeight: MOTION.minTouchTarget,
                  padding: `0 ${SPACE.sm}px`,
                  borderRadius: RADIUS.control,
                  border: `1px solid ${postSleep <= 5 ? STATUS.warning.border : GLASS.border}`,
                  background: postSleep <= 5 ? STATUS.warning.muted : SURFACE.l2,
                  color: postSleep <= 5 ? STATUS.warning.text : TEXT.secondary,
                  fontSize: TYPE.caption.size,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {postSleep <= 5 ? "Sueño bajo" : "Sueño OK"}
              </button>
            </div>
            <div style={{ display: "flex", gap: SPACE.xs, flexWrap: "wrap" }}>
              {POST_JOINTS.map((joint) => {
                const selected = postJoints.includes(joint);
                return (
                  <button
                    key={joint}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setPostJoints((prev) =>
                        prev.includes(joint) ? prev.filter((j) => j !== joint) : [...prev, joint],
                      )
                    }
                    style={{
                      minHeight: MOTION.minTouchTarget,
                      padding: `0 ${SPACE.sm}px`,
                      borderRadius: RADIUS.pill,
                      border: `1px solid ${selected ? STATUS.warning.border : GLASS.border}`,
                      background: selected ? STATUS.warning.muted : SURFACE.l2,
                      color: selected ? STATUS.warning.text : TEXT.secondary,
                      fontSize: TYPE.caption.size,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {joint}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            style={{
              marginTop: SPACE.md,
              paddingTop: SPACE.md,
              borderTop: `1px solid ${GLASS.border}`,
              fontSize: TYPE.caption.size,
              color: TEXT.tertiary,
              textAlign: "center",
            }}
          >
            {routineTitle}
          </div>
            </>
          )}
        </div>

        {tab === "resumen" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: SPACE.sm,
            padding: `${SPACE.md} ${SPACE.lg}`,
            borderTop: `1px solid ${GLASS.border}`,
          }}
        >
          <button
            type="button"
            disabled={saving || saved || nothingCounted}
            onClick={handleSave}
            style={{
              width: "100%",
              minHeight: 56,
              borderRadius: RADIUS.button,
              border: `1px solid ${nothingCounted ? GLASS.border : ACCENT.base}`,
              background: saving || saved || nothingCounted ? GLASS.fill : ACCENT.base,
              color: saving || saved || nothingCounted ? TEXT.secondary : TEXT.onAccent,
              fontSize: TYPE.headline.size,
              fontWeight: 700,
              cursor: (saving || saved || nothingCounted) ? "default" : "pointer",
              transition: `filter ${MOTION.fast} ${MOTION.standard}`,
            }}
          >
            {saved
              ? "Guardado"
              : saving
                ? "Guardando…"
                : awaitingPendingDecision
                  ? "Decide qué pasa con las series"
                  : nothingCounted
                    ? "Marca al menos una serie"
                    : "Guardar sesión"}
          </button>
          {!saved && (
            <button
              type="button"
              onClick={onClose}
              style={{
                width: "100%",
                minHeight: 44,
                borderRadius: RADIUS.button,
                border: `1px solid ${GLASS.border}`,
                background: "transparent",
                color: TEXT.secondary,
                fontSize: TYPE.body.size,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              No guardar
            </button>
          )}
        </div>
        )}
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: JSX.Element;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: SPACE.xs,
        padding: SPACE.md,
        borderRadius: RADIUS.card,
        background: GLASS.fill,
        border: `1px solid ${GLASS.border}`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: SPACE.xs,
        }}
      >
        {icon}
        <span
          style={{
            fontSize: TYPE.caption.size,
            fontWeight: TYPE.caption.weight,
            letterSpacing: TYPE.caption.tracking,
            textTransform: "uppercase",
            color: TEXT.secondary,
          }}
        >
          {label}
        </span>
      </div>
      <span
        style={{
          fontFamily: TYPE.mono.font,
          fontSize: TYPE.body.size,
          fontWeight: 700,
          fontVariantNumeric: "tabular-nums",
          color: TEXT.primary,
        }}
      >
        {value}
      </span>
    </div>
  );
}
