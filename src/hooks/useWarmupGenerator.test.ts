import { describe, expect, it } from "vitest";
import { buildWarmupSetEntries } from "./useWarmupGenerator";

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
