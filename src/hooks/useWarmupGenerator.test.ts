import { describe, expect, it } from "vitest";
import type { PlateInventory } from "@/lib/workout/weightUtils";
import { buildSmartWarmupPlan, buildWarmupSetEntries } from "./useWarmupGenerator";

const GYM_INVENTORY: PlateInventory = { 25: 2, 20: 4, 15: 2, 10: 4, 5: 4, 2.5: 4, 1.25: 4 };

describe("buildWarmupSetEntries", () => {
  it("builds a 50% / 70% / 85% warmup ramp rounded to 2.5 kg increments when no plate inventory is given", () => {
    const sets = buildWarmupSetEntries({ targetWeightKg: 100 });

    expect(sets).toHaveLength(3);
    expect(sets.map((s) => s.weight)).toEqual(["50", "70", "85"]);
    expect(sets.map((s) => s.reps)).toEqual(["8", "5", "3"]);
    expect(sets.every((s) => s.kind === "warmup" && !s.completed)).toBe(true);
  });

  it("snaps weights to loadable plates when inventory is provided and deduplicates steps", () => {
    const sets = buildWarmupSetEntries({
      targetWeightKg: 60,
      barKg: 20,
      inventory: { 20: 1, 10: 1, 5: 1, 2.5: 1 },
    });

    expect(sets.length).toBeGreaterThanOrEqual(2);
    expect(sets.length).toBeLessThanOrEqual(3);
    const weights = sets.map((s) => Number(s.weight));
    expect(new Set(weights).size).toBe(weights.length);
    for (const w of weights) {
      expect(w).toBeGreaterThanOrEqual(20);
      expect(w).toBeLessThan(60);
    }
  });

  it("returns an empty list for zero or invalid weights", () => {
    expect(buildWarmupSetEntries({ targetWeightKg: 0 })).toEqual([]);
    expect(buildWarmupSetEntries({ targetWeightKg: -10 })).toEqual([]);
    expect(buildWarmupSetEntries({ targetWeightKg: Number.NaN })).toEqual([]);
  });
});

describe("buildSmartWarmupPlan (equipment-aware & zero-dead-end)", () => {
  it("generates empty-bar technical protocol for barbell with 0 kg entered instead of failing", () => {
    const plan = buildSmartWarmupPlan({
      enteredWeightKg: 0,
      category: "barbell",
      barKg: 20,
      inventory: GYM_INVENTORY,
    });
    expect(plan.source).toBe("empty_bar_protocol");
    expect(plan.entries).toHaveLength(2);
    expect(plan.entries.map((e) => e.weight)).toEqual(["20", "20"]);
    expect(plan.steps.map((s) => s.restSeconds)).toEqual([45, 60]);
  });

  it("falls back to previousBestKg when entered weight is 0 and produces 4-step PAP ramp for >= 80 kg", () => {
    const plan = buildSmartWarmupPlan({
      enteredWeightKg: 0,
      previousBestKg: 100,
      category: "barbell",
      barKg: 20,
      inventory: GYM_INVENTORY,
    });
    expect(plan.source).toBe("previous_best");
    expect(plan.entries.length).toBeGreaterThanOrEqual(3);
    expect(plan.steps[plan.steps.length - 1].restSeconds).toBe(90);
  });

  it("does NOT apply barbell 20kg floor to light dumbbells (14 kg) or cables (20 kg)", () => {
    const dbPlan = buildSmartWarmupPlan({
      enteredWeightKg: 14,
      category: "dumbbell",
      barKg: 20,
      inventory: GYM_INVENTORY,
    });
    expect(dbPlan.entries).toHaveLength(1);
    expect(Number(dbPlan.entries[0].weight)).toBeLessThan(14);
    expect(Number(dbPlan.entries[0].weight) % 2).toBe(0);

    const cablePlan = buildSmartWarmupPlan({
      enteredWeightKg: 20,
      category: "cable",
      barKg: 20,
      inventory: GYM_INVENTORY,
    });
    expect(cablePlan.entries).toHaveLength(1);
    expect(Number(cablePlan.entries[0].weight)).toBe(10);
  });

  it("handles bodyweight and already-warm muscle with single fast transition set", () => {
    const bw = buildSmartWarmupPlan({
      enteredWeightKg: 0,
      category: "bodyweight",
      isBodyweight: true,
    });
    expect(bw.source).toBe("bodyweight_activation");
    expect(bw.entries).toHaveLength(2);

    const warm = buildSmartWarmupPlan({
      enteredWeightKg: 100,
      category: "barbell",
      musclePreviouslyWorked: true,
      barKg: 20,
      inventory: GYM_INVENTORY,
    });
    expect(warm.entries).toHaveLength(1);
    expect(warm.steps[0].restSeconds).toBe(60);
  });
});
