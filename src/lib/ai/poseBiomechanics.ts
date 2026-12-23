/**
 * poseBiomechanics.ts — Real-time biomechanical rep judge ("Cuenta / No cuenta").
 *
 * Pure TypeScript state machine operating on MediaPipe 33-landmark NormalizedLandmarks.
 * Evaluates primary joint ROM with hysteresis + hold debounce + secondary form checks,
 * explicitly reporting WHY a repetition counted or did not count.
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
  | "push"
  | "curl"
  | "overhead_press"
  | "hinge";

export type JudgeStrictness = "guided" | "strict";

export type BiomechPhase =
  | "calibrating"
  | "idle_start"
  | "in_attempt"
  | "target_reached"
  | "tracking_lost";

export type RepVerdictKind = "valid" | "missed";

export interface RepVerdict {
  kind: RepVerdictKind;
  reason: string;
  peakAngleDeg: number;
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
  missedShortLabel: (peakDeg: number, targetDeg: number) => string;
}

/** MediaPipe Pose landmark indices (BlazePose 33). */
export const POSE_IDX = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

export const BIOMECH_SPECS: Record<BiomechExerciseMode, BiomechModeSpec> = {
  squat: {
    mode: "squat",
    label: "Sentadilla / Prensa",
    cameraHint: "Coloca la cámara de perfil o a 45°",
    direction: "lower",
    finishDeg: 158,
    enterAttemptDeg: 135,
    validTargetDeg: 95,
    leftTriplet: [POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE, POSE_IDX.LEFT_ANKLE],
    rightTriplet: [POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE, POSE_IDX.RIGHT_ANKLE],
    missedShortLabel: (peak, target) => `No contó · baja más la cadera (${peak}° > ${target}°)`,
  },
  push: {
    mode: "push",
    label: "Press Banca / Lagartijas",
    cameraHint: "Coloca la cámara de perfil o a 45°",
    direction: "lower",
    finishDeg: 155,
    enterAttemptDeg: 132,
    validTargetDeg: 88,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
    missedShortLabel: (peak, target) => `No contó · baja más en excéntrica (${peak}° > ${target}°)`,
  },
  curl: {
    mode: "curl",
    label: "Curl de Bíceps",
    cameraHint: "Coloca la cámara de perfil",
    direction: "lower",
    finishDeg: 148,
    enterAttemptDeg: 122,
    validTargetDeg: 55,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
    missedShortLabel: (peak, target) => `No contó · falta contracción arriba (${peak}° > ${target}°)`,
  },
  overhead_press: {
    mode: "overhead_press",
    label: "Press Militar / Hombro",
    cameraHint: "Coloca la cámara frontal o a 45°",
    direction: "higher",
    finishDeg: 85,
    enterAttemptDeg: 108,
    validTargetDeg: 158,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
    missedShortLabel: (peak, target) => `No contó · extiende completo arriba (${peak}° < ${target}°)`,
  },
  hinge: {
    mode: "hinge",
    label: "Peso Muerto / RDL",
    cameraHint: "Coloca la cámara de perfil",
    direction: "lower",
    finishDeg: 162,
    enterAttemptDeg: 140,
    validTargetDeg: 105,
    leftTriplet: [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE],
    rightTriplet: [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE],
    missedShortLabel: (peak, target) => `No contó · lleva la cadera más atrás (${peak}° > ${target}°)`,
  },
};

export const BIOMECH_MODE_OPTIONS: { value: BiomechExerciseMode; label: string }[] = [
  { value: "squat", label: BIOMECH_SPECS.squat.label },
  { value: "push", label: BIOMECH_SPECS.push.label },
  { value: "curl", label: BIOMECH_SPECS.curl.label },
  { value: "overhead_press", label: BIOMECH_SPECS.overhead_press.label },
  { value: "hinge", label: BIOMECH_SPECS.hinge.label },
];

export function resolveBiomechMode(
  movementPattern?: MovementPattern | string | null,
  exerciseName?: string | null,
): BiomechExerciseMode {
  const pattern = (movementPattern ?? "").toLowerCase();
  if (pattern === "squat") return "squat";
  if (pattern === "horizontal_push") return "push";
  if (pattern === "vertical_push") return "overhead_press";
  if (pattern === "curl") return "curl";
  if (pattern === "hinge") return "hinge";

  const name = (exerciseName ?? "").toLowerCase();
  if (/(curl|bícep|bicep|martillo|predicador)/.test(name)) return "curl";
  if (/(militar|hombro|overhead|shoulder press|arnold)/.test(name)) return "overhead_press";
  if (/(peso muerto|deadlift|rdl|rumano|hip thrust|buenos días)/.test(name)) return "hinge";
  if (/(press|banca|bench|pecho|lagartija|flexi[oó]n|push[- ]?up|fondos)/.test(name)) return "push";
  return "squat";
}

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

/** Measures angle of segment (from -> to) relative to vertical up axis (0° = straight up, 90° = horizontal). */
function verticalTiltDeg(lower: PoseLandmark, upper: PoseLandmark): number {
  const dx = upper.x - lower.x;
  const dy = lower.y - upper.y; // y increases downward in normalized image coords
  const mag = Math.hypot(dx, dy);
  if (mag < 1e-6) return 0;
  const cos = Math.max(-1, Math.min(1, dy / mag));
  return Math.round((Math.acos(cos) * 180) / Math.PI);
}

const MIN_VISIBILITY = 0.55;
const TRACKING_LOST_MS = 400;
const CALIBRATION_HOLD_MS = 350;
const TARGET_HOLD_MS = 80;
const MIN_REP_MS = 450;
const MAX_REP_MS = 12_000;

export interface BiomechJudgeState {
  mode: BiomechExerciseMode;
  strictness: JudgeStrictness;
  phase: BiomechPhase;
  validReps: number;
  missedReps: number;
  currentAngleDeg: number | null;
  romProgress: number; // 0..1 towards valid target
  activeSide: "left" | "right";
  lastSideSwitchMs: number;
  calibratedSinceMs: number | null;
  trackingLostSinceMs: number | null;
  attemptStartMs: number | null;
  targetHeldSinceMs: number | null;
  peakAngleDeg: number | null;
  activeFault: string | null;
  attemptHadFault: string | null;
  lastVerdict: RepVerdict | null;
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
    romProgress: 0,
    activeSide: "left",
    lastSideSwitchMs: 0,
    calibratedSinceMs: null,
    trackingLostSinceMs: null,
    attemptStartMs: null,
    targetHeldSinceMs: null,
    peakAngleDeg: null,
    activeFault: null,
    attemptHadFault: null,
    lastVerdict: null,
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
): { triplet: JointTriplet; visibility: number; switched: boolean } {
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
  };
}

function detectSecondaryFault(
  mode: BiomechExerciseMode,
  landmarks: readonly PoseLandmark[],
  side: "left" | "right",
): string | null {
  const shoulder = landmarks[side === "left" ? POSE_IDX.LEFT_SHOULDER : POSE_IDX.RIGHT_SHOULDER];
  const elbow = landmarks[side === "left" ? POSE_IDX.LEFT_ELBOW : POSE_IDX.RIGHT_ELBOW];
  const hip = landmarks[side === "left" ? POSE_IDX.LEFT_HIP : POSE_IDX.RIGHT_HIP];
  const knee = landmarks[side === "left" ? POSE_IDX.LEFT_KNEE : POSE_IDX.RIGHT_KNEE];
  if (!shoulder || !hip) return null;

  if (mode === "squat") {
    const tilt = verticalTiltDeg(hip, shoulder);
    if (tilt > 52) return "Mantén el pecho erguido (torso inclinado)";
  } else if (mode === "curl" && elbow) {
    const shoulderSwing = angleBetweenDeg(hip, shoulder, elbow);
    if (shoulderSwing > 34) return "Fija el codo al costado (evita balanceo)";
  } else if (mode === "hinge" && knee && landmarks[side === "left" ? POSE_IDX.LEFT_ANKLE : POSE_IDX.RIGHT_ANKLE]) {
    const ankle = landmarks[side === "left" ? POSE_IDX.LEFT_ANKLE : POSE_IDX.RIGHT_ANKLE];
    const kneeAngle = angleBetweenDeg(hip, knee, ankle);
    if (kneeAngle < 128) return "Mantén rodillas semirrígidas (no conviertas en sentadilla)";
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

export function stepBiomechJudge(
  prev: BiomechJudgeState,
  landmarks: readonly PoseLandmark[] | null,
  nowMs: number,
  angleOverrideDeg?: number,
): BiomechJudgeState {
  const spec = BIOMECH_SPECS[prev.mode];

  if (!landmarks || landmarks.length < 29) {
    const lostSince = prev.trackingLostSinceMs ?? nowMs;
    if (nowMs - lostSince >= TRACKING_LOST_MS) {
      return {
        ...prev,
        phase: "tracking_lost",
        trackingLostSinceMs: lostSince,
        currentAngleDeg: null,
        activeFault: null,
        cue: "Aléjate un paso · mantén tu cuerpo completo en cuadro.",
      };
    }
    return { ...prev, trackingLostSinceMs: lostSince };
  }

  const { triplet, visibility, switched } = selectActiveTriplet(
    landmarks,
    prev.mode,
    prev.activeSide,
    prev.lastSideSwitchMs,
    nowMs,
  );

  if (visibility < MIN_VISIBILITY) {
    const lostSince = prev.trackingLostSinceMs ?? nowMs;
    if (nowMs - lostSince >= TRACKING_LOST_MS) {
      return {
        ...prev,
        phase: "tracking_lost",
        trackingLostSinceMs: lostSince,
        currentAngleDeg: null,
        activeFault: null,
        cue: "Articulaciones fuera de cuadro · ajusta distancia o luz.",
      };
    }
    return { ...prev, trackingLostSinceMs: lostSince };
  }

  const rawAngle =
    typeof angleOverrideDeg === "number" && Number.isFinite(angleOverrideDeg)
      ? Math.round(angleOverrideDeg)
      : angleBetweenDeg(landmarks[triplet.a], landmarks[triplet.b], landmarks[triplet.c]);

  const romProgress = computeRomProgress(rawAngle, spec);
  const fault = detectSecondaryFault(prev.mode, landmarks, triplet.side);
  const base: BiomechJudgeState = {
    ...prev,
    activeSide: triplet.side,
    lastSideSwitchMs: switched ? nowMs : prev.lastSideSwitchMs,
    trackingLostSinceMs: null,
    currentAngleDeg: rawAngle,
    romProgress,
    activeFault: fault,
  };

  // 1. Recover from tracking lost or calibrate initial start posture
  if (prev.phase === "calibrating" || prev.phase === "tracking_lost") {
    if (isAtFinish(rawAngle, spec)) {
      const since = prev.calibratedSinceMs ?? nowMs;
      if (nowMs - since >= CALIBRATION_HOLD_MS) {
        return {
          ...base,
          phase: "idle_start",
          calibratedSinceMs: since,
          cue: "Posición inicial detectada · inicia la repetición.",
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
      cue: "Adopta la posición inicial para comenzar.",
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
        targetHeldSinceMs: reached ? nowMs : null,
        peakAngleDeg: rawAngle,
        attemptHadFault: fault,
        cue: reached ? "¡Profundidad válida! Sube controlado." : fault ?? "Baja hasta alcanzar el rango objetivo.",
      };
    }
    return {
      ...base,
      cue: prev.lastVerdict
        ? prev.lastVerdict.reason
        : "Listo · ejecuta la repetición con rango completo.",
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
        return {
          ...base,
          phase: "idle_start",
          missedReps: prev.missedReps + 1,
          attemptStartMs: null,
          targetHeldSinceMs: null,
          peakAngleDeg: null,
          attemptHadFault: null,
          lastVerdict: {
            kind: "missed",
            reason,
            peakAngleDeg: nextPeak,
            timestampMs: nowMs,
          },
          cue: reason,
        };
      }
      // Too fast (noise) or too slow -> discard silently back to idle
      return {
        ...base,
        phase: "idle_start",
        attemptStartMs: null,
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
      cue: fault ?? (spec.direction === "lower" ? "Baja un poco más para validar el rango." : "Extiende más arriba para validar el rango."),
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
      const durationMs = nowMs - (prev.attemptStartMs ?? nowMs);
      if (durationMs >= MIN_REP_MS && durationMs <= MAX_REP_MS) {
        if (prev.strictness === "strict" && nextFault) {
          const reason = `No contó (estricto) · ${nextFault}`;
          return {
            ...base,
            phase: "idle_start",
            missedReps: prev.missedReps + 1,
            attemptStartMs: null,
            targetHeldSinceMs: null,
            peakAngleDeg: null,
            attemptHadFault: null,
            lastVerdict: {
              kind: "missed",
              reason,
              peakAngleDeg: nextPeak,
              timestampMs: nowMs,
            },
            cue: reason,
          };
        }

        const reason = `¡Rep #${prev.validReps + 1} válida! (${nextPeak}°)`;
        return {
          ...base,
          phase: "idle_start",
          validReps: prev.validReps + 1,
          attemptStartMs: null,
          targetHeldSinceMs: null,
          peakAngleDeg: null,
          attemptHadFault: null,
          lastVerdict: {
            kind: "valid",
            reason,
            peakAngleDeg: nextPeak,
            timestampMs: nowMs,
          },
          cue: reason,
        };
      }
      return {
        ...base,
        phase: "idle_start",
        attemptStartMs: null,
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
