import { describe, expect, it } from "vitest";
import {
  calculateJointAngleDeg,
  checkEdgePoseCapabilities,
  createRepCounterState,
  stepRepCounter,
} from "./edgePoseEngine";

describe("edgePoseEngine", () => {
  it("computes joint angles accurately for right and straight angles", () => {
    expect(
      calculateJointAngleDeg({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }),
    ).toBe(90);
    expect(
      calculateJointAngleDeg({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }),
    ).toBe(180);
  });

  it("counts squat reps using hysteresis without noisy double counting", () => {
    let state = createRepCounterState("squat");
    for (const angle of [168, 130, 90, 88, 120, 162, 170]) {
      state = stepRepCounter(state, angle);
    }
    expect(state.reps).toBe(1);
    expect(state.phase).toBe("up");
  });

  it("counts curl reps across flexion-extension cycles", () => {
    let state = createRepCounterState("curl");
    for (const angle of [160, 110, 48, 95, 152, 50, 155]) {
      state = stepRepCounter(state, angle);
    }
    expect(state.reps).toBe(2);
  });

  it("detects device capabilities fail-silent when camera/WebGL is absent", () => {
    const caps = checkEdgePoseCapabilities();
    expect(typeof caps.supported).toBe("boolean");
    expect(caps.supported).toBe(false);
    expect(caps.reason).toBeTruthy();
  });
});
