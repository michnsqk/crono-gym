/**
 * phase5CommunityFloorService.ts — Resilient Supabase client for Phase 5:
 *  - IDEA-09: Real Gym Floor Pulse + Active Machine Maintenance Alerts (`get_gym_floor_pulse`)
 *  - IDEA-10: Community Routines (`community_routines`, `clone_community_routine`)
 *             & Opt-In Anonymous Relative Consistency Pulse (`get_community_relative_pulse`)
 *
 * Gracefully degrades with safe fallbacks if offline or if Phase 5 SQL migration is pending.
 */

import { equipmentMap } from "@/data/equipmentMap";
import { supabase } from "@lib/supabase";
import { getLiveGymOccupancySnapshot, type StationOccupancyRow } from "./smartGymService";

export interface FloorMaintenanceAlert {
  id: string;
  equipmentId: string;
  equipmentName: string;
  reason: string;
  status: "open" | "maintenance";
  createdAt: string;
}

export interface GymFloorPulseSnapshot {
  attendanceToday: number;
  capacityLevel: "fluido" | "moderado" | "pico";
  activeStationsCount: number;
  activeStations: StationOccupancyRow[];
  maintenanceAlerts: FloorMaintenanceAlert[];
  updatedAt: string;
  source: "rpc" | "fallback";
}

export interface CommunityRoutineExerciseSpec {
  exerciseId: string;
  exerciseName: string;
  sets: number;
  reps: string;
  restSeconds?: number;
}

export interface CommunityRoutineItem {
  id: string;
  authorId: string;
  authorLabel: string;
  title: string;
  description: string;
  goalTag: "hipertrofia" | "fuerza" | "recomposición" | "resistencia" | "general";
  level: "principiante" | "intermedio" | "avanzado";
  daysPerWeek: number;
  exercises: CommunityRoutineExerciseSpec[];
  cloneCount: number;
  createdAt: string;
}

export interface CommunityRelativePulse {
  optedIn: boolean;
  optedInCount: number;
  userWeeklySessions: number;
  avgWeeklySessions: number | null;
  userPercentile: number | null;
}

export async function getGymFloorPulse(): Promise<GymFloorPulseSnapshot> {
  try {
    const { data, error } = await (supabase as any).rpc("get_gym_floor_pulse");
    if (!error && data && typeof data === "object") {
      const rawStations = Array.isArray(data.active_stations) ? data.active_stations : [];
      const activeStations: StationOccupancyRow[] = rawStations
        .filter((s: any) => Number(s.active_count) > 0)
        .map((s: any) => ({
          equipmentId: String(s.equipment_id),
          stationName: equipmentMap[String(s.equipment_id)]?.name ?? String(s.equipment_id),
          activeCount: Number(s.active_count),
        }));

      const rawAlerts = Array.isArray(data.maintenance_alerts) ? data.maintenance_alerts : [];
      const maintenanceAlerts: FloorMaintenanceAlert[] = rawAlerts.map((a: any) => ({
        id: String(a.id),
        equipmentId: String(a.equipment_id),
        equipmentName:
          String(a.equipment_name || "") ||
          equipmentMap[String(a.equipment_id)]?.name ||
          String(a.equipment_id),
        reason: String(a.reason || "En revisión"),
        status: a.status === "maintenance" ? "maintenance" : "open",
        createdAt: String(a.created_at || new Date().toISOString()),
      }));

      return {
        attendanceToday: Number(data.attendance_today) || 0,
        capacityLevel:
          data.capacity_level === "pico" || data.capacity_level === "moderado"
            ? data.capacity_level
            : "fluido",
        activeStationsCount: Number(data.active_stations_count) || 0,
        activeStations,
        maintenanceAlerts,
        updatedAt: String(data.updated_at || new Date().toISOString()),
        source: "rpc",
      };
    }
  } catch {
    // Fall through to resilient fallback
  }

  const base = await getLiveGymOccupancySnapshot();
  return {
    ...base,
    maintenanceAlerts: [],
    source: "fallback",
  };
}

export async function listCommunityRoutines(limit = 20): Promise<CommunityRoutineItem[]> {
  try {
    const { data, error } = await (supabase as any)
      .from("community_routines")
      .select("*")
      .eq("is_published", true)
      .order("clone_count", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error || !Array.isArray(data)) return [];
    return data.map((row: any) => ({
      id: String(row.id),
      authorId: String(row.author_id),
      authorLabel: String(row.author_label || "Atleta Cronos"),
      title: String(row.title),
      description: String(row.description || ""),
      goalTag: row.goal_tag ?? "hipertrofia",
      level: row.level ?? "intermedio",
      daysPerWeek: Number(row.days_per_week) || 3,
      exercises: Array.isArray(row.exercises_json) ? row.exercises_json : [],
      cloneCount: Number(row.clone_count) || 0,
      createdAt: String(row.created_at),
    }));
  } catch {
    return [];
  }
}

export async function publishCommunityRoutine(input: {
  authorId: string;
  authorLabel: string;
  title: string;
  description: string;
  goalTag?: CommunityRoutineItem["goalTag"];
  level?: CommunityRoutineItem["level"];
  daysPerWeek?: number;
  exercises: CommunityRoutineExerciseSpec[];
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const title = input.title.trim();
  if (title.length < 3) {
    return { ok: false, error: "El título debe tener al menos 3 caracteres." };
  }
  try {
    const { data, error } = await (supabase as any)
      .from("community_routines")
      .insert({
        author_id: input.authorId,
        author_label: input.authorLabel.trim() || "Atleta Cronos",
        title,
        description: input.description.trim().slice(0, 400),
        goal_tag: input.goalTag ?? "hipertrofia",
        level: input.level ?? "intermedio",
        days_per_week: Math.max(1, Math.min(7, input.daysPerWeek ?? 3)),
        exercises_json: input.exercises,
        is_published: true,
      })
      .select("id")
      .single();

    if (error) return { ok: false, error: error.message };
    return { ok: true, id: data?.id ? String(data.id) : undefined };
  } catch {
    return { ok: false, error: "No se pudo publicar la rutina comunitaria." };
  }
}

export async function cloneCommunityRoutine(routineId: string): Promise<{
  ok: boolean;
  cloneCount?: number;
  exercises?: CommunityRoutineExerciseSpec[];
  error?: string;
}> {
  try {
    const { data, error } = await (supabase as any).rpc("clone_community_routine", {
      p_routine_id: routineId,
    });
    if (error || !data) {
      return { ok: false, error: error?.message ?? "No se pudo clonar la rutina." };
    }
    return {
      ok: true,
      cloneCount: Number(data.clone_count) || 0,
      exercises: Array.isArray(data.exercises_json) ? data.exercises_json : [],
    };
  } catch {
    return { ok: false, error: "Error de red al clonar la rutina." };
  }
}

export async function getCommunityRelativePulse(): Promise<CommunityRelativePulse | null> {
  try {
    const { data, error } = await (supabase as any).rpc("get_community_relative_pulse");
    if (error || !data || typeof data !== "object") return null;
    return {
      optedIn: Boolean(data.opted_in),
      optedInCount: Number(data.opted_in_count) || 0,
      userWeeklySessions: Number(data.user_weekly_sessions) || 0,
      avgWeeklySessions:
        typeof data.avg_weekly_sessions === "number" ? data.avg_weekly_sessions : null,
      userPercentile:
        typeof data.user_percentile === "number" ? data.user_percentile : null,
    };
  } catch {
    return null;
  }
}

export async function setRelativePulseOptIn(
  userId: string,
  optIn: boolean,
): Promise<boolean> {
  if (!userId) return false;
  try {
    const { error } = await (supabase as any)
      .from("profiles")
      .update({ opt_in_relative_pulse: optIn })
      .eq("user_id", userId);
    return !error;
  } catch {
    return false;
  }
}
