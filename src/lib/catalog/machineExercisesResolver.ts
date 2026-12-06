/**
 * machineExercisesResolver.ts — Single source of truth resolving `[5..20]`
 * biomechanically accurate exercises for every station (`CG-EQP-0001`..`CG-EQP-0077`).
 *
 * Merges `CRONOS_MACHINERY_EXERCISES` (priority 1), `MACHINE_EXERCISE_SUPPLEMENTS`
 * (priority 2), and optional lazy full-catalog rows (priority 3), deduplicating
 * by normalized name and selecting a diverse, target-balanced top-20 cap when a
 * multi-purpose station exceeds 20 raw rows.
 */

import { CRONOS_MACHINERY_EXERCISES } from "./machinerySeedExercises";
import { MACHINE_EXERCISE_SUPPLEMENTS } from "./machineExerciseSupplements";
import type { CatalogExercise } from "./types";

function normalizeText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const MIN_EXERCISES_PER_MACHINE = 5;
export const MAX_EXERCISES_PER_MACHINE = 20;

const CURATED_ROWS: readonly CatalogExercise[] = [
  ...CRONOS_MACHINERY_EXERCISES,
  ...MACHINE_EXERCISE_SUPPLEMENTS,
];

function dedupeKey(ex: CatalogExercise): string {
  const label = ex.name_es?.trim() || ex.name;
  return normalizeText(label);
}

/**
 * Diversifies overflow (> 20) rows by round-robin across `target` muscles,
 * prioritizing rows with verified GIFs and Spanish instructions.
 */
function pickTop20Diverse(
  curated: CatalogExercise[],
  catalogExtras: CatalogExercise[],
): CatalogExercise[] {
  if (curated.length >= MAX_EXERCISES_PER_MACHINE) {
    return curated.slice(0, MAX_EXERCISES_PER_MACHINE);
  }

  const remainingSlots = MAX_EXERCISES_PER_MACHINE - curated.length;
  const scoredExtras = [...catalogExtras].sort((a, b) => {
    const aScore = (a.gif_url ? 2 : 0) + (a.name_es ? 1 : 0);
    const bScore = (b.gif_url ? 2 : 0) + (b.name_es ? 1 : 0);
    return bScore - aScore;
  });

  const byTarget = new Map<string, CatalogExercise[]>();
  for (const item of scoredExtras) {
    const bucketKey = (item.target || item.muscle_group || "general").toLowerCase();
    const list = byTarget.get(bucketKey) ?? [];
    list.push(item);
    byTarget.set(bucketKey, list);
  }

  const picked: CatalogExercise[] = [];
  const buckets = [...byTarget.values()];
  let cursor = 0;

  while (picked.length < remainingSlots) {
    let pushedAny = false;
    for (const bucket of buckets) {
      if (picked.length >= remainingSlots) break;
      if (cursor < bucket.length) {
        picked.push(bucket[cursor]);
        pushedAny = true;
      }
    }
    if (!pushedAny) break;
    cursor += 1;
  }

  return [...curated, ...picked];
}

/**
 * Returns curated `[5..20]` exercises for a physical Cronos Gym station.
 */
export function getExercisesForMachine(
  equipmentId: string,
  extraCatalog?: readonly CatalogExercise[],
): CatalogExercise[] {
  const normalizedId = (equipmentId ?? "").trim().toUpperCase();
  if (!normalizedId) return [];

  const seenNames = new Set<string>();
  const curated: CatalogExercise[] = [];
  const extras: CatalogExercise[] = [];

  for (const ex of CURATED_ROWS) {
    if ((ex.equipment_id ?? "").toUpperCase() !== normalizedId) continue;
    const key = dedupeKey(ex);
    if (!key || seenNames.has(key)) continue;
    seenNames.add(key);
    curated.push(ex);
  }

  if (extraCatalog) {
    for (const ex of extraCatalog) {
      if ((ex.equipment_id ?? "").toUpperCase() !== normalizedId) continue;
      const key = dedupeKey(ex);
      if (!key || seenNames.has(key)) continue;
      seenNames.add(key);
      extras.push(ex);
    }
  }

  const combinedCount = curated.length + extras.length;
  if (combinedCount <= MAX_EXERCISES_PER_MACHINE) {
    return [...curated, ...extras];
  }

  return pickTop20Diverse(curated, extras);
}

export function getMachineExerciseCount(
  equipmentId: string,
  extraCatalog?: readonly CatalogExercise[],
): number {
  return getExercisesForMachine(equipmentId, extraCatalog).length;
}
