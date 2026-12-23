import { describe, expect, it } from "vitest";
import { OneEuroFilter } from "./oneEuroFilter";
import {
  POSE_IDX,
  createBiomechJudgeState,
  resolveBiomechMode,
  stepBiomechJudge,
  type PoseLandmark,
} from "./poseBiomechanics";
import { projectLandmark } from "./poseCanvasRenderer";

function makeStandingLandmarks(): PoseLandmark[] {
  const pts: PoseLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    visibility: 0.95,
  }));
  pts[POSE_IDX.LEFT_SHOULDER] = { x: 0.5, y: 0.25, visibility: 0.95 };
  pts[POSE_IDX.RIGHT_SHOULDER] = { x: 0.5, y: 0.25, visibility: 0.8 };
  pts[POSE_IDX.LEFT_ELBOW] = { x: 0.5, y: 0.4, visibility: 0.95 };
  pts[POSE_IDX.LEFT_WRIST] = { x: 0.5, y: 0.1, visibility: 0.95 }; // above shoulder for OHP
  pts[POSE_IDX.LEFT_HIP] = { x: 0.5, y: 0.55, visibility: 0.95 };
  pts[POSE_IDX.LEFT_KNEE] = { x: 0.5, y: 0.75, visibility: 0.95 };
  pts[POSE_IDX.LEFT_ANKLE] = { x: 0.5, y: 0.95, visibility: 0.95 };
  return pts;
}

describe("poseBiomechanics", () => {
  it("auto-maps MovementPattern and exercise names to the right biomechanical mode", () => {
    expect(resolveBiomechMode("squat", "Sentadilla")).toBe("squat");
    expect(resolveBiomechMode("horizontal_push", "Press banca")).toBe("push");
    expect(resolveBiomechMode("vertical_push", "Press militar")).toBe("overhead_press");
    expect(resolveBiomechMode("curl", "Curl bíceps")).toBe("curl");
    expect(resolveBiomechMode("hinge", "Peso muerto rumano")).toBe("hinge");
    expect(resolveBiomechMode(null, "Curl martillo con mancuernas")).toBe("curl");
    expect(resolveBiomechMode(null, "Press militar con barra")).toBe("overhead_press");
  });

  it("counts a valid squat rep and rejects a shallow rep with an explicit 'No contó' reason", () => {
    const lms = makeStandingLandmarks();
    let state = createBiomechJudgeState("squat");

    // Calibrate at standing (170°) for >= 350ms
    state = stepBiomechJudge(state, lms, 0, 170);
    state = stepBiomechJudge(state, lms, 400, 170);
    expect(state.phase).toBe("idle_start");

    // Rep 1: VALID (descends to 88°, holds >= 80ms, stands back to 165°)
    state = stepBiomechJudge(state, lms, 600, 130);
    expect(state.phase).toBe("in_attempt");
    state = stepBiomechJudge(state, lms, 850, 88);
    state = stepBiomechJudge(state, lms, 950, 88);
    expect(state.phase).toBe("target_reached");
    state = stepBiomechJudge(state, lms, 1400, 165);
    expect(state.validReps).toBe(1);
    expect(state.missedReps).toBe(0);
    expect(state.lastVerdict?.kind).toBe("valid");

    // Rep 2: SHALLOW (only reaches 110° > 95° target, returns to 165°)
    state = stepBiomechJudge(state, lms, 1700, 130);
    state = stepBiomechJudge(state, lms, 2000, 110);
    state = stepBiomechJudge(state, lms, 2400, 165);
    expect(state.validReps).toBe(1);
    expect(state.missedReps).toBe(1);
    expect(state.lastVerdict?.kind).toBe("missed");
    expect(state.lastVerdict?.reason).toContain("No contó");
    expect(state.lastVerdict?.reason).toContain("110°");
  });

  it("validates overhead press (higher angle direction) and curl (deep flexion)", () => {
    const lms = makeStandingLandmarks();

    // Overhead press: starts at 80° (rack), pushes to 164° (wrist above shoulder), returns to 80°
    let ohp = createBiomechJudgeState("overhead_press");
    ohp = stepBiomechJudge(ohp, lms, 0, 80);
    ohp = stepBiomechJudge(ohp, lms, 400, 80);
    ohp = stepBiomechJudge(ohp, lms, 700, 115);
    ohp = stepBiomechJudge(ohp, lms, 1000, 164);
    ohp = stepBiomechJudge(ohp, lms, 1100, 164);
    ohp = stepBiomechJudge(ohp, lms, 1600, 80);
    expect(ohp.validReps).toBe(1);

    // Curl: starts at 160°, flexes to 48°, returns to 155°
    let curl = createBiomechJudgeState("curl");
    curl = stepBiomechJudge(curl, lms, 0, 160);
    curl = stepBiomechJudge(curl, lms, 400, 160);
    curl = stepBiomechJudge(curl, lms, 700, 110);
    curl = stepBiomechJudge(curl, lms, 1000, 48);
    curl = stepBiomechJudge(curl, lms, 1100, 48);
    curl = stepBiomechJudge(curl, lms, 1600, 155);
    expect(curl.validReps).toBe(1);
  });

  it("enters tracking_lost cleanly when body leaves frame without inventing false reps", () => {
    const lms = makeStandingLandmarks();
    let state = createBiomechJudgeState("squat");
    state = stepBiomechJudge(state, lms, 0, 170);
    state = stepBiomechJudge(state, lms, 400, 170);
    state = stepBiomechJudge(state, null, 500);
    state = stepBiomechJudge(state, null, 1000);
    expect(state.phase).toBe("tracking_lost");
    expect(state.validReps).toBe(0);
    expect(state.missedReps).toBe(0);
  });

  it("smooths jitter with OneEuroFilter and projects mirrored object-cover coordinates accurately", () => {
    const f = new OneEuroFilter();
    const s1 = f.filter(100, 0);
    const s2 = f.filter(104, 33);
    expect(s1).toBe(100);
    expect(s2).toBeGreaterThan(100);
    expect(s2).toBeLessThan(104);

    // 640x480 video rendered into 300x400 portrait canvas (object-cover crops sides)
    const ptNormal = projectLandmark(
      { x: 0.25, y: 0.5, visibility: 1 },
      { videoWidth: 640, videoHeight: 480, canvasWidth: 300, canvasHeight: 400, mirrored: false },
    );
    const ptMirrored = projectLandmark(
      { x: 0.25, y: 0.5, visibility: 1 },
      { videoWidth: 640, videoHeight: 480, canvasWidth: 300, canvasHeight: 400, mirrored: true },
    );
    expect(Math.round(ptNormal.x + ptMirrored.x)).toBe(300);
    expect(Math.round(ptNormal.y)).toBe(200);
  });
});
