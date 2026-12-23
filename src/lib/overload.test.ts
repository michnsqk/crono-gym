import { describe, expect, it } from "vitest";
import {
  assessReadiness,
  brzycki,
  detectStall,
  estimateHybrid1RM,
  muscleGroupOf,
  repRangeFor,
  resolveMicroIncrementKg,
  snapWeightForEquipment,
  suggestNextTarget,
  type PreviousPerformance,
  type SessionSummary,
} from "./overload";
import { computeDoubleProgressionProposal } from "./workout/cronosSmartEngine";
import type { PlateInventory } from "./workout/weightUtils";

const GYM_INVENTORY: PlateInventory = { 25: 2, 20: 4, 15: 2, 10: 4, 5: 4, 2.5: 4, 1.25: 4 };

function makeSession(weight: number | null, reps: number, rpe: number | null = 8): SessionSummary {
  return {
    performedAt: "2026-12-20T10:00:00Z",
    bestSet: { weight, reps, rpe, is_warmup: false },
    topRpe: rpe,
    setCount: 3,
  };
}

describe("overload v3 engine", () => {
  it("computes exact 1RM at 1 rep, hybrid Brzycki+Epley for 2-5 reps, and flags >10 reps", () => {
    expect(estimateHybrid1RM(100, 1)).toEqual({ kg: 100, formula: "exact", confident: true });
    const fiveRep = estimateHybrid1RM(100, 5);
    expect(fiveRep.formula).toBe("hybrid_brzycki_epley");
    expect(fiveRep.confident).toBe(true);
    expect(fiveRep.kg).toBeCloseTo(0.6 * brzycki(100, 5) + 0.4 * (100 * (1 + 5 / 30)), 0);

    const eightRep = estimateHybrid1RM(100, 8);
    expect(eightRep.formula).toBe("epley");
    expect(eightRep.kg).toBeCloseTo(126.7, 1);

    const fifteenRep = estimateHybrid1RM(60, 15);
    expect(fifteenRep.confident).toBe(false);
  });

  it("maps waist to core with 12-20 rep range instead of lower legs", () => {
    expect(muscleGroupOf({ body_part: "waist" })).toBe("core");
    expect(repRangeFor({ body_part: "waist" })).toEqual({ min: 12, max: 20 });
  });

  it("never snaps dumbbells to barbell 20kg floor in double progression", () => {
    const prop = computeDoubleProgressionProposal({
      previousSets: [{ weightKg: 14, reps: 12, rpe: 7.5 }],
      targetRepsMin: 8,
      targetRepsMax: 12,
      category: "dumbbell",
      barKg: 20,
      plateInventory: GYM_INVENTORY,
    });
    expect(prop).not.toBeNull();
    expect(prop?.action).toBe("increase_weight");
    expect(prop?.suggestedWeightKg).toBe(16);
    expect(prop?.suggestedReps).toBe(8);
  });

  it("resolves equipment-specific micro increments and snaps cleanly", () => {
    expect(
      resolveMicroIncrementKg({
        category: "barbell",
        muscleGroup: "arms",
        currentWeightKg: 30,
        useHalfPlates: true,
      }),
    ).toBe(1.25);
    expect(
      resolveMicroIncrementKg({ category: "dumbbell", currentWeightKg: 28 }),
    ).toBe(4);
    expect(
      snapWeightForEquipment(15.3, { category: "dumbbell", barKg: 20, plateInventory: GYM_INVENTORY }),
    ).toBe(16);
  });

  it("supports bodyweight double progression and RPE 9.5 deload", () => {
    const bw = computeDoubleProgressionProposal({
      previousSets: [{ weightKg: 0, reps: 10, rpe: 7.5 }],
      targetRepsMin: 8,
      targetRepsMax: 12,
      category: "bodyweight",
    });
    expect(bw?.action).toBe("add_rep");
    expect(bw?.suggestedReps).toBe(11);

    const bwHard = computeDoubleProgressionProposal({
      previousSets: [{ weightKg: 0, reps: 12, rpe: 10 }],
      targetRepsMin: 8,
      targetRepsMax: 12,
      category: "bodyweight",
    });
    expect(bwHard?.action).toBe("deload");
    expect(bwHard?.suggestedReps).toBe(10);
  });

  it("triggers protective deload on fatigued readiness and differentiates stall types", () => {
    expect(assessReadiness({ energy: 2, sleepHours: 5, soreness: 4 }).level).toBe("fatigued");

    const fatiguedProp = computeDoubleProgressionProposal({
      previousSets: [{ weightKg: 100, reps: 12, rpe: 7.5 }],
      targetRepsMin: 8,
      targetRepsMax: 12,
      category: "barbell",
      readiness: { energy: 2, sleepHours: 5, soreness: 4 },
    });
    expect(fatiguedProp?.action).toBe("deload");
    expect(fatiguedProp?.suggestedWeightKg).toBeLessThan(100);

    const fatigueStall = detectStall([
      makeSession(80, 8, 9),
      makeSession(80, 8, 9),
      makeSession(80, 8, 8.5),
    ]);
    expect(fatigueStall.stalled).toBe(true);
    expect(fatigueStall.stallType).toBe("fatigue_deload");

    const repRangeStall = detectStall([
      makeSession(80, 8, 7.5),
      makeSession(80, 8, 7.5),
      makeSession(80, 8, 7.5),
    ]);
    expect(repRangeStall.stalled).toBe(true);
    expect(repRangeStall.stallType).toBe("rep_range_shift");
  });

  it("increases load when lastReps exceeds repRange.max with manageable RPE", () => {
    const perf: PreviousPerformance = {
      bestSet: { weight: 60, reps: 15, rpe: 7.5, is_warmup: false },
      allTimeBest: { weight: 60, reps: 15, rpe: 7.5, is_warmup: false },
      lastSetCount: 3,
      lastPerformedAt: "2026-12-21T10:00:00Z",
      history: [makeSession(60, 15, 7.5)],
    };
    const next = suggestNextTarget(perf, {
      repRange: { min: 8, max: 12 },
      increment: 2.5,
      now: new Date("2026-12-23T10:00:00Z"),
    });
    expect(next.decision).toBe("increase");
    expect(next.weight).toBe(62.5);
    expect(next.reps).toBe(8);
  });
});
