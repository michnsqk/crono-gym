/**
 * useProfile.ts — reads and writes the current user's profile and body metrics.
 *
 * The `profiles` row is created by a database trigger on sign-up, so reads are a
 * single `maybeSingle()` rather than an insert-or-fetch. Writes go through the
 * same RLS policy as everything else.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@lib/supabase";
import { metricsCache, profileCache } from "@/lib/cache";
import {
  PROFILE_GOALS,
  computeEnergyTargets,
  type EnergyReport,
  type Profile,
  type ProfileGoal,
  type UnitSystem,
} from "../lib/profile";
import type { BodyMeasurement, BodyweightEntry, SessionCheckin } from "@/types/supabase";

/** How many weigh-ins to load for the trend chart. */
const WEIGHT_WINDOW = 90;

function safeProfileErrorText(
  value: string | null | undefined,
  patch: Partial<Profile>,
): string | null {
  if (!value) return null;
  let safe = value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted email]")
    .replace(/\bBearer\s+[^\s]+/gi, "Bearer [redacted]")
    .replace(/\b(?:sk-[A-Za-z0-9_-]+|AIza[A-Za-z0-9_-]+|eyJ[A-Za-z0-9._-]+)/g, "[redacted token]");
  for (const entry of Object.values(patch)) {
    const sensitiveValue =
      typeof entry === "string" || typeof entry === "number" ? String(entry) : "";
    if (sensitiveValue.length >= 3) safe = safe.split(sensitiveValue).join("[redacted value]");
  }
  return safe.slice(0, 500);
}

export interface ProfileState {
  profile: Profile | null;
  energy: EnergyReport | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  update: (patch: Partial<Profile>) => Promise<boolean>;
}

/**
 * Maps a database row onto the app-level {@link Profile}, defaulting the
 * non-nullable enum columns that PostgREST may still hand back as strings.
 */
function toProfile(row: Record<string, unknown>): Profile {
  const scalarGoal: ProfileGoal = (PROFILE_GOALS as readonly string[]).includes(String(row.goal))
    ? (row.goal as ProfileGoal)
    : "maintain";
  const storedGoals = Array.isArray(row.goals)
    ? row.goals.filter(
        (value): value is ProfileGoal =>
          typeof value === "string" && (PROFILE_GOALS as readonly string[]).includes(value),
      )
    : [];
  const goals = storedGoals.length > 0 ? storedGoals : [scalarGoal];

  return {
    user_id: String(row.user_id),
    display_name: (row.display_name as string | null) ?? null,
    birth_date: (row.birth_date as string | null) ?? null,
    sex: (row.sex as Profile["sex"]) ?? null,
    height_cm: (row.height_cm as number | null) ?? null,
    weight_kg: (row.weight_kg as number | null) ?? null,
    unit_system: (row.unit_system as UnitSystem) ?? "metric",
    experience_level: (row.experience_level as Profile["experience_level"]) ?? "beginner",
    activity_level: (row.activity_level as Profile["activity_level"]) ?? "moderate",
    goal: goals[0],
    goals,
    weekly_days_target: (row.weekly_days_target as number | null) ?? 4,
    preferred_session_minutes: (row.preferred_session_minutes as number | null) ?? 60,
    training_location:
      (row.training_location as Profile["training_location"]) ?? "commercial_gym",
    injuries_or_notes: (row.injuries_or_notes as string | null) ?? null,
    guardian_consent_at: (row.guardian_consent_at as string | null) ?? null,
    onboarding_completed_at: (row.onboarding_completed_at as string | null) ?? null,
  };
}

export function useProfile(userId: string | null): ProfileState {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      return;
    }
    setLoading(true);
    setError(null);
    setProfile(null);
    const cached = profileCache.get(userId);
    try {
      const { data: fetched, error: err } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();
      if (err) setError(err.message);
      const data = fetched ?? (err ? cached : null);
      if (fetched) {
        profileCache.set(userId, fetched as Record<string, unknown>);
      }
      if (data) setProfile(toProfile(data as Record<string, unknown>));
      else setProfile(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar el perfil");
      setProfile(cached ? toProfile(cached) : null);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Patch the profile. Returns false (and surfaces the message) on failure. */
  const update = useCallback(
    async (patch: Partial<Profile>) => {
      if (!userId) return false;
      setSaving(true);
      setError(null);

      // user_id is the PK and is never client-writable. An explicit delete
      // rather than a destructure so `noUnusedLocals` cannot mask it.
      const safe: Partial<Profile> = { ...patch };
      delete safe.user_id;
      try {
        const { data, error: err } = await supabase
          .from("profiles")
          .update(safe)
          .eq("user_id", userId)
          .select("*")
          .single();

        if (err) {
          console.error("[useProfile] profile update failed", {
            code: err.code,
            message: safeProfileErrorText(err.message, safe),
            details: err.details ? "[redacted profile data]" : null,
            hint: safeProfileErrorText(err.hint, safe),
          });
          setError("No se pudo guardar el perfil. Comprueba los datos e inténtalo de nuevo.");
          return false;
        }
        if (data) {
          setProfile(toProfile(data as Record<string, unknown>));
          profileCache.set(userId, data as Record<string, unknown>);
        }
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unexpected profile update error";
        console.error("[useProfile] profile update threw", {
          code: "UNKNOWN",
          message: safeProfileErrorText(message, safe),
          details: null,
          hint: null,
        });
        setError("No se pudo guardar el perfil. Comprueba tu conexión e inténtalo de nuevo.");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [userId],
  );

  // Recomputed whenever the profile changes so the UI never shows a stale target.
  const energy = useMemo(
    () => (profile ? computeEnergyTargets(profile) : null),
    [profile],
  );

  return { profile, energy, loading, saving, error, refresh, update };
}

export interface MeasurementInput {
  measuredOn?: string;
  chestCm?: number | null;
  waistCm?: number | null;
  hipsCm?: number | null;
  armCm?: number | null;
  thighCm?: number | null;
  calfCm?: number | null;
  shoulderCm?: number | null;
  bodyFatPct?: number | null;
  note?: string | null;
}

export interface SessionCheckinInput {
  checkedOn?: string;
  phase?: "pre" | "post";
  energy: number;
  sleepHours: number;
  soreness: number;
  availableMinutes?: number | null;
  jointDiscomfort?: string[];
  motivation?: number | null;
  stress?: number | null;
  notes?: string | null;
  workoutLogId?: string | null;
}

export interface BodyMetricsState {
  weights: BodyweightEntry[];
  latestWeight: number | null;
  changeLast30Days: number | null;
  measurements: BodyMeasurement[];
  checkins: SessionCheckin[];
  todayCheckin: SessionCheckin | null;
  latestCheckin: SessionCheckin | null;
  loading: boolean;
  error: string | null;
  logWeight: (weightKg: number, measuredOn?: string) => Promise<boolean>;
  logMeasurement: (input: MeasurementInput) => Promise<boolean>;
  logCheckin: (input: SessionCheckinInput) => Promise<boolean>;
  refresh: () => Promise<void>;
}

/**
 * Bodyweight history, measurements and check-ins.
 *
 * Weigh-ins upsert on (user_id, measured_on), so re-weighing on the same day
 * overwrites rather than adding a second row for that date.
 */
export function useBodyMetrics(userId: string | null): BodyMetricsState {
  const [weights, setWeights] = useState<BodyweightEntry[]>([]);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [checkins, setCheckins] = useState<SessionCheckin[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setWeights([]);
      setMeasurements([]);
      setCheckins([]);
      return;
    }
    setLoading(true);
    setError(null);

    const weightKey = `${userId}:weights`;
    const measureKey = `${userId}:measurements`;
    const checkinKey = `${userId}:checkins`;

    const cachedWeights = metricsCache.get(weightKey);
    const cachedMeasures = metricsCache.get(measureKey);
    const cachedCheckins = metricsCache.get(checkinKey);

    const allCached = cachedWeights !== null && cachedMeasures !== null && cachedCheckins !== null;

    let w: { data: unknown; error: { message: string } | null } = { data: [], error: null };
    let m: { data: unknown; error: { message: string } | null } = { data: [], error: null };
    let c: { data: unknown; error: { message: string } | null } = { data: [], error: null };

    if (allCached) {
      w = { data: cachedWeights, error: null };
      m = { data: cachedMeasures, error: null };
      c = { data: cachedCheckins, error: null };
    } else {
      try {
        const res = await Promise.all([
          supabase
            .from("bodyweight_entries")
            .select("*")
            .eq("user_id", userId)
            .order("measured_on", { ascending: false })
            .limit(WEIGHT_WINDOW),
          supabase
            .from("body_measurements")
            .select("*")
            .eq("user_id", userId)
            .order("measured_on", { ascending: false })
            .limit(12),
          supabase
            .from("session_checkins")
            .select("*")
            .eq("user_id", userId)
            .order("checked_on", { ascending: false })
            .limit(30),
        ]);
        w = res[0];
        m = res[1];
        c = res[2];

        if (!w.error && w.data)
          metricsCache.set(weightKey, w.data as unknown as Record<string, unknown>);
        if (!m.error && m.data)
          metricsCache.set(measureKey, m.data as unknown as Record<string, unknown>);
        if (!c.error && c.data)
          metricsCache.set(checkinKey, c.data as unknown as Record<string, unknown>);
      } catch {
        // Degrade safely under partial mocks or offline edge errors.
      }
    }

    if (w.error) setError(w.error.message);
    if (m.error) setError(m.error.message);
    if (c.error) setError(c.error.message);

    setWeights((w.data ?? []) as BodyweightEntry[]);
    setMeasurements((m.data ?? []) as BodyMeasurement[]);
    setCheckins((c.data ?? []) as SessionCheckin[]);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const logWeight = useCallback(
    async (weightKg: number, measuredOn?: string) => {
      if (!userId) return false;
      setError(null);
      const { error: err } = await supabase.from("bodyweight_entries").upsert(
        {
          user_id: userId,
          measured_on: measuredOn ?? new Date().toISOString().slice(0, 10),
          weight_kg: weightKg,
        },
        { onConflict: "user_id,measured_on" },
      );
      if (err) {
        setError(err.message);
        return false;
      }
      metricsCache.delete(`${userId}:weights`);
      await refresh();
      return true;
    },
    [userId, refresh],
  );

  const logMeasurement = useCallback(
    async (input: MeasurementInput) => {
      if (!userId) return false;
      setError(null);
      const { error: err } = await supabase.from("body_measurements").upsert(
        {
          user_id: userId,
          measured_on: input.measuredOn ?? new Date().toISOString().slice(0, 10),
          chest_cm: input.chestCm ?? null,
          waist_cm: input.waistCm ?? null,
          hips_cm: input.hipsCm ?? null,
          arm_cm: input.armCm ?? null,
          thigh_cm: input.thighCm ?? null,
          calf_cm: input.calfCm ?? null,
          shoulder_cm: input.shoulderCm ?? null,
          body_fat_pct: input.bodyFatPct ?? null,
          note: input.note?.trim() || null,
        },
        { onConflict: "user_id,measured_on" },
      );
      if (err) {
        setError(err.message);
        return false;
      }
      metricsCache.delete(`${userId}:measurements`);
      await refresh();
      return true;
    },
    [userId, refresh],
  );

  const logCheckin = useCallback(
    async (input: SessionCheckinInput) => {
      if (!userId) return false;
      setError(null);
      const checkedOn = input.checkedOn ?? new Date().toISOString().slice(0, 10);
      const localRecord = {
        id: `local-${userId}-${checkedOn}`,
        user_id: userId,
        checked_on: checkedOn,
        created_at: new Date().toISOString(),
        phase: input.phase ?? "pre",
        energy: input.energy,
        sleep_hours: input.sleepHours,
        soreness: input.soreness,
        available_minutes: input.availableMinutes ?? null,
        joint_discomfort: input.jointDiscomfort ?? [],
        motivation: input.motivation ?? null,
        stress: input.stress ?? null,
        notes: input.notes?.trim() || null,
        workout_log_id: input.workoutLogId ?? null,
      };
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            `cronos:last_checkin_v1:${userId}`,
            JSON.stringify(localRecord),
          );
        } catch {
          // Ignore storage quota failure.
        }
      }
      setCheckins((prev) => [
        localRecord as SessionCheckin,
        ...prev.filter((c) => c.checked_on !== checkedOn),
      ]);

      try {
        const { error: err } = await supabase.from("session_checkins").upsert(
          {
            user_id: userId,
            checked_on: checkedOn,
            phase: input.phase ?? "pre",
            energy: input.energy,
            sleep_hours: input.sleepHours,
            soreness: input.soreness,
            available_minutes: input.availableMinutes ?? null,
            joint_discomfort: input.jointDiscomfort ?? [],
            motivation: input.motivation ?? null,
            stress: input.stress ?? null,
            notes: input.notes?.trim() || null,
            workout_log_id: input.workoutLogId ?? null,
          },
          { onConflict: "user_id,checked_on" },
        );
        if (err) {
          setError(err.message);
          return true;
        }
        metricsCache.delete(`${userId}:checkins`);
        await refresh();
        return true;
      } catch {
        return true;
      }
    },
    [userId, refresh],
  );

  const latestWeight = weights[0]?.weight_kg ?? null;
  const todayKey = new Date().toISOString().slice(0, 10);
  const todayCheckin = useMemo(
    () => checkins.find((c) => c.checked_on === todayKey) ?? null,
    [checkins, todayKey],
  );
  const latestCheckin = checkins[0] ?? null;

  /**
   * Net change over the trailing 30 days.
   *
   * Compares against the newest entry at or before the cutoff rather than
   * "30 days ago", so a user who skipped a week still gets a real delta.
   */
  const changeLast30Days = useMemo(() => {
    if (weights.length < 2) return null;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    const cutoffKey = cutoff.toISOString().slice(0, 10);

    const baseline =
      weights.find((w) => w.measured_on <= cutoffKey) ?? weights[weights.length - 1];
    const latest = weights[0];
    if (!baseline || !latest || baseline.id === latest.id) return null;

    return Math.round((latest.weight_kg - baseline.weight_kg) * 10) / 10;
  }, [weights]);

  return {
    weights,
    latestWeight,
    changeLast30Days,
    measurements,
    checkins,
    todayCheckin,
    latestCheckin,
    loading,
    error,
    logWeight,
    logMeasurement,
    logCheckin,
    refresh,
  };
}