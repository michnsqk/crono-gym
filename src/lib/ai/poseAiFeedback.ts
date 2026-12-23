/**
 * poseAiFeedback.ts — Connects on-device 3D Pose AI telemetry with Cronos OpenRouter Coach.
 *
 * Privacy-first architecture:
 * - Zero video frames, zero images, and zero raw landmarks leave the device.
 * - Only compact aggregated biomechanical metrics (reps, peak ROM angle, tempo,
 *   L/R symmetry, torso inclination, and detected faults) are sent to the existing
 *   `coach-assistant` Edge Function (OpenRouter).
 * - Strictly capped below `MAX_USER_MESSAGE_CHARS` (500) so the backend never rejects it.
 */

import { askCoach } from "./coachAssistant";
import { BIOMECH_SPECS, type BiomechJudgeState } from "./poseBiomechanics";
import { MAX_USER_MESSAGE_CHARS, type AssistantContext } from "./types";

const MAX_POSE_PROMPT_CHARS = MAX_USER_MESSAGE_CHARS - 20; // 480-char safe ceiling

export interface PoseTelemetrySummaryInput {
  exerciseName: string;
  judge: BiomechJudgeState;
}

/**
 * Builds a concise biomechanical telemetry prompt (<= 480 chars) for OpenRouter coaching.
 */
export function buildPoseTelemetryPrompt({
  exerciseName,
  judge,
}: PoseTelemetrySummaryInput): string {
  const spec = BIOMECH_SPECS[judge.mode];
  const recent = judge.repHistory.slice(-6);
  const cleanName = (exerciseName || spec.label).trim().slice(0, 48);

  const peakAngles = recent.map((r) => `${r.peakAngleDeg}°`).join(",");
  const avgDurationSec =
    recent.length > 0
      ? (recent.reduce((s, r) => s + r.durationMs, 0) / recent.length / 1000).toFixed(1)
      : null;
  const avgEccSec =
    recent.length > 0
      ? (recent.reduce((s, r) => s + r.eccentricMs, 0) / recent.length / 1000).toFixed(1)
      : null;

  const missedReasons = Array.from(
    new Set(
      recent
        .filter((r) => r.kind === "missed")
        .map((r) => r.reason.replace(/^No contó\s*·\s*/i, "").slice(0, 42)),
    ),
  ).slice(0, 2);

  const parts: string[] = [
    `Analiza mi serie con Pose AI (${judge.using3D ? "3D" : "2D"}) en ${cleanName} [${spec.mode}].`,
    `Reps válidas: ${judge.validReps}, no contaron: ${judge.missedReps}, meta ROM: ${spec.validTargetDeg}°.`,
  ];

  if (peakAngles) {
    parts.push(`Picos: ${peakAngles}.`);
  }
  if (judge.avgTechniqueScore != null) {
    parts.push(`Calidad: ${judge.avgTechniqueScore}%.`);
  }
  if (judge.symmetryPct != null) {
    parts.push(`Simetría L/R: ${judge.symmetryPct}%.`);
  }
  if (judge.torsoTiltDeg != null) {
    parts.push(`Torso: ${judge.torsoTiltDeg}°.`);
  }
  if (avgDurationSec && avgEccSec) {
    parts.push(`Tempo prom: ${avgDurationSec}s (exc ${avgEccSec}s).`);
  }
  if (missedReasons.length > 0) {
    parts.push(`Fallas: ${missedReasons.join("; ")}.`);
  } else if (judge.activeFault) {
    parts.push(`Aviso: ${judge.activeFault.slice(0, 45)}.`);
  }

  parts.push("Dame 2 correcciones prácticas y 1 clave biomecánica breve.");

  const joined = parts.join(" ");
  if (joined.length <= MAX_POSE_PROMPT_CHARS) return joined;
  return `${joined.slice(0, MAX_POSE_PROMPT_CHARS - 1).trimEnd()}…`;
}

const MINIMAL_POSE_CONTEXT: AssistantContext = {
  currentGoal: "volume",
  experienceLevel: "intermediate",
  recentPRs: [],
  weeklyVolume: {},
  availablePlates: [1.25, 2.5, 5, 10, 15, 20],
  barWeightKg: 20,
};

/**
 * Streams real biomechanical coaching from Cronos OpenRouter backend using aggregated Pose AI telemetry.
 */
export async function requestPoseAiCoaching(
  input: PoseTelemetrySummaryInput,
  onChunk: (partial: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const prompt = buildPoseTelemetryPrompt(input);
  let accumulated = "";

  const res = await askCoach(
    {
      userMessage: prompt,
      context: MINIMAL_POSE_CONTEXT,
      conversationHistory: [],
    },
    (chunk) => {
      accumulated += chunk;
      onChunk(accumulated);
    },
    signal,
  );

  return res.message.trim() || accumulated.trim();
}
