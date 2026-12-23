/**
 * overload.ts — Progressive Overload Engine v3 ("El Cerebro").
 *
 * Pure functions, no React and no Supabase. The caller supplies the user's
 * session history for an exercise and receives a suggested target for the next
 * one.
 *
 * Upgrades in v3:
 * - Hybrid 1RM estimator (`estimateHybrid1RM`): exact at 1 rep, 60% Brzycki + 40% Epley
 *   for 2-5 reps (low-rep strength), Epley for 6-10 reps, low-confidence flagged >10 reps.
 * - Equipment-aware micro-increments & physical load snapping (`resolveMicroIncrementKg`,
 *   `snapWeightForEquipment`): barbell uses real plate inventory; dumbbells step by 2/4 kg;
 *   cables/machines step by 2.5/5 kg; bodyweight progresses via reps.
 * - Readiness / fatigue governor (`assessReadiness`) from daily check-in (energy, sleep, soreness).
 * - Differentiated plateau / stall detection (`fatigue_deload` vs `rep_range_shift`) + bodyweight support.
 * - Fixed `waist` -> `core` mapping (12-20 reps) and `lastReps > repRange.max` load progression.
 */

import { nearestLoadable, type PlateInventory } from "@/lib/workout/weightUtils";

export interface LoggedSet {
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  is_warmup: boolean;
}

/** One past session's worth of an exercise. */
export interface SessionSummary {
  /** ISO timestamp of the session, if known. */
  performedAt: string | null;
  /** Strongest working set of that session. */
  bestSet: LoggedSet | null;
  /** Highest RPE recorded that session; null when the user does not log RPE. */
  topRpe: number | null;
  /** Working sets completed. */
  setCount: number;
  /** Working sets logged in that session (optional for backwards compatibility). */
  sets?: LoggedSet[];
}

export interface PreviousPerformance {
  /** Best set from the immediately previous session. */
  bestSet: LoggedSet | null;
  /** Best set ever recorded for this exercise. */
  allTimeBest: LoggedSet | null;
  lastSetCount: number;
  lastPerformedAt: string | null;
  /** Recent sessions for this exercise, newest first. */
  history: SessionSummary[];
}

export type OverloadDecision =
  | "increase"
  | "double_progression"
  | "hold"
  | "deload"
  | "first_time"
  /** Re-entry after a long break, at 85-90% of the previous load. */
  | "return_from_break"
  /** No measurable progress across several sessions. */
  | "stalled";

export interface OverloadTarget {
  decision: OverloadDecision;
  /** Suggested load in kg. `null` means bodyweight / leave blank. */
  weight: number | null;
  reps: number;
  /** Human-readable delta, e.g. "+2.5 kg" or "+1 rep". */
  delta: string;
  /** Short Spanish rationale for the UI chip. */
  reason: string;
  /** True when the target was derived from a reliable 1RM comparison. */
  estimateConfident: boolean;
  /** Rep range in force, e.g. 8-12. Null for bodyweight/first-time. */
  repRange: RepRange | null;
  /** Why the suggestion carries its load step. */
  incrementKg: number | null;
}

export interface RepRange {
  min: number;
  max: number;
}

export interface ReadinessInput {
  energy?: number | null;
  sleepHours?: number | null;
  soreness?: number | null;
  stress?: number | null;
}

export interface ReadinessAssessment {
  level: "optimal" | "moderate" | "fatigued";
  loadMultiplier: number;
  blockWeightIncrease: boolean;
  label: string;
}

export interface OverloadOptions {
  exercise?: ExerciseDescriptor | null;
  increment?: number;
  repRange?: RepRange;
  breakAfterDays?: number;
  stallAfterSessions?: number;
  readiness?: ReadinessInput | null;
  now?: Date;
}

export interface ExerciseDescriptor {
  id?: string;
  name?: string | null;
  body_part?: string | null;
  target?: string | null;
  equipment?: string | null;
}

export type OverloadEquipmentCategory =
  | "barbell"
  | "dumbbell"
  | "cable"
  | "machine"
  | "bodyweight";

export interface MicroIncrementContext {
  category: OverloadEquipmentCategory;
  muscleGroup?: MuscleGroup;
  currentWeightKg?: number;
  useHalfPlates?: boolean;
  rpe?: number | null;
  barKg?: number;
  plateInventory?: PlateInventory;
}

// ---------------------------------------------------------------- constants

/** Epley is validated by McEwen et al. up to ~10 reps. */
export const MAX_CONFIDENT_1RM_REPS = 10;

/** Kilocalories per kilogram of body fat, for rate-of-change maths. */
export const KCAL_PER_KG = 7700;

/** RPE >= this on the final set means the session was taken to the limit. */
export const RPE_MAX_EFFORTIVE = 9.5;

/** Reps in reserve implied by an RPE: RIR = 10 - RPE. */
export function repsInReserve(rpe: number | null): number | null {
  if (rpe === null || !isFinite(rpe)) return null;
  return Math.max(0, Math.round((10 - rpe) * 10) / 10);
}

// ------------------------------------------------------- load classification

export type MuscleGroup =
  | "lower"
  | "chest"
  | "back"
  | "shoulders"
  | "arms"
  | "core"
  | "full_body";

const LOWER_PARTS = new Set(["upper legs", "lower legs"]);
const CORE_PARTS = new Set(["waist", "abs", "abdominals", "core"]);
const ARM_PARTS = new Set(["upper arms", "lower arms"]);

const BODYWEIGHT_EQUIPMENT = new Set(["body weight", "bodyweight", "band", "resistance band"]);
const BARBELL_EQUIPMENT = new Set(["barbell", "olympic barbell", "ez barbell"]);

const COMPOUND_TARGETS = new Set([
  "quadriceps",
  "glutes",
  "hamstrings",
  "pectorals",
  "lats",
  "triceps",
  "upper chest",
  "forearms",
]);

export function muscleGroupOf(exercise: ExerciseDescriptor): MuscleGroup {
  const part = (exercise.body_part ?? "").toLowerCase();
  const target = (exercise.target ?? "").toLowerCase();

  if (CORE_PARTS.has(part) || CORE_PARTS.has(target)) return "core";
  if (LOWER_PARTS.has(part)) return "lower";
  if (ARM_PARTS.has(part)) return "arms";
  if (part === "shoulders") return "shoulders";
  if (part === "chest") return "chest";
  if (part === "back") return "back";
  if (part === "cardio") return "full_body";
  if (COMPOUND_TARGETS.has(target)) return "full_body";
  return "full_body";
}

export function isCompound(exercise: ExerciseDescriptor): boolean {
  const equipment = (exercise.equipment ?? "").toLowerCase();
  const target = (exercise.target ?? "").toLowerCase();

  if (BARBELL_EQUIPMENT.has(equipment)) return true;
  if (equipment === "smith machine") return true;
  if (equipment === "cable" || equipment === "leverage machine" || equipment === "assisted") {
    return false;
  }
  if (equipment === "body weight") return COMPOUND_TARGETS.has(target) || target === "cardiovascular";
  return COMPOUND_TARGETS.has(target);
}

export function isBodyweightExercise(exercise: ExerciseDescriptor): boolean {
  return BODYWEIGHT_EQUIPMENT.has((exercise.equipment ?? "").toLowerCase());
}

export function loadIncrementFor(exercise: ExerciseDescriptor): number {
  const group = muscleGroupOf(exercise);
  const equipment = (exercise.equipment ?? "").toLowerCase();

  if (isBodyweightExercise(exercise)) return 0;

  if (group === "lower") return 2.5;
  if (group === "full_body" || group === "chest" || group === "back") {
    if (equipment === "leverage machine" || equipment === "cable") return 2.5;
    return isCompound(exercise) ? 2.5 : 1.25;
  }
  return 1;
}

export function repRangeFor(exercise: ExerciseDescriptor): RepRange {
  const group = muscleGroupOf(exercise);

  if (group === "lower") return { min: 6, max: 10 };
  if (group === "chest" || group === "back") return { min: 8, max: 12 };
  if (group === "shoulders") return { min: 10, max: 15 };
  if (group === "arms") return { min: 10, max: 15 };
  if (group === "core") return { min: 12, max: 20 };
  return { min: 8, max: 12 };
}

// -------------------------------------------------- equipment micro-loading

export function resolveMicroIncrementKg(ctx: MicroIncrementContext): number {
  const w = ctx.currentWeightKg ?? 0;
  const g = ctx.muscleGroup;

  if (ctx.category === "bodyweight") return 0;

  if (ctx.category === "barbell") {
    if (ctx.useHalfPlates && (g === "arms" || g === "shoulders" || (w > 0 && w < 40))) {
      return 1.25;
    }
    if (g === "lower" && w >= 100 && ctx.rpe != null && ctx.rpe <= 7) {
      return 5;
    }
    return 2.5;
  }

  if (ctx.category === "dumbbell") {
    return w > 20 ? 4 : 2;
  }

  if (ctx.category === "cable") {
    if (g === "arms" || g === "shoulders") return 2.5;
    return w > 40 ? 5 : 2.5;
  }

  // machine
  if (g === "arms" || g === "shoulders") return 2.5;
  if (g === "lower" && w > 50) return 5;
  return w > 60 ? 5 : 2.5;
}

function hasUsablePlates(inventory: PlateInventory | undefined): inventory is PlateInventory {
  if (!inventory) return false;
  return Object.values(inventory).some((count) => typeof count === "number" && count > 0);
}

/**
 * Snaps a proposed load to the real physical increment of the equipment.
 * CRITICAL: `nearestLoadable` + `barKg` is applied ONLY to `barbell`, never to dumbbells/cables/machines.
 */
export function snapWeightForEquipment(
  targetKg: number,
  ctx: Pick<MicroIncrementContext, "category" | "barKg" | "plateInventory" | "useHalfPlates">,
): number {
  if (ctx.category === "bodyweight" || !Number.isFinite(targetKg) || targetKg <= 0) {
    return 0;
  }

  if (ctx.category === "barbell") {
    if (ctx.barKg !== undefined && hasUsablePlates(ctx.plateInventory)) {
      return nearestLoadable(targetKg, ctx.barKg, ctx.plateInventory);
    }
    const step = ctx.useHalfPlates ? 1.25 : 2.5;
    return Math.max(ctx.barKg ?? 20, Math.round(targetKg / step) * step);
  }

  if (ctx.category === "dumbbell") {
    return Math.max(2, Math.round(targetKg / 2) * 2);
  }

  // cable / machine
  return Math.max(2.5, Math.round(targetKg / 2.5) * 2.5);
}

// ---------------------------------------------------------------- core maths

export interface OneRmEstimate {
  kg: number;
  formula: "exact" | "hybrid_brzycki_epley" | "epley" | "low_confidence";
  confident: boolean;
}

/** Brzycki 1RM formula (high accuracy for 2-6 reps). */
export function brzycki(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  const denom = Math.max(1, 37 - Math.min(reps, 36));
  return weightKg * (36 / denom);
}

/**
 * Hybrid 1RM estimator:
 * - 1 rep: exact weight (avoids Epley's +3.3% inflation)
 * - 2-5 reps: 60% Brzycki + 40% Epley
 * - 6-10 reps: Epley (consistent with historical Cronos benchmarks)
 * - >10 reps: Epley flagged as `confident: false`
 */
export function estimateHybrid1RM(weightKg: number | null, reps: number | null): OneRmEstimate {
  if (!weightKg || !reps || weightKg <= 0 || reps <= 0) {
    return { kg: 0, formula: "low_confidence", confident: false };
  }
  const r = Math.round(reps);
  if (r === 1) {
    return { kg: Math.round(weightKg * 10) / 10, formula: "exact", confident: true };
  }
  const epleyVal = weightKg * (1 + r / 30);
  if (r <= 5) {
    const brzyckiVal = brzycki(weightKg, r);
    const blend = 0.6 * brzyckiVal + 0.4 * epleyVal;
    return { kg: Math.round(blend * 10) / 10, formula: "hybrid_brzycki_epley", confident: true };
  }
  if (r <= MAX_CONFIDENT_1RM_REPS) {
    return { kg: Math.round(epleyVal * 10) / 10, formula: "epley", confident: true };
  }
  return { kg: Math.round(epleyVal * 10) / 10, formula: "low_confidence", confident: false };
}

/** Estimated one-rep max using hybrid Brzycki+Epley formula. Returns 0 when unusable. */
export function estimateOneRepMax(weight: number | null, reps: number | null): number {
  return estimateHybrid1RM(weight, reps).kg;
}

export function isOneRepMaxConfident(reps: number | null): boolean {
  if (reps === null || reps <= 0) return false;
  return reps <= MAX_CONFIDENT_1RM_REPS;
}

export function tonnage(weight: number | null, reps: number | null): number {
  if (!weight || !reps) return 0;
  return weight * reps;
}

export function isBodyweight(set: LoggedSet | null): boolean {
  return !!set && set.reps !== null && set.reps > 0 && !set.weight;
}

export function bestWorkingSet(sets: LoggedSet[]): LoggedSet | null {
  const working = sets.filter((s) => !s.is_warmup && s.reps !== null && s.reps > 0);
  if (working.length === 0) return null;

  const loaded = working.filter((s) => s.weight !== null && s.weight > 0);
  if (loaded.length === 0) {
    return working.reduce((best, set) =>
      (set.reps as number) > (best.reps as number) ? set : best,
    );
  }
  return loaded.reduce((best, set) =>
    estimateOneRepMax(set.weight, set.reps) >= estimateOneRepMax(best.weight, best.reps)
      ? set
      : best,
  );
}

export function topWorkingRpe(sets: LoggedSet[]): number | null {
  const values = sets
    .filter((s) => !s.is_warmup && s.rpe !== null)
    .map((s) => s.rpe as number);
  return values.length === 0 ? null : Math.max(...values);
}

// ------------------------------------------------------ readiness assessment

export function assessReadiness(input?: ReadinessInput | null): ReadinessAssessment {
  if (!input) {
    return {
      level: "optimal",
      loadMultiplier: 1,
      blockWeightIncrease: false,
      label: "Recuperación óptima",
    };
  }
  const energy = typeof input.energy === "number" ? input.energy : null;
  const sleep = typeof input.sleepHours === "number" ? input.sleepHours : null;
  const soreness = typeof input.soreness === "number" ? input.soreness : null;

  if ((energy !== null && energy <= 2) || (sleep !== null && sleep < 6) || (soreness !== null && soreness >= 4)) {
    return {
      level: "fatigued",
      loadMultiplier: 0.9,
      blockWeightIncrease: true,
      label: "Fatiga detectada en check-in (−10% carga sugerida)",
    };
  }
  if ((energy !== null && energy === 3) || (sleep !== null && sleep < 7) || (soreness !== null && soreness === 3)) {
    return {
      level: "moderate",
      loadMultiplier: 1,
      blockWeightIncrease: false,
      label: "Recuperación moderada · prioriza técnica limpia",
    };
  }
  return {
    level: "optimal",
    loadMultiplier: 1,
    blockWeightIncrease: false,
    label: "Recuperación óptima",
  };
}

// --------------------------------------------------------- stall detection

export type StallType = "none" | "fatigue_deload" | "rep_range_shift";

export interface StallInfo {
  stalled: boolean;
  sessionsExamined: number;
  note: string;
  trendKg: number;
  stallType: StallType;
  avgRecentRpe: number | null;
}

export function detectStall(
  history: readonly SessionSummary[],
  stallAfterSessions = 4,
): StallInfo {
  const usable = history.filter((h) => h.bestSet && (h.bestSet.reps ?? 0) > 0);
  if (usable.length < 2) {
    return {
      stalled: false,
      sessionsExamined: usable.length,
      note: "",
      trendKg: 0,
      stallType: "none",
      avgRecentRpe: null,
    };
  }

  const allBodyweight = usable.every((h) => !(h.bestSet?.weight && h.bestSet.weight > 0));
  const score = (s: SessionSummary): number => {
    const w = s.bestSet?.weight ?? 0;
    const r = s.bestSet?.reps ?? 0;
    if (allBodyweight || w <= 0) return r;
    if (!isOneRepMaxConfident(r)) return w * (1 + r * 0.025);
    return estimateOneRepMax(w, r);
  };

  const latest = score(usable[0]);
  const window = usable.slice(1, Math.max(2, stallAfterSessions));
  const previousBest = window.reduce((max, s) => Math.max(max, score(s)), 0);
  const trendKg = Math.round((latest - previousBest) * 10) / 10;

  const examined = usable.length;
  const enoughHistory = Math.min(stallAfterSessions, examined) >= 3;
  const stalled = enoughHistory && latest <= previousBest;

  const rpeSamples = usable
    .slice(0, Math.min(3, usable.length))
    .map((s) => s.topRpe ?? s.bestSet?.rpe ?? null)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const avgRecentRpe =
    rpeSamples.length > 0
      ? Math.round((rpeSamples.reduce((sum, v) => sum + v, 0) / rpeSamples.length) * 10) / 10
      : null;

  const stallType: StallType = !stalled
    ? "none"
    : avgRecentRpe === null || avgRecentRpe >= 8.5
      ? "fatigue_deload"
      : "rep_range_shift";

  const note = stalled
    ? stallType === "rep_range_shift"
      ? "Meseta detectada sin fatiga alta: conviene variar el rango de repeticiones."
      : latest < previousBest
        ? `Sin avance: ${Math.abs(trendKg)} ${allBodyweight ? "reps" : "kg"} por debajo de tu mejor marca reciente.`
        : "Sin avance: ninguna sesión reciente superó tu marca previa."
    : "";

  return { stalled, sessionsExamined: examined, note, trendKg, stallType, avgRecentRpe };
}

export function daysBetween(from: string | null, to: Date): number | null {
  if (!from) return null;
  const start = new Date(from);
  if (Number.isNaN(start.getTime())) return null;
  return Math.floor((to.getTime() - start.getTime()) / 86_400_000);
}

// ---------------------------------------------------------------- suggestions

function roundTo(value: number, increment: number): number {
  if (increment <= 0) return Math.round(value * 10) / 10;
  return Math.round(value / increment) * increment;
}

function deltaText(next: number, previous: number): string {
  const diff = Math.round((next - previous) * 10) / 10;
  return diff > 0 ? `+${diff}` : `${diff}`;
}

export function suggestNextTarget(
  previous: PreviousPerformance,
  options: OverloadOptions = {},
): OverloadTarget {
  const exercise = options.exercise ?? null;
  const repRange = options.repRange ?? (exercise ? repRangeFor(exercise) : { min: 8, max: 12 });
  const increment = options.increment ?? (exercise ? loadIncrementFor(exercise) : 2.5);
  const now = options.now ?? new Date();
  const breakAfterDays = options.breakAfterDays ?? 10;
  const stallAfter = options.stallAfterSessions ?? 4;
  const readiness = assessReadiness(options.readiness);

  const set = previous.bestSet;

  if (!set || !set.reps) {
    return {
      decision: "first_time",
      weight: null,
      reps: repRange.min,
      delta: "Primer registro",
      reason: "Sin historial: registra tu primera serie de referencia.",
      estimateConfident: true,
      repRange: null,
      incrementKg: increment > 0 ? increment : null,
    };
  }

  const rpe = previous.history[0]?.topRpe ?? set.rpe;
  const lastReps = set.reps;
  const confident = isOneRepMaxConfident(lastReps);
  const lastWeight = set.weight;

  // ---- 2. return after a break -----------------------------------------
  const gap = daysBetween(previous.lastPerformedAt, now);
  if (gap !== null && gap >= breakAfterDays && lastWeight) {
    const reEntry = roundTo(lastWeight * 0.875, increment);
    return {
      decision: "return_from_break",
      weight: reEntry,
      reps: Math.min(lastReps, repRange.min),
      delta: `${deltaText(reEntry, lastWeight)} kg`,
      reason:
        `Llevabas ${gap} días sin entrenar. Vuelve al 85-90% ` +
        `y reconstruye desde ${Math.min(lastReps, repRange.min)} reps.`,
      estimateConfident: confident,
      repRange,
      incrementKg: increment > 0 ? increment : null,
    };
  }

  // ---- 2.5 high fatigue from daily check-in ----------------------------
  if (readiness.level === "fatigued" && lastWeight) {
    const reduced = roundTo(lastWeight * readiness.loadMultiplier, increment);
    return {
      decision: "deload",
      weight: reduced,
      reps: lastReps,
      delta: `${deltaText(reduced, lastWeight)} kg`,
      reason: `${readiness.label}. Mantén técnica limpia hoy.`,
      estimateConfident: confident,
      repRange,
      incrementKg: increment > 0 ? increment : null,
    };
  }

  // ---- 3. RPE at the ceiling -------------------------------------------
  if (rpe !== null && rpe >= RPE_MAX_EFFORTIVE && lastWeight) {
    const reduced = roundTo(lastWeight * 0.9, increment);
    return {
      decision: "deload",
      weight: reduced,
      reps: lastReps,
      delta: `${deltaText(reduced, lastWeight)} kg`,
      reason: `RPE ${rpe} en la última serie: reduce un 10% para recuperar.`,
      estimateConfident: confident,
      repRange,
      incrementKg: increment > 0 ? increment : null,
    };
  }

  // ---- 4. stagnation ---------------------------------------------------
  const stall = detectStall(previous.history, stallAfter);
  if (stall.stalled && lastWeight) {
    if (stall.stallType === "rep_range_shift") {
      const shiftedMin = repRange.max <= 10 ? 10 : 6;
      const shiftedMax = repRange.max <= 10 ? 14 : 8;
      const nextWeight =
        shiftedMin > repRange.min
          ? roundTo(lastWeight * 0.9, increment)
          : roundTo(lastWeight + increment, increment);
      return {
        decision: "stalled",
        weight: nextWeight,
        reps: shiftedMin,
        delta: `${deltaText(nextWeight, lastWeight)} kg · ${shiftedMin}-${shiftedMax} reps`,
        reason: `${stall.note} Prueba ${shiftedMin}-${shiftedMax} reps para romper la meseta.`,
        estimateConfident: confident,
        repRange: { min: shiftedMin, max: shiftedMax },
        incrementKg: increment > 0 ? increment : null,
      };
    }

    const reduced = roundTo(lastWeight * 0.925, increment);
    return {
      decision: "stalled",
      weight: reduced,
      reps: lastReps,
      delta: `${deltaText(reduced, lastWeight)} kg`,
      reason:
        `${stall.note} Reduce un 7,5% y baja a ` +
        `${repsInReserve(rpe) ?? 2} reps de reserva.`,
      estimateConfident: confident,
      repRange,
      incrementKg: increment > 0 ? increment : null,
    };
  }

  // ---- 5. bodyweight ---------------------------------------------------
  if (!lastWeight) {
    if (rpe !== null && rpe >= RPE_MAX_EFFORTIVE) {
      return {
        decision: "deload",
        weight: null,
        reps: Math.max(1, lastReps - 2),
        delta: "-2 reps",
        reason: `RPE ${rpe}: retrocede dos reps y recupera.`,
        estimateConfident: confident,
        repRange,
        incrementKg: null,
      };
    }
    return {
      decision: "double_progression",
      weight: null,
      reps: lastReps + 1,
      delta: "+1 rep",
      reason: "Peso corporal: suma una rep para progresar.",
      estimateConfident: confident,
      repRange,
      incrementKg: null,
    };
  }

  // ---- 6. above or at the top of the prescribed rep range --------------
  if (lastReps >= repRange.max) {
    if (rpe !== null && rpe >= 9) {
      return {
        decision: "hold",
        weight: lastWeight,
        reps: Math.min(lastReps, repRange.max),
        delta: "Consolidar",
        reason: `Alcanzaste ${lastReps} reps pero con RPE ${rpe}. Consolida este peso con mejor técnica antes de subir.`,
        estimateConfident: confident,
        repRange,
        incrementKg: increment,
      };
    }
    const nextWeight = roundTo(lastWeight + increment, increment);
    return {
      decision: "increase",
      weight: nextWeight,
      reps: repRange.min,
      delta: `+${increment} kg`,
      reason:
        lastReps > repRange.max
          ? `Superaste el rango (${lastReps} > ${repRange.max} reps): sube carga y vuelve a ${repRange.min} reps.`
          : `Completaste ${repRange.min}-${repRange.max} reps. Sube carga y vuelve a ${repRange.min} reps.`,
      estimateConfident: confident,
      repRange,
      incrementKg: increment,
    };
  }

  // ---- 7. default: add a rep -------------------------------------------
  return {
    decision: "double_progression",
    weight: lastWeight,
    reps: lastReps + 1,
    delta: "+1 rep",
    reason:
      `Vas ${lastReps}/${repRange.max} reps en el rango ${repRange.min}-${repRange.max}. ` +
      "Suma una rep antes de subir carga.",
    estimateConfident: confident,
    repRange,
    incrementKg: increment,
  };
}

// ---------------------------------------------------------------- formatting

export function formatPrevious(set: LoggedSet | null): string {
  if (!set || set.reps === null || set.reps <= 0) return "Sin registro previo";
  const rpe = set.rpe === null ? "" : ` @${set.rpe}`;
  const caution = isOneRepMaxConfident(set.reps) ? "" : " (1RM no fiable)";
  if (!set.weight) return `${set.reps} reps${rpe} · peso corporal${caution}`;
  const weight = Number.isInteger(set.weight) ? set.weight : set.weight.toFixed(1);
  return `${weight} kg x ${set.reps}${rpe}${caution}`;
}

export function formatRepRange(range: RepRange | null): string | null {
  return range ? `${range.min}-${range.max} reps` : null;
}