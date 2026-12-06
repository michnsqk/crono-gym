/**
 * adaptiveSessionEngine.ts — Pure pre-workout session adaptation engine.
 *
 * Adapts the active workout's in-memory `DraftExercise[]` without touching the
 * athlete's saved routine template:
 *  1) Time budget (`30` / `45` / `60+` min): preserves compound lifts and trims
 *     accessory volume/count to fit the real time window.
 *  2) Joint discomfort (`shoulder`, `knee`, `lower_back`, `wrist`, `elbow`):
 *     flags conflicting exercises and proposes safe same-muscle swaps from the
 *     catalog and Cronos Gym's 76 active `CG-EQP` stations.
 */

import { equipmentMap } from "@/data/equipmentMap";
import { getExercisesForMachine } from "@/lib/catalog/machineExercisesResolver";
import type { DraftExercise } from "@/lib/offlineStore";
import type { Exercise } from "@/types/supabase";

export type JointDiscomfortArea =
  | "shoulder"
  | "knee"
  | "lower_back"
  | "wrist"
  | "elbow";

export const JOINT_DISCOMFORT_LABELS: Record<JointDiscomfortArea, string> = {
  shoulder: "Hombro",
  knee: "Rodilla",
  lower_back: "Espalda baja",
  wrist: "Muñeca",
  elbow: "Codo",
};

export interface ExerciseSwapProposal {
  itemKey: string;
  originalName: string;
  replacementExercise: Exercise;
  triggeredJoints: JointDiscomfortArea[];
  reason: string;
}

export interface AdaptiveSessionPlan {
  adaptedItems: DraftExercise[];
  trimmedSetsCount: number;
  droppedExercisesCount: number;
  swaps: ExerciseSwapProposal[];
  estimatedMinutes: number;
}

const JOINT_CONFLICT_PATTERNS: Record<JointDiscomfortArea, RegExp> = {
  shoulder:
    /\b(overhead|military|militar|arnold|upright row|remo al menton|behind neck|dip|fondo|press hombro|elevacion lateral pesado)\b/i,
  knee:
    /\b(squat|sentadilla|lunge|zancada|leg extension|extension cuadriceps|sissy|bulgarian|bulgara|step up|jump)\b/i,
  lower_back:
    /\b(deadlift|peso muerto|good morning|buenos dias|barbell row|remo con barra|bent over|bent-over|hiperextension|hyperextension|squat|sentadilla)\b/i,
  wrist:
    /\b(barbell curl|curl barra|front squat|sentadilla frontal|wrist|muneca|reverse curl|push-up|flexion)\b/i,
  elbow:
    /\b(skullcrusher|rompecraneos|french press|press frances|dip|fondo|tricep extension|extension triceps trasnuca|chin-up)\b/i,
};

const COMPOUND_PATTERN =
  /\b(press|squat|sentadilla|deadlift|peso muerto|row|remo|pulldown|jalon|pull-up|dominada|hip thrust|prensa|leg press)\b/i;

function normalizeForMatch(text: string | null | undefined): string {
  return (text ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function isCompoundExercise(exercise: Exercise): boolean {
  const pattern = normalizeForMatch(exercise.movement_pattern);
  if (
    pattern.includes("compound") ||
    pattern.includes("squat") ||
    pattern.includes("hinge") ||
    pattern.includes("push") ||
    pattern.includes("pull")
  ) {
    return true;
  }
  const full = normalizeForMatch(`${exercise.name} ${exercise.name_es ?? ""}`);
  return COMPOUND_PATTERN.test(full);
}

export function detectJointConflicts(
  exercise: Exercise,
  discomfort: readonly JointDiscomfortArea[],
): JointDiscomfortArea[] {
  if (discomfort.length === 0) return [];
  const label = normalizeForMatch(
    `${exercise.name} ${exercise.name_es ?? ""} ${exercise.movement_pattern ?? ""}`,
  );
  return discomfort.filter((joint) => JOINT_CONFLICT_PATTERNS[joint].test(label));
}

export function estimateSessionMinutes(items: readonly DraftExercise[]): number {
  let minutes = 0;
  for (const item of items) {
    minutes += 2; // transition & machine setup
    const workingCount = item.sets.filter((s) => s.kind !== "warmup").length;
    minutes += workingCount * 2.5;
  }
  return Math.round(minutes);
}

function buildStationFallbackPool(excludeIds: Set<string>): Exercise[] {
  const pool: Exercise[] = [];
  for (const eqId of Object.keys(equipmentMap).slice(0, 30)) {
    for (const catEx of getExercisesForMachine(eqId)) {
      if (excludeIds.has(catEx.id)) continue;
      pool.push({
        id: catEx.id,
        name: catEx.name,
        name_es: catEx.name_es ?? null,
        body_part: catEx.body_part,
        target: catEx.target,
        muscle_group: catEx.muscle_group,
        equipment: catEx.equipment,
        equipment_id: catEx.equipment_id,
        equipment_name: catEx.equipment_name,
        gif_url: catEx.gif_url ?? "",
        image: catEx.image ?? null,
        instructions: Array.isArray(catEx.instructions)
          ? catEx.instructions
          : Object.values(catEx.instructions ?? {}),
        is_active: true,
        is_hidden: false,
      });
    }
  }
  return pool;
}

function findSafeReplacement(
  original: Exercise,
  discomfort: readonly JointDiscomfortArea[],
  catalog: readonly Exercise[],
  usedIds: Set<string>,
): Exercise | null {
  const targetNorm = normalizeForMatch(original.target);
  const bodyNorm = normalizeForMatch(original.body_part);
  const fullPool = catalog.length > 0 ? catalog : buildStationFallbackPool(usedIds);

  const candidates = fullPool.filter((cand) => {
    if (cand.id === original.id || usedIds.has(cand.id)) return false;
    if (detectJointConflicts(cand, discomfort).length > 0) return false;
    const sameTarget = normalizeForMatch(cand.target) === targetNorm;
    const sameBodyPart = normalizeForMatch(cand.body_part) === bodyNorm;
    return sameTarget || sameBodyPart;
  });

  if (candidates.length === 0 && catalog.length > 0) {
    const stationPool = buildStationFallbackPool(usedIds);
    for (const cand of stationPool) {
      if (cand.id === original.id || usedIds.has(cand.id)) continue;
      if (detectJointConflicts(cand, discomfort).length > 0) continue;
      if (
        normalizeForMatch(cand.target) === targetNorm ||
        normalizeForMatch(cand.body_part) === bodyNorm
      ) {
        candidates.push(cand);
      }
    }
  }

  if (candidates.length === 0) return null;

  return [...candidates].sort((a, b) => {
    const aSameTarget = normalizeForMatch(a.target) === targetNorm ? 2 : 0;
    const bSameTarget = normalizeForMatch(b.target) === targetNorm ? 2 : 0;
    const aHasStation = a.equipment_id && equipmentMap[a.equipment_id] ? 1 : 0;
    const bHasStation = b.equipment_id && equipmentMap[b.equipment_id] ? 1 : 0;
    return bSameTarget + bHasStation - (aSameTarget + aHasStation);
  })[0];
}

export function adaptSessionForReadiness(input: {
  items: readonly DraftExercise[];
  availableMinutes: number | null;
  jointDiscomfort: readonly JointDiscomfortArea[];
  catalog: readonly Exercise[];
}): AdaptiveSessionPlan {
  const usedIds = new Set(input.items.map((item) => item.exercise.id));
  const swaps: ExerciseSwapProposal[] = [];

  // 1) Joint-safe swaps (non-mutating clone)
  let workingItems: DraftExercise[] = input.items.map((item) => {
    const conflicts = detectJointConflicts(item.exercise, input.jointDiscomfort);
    const clonedSets = item.sets.map((s) => ({ ...s }));
    if (conflicts.length === 0) {
      return { ...item, sets: clonedSets };
    }
    const replacement = findSafeReplacement(
      item.exercise,
      input.jointDiscomfort,
      input.catalog,
      usedIds,
    );
    if (!replacement) {
      return { ...item, sets: clonedSets };
    }
    usedIds.add(replacement.id);
    const jointNames = conflicts.map((j) => JOINT_DISCOMFORT_LABELS[j]).join(", ");
    const originalName = item.exercise.name_es ?? item.exercise.name;
    swaps.push({
      itemKey: item.key,
      originalName,
      replacementExercise: replacement,
      triggeredJoints: conflicts,
      reason: `Protege ${jointNames.toLowerCase()} manteniendo el estímulo en ${originalName}.`,
    });
    return {
      ...item,
      exercise: replacement,
      sets: clonedSets,
    };
  });

  // 2) Time-budget adaptation: keep primary compounds intact, trim accessory volume first
  let trimmedSetsCount = 0;
  let droppedExercisesCount = 0;
  const budget = input.availableMinutes;

  if (budget !== null && budget > 0 && estimateSessionMinutes(workingItems) > budget) {
    workingItems = workingItems.map((item, idx) => {
      if (estimateSessionMinutes(workingItems) <= budget) return item;
      const keepFull = idx === 0 || isCompoundExercise(item.exercise);
      const minSets = keepFull ? 3 : 2;
      const workingSets = item.sets.filter((s) => s.kind !== "warmup");
      if (workingSets.length <= minSets) return item;

      const warmups = item.sets.filter((s) => s.kind === "warmup");
      const trimmed = workingSets.slice(0, minSets);
      trimmedSetsCount += workingSets.length - trimmed.length;
      return {
        ...item,
        sets: [...warmups, ...trimmed].map((s, i) => ({ ...s, set_number: i + 1 })),
      };
    });

    while (estimateSessionMinutes(workingItems) > budget && workingItems.length > 2) {
      let dropIdx = -1;
      for (let i = workingItems.length - 1; i >= 1; i -= 1) {
        if (!isCompoundExercise(workingItems[i].exercise)) {
          dropIdx = i;
          break;
        }
      }
      if (dropIdx === -1) {
        dropIdx = workingItems.length - 1;
      }
      workingItems = [
        ...workingItems.slice(0, dropIdx),
        ...workingItems.slice(dropIdx + 1),
      ];
      droppedExercisesCount += 1;
    }
  }

  return {
    adaptedItems: workingItems,
    trimmedSetsCount,
    droppedExercisesCount,
    swaps,
    estimatedMinutes: estimateSessionMinutes(workingItems),
  };
}
