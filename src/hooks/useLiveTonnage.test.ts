import { describe, expect, it } from "vitest";
import type { DraftExercise } from "@/lib/offlineStore";
import type { PreviousPerformance } from "@/lib/overload";
import type { Exercise } from "@/types/supabase";
import { computeEpley1Rm, computeLiveTonnage } from "./useLiveTonnage";

function fakeExercise(id: string): Exercise {
  return {
    id,
    name: "Bench Press",
    name_es: "Press de banca",
    body_part: "chest",
    equipment: "barbell",
    gif_url: "",
    instructions: [],
    is_active: true,
    is_hidden: false,
    target: "pectorals",
  };
}

describe("useLiveTonnage helpers", () => {
  it("computes Epley 1RM accurately for single and multi-rep sets", () => {
    expect(computeEpley1Rm(100, 1)).toBe(100);
    expect(computeEpley1Rm(100, 10)).toBe(133);
    expect(computeEpley1Rm(0, 8)).toBe(0);
  });

  it("sums working tonnage excluding warmups and calculates delta vs previous session", () => {
    const items: DraftExercise[] = [
      {
        key: "k1",
        exercise: fakeExercise("ex-1"),
        restSeconds: 90,
        sets: [
          { set_number: 1, weight: "50", reps: "8", rpe: "5", completed: true, kind: "warmup" },
          { set_number: 2, weight: "100", reps: "8", rpe: "8", completed: true, kind: "normal" },
          { set_number: 3, weight: "100", reps: "8", rpe: "9", completed: true, kind: "normal" },
          { set_number: 4, weight: "100", reps: "8", rpe: "", completed: false, kind: "normal" },
        ],
      },
    ];

    const performance: Record<string, PreviousPerformance> = {
      "ex-1": {
        bestSet: { weight: 80, reps: 8, rpe: 8, is_warmup: false },
        allTimeBest: { weight: 90, reps: 5, rpe: 9, is_warmup: false }, // e1RM = 105
        lastSetCount: 2,
        lastPerformedAt: "2026-12-01T10:00:00.000Z",
        history: [
          {
            performedAt: "2026-12-01T10:00:00.000Z",
            bestSet: { weight: 80, reps: 8, rpe: 8, is_warmup: false },
            topRpe: 8,
            setCount: 2, // previous tonnage = 80 * 8 * 2 = 1280
          },
        ],
      },
    };

    const res = computeLiveTonnage(items, performance);

    expect(res.completedWorkingSets).toBe(2);
    expect(res.currentTonnageKg).toBe(1600);
    expect(res.previousTonnageKg).toBe(1280);
    expect(res.deltaKg).toBe(320);

    // Warmup never gets PR or e1RM badge
    expect(res.setMetricsByKey["k1:0"]).toEqual({ e1rmKg: null, isPr: false });
    // First working set 100x8 -> e1RM 127 > historical 105 -> PR!
    expect(res.setMetricsByKey["k1:1"]).toEqual({ e1rmKg: 127, isPr: true });
    // Second identical set 100x8 ties sessionBestSoFar (127), does not re-trigger PR
    expect(res.setMetricsByKey["k1:2"]).toEqual({ e1rmKg: 127, isPr: false });
  });
});
