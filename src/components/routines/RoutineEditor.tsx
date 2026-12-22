/**
 * RoutineEditor.tsx — armador de rutinas (Apple HIG iOS 18)
 *
 * - `single`: rutina individual, un solo día
 * - `weekly`: estudio semanal con navegación horizontal de días
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Trash2,
  Moon,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Sparkles,
  ArrowUp,
  ArrowDown,
  Copy,
  X,
  Activity,
  Link2,
  Unlink,
  ArrowLeftRight,
  AlertTriangle,
  Zap,
  StickyNote,
} from "lucide-react";
import { recommendSmartRest } from "@/lib/workout/smartRestAdvisor";
import { useOutletContext } from "react-router-dom";
import type { WorkspaceOutletContext } from "@/App";
import type { RoutineWithExercises } from "@/hooks/useGymData";
import type { Exercise } from "@/types/supabase";
import type { RoutineDraftV2, RoutineDay, DraftExercise } from "@/lib/routines/routineDayModel";
import { draftFromRoutine, validateDraft, normalizeDays, swapDayContents } from "@/lib/routines/routineDayModel";
import { saveRoutine, flushSave, subscribeSave, type SaveResult } from "@/lib/routines/saveRoutine";
import {
  estimateMinutes,
  getExerciseName,
  getRepLabel,
} from "@/lib/routines/routineDraftModel";
import {
  QUICK_ROUTINE_TEMPLATES,
  REP_RANGE_PRESETS,
  cleanupOrphanSupersets,
  computeSupersetBadges,
  computeVolumeAlerts,
  formatRepRange,
  pickQuickTemplateExercises,
  primarySlugForExercise,
  type QuickTemplateId,
} from "@/lib/routines/routineEditorHelpers";
import { setImmersiveEditorActive } from "@/components/shell/immersiveEditorStore";
import { countMuscleSets } from "@/components/MuscleReadonlyMap";
import { UnifiedExerciseSelectorSheet, type SelectorTab } from "@/components/UnifiedExerciseSelectorSheet";
import { MuscleReadonlyMap } from "@/components/MuscleReadonlyMap";
import type { Slug } from "react-muscle-highlighter";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { hapticLight, hapticSuccess } from "@/lib/haptics";
import { translateBodyPart, translateMuscle } from "@/lib/i18n";
import { loadCatalog } from "@/lib/catalog/catalogLoader";
import { CRONOS_MACHINERY_EXERCISES } from "@/lib/catalog/machinerySeedExercises";
import { resolveMediaUrl } from "@/lib/media/mediaResolver";
import {
  ACCENT,
  FONT_SANS,
  GLASS,
  MOTION,
  RADIUS,
  SOLID,
  STATUS,
  SURFACE,
  TEXT,
  TYPE,
} from "@/design/tokens";

const QUICK_MUSCLE_PICKERS: readonly { label: string; slug: Slug }[] = [
  { label: "+ Pecho", slug: "chest" },
  { label: "+ Espalda", slug: "upper-back" },
  { label: "+ Pierna", slug: "quadriceps" },
  { label: "+ Glúteo", slug: "gluteal" },
  { label: "+ Hombros", slug: "deltoids" },
  { label: "+ Bíceps", slug: "biceps" },
  { label: "+ Tríceps", slug: "triceps" },
  { label: "+ Abdomen", slug: "abs" },
];

const WEEKDAYS_SHORT = ["L", "M", "X", "J", "V", "S", "D"];
const WEEKDAYS_FULL = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

function shortMuscleLabel(slug: Slug): string {
  if (slug === "upper-back") return "Espalda";
  if (slug === "abs") return "Abdomen";
  if (slug === "quadriceps") return "Pierna";
  return translateMuscle(slug);
}

function getMuscleBreakdown(counts: Map<Slug, number>): { slug: Slug; label: string; sets: number }[] {
  return Array.from(counts.entries())
    .filter(([, sets]) => sets > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([slug, sets]) => ({
      slug,
      label: shortMuscleLabel(slug),
      sets,
    }));
}

export function buildSuggestedName(counts: Map<Slug, number>): string | null {
  const breakdown = getMuscleBreakdown(counts);
  if (breakdown.length === 0) return null;
  const topLabels: string[] = [];
  for (const item of breakdown) {
    if (!topLabels.includes(item.label)) {
      topLabels.push(item.label);
    }
    if (topLabels.length === 2) break;
  }
  return topLabels.join(" & ");
}

function emptyDay(order: number, weekday: number | null, kind: RoutineDay["kind"]): RoutineDay {
  return {
    id: crypto.randomUUID(),
    order,
    weekday,
    label: "",
    kind,
    exercises: [],
  };
}

function dayTotalSets(day: RoutineDay): number {
  return (day.exercises ?? []).reduce((sum, ex) => sum + ex.target_sets, 0);
}

function dayRestSeconds(day: RoutineDay): number {
  return (day.exercises ?? []).reduce((sum, ex) => sum + ex.rest_seconds, 0);
}

function dayMuscleCounts(day: RoutineDay): Map<Slug, number> {
  return countMuscleSets(
    (day.exercises ?? []).map((ex) => ({
      exercise: ex.exercise as { target: string; body_part: string },
      target_sets: ex.target_sets,
    })),
  );
}

type EditorMode = "single" | "weekly";

interface RoutineEditorProps {
  routine?: RoutineWithExercises | null;
  onSave?: (result: SaveResult) => void;
  onClose: () => void;
}

/**
 * DualMiniMuscleMap — Cápsula contenedora con dos mapas anatómicos escalados
 * FRONTAL (anterior) y POSTERIOR (espalda) en un contenedor de hasta 358x152px.
 */
export function DualMiniMuscleMap({
  counts,
  onMusclePress,
}: {
  counts: Map<Slug, number>;
  onMusclePress?: (slug: Slug) => void;
}) {
  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        maxWidth: 358,
        height: 152,
        flexShrink: 0,
        borderRadius: "20px",
        background: "#141416",
        border: "1px solid rgba(255, 255, 255, 0.08)",
        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.04)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 44,
        padding: "10px 16px",
      }}
    >
      {/* Mapa Anterior (FRONTAL) */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
        }}
      >
        <div
          style={{
            width: 68,
            height: 112,
            position: "relative",
            overflow: "visible",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              width: 150,
              height: 290,
              transform: "scale(0.38)",
              transformOrigin: "center center",
              pointerEvents: onMusclePress ? "auto" : "none",
              cursor: onMusclePress ? "pointer" : "default",
            }}
          >
            <MuscleReadonlyMap
              counts={counts}
              side="front"
              aspectRatio={150 / 290}
              label="Vista frontal"
              backgroundColor="transparent"
              caption={null}
              overflow="visible"
              inertFill="rgba(255,255,255,0.06)"
              litFill="#FF3B30"
              mostLitFill="rgba(255,59,48,0.35)"
              onMusclePress={onMusclePress}
            />
          </div>
        </div>
        <span
          style={{
            fontSize: "10px",
            fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "rgba(235, 235, 245, 0.30)",
          }}
        >
          FRONTAL
        </span>
      </div>

      {/* Mapa Posterior (POSTERIOR) */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
        }}
      >
        <div
          style={{
            width: 68,
            height: 112,
            position: "relative",
            overflow: "visible",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              width: 150,
              height: 290,
              transform: "scale(0.38)",
              transformOrigin: "center center",
              pointerEvents: onMusclePress ? "auto" : "none",
              cursor: onMusclePress ? "pointer" : "default",
            }}
          >
            <MuscleReadonlyMap
              counts={counts}
              side="back"
              aspectRatio={150 / 290}
              label="Vista posterior"
              backgroundColor="transparent"
              caption={null}
              overflow="visible"
              inertFill="rgba(255,255,255,0.06)"
              litFill="#FF3B30"
              mostLitFill="rgba(255,59,48,0.35)"
              onMusclePress={onMusclePress}
            />
          </div>
        </div>
        <span
          style={{
            fontSize: "10px",
            fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "rgba(235, 235, 245, 0.30)",
          }}
        >
          POSTERIOR
        </span>
      </div>
    </div>
  );
}

export function RoutineEditor({ routine, onSave, onClose }: RoutineEditorProps) {
  const { userId } = useOutletContext<WorkspaceOutletContext>();
  const reducedMotion = useReducedMotion();

  const initialDraftRef = useRef<RoutineDraftV2 | null>(null);
  if (routine && initialDraftRef.current === null) {
    initialDraftRef.current = draftFromRoutine(routine as unknown as never);
  }
  const initialDraft = initialDraftRef.current;

  const [mode, setMode] = useState<EditorMode>(() =>
    initialDraft?.mode === "weekly" ? "weekly" : "single",
  );
  const [title, setTitle] = useState(routine?.title ?? "Rutina Cronos");
  const [activeDayIndex, setActiveDayIndex] = useState(0);
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [selectorInitialTab, setSelectorInitialTab] = useState<SelectorTab>("all");
  const [selectorInitialMuscle, setSelectorInitialMuscle] = useState<Slug | undefined>(undefined);
  const [replacingTarget, setReplacingTarget] = useState<{ dayIndex: number; exerciseIndex: number } | null>(null);
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});
  const [copyPickerOpen, setCopyPickerOpen] = useState(false);
  const [dayActionMode, setDayActionMode] = useState<"copy" | "swap">("copy");
  const [isDirty, setIsDirty] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "dirty" | "error">("idle");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSavingRef = useRef(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Activa modo inmersivo antes del primer pintado para ocultar por completo MobileNav y Cronos IA
  useLayoutEffect(() => {
    setImmersiveEditorActive(true);
    return () => setImmersiveEditorActive(false);
  }, []);

  const [days, setDays] = useState<RoutineDay[]>(() => {
    if (initialDraft) {
      const draftDays = Array.isArray(initialDraft.days) ? initialDraft.days : [];
      if (initialDraft.mode === "weekly" || draftDays.length === 7) {
        return Array.from({ length: 7 }, (_, i) => {
          const day = draftDays[i] ?? draftDays.find((d) => d.weekday === i);
          return day && Array.isArray(day.exercises)
            ? { ...day, exercises: [...day.exercises] }
            : emptyDay(i, i, "training");
        });
      }
      return draftDays.length > 0
        ? draftDays.map((d) => ({ ...d, exercises: Array.isArray(d.exercises) ? [...d.exercises] : [] }))
        : [emptyDay(0, null, "training")];
    }
    return mode === "weekly"
      ? WEEKDAYS_SHORT.map((_, i) => emptyDay(i, i, "empty"))
      : [emptyDay(0, null, "training")];
  });

  // Load catalog and build exercise media map for GIF rendering (seeded immediately with Cronos machinery)
  const [exerciseMediaMap, setExerciseMediaMap] = useState<Map<string, string>>(() => {
    const map = new Map<string, string>();
    for (const ex of CRONOS_MACHINERY_EXERCISES) {
      const gifUrl = resolveMediaUrl(ex.gif_url) || resolveMediaUrl(ex.image);
      if (gifUrl) {
        map.set(ex.id, gifUrl);
        const nameKey = ex.name.trim().toLowerCase().replace(/\s+/g, " ");
        if (!map.has(nameKey)) map.set(nameKey, gifUrl);
        if (ex.name_es) {
          const esKey = ex.name_es.trim().toLowerCase().replace(/\s+/g, " ");
          if (!map.has(esKey)) map.set(esKey, gifUrl);
        }
      }
    }
    return map;
  });

  useEffect(() => {
    let cancelled = false;
    loadCatalog().then((catalog) => {
      if (cancelled) return;
      const map = new Map<string, string>();
      for (const ex of catalog) {
        const gifUrl = resolveMediaUrl(ex.gif_url) || resolveMediaUrl(ex.image);
        if (gifUrl) {
          map.set(ex.id, gifUrl);
          // Also index by normalized name as fallback
          const nameKey = ex.name.trim().toLowerCase().replace(/\s+/g, " ");
          if (!map.has(nameKey)) map.set(nameKey, gifUrl);
        }
      }
      setExerciseMediaMap(map);
    }).catch(() => {
      // Ignore errors, catalog is optional for GIF rendering
    });
    return () => { cancelled = true; };
  }, []);

  const safeDays = useMemo<RoutineDay[]>(() => {
    if (mode === "weekly") {
      return Array.from({ length: 7 }, (_, i) => {
        const day = days[i];
        if (day && Array.isArray(day.exercises)) {
          return { ...day, weekday: i, exercises: day.exercises };
        }
        return emptyDay(i, i, "empty");
      });
    }
    return days.length > 0
      ? days.map((d) => ({ ...d, exercises: Array.isArray(d?.exercises) ? d.exercises : [] }))
      : [emptyDay(0, null, "training")];
  }, [days, mode]);

  const activeDay = safeDays[activeDayIndex] ?? safeDays[0] ?? emptyDay(0, null, "training");
  const activeDayExercises = Array.isArray(activeDay?.exercises) ? activeDay.exercises : [];

  const activeTelemetry = useMemo(() => {
    const counts = dayMuscleCounts(activeDay);
    return {
      exerciseCount: Array.isArray(activeDayExercises) ? activeDayExercises.length : 0,
      totalSets: dayTotalSets(activeDay),
      minutes: estimateMinutes(Array.isArray(activeDayExercises) ? activeDayExercises.length : 0, dayRestSeconds(activeDay)),
      counts,
    };
  }, [activeDay, activeDayExercises]);

  const muscleBreakdown = useMemo(
    () => getMuscleBreakdown(activeTelemetry.counts),
    [activeTelemetry.counts],
  );

  const suggestedName = useMemo(
    () => buildSuggestedName(activeTelemetry.counts),
    [activeTelemetry.counts],
  );

  const supersetBadges = useMemo(
    () => computeSupersetBadges(activeDayExercises),
    [activeDayExercises],
  );

  const weeklyStats = useMemo(() => {
    let activeDaysCount = 0;
    let totalWeeklySets = 0;
    for (const day of safeDays) {
      const count = Array.isArray(day.exercises) ? day.exercises.length : 0;
      if (count > 0 && day.kind !== "rest") {
        activeDaysCount += 1;
        totalWeeklySets += dayTotalSets(day);
      }
    }
    return { activeDaysCount, totalWeeklySets };
  }, [safeDays]);

  const hasAnyExercise = safeDays.some((d) => Array.isArray(d.exercises) && d.exercises.length > 0);
  const canSave = hasAnyExercise;

  const isWeeklyMode = mode === "weekly";

  const volumeAlerts = useMemo(
    () => computeVolumeAlerts(activeTelemetry.counts, safeDays, isWeeklyMode, dayMuscleCounts),
    [activeTelemetry.counts, safeDays, isWeeklyMode],
  );

  const draftKeyRef = useRef<string>(crypto.randomUUID());

  const handleRequestClose = useCallback(() => {
    if (isDirty) {
      hapticLight();
      setDiscardConfirmOpen(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

  const handleSave = useCallback(async () => {
    if (!userId || !canSave || isSavingRef.current) return;
    // Normalizar título: vacío → fallback por modo.
    const finalTitle = title.trim() || (mode === "weekly" ? "Rutina Cronos Semanal" : "Rutina Cronos");
    // Normalizar días: garantizar kind consistente con exercises.length.
    const normalizedDays = normalizeDays(safeDays);
    const draft: RoutineDraftV2 = {
      draftKey: draftKeyRef.current,
      id: routine?.id ?? null,
      title: finalTitle,
      description: initialDraft?.description ?? "",
      mode: mode === "weekly" ? "weekly" : "single",
      days: normalizedDays.map((d) => ({
        ...d,
        exercises: Array.isArray(d.exercises) ? d.exercises.map((e) => ({ ...e })) : [],
      })),
      snapshot: routine?.id ? (initialDraft?.snapshot ?? null) : null,
    };
    const problems = validateDraft(draft);
    if (problems.length > 0) {
      const msg = "No se puede guardar: " + problems.join(", ");
      setSaveError(msg);
      console.warn("[RoutineEditor] handleSave validation failed", problems);
      return;
    }
    isSavingRef.current = true;
    setIsSubmitting(true);
    setSaveError(null);
    setSaveStatus("saving");
    try {
      const savePromise = saveRoutine(userId, draft, "editor");
      // Ejecutar de inmediato al confirmar con botón (sin esperar los 800 ms de debounce)
      void flushSave(draft.draftKey);
      const result = await savePromise;
      if (!result.ok) {
        const reason = result.detail?.trim() || result.error;
        const msg = `Error al guardar: ${reason}`;
        setSaveError(msg);
        console.warn("[RoutineEditor] handleSave saveRoutine failed", result);
        setSaveStatus("error");
        return;
      }
      setIsDirty(false);
      setSaveStatus("idle");
      onSave?.(result);
      hapticSuccess();
    } catch (err) {
      const detail = err instanceof Error && err.message ? ` (${err.message})` : "";
      const msg = `Error inesperado al guardar la rutina${detail}.`;
      setSaveError(msg);
      console.warn("[RoutineEditor] handleSave threw an exception", err);
      setSaveStatus("error");
    } finally {
      isSavingRef.current = false;
      setIsSubmitting(false);
    }
  }, [userId, canSave, title, mode, safeDays, routine?.id, initialDraft, onSave]);

  useEffect(() => {
    const unsub = subscribeSave(draftKeyRef.current, setSaveStatus);
    return () => unsub();
  }, []);

  // Garantizar exactamente 7 días en modo semanal (índices 0-6, Lunes a Domingo),
  // corrigiendo los weekdays de días existentes que hereden weekday: null del modo individual.
  useEffect(() => {
    if (mode !== "weekly") return;
    let next: RoutineDay[] = days.map((d, i) => ({ ...d, weekday: i }));
    let needsFix = next.some((d, i) => d.weekday !== i);
    while (next.length < 7) {
      const i = next.length;
      next = [...next, emptyDay(i, i, "empty")];
    }
    if (needsFix || next.length !== days.length) setDays(next);
  }, [days, mode]);

  const setDayLabel = useCallback((index: number, label: string) => {
    setIsDirty(true);
    setDays((prev) =>
      prev.map((d, i) => (i === index ? { ...d, label } : d)),
    );
  }, []);

  const toggleRestDay = useCallback(() => {
    setIsDirty(true);
    setDays((current) =>
      current.map((d, i) =>
        i === activeDayIndex ? { ...d, kind: d.kind === "rest" ? "training" : "rest" } : d,
      ),
    );
    hapticLight();
  }, [activeDayIndex]);

  const handleDayPress = useCallback((index: number) => {
    setActiveDayIndex(index);
    hapticLight();
  }, []);

  const addExercisesToDay = useCallback((exercises: Exercise[]) => {
    if (exercises.length === 0) return;
    // Garantizar que `days` cubra al menos hasta activeDayIndex (crítico al alternar
    // de individual a semanal: el arreglo puede venir con 1 solo elemento).
    const nextDays = [...days];
    while (nextDays.length <= activeDayIndex) {
      const i = nextDays.length;
      nextDays.push(emptyDay(i, mode === "weekly" ? i : null, "empty"));
    }
    const baseLen = Array.isArray(nextDays[activeDayIndex].exercises)
      ? nextDays[activeDayIndex].exercises.length
      : 0;
    const next = exercises.map((ex, idx) => {
      const smartRest = recommendSmartRest({
        name: ex.name,
        name_es: ex.name_es,
        target: ex.target,
        bodyPart: ex.body_part,
        equipment: ex.equipment,
      });
      return {
        rowId: crypto.randomUUID(),
        exercise: ex,
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        rest_seconds: smartRest.betweenSetsSeconds,
        order_index: baseLen + idx,
        groupId: null,
      };
    });
    const dayExercises = [...(Array.isArray(nextDays[activeDayIndex].exercises) ? nextDays[activeDayIndex].exercises : []), ...next];
    nextDays[activeDayIndex] = {
      ...nextDays[activeDayIndex],
      kind: "training", // un día con ejercicios es un día de entrenamiento
      exercises: dayExercises,
    };
    setDays(nextDays);
    setIsDirty(true);
    setSelectorOpen(false);
    hapticSuccess();
  }, [activeDayIndex, days, mode]);

  const applyQuickTemplate = useCallback(
    (templateId: QuickTemplateId) => {
      const spec = QUICK_ROUTINE_TEMPLATES.find((t) => t.id === templateId);
      const picked = pickQuickTemplateExercises(templateId);
      if (picked.length === 0) return;
      addExercisesToDay(picked);
      if (spec) {
        if (isWeeklyMode) {
          if (!activeDay.label.trim()) setDayLabel(activeDayIndex, spec.title);
        } else if (title.trim() === "" || title.trim() === "Rutina Cronos") {
          setTitle(spec.title);
        }
      }
    },
    [activeDay.label, activeDayIndex, addExercisesToDay, isWeeklyMode, setDayLabel, title],
  );

  const removeExerciseFromDay = useCallback((dayIndex: number, exerciseIndex: number) => {
    setIsDirty(true);
    setDays((prev) =>
      prev.map((d, i) => {
        if (i !== dayIndex) return d;
        const exercises = Array.isArray(d.exercises) ? [...d.exercises] : [];
        exercises.splice(exerciseIndex, 1);
        const cleaned = cleanupOrphanSupersets(exercises).map((ex, idx) => ({ ...ex, order_index: idx }));
        const nextKind = cleaned.length === 0 && d.kind === "training" ? "empty" : d.kind;
        return { ...d, kind: nextKind, exercises: cleaned };
      }),
    );
    hapticLight();
  }, []);

  const changeSets = useCallback((dayIndex: number, exerciseIndex: number, delta: number) => {
    setIsDirty(true);
    setDays((prev) =>
      prev.map((d, i) => {
        if (i !== dayIndex) return d;
        const exercises = Array.isArray(d.exercises) ? [...d.exercises] : [];
        const ex = exercises[exerciseIndex];
        if (!ex) return d;
        exercises[exerciseIndex] = { ...ex, target_sets: Math.max(1, ex.target_sets + delta) };
        return { ...d, exercises };
      }),
    );
    hapticLight();
  }, []);

  const changeRest = useCallback((dayIndex: number, exerciseIndex: number, nextSeconds: number) => {
    const clamped = Math.max(10, Math.min(600, Math.round(nextSeconds)));
    setIsDirty(true);
    setDays((prev) =>
      prev.map((d, i) => {
        if (i !== dayIndex) return d;
        const exercises = Array.isArray(d.exercises) ? [...d.exercises] : [];
        const ex = exercises[exerciseIndex];
        if (!ex) return d;
        exercises[exerciseIndex] = { ...ex, rest_seconds: clamped };
        return { ...d, exercises };
      }),
    );
    hapticLight();
  }, []);

  const changeReps = useCallback((dayIndex: number, exerciseIndex: number, delta: number) => {
    setIsDirty(true);
    setDays((prev) =>
      prev.map((d, i) => {
        if (i !== dayIndex) return d;
        const exercises = Array.isArray(d.exercises) ? [...d.exercises] : [];
        const ex = exercises[exerciseIndex];
        if (!ex) return d;
        const curMin = ex.target_reps_min ?? ex.target_reps_max ?? 8;
        const curMax = ex.target_reps_max ?? ex.target_reps_min ?? 8;
        const spread = Math.max(0, curMax - curMin);
        const nextMin = Math.max(1, curMin + delta);
        const nextMax = Math.max(nextMin, nextMin + spread);
        exercises[exerciseIndex] = {
          ...ex,
          target_reps_min: nextMin,
          target_reps_max: nextMax,
        };
        return { ...d, exercises };
      }),
    );
    hapticLight();
  }, []);

  const setRepRange = useCallback((dayIndex: number, exerciseIndex: number, min: number, max: number) => {
    setIsDirty(true);
    setDays((prev) =>
      prev.map((d, i) => {
        if (i !== dayIndex) return d;
        const exercises = Array.isArray(d.exercises) ? [...d.exercises] : [];
        const ex = exercises[exerciseIndex];
        if (!ex) return d;
        exercises[exerciseIndex] = {
          ...ex,
          target_reps_min: min,
          target_reps_max: max,
        };
        return { ...d, exercises };
      }),
    );
    hapticLight();
  }, []);

  const changeExerciseNote = useCallback((dayIndex: number, exerciseIndex: number, nextNote: string) => {
    const trimmed = nextNote.slice(0, 120);
    setIsDirty(true);
    setDays((prev) =>
      prev.map((d, i) => {
        if (i !== dayIndex) return d;
        const exercises = Array.isArray(d.exercises) ? [...d.exercises] : [];
        const ex = exercises[exerciseIndex];
        if (!ex) return d;
        exercises[exerciseIndex] = { ...ex, note: trimmed };
        return { ...d, exercises };
      }),
    );
  }, []);

  const toggleSupersetWithNext = useCallback((dayIndex: number, exerciseIndex: number) => {
    setIsDirty(true);
    setDays((prev) =>
      prev.map((d, i) => {
        if (i !== dayIndex) return d;
        const exercises = Array.isArray(d.exercises) ? [...d.exercises] : [];
        const current = exercises[exerciseIndex];
        if (!current) return d;

        // Si ya pertenece a una superserie, desenlazar este ejercicio
        if (current.groupId) {
          exercises[exerciseIndex] = { ...current, groupId: null };
          return { ...d, exercises: cleanupOrphanSupersets(exercises) };
        }

        // Enlazar con el siguiente ejercicio (o con el anterior si es el último)
        const partnerIdx = exerciseIndex + 1 < exercises.length ? exerciseIndex + 1 : exerciseIndex - 1;
        const partner = exercises[partnerIdx];
        if (!partner) return d;

        const groupId = partner.groupId || `ss-${crypto.randomUUID().slice(0, 8)}`;
        exercises[exerciseIndex] = { ...current, groupId };
        exercises[partnerIdx] = { ...partner, groupId };
        return { ...d, exercises: cleanupOrphanSupersets(exercises) };
      }),
    );
    hapticLight();
  }, []);

  const replaceExerciseInDay = useCallback(
    (replacement: Exercise) => {
      if (!replacingTarget) return;
      const { dayIndex, exerciseIndex } = replacingTarget;
      setIsDirty(true);
      setDays((prev) =>
        prev.map((d, i) => {
          if (i !== dayIndex) return d;
          const exercises = Array.isArray(d.exercises) ? [...d.exercises] : [];
          const current = exercises[exerciseIndex];
          if (!current) return d;
          exercises[exerciseIndex] = {
            ...current,
            exercise: replacement,
          };
          return { ...d, exercises };
        }),
      );
      setReplacingTarget(null);
      setSelectorOpen(false);
      hapticSuccess();
    },
    [replacingTarget],
  );

  const moveExerciseInDay = useCallback((dayIndex: number, exerciseIndex: number, delta: -1 | 1) => {
    setIsDirty(true);
    setDays((prev) =>
      prev.map((d, i) => {
        if (i !== dayIndex) return d;
        const exercises = Array.isArray(d.exercises) ? [...d.exercises] : [];
        const targetIndex = exerciseIndex + delta;
        if (targetIndex < 0 || targetIndex >= exercises.length) return d;
        const [moved] = exercises.splice(exerciseIndex, 1);
        exercises.splice(targetIndex, 0, moved);
        return {
          ...d,
          exercises: exercises.map((ex, idx) => ({ ...ex, order_index: idx })),
        };
      }),
    );
    hapticLight();
  }, []);

  const copyActiveDayTo = useCallback(
    (targetDayIndex: number) => {
      if (targetDayIndex === activeDayIndex) return;
      const sourceDay = safeDays[activeDayIndex];
      const sourceExercises = Array.isArray(sourceDay?.exercises) ? sourceDay.exercises : [];
      if (sourceExercises.length === 0) return;

      const groupMap = new Map<string, string>();
      setIsDirty(true);
      setDays((prev) => {
        const nextDays = Array.from({ length: 7 }, (_, i) => {
          const existing = prev[i];
          return existing && Array.isArray(existing.exercises)
            ? { ...existing, weekday: i, exercises: [...existing.exercises] }
            : emptyDay(i, i, "empty");
        });
        const clonedExercises = sourceExercises.map((ex, idx) => {
          let clonedGroup: string | null = null;
          if (ex.groupId) {
            clonedGroup = groupMap.get(ex.groupId) ?? `ss-${crypto.randomUUID().slice(0, 8)}`;
            groupMap.set(ex.groupId, clonedGroup);
          }
          return {
            ...ex,
            rowId: crypto.randomUUID(),
            order_index: idx,
            groupId: clonedGroup,
          };
        });
        const target = nextDays[targetDayIndex];
        nextDays[targetDayIndex] = {
          ...target,
          kind: "training",
          label: target.label.trim() ? target.label : sourceDay.label,
          exercises: clonedExercises,
        };
        return nextDays;
      });
      setCopyPickerOpen(false);
      hapticSuccess();
    },
    [activeDayIndex, safeDays],
  );

  const swapActiveDayWith = useCallback(
    (targetDayIndex: number) => {
      if (targetDayIndex === activeDayIndex) return;
      setIsDirty(true);
      setDays((prev) => {
        const normalized = Array.from({ length: 7 }, (_, i) => {
          const existing = prev[i];
          return existing && Array.isArray(existing.exercises)
            ? { ...existing, order: i, weekday: i, exercises: [...existing.exercises] }
            : emptyDay(i, i, "empty");
        });
        return swapDayContents(normalized, activeDayIndex, targetDayIndex);
      });
      setActiveDayIndex(targetDayIndex);
      setCopyPickerOpen(false);
      hapticSuccess();
    },
    [activeDayIndex],
  );

  const cardStyle = {
    borderRadius: RADIUS.modal,
    border: `1px solid ${GLASS.border}`,
    background: SURFACE.l1,
  } as const;

  const showTitleSuggestion = Boolean(
    suggestedName &&
      (isWeeklyMode
        ? activeDay.label.trim().length === 0
        : title.trim().length === 0 || title.trim() === "Rutina Cronos"),
  );

  const currentInputValue = isWeeklyMode ? activeDay.label : title;

  const weeklyStrip = isWeeklyMode ? (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0, maxWidth: "100%" }}>
      {/* Campo dedicado para el nombre general de la rutina semanal */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          padding: "14px 16px",
          borderRadius: RADIUS.modal,
          background: SURFACE.l1,
          border: `1px solid ${GLASS.border}`,
          minWidth: 0,
        }}
      >
        <span
          style={{
            fontSize: TYPE.label.size,
            lineHeight: TYPE.label.lineHeight,
            fontWeight: TYPE.label.weight,
            letterSpacing: TYPE.label.tracking,
            fontFamily: TYPE.mono.font,
            textTransform: "uppercase",
            color: TEXT.tertiary,
          }}
        >
          NOMBRE DE LA RUTINA SEMANAL
        </span>

        <div style={{ position: "relative", display: "flex", alignItems: "center", minWidth: 0 }}>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setIsDirty(true);
              setTitle(e.target.value);
            }}
            placeholder="Ej. Push Pull Legs, Torso / Pierna"
            aria-label="Nombre de la rutina"
            style={{
              fontSize: TYPE.callout.size,
              fontWeight: 700,
              color: TEXT.primary,
              background: GLASS.fillSubtle,
              border: `1px solid ${GLASS.borderStrong}`,
              borderRadius: RADIUS.control,
              outline: "none",
              minHeight: 44,
              padding: title ? "10px 44px 10px 12px" : "10px 12px",
              width: "100%",
              minWidth: 0,
              fontFamily: FONT_SANS,
              letterSpacing: "-0.02em",
            }}
          />
          {title.length > 0 && (
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setIsDirty(true);
                setTitle("");
              }}
              aria-label="Limpiar nombre de la rutina"
              style={{
                position: "absolute",
                right: 2,
                width: 44,
                height: 44,
                borderRadius: RADIUS.pill,
                border: "none",
                background: "transparent",
                color: TEXT.secondary,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                padding: 0,
                touchAction: "manipulation",
              }}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: RADIUS.pill,
                  background: GLASS.fillRaised,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={13} aria-hidden="true" />
              </span>
            </button>
          )}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              padding: "4px 9px",
              borderRadius: RADIUS.pill,
              background: SOLID.popover,
              border: `1px solid ${GLASS.border}`,
              fontFamily: TYPE.mono.font,
              fontVariantNumeric: "tabular-nums",
              fontSize: TYPE.label.size,
              fontWeight: 600,
              color: TEXT.secondary,
            }}
          >
            {weeklyStats.activeDaysCount} {weeklyStats.activeDaysCount === 1 ? "día activo" : "días activos"}
          </span>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              padding: "4px 9px",
              borderRadius: RADIUS.pill,
              background: weeklyStats.totalWeeklySets > 0 ? ACCENT.subtle : SOLID.popover,
              border: `1px solid ${weeklyStats.totalWeeklySets > 0 ? ACCENT.border : GLASS.border}`,
              fontFamily: TYPE.mono.font,
              fontVariantNumeric: "tabular-nums",
              fontSize: TYPE.label.size,
              fontWeight: 700,
              color: weeklyStats.totalWeeklySets > 0 ? ACCENT.text : TEXT.tertiary,
            }}
          >
            {weeklyStats.totalWeeklySets} series/sem
          </span>
        </div>

        {activeDayExercises.length > 0 && activeDay?.kind !== "rest" && (
          <button
            type="button"
            onClick={() => {
              hapticLight();
              setCopyPickerOpen((prev) => !prev);
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              minHeight: 44,
              padding: "0 12px",
              borderRadius: RADIUS.pill,
              border: `1px solid ${copyPickerOpen ? ACCENT.border : GLASS.border}`,
              background: copyPickerOpen ? ACCENT.subtle : GLASS.fillSubtle,
              color: copyPickerOpen ? ACCENT.text : TEXT.secondary,
              fontSize: TYPE.label.size,
              fontWeight: 600,
              cursor: "pointer",
              touchAction: "manipulation",
            }}
          >
            <Copy size={12} aria-hidden="true" />
            <span>Copiar día</span>
          </button>
        )}
      </div>

      {copyPickerOpen && activeDayExercises.length > 0 && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            padding: "11px 12px",
            borderRadius: RADIUS.surface,
            background: SURFACE.l1,
            border: `1px solid ${ACCENT.border}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: TYPE.label.size, color: TEXT.secondary, fontWeight: 500 }}>
              {dayActionMode === "copy"
                ? `Copiar ejercicios de ${WEEKDAYS_FULL[activeDayIndex]} a:`
                : `Intercambiar ${WEEKDAYS_FULL[activeDayIndex]} con:`}
            </span>
            <div
              style={{
                display: "inline-flex",
                padding: 2,
                borderRadius: RADIUS.pill,
                background: GLASS.fillFaint,
                border: `1px solid ${GLASS.border}`,
              }}
            >
              <button
                type="button"
                onClick={() => { hapticLight(); setDayActionMode("copy"); }}
                style={{
                  padding: "4px 10px",
                  borderRadius: RADIUS.pill,
                  border: "none",
                  background: dayActionMode === "copy" ? ACCENT.base : "transparent",
                  color: dayActionMode === "copy" ? TEXT.onAccent : TEXT.tertiary,
                  fontSize: TYPE.label.size,
                  fontWeight: 700,
                  cursor: "pointer",
                  touchAction: "manipulation",
                }}
              >
                Copiar
              </button>
              <button
                type="button"
                onClick={() => { hapticLight(); setDayActionMode("swap"); }}
                style={{
                  padding: "4px 10px",
                  borderRadius: RADIUS.pill,
                  border: "none",
                  background: dayActionMode === "swap" ? ACCENT.base : "transparent",
                  color: dayActionMode === "swap" ? TEXT.onAccent : TEXT.tertiary,
                  fontSize: TYPE.label.size,
                  fontWeight: 700,
                  cursor: "pointer",
                  touchAction: "manipulation",
                }}
              >
                Intercambiar
              </button>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 6 }}>
            {WEEKDAYS_SHORT.map((short, idx) => {
              const isSame = idx === activeDayIndex;
              return (
                <button
                  key={`day-action-${short}`}
                  type="button"
                  disabled={isSame}
                  aria-label={
                    dayActionMode === "copy"
                      ? `Copiar a ${WEEKDAYS_FULL[idx]}`
                      : `Intercambiar con ${WEEKDAYS_FULL[idx]}`
                  }
                  onClick={() => (dayActionMode === "copy" ? copyActiveDayTo(idx) : swapActiveDayWith(idx))}
                  style={{
                    minHeight: 44,
                    borderRadius: RADIUS.input,
                    border: `1px solid ${isSame ? "transparent" : GLASS.border}`,
                    background: isSame ? GLASS.fillSubtle : GLASS.fill,
                    color: isSame ? TEXT.tertiary : TEXT.primary,
                    fontSize: TYPE.label.size,
                    fontWeight: 700,
                    cursor: isSame ? "not-allowed" : "pointer",
                    opacity: isSame ? 0.4 : 1,
                    touchAction: "manipulation",
                  }}
                >
                  {short}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 6 }}>
        {WEEKDAYS_SHORT.map((short, i) => {
          const day = safeDays[i] ?? emptyDay(i, i, "training");
          const hasExercises = Array.isArray(day?.exercises) ? day.exercises.length > 0 : false;
          const isActive = i === activeDayIndex;
          return (
            <button
              key={short}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={`${WEEKDAYS_FULL[i]} ${hasExercises ? "con ejercicios" : day?.kind === "rest" ? "día de descanso" : "sin ejercicios"}`}
              onClick={() => {
                setCopyPickerOpen(false);
                handleDayPress(i);
              }}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                minHeight: 44,
                borderRadius: RADIUS.control,
                background: isActive ? ACCENT.base : "transparent",
                color: isActive ? TEXT.onAccent : TEXT.secondary,
                fontSize: TYPE.label.size,
                fontWeight: isActive ? 700 : 600,
                textTransform: "uppercase",
                cursor: "pointer",
                transition: reducedMotion ? "none" : `all ${MOTION.fast} ${MOTION.standard}`,
                border: "none",
                touchAction: "manipulation",
              }}
            >
              {short}
              {hasExercises && (
                <div
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: RADIUS.round,
                    background: isActive ? TEXT.onAccent : ACCENT.base,
                    marginTop: 2,
                  }}
                  aria-hidden="true"
                />
              )}
              {day?.kind === "rest" && !hasExercises && (
                <Moon
                  size={10}
                  style={{ color: isActive ? TEXT.onAccent : TEXT.tertiary, marginTop: 2 }}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  const heroCard = (
    <div
      style={{
        background: SURFACE.l1,
        border: `1px solid ${GLASS.border}`,
        borderRadius: RADIUS.card,
        padding: 18,
        overflow: "hidden",
        minWidth: 0,
        maxWidth: "100%",
      }}
    >
      {/* Top Row: Day Badge + Title/Focus Input (full width) */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          marginBottom: 14,
          minWidth: 0,
        }}
      >
        <span
          style={{
            fontSize: TYPE.label.size,
            lineHeight: TYPE.label.lineHeight,
            fontFamily: TYPE.mono.font,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: TYPE.label.tracking,
            color: isWeeklyMode ? ACCENT.text : TEXT.tertiary,
          }}
        >
          {isWeeklyMode
            ? `${WEEKDAYS_FULL[activeDayIndex].toUpperCase()} · ENFOQUE DEL DÍA`
            : "TÍTULO DE LA RUTINA (Ej. Pierna, Push o Rutina Cronos)"}
        </span>

        <div style={{ position: "relative", display: "flex", alignItems: "center", minWidth: 0 }}>
          <input
            type="text"
            value={currentInputValue}
            onChange={(e) => {
              if (isWeeklyMode) {
                setDayLabel(activeDayIndex, e.target.value);
              } else {
                setIsDirty(true);
                setTitle(e.target.value);
              }
            }}
            placeholder={
              isWeeklyMode
                ? "Escribe el enfoque del día (ej. Espalda)"
                : "Escribe el nombre de tu rutina (por defecto: Rutina Cronos)"
            }
            aria-label={isWeeklyMode ? "Enfoque del día" : "Nombre de la rutina"}
            style={{
              fontSize: TYPE.callout.size,
              fontWeight: 700,
              color: TEXT.primary,
              background: GLASS.fillSubtle,
              border: `1px solid ${GLASS.borderStrong}`,
              borderRadius: RADIUS.control,
              outline: "none",
              minHeight: 44,
              padding: currentInputValue ? "10px 44px 10px 12px" : "10px 12px",
              width: "100%",
              minWidth: 0,
              fontFamily: FONT_SANS,
              letterSpacing: "-0.02em",
            }}
          />
          {currentInputValue.length > 0 && (
            <button
              type="button"
              onClick={() => {
                hapticLight();
                if (isWeeklyMode) {
                  setDayLabel(activeDayIndex, "");
                } else {
                  setIsDirty(true);
                  setTitle("");
                }
              }}
              aria-label={isWeeklyMode ? "Limpiar enfoque del día" : "Limpiar título"}
              style={{
                position: "absolute",
                right: 2,
                width: 44,
                height: 44,
                borderRadius: RADIUS.pill,
                border: "none",
                background: "transparent",
                color: TEXT.secondary,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                padding: 0,
                touchAction: "manipulation",
              }}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: RADIUS.pill,
                  background: GLASS.fillRaised,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={13} aria-hidden="true" />
              </span>
            </button>
          )}
        </div>

        {showTitleSuggestion && suggestedName && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => {
                hapticLight();
                if (isWeeklyMode) {
                  setDayLabel(activeDayIndex, suggestedName);
                } else {
                  setTitle(suggestedName);
                }
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "6px 10px",
                borderRadius: RADIUS.pill,
                border: `1px solid ${ACCENT.border}`,
                background: ACCENT.subtle,
                color: ACCENT.text,
                fontSize: TYPE.label.size,
                fontWeight: 600,
                cursor: "pointer",
                touchAction: "manipulation",
              }}
            >
              <Sparkles size={11} aria-hidden="true" />
              <span>Sugerencia: {suggestedName}</span>
            </button>
          </div>
        )}
      </div>

      {/* Weekly Toggle: Día de descanso */}
      {isWeeklyMode && (
        <label
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            cursor: "pointer",
            userSelect: "none",
            marginBottom: 14,
            minHeight: 44,
            padding: "8px 12px",
            borderRadius: RADIUS.control,
            background: GLASS.fillSubtle,
            border: `1px solid ${GLASS.border}`,
          }}
        >
          <span style={{ fontSize: TYPE.caption.size, fontWeight: 500, color: TEXT.secondary }}>
            Marcar como día de descanso
          </span>
          <div style={{ position: "relative", width: 44, height: 26, flexShrink: 0 }}>
            <input
              type="checkbox"
              checked={activeDay?.kind === "rest"}
              onChange={toggleRestDay}
              style={{
                appearance: "none",
                width: "100%",
                height: "100%",
                borderRadius: RADIUS.pill,
                background: activeDay?.kind === "rest" ? ACCENT.base : SOLID.popover,
                border: "none",
                outline: "none",
                cursor: "pointer",
                position: "relative",
                transition: reducedMotion ? "none" : `background ${MOTION.fast} ${MOTION.easeOut}`,
              }}
            />
            <span
              style={{
                position: "absolute",
                top: 2,
                left: activeDay?.kind === "rest" ? 20 : 2,
                width: 22,
                height: 22,
                borderRadius: RADIUS.round,
                background: TEXT.primary,
                boxShadow: GLASS.shadow,
                transition: reducedMotion ? "none" : `left ${MOTION.fast} ${MOTION.easeOut}`,
                pointerEvents: "none",
              }}
            />
          </div>
        </label>
      )}

      {/* Vista calmada de descanso cuando el día está marcado como descanso */}
      {activeDay?.kind === "rest" ? (
        <div
          data-testid="rest-day-card"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            gap: 8,
            padding: "22px 16px",
            borderRadius: RADIUS.surface,
            background: GLASS.fillSubtle,
            border: `1px solid ${GLASS.border}`,
          }}
        >
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: RADIUS.pill,
              background: GLASS.fill,
              color: TEXT.secondary,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Moon size={18} aria-hidden="true" />
          </div>
          <p style={{ margin: 0, fontSize: TYPE.subhead.size, fontWeight: 600, color: TEXT.primary }}>
            Día de descanso y recuperación
          </p>
          <p style={{ margin: 0, fontSize: TYPE.caption.size, color: TEXT.tertiary, maxWidth: 260, lineHeight: 1.45 }}>
            Sin carga programada hoy. Aprovecha para movilidad suave, hidratación y sueño reparador.
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "stretch", gap: 12 }}>
          {activeDayExercises.length === 0 ? (
            /* Estado vacío limpio: oculta las siluetas oscuras hasta agregar el primer ejercicio */
            <div
              data-testid="muscle-map-empty-state"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                gap: 8,
                padding: "18px 14px",
                borderRadius: RADIUS.surface,
                background: GLASS.fillSubtle,
                border: `1px dashed ${GLASS.border}`,
              }}
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: RADIUS.control,
                  background: ACCENT.subtle,
                  border: `1px solid ${ACCENT.border}`,
                  color: ACCENT.base,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Activity size={17} aria-hidden="true" />
              </div>
              <p style={{ margin: 0, fontSize: TYPE.subhead.size, fontWeight: 600, color: TEXT.primary }}>
                Aquí se mostrarán los músculos a trabajar
              </p>
              <p style={{ margin: 0, fontSize: TYPE.label.size, color: TEXT.tertiary, lineHeight: 1.45, maxWidth: 268 }}>
                Selecciona un ejercicio para visualizar las zonas activas.
              </p>

              {/* Arranque rápido de 1 toque con máquinas reales de Cronos Gym */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 6,
                  width: "100%",
                  marginTop: 6,
                  paddingTop: 10,
                  borderTop: `1px solid ${GLASS.border}`,
                }}
              >
                <span
                  style={{
                    fontSize: TYPE.label.size,
                    fontFamily: TYPE.mono.font,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: TYPE.label.tracking,
                    color: TEXT.tertiary,
                  }}
                >
                  O arranca en 1 toque con máquinas del gym
                </span>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6, width: "100%" }}>
                  {QUICK_ROUTINE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyQuickTemplate(tpl.id)}
                      aria-label={`Cargar plantilla ${tpl.label}`}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 2,
                        minHeight: 44,
                        padding: "8px 6px",
                        borderRadius: RADIUS.control,
                        border: `1px solid ${GLASS.border}`,
                        background: GLASS.fillSubtle,
                        color: TEXT.primary,
                        cursor: "pointer",
                        touchAction: "manipulation",
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: TYPE.caption.size, fontWeight: 700 }}>
                        <Zap size={11} style={{ color: ACCENT.base }} aria-hidden="true" />
                        {tpl.label}
                      </span>
                      <span style={{ fontSize: TYPE.label.size, color: TEXT.tertiary, lineHeight: 1.2 }}>
                        4 máquinas
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="cronos-map-reveal" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "4px 8px",
                    borderRadius: RADIUS.input,
                    background: SOLID.popover,
                    border: `1px solid ${GLASS.border}`,
                    fontFamily: TYPE.mono.font,
                    fontVariantNumeric: "tabular-nums",
                    fontSize: TYPE.label.size,
                    fontWeight: 600,
                    color: TEXT.secondary,
                    whiteSpace: "nowrap",
                  }}
                >
                  ~{activeTelemetry.minutes} min
                </span>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "4px 8px",
                    borderRadius: RADIUS.input,
                    background: SOLID.popover,
                    border: `1px solid ${GLASS.border}`,
                    fontFamily: TYPE.mono.font,
                    fontVariantNumeric: "tabular-nums",
                    fontSize: TYPE.label.size,
                    fontWeight: 600,
                    color: TEXT.secondary,
                    whiteSpace: "nowrap",
                  }}
                >
                  {activeDayExercises.length} ejerc.
                </span>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "4px 8px",
                    borderRadius: RADIUS.input,
                    background: ACCENT.subtle,
                    border: `1px solid ${ACCENT.border}`,
                    fontFamily: TYPE.mono.font,
                    fontVariantNumeric: "tabular-nums",
                    fontSize: TYPE.label.size,
                    fontWeight: 700,
                    color: ACCENT.text,
                    whiteSpace: "nowrap",
                  }}
                >
                  {dayTotalSets(activeDay)} series
                </span>
              </div>

              <div style={{ display: "flex", justifyContent: "center" }}>
                <DualMiniMuscleMap
                  counts={activeTelemetry.counts}
                  onMusclePress={(slug) => {
                    hapticLight();
                    setReplacingTarget(null);
                    setSelectorInitialMuscle(slug);
                    setSelectorInitialTab("all");
                    setSelectorOpen(true);
                  }}
                />
              </div>

              {muscleBreakdown.length > 0 && (
                <div
                  data-testid="muscle-breakdown"
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 6,
                    justifyContent: "center",
                  }}
                >
                  {muscleBreakdown.map((item) => (
                    <span
                      key={item.slug}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "3px 9px",
                        borderRadius: RADIUS.pill,
                        background: ACCENT.subtle,
                        border: `1px solid ${ACCENT.border}`,
                        color: ACCENT.text,
                        fontSize: TYPE.label.size,
                        fontWeight: 600,
                        fontFamily: TYPE.mono.font,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {item.label} {item.sets}s
                    </span>
                  ))}
                </div>
              )}

              {volumeAlerts.length > 0 && (
                <div
                  data-testid="volume-alerts"
                  style={{ display: "flex", flexDirection: "column", gap: 6 }}
                >
                  {volumeAlerts.map((alert) => (
                    <div
                      key={`${alert.scope}-${alert.muscleLabel}`}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 7,
                        padding: "8px 10px",
                        borderRadius: RADIUS.control,
                        background: STATUS.warning.muted,
                        border: `1px solid ${STATUS.warning.border}`,
                        color: STATUS.warning.text,
                        fontSize: TYPE.label.size,
                        lineHeight: 1.35,
                      }}
                    >
                      <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1, color: STATUS.warning.base }} aria-hidden="true" />
                      <span>{alert.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <p style={{ margin: 0, fontSize: TYPE.label.size, color: TEXT.tertiary, textAlign: "center" }}>
            {activeDayExercises.length > 0
              ? "Toca un músculo en el mapa o elige un grupo rápido para agregar más:"
              : "Elige un grupo rápido para agregar ejercicios:"}
          </p>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 6,
              justifyContent: "center",
            }}
          >
            {QUICK_MUSCLE_PICKERS.map((item) => {
              const count = activeTelemetry.counts.get(item.slug) ?? 0;
              return (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setReplacingTarget(null);
                    setSelectorInitialMuscle(item.slug);
                    setSelectorInitialTab("all");
                    setSelectorOpen(true);
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    padding: "6px 11px",
                    borderRadius: RADIUS.pill,
                    border: `1px solid ${count > 0 ? ACCENT.border : GLASS.border}`,
                    background: count > 0 ? ACCENT.subtle : GLASS.fillSubtle,
                    color: count > 0 ? ACCENT.text : TEXT.secondary,
                    fontSize: TYPE.label.size,
                    fontWeight: 600,
                    cursor: "pointer",
                    touchAction: "manipulation",
                  }}
                >
                  <span>{item.label}</span>
                  {count > 0 && (
                    <span
                      style={{
                        fontSize: TYPE.label.size,
                        fontFamily: TYPE.mono.font,
                        fontVariantNumeric: "tabular-nums",
                        fontWeight: 700,
                        opacity: 0.9,
                      }}
                    >
                      ({count}s)
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  const exerciseList = (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {activeDay?.kind !== "rest" && (
        <>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h3 style={{ margin: 0, fontSize: "12px", fontWeight: 700, color: "#D4D4D4", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              {isWeeklyMode ? `Ejercicios de ${WEEKDAYS_FULL[activeDayIndex]}` : "Ejercicios"}
            </h3>
            {activeDayExercises.length > 0 && (
              <span style={{ fontSize: "11px", color: TEXT.tertiary, fontFamily: "ui-monospace, SFMono-Regular, monospace" }}>
                {activeDayExercises.length} en orden
              </span>
            )}
          </div>

          {activeDayExercises.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {activeDayExercises.map((ex, idx) => {
                const exerciseId = ex.exercise.id;
                const rowKey = ex.rowId ?? exerciseId;
                const exerciseNameKey = ex.exercise.name.trim().toLowerCase().replace(/\s+/g, " ");
                const gifUrl = exerciseMediaMap.get(exerciseId) || exerciseMediaMap.get(exerciseNameKey) || ex.exercise.gif_url;
                const targetDayIdx = isWeeklyMode ? activeDayIndex : 0;
                const isFirst = idx === 0;
                const isLast = idx === activeDayExercises.length - 1;
                const supersetBadge = supersetBadges.get(rowKey);
                const repsDisplay = formatRepRange(ex);
                return (
                  <div
                    key={rowKey}
                    data-testid={`exercise-card-${idx}`}
                    style={{
                      ...cardStyle,
                      borderLeft: supersetBadge ? `3px solid ${ACCENT.base}` : cardStyle.border,
                      padding: "13px 14px",
                      display: "flex",
                      flexDirection: "column",
                      gap: 11,
                    }}
                  >
                    {supersetBadge && (
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                        <span
                          data-testid={`superset-badge-${idx}`}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "2px 8px",
                            borderRadius: "9999px",
                            background: ACCENT.subtle,
                            border: `1px solid ${ACCENT.border}`,
                            color: ACCENT.text,
                            fontSize: "10px",
                            fontWeight: 700,
                            fontFamily: "ui-monospace, SFMono-Regular, monospace",
                            letterSpacing: "0.04em",
                          }}
                        >
                          <Link2 size={10} aria-hidden="true" />
                          <span>SUPERSERIE {supersetBadge.code}</span>
                        </span>
                      </div>
                    )}

                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                        <span
                          style={{
                            fontFamily: "ui-monospace, SFMono-Regular, monospace",
                            fontSize: "11px",
                            fontWeight: 700,
                            color: supersetBadge ? ACCENT.base : TEXT.tertiary,
                            minWidth: 20,
                            textAlign: "center",
                            flexShrink: 0,
                          }}
                        >
                          {supersetBadge ? supersetBadge.code : String(idx + 1).padStart(2, "0")}
                        </span>
                        <div
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: "10px",
                            overflow: "hidden",
                            background: "#000000",
                            flexShrink: 0,
                            border: "1px solid rgba(255,255,255,0.08)",
                          }}
                        >
                          {gifUrl ? (
                            <img
                              src={gifUrl}
                              alt={ex.exercise.name}
                              loading="lazy"
                              decoding="async"
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                                display: "block",
                              }}
                              onError={(e) => { e.currentTarget.style.display = "none"; }}
                            />
                          ) : (
                            <Dumbbell size={18} style={{ color: "#FFFFFF", margin: "auto", display: "block" }} aria-hidden="true" />
                          )}
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <p style={{ margin: 0, fontSize: "14px", fontWeight: 600, color: "#FFFFFF", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {getExerciseName(ex.exercise as Exercise)}
                          </p>
                          <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#71717A" }}>
                            {translateBodyPart(ex.exercise.body_part)} • {getRepLabel(ex as unknown as DraftExercise)}
                          </p>
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight();
                            setReplacingTarget({ dayIndex: targetDayIdx, exerciseIndex: idx });
                            setSelectorInitialMuscle(primarySlugForExercise(ex.exercise));
                            setSelectorInitialTab("all");
                            setSelectorOpen(true);
                          }}
                          aria-label="Cambiar ejercicio"
                          title="Reemplazar por otra máquina conservando series y descanso"
                          style={{
                            width: 30,
                            height: 30,
                            padding: 0,
                            borderRadius: "9999px",
                            border: "none",
                            background: "transparent",
                            color: TEXT.secondary,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            touchAction: "manipulation",
                          }}
                        >
                          <ArrowLeftRight size={14} aria-hidden="true" />
                        </button>
                        {activeDayExercises.length > 1 && (
                          <>
                            <button
                              type="button"
                              disabled={isFirst}
                              onClick={() => moveExerciseInDay(targetDayIdx, idx, -1)}
                              aria-label="Subir ejercicio"
                              style={{
                                width: 28,
                                height: 28,
                                padding: 0,
                                borderRadius: "9999px",
                                border: "none",
                                background: "transparent",
                                color: isFirst ? "rgba(255,255,255,0.2)" : TEXT.secondary,
                                cursor: isFirst ? "not-allowed" : "pointer",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                touchAction: "manipulation",
                              }}
                            >
                              <ArrowUp size={14} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={isLast}
                              onClick={() => moveExerciseInDay(targetDayIdx, idx, 1)}
                              aria-label="Bajar ejercicio"
                              style={{
                                width: 28,
                                height: 28,
                                padding: 0,
                                borderRadius: "9999px",
                                border: "none",
                                background: "transparent",
                                color: isLast ? "rgba(255,255,255,0.2)" : TEXT.secondary,
                                cursor: isLast ? "not-allowed" : "pointer",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                touchAction: "manipulation",
                              }}
                            >
                              <ArrowDown size={14} aria-hidden="true" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => removeExerciseFromDay(targetDayIdx, idx)}
                          aria-label="Eliminar ejercicio"
                          style={{
                            width: 30,
                            height: 30,
                            padding: 0,
                            borderRadius: "9999px",
                            border: "none",
                            background: "transparent",
                            color: "#FF3B30",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            touchAction: "manipulation",
                            transition: reducedMotion ? "none" : "background 150ms cubic-bezier(0.4, 0, 0.2, 1)",
                          }}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Controles ordenados en grilla: Series / Reps arriba, Presets de rango + Superserie en medio, Descanso abajo */}
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 4,
                            padding: "6px 8px",
                            borderRadius: "12px",
                            background: "rgba(255,255,255,0.03)",
                            border: "1px solid rgba(255,255,255,0.06)",
                          }}
                        >
                          <span style={{ fontSize: "11px", color: "#A1A1AA" }}>Series</span>
                          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            <button type="button" onClick={() => changeSets(targetDayIdx, idx, -1)} aria-label="Quitar serie" style={{ width: 32, height: 32, padding: 0, borderRadius: "9999px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.04)", color: "#D4D4D8", fontSize: "14px", fontWeight: 700, cursor: "pointer", touchAction: "manipulation" }}>−</button>
                            <span style={{ fontFamily: "ui-monospace, SFMono-Regular, monospace", fontSize: "12px", fontWeight: 700, color: "#FFFFFF", minWidth: 20, textAlign: "center" }}>
                              {ex.target_sets}
                            </span>
                            <button type="button" onClick={() => changeSets(targetDayIdx, idx, 1)} aria-label="Añadir serie" style={{ width: 32, height: 32, padding: 0, borderRadius: "9999px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.04)", color: "#D4D4D8", fontSize: "14px", fontWeight: 700, cursor: "pointer", touchAction: "manipulation" }}>+</button>
                          </div>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 4,
                            padding: "6px 8px",
                            borderRadius: "12px",
                            background: "rgba(255,255,255,0.03)",
                            border: "1px solid rgba(255,255,255,0.06)",
                          }}
                        >
                          <span style={{ fontSize: "11px", color: "#A1A1AA" }}>Reps</span>
                          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            <button type="button" onClick={() => changeReps(targetDayIdx, idx, -1)} aria-label="Quitar repetición" style={{ width: 32, height: 32, padding: 0, borderRadius: "9999px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.04)", color: "#D4D4D8", fontSize: "14px", fontWeight: 700, cursor: "pointer", touchAction: "manipulation" }}>−</button>
                            <span style={{ fontFamily: "ui-monospace, SFMono-Regular, monospace", fontSize: "12px", fontWeight: 700, color: "#FFFFFF", minWidth: 34, textAlign: "center" }}>
                              {repsDisplay}
                            </span>
                            <button type="button" onClick={() => changeReps(targetDayIdx, idx, 1)} aria-label="Añadir repetición" style={{ width: 32, height: 32, padding: 0, borderRadius: "9999px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.04)", color: "#D4D4D8", fontSize: "14px", fontWeight: 700, cursor: "pointer", touchAction: "manipulation" }}>+</button>
                          </div>
                        </div>
                      </div>

                      {/* Presets de rango de reps + botón de superserie */}
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                          {REP_RANGE_PRESETS.map((preset) => {
                            const isActivePreset =
                              ex.target_reps_min === preset.min && ex.target_reps_max === preset.max;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => setRepRange(targetDayIdx, idx, preset.min, preset.max)}
                                style={{
                                  padding: "3px 7px",
                                  borderRadius: "9999px",
                                  border: `1px solid ${isActivePreset ? ACCENT.border : "rgba(255,255,255,0.08)"}`,
                                  background: isActivePreset ? ACCENT.subtle : "rgba(255,255,255,0.03)",
                                  color: isActivePreset ? ACCENT.text : TEXT.tertiary,
                                  fontSize: "10px",
                                  fontWeight: 600,
                                  cursor: "pointer",
                                  touchAction: "manipulation",
                                }}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <button
                            type="button"
                            onClick={() => {
                              hapticLight();
                              setOpenNotes((prev) => ({
                                ...prev,
                                [rowKey]: !(prev[rowKey] || Boolean(ex.note)),
                              }));
                            }}
                            aria-label={ex.note ? "Editar nota del ejercicio" : "Añadir nota al ejercicio"}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              padding: "3px 8px",
                              borderRadius: "9999px",
                              border: `1px solid ${ex.note || openNotes[rowKey] ? ACCENT.border : "rgba(255,255,255,0.10)"}`,
                              background: ex.note || openNotes[rowKey] ? ACCENT.subtle : "rgba(255,255,255,0.04)",
                              color: ex.note || openNotes[rowKey] ? ACCENT.text : TEXT.secondary,
                              fontSize: "10px",
                              fontWeight: 600,
                              cursor: "pointer",
                              touchAction: "manipulation",
                            }}
                          >
                            <StickyNote size={10} aria-hidden="true" />
                            <span>{ex.note ? "Nota" : "+ Nota"}</span>
                          </button>

                          {activeDayExercises.length > 1 && (
                            <button
                              type="button"
                              onClick={() => toggleSupersetWithNext(targetDayIdx, idx)}
                              aria-label={supersetBadge ? "Desenlazar superserie" : "Enlazar superserie"}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                padding: "3px 8px",
                                borderRadius: "9999px",
                                border: `1px solid ${supersetBadge ? ACCENT.border : "rgba(255,255,255,0.10)"}`,
                                background: supersetBadge ? ACCENT.subtle : "rgba(255,255,255,0.04)",
                                color: supersetBadge ? ACCENT.text : TEXT.secondary,
                                fontSize: "10px",
                                fontWeight: 600,
                                cursor: "pointer",
                                touchAction: "manipulation",
                              }}
                            >
                              {supersetBadge ? (
                                <>
                                  <Unlink size={10} aria-hidden="true" />
                                  <span>Desenlazar</span>
                                </>
                              ) : (
                                <>
                                  <Link2 size={10} aria-hidden="true" />
                                  <span>Superserie</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {(() => {
                        const smart = recommendSmartRest({
                          name: ex.exercise?.name,
                          name_es: ex.exercise?.name_es,
                          target: ex.exercise?.target,
                          bodyPart: ex.exercise?.body_part,
                          equipment: ex.exercise?.equipment,
                        });
                        const currentRest = ex.rest_seconds ?? smart.betweenSetsSeconds;
                        return (
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 8,
                              flexWrap: "wrap",
                              padding: "6px 8px",
                              borderRadius: "12px",
                              background: "rgba(255,255,255,0.03)",
                              border: "1px solid rgba(255,255,255,0.06)",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <span style={{ fontSize: "11px", color: "#A1A1AA" }}>Descanso</span>
                              <button
                                type="button"
                                onClick={() => changeRest(targetDayIdx, idx, currentRest - 15)}
                                aria-label="Restar 15 segundos de descanso"
                                style={{ width: 32, height: 32, padding: 0, borderRadius: "9999px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.04)", color: "#D4D4D8", fontSize: "14px", fontWeight: 700, cursor: "pointer", touchAction: "manipulation" }}
                              >
                                −
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={10}
                                max={600}
                                step={5}
                                value={currentRest}
                                onChange={(e) => {
                                  const parsed = Number.parseInt(e.target.value, 10);
                                  if (Number.isFinite(parsed)) {
                                    changeRest(targetDayIdx, idx, parsed);
                                  }
                                }}
                                aria-label="Segundos de descanso"
                                style={{
                                  width: 48,
                                  height: 32,
                                  padding: "0 4px",
                                  borderRadius: "8px",
                                  border: "1px solid rgba(255,255,255,0.12)",
                                  background: "rgba(255,255,255,0.04)",
                                  color: "#FFFFFF",
                                  fontFamily: "ui-monospace, SFMono-Regular, monospace",
                                  fontSize: "12px",
                                  fontWeight: 600,
                                  textAlign: "center",
                                }}
                              />
                              <span style={{ fontSize: "11px", color: "#71717A" }}>s</span>
                              <button
                                type="button"
                                onClick={() => changeRest(targetDayIdx, idx, currentRest + 15)}
                                aria-label="Sumar 15 segundos de descanso"
                                style={{ width: 32, height: 32, padding: 0, borderRadius: "9999px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.04)", color: "#D4D4D8", fontSize: "14px", fontWeight: 700, cursor: "pointer", touchAction: "manipulation" }}
                              >
                                +
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                changeRest(
                                  targetDayIdx,
                                  idx,
                                  smart.betweenSetsSeconds,
                                )
                              }
                              title={smart.detail}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                padding: "4px 8px",
                                borderRadius: "9999px",
                                border: "1px solid rgba(215, 0, 21, 0.35)",
                                background: "rgba(215, 0, 21, 0.12)",
                                color: "#FCA5A5",
                                fontSize: "10px",
                                fontWeight: 600,
                                cursor: "pointer",
                                touchAction: "manipulation",
                              }}
                            >
                              <Sparkles size={10} aria-hidden="true" />
                              <span>{smart.shortBadge}</span>
                            </button>
                          </div>
                        );
                      })()}

                      {(openNotes[rowKey] || Boolean(ex.note)) && (
                        <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                          <StickyNote
                            size={13}
                            style={{
                              position: "absolute",
                              left: 10,
                              color: ACCENT.text,
                              pointerEvents: "none",
                            }}
                            aria-hidden="true"
                          />
                          <input
                            type="text"
                            maxLength={120}
                            value={ex.note ?? ""}
                            onChange={(e) => changeExerciseNote(targetDayIdx, idx, e.target.value)}
                            placeholder="Nota técnica o ajuste (ej. asiento en 4, agarre neutro)"
                            aria-label="Nota del ejercicio"
                            style={{
                              width: "100%",
                              padding: "8px 30px 8px 30px",
                              borderRadius: "10px",
                              border: `1px solid ${ex.note ? ACCENT.border : "rgba(255,255,255,0.10)"}`,
                              background: "rgba(255,255,255,0.035)",
                              color: "#FFFFFF",
                              fontSize: "12px",
                              outline: "none",
                            }}
                          />
                          {Boolean(ex.note) && (
                            <button
                              type="button"
                              aria-label="Borrar nota del ejercicio"
                              onClick={() => {
                                changeExerciseNote(targetDayIdx, idx, "");
                                setOpenNotes((prev) => ({ ...prev, [rowKey]: false }));
                              }}
                              style={{
                                position: "absolute",
                                right: 6,
                                width: 22,
                                height: 22,
                                borderRadius: "9999px",
                                border: "none",
                                background: "rgba(255,255,255,0.08)",
                                color: TEXT.secondary,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                cursor: "pointer",
                                padding: 0,
                              }}
                            >
                              <X size={11} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* "Añadir ejercicios a la sesión" action card */}
          <button
            type="button"
            onClick={() => {
              setReplacingTarget(null);
              setSelectorInitialMuscle(undefined);
              setSelectorInitialTab("all");
              setSelectorOpen(true);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              padding: 15,
              borderRadius: "20px",
              border: `1px dashed ${GLASS.borderStrong}`,
              background: GLASS.fill,
              cursor: "pointer",
              touchAction: "manipulation",
              transition: reducedMotion ? "none" : `all ${MOTION.fast} ${MOTION.easeOut}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 40,
                  height: 40,
                  borderRadius: "12px",
                  background: ACCENT.subtle,
                  color: ACCENT.base,
                }}
              >
                <Plus size={20} aria-hidden="true" />
              </div>
              <div style={{ textAlign: "left", flex: 1 }}>
                <p style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: TEXT.primary }}>Añadir ejercicios a la sesión</p>
                <p style={{ margin: "2px 0 0", fontSize: "12px", color: TEXT.tertiary }}>Toca para abrir el catálogo y seleccionar</p>
              </div>
            </div>
            <ChevronRight size={20} style={{ color: TEXT.tertiary, flexShrink: 0 }} aria-hidden="true" />
          </button>

          {/* Quick Warmup Button for this Day */}
          <button
            type="button"
            onClick={() => {
              setReplacingTarget(null);
              setSelectorInitialMuscle(undefined);
              setSelectorInitialTab("warmup");
              setSelectorOpen(true);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              padding: "12px 15px",
              borderRadius: "16px",
              border: `1px solid ${GLASS.border}`,
              background: SOLID.card,
              cursor: "pointer",
              touchAction: "manipulation",
              transition: reducedMotion ? "none" : `all ${MOTION.fast} ${MOTION.easeOut}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 34,
                  height: 34,
                  borderRadius: "10px",
                  background: ACCENT.subtle,
                  color: ACCENT.base,
                }}
              >
                <Flame size={17} aria-hidden="true" />
              </div>
              <div style={{ textAlign: "left", flex: 1 }}>
                <p style={{ margin: 0, fontSize: "13px", fontWeight: 600, color: TEXT.primary }}>
                  + Añadir calentamiento para este día
                </p>
                <p style={{ margin: "1px 0 0", fontSize: "11px", color: TEXT.tertiary }}>
                  Movilidad articular y activación para los músculos del día
                </p>
              </div>
            </div>
            <ChevronRight size={18} style={{ color: TEXT.tertiary, flexShrink: 0 }} aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );

  const selectorDayContext = {
    dayIndex: activeDayIndex,
    dayLabel: isWeeklyMode ? (activeDay?.label ?? WEEKDAYS_FULL[activeDayIndex]) : title,
    dayExercises: Array.isArray(activeDay?.exercises)
      ? activeDay.exercises.map((ex) => ex.exercise as Exercise)
      : [],
  };

  return (
    <div
      className="-mx-3.5 -mt-3 sm:-mx-6 md:mx-0 md:mt-0"
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100dvh",
        background: SURFACE.sunken,
        color: TEXT.primary,
      }}
    >
      {saveError && (
        <div
          style={{
            padding: "8px 16px",
            background: ACCENT.subtle,
            border: `1px solid ${ACCENT.border}`,
            color: TEXT.primary,
            fontSize: "13px",
            fontWeight: 500,
            textAlign: "center",
          }}
          role="alert"
          aria-live="assertive"
        >
          {saveError}
        </div>
      )}
      <header
        className="flex items-center justify-between gap-1.5 w-full max-w-full overflow-hidden px-3 sm:px-4"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 30,
          height: 52,
          paddingTop: "env(safe-area-inset-top, 0px)",
          background: "rgba(0, 0, 0, 0.88)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
          borderBottom: "1px solid rgba(255, 255, 255, 0.06)",
        }}
      >
        <button
          type="button"
          onClick={handleRequestClose}
          aria-label="Cancelar"
          className="inline-flex items-center gap-0.5 px-1.5 py-1.5 text-xs shrink-0 rounded-full"
          style={{
            border: "none",
            background: "transparent",
            color: TEXT.secondary,
            fontWeight: 600,
            cursor: "pointer",
            whiteSpace: "nowrap",
            touchAction: "manipulation",
            transition: reducedMotion ? "none" : `color ${MOTION.fast} ${MOTION.easeOut}`,
          }}
        >
          <ChevronLeft size={15} aria-hidden="true" />
          <span>Cancelar</span>
        </button>

        <div
          className="inline-flex items-center p-0.5 shrink-0 rounded-full"
          style={{
            border: "1px solid rgba(255, 255, 255, 0.06)",
            background: "#1C1C1E",
          }}
          role="tablist"
          aria-label="Modo de rutina"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "single"}
            onClick={() => { hapticLight(); setCopyPickerOpen(false); setMode("single"); }}
            className="px-2.5 py-1 text-[11px] font-semibold rounded-full shrink-0"
            style={{
              border: "none",
              background: mode === "single" ? ACCENT.base : "transparent",
              color: mode === "single" ? TEXT.primary : TEXT.tertiary,
              cursor: "pointer",
              whiteSpace: "nowrap",
              touchAction: "manipulation",
              transition: reducedMotion ? "none" : `all ${MOTION.fast} ${MOTION.easeOut}`,
            }}
          >
            Individual
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "weekly"}
            onClick={() => { hapticLight(); setMode("weekly"); }}
            className="px-2.5 py-1 text-[11px] font-semibold rounded-full shrink-0"
            style={{
              border: "none",
              background: mode === "weekly" ? ACCENT.base : "transparent",
              color: mode === "weekly" ? TEXT.primary : TEXT.tertiary,
              cursor: "pointer",
              whiteSpace: "nowrap",
              touchAction: "manipulation",
              transition: reducedMotion ? "none" : `all ${MOTION.fast} ${MOTION.easeOut}`,
            }}
          >
            Semanal
          </button>
        </div>

        <div className="w-[74px] shrink-0" aria-hidden="true" />
      </header>

      <main
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 18,
          padding: "14px 16px 32px",
          flex: 1,
          width: "100%",
          maxWidth: 680,
          margin: "0 auto",
        }}
      >
        {weeklyStrip}
        {heroCard}
        {exerciseList}

        {replacingTarget ? (
          <UnifiedExerciseSelectorSheet
            isOpen={selectorOpen}
            onClose={() => {
              setSelectorOpen(false);
              setReplacingTarget(null);
            }}
            mode="single"
            onSelectSingle={replaceExerciseInDay}
            excludeIds={activeDayExercises.map((ex) => ex.exercise.id)}
            initialMuscle={selectorInitialMuscle}
            initialTab="all"
            title="Cambiar ejercicio"
            dayContext={selectorDayContext}
          />
        ) : (
          <UnifiedExerciseSelectorSheet
            isOpen={selectorOpen}
            onClose={() => setSelectorOpen(false)}
            mode="multiple"
            onSelectMultiple={addExercisesToDay}
            initialMuscle={selectorInitialMuscle}
            initialTab={selectorInitialTab}
            title={selectorInitialTab === "warmup" ? "Seleccionar calentamiento" : "Seleccionar ejercicios"}
            dayContext={selectorDayContext}
          />
        )}
      </main>

      {/* Único botón de guardado en el dock inferior fijo — sin duplicados en la cabecera */}
      {canSave && (
        <div
          style={{
            position: "sticky",
            bottom: 0,
            zIndex: 25,
            width: "100%",
            padding: "10px 16px max(14px, env(safe-area-inset-bottom))",
            background: "rgba(0, 0, 0, 0.88)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            borderTop: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <div style={{ maxWidth: 648, margin: "0 auto" }}>
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave || isSubmitting || saveStatus === "saving"}
              aria-label={canSave ? "Guardar rutina" : "Guardar rutina (requiere al menos un ejercicio)"}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                width: "100%",
                minHeight: 48,
                padding: "12px 20px",
                borderRadius: "16px",
                border: "none",
                background: ACCENT.base,
                color: "#FFFFFF",
                fontSize: "14px",
                fontWeight: 700,
                cursor: isSubmitting || saveStatus === "saving" ? "wait" : "pointer",
                opacity: isSubmitting || saveStatus === "saving" ? 0.78 : 1,
                boxShadow: `0 4px 16px ${ACCENT.glow}`,
                touchAction: "manipulation",
              }}
            >
              <span>
                {isSubmitting || saveStatus === "saving"
                  ? "Guardando rutina…"
                  : `Guardar ${title.trim() || "Rutina Cronos"}`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Diálogo de confirmación al salir con cambios sin guardar */}
      {discardConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="discard-dialog-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 60,
            background: "rgba(0, 0, 0, 0.72)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            padding: "16px 16px max(20px, env(safe-area-inset-bottom))",
          }}
          onClick={() => setDiscardConfirmOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 400,
              borderRadius: "22px",
              background: "#1C1C1E",
              border: "1px solid rgba(255,255,255,0.10)",
              padding: 18,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div>
              <h4 id="discard-dialog-title" style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#FFFFFF" }}>
                ¿Descartar cambios?
              </h4>
              <p style={{ margin: "4px 0 0", fontSize: "13px", color: TEXT.secondary, lineHeight: 1.4 }}>
                Tienes cambios sin guardar en esta rutina. Si sales ahora se perderán.
              </p>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button
                type="button"
                onClick={() => setDiscardConfirmOpen(false)}
                style={{
                  minHeight: 44,
                  borderRadius: "14px",
                  border: "1px solid rgba(255,255,255,0.12)",
                  background: "rgba(255,255,255,0.06)",
                  color: "#FFFFFF",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                  touchAction: "manipulation",
                }}
              >
                Seguir editando
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiscardConfirmOpen(false);
                  onClose();
                }}
                style={{
                  minHeight: 44,
                  borderRadius: "14px",
                  border: "none",
                  background: ACCENT.base,
                  color: "#FFFFFF",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: "pointer",
                  touchAction: "manipulation",
                }}
              >
                Descartar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}