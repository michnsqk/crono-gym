/**
 * smartGymService.ts — Phase 3 Smart Gym & Roles operations:
 *  - Live 15-minute station presence pings & anonymized occupancy snapshot
 *  - Smart class waitlist with FIFO promotion + OS Web Push notification
 *  - Collaborative gym playlist (BETA) with daily check-in gating & admin moderation
 */

import { equipmentMap } from "@/data/equipmentMap";
import { mxDateKey } from "@/services/attendanceAndClubService";
import { showLocalNotification } from "@/lib/pwa/notifications";
import { supabase } from "@lib/supabase";

export interface PresencePingInput {
  equipment_id: string;
  expires_at: string;
}

export interface StationOccupancyRow {
  equipmentId: string;
  stationName: string;
  activeCount: number;
}

export interface LiveGymOccupancySnapshot {
  attendanceToday: number;
  capacityLevel: "fluido" | "moderado" | "pico";
  activeStationsCount: number;
  activeStations: StationOccupancyRow[];
  updatedAt: string;
}

export interface WaitlistEntry {
  id: string;
  class_id: string;
  schedule_id?: string | null;
  booking_date: string;
  user_id: string;
  position: number;
  status: "waiting" | "promoted" | "expired";
}

export interface PlaylistTrackItem {
  id: string;
  title: string;
  artist: string;
  requested_by: string;
  status: "queued" | "playing" | "removed";
  vote_date: string;
  created_at: string;
  votesCount: number;
  userVoted: boolean;
}

const OCCUPANCY_CACHE_KEY = "cronos:live_occupancy_v1";
const PING_TTL_MS = 15 * 60 * 1000;

/**
 * Pure helper: filters active presence pings by 15-minute TTL and aggregates
 * anonymous active counts per `equipment_id` (zero athlete PII).
 */
export function filterActivePresencePings(
  pings: readonly PresencePingInput[],
  nowMs: number = Date.now(),
): StationOccupancyRow[] {
  const counts = new Map<string, number>();

  for (const ping of pings) {
    const expMs = Date.parse(ping.expires_at);
    if (!Number.isFinite(expMs) || expMs <= nowMs) continue;
    const eqId = ping.equipment_id.trim().toUpperCase();
    if (!eqId) continue;
    counts.set(eqId, (counts.get(eqId) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([equipmentId, activeCount]) => ({
      equipmentId,
      stationName: equipmentMap[equipmentId]?.name ?? equipmentId,
      activeCount,
    }))
    .sort((a, b) => b.activeCount - a.activeCount || a.equipmentId.localeCompare(b.equipmentId));
}

/**
 * Pure helper: promotes the lowest-position waiting entry when a spot opens,
 * returning the promoted record and the updated queue with contiguous positions.
 */
export function promoteNextWaitlistEntry<T extends Pick<WaitlistEntry, "id" | "position" | "status">>(
  entries: readonly T[],
): { promoted: T | null; remaining: T[] } {
  const waiting = [...entries]
    .filter((e) => e.status === "waiting")
    .sort((a, b) => a.position - b.position);

  if (waiting.length === 0) {
    return { promoted: null, remaining: [...entries] };
  }

  const nextUp = { ...waiting[0], status: "promoted" as const };
  let cursor = 1;
  const remaining = entries.map((item) => {
    if (item.id === nextUp.id) return nextUp;
    if (item.status === "waiting") {
      const updated = { ...item, position: cursor };
      cursor += 1;
      return updated;
    }
    return item;
  });

  return { promoted: nextUp, remaining };
}

/**
 * Pure helper: checks whether an athlete is allowed to propose/vote on playlist tracks
 * (requires active today check-in in `gym_attendance` and 1 vote per track per day).
 */
export function canVoteOrProposeTrack(input: {
  hasCheckedInToday: boolean;
  existingVoteTrackIds: ReadonlySet<string>;
  trackId?: string;
}): { allowed: boolean; reason: string | null } {
  if (!input.hasCheckedInToday) {
    return {
      allowed: false,
      reason: "Haz check-in hoy en recepción para proponer y votar canciones.",
    };
  }
  if (input.trackId && input.existingVoteTrackIds.has(input.trackId)) {
    return {
      allowed: false,
      reason: "Ya votaste por esta canción hoy.",
    };
  }
  return { allowed: true, reason: null };
}

/**
 * Pure helper: orders collaborative playlist putting `playing` first, then `queued`
 * sorted by votes DESC + oldest first, filtering out `removed`.
 */
export function sortPlaylistTracksByVotes(
  tracks: readonly PlaylistTrackItem[],
): PlaylistTrackItem[] {
  return tracks
    .filter((t) => t.status !== "removed")
    .slice()
    .sort((a, b) => {
      if (a.status === "playing" && b.status !== "playing") return -1;
      if (b.status === "playing" && a.status !== "playing") return 1;
      if (b.votesCount !== a.votesCount) return b.votesCount - a.votesCount;
      return a.created_at.localeCompare(b.created_at);
    });
}

// --------------------------------------------------------------- Network & Offline-resilient calls

export async function emitStationPresencePing(
  userId: string | null,
  equipmentId: string,
): Promise<boolean> {
  if (!userId || !equipmentId) return false;
  if (typeof navigator !== "undefined" && !navigator.onLine) return false;

  const normalizedEq = equipmentId.trim().toUpperCase();
  const expiresAt = new Date(Date.now() + PING_TTL_MS).toISOString();

  try {
    await (supabase as any)
      .from("station_presence_pings")
      .delete()
      .eq("user_id", userId)
      .eq("equipment_id", normalizedEq);

    const { error } = await (supabase as any).from("station_presence_pings").insert({
      user_id: userId,
      equipment_id: normalizedEq,
      expires_at: expiresAt,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function getLiveGymOccupancySnapshot(): Promise<LiveGymOccupancySnapshot> {
  const fallback: LiveGymOccupancySnapshot = {
    attendanceToday: 0,
    capacityLevel: "fluido",
    activeStationsCount: 0,
    activeStations: [],
    updatedAt: new Date().toISOString(),
  };

  if (typeof navigator !== "undefined" && !navigator.onLine && typeof window !== "undefined") {
    try {
      const cached = window.localStorage.getItem(OCCUPANCY_CACHE_KEY);
      if (cached) return JSON.parse(cached) as LiveGymOccupancySnapshot;
    } catch {
      return fallback;
    }
    return fallback;
  }

  try {
    const today = mxDateKey();
    const [attRes, occRes] = await Promise.all([
      supabase
        .from("gym_attendance")
        .select("id", { count: "exact", head: true })
        .eq("checked_in_on", today),
      (supabase as any).rpc("get_live_station_occupancy"),
    ]);

    const attendanceToday = typeof attRes.count === "number" ? attRes.count : 0;
    const rawStations = Array.isArray(occRes.data)
      ? (occRes.data as Array<{ equipment_id: string; active_count: number }>)
      : [];

    const activeStations: StationOccupancyRow[] = rawStations
      .filter((r) => r.active_count > 0)
      .map((r) => ({
        equipmentId: r.equipment_id,
        stationName: equipmentMap[r.equipment_id]?.name ?? r.equipment_id,
        activeCount: Number(r.active_count),
      }));

    const activeStationsCount = activeStations.reduce((sum, s) => sum + s.activeCount, 0);
    const loadSignal = Math.max(attendanceToday, activeStationsCount * 2);
    const capacityLevel: LiveGymOccupancySnapshot["capacityLevel"] =
      loadSignal >= 35 ? "pico" : loadSignal >= 15 ? "moderado" : "fluido";

    const snapshot: LiveGymOccupancySnapshot = {
      attendanceToday,
      capacityLevel,
      activeStationsCount,
      activeStations,
      updatedAt: new Date().toISOString(),
    };

    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(OCCUPANCY_CACHE_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignore storage quota failure.
      }
    }
    return snapshot;
  } catch {
    if (typeof window !== "undefined") {
      try {
        const cached = window.localStorage.getItem(OCCUPANCY_CACHE_KEY);
        if (cached) return JSON.parse(cached) as LiveGymOccupancySnapshot;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

export async function listClassWaitlistForUser(
  userId: string,
  bookingDate = mxDateKey(),
): Promise<WaitlistEntry[]> {
  try {
    const { data, error } = await (supabase as any)
      .from("class_waitlist")
      .select("*")
      .eq("user_id", userId)
      .eq("booking_date", bookingDate)
      .in("status", ["waiting", "promoted"]);
    return !error && Array.isArray(data) ? (data as WaitlistEntry[]) : [];
  } catch {
    return [];
  }
}

export async function joinClassWaitlist(input: {
  classId: string;
  scheduleId?: string | null;
  bookingDate?: string;
  userId: string;
}): Promise<{ ok: boolean; position?: number; error?: string }> {
  const dateKey = input.bookingDate ?? mxDateKey();
  try {
    const { data: existingRows } = await (supabase as any)
      .from("class_waitlist")
      .select("position, status")
      .eq("class_id", input.classId)
      .eq("booking_date", dateKey)
      .eq("status", "waiting")
      .order("position", { ascending: false })
      .limit(1);

    const nextPos =
      Array.isArray(existingRows) && existingRows.length > 0
        ? Number(existingRows[0].position) + 1
        : 1;

    const { error } = await (supabase as any).from("class_waitlist").upsert(
      {
        class_id: input.classId,
        schedule_id: input.scheduleId ?? null,
        booking_date: dateKey,
        user_id: input.userId,
        position: nextPos,
        status: "waiting",
      },
      { onConflict: "class_id,booking_date,user_id" },
    );

    if (error) return { ok: false, error: error.message };
    return { ok: true, position: nextPos };
  } catch {
    return { ok: false, error: "Sin conexión para unirte a la lista de espera." };
  }
}

export async function leaveClassWaitlist(waitlistId: string): Promise<boolean> {
  try {
    const { error } = await (supabase as any)
      .from("class_waitlist")
      .delete()
      .eq("id", waitlistId);
    return !error;
  } catch {
    return false;
  }
}

export async function promoteNextOnClassCancel(input: {
  classId: string;
  className: string;
  bookingDate?: string;
}): Promise<WaitlistEntry | null> {
  const dateKey = input.bookingDate ?? mxDateKey();
  try {
    const { data } = await (supabase as any)
      .from("class_waitlist")
      .select("*")
      .eq("class_id", input.classId)
      .eq("booking_date", dateKey)
      .eq("status", "waiting")
      .order("position", { ascending: true });

    const list = Array.isArray(data) ? (data as WaitlistEntry[]) : [];
    const { promoted } = promoteNextWaitlistEntry(list);
    if (!promoted) return null;

    await (supabase as any)
      .from("class_waitlist")
      .update({ status: "promoted" })
      .eq("id", promoted.id);

    void showLocalNotification("¡Cupo liberado en clase!", {
      body: `Se liberó lugar en ${input.className}. Lugar asignado a lista de espera #${promoted.position}.`,
      tag: `cronos-waitlist-${input.classId}`,
      url: "/inicio",
    });

    return promoted;
  } catch {
    return null;
  }
}

export async function checkUserAttendanceToday(userId: string): Promise<boolean> {
  if (!userId) return false;
  try {
    const today = mxDateKey();
    const { data, error } = await supabase
      .from("gym_attendance")
      .select("id")
      .eq("user_id", userId)
      .eq("checked_in_on", today)
      .maybeSingle();
    return !error && Boolean(data?.id);
  } catch {
    return false;
  }
}

export async function listTodayPlaylist(userId: string | null): Promise<PlaylistTrackItem[]> {
  try {
    const today = mxDateKey();
    const [tracksRes, votesRes] = await Promise.all([
      (supabase as any)
        .from("gym_playlist_tracks")
        .select("*")
        .eq("vote_date", today)
        .neq("status", "removed"),
      (supabase as any)
        .from("gym_playlist_votes")
        .select("track_id, user_id")
        .eq("vote_date", today),
    ]);

    const tracks = Array.isArray(tracksRes.data) ? tracksRes.data : [];
    const votes = Array.isArray(votesRes.data)
      ? (votesRes.data as Array<{ track_id: string; user_id: string }>)
      : [];

    const voteCounts = new Map<string, number>();
    const userVotedIds = new Set<string>();
    for (const v of votes) {
      voteCounts.set(v.track_id, (voteCounts.get(v.track_id) ?? 0) + 1);
      if (userId && v.user_id === userId) {
        userVotedIds.add(v.track_id);
      }
    }

    const mapped: PlaylistTrackItem[] = tracks.map((t: any) => ({
      id: t.id,
      title: t.title,
      artist: t.artist ?? "",
      requested_by: t.requested_by,
      status: t.status,
      vote_date: t.vote_date,
      created_at: t.created_at,
      votesCount: voteCounts.get(t.id) ?? 0,
      userVoted: userVotedIds.has(t.id),
    }));

    return sortPlaylistTracksByVotes(mapped);
  } catch {
    return [];
  }
}

export async function proposePlaylistTrack(input: {
  userId: string;
  title: string;
  artist: string;
}): Promise<{ ok: boolean; error?: string }> {
  const title = input.title.trim();
  const artist = input.artist.trim();
  if (!title) return { ok: false, error: "Escribe el nombre de la canción." };

  try {
    const today = mxDateKey();
    const { data, error } = await (supabase as any)
      .from("gym_playlist_tracks")
      .insert({
        title,
        artist,
        requested_by: input.userId,
        status: "queued",
        vote_date: today,
      })
      .select("id")
      .single();

    if (error) return { ok: false, error: error.message };

    if (data?.id) {
      await (supabase as any).from("gym_playlist_votes").insert({
        track_id: data.id,
        user_id: input.userId,
        vote_date: today,
      });
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Requiere check-in activo de hoy y conexión." };
  }
}

export async function votePlaylistTrack(input: {
  userId: string;
  trackId: string;
}): Promise<boolean> {
  try {
    const today = mxDateKey();
    const { error } = await (supabase as any).from("gym_playlist_votes").insert({
      track_id: input.trackId,
      user_id: input.userId,
      vote_date: today,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function moderatePlaylistTrack(input: {
  trackId: string;
  status: "queued" | "playing" | "removed";
}): Promise<boolean> {
  try {
    const today = mxDateKey();
    if (input.status === "playing") {
      await (supabase as any)
        .from("gym_playlist_tracks")
        .update({ status: "queued" })
        .eq("vote_date", today)
        .eq("status", "playing");
    }

    const { error } = await (supabase as any)
      .from("gym_playlist_tracks")
      .update({ status: input.status })
      .eq("id", input.trackId);
    return !error;
  } catch {
    return false;
  }
}
