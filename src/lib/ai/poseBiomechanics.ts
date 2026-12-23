/**
 * poseBiomechanics.ts — Real-time 3D/2D biomechanical rep judge ("Cuenta / No cuenta") v2.
 *
 * Pure TypeScript state machine operating on MediaPipe 33-landmark NormalizedLandmarks
 * AND optional 3D metric `worldLandmarks` (perspective-invariant joint angles at 30°-45° camera angles).
 *
 * Features:
 * - 10 complete gym exercise families with auto-mapping from MovementPattern + ES/EN names
 * - True 3D angle calculation (`angleBetween3DDeg`) with graceful 2D fallback
 * - Adaptive framing coach (`framingStatus`) & forgiving non-trapping auto-calibration
 * - Real-time bilateral symmetry (L/R° & symmetryPct), torso inclination, eccentric/concentric tempo
 * - Rep history log with technique quality score (0-100%) and explicit "No contó · ..." reason
 */

import type { MovementPattern } from "@/lib/catalog/types";

export interface PoseLandmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export type BiomechExerciseMode =
  | "squat"
  | "front_squat"
  | "lunge"
  | "hinge"
  | "hip_thrust"
  | "leg_extension"
  | "leg_curl"
  | "calf_raise"
  | "push"
  | "incline_push"
  | "dips"
  | "overhead_press"
  | "pulldown"
  | "row"
  | "curl"
  | "triceps_extension"
  | "lateral_raise"
  | "crunch";

export type JudgeStrictness = "guided" | "strict";

export type BiomechPhase =
  | "calibrating"
  | "idle_start"
  | "in_attempt"
  | "target_reached"
  | "tracking_lost";

export type RepVerdictKind = "valid" | "missed";

export type FramingStatus = "optimal" | "too_close" | "cut_off" | "no_person";

export interface RepVerdict {
  kind: RepVerdictKind;
  reason: string;
  peakAngleDeg: number;
  timestampMs: number;
  durationMs?: number;
  eccentricMs?: number;
  concentricMs?: number;
  qualityScore?: number;
}

export interface RepRecord {
  index: number;
  kind: RepVerdictKind;
  peakAngleDeg: number;
  durationMs: number;
  eccentricMs: number;
  concentricMs: number;
  qualityScore: number;
  reason: string;
  timestampMs: number;
}

export interface JointTriplet {
  a: number;
  b: number;
  c: number;
  side: "left" | "right";
}

export interface BiomechModeSpec {
  mode: BiomechExerciseMode;
  label: string;
  cameraHint: string;
  /** "lower" means target is reached when angle <= validTargetDeg (e.g. squat/curl). "higher" means angle >= validTargetDeg (e.g. overhead press). */
  direction: "lower" | "higher";
  /** Angle at rest / lock-out start & finish. */
  finishDeg: number;
  /** Angle threshold that begins an intentional rep attempt. */
  enterAttemptDeg: number;
  /** Target ROM angle required for the repetition to count. */
  validTargetDeg: number;
  leftTriplet: [number, number, number];
  rightTriplet: [number, number, number];
  /** Landmark index used for the live trajectory trail (e.g. hip for squat, wrist for press/curl). */
  trailLandmarkLeft: number;
  trailLandmarkRight: number;
  /** Whether to show vertical torso plumb-line reference vector. */
  showTorsoPlumb: boolean;
  missedShortLabel: (peakDeg: number, targetDeg: number) => string;
}

/** MediaPipe Pose landmark indices (BlazePose 33). */
export const POSE_IDX = {
  NOSE: 0,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_INDEX: 19,
  RIGHT_INDEX: 20,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
} as const;

export const BIOMECH_SPECS: Record<BiomechExerciseMode, BiomechModeSpec> = {
  squat: {
    mode: "squat",
    label: "Sentadilla / Prensa / Hack",
    cameraHint: "Coloca la cámara de perfil o a 45°",
    direction: "lower",
    finishDeg: 155,
    enterAttemptDeg: 132,
    validTargetDeg: 95,
    leftTriplet: [POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE, POSE_IDX.LEFT_ANKLE],
    rightTriplet: [POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE, POSE_IDX.RIGHT_ANKLE],
    trailLandmarkLeft: POSE_IDX.LEFT_HIP,
    trailLandmarkRight: POSE_IDX.RIGHT_HIP,
    showTorsoPlumb: true,
    missedShortLabel: (peak, target) => `No contó · baja más la cadera (${peak}° > ${target}°)`,
  },
  front_squat: {
    mode: "front_squat",
    label: "Sentadilla Frontal / Goblet",
    cameraHint: "Coloca la cámara de perfil o a 45°",
    direction: "lower",
    finishDeg: 155,
    enterAttemptDeg: 132,
    validTargetDeg: 92,
    leftTriplet: [POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE, POSE_IDX.LEFT_ANKLE],
    rightTriplet: [POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE, POSE_IDX.RIGHT_ANKLE],
    trailLandmarkLeft: POSE_IDX.LEFT_HIP,
    trailLandmarkRight: POSE_IDX.RIGHT_HIP,
    showTorsoPlumb: true,
    missedShortLabel: (peak, target) => `No contó · baja más profundo con pecho alto (${peak}° > ${target}°)`,
  },
  lunge: {
    mode: "lunge",
    label: "Zancadas / Búlgara",
    cameraHint: "Coloca la cámara de perfil",
    direction: "lower",
    finishDeg: 152,
    enterAttemptDeg: 130,
    validTargetDeg: 96,
    leftTriplet: [POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE, POSE_IDX.LEFT_ANKLE],
    rightTriplet: [POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE, POSE_IDX.RIGHT_ANKLE],
    trailLandmarkLeft: POSE_IDX.LEFT_HIP,
    trailLandmarkRight: POSE_IDX.RIGHT_HIP,
    showTorsoPlumb: true,
    missedShortLabel: (peak, target) => `No contó · baja más la rodilla trasera (${peak}° > ${target}°)`,
  },
  hinge: {
    mode: "hinge",
    label: "Peso Muerto / RDL / Buenos Días",
    cameraHint: "Coloca la cámara de perfil",
    direction: "lower",
    finishDeg: 160,
    enterAttemptDeg: 138,
    validTargetDeg: 108,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE],
    trailLandmarkLeft: POSE_IDX.LEFT_HIP,
    trailLandmarkRight: POSE_IDX.RIGHT_HIP,
    showTorsoPlumb: true,
    missedShortLabel: (peak, target) => `No contó · lleva la cadera más atrás (${peak}° > ${target}°)`,
  },
  hip_thrust: {
    mode: "hip_thrust",
    label: "Hip Thrust / Puente de Glúteo",
    cameraHint: "Coloca la cámara de perfil al banco",
    direction: "higher",
    finishDeg: 112,
    enterAttemptDeg: 132,
    validTargetDeg: 168,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE],
    trailLandmarkLeft: POSE_IDX.LEFT_HIP,
    trailLandmarkRight: POSE_IDX.RIGHT_HIP,
    showTorsoPlumb: false,
    missedShortLabel: (peak, target) => `No contó · extiende completa la cadera arriba (${peak}° < ${target}°)`,
  },
  leg_extension: {
    mode: "leg_extension",
    label: "Extensión de Cuádriceps (Máquina)",
    cameraHint: "Coloca la cámara de perfil a la máquina",
    direction: "higher",
    finishDeg: 92,
    enterAttemptDeg: 115,
    validTargetDeg: 162,
    leftTriplet: [POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE, POSE_IDX.LEFT_ANKLE],
    rightTriplet: [POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE, POSE_IDX.RIGHT_ANKLE],
    trailLandmarkLeft: POSE_IDX.LEFT_ANKLE,
    trailLandmarkRight: POSE_IDX.RIGHT_ANKLE,
    showTorsoPlumb: false,
    missedShortLabel: (peak, target) => `No contó · extiende más la rodilla arriba (${peak}° < ${target}°)`,
  },
  leg_curl: {
    mode: "leg_curl",
    label: "Curl Femoral (Sentado / Acostado)",
    cameraHint: "Coloca la cámara de perfil a la máquina",
    direction: "lower",
    finishDeg: 158,
    enterAttemptDeg: 135,
    validTargetDeg: 78,
    leftTriplet: [POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE, POSE_IDX.LEFT_ANKLE],
    rightTriplet: [POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE, POSE_IDX.RIGHT_ANKLE],
    trailLandmarkLeft: POSE_IDX.LEFT_ANKLE,
    trailLandmarkRight: POSE_IDX.RIGHT_ANKLE,
    showTorsoPlumb: false,
    missedShortLabel: (peak, target) => `No contó · flexiona más los isquios (${peak}° > ${target}°)`,
  },
  calf_raise: {
    mode: "calf_raise",
    label: "Elevación de Talones / Gemelos",
    cameraHint: "Coloca la cámara de perfil enfocando tobillos",
    direction: "higher",
    finishDeg: 102,
    enterAttemptDeg: 114,
    validTargetDeg: 128,
    leftTriplet: [POSE_IDX.LEFT_KNEE, POSE_IDX.LEFT_ANKLE, POSE_IDX.LEFT_FOOT_INDEX],
    rightTriplet: [POSE_IDX.RIGHT_KNEE, POSE_IDX.RIGHT_ANKLE, POSE_IDX.RIGHT_FOOT_INDEX],
    trailLandmarkLeft: POSE_IDX.LEFT_ANKLE,
    trailLandmarkRight: POSE_IDX.RIGHT_ANKLE,
    showTorsoPlumb: false,
    missedShortLabel: (peak, target) => `No contó · sube más los talones arriba (${peak}° < ${target}°)`,
  },
  push: {
    mode: "push",
    label: "Press Banca Plano / Lagartijas",
    cameraHint: "Coloca la cámara de perfil o a 45°",
    direction: "lower",
    finishDeg: 152,
    enterAttemptDeg: 130,
    validTargetDeg: 90,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
    trailLandmarkLeft: POSE_IDX.LEFT_WRIST,
    trailLandmarkRight: POSE_IDX.RIGHT_WRIST,
    showTorsoPlumb: false,
    missedShortLabel: (peak, target) => `No contó · baja más en excéntrica (${peak}° > ${target}°)`,
  },
  incline_push: {
    mode: "incline_push",
    label: "Press Inclinado (Barra / Mancuerna / Máquina)",
    cameraHint: "Coloca la cámara a 45° lateral",
    direction: "lower",
    finishDeg: 154,
    enterAttemptDeg: 132,
    validTargetDeg: 88,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
    trailLandmarkLeft: POSE_IDX.LEFT_WRIST,
    trailLandmarkRight: POSE_IDX.RIGHT_WRIST,
    showTorsoPlumb: false,
    missedShortLabel: (peak, target) => `No contó · baja controlado hasta el pecho alto (${peak}° > ${target}°)`,
  },
  dips: {
    mode: "dips",
    label: "Fondos en Paralelas / Máquina",
    cameraHint: "Coloca la cámara de perfil",
    direction: "lower",
    finishDeg: 156,
    enterAttemptDeg: 134,
    validTargetDeg: 90,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
    trailLandmarkLeft: POSE_IDX.LEFT_SHOULDER,
    trailLandmarkRight: POSE_IDX.RIGHT_SHOULDER,
    showTorsoPlumb: true,
    missedShortLabel: (peak, target) => `No contó · baja hasta codo a 90° (${peak}° > ${target}°)`,
  },
  overhead_press: {
    mode: "overhead_press",
    label: "Press Militar / Hombro",
    cameraHint: "Coloca la cámara frontal o a 45°",
    direction: "higher",
    finishDeg: 88,
    enterAttemptDeg: 112,
    validTargetDeg: 156,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
    trailLandmarkLeft: POSE_IDX.LEFT_WRIST,
    trailLandmarkRight: POSE_IDX.RIGHT_WRIST,
    showTorsoPlumb: true,
    missedShortLabel: (peak, target) => `No contó · extiende completo arriba (${peak}° < ${target}°)`,
  },
  pulldown: {
    mode: "pulldown",
    label: "Jalón al Pecho / Dominadas",
    cameraHint: "Coloca la cámara frontal o trasera a 45°",
    direction: "lower",
    finishDeg: 150,
    enterAttemptDeg: 124,
    validTargetDeg: 78,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
    trailLandmarkLeft: POSE_IDX.LEFT_ELBOW,
    trailLandmarkRight: POSE_IDX.RIGHT_ELBOW,
    showTorsoPlumb: true,
    missedShortLabel: (peak, target) => `No contó · baja más los codos (${peak}° > ${target}°)`,
  },
  row: {
    mode: "row",
    label: "Remo con Barra / Polea / Mancuerna",
    cameraHint: "Coloca la cámara de perfil o a 45°",
    direction: "lower",
    finishDeg: 148,
    enterAttemptDeg: 124,
    validTargetDeg: 82,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
    trailLandmarkLeft: POSE_IDX.LEFT_ELBOW,
    trailLandmarkRight: POSE_IDX.RIGHT_ELBOW,
    showTorsoPlumb: true,
    missedShortLabel: (peak, target) => `No contó · lleva el codo más atrás (${peak}° > ${target}°)`,
  },
  curl: {
    mode: "curl",
    label: "Curl de Bíceps",
    cameraHint: "Coloca la cámara de perfil o a 45°",
    direction: "lower",
    finishDeg: 146,
    enterAttemptDeg: 120,
    validTargetDeg: 58,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
    trailLandmarkLeft: POSE_IDX.LEFT_WRIST,
    trailLandmarkRight: POSE_IDX.RIGHT_WRIST,
    showTorsoPlumb: true,
    missedShortLabel: (peak, target) => `No contó · falta contracción arriba (${peak}° > ${target}°)`,
  },
  triceps_extension: {
    mode: "triceps_extension",
    label: "Extensión de Tríceps",
    cameraHint: "Coloca la cámara de perfil",
    direction: "higher",
    finishDeg: 86,
    enterAttemptDeg: 110,
    validTargetDeg: 154,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
    trailLandmarkLeft: POSE_IDX.LEFT_WRIST,
    trailLandmarkRight: POSE_IDX.RIGHT_WRIST,
    showTorsoPlumb: false,
    missedShortLabel: (peak, target) => `No contó · extiende el codo al final (${peak}° < ${target}°)`,
  },
  lateral_raise: {
    mode: "lateral_raise",
    label: "Elevaciones Laterales / Hombro",
    cameraHint: "Coloca la cámara de frente",
    direction: "higher",
    finishDeg: 28,
    enterAttemptDeg: 45,
    validTargetDeg: 78,
    leftTriplet: [POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW],
    rightTriplet: [POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW],
    trailLandmarkLeft: POSE_IDX.LEFT_WRIST,
    trailLandmarkRight: POSE_IDX.RIGHT_WRIST,
    showTorsoPlumb: true,
    missedShortLabel: (peak, target) => `No contó · eleva hasta paralelo al hombro (${peak}° < ${target}°)`,
  },
  crunch: {
    mode: "crunch",
    label: "Crunch Abdominal / Polea Alta",
    cameraHint: "Coloca la cámara de perfil",
    direction: "lower",
    finishDeg: 138,
    enterAttemptDeg: 120,
    validTargetDeg: 88,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE],
    trailLandmarkLeft: POSE_IDX.LEFT_SHOULDER,
    trailLandmarkRight: POSE_IDX.RIGHT_SHOULDER,
    showTorsoPlumb: true,
    missedShortLabel: (peak, target) => `No contó · flexiona más el tronco al contraer (${peak}° > ${target}°)`,
  },
};

export const BIOMECH_MODE_OPTIONS: { value: BiomechExerciseMode; label: string }[] = [
  { value: "squat", label: BIOMECH_SPECS.squat.label },
  { value: "front_squat", label: BIOMECH_SPECS.front_squat.label },
  { value: "lunge", label: BIOMECH_SPECS.lunge.label },
  { value: "hinge", label: BIOMECH_SPECS.hinge.label },
  { value: "hip_thrust", label: BIOMECH_SPECS.hip_thrust.label },
  { value: "leg_extension", label: BIOMECH_SPECS.leg_extension.label },
  { value: "leg_curl", label: BIOMECH_SPECS.leg_curl.label },
  { value: "calf_raise", label: BIOMECH_SPECS.calf_raise.label },
  { value: "push", label: BIOMECH_SPECS.push.label },
  { value: "incline_push", label: BIOMECH_SPECS.incline_push.label },
  { value: "dips", label: BIOMECH_SPECS.dips.label },
  { value: "overhead_press", label: BIOMECH_SPECS.overhead_press.label },
  { value: "pulldown", label: BIOMECH_SPECS.pulldown.label },
  { value: "row", label: BIOMECH_SPECS.row.label },
  { value: "curl", label: BIOMECH_SPECS.curl.label },
  { value: "triceps_extension", label: BIOMECH_SPECS.triceps_extension.label },
  { value: "lateral_raise", label: BIOMECH_SPECS.lateral_raise.label },
  { value: "crunch", label: BIOMECH_SPECS.crunch.label },
];

export function resolveBiomechMode(
  movementPattern?: MovementPattern | string | null,
  exerciseName?: string | null,
): BiomechExerciseMode {
  const name = (exerciseName ?? "").toLowerCase();
  if (/(zancad|desplante|b[uú]lgar|bulgarian|split squat|lunge)/.test(name)) return "lunge";
  if (/(frontal|front squat|goblet)/.test(name)) return "front_squat";
  if (/(hip thrust|puente de gl[uú]teo|glute bridge|empuje de cadera)/.test(name)) {
    return "hip_thrust";
  }
  if (/(extensi[oó]n de cu[aá]dricep|extensi[oó]n de pierna|leg extension|sill[oó]n de cu[aá]dricep)/.test(name)) {
    return "leg_extension";
  }
  if (/(curl femoral|femoral.*acostado|femoral.*sentado|leg curl|isquio)/.test(name)) {
    return "leg_curl";
  }
  if (/(gemelo|pantorrilla|talones|calf|s[oó]leo)/.test(name)) return "calf_raise";
  if (/(elevaci[oó]n lateral|elevaciones laterales|lateral raise|vuelos|p[aá]jaro)/.test(name)) {
    return "lateral_raise";
  }
  if (/(tr[ií]cep|tricep|extensi[oó]n.*polea|press franc[eé]s|rompecr[aá]neos|copa|pushdown|kickback)/.test(name)) {
    return "triceps_extension";
  }
  if (/(curl|b[ií]cep|bicep|martillo|predicador)/.test(name)) return "curl";
  if (/(jal[oó]n|pulldown|dominad|pull[- ]?up|chin[- ]?up)/.test(name)) return "pulldown";
  if (/(remo|row|face pull|seal row)/.test(name)) return "row";
  if (/(militar|hombro|overhead|shoulder press|arnold)/.test(name)) return "overhead_press";
  if (/(fondos|dips?\b|paralelas)/.test(name)) return "dips";
  if (/(inclinado|incline)/.test(name) && /(press|pecho|banca|chest|mancuerna|barra|m[aá]quina)/.test(name)) {
    return "incline_push";
  }
  if (/(crunch|abdomen|abdominal|encogimiento|sit[- ]?up)/.test(name)) return "crunch";
  if (/(peso muerto|deadlift|rdl|rumano|buenos d[ií]as|good morning)/.test(name)) {
    return "hinge";
  }
  if (/(press|banca|bench|pecho|lagartija|flexi[oó]n|push[- ]?up)/.test(name)) {
    return "push";
  }

  const pattern = (movementPattern ?? "").toLowerCase();
  if (pattern === "squat") return "squat";
  if (pattern === "lunge" || pattern === "unilateral_leg") return "lunge";
  if (pattern === "horizontal_push") return "push";
  if (pattern === "vertical_push") return "overhead_press";
  if (pattern === "horizontal_pull") return "row";
  if (pattern === "vertical_pull") return "pulldown";
  if (pattern === "curl") return "curl";
  if (pattern === "extension") return "triceps_extension";
  if (pattern === "lateral_raise" || pattern === "abduction") return "lateral_raise";
  if (pattern === "hinge") return "hinge";
  if (pattern === "core" || pattern === "flexion") return "crunch";

  return "squat";
}

/** 2D angle at vertex b in normalized image space. */
export function angleBetweenDeg(a: PoseLandmark, b: PoseLandmark, c: PoseLandmark): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const dot = v1x * v2x + v1y * v2y;
  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 < 1e-6 || mag2 < 1e-6) return 180;
  const cos = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  return Math.round((Math.acos(cos) * 180) / Math.PI);
}

/**
 * True 3D angle at vertex b using metric worldLandmarks (x, y, z).
 * Perspective-invariant when the phone is placed at a 30°-45° diagonal angle.
 */
export function angleBetween3DDeg(a: PoseLandmark, b: PoseLandmark, c: PoseLandmark): number {
  const hasZ =
    typeof a.z === "number" &&
    typeof b.z === "number" &&
    typeof c.z === "number" &&
    Number.isFinite(a.z) &&
    Number.isFinite(b.z) &&
    Number.isFinite(c.z);
  if (!hasZ) return angleBetweenDeg(a, b, c);

  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v1z = (a.z ?? 0) - (b.z ?? 0);
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const v2z = (c.z ?? 0) - (b.z ?? 0);

  const dot = v1x * v2x + v1y * v2y + v1z * v2z;
  const mag1 = Math.hypot(v1x, v1y, v1z);
  const mag2 = Math.hypot(v2x, v2y, v2z);
  if (mag1 < 1e-6 || mag2 < 1e-6) return 180;
  const cos = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  return Math.round((Math.acos(cos) * 180) / Math.PI);
}

/** Measures angle of segment (from -> to) relative to vertical up axis (0° = straight up, 90° = horizontal). */
function verticalTiltDeg(lower: PoseLandmark, upper: PoseLandmark): number {
  const dx = upper.x - lower.x;
  const dy = lower.y - upper.y; // y increases downward in normalized image coords
  const mag = Math.hypot(dx, dy);
  if (mag < 1e-6) return 0;
  const cos = Math.max(-1, Math.min(1, dy / mag));
  return Math.round((Math.acos(cos) * 180) / Math.PI);
}

/** Evaluates whether the active joint triplet is cleanly framed inside the viewport. */
export function evaluateFraming(
  landmarks: readonly PoseLandmark[] | null,
  triplet: [number, number, number],
): { status: FramingStatus; hint: string | null } {
  if (!landmarks || landmarks.length < 29) {
    return { status: "no_person", hint: "Colócate frente a la cámara · cuerpo completo visible." };
  }
  const pts = triplet.map((idx) => landmarks[idx]).filter(Boolean);
  if (pts.length < 3) {
    return { status: "no_person", hint: "Articulaciones no detectadas." };
  }

  let cutOff = false;
  let minY = 1;
  let maxY = 0;
  for (const pt of pts) {
    if ((pt.visibility ?? 1) < 0.45) {
      cutOff = true;
    }
    if (pt.x < 0.02 || pt.x > 0.98 || pt.y < 0.02 || pt.y > 0.98) {
      cutOff = true;
    }
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  if (cutOff) {
    return { status: "cut_off", hint: "Aléjate un paso · articulación cerca del borde." };
  }
  if (maxY - minY > 0.88) {
    return { status: "too_close", hint: "Un paso atrás para capturar rango completo." };
  }
  return { status: "optimal", hint: null };
}

const MIN_VISIBILITY = 0.5;
const TRACKING_LOST_MS = 450;
const CALIBRATION_HOLD_MS = 300;
const TARGET_HOLD_MS = 75;
const MIN_REP_MS = 450;
const MAX_REP_MS = 12_000;
const MAX_REP_HISTORY = 12;

export interface BiomechJudgeState {
  mode: BiomechExerciseMode;
  strictness: JudgeStrictness;
  phase: BiomechPhase;
  validReps: number;
  missedReps: number;
  currentAngleDeg: number | null;
  leftAngleDeg: number | null;
  rightAngleDeg: number | null;
  symmetryPct: number | null;
  torsoTiltDeg: number | null;
  using3D: boolean;
  framingStatus: FramingStatus;
  romProgress: number; // 0..1 towards valid target
  activeSide: "left" | "right";
  lastSideSwitchMs: number;
  calibratedSinceMs: number | null;
  trackingLostSinceMs: number | null;
  attemptStartMs: number | null;
  targetReachedAtMs: number | null;
  targetHeldSinceMs: number | null;
  peakAngleDeg: number | null;
  activeFault: string | null;
  attemptHadFault: string | null;
  lastVerdict: RepVerdict | null;
  repHistory: RepRecord[];
  avgTechniqueScore: number | null;
  cue: string;
}

export function createBiomechJudgeState(
  mode: BiomechExerciseMode,
  strictness: JudgeStrictness = "guided",
): BiomechJudgeState {
  const spec = BIOMECH_SPECS[mode];
  return {
    mode,
    strictness,
    phase: "calibrating",
    validReps: 0,
    missedReps: 0,
    currentAngleDeg: null,
    leftAngleDeg: null,
    rightAngleDeg: null,
    symmetryPct: null,
    torsoTiltDeg: null,
    using3D: false,
    framingStatus: "no_person",
    romProgress: 0,
    activeSide: "left",
    lastSideSwitchMs: 0,
    calibratedSinceMs: null,
    trackingLostSinceMs: null,
    attemptStartMs: null,
    targetReachedAtMs: null,
    targetHeldSinceMs: null,
    peakAngleDeg: null,
    activeFault: null,
    attemptHadFault: null,
    lastVerdict: null,
    repHistory: [],
    avgTechniqueScore: null,
    cue: `${spec.cameraHint}. Colócate en posición inicial.`,
  };
}

function avgVisibility(landmarks: readonly PoseLandmark[], triplet: [number, number, number]): number {
  const [a, b, c] = triplet;
  const la = landmarks[a];
  const lb = landmarks[b];
  const lc = landmarks[c];
  if (!la || !lb || !lc) return 0;
  const va = la.visibility ?? 1;
  const vb = lb.visibility ?? 1;
  const vc = lc.visibility ?? 1;
  return (va + vb + vc) / 3;
}

export function selectActiveTriplet(
  landmarks: readonly PoseLandmark[],
  mode: BiomechExerciseMode,
  prevSide: "left" | "right",
  lastSwitchMs: number,
  nowMs: number,
): { triplet: JointTriplet; visibility: number; switched: boolean; leftVis: number; rightVis: number } {
  const spec = BIOMECH_SPECS[mode];
  const leftVis = avgVisibility(landmarks, spec.leftTriplet);
  const rightVis = avgVisibility(landmarks, spec.rightTriplet);

  let chosen: "left" | "right" = prevSide;
  let switched = false;
  const otherSide = prevSide === "left" ? "right" : "left";
  const prevVis = prevSide === "left" ? leftVis : rightVis;
  const otherVis = otherSide === "left" ? leftVis : rightVis;

  if (otherVis > prevVis + 0.12 && nowMs - lastSwitchMs >= 500) {
    chosen = otherSide;
    switched = true;
  } else if (prevVis < MIN_VISIBILITY && otherVis >= MIN_VISIBILITY) {
    chosen = otherSide;
    switched = true;
  }

  const indices = chosen === "left" ? spec.leftTriplet : spec.rightTriplet;
  return {
    triplet: { a: indices[0], b: indices[1], c: indices[2], side: chosen },
    visibility: chosen === "left" ? leftVis : rightVis,
    switched,
    leftVis,
    rightVis,
  };
}

function detectSecondaryFault(
  mode: BiomechExerciseMode,
  landmarks: readonly PoseLandmark[],
  side: "left" | "right",
  torsoTiltDeg: number | null,
  symmetryPct: number | null,
): string | null {
  const shoulder = landmarks[side === "left" ? POSE_IDX.LEFT_SHOULDER : POSE_IDX.RIGHT_SHOULDER];
  const elbow = landmarks[side === "left" ? POSE_IDX.LEFT_ELBOW : POSE_IDX.RIGHT_ELBOW];
  const hip = landmarks[side === "left" ? POSE_IDX.LEFT_HIP : POSE_IDX.RIGHT_HIP];
  const knee = landmarks[side === "left" ? POSE_IDX.LEFT_KNEE : POSE_IDX.RIGHT_KNEE];
  const ankle = landmarks[side === "left" ? POSE_IDX.LEFT_ANKLE : POSE_IDX.RIGHT_ANKLE];
  if (!shoulder || !hip) return null;

  if (mode === "squat") {
    if (torsoTiltDeg !== null && torsoTiltDeg > 52) {
      return "Mantén el pecho erguido (torso inclinado)";
    }
  } else if (mode === "front_squat") {
    if (torsoTiltDeg !== null && torsoTiltDeg > 36) {
      return "Eleva los codos · mantén el torso vertical";
    }
  } else if (mode === "lunge") {
    if (torsoTiltDeg !== null && torsoTiltDeg > 40) {
      return "Mantén el tronco vertical en la zancada";
    }
  } else if (mode === "dips") {
    if (torsoTiltDeg !== null && torsoTiltDeg > 42) {
      return "Controla la inclinación del torso en el fondo";
    }
  } else if (mode === "curl" && elbow) {
    const shoulderSwing = angleBetweenDeg(hip, shoulder, elbow);
    if (shoulderSwing > 36) return "Fija el codo al costado (evita balanceo)";
  } else if (mode === "triceps_extension" && elbow) {
    const shoulderSwing = angleBetweenDeg(hip, shoulder, elbow);
    if (shoulderSwing > 40) return "Bloquea el hombro · mueve solo el antebrazo";
  } else if (mode === "hinge" && knee && ankle) {
    const kneeAngle = angleBetweenDeg(hip, knee, ankle);
    if (kneeAngle < 126) return "Mantén rodillas semirrígidas (no conviertas en sentadilla)";
  } else if (mode === "hip_thrust" && knee && ankle) {
    const kneeAngle = angleBetweenDeg(hip, knee, ankle);
    if (kneeAngle < 68 || kneeAngle > 118) {
      return "Ajusta pies · busca tibia vertical (90°) arriba";
    }
  } else if (mode === "overhead_press") {
    if (torsoTiltDeg !== null && torsoTiltDeg > 26) {
      return "Activa abdomen · evita arquear la espalda baja";
    }
  } else if (mode === "pulldown") {
    if (torsoTiltDeg !== null && torsoTiltDeg > 38) {
      return "Evita echarte demasiado atrás al jalar";
    }
  } else if (mode === "lateral_raise") {
    if (torsoTiltDeg !== null && torsoTiltDeg > 22) {
      return "Evita balancear el torso al subir";
    }
  }

  if (symmetryPct !== null && symmetryPct < 80) {
    return "Asimetría L/R notable · nivela ambos lados";
  }
  return null;
}

function computeRomProgress(angleDeg: number, spec: BiomechModeSpec): number {
  if (spec.direction === "lower") {
    const span = Math.max(1, spec.finishDeg - spec.validTargetDeg);
    return Math.max(0, Math.min(1, (spec.finishDeg - angleDeg) / span));
  }
  const span = Math.max(1, spec.validTargetDeg - spec.finishDeg);
  return Math.max(0, Math.min(1, (angleDeg - spec.finishDeg) / span));
}

function isAtFinish(angleDeg: number, spec: BiomechModeSpec): boolean {
  return spec.direction === "lower" ? angleDeg >= spec.finishDeg : angleDeg <= spec.finishDeg;
}

/** Slightly more forgiving start tolerance during calibration so natural knee/elbow softness never traps the user. */
function isNearStartForCalibration(angleDeg: number, spec: BiomechModeSpec): boolean {
  return spec.direction === "lower"
    ? angleDeg >= spec.finishDeg - 10
    : angleDeg <= spec.finishDeg + 10;
}

function hasEnteredAttempt(angleDeg: number, spec: BiomechModeSpec): boolean {
  return spec.direction === "lower"
    ? angleDeg <= spec.enterAttemptDeg
    : angleDeg >= spec.enterAttemptDeg;
}

function hasReachedTarget(
  angleDeg: number,
  spec: BiomechModeSpec,
  landmarks?: readonly PoseLandmark[],
  side?: "left" | "right",
): boolean {
  if (spec.direction === "lower") {
    return angleDeg <= spec.validTargetDeg;
  }
  if (angleDeg < spec.validTargetDeg) return false;
  if (spec.mode === "overhead_press" && landmarks && side) {
    const wrist = landmarks[side === "left" ? POSE_IDX.LEFT_WRIST : POSE_IDX.RIGHT_WRIST];
    const shoulder = landmarks[side === "left" ? POSE_IDX.LEFT_SHOULDER : POSE_IDX.RIGHT_SHOULDER];
    if (wrist && shoulder && wrist.y >= shoulder.y) {
      return false;
    }
  }
  return true;
}

function computeRepQualityScore(input: {
  valid: boolean;
  peakAngleDeg: number;
  spec: BiomechModeSpec;
  hadFault: boolean;
  symmetryPct: number | null;
  eccentricMs: number;
}): number {
  if (!input.valid) {
    const rom = computeRomProgress(input.peakAngleDeg, input.spec);
    return Math.max(25, Math.min(68, Math.round(rom * 65)));
  }
  let score = 96;
  // Bonus for slightly exceeding depth target cleanly
  const extraDepth =
    input.spec.direction === "lower"
      ? input.spec.validTargetDeg - input.peakAngleDeg
      : input.peakAngleDeg - input.spec.validTargetDeg;
  if (extraDepth >= 4) score = 100;
  if (input.hadFault) score -= 12;
  if (input.symmetryPct !== null && input.symmetryPct < 90) {
    score -= Math.min(10, Math.round((90 - input.symmetryPct) * 0.5));
  }
  if (input.eccentricMs > 0 && input.eccentricMs < 450) {
    score -= 6; // rushed eccentric
  }
  return Math.max(55, Math.min(100, score));
}

function appendRepHistory(
  prev: readonly RepRecord[],
  record: RepRecord,
): { history: RepRecord[]; avgScore: number } {
  const history = [...prev, record].slice(-MAX_REP_HISTORY);
  const avgScore = Math.round(
    history.reduce((sum, r) => sum + r.qualityScore, 0) / Math.max(1, history.length),
  );
  return { history, avgScore };
}

export function stepBiomechJudge(
  prev: BiomechJudgeState,
  landmarks: readonly PoseLandmark[] | null,
  nowMs: number,
  angleOverrideDeg?: number,
  worldLandmarks?: readonly PoseLandmark[] | null,
): BiomechJudgeState {
  const spec = BIOMECH_SPECS[prev.mode];

  if (!landmarks || landmarks.length < 29) {
    const lostSince = prev.trackingLostSinceMs ?? nowMs;
    if (nowMs - lostSince >= TRACKING_LOST_MS) {
      return {
        ...prev,
        phase: "tracking_lost",
        framingStatus: "no_person",
        trackingLostSinceMs: lostSince,
        currentAngleDeg: null,
        leftAngleDeg: null,
        rightAngleDeg: null,
        symmetryPct: null,
        torsoTiltDeg: null,
        activeFault: null,
        cue: "Aléjate un paso · mantén tu cuerpo completo en cuadro.",
      };
    }
    return { ...prev, framingStatus: "no_person", trackingLostSinceMs: lostSince };
  }

  const { triplet, visibility, switched, leftVis, rightVis } = selectActiveTriplet(
    landmarks,
    prev.mode,
    prev.activeSide,
    prev.lastSideSwitchMs,
    nowMs,
  );

  const framing = evaluateFraming(
    landmarks,
    triplet.side === "left" ? spec.leftTriplet : spec.rightTriplet,
  );

  if (visibility < MIN_VISIBILITY) {
    const lostSince = prev.trackingLostSinceMs ?? nowMs;
    if (nowMs - lostSince >= TRACKING_LOST_MS) {
      return {
        ...prev,
        phase: "tracking_lost",
        framingStatus: framing.status,
        trackingLostSinceMs: lostSince,
        currentAngleDeg: null,
        leftAngleDeg: null,
        rightAngleDeg: null,
        symmetryPct: null,
        activeFault: null,
        cue: framing.hint ?? "Articulaciones fuera de cuadro · ajusta distancia o luz.",
      };
    }
    return { ...prev, framingStatus: framing.status, trackingLostSinceMs: lostSince };
  }

  const has3D = Boolean(worldLandmarks && worldLandmarks.length >= 29);
  const angleSource = has3D ? worldLandmarks! : landmarks;
  const angleFn = has3D ? angleBetween3DDeg : angleBetweenDeg;

  const leftAngleDeg =
    leftVis >= MIN_VISIBILITY
      ? angleFn(
          angleSource[spec.leftTriplet[0]],
          angleSource[spec.leftTriplet[1]],
          angleSource[spec.leftTriplet[2]],
        )
      : null;
  const rightAngleDeg =
    rightVis >= MIN_VISIBILITY
      ? angleFn(
          angleSource[spec.rightTriplet[0]],
          angleSource[spec.rightTriplet[1]],
          angleSource[spec.rightTriplet[2]],
        )
      : null;

  const symmetryPct =
    leftAngleDeg !== null && rightAngleDeg !== null
      ? Math.max(0, Math.min(100, Math.round(100 - Math.abs(leftAngleDeg - rightAngleDeg) * 1.4)))
      : null;

  const computedActiveAngle = angleFn(
    angleSource[triplet.a],
    angleSource[triplet.b],
    angleSource[triplet.c],
  );
  const rawAngle =
    typeof angleOverrideDeg === "number" && Number.isFinite(angleOverrideDeg)
      ? Math.round(angleOverrideDeg)
      : computedActiveAngle;

  const activeShoulder =
    landmarks[triplet.side === "left" ? POSE_IDX.LEFT_SHOULDER : POSE_IDX.RIGHT_SHOULDER];
  const activeHip = landmarks[triplet.side === "left" ? POSE_IDX.LEFT_HIP : POSE_IDX.RIGHT_HIP];
  const torsoTiltDeg =
    activeShoulder && activeHip ? verticalTiltDeg(activeHip, activeShoulder) : null;

  const romProgress = computeRomProgress(rawAngle, spec);
  const fault = detectSecondaryFault(prev.mode, landmarks, triplet.side, torsoTiltDeg, symmetryPct);

  const base: BiomechJudgeState = {
    ...prev,
    activeSide: triplet.side,
    lastSideSwitchMs: switched ? nowMs : prev.lastSideSwitchMs,
    trackingLostSinceMs: null,
    currentAngleDeg: rawAngle,
    leftAngleDeg,
    rightAngleDeg,
    symmetryPct,
    torsoTiltDeg,
    using3D: has3D,
    framingStatus: framing.status,
    romProgress,
    activeFault: fault,
  };

  // 1. Recover from tracking lost or calibrate initial start posture
  if (prev.phase === "calibrating" || prev.phase === "tracking_lost") {
    if (isNearStartForCalibration(rawAngle, spec)) {
      const since = prev.calibratedSinceMs ?? nowMs;
      if (nowMs - since >= CALIBRATION_HOLD_MS) {
        return {
          ...base,
          phase: "idle_start",
          calibratedSinceMs: since,
          cue: "Postura calibrada ✓ · ejecuta la repetición.",
        };
      }
      return {
        ...base,
        phase: "calibrating",
        calibratedSinceMs: since,
        cue: "Calibrando postura inicial…",
      };
    }
    return {
      ...base,
      phase: "calibrating",
      calibratedSinceMs: null,
      cue: framing.hint ?? "Adopta la posición inicial para comenzar.",
    };
  }

  // 2. Idle at start position -> waiting for intentional movement
  if (prev.phase === "idle_start") {
    if (hasEnteredAttempt(rawAngle, spec)) {
      const reached = hasReachedTarget(rawAngle, spec, landmarks, triplet.side);
      return {
        ...base,
        phase: reached ? "target_reached" : "in_attempt",
        attemptStartMs: nowMs,
        targetReachedAtMs: reached ? nowMs : null,
        targetHeldSinceMs: reached ? nowMs : null,
        peakAngleDeg: rawAngle,
        attemptHadFault: fault,
        cue: reached
          ? "¡Rango válido! Regresa controlado."
          : fault ?? (spec.direction === "lower" ? "Baja hasta alcanzar el objetivo." : "Empuja hasta el objetivo."),
      };
    }
    return {
      ...base,
      cue: prev.lastVerdict
        ? prev.lastVerdict.reason
        : framing.hint ?? "Listo · ejecuta la repetición con rango completo.",
    };
  }

  // 3. In attempt (moving toward target, not yet held target)
  if (prev.phase === "in_attempt") {
    const nextPeak =
      prev.peakAngleDeg === null
        ? rawAngle
        : spec.direction === "lower"
          ? Math.min(prev.peakAngleDeg, rawAngle)
          : Math.max(prev.peakAngleDeg, rawAngle);
    const nextFault = prev.attemptHadFault ?? fault;

    if (hasReachedTarget(rawAngle, spec, landmarks, triplet.side)) {
      const heldSince = prev.targetHeldSinceMs ?? nowMs;
      if (nowMs - heldSince >= TARGET_HOLD_MS) {
        return {
          ...base,
          phase: "target_reached",
          peakAngleDeg: nextPeak,
          targetReachedAtMs: nowMs,
          targetHeldSinceMs: heldSince,
          attemptHadFault: nextFault,
          cue: "¡Rango válido alcanzado! Completa el regreso.",
        };
      }
      return {
        ...base,
        peakAngleDeg: nextPeak,
        targetHeldSinceMs: heldSince,
        attemptHadFault: nextFault,
        cue: "Mantén control en el punto clave…",
      };
    }

    // Returned to start WITHOUT reaching valid target -> MISSED REP!
    if (isAtFinish(rawAngle, spec)) {
      const durationMs = nowMs - (prev.attemptStartMs ?? nowMs);
      if (durationMs >= MIN_REP_MS && durationMs <= MAX_REP_MS) {
        const reason = spec.missedShortLabel(nextPeak, spec.validTargetDeg);
        const qualityScore = computeRepQualityScore({
          valid: false,
          peakAngleDeg: nextPeak,
          spec,
          hadFault: Boolean(nextFault),
          symmetryPct,
          eccentricMs: Math.round(durationMs * 0.55),
        });
        const record: RepRecord = {
          index: prev.validReps + prev.missedReps + 1,
          kind: "missed",
          peakAngleDeg: nextPeak,
          durationMs,
          eccentricMs: Math.round(durationMs * 0.55),
          concentricMs: Math.round(durationMs * 0.45),
          qualityScore,
          reason,
          timestampMs: nowMs,
        };
        const { history, avgScore } = appendRepHistory(prev.repHistory, record);
        return {
          ...base,
          phase: "idle_start",
          missedReps: prev.missedReps + 1,
          attemptStartMs: null,
          targetReachedAtMs: null,
          targetHeldSinceMs: null,
          peakAngleDeg: null,
          attemptHadFault: null,
          repHistory: history,
          avgTechniqueScore: avgScore,
          lastVerdict: {
            kind: "missed",
            reason,
            peakAngleDeg: nextPeak,
            timestampMs: nowMs,
            durationMs,
            eccentricMs: record.eccentricMs,
            concentricMs: record.concentricMs,
            qualityScore,
          },
          cue: reason,
        };
      }
      return {
        ...base,
        phase: "idle_start",
        attemptStartMs: null,
        targetReachedAtMs: null,
        targetHeldSinceMs: null,
        peakAngleDeg: null,
        attemptHadFault: null,
      };
    }

    return {
      ...base,
      peakAngleDeg: nextPeak,
      targetHeldSinceMs: null,
      attemptHadFault: nextFault,
      cue:
        fault ??
        (spec.direction === "lower"
          ? "Baja un poco más para validar el rango."
          : "Extiende más arriba para validar el rango."),
    };
  }

  // 4. Target reached -> waiting for return to finish lock-out
  if (prev.phase === "target_reached") {
    const nextPeak =
      prev.peakAngleDeg === null
        ? rawAngle
        : spec.direction === "lower"
          ? Math.min(prev.peakAngleDeg, rawAngle)
          : Math.max(prev.peakAngleDeg, rawAngle);
    const nextFault = prev.attemptHadFault ?? fault;

    if (isAtFinish(rawAngle, spec)) {
      const startMs = prev.attemptStartMs ?? nowMs;
      const durationMs = nowMs - startMs;
      const reachedMs = prev.targetReachedAtMs ?? Math.round(startMs + durationMs * 0.5);
      const eccentricMs = Math.max(0, reachedMs - startMs);
      const concentricMs = Math.max(0, nowMs - reachedMs);

      if (durationMs >= MIN_REP_MS && durationMs <= MAX_REP_MS) {
        if (prev.strictness === "strict" && nextFault) {
          const reason = `No contó (estricto) · ${nextFault}`;
          const qualityScore = computeRepQualityScore({
            valid: false,
            peakAngleDeg: nextPeak,
            spec,
            hadFault: true,
            symmetryPct,
            eccentricMs,
          });
          const record: RepRecord = {
            index: prev.validReps + prev.missedReps + 1,
            kind: "missed",
            peakAngleDeg: nextPeak,
            durationMs,
            eccentricMs,
            concentricMs,
            qualityScore,
            reason,
            timestampMs: nowMs,
          };
          const { history, avgScore } = appendRepHistory(prev.repHistory, record);
          return {
            ...base,
            phase: "idle_start",
            missedReps: prev.missedReps + 1,
            attemptStartMs: null,
            targetReachedAtMs: null,
            targetHeldSinceMs: null,
            peakAngleDeg: null,
            attemptHadFault: null,
            repHistory: history,
            avgTechniqueScore: avgScore,
            lastVerdict: {
              kind: "missed",
              reason,
              peakAngleDeg: nextPeak,
              timestampMs: nowMs,
              durationMs,
              eccentricMs,
              concentricMs,
              qualityScore,
            },
            cue: reason,
          };
        }

        const tempoSec = (durationMs / 1000).toFixed(1);
        const reason = `¡Rep #${prev.validReps + 1} válida! (${nextPeak}° · ${tempoSec}s)`;
        const qualityScore = computeRepQualityScore({
          valid: true,
          peakAngleDeg: nextPeak,
          spec,
          hadFault: Boolean(nextFault),
          symmetryPct,
          eccentricMs,
        });
        const record: RepRecord = {
          index: prev.validReps + prev.missedReps + 1,
          kind: "valid",
          peakAngleDeg: nextPeak,
          durationMs,
          eccentricMs,
          concentricMs,
          qualityScore,
          reason,
          timestampMs: nowMs,
        };
        const { history, avgScore } = appendRepHistory(prev.repHistory, record);
        return {
          ...base,
          phase: "idle_start",
          validReps: prev.validReps + 1,
          attemptStartMs: null,
          targetReachedAtMs: null,
          targetHeldSinceMs: null,
          peakAngleDeg: null,
          attemptHadFault: null,
          repHistory: history,
          avgTechniqueScore: avgScore,
          lastVerdict: {
            kind: "valid",
            reason,
            peakAngleDeg: nextPeak,
            timestampMs: nowMs,
            durationMs,
            eccentricMs,
            concentricMs,
            qualityScore,
          },
          cue: reason,
        };
      }
      return {
        ...base,
        phase: "idle_start",
        attemptStartMs: null,
        targetReachedAtMs: null,
        targetHeldSinceMs: null,
        peakAngleDeg: null,
        attemptHadFault: null,
      };
    }

    return {
      ...base,
      peakAngleDeg: nextPeak,
      attemptHadFault: nextFault,
      cue: "¡Rango válido! Regresa a la posición inicial.",
    };
  }

  return base;
}
