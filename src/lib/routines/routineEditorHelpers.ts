import type { Slug } from "react-muscle-highlighter";
import type { Exercise } from "@/types/supabase";
import type { DraftExercise, RoutineDay } from "./routineDayModel";
import { CRONOS_MACHINERY_EXERCISES } from "@/lib/catalog/machinerySeedExercises";
import { translateMuscle } from "@/lib/i18n";

export interface RepRangePreset {
  id: string;
  label: string;
  min: number;
  max: number;
}

export const REP_RANGE_PRESETS: readonly RepRangePreset[] = [
  { id: "strength", label: "4–6 Fuerza", min: 4, max: 6 },
  { id: "hypertrophy", label: "8–12 Hipert.", min: 8, max: 12 },
  { id: "endurance", label: "12–15 Bombeo", min: 12, max: 15 },
];

export type QuickTemplateId = "push" | "pull" | "legs";

export interface QuickTemplateSpec {
  id: QuickTemplateId;
  label: string;
  title: string;
  subtitle: string;
}

export const QUICK_ROUTINE_TEMPLATES: readonly QuickTemplateSpec[] = [
  { id: "push", label: "Push", title: "Empuje (Push)", subtitle: "Pecho, hombros y tríceps" },
  { id: "pull", label: "Pull", title: "Jalón (Pull)", subtitle: "Espalda y bíceps" },
  { id: "legs", label: "Pierna", title: "Pierna Completa", subtitle: "Cuádriceps, femoral y glúteo" },
];

export function formatRepRange(ex: Pick<DraftExercise, "target_reps_min" | "target_reps_max">): string {
  const min = ex.target_reps_min ?? ex.target_reps_max ?? 8;
  const max = ex.target_reps_max ?? ex.target_reps_min ?? 8;
  return min === max ? `${min}` : `${min}–${max}`;
}

export function primarySlugForExercise(ex: Pick<Exercise, "body_part" | "target">): Slug | undefined {
  const target = (ex.target ?? "").toLowerCase();
  const bodyPart = (ex.body_part ?? "").toLowerCase();
  if (target.includes("pector") || bodyPart === "chest") return "chest";
  if (target.includes("lat") || target.includes("upper back") || bodyPart === "back") return "upper-back";
  if (target.includes("quad")) return "quadriceps";
  if (target.includes("hamstring")) return "hamstring";
  if (target.includes("glute")) return "gluteal";
  if (target.includes("calv") || bodyPart === "lower legs") return "calves";
  if (target.includes("delt") || bodyPart === "shoulders") return "deltoids";
  if (target.includes("bicep")) return "biceps";
  if (target.includes("tricep")) return "triceps";
  if (target.includes("abs") || bodyPart === "waist") return "abs";
  if (bodyPart === "upper legs") return "quadriceps";
  if (bodyPart === "upper arms") return "biceps";
  return undefined;
}

export function pickQuickTemplateExercises(templateId: QuickTemplateId): Exercise[] {
  const pool = CRONOS_MACHINERY_EXERCISES;
  const picked: Exercise[] = [];
  const usedIds = new Set<string>();

  const pickOne = (predicate: (ex: (typeof pool)[number]) => boolean) => {
    const found = pool.find((ex) => !usedIds.has(ex.id) && predicate(ex));
    if (found) {
      usedIds.add(found.id);
      picked.push(found as unknown as Exercise);
    }
  };

  if (templateId === "push") {
    pickOne((e) => e.body_part === "chest");
    pickOne((e) => e.body_part === "chest");
    pickOne((e) => e.body_part === "shoulders");
    pickOne((e) => e.target === "triceps");
  } else if (templateId === "pull") {
    pickOne((e) => e.body_part === "back" && e.target === "lats");
    pickOne((e) => e.body_part === "back");
    pickOne((e) => e.body_part === "back");
    pickOne((e) => e.target === "biceps");
  } else {
    pickOne((e) => e.target === "quads");
    pickOne((e) => e.target === "hamstrings");
    pickOne((e) => e.target === "glutes");
    pickOne((e) => e.target === "calves" || e.target === "quads");
  }

  return picked;
}

/**
 * Computes human-readable superset labels (A1, A2, B1, B2...) for exercises
 * sharing a `groupId`. Single-member orphan groups are ignored cleanly.
 */
export function computeSupersetBadges(
  exercises: readonly DraftExercise[],
): Map<string, { letter: string; code: string; groupId: string }> {
  const counts = new Map<string, number>();
  for (const ex of exercises) {
    if (ex.groupId) {
      counts.set(ex.groupId, (counts.get(ex.groupId) ?? 0) + 1);
    }
  }

  const groupLetters = new Map<string, string>();
  const groupPositions = new Map<string, number>();
  let nextCharCode = 65; // 'A'

  const result = new Map<string, { letter: string; code: string; groupId: string }>();
  for (const ex of exercises) {
    const key = ex.rowId ?? ex.exercise.id;
    const gid = ex.groupId;
    if (!gid || (counts.get(gid) ?? 0) < 2) continue;

    let letter = groupLetters.get(gid);
    if (!letter) {
      letter = String.fromCharCode(nextCharCode);
      nextCharCode += 1;
      groupLetters.set(gid, letter);
    }
    const pos = (groupPositions.get(gid) ?? 0) + 1;
    groupPositions.set(gid, pos);
    result.set(key, { letter, code: `${letter}${pos}`, groupId: gid });
  }
  return result;
}

/** Removes orphan groupIds when only 1 exercise remains in a group. */
export function cleanupOrphanSupersets(exercises: DraftExercise[]): DraftExercise[] {
  const counts = new Map<string, number>();
  for (const ex of exercises) {
    if (ex.groupId) {
      counts.set(ex.groupId, (counts.get(ex.groupId) ?? 0) + 1);
    }
  }
  return exercises.map((ex) => {
    if (ex.groupId && (counts.get(ex.groupId) ?? 0) < 2) {
      return { ...ex, groupId: null };
    }
    return ex;
  });
}

export interface VolumeAlert {
  scope: "session" | "weekly";
  muscleLabel: string;
  sets: number;
  message: string;
}

export const SESSION_HIGH_VOLUME_THRESHOLD = 12;
export const WEEKLY_HIGH_VOLUME_THRESHOLD = 20;

export function computeVolumeAlerts(
  sessionCounts: Map<Slug, number>,
  allDays: readonly RoutineDay[],
  isWeeklyMode: boolean,
  countDayMuscles: (day: RoutineDay) => Map<Slug, number>,
): VolumeAlert[] {
  const alerts: VolumeAlert[] = [];

  for (const [slug, sets] of sessionCounts.entries()) {
    if (sets > SESSION_HIGH_VOLUME_THRESHOLD) {
      const label = slug === "upper-back" ? "Espalda" : slug === "quadriceps" ? "Pierna" : translateMuscle(slug);
      alerts.push({
        scope: "session",
        muscleLabel: label,
        sets,
        message: `Volumen alto en ${label} (${sets} series hoy) — considera repartirlo para mantener calidad.`,
      });
    }
  }

  if (isWeeklyMode) {
    const weeklyTotals = new Map<Slug, number>();
    for (const day of allDays) {
      if (day.kind === "rest") continue;
      for (const [slug, sets] of countDayMuscles(day).entries()) {
        weeklyTotals.set(slug, (weeklyTotals.get(slug) ?? 0) + sets);
      }
    }
    for (const [slug, sets] of weeklyTotals.entries()) {
      if (sets > WEEKLY_HIGH_VOLUME_THRESHOLD) {
        const label = slug === "upper-back" ? "Espalda" : slug === "quadriceps" ? "Pierna" : translateMuscle(slug);
        if (!alerts.some((a) => a.muscleLabel === label)) {
          alerts.push({
            scope: "weekly",
            muscleLabel: label,
            sets,
            message: `Semana intensa en ${label} (${sets} series/sem) — vigila tu recuperación.`,
          });
        }
      }
    }
  }

  return alerts.slice(0, 2);
}
