import { describe, expect, it } from "vitest";
import {
  computeWeeklyMuscleFatigue,
  detectDeloadNeed,
  type FatigueExerciseMeta,
} from "./useFatigueAnalytics";

describe("useFatigueAnalytics pure helpers", () => {
  it("computes 7-day muscle fatigue excluding warmups and classifying levels", () => {
    const now = Date.parse("2026-12-06T12:00:00.000Z");
    const lookup = new Map<string, FatigueExerciseMeta>([
      ["bench", { id: "bench", target: "pectorals", body_part: "chest" }],
      ["curl", { id: "curl", target: "biceps", body_part: "upper arms" }],
    ]);

    const sets = [
      // 16 working chest sets inside 7d -> overloaded
      ...Array.from({ length: 16 }, () => ({
        exerciseId: "bench",
        performedAt: "2026-12-05T10:00:00.000Z",
        weight: 80,
        reps: 8,
        rpe: 8,
        setKind: "normal",
      })),
      // 2 warmups inside 7d -> ignored
      ...Array.from({ length: 2 }, () => ({
        exerciseId: "bench",
        performedAt: "2026-12-05T10:00:00.000Z",
        weight: 40,
        reps: 8,
        rpe: 5,
        setKind: "warmup",
      })),
      // 6 biceps sets inside 7d -> optimal
      ...Array.from({ length: 6 }, () => ({
        exerciseId: "curl",
        performedAt: "2026-12-04T10:00:00.000Z",
        weight: 15,
        reps: 12,
        rpe: 8,
        setKind: "normal",
      })),
      // Old set (>7d) -> ignored
      {
        exerciseId: "curl",
        performedAt: "2026-11-20T10:00:00.000Z",
        weight: 15,
        reps: 12,
        rpe: 8,
        setKind: "normal",
      },
    ];

    const res = computeWeeklyMuscleFatigue(sets, lookup, now);
    expect(res.totalSets7d).toBe(22);

    const chest = res.muscles.find((m) => m.slug === "chest");
    const biceps = res.muscles.find((m) => m.slug === "biceps");
    const calves = res.muscles.find((m) => m.slug === "calves");

    expect(chest?.effectiveSets).toBe(16);
    expect(chest?.level).toBe("overloaded");
    expect(biceps?.effectiveSets).toBe(6);
    expect(biceps?.level).toBe("optimal");
    expect(calves?.level).toBe("recovered");
  });

  it("triggers deload recommendation after 3+ high-RPE weeks or e1RM decline", () => {
    const rec = detectDeloadNeed(
      [
        { weekKey: "W-0", avgRpe: 9.2, avgE1rm: 92, workingSets: 24 },
        { weekKey: "W-1", avgRpe: 9.0, avgE1rm: 98, workingSets: 24 },
        { weekKey: "W-2", avgRpe: 9.1, avgE1rm: 100, workingSets: 24 },
      ],
      [],
    );

    expect(rec.needsDeload).toBe(true);
    expect(rec.reasons.length).toBeGreaterThanOrEqual(2);
    expect(rec.loadReductionPct).toBe(15);
    expect(rec.volumeReductionPct).toBe(40);
  });

  it("does not trigger deload for healthy moderate-RPE progression", () => {
    const rec = detectDeloadNeed(
      [
        { weekKey: "W-0", avgRpe: 8.0, avgE1rm: 104, workingSets: 18 },
        { weekKey: "W-1", avgRpe: 7.8, avgE1rm: 102, workingSets: 18 },
        { weekKey: "W-2", avgRpe: 7.5, avgE1rm: 100, workingSets: 18 },
      ],
      [{ soreness: 2, energy: 4 }],
    );

    expect(rec.needsDeload).toBe(false);
    expect(rec.reasons).toHaveLength(0);
  });
});
