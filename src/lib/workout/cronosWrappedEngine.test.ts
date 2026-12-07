import { describe, expect, it } from "vitest";
import {
  buildMonthlyWrappedSummary,
  getTonnageEquivalence,
} from "./cronosWrappedEngine";

describe("cronosWrappedEngine", () => {
  it("computes real-object tonnage equivalences across weight scales", () => {
    expect(getTonnageEquivalence(0).count).toBe(0);
    expect(getTonnageEquivalence(2300).label).toBe("auto compacto");
    expect(getTonnageEquivalence(2300).count).toBe(2);
    expect(getTonnageEquivalence(10800).label).toBe("elefante africano");
    expect(getTonnageEquivalence(82000).label).toBe("Boeing 737");
  });

  it("summarizes only the target month sessions, top muscles, and best lift", () => {
    const summary = buildMonthlyWrappedSummary(
      [
        {
          id: "l1",
          completedAt: "2026-12-03T18:00:00Z",
          volumeKg: 4200,
          muscles: ["Pecho", "Tríceps"],
          bestExercise: "Press Banca",
          bestWeightKg: 100,
          bestReps: 5,
        },
        {
          id: "l2",
          completedAt: "2026-12-05T18:00:00Z",
          volumeKg: 5800,
          muscles: ["Pecho", "Espalda"],
          bestExercise: "Sentadilla",
          bestWeightKg: 140,
          bestReps: 3,
        },
        {
          id: "old",
          completedAt: "2026-11-15T18:00:00Z",
          volumeKg: 9999,
          muscles: ["Pierna"],
          bestExercise: "Peso Muerto",
          bestWeightKg: 200,
          bestReps: 1,
        },
      ],
      new Date("2026-12-06T00:00:00Z"),
    );

    expect(summary.sessionsCount).toBe(2);
    expect(summary.totalVolumeKg).toBe(10000);
    expect(summary.topMuscles[0]).toEqual({ muscle: "Pecho", count: 2 });
    expect(summary.bestLift?.exercise).toBe("Sentadilla");
    expect(summary.bestLift?.weightKg).toBe(140);
  });
});
