/**
 * useLiveTonnage.ts — Real-time session tonnage, previous-session comparison,
 * and dynamic Epley 1RM / PR detection for ActiveWorkout.
 */

import { useMemo } from "react";
import type { DraftExercise } from "@/lib/offlineStore";
import type { PreviousPerformance } from "@/lib/overload";

export interface SetTonnageMetric {
  e1rmKg: number | null;
  isPr: boolean;
}

export interface LiveTonnageResult {
  currentTonnageKg: number;
  previousTonnageKg: number;
  deltaKg: number | null;
  completedWorkingSets: number;
  setMetricsByKey: Record<string, SetTonnageMetric>;
}

function parsePositiveNumber(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function computeEpley1Rm(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weightKg);
  return Math.round(weightKg * (1 + reps / 30));
}

export function computeLiveTonnage(
  items: readonly DraftExercise[],
  performance: Readonly<Record<string, PreviousPerformance | undefined>>,
): LiveTonnageResult {
  let currentTonnageKg = 0;
  let previousTonnageKg = 0;
  let completedWorkingSets = 0;
  const setMetricsByKey: Record<string, SetTonnageMetric> = {};

  for (const item of items) {
    const perf = performance[item.exercise.id];
    const lastSession = perf?.history?.[0] ?? null;
    const prevBest = lastSession?.bestSet ?? perf?.bestSet ?? null;
    const prevSetCount = lastSession?.setCount ?? perf?.lastSetCount ?? 0;

    if (prevBest?.weight != null && prevBest?.reps != null && prevSetCount > 0) {
      previousTonnageKg += prevBest.weight * prevBest.reps * prevSetCount;
    }

    const allTime = perf?.allTimeBest ?? perf?.bestSet ?? null;
    const historicalBestE1rm =
      allTime?.weight != null && allTime?.reps != null
        ? computeEpley1Rm(allTime.weight, allTime.reps)
        : 0;

    let sessionBestSoFar = historicalBestE1rm;

    item.sets.forEach((set, idx) => {
      const key = `${item.key}:${idx}`;
      const isWarmup = set.kind === "warmup";
      const weightKg = parsePositiveNumber(set.weight);
      const reps = parsePositiveNumber(set.reps);

      if (isWarmup || !weightKg || !reps) {
        setMetricsByKey[key] = { e1rmKg: null, isPr: false };
        return;
      }

      const e1rmKg = computeEpley1Rm(weightKg, reps);
      let isPr = false;

      if (set.completed) {
        currentTonnageKg += weightKg * reps;
        completedWorkingSets += 1;
        if (historicalBestE1rm > 0 && e1rmKg > sessionBestSoFar) {
          isPr = true;
          sessionBestSoFar = e1rmKg;
        }
      }

      setMetricsByKey[key] = { e1rmKg, isPr };
    });
  }

  const roundedCurrent = Math.round(currentTonnageKg);
  const roundedPrevious = Math.round(previousTonnageKg);
  const deltaKg =
    roundedPrevious > 0 && completedWorkingSets > 0
      ? roundedCurrent - roundedPrevious
      : null;

  return {
    currentTonnageKg: roundedCurrent,
    previousTonnageKg: roundedPrevious,
    deltaKg,
    completedWorkingSets,
    setMetricsByKey,
  };
}

export function useLiveTonnage(
  items: readonly DraftExercise[],
  performance: Readonly<Record<string, PreviousPerformance | undefined>>,
): LiveTonnageResult {
  return useMemo(
    () => computeLiveTonnage(items, performance),
    [items, performance],
  );
}
