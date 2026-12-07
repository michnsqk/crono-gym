/**
 * techniqueReviewService.ts — Flujo asíncrono athlete → coach para revisión
 * de técnica por video + feedback de texto o nota de voz (`technique-reviews`).
 * Offline/fail-silent: guarda metadatos locales si Supabase Storage o DB fallan.
 */

import { supabase } from "@lib/supabase";
import type { Database } from "@/types/supabase";

export type TechniqueReviewStatus = "pending" | "reviewed";

export interface TechniqueVideoReview {
  id: string;
  athleteId: string;
  coachId: string | null;
  exerciseId: string;
  exerciseName: string;
  videoPath: string;
  weightKg: number | null;
  reps: number | null;
  coachAudioPath: string | null;
  coachFeedback: string | null;
  status: TechniqueReviewStatus;
  createdAt: string;
  athleteName?: string;
}

export interface SubmitTechniqueReviewInput {
  athleteId: string;
  exerciseId: string;
  exerciseName: string;
  videoBlob: Blob;
  weightKg?: number | null;
  reps?: number | null;
  coachId?: string | null;
}

export interface CoachReviewReplyInput {
  reviewId: string;
  coachId: string;
  feedback?: string;
  audioBlob?: Blob | null;
}

const BUCKET = "technique-reviews";
const LOCAL_REVIEWS_KEY = "cronos_technique_reviews_cache_v1";

function safeUuid(val: string | null | undefined): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(trimmed)
    ? trimmed
    : null;
}

function readLocalReviews(): TechniqueVideoReview[] {
  try {
    const raw = localStorage.getItem(LOCAL_REVIEWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TechniqueVideoReview[]) : [];
  } catch {
    return [];
  }
}

function writeLocalReviews(rows: TechniqueVideoReview[]): void {
  try {
    localStorage.setItem(LOCAL_REVIEWS_KEY, JSON.stringify(rows.slice(0, 40)));
  } catch {
    // Ignore storage quota errors.
  }
}

function mapReviewRow(r: Record<string, unknown>): TechniqueVideoReview {
  return {
    id: String(r.id ?? ""),
    athleteId: String(r.athlete_id ?? ""),
    coachId: typeof r.coach_id === "string" ? r.coach_id : null,
    exerciseId: String(r.exercise_id ?? ""),
    exerciseName: String(r.exercise_name ?? "Ejercicio"),
    videoPath: String(r.video_path ?? ""),
    weightKg: typeof r.weight_kg === "number" ? r.weight_kg : r.weight_kg ? Number(r.weight_kg) : null,
    reps: typeof r.reps === "number" ? r.reps : r.reps ? Number(r.reps) : null,
    coachAudioPath: typeof r.coach_audio_path === "string" ? r.coach_audio_path : null,
    coachFeedback: typeof r.coach_feedback === "string" ? r.coach_feedback : null,
    status: r.status === "reviewed" ? "reviewed" : "pending",
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

export async function submitTechniqueVideoReview(
  input: SubmitTechniqueReviewInput,
): Promise<{ ok: boolean; review?: TechniqueVideoReview; offline?: boolean; error?: string }> {
  const validAthlete = safeUuid(input.athleteId);
  const ext = input.videoBlob.type.includes("mp4") ? "mp4" : "webm";
  const filePath = `${validAthlete ?? input.athleteId}/${Date.now()}.${ext}`;

  const fallbackReview: TechniqueVideoReview = {
    id: `tr-${Date.now()}`,
    athleteId: input.athleteId,
    coachId: input.coachId ?? null,
    exerciseId: input.exerciseId || "custom",
    exerciseName: input.exerciseName,
    videoPath: filePath,
    weightKg: input.weightKg ?? null,
    reps: input.reps ?? null,
    coachAudioPath: null,
    coachFeedback: null,
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  if (!validAthlete || (typeof navigator !== "undefined" && navigator.onLine === false)) {
    writeLocalReviews([fallbackReview, ...readLocalReviews()]);
    return { ok: true, review: fallbackReview, offline: true };
  }

  try {
    const uploadRes = await supabase.storage.from(BUCKET).upload(filePath, input.videoBlob, {
      contentType: input.videoBlob.type || "video/webm",
      upsert: false,
    });
    if (uploadRes.error) {
      writeLocalReviews([fallbackReview, ...readLocalReviews()]);
      return {
        ok: true,
        review: fallbackReview,
        offline: true,
        error: uploadRes.error.message,
      };
    }

    const { data, error } = await supabase
      .from("technique_video_reviews")
      .insert({
        athlete_id: validAthlete,
        coach_id: safeUuid(input.coachId),
        exercise_id: input.exerciseId || "custom",
        exercise_name: input.exerciseName,
        video_path: filePath,
        weight_kg: input.weightKg ?? null,
        reps: input.reps ?? null,
        status: "pending",
      })
      .select("*")
      .single();

    if (error || !data) {
      writeLocalReviews([fallbackReview, ...readLocalReviews()]);
      return { ok: true, review: fallbackReview, offline: true, error: error?.message };
    }

    const mapped = mapReviewRow(data as Record<string, unknown>);
    writeLocalReviews([mapped, ...readLocalReviews().filter((r) => r.id !== mapped.id)]);
    return { ok: true, review: mapped };
  } catch {
    writeLocalReviews([fallbackReview, ...readLocalReviews()]);
    return { ok: true, review: fallbackReview, offline: true };
  }
}

export async function listTechniqueReviewsForCoach(): Promise<TechniqueVideoReview[]> {
  try {
    const { data, error } = await supabase
      .from("technique_video_reviews")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30);

    if (!error && Array.isArray(data)) {
      const mapped = data.map((row) => mapReviewRow(row as Record<string, unknown>));
      writeLocalReviews(mapped);
      return mapped;
    }
  } catch {
    // Fallback to cached reviews when offline.
  }
  return readLocalReviews();
}

export async function listTechniqueReviewsForAthlete(
  athleteId: string,
): Promise<TechniqueVideoReview[]> {
  const validAthlete = safeUuid(athleteId);
  if (!validAthlete) {
    return readLocalReviews().filter((r) => r.athleteId === athleteId);
  }
  try {
    const { data, error } = await supabase
      .from("technique_video_reviews")
      .select("*")
      .eq("athlete_id", validAthlete)
      .order("created_at", { ascending: false })
      .limit(20);
    if (!error && Array.isArray(data)) {
      return data.map((row) => mapReviewRow(row as Record<string, unknown>));
    }
  } catch {
    // Fallback local
  }
  return readLocalReviews().filter((r) => r.athleteId === athleteId);
}

export async function createSignedTechniqueMediaUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  try {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
    if (!error && data?.signedUrl) return data.signedUrl;
  } catch {
    // Fail-silent offline or missing storage policy.
  }
  return null;
}

export async function replyTechniqueReview(
  input: CoachReviewReplyInput,
): Promise<{ ok: boolean; error?: string }> {
  const validCoach = safeUuid(input.coachId);
  const validReview = safeUuid(input.reviewId);
  let audioPath: string | null = null;

  try {
    if (input.audioBlob && validCoach) {
      const candidatePath = `${validCoach}/audio-${input.reviewId}-${Date.now()}.webm`;
      const up = await supabase.storage.from(BUCKET).upload(candidatePath, input.audioBlob, {
        contentType: input.audioBlob.type || "audio/webm",
        upsert: true,
      });
      if (!up.error) {
        audioPath = candidatePath;
      }
    }

    if (validReview) {
      const patch: Database["public"]["Tables"]["technique_video_reviews"]["Update"] = {
        status: "reviewed",
        coach_feedback: input.feedback?.trim() || null,
      };
      if (validCoach) patch.coach_id = validCoach;
      if (audioPath) patch.coach_audio_path = audioPath;

      const { error } = await supabase
        .from("technique_video_reviews")
        .update(patch)
        .eq("id", validReview);
      if (error) return { ok: false, error: error.message };
    }

    const cached = readLocalReviews().map((r) =>
      r.id === input.reviewId
        ? {
            ...r,
            status: "reviewed" as const,
            coachId: input.coachId,
            coachFeedback: input.feedback?.trim() || r.coachFeedback,
            coachAudioPath: audioPath ?? r.coachAudioPath,
          }
        : r,
    );
    writeLocalReviews(cached);
    return { ok: true };
  } catch {
    return { ok: false, error: "No se pudo guardar la revisión" };
  }
}
