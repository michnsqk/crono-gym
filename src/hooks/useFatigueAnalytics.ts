/**
 * useFatigueAnalytics.ts — 7-day muscle fatigue heatmap & automatic Deload Detector.
 *
 * Pure analytics helpers (`computeWeeklyMuscleFatigue`, `detectDeloadNeed`) are
 * exported for deterministic Vitest testing, while the hook caches snapshots in
 * localStorage so `/progreso` renders complete even offline.
 */

import { useCallback, useEffect, useState } from "react";
import type { Slug } from "react-muscle-highlighter";
import { supabase } from "@lib/supabase";
import { sanitizeIds } from "@lib/supabaseUtils";
import { MUSCLE_DEFINITIONS, muscleMatchLevel } from "@/lib/muscleMap";
import { computeEpley1Rm } from "@/hooks/useLiveTonnage";
import type { SessionCheckin } from "@/types/supabase";

export type FatigueLevel = "recovered" | "optimal" | "overloaded";

export interface MuscleFatigueEntry {
  slug: Slug;
  label: string;
  effectiveSets: number;
  level: FatigueLevel;
}

export interface FatigueSetInput {
  exerciseId: string;
  performedAt: string;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  e1rmKg?: number | null;
  isWarmup?: boolean | null;
  setKind?: string | null;
}

export interface FatigueExerciseMeta {
  id: string;
  target: string;
  body_part: string;
}

export interface WeeklyTrainingBucket {
  weekKey: string;
  avgRpe: number | null;
  avgE1rm: number | null;
  workingSets: number;
}

export interface DeloadRecommendation {
  needsDeload: boolean;
  reasons: string[];
  loadReductionPct: number;
  volumeReductionPct: number;
}

export interface FatigueAnalyticsSnapshot {
  muscles: MuscleFatigueEntry[];
  totalSets7d: number;
  deload: DeloadRecommendation;
}

const FATIGUE_CACHE_PREFIX = "cronos:fatigue_cache_v1:";
const DELOAD_ACTIVE_PREFIX = "cronos:deload_week_v1:";

const EMPTY_SNAPSHOT: FatigueAnalyticsSnapshot = {
  muscles: MUSCLE_DEFINITIONS.filter((m) => m.enabled && !m.aliasOf).map((m) => ({
    slug: m.slug,
    label: m.label,
    effectiveSets: 0,
    level: "recovered",
  })),
  totalSets7d: 0,
  deload: {
    needsDeload: false,
    reasons: [],
    loadReductionPct: 15,
    volumeReductionPct: 40,
  },
};

function classifyFatigue(sets: number): FatigueLevel {
  if (sets >= 15) return "overloaded";
  if (sets >= 5) return "optimal";
  return "recovered";
}

function isWorkingSet(set: Pick<FatigueSetInput, "isWarmup" | "setKind">): boolean {
  if (set.setKind === "warmup") return false;
  if (set.isWarmup) return false;
  return true;
}

/**
 * Aggregates working sets (`set_kind !== 'warmup'`) over the last 7 days into
 * per-muscle fatigue buckets (`recovered` / `optimal` / `overloaded`).
 */
export function computeWeeklyMuscleFatigue(
  sets: readonly FatigueSetInput[],
  exerciseLookup: ReadonlyMap<string, FatigueExerciseMeta>,
  referenceNowMs: number = Date.now(),
): { muscles: MuscleFatigueEntry[]; totalSets7d: number } {
  const cutoffMs = referenceNowMs - 7 * 24 * 60 * 60 * 1000;
  const counts = new Map<Slug, number>();
  let totalSets7d = 0;

  for (const set of sets) {
    if (!isWorkingSet(set)) continue;
    const ts = Date.parse(set.performedAt);
    if (!Number.isFinite(ts) || ts < cutoffMs) continue;

    totalSets7d += 1;
    const ex = exerciseLookup.get(set.exerciseId);
    if (!ex) continue;

    for (const def of MUSCLE_DEFINITIONS) {
      if (!def.enabled || def.aliasOf) continue;
      const match = muscleMatchLevel(ex, def.slug);
      if (match === "primary") {
        counts.set(def.slug, (counts.get(def.slug) ?? 0) + 1);
      } else if (match === "secondary") {
        counts.set(def.slug, (counts.get(def.slug) ?? 0) + 0.5);
      }
    }
  }

  const muscles: MuscleFatigueEntry[] = MUSCLE_DEFINITIONS.filter(
    (m) => m.enabled && !m.aliasOf,
  ).map((def) => {
    const raw = counts.get(def.slug) ?? 0;
    const rounded = Math.round(raw * 10) / 10;
    return {
      slug: def.slug,
      label: def.label,
      effectiveSets: rounded,
      level: classifyFatigue(rounded),
    };
  });

  return { muscles, totalSets7d };
}

/**
 * Groups 28d of sets into newest-first 7-day buckets (`0` = most recent week).
 */
export function groupSetsIntoWeeks(
  sets: readonly FatigueSetInput[],
  referenceNowMs: number = Date.now(),
): WeeklyTrainingBucket[] {
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const buckets: Array<{
    rpes: number[];
    e1rms: number[];
    workingSets: number;
  }> = [0, 1, 2, 3].map(() => ({ rpes: [], e1rms: [], workingSets: 0 }));

  for (const set of sets) {
    if (!isWorkingSet(set)) continue;
    const ts = Date.parse(set.performedAt);
    if (!Number.isFinite(ts) || ts > referenceNowMs) continue;
    const weekIdx = Math.floor((referenceNowMs - ts) / weekMs);
    if (weekIdx < 0 || weekIdx > 3) continue;

    const bucket = buckets[weekIdx];
    bucket.workingSets += 1;
    if (set.rpe != null && Number.isFinite(set.rpe) && set.rpe > 0) {
      bucket.rpes.push(set.rpe);
    }
    const e1rm =
      set.e1rmKg != null && set.e1rmKg > 0
        ? set.e1rmKg
        : set.weight && set.reps
          ? computeEpley1Rm(set.weight, set.reps)
          : 0;
    if (e1rm > 0) {
      bucket.e1rms.push(e1rm);
    }
  }

  return buckets
    .map((b, idx) => ({
      weekKey: `W-${idx}`,
      workingSets: b.workingSets,
      avgRpe:
        b.rpes.length > 0
          ? Math.round((b.rpes.reduce((s, v) => s + v, 0) / b.rpes.length) * 10) / 10
          : null,
      avgE1rm:
        b.e1rms.length > 0
          ? Math.round(b.e1rms.reduce((s, v) => s + v, 0) / b.e1rms.length)
          : null,
    }))
    .filter((b) => b.workingSets > 0);
}

/**
 * Automatic Deload Detector:
 * Triggers when:
 *  - 3+ consecutive weeks have average RPE >= 9, OR
 *  - 3+ active weeks show >= 5% decline in average e1RM, OR
 *  - 3+ recent check-ins show high accumulated fatigue (soreness >= 4 or energy <= 2).
 */
export function detectDeloadNeed(
  weeklyBucketsNewestFirst: readonly WeeklyTrainingBucket[],
  checkins: readonly Pick<SessionCheckin, "soreness" | "energy">[],
): DeloadRecommendation {
  const reasons: string[] = [];

  if (weeklyBucketsNewestFirst.length >= 3) {
    const recentThree = weeklyBucketsNewestFirst.slice(0, 3);
    if (recentThree.every((w) => w.avgRpe !== null && w.avgRpe >= 9)) {
      reasons.push("3+ semanas seguidas con RPE promedio ≥ 9.");
    }

    const newestE1rm = recentThree[0].avgE1rm;
    const baselineE1rm = recentThree[2].avgE1rm;
    if (
      newestE1rm !== null &&
      baselineE1rm !== null &&
      baselineE1rm > 0 &&
      newestE1rm <= baselineE1rm * 0.95
    ) {
      reasons.push("Caída ≥ 5% en tu e1RM estimado en las últimas 3 semanas.");
    }
  }

  const highFatigueCheckins = checkins
    .slice(0, 5)
    .filter((c) => (c.soreness != null && c.soreness >= 4) || (c.energy != null && c.energy <= 2));
  if (highFatigueCheckins.length >= 3) {
    reasons.push("Fatiga alta o baja energía acumulada en tus check-ins recientes.");
  }

  return {
    needsDeload: reasons.length > 0,
    reasons,
    loadReductionPct: 15,
    volumeReductionPct: 40,
  };
}

function readCachedSnapshot(userId: string): FatigueAnalyticsSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${FATIGUE_CACHE_PREFIX}${userId}`);
    return raw ? (JSON.parse(raw) as FatigueAnalyticsSnapshot) : null;
  } catch {
    return null;
  }
}

function readDeloadFlag(userId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(`${DELOAD_ACTIVE_PREFIX}${userId}`) === "1";
  } catch {
    return false;
  }
}

export function useFatigueAnalytics(userId: string | null) {
  const [snapshot, setSnapshot] = useState<FatigueAnalyticsSnapshot>(() =>
    userId ? readCachedSnapshot(userId) ?? EMPTY_SNAPSHOT : EMPTY_SNAPSHOT,
  );
  const [deloadActive, setDeloadActive] = useState<boolean>(() =>
    userId ? readDeloadFlag(userId) : false,
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId) {
      setSnapshot(EMPTY_SNAPSHOT);
      setDeloadActive(false);
      return;
    }
    const cached = readCachedSnapshot(userId);
    if (cached) setSnapshot(cached);
    setDeloadActive(readDeloadFlag(userId));
  }, [userId]);

  const toggleDeloadActive = useCallback(() => {
    setDeloadActive((prev) => {
      const next = !prev;
      if (userId && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(`${DELOAD_ACTIVE_PREFIX}${userId}`, next ? "1" : "0");
        } catch {
          // Ignore quota failure.
        }
      }
      return next;
    });
  }, [userId]);

  const refresh = useCallback(async () => {
    if (!userId) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    setLoading(true);

    try {
      const cutoff28d = new Date(Date.now() - 28 * 24 * 60 * 60 * 1000).toISOString();
      const [logsRes, checkinsRes] = await Promise.all([
        supabase
          .from("workout_logs")
          .select("id, started_at")
          .eq("user_id", userId)
          .gte("started_at", cutoff28d)
          .order("started_at", { ascending: false })
          .limit(60),
        supabase
          .from("session_checkins")
          .select("soreness, energy")
          .eq("user_id", userId)
          .order("checked_on", { ascending: false })
          .limit(7),
      ]);

      if (logsRes.error) return;
      const logs = (logsRes.data ?? []) as { id: string; started_at: string }[];
      const checkins = (checkinsRes.data ?? []) as Pick<SessionCheckin, "soreness" | "energy">[];

      if (logs.length === 0) {
        const emptyWithCheckins: FatigueAnalyticsSnapshot = {
          ...EMPTY_SNAPSHOT,
          deload: detectDeloadNeed([], checkins),
        };
        setSnapshot(emptyWithCheckins);
        return;
      }

      const logDateById = new Map(logs.map((l) => [l.id, l.started_at]));
      const { data: setsData, error: setsErr } = await supabase
        .from("completed_sets")
        .select("log_id, exercise_id, weight, reps, rpe, is_warmup, set_kind, e1rm_kg")
        .in("log_id", sanitizeIds(logs.map((l) => l.id)));

      if (setsErr) return;

      const rows = (setsData ?? []) as Array<{
        log_id: string;
        exercise_id: string;
        weight: number | null;
        reps: number | null;
        rpe: number | null;
        is_warmup: boolean | null;
        set_kind?: string | null;
        e1rm_kg?: number | null;
      }>;

      const exerciseIds = sanitizeIds([...new Set(rows.map((r) => r.exercise_id))]);
      const exerciseLookup = new Map<string, FatigueExerciseMeta>();
      if (exerciseIds.length > 0) {
        const { data: exData } = await supabase
          .from("exercises")
          .select("id, target, body_part")
          .in("id", exerciseIds);
        for (const ex of (exData ?? []) as FatigueExerciseMeta[]) {
          exerciseLookup.set(ex.id, ex);
        }
      }

      const mappedSets: FatigueSetInput[] = rows.map((r) => ({
        exerciseId: r.exercise_id,
        performedAt: logDateById.get(r.log_id) ?? "",
        weight: r.weight != null ? Number(r.weight) : null,
        reps: r.reps != null ? Number(r.reps) : null,
        rpe: r.rpe != null ? Number(r.rpe) : null,
        e1rmKg: r.e1rm_kg != null ? Number(r.e1rm_kg) : null,
        isWarmup: r.is_warmup,
        setKind: r.set_kind ?? null,
      }));

      const { muscles, totalSets7d } = computeWeeklyMuscleFatigue(mappedSets, exerciseLookup);
      const weeks = groupSetsIntoWeeks(mappedSets);
      const deload = detectDeloadNeed(weeks, checkins);

      const next: FatigueAnalyticsSnapshot = { muscles, totalSets7d, deload };
      setSnapshot(next);

      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(`${FATIGUE_CACHE_PREFIX}${userId}`, JSON.stringify(next));
        } catch {
          // Ignore quota failure.
        }
      }
    } catch {
      // Preserve cached snapshot when offline.
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    ...snapshot,
    deloadActive,
    toggleDeloadActive,
    loading,
    refresh,
  };
}
