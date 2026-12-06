/**
 * useWarmupGenerator.ts — Generates 2–3 progressive warm-up (approximation) sets
 * at 50%, 70%, and 85% of a target working weight, rounded to real plate inventory
 * via GymSettingsContext.
 */

import { useCallback } from "react";
import { useGymSettings } from "@/context/GymSettingsContext";
import type { SetEntry } from "@/lib/workout/types";
import { nearestLoadable, type PlateInventory } from "@/lib/workout/weightUtils";

export const APPROXIMATION_STEPS = [
  { pct: 0.5, reps: "8" },
  { pct: 0.7, reps: "5" },
  { pct: 0.85, reps: "3" },
] as const;

export interface BuildWarmupOptions {
  targetWeightKg: number;
  barKg?: number;
  inventory?: PlateInventory;
}

function hasAnyPlates(inventory: PlateInventory | undefined): boolean {
  if (!inventory) return false;
  return Object.values(inventory).some((count) => typeof count === "number" && count > 0);
}

function roundToGymStep(weightKg: number): number {
  return Math.max(2.5, Math.round(weightKg / 2.5) * 2.5);
}

export function buildWarmupSetEntries({
  targetWeightKg,
  barKg = 20,
  inventory,
}: BuildWarmupOptions): SetEntry[] {
  if (!Number.isFinite(targetWeightKg) || targetWeightKg <= 0) {
    return [];
  }

  const useInventory = hasAnyPlates(inventory) && inventory !== undefined;
  const floorKg = useInventory ? Math.max(barKg, 2.5) : 2.5;
  const seenWeights = new Set<number>();
  const entries: SetEntry[] = [];

  for (const step of APPROXIMATION_STEPS) {
    const raw = targetWeightKg * step.pct;
    const snapped = useInventory
      ? Math.max(nearestLoadable(raw, barKg, inventory), floorKg)
      : roundToGymStep(raw);

    if (snapped >= targetWeightKg) continue;
    if (seenWeights.has(snapped)) continue;
    seenWeights.add(snapped);

    entries.push({
      set_number: entries.length + 1,
      weight: String(snapped),
      reps: step.reps,
      rpe: "5",
      completed: false,
      kind: "warmup",
    });
  }

  return entries;
}

export function useWarmupGenerator() {
  const { barKg, loadableInventory } = useGymSettings();

  const buildForTarget = useCallback(
    (targetWeightKg: number): SetEntry[] =>
      buildWarmupSetEntries({
        targetWeightKg,
        barKg,
        inventory: loadableInventory,
      }),
    [barKg, loadableInventory],
  );

  return { buildForTarget };
}
