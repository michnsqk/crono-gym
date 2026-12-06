import { describe, expect, it } from "vitest";
import { computeDoubleProgressionProposal } from "./cronosSmartEngine";

describe("computeDoubleProgressionProposal (Double Progression + RPE)", () => {
  it("increases weight snapped to plate inventory when rep cap is reached with RPE <= 8", () => {
    const proposal = computeDoubleProgressionProposal({
      previousSets: [
        { weightKg: 40, reps: 10, rpe: 5, setKind: "warmup", isWarmup: true },
        { weightKg: 80, reps: 12, rpe: 8, setKind: "normal", isWarmup: false },
      ],
      targetRepsMin: 8,
      targetRepsMax: 12,
      category: "barbell",
      barKg: 20,
      plateInventory: { 20: 1, 10: 1, 5: 1, 2.5: 1 },
    });

    expect(proposal).not.toBeNull();
    expect(proposal?.action).toBe("increase_weight");
    expect(proposal?.suggestedWeightKg).toBe(82.5);
    expect(proposal?.suggestedReps).toBe(8);
  });

  it("ignores heavy warmup sets when picking the best working set", () => {
    const proposal = computeDoubleProgressionProposal({
      previousSets: [
        { weightKg: 100, reps: 15, rpe: 6, setKind: "warmup", isWarmup: true },
        { weightKg: 60, reps: 10, rpe: 7.5, setKind: "normal", isWarmup: false },
      ],
      targetRepsMin: 8,
      targetRepsMax: 12,
      category: "machine",
    });

    expect(proposal?.previousWeightKg).toBe(60);
    expect(proposal?.action).toBe("add_rep");
    expect(proposal?.suggestedReps).toBe(11);
  });

  it("consolidates load when RPE >= 9 instead of pushing load higher", () => {
    const proposal = computeDoubleProgressionProposal({
      previousSets: [
        { weightKg: 70, reps: 12, rpe: 9.5, setKind: "normal" },
      ],
      targetRepsMin: 8,
      targetRepsMax: 12,
      category: "barbell",
    });

    expect(proposal?.action).toBe("consolidate");
    expect(proposal?.suggestedWeightKg).toBe(70);
    expect(proposal?.suggestedReps).toBe(12);
  });
});
