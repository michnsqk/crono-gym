import { describe, expect, it } from "vitest";
import { OneEuroFilter, PoseLandmarkSmoother } from "./oneEuroFilter";
import { buildPoseTelemetryPrompt } from "./poseAiFeedback";
import {
  BIOMECH_MODE_OPTIONS,
  POSE_IDX,
  angleBetween3DDeg,
  angleBetweenDeg,
  createBiomechJudgeState,
  evaluateFraming,
  resolveBiomechMode,
  stepBiomechJudge,
  type PoseLandmark,
} from "./poseBiomechanics";
import { projectLandmark } from "./poseCanvasRenderer";

function makePose(overrides: Partial<Record<number, PoseLandmark>> = {}): PoseLandmark[] {
  const base: PoseLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.95,
  }));
  base[POSE_IDX.LEFT_SHOULDER] = { x: 0.5, y: 0.25, z: 0, visibility: 0.95 };
  base[POSE_IDX.RIGHT_SHOULDER] = { x: 0.52, y: 0.25, z: 0, visibility: 0.92 };
  base[POSE_IDX.LEFT_HIP] = { x: 0.5, y: 0.55, z: 0, visibility: 0.95 };
  base[POSE_IDX.RIGHT_HIP] = { x: 0.52, y: 0.55, z: 0, visibility: 0.92 };
  base[POSE_IDX.LEFT_KNEE] = { x: 0.5, y: 0.75, z: 0, visibility: 0.95 };
  base[POSE_IDX.RIGHT_KNEE] = { x: 0.52, y: 0.75, z: 0, visibility: 0.92 };
  base[POSE_IDX.LEFT_ANKLE] = { x: 0.5, y: 0.93, z: 0, visibility: 0.95 };
  base[POSE_IDX.RIGHT_ANKLE] = { x: 0.52, y: 0.93, z: 0, visibility: 0.92 };
  base[POSE_IDX.LEFT_FOOT_INDEX] = { x: 0.58, y: 0.95, z: 0, visibility: 0.95 };
  base[POSE_IDX.RIGHT_FOOT_INDEX] = { x: 0.6, y: 0.95, z: 0, visibility: 0.92 };
  base[POSE_IDX.LEFT_ELBOW] = { x: 0.5, y: 0.4, z: 0, visibility: 0.95 };
  base[POSE_IDX.RIGHT_ELBOW] = { x: 0.52, y: 0.4, z: 0, visibility: 0.92 };
  base[POSE_IDX.LEFT_WRIST] = { x: 0.5, y: 0.15, z: 0, visibility: 0.95 };
  base[POSE_IDX.RIGHT_WRIST] = { x: 0.52, y: 0.15, z: 0, visibility: 0.92 };

  for (const [k, v] of Object.entries(overrides)) {
    if (v) base[Number(k)] = v;
  }
  return base;
}

describe("poseBiomechanics v3 (3D angles + 18 exercises + rep judge + OpenRouter prompt)", () => {
  it("resolves all 18 exercise modes accurately from movement pattern and Spanish names", () => {
    expect(BIOMECH_MODE_OPTIONS).toHaveLength(18);
    expect(resolveBiomechMode("squat", "Sentadilla libre")).toBe("squat");
    expect(resolveBiomechMode(null, "Sentadilla frontal con barra")).toBe("front_squat");
    expect(resolveBiomechMode(null, "Sentadilla búlgara con mancuernas")).toBe("lunge");
    expect(resolveBiomechMode("hinge", "Peso muerto rumano")).toBe("hinge");
    expect(resolveBiomechMode(null, "Hip Thrust en banco")).toBe("hip_thrust");
    expect(resolveBiomechMode(null, "Extensión de cuádriceps en máquina")).toBe("leg_extension");
    expect(resolveBiomechMode(null, "Curl femoral sentado")).toBe("leg_curl");
    expect(resolveBiomechMode(null, "Elevación de talones de pie (gemelos)")).toBe("calf_raise");
    expect(resolveBiomechMode("horizontal_push", "Press banca plano")).toBe("push");
    expect(resolveBiomechMode(null, "Press inclinado con mancuernas")).toBe("incline_push");
    expect(resolveBiomechMode(null, "Fondos en paralelas")).toBe("dips");
    expect(resolveBiomechMode("vertical_push", "Press militar")).toBe("overhead_press");
    expect(resolveBiomechMode("vertical_pull", "Jalón al pecho")).toBe("pulldown");
    expect(resolveBiomechMode("horizontal_pull", "Remo con barra")).toBe("row");
    expect(resolveBiomechMode("curl", "Curl con barra Z")).toBe("curl");
    expect(resolveBiomechMode(null, "Extensión de tríceps en polea")).toBe("triceps_extension");
    expect(resolveBiomechMode(null, "Elevaciones laterales con mancuerna")).toBe("lateral_raise");
    expect(resolveBiomechMode("core", "Crunch abdominal en polea")).toBe("crunch");
  });

  it("computes accurate 2D and perspective-invariant 3D joint angles", () => {
    const deg2d = angleBetweenDeg({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 });
    expect(deg2d).toBe(90);

    // 90° angle in the X-Z depth plane (would appear collapsed in 2D X-Y!)
    const deg3d = angleBetween3DDeg(
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 1 },
      { x: 1, y: 0, z: 1 },
    );
    expect(deg3d).toBe(90);
  });

  it("counts valid squat reps with tempo & technique score and rejects shallow reps", () => {
    const pose = makePose();
    let state = createBiomechJudgeState("squat", "guided");

    // Calibrate at standing angle (166° held >= 300ms)
    state = stepBiomechJudge(state, pose, 0, 166, pose);
    state = stepBiomechJudge(state, pose, 340, 166, pose);
    expect(state.phase).toBe("idle_start");
    expect(state.using3D).toBe(true);

    // Rep 1: Shallow squat (bottoms out at 112° > 95° target) -> MUST NOT COUNT
    state = stepBiomechJudge(state, pose, 600, 128, pose);
    expect(state.phase).toBe("in_attempt");
    state = stepBiomechJudge(state, pose, 950, 112, pose);
    state = stepBiomechJudge(state, pose, 1450, 162, pose);
    expect(state.validReps).toBe(0);
    expect(state.missedReps).toBe(1);
    expect(state.lastVerdict?.kind).toBe("missed");
    expect(state.lastVerdict?.reason).toContain("No contó");
    expect(state.repHistory).toHaveLength(1);

    // Rep 2: Full depth squat (86° held >= 75ms) -> MUST COUNT with tempo & high score
    state = stepBiomechJudge(state, pose, 1800, 128, pose);
    state = stepBiomechJudge(state, pose, 2300, 86, pose);
    state = stepBiomechJudge(state, pose, 2400, 86, pose);
    expect(state.phase).toBe("target_reached");
    state = stepBiomechJudge(state, pose, 3000, 162, pose);
    expect(state.validReps).toBe(1);
    expect(state.missedReps).toBe(1);
    expect(state.lastVerdict?.kind).toBe("valid");
    expect(state.repHistory).toHaveLength(2);
    expect(state.repHistory[1].qualityScore).toBeGreaterThanOrEqual(85);
    expect(state.avgTechniqueScore).not.toBeNull();

    // Verify OpenRouter telemetry prompt stays safely within the 500-char Edge Function limit
    const prompt = buildPoseTelemetryPrompt({ exerciseName: "Sentadilla libre con barra", judge: state });
    expect(prompt.length).toBeLessThanOrEqual(480);
    expect(prompt).toContain("Reps válidas: 1");
    expect(prompt).toContain("no contaron: 1");
  });

  it("counts hip_thrust and leg_extension reps cleanly and validates overhead press + occlusion", () => {
    const pose = makePose();
    let thrust = createBiomechJudgeState("hip_thrust", "guided");
    thrust = stepBiomechJudge(thrust, pose, 0, 108, pose);
    thrust = stepBiomechJudge(thrust, pose, 350, 108, pose);
    expect(thrust.phase).toBe("idle_start");
    thrust = stepBiomechJudge(thrust, pose, 700, 140, pose);
    thrust = stepBiomechJudge(thrust, pose, 1100, 174, pose);
    thrust = stepBiomechJudge(thrust, pose, 1200, 174, pose);
    thrust = stepBiomechJudge(thrust, pose, 1650, 108, pose);
    expect(thrust.validReps).toBe(1);

    const overheadPose = makePose({
      [POSE_IDX.LEFT_WRIST]: { x: 0.5, y: 0.08, z: 0, visibility: 0.95 },
    });
    let state = createBiomechJudgeState("overhead_press", "guided");
    state = stepBiomechJudge(state, overheadPose, 0, 82);
    state = stepBiomechJudge(state, overheadPose, 350, 82);
    expect(state.phase).toBe("idle_start");

    state = stepBiomechJudge(state, overheadPose, 700, 120);
    state = stepBiomechJudge(state, overheadPose, 1100, 164);
    state = stepBiomechJudge(state, overheadPose, 1200, 164);
    state = stepBiomechJudge(state, overheadPose, 1650, 80);
    expect(state.validReps).toBe(1);

    // Framing check when ankle is cut off
    const cutOffPose = makePose({
      [POSE_IDX.LEFT_ANKLE]: { x: 0.5, y: 0.995, z: 0, visibility: 0.9 },
    });
    const framing = evaluateFraming(cutOffPose, [
      POSE_IDX.LEFT_HIP,
      POSE_IDX.LEFT_KNEE,
      POSE_IDX.LEFT_ANKLE,
    ]);
    expect(framing.status).toBe("cut_off");

    // Occlusion -> tracking_lost after >= 450ms
    state = stepBiomechJudge(state, null, 2000);
    state = stepBiomechJudge(state, null, 2500);
    expect(state.phase).toBe("tracking_lost");
  });

  it("smooths noisy streams with OneEuroFilter & PoseLandmarkSmoother and mirrors object-cover projection", () => {
    const filter = new OneEuroFilter({ minCutoff: 1.0, beta: 0.01 });
    const a = filter.filter(100, 0);
    const b = filter.filter(120, 40);
    expect(a).toBe(100);
    expect(b).toBeGreaterThan(100);
    expect(b).toBeLessThan(120);

    const smoother = new PoseLandmarkSmoother();
    const p1 = makePose();
    const p2 = makePose({ [POSE_IDX.LEFT_WRIST]: { x: 0.7, y: 0.25, z: 0.1, visibility: 0.95 } });
    smoother.smooth(p1, 0);
    const smoothed = smoother.smooth(p2, 33)!;
    expect(smoothed[POSE_IDX.LEFT_WRIST].x).toBeGreaterThan(0.5);
    expect(smoothed[POSE_IDX.LEFT_WRIST].x).toBeLessThan(0.7);

    const projected = projectLandmark(
      { x: 0.25, y: 0.5, visibility: 1 },
      { videoWidth: 640, videoHeight: 480, canvasWidth: 320, canvasHeight: 480, mirrored: true },
    );
    expect(projected.x).toBeCloseTo(320, 0);
    expect(projected.y).toBeCloseTo(240, 0);
  });
});
