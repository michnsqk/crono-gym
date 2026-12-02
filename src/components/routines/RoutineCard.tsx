import { useCallback, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Copy, MoreHorizontal, Pencil, Play, Share2, Trash2 } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import type { RoutineWithExercises } from "@/hooks/useGymData";
import type { Exercise } from "@/types/supabase";
import { ACCENT, GLASS, MOTION, RADIUS, SOLID, SPACE, TEXT, TYPE, Z_INDEX } from "@/design/tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { hapticLight } from "@/lib/haptics";
import { ROUTINES_UI_LABELS, translateBodyPart, translateEquipment, translateTarget } from "@/lib/i18n";
import { resolveCatalogExerciseWithOverrides } from "@/lib/catalog/resolveExercise";
import { draftFromRoutine, displayDayLabel } from "@/lib/routines/routineDayModel";
import { cleanEquipmentLabel } from "@/lib/workout/cronosSmartEngine";
import { getExerciseDisplayName } from "@/utils/exerciseTranslation";

type RoutineCardRoutine = RoutineWithExercises & {
  routineMode: "single" | "weekly" | "legacy";
  is_favorite?: boolean;
};

export interface RoutineCardProps {
  routine: RoutineCardRoutine;
  /** Bumped by the catalog store; re-reads the exercise names. */
  catalogRevision?: number;
  onTrain: (routine: RoutineCardRoutine) => void;
  onEdit: () => void;
  onPlan?: () => void;
  onDuplicate?: (routine: RoutineCardRoutine) => void | Promise<void>;
  onShare?: (routine: RoutineCardRoutine) => void;
  onDelete?: (routine: RoutineCardRoutine) => void | Promise<void>;
}

function routineIsIncomplete(routine: RoutineWithExercises): boolean {
  const desc = routine.description ?? "";
  const hasBridge = desc.startsWith("{");
  return hasBridge && routine.exercises.length === 0;
}

function muscleLabel(exercise: Exercise): string {
  const raw = exercise.body_part?.trim() || exercise.target?.trim() || "";
  if (!raw) return "";
  return exercise.body_part ? translateBodyPart(raw) : translateTarget(raw);
}

function uniqueMuscles(routine: RoutineWithExercises, max = 3): string[] {
  const muscles: string[] = [];
  const seen = new Set<string>();
  for (const ex of routine.exercises) {
    const label = muscleLabel(ex.exercise);
    if (label && !seen.has(label)) {
      seen.add(label);
      muscles.push(label);
    }
    if (muscles.length >= max) break;
  }
  return muscles;
}

export function RoutineCard({
  routine,
  catalogRevision = 0,
  onTrain,
  onEdit,
  onPlan: _onPlan,
  onDuplicate,
  onShare,
  onDelete,
}: RoutineCardProps) {
  const reducedMotion = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showExercises, setShowExercises] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const incomplete = routineIsIncomplete(routine);
  const isWeekly = routine.routineMode === "weekly";
  const coachAssigned =
    routine.assignment_source === "coach" ||
    Boolean(routine.assigned_by) ||
    Boolean(routine.authored_by_coach);

  /**
   * The exercise names the card lists.
   *
   * A coach's rename has to reach the list too; the revision is what says "the
   * names may have moved", so the card does not have to guess when to re-read.
   */
  const exerciseNames = useMemo(
    () => routine.exercises.slice(0, 3).map((ex) => getExerciseDisplayName(ex.exercise)),
    [routine.exercises, catalogRevision],
  );

  const metrics = useMemo(() => {
    const draft = draftFromRoutine(routine);
    const trainingDays = draft.days.filter((d) => d.kind === "training");
    const exerciseCount = routine.exercises.length;
    const totalSets = routine.exercises.reduce((sum, ex) => sum + (ex.target_sets ?? 0), 0);
    const restSec = routine.exercises.reduce(
      (sum, ex) => sum + (ex.target_sets ?? 0) * (ex.rest_seconds ?? 0),
      0,
    );
    const minutes = Math.max(1, Math.round((totalSets * 45 + restSec) / 60));

    const dayLabels =
      isWeekly || routine.routineMode === "legacy"
        ? trainingDays.slice(0, 4).map((day) => {
            if (day.weekday != null && day.weekday >= 0 && day.weekday <= 6) {
              return ROUTINES_UI_LABELS.weekdaysShort[day.weekday];
            }
            const full = displayDayLabel(day, isWeekly ? "weekly" : "single");
            return full.slice(0, 3);
          })
        : [];

    return { exerciseCount, minutes, dayLabels, trainingDays: trainingDays.length };
  }, [routine, isWeekly]);

  const muscles = useMemo(() => uniqueMuscles(routine), [routine]);

  const pressStyle = reducedMotion
    ? undefined
    : { transition: `transform ${MOTION.fast} ${MOTION.easeOut}` };

  const trainButtonStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    width: "100%",
    height: 48,
    borderRadius: "14px",
    border: "none",
    background: incomplete
      ? "rgba(255, 59, 48, 0.35)"
      : "linear-gradient(180deg, #FF4D42 0%, #E62E24 100%)",
    color: TEXT.onAccent,
    fontSize: TYPE.subhead.size,
    fontWeight: 700,
    letterSpacing: "-0.01em",
    cursor: incomplete ? "not-allowed" : "pointer",
    opacity: incomplete ? 0.55 : 1,
    boxShadow: incomplete
      ? "none"
      : "0 8px 20px rgba(255, 59, 48, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.22)",
    transition: reducedMotion ? "none" : `transform ${MOTION.fast} ${MOTION.easeOut}`,
    ...pressStyle,
  };

  const supersetCodes = useMemo(() => {
    const codes = new Map<string, string>();
    const groupCounts = new Map<string, number>();
    for (const item of routine.exercises) {
      if (item.groupId) groupCounts.set(item.groupId, (groupCounts.get(item.groupId) ?? 0) + 1);
    }
    const groupLetters = new Map<string, string>();
    const groupPos = new Map<string, number>();
    let letterCode = 65;
    for (const item of routine.exercises) {
      const gid = item.groupId;
      if (!gid || (groupCounts.get(gid) ?? 0) < 2) continue;
      let letter = groupLetters.get(gid);
      if (!letter) {
        letter = String.fromCharCode(letterCode);
        letterCode += 1;
        groupLetters.set(gid, letter);
      }
      const pos = (groupPos.get(gid) ?? 0) + 1;
      groupPos.set(gid, pos);
      codes.set(item.rowId ?? item.exercise.id, `${letter}${pos}`);
    }
    return codes;
  }, [routine.exercises]);

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    setConfirmDelete(false);
  }, []);

  const handleEdit = useCallback(() => {
    closeMenu();
    onEdit();
  }, [closeMenu, onEdit]);

  const handleDuplicate = useCallback(() => {
    if (!onDuplicate) return;
    closeMenu();
    void onDuplicate(routine);
  }, [closeMenu, onDuplicate, routine]);

  const handleShare = useCallback(() => {
    if (!onShare) return;
    closeMenu();
    onShare(routine);
  }, [closeMenu, onShare, routine]);

  const handleDelete = useCallback(() => {
    if (!onDelete) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    closeMenu();
    void onDelete(routine);
  }, [closeMenu, confirmDelete, onDelete, routine]);

  const handleMenuClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    hapticLight();
    setMenuOpen((prev) => !prev);
  }, []);

  const handleMenuItemClick = useCallback((action: () => void) => {
    hapticLight();
    action();
  }, []);

  // 7-day schedule indicator for weekly plans
  const weekdayShort = ROUTINES_UI_LABELS.weekdaysShort;
  const todayWeekday = (new Date().getDay() + 6) % 7;
  const activeWeekdays = useMemo(
    () =>
      metrics.dayLabels
        .map((label) => {
          const weekday = (weekdayShort as readonly string[]).indexOf(label);
          return weekday >= 0 ? weekday : null;
        })
        .filter((w): w is number => w !== null),
    [metrics.dayLabels],
  );

  const hasHeaderBadges = isWeekly || coachAssigned;

  return (
    <GlassCard
      as="article"
      raised
      style={{
        borderRadius: "22px",
        backgroundColor: "#141416",
        borderColor: "rgba(255, 255, 255, 0.08)",
        boxShadow:
          "0 10px 28px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.04)",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "14px", padding: "16px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              {hasHeaderBadges && (
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  {isWeekly && (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "2px 8px",
                        borderRadius: "9999px",
                        background: "rgba(255, 59, 48, 0.14)",
                        border: "1px solid rgba(255, 59, 48, 0.24)",
                        color: "#FF6961",
                        fontSize: "10px",
                        fontWeight: 700,
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                      }}
                    >
                      {ROUTINES_UI_LABELS.weeklyPlanner}
                    </span>
                  )}
                  {coachAssigned && (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        padding: "2px 8px",
                        borderRadius: RADIUS.pill,
                        border: `1px solid ${ACCENT.border}`,
                        background: ACCENT.subtle,
                        color: ACCENT.text,
                        fontSize: "10px",
                        fontWeight: 700,
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                      }}
                    >
                      Asignada por tu Coach
                    </span>
                  )}
                </div>
              )}
              <h3
                style={{
                  margin: 0,
                  minWidth: 0,
                  fontSize: "19px",
                  lineHeight: "1.25",
                  fontWeight: 700,
                  letterSpacing: "-0.02em",
                  color: TEXT.primary,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {routine.title}
              </h3>
            </div>
            <button
              ref={triggerRef}
              type="button"
              onClick={handleMenuClick}
              aria-label={ROUTINES_UI_LABELS.options}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="transition-transform duration-150 active:scale-95"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 40,
                height: 40,
                borderRadius: "9999px",
                border: "1px solid rgba(255, 255, 255, 0.10)",
                background: "rgba(255, 255, 255, 0.04)",
                color: TEXT.secondary,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <MoreHorizontal size={18} aria-hidden="true" />
            </button>
          </div>

          {muscles.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {muscles.map((m) => (
                <span
                  key={m}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "3px 9px",
                    borderRadius: "9999px",
                    border: "1px solid rgba(255, 255, 255, 0.08)",
                    background: "rgba(255, 255, 255, 0.04)",
                    fontSize: "10px",
                    fontWeight: 600,
                    letterSpacing: "0.05em",
                    textTransform: "uppercase",
                    color: TEXT.secondary,
                  }}
                >
                  {m}
                </span>
              ))}
            </div>
          )}

          {metrics.dayLabels.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
              {["L", "M", "X", "J", "V", "S", "D"].map((letter, i) => {
                const isActive = activeWeekdays.includes(i);
                const isToday = i === todayWeekday;
                return (
                  <span
                    key={i}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: 24,
                      height: 24,
                      borderRadius: RADIUS.pill,
                      fontFamily: TYPE.mono.font,
                      fontSize: "11px",
                      fontWeight: 700,
                      color: isActive ? "#FF6961" : TEXT.tertiary,
                      background: isToday
                        ? "rgba(255, 59, 48, 0.18)"
                        : isActive
                          ? "rgba(255, 59, 48, 0.10)"
                          : "rgba(255, 255, 255, 0.03)",
                      border: isActive
                        ? "1px solid rgba(255, 59, 48, 0.35)"
                        : "1px solid rgba(255, 255, 255, 0.06)",
                    }}
                    title={weekdayShort[i]}
                  >
                    {isToday ? "•" : letter}
                  </span>
                );
              })}
            </div>
          )}

          {exerciseNames.length > 0 && (
            <p
              style={{
                margin: 0,
                fontSize: "12px",
                fontWeight: 500,
                color: TEXT.secondary,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {exerciseNames.map((name, i) => (
                <span key={i} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {name}
                  {i < routine.exercises.length - 1 && i < 2 ? ", " : ""}
                </span>
              ))}
              {routine.exercises.length > 3 && ` +${routine.exercises.length - 3} más`}
            </p>
          )}

          <p
            style={{
              margin: 0,
              fontFamily: TYPE.mono.font,
              fontSize: "11px",
              fontWeight: 600,
              letterSpacing: TYPE.mono.tracking,
              color: TEXT.tertiary,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {metrics.exerciseCount} {ROUTINES_UI_LABELS.exercises} · {metrics.trainingDays === 1 ? "1 día" : `${metrics.trainingDays} días`} · ~{metrics.minutes} {ROUTINES_UI_LABELS.minApprox}
          </p>

          {incomplete && (
            <p style={{ margin: 0, fontSize: TYPE.caption.size, color: TEXT.tertiary }}>
              {ROUTINES_UI_LABELS.incomplete}
            </p>
          )}

          {routine.exercises.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "2px" }}>
              <button
                type="button"
                aria-expanded={showExercises}
                onClick={() => setShowExercises((prev) => !prev)}
                className="transition-transform duration-150 active:scale-[0.98]"
                style={{
                  alignSelf: "flex-start",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  minHeight: 34,
                  padding: "0 12px",
                  borderRadius: RADIUS.pill,
                  border: "1px solid rgba(255, 255, 255, 0.09)",
                  background: "rgba(255, 255, 255, 0.04)",
                  color: TEXT.secondary,
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <span>
                  {showExercises
                    ? "Ocultar ejercicios"
                    : `Ver ejercicios (${metrics.exerciseCount})`}
                </span>
                {showExercises ? (
                  <ChevronUp size={13} aria-hidden="true" />
                ) : (
                  <ChevronDown size={13} aria-hidden="true" />
                )}
              </button>

              {showExercises && (
                <ul
                  style={{
                    margin: 0,
                    padding: "10px 12px",
                    listStyle: "none",
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                    borderRadius: "16px",
                    background: "rgba(0, 0, 0, 0.48)",
                    border: "1px solid rgba(255, 255, 255, 0.07)",
                  }}
                >
                  {routine.exercises.map((re, idx) => {
                    const resolved = resolveCatalogExerciseWithOverrides(re.exercise.id);
                    const exName = resolved?.displayName ?? getExerciseDisplayName(re.exercise);
                    const machineLabel =
                      resolved?.effectiveEquipmentName ??
                      cleanEquipmentLabel(re.exercise.equipment) ??
                      translateEquipment(re.exercise.equipment);
                    const ssCode = supersetCodes.get(re.rowId ?? re.exercise.id);
                    const repRange =
                      re.target_reps_min != null && re.target_reps_max != null
                        ? re.target_reps_min === re.target_reps_max
                          ? `${re.target_reps_min}`
                          : `${re.target_reps_min}-${re.target_reps_max}`
                        : re.target_reps_min ?? re.target_reps_max ?? "8-12";
                    return (
                      <li
                        key={re.rowId ?? `${re.exercise.id}-${idx}`}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "10px",
                          padding: "6px 0",
                          paddingLeft: ssCode ? 8 : 0,
                          borderLeft: ssCode ? `2px solid ${ACCENT.base}` : "none",
                          borderBottom:
                            idx < routine.exercises.length - 1
                              ? "1px solid rgba(255, 255, 255, 0.06)"
                              : "none",
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <span
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              fontSize: "13px",
                              fontWeight: 600,
                              color: TEXT.primary,
                              overflow: "hidden",
                            }}
                          >
                            {ssCode && (
                              <span
                                style={{
                                  flexShrink: 0,
                                  padding: "1px 6px",
                                  borderRadius: "9999px",
                                  background: ACCENT.subtle,
                                  border: `1px solid ${ACCENT.border}`,
                                  color: ACCENT.text,
                                  fontFamily: TYPE.mono.font,
                                  fontSize: "10px",
                                  fontWeight: 700,
                                }}
                              >
                                {ssCode}
                              </span>
                            )}
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {idx + 1}. {exName}
                            </span>
                          </span>
                          {machineLabel && (
                            <span
                              style={{
                                display: "block",
                                fontSize: "11px",
                                color: TEXT.tertiary,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {machineLabel}
                            </span>
                          )}
                          {re.note && (
                            <span
                              style={{
                                display: "block",
                                marginTop: 2,
                                fontSize: "11px",
                                color: "#FCA5A5",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              Nota: {re.note}
                            </span>
                          )}
                        </div>
                        <span
                          style={{
                            flexShrink: 0,
                            padding: "2px 8px",
                            borderRadius: "9999px",
                            background: "rgba(255, 255, 255, 0.05)",
                            fontFamily: TYPE.mono.font,
                            fontSize: "11px",
                            fontWeight: 600,
                            fontVariantNumeric: "tabular-nums",
                            color: TEXT.secondary,
                          }}
                        >
                          {re.target_sets ?? 3}×{repRange}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={incomplete}
          onClick={() => {
            if (!incomplete) {
              hapticLight();
              onTrain(routine);
            }
          }}
          aria-label={ROUTINES_UI_LABELS.startWorkout}
          style={trainButtonStyle}
          className={!incomplete && !reducedMotion ? "transition-transform duration-150 active:scale-[0.98]" : undefined}
        >
          <Play size={17} fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }} />
          {ROUTINES_UI_LABELS.startWorkout}
        </button>

        {menuOpen && (
          <div
            ref={menuRef}
            role="menu"
            aria-label={ROUTINES_UI_LABELS.options}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "absolute",
              bottom: "calc(100% + 8px)",
              right: 0,
              zIndex: Z_INDEX.popover,
              minWidth: 180,
              borderRadius: RADIUS.card,
              border: `1px solid ${GLASS.borderStrong}`,
              background: SOLID.popover,
              boxShadow: GLASS.shadow,
              padding: SPACE.xs,
              display: "flex",
              flexDirection: "column",
              gap: SPACE.xs,
              ...(reducedMotion
                ? {}
                : { animation: `cronos-sheet-up ${MOTION.fast} ${MOTION.easeOut} both` }),
            }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => handleMenuItemClick(handleEdit)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: SPACE.sm,
                width: "100%",
                minHeight: MOTION.minTouchTarget,
                padding: `0 ${SPACE.sm}px`,
                border: "none",
                borderRadius: RADIUS.control,
                background: "transparent",
                color: TEXT.primary,
                textAlign: "left",
                cursor: "pointer",
                fontSize: TYPE.subhead.size,
                fontWeight: 600,
              }}
            >
              <Pencil size={16} color={TEXT.secondary} aria-hidden="true" />
              {ROUTINES_UI_LABELS.editRoutine}
            </button>
            {onDuplicate && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleMenuItemClick(handleDuplicate)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: SPACE.sm,
                  width: "100%",
                  minHeight: MOTION.minTouchTarget,
                  padding: `0 ${SPACE.sm}px`,
                  border: "none",
                  borderRadius: RADIUS.control,
                  background: "transparent",
                  color: TEXT.primary,
                  textAlign: "left",
                  cursor: "pointer",
                  fontSize: TYPE.subhead.size,
                  fontWeight: 600,
                }}
              >
                <Copy size={16} color={TEXT.secondary} aria-hidden="true" />
                {ROUTINES_UI_LABELS.duplicate}
              </button>
            )}
            {onShare && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleMenuItemClick(handleShare)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: SPACE.sm,
                  width: "100%",
                  minHeight: MOTION.minTouchTarget,
                  padding: `0 ${SPACE.sm}px`,
                  border: "none",
                  borderRadius: RADIUS.control,
                  background: "transparent",
                  color: TEXT.primary,
                  textAlign: "left",
                  cursor: "pointer",
                  fontSize: TYPE.subhead.size,
                  fontWeight: 600,
                }}
              >
                <Share2 size={16} color={TEXT.secondary} aria-hidden="true" />
                Compartir link / QR
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleMenuItemClick(handleDelete)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: SPACE.sm,
                  width: "100%",
                  minHeight: MOTION.minTouchTarget,
                  padding: `0 ${SPACE.sm}px`,
                  border: "none",
                  borderRadius: RADIUS.control,
                  background: "transparent",
                  color: ACCENT.base,
                  textAlign: "left",
                  cursor: "pointer",
                  fontSize: TYPE.subhead.size,
                  fontWeight: 600,
                }}
              >
                <Trash2 size={16} color={ACCENT.base} aria-hidden="true" />
                {confirmDelete ? ROUTINES_UI_LABELS.deleteConfirm : ROUTINES_UI_LABELS.delete}
              </button>
            )}
          </div>
        )}
      </div>
    </GlassCard>
  );
}
