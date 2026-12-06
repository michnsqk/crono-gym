import { describe, expect, it } from "vitest";
import type { DraftExercise } from "@/lib/offlineStore";
import type { Exercise } from "@/types/supabase";
import { adaptSessionForReadiness } from "./adaptiveSessionEngine";

function makeEx(
  id: string,
  nameEs: string,
  bodyPart: string,
  target: string,
  pattern: string,
): Exercise {
  return {
    id,
    name: nameEs,
    name_es: nameEs,
    body_part: bodyPart,
    target,
    movement_pattern: pattern,
    equipment: "machine",
    gif_url: "",
    instructions: [],
    is_active: true,
    is_hidden: false,
  };
}

function makeDraftItem(key: string, exercise: Exercise, setCount: number): DraftExercise {
  return {
    key,
    exercise,
    restSeconds: 90,
    sets: Array.from({ length: setCount }, (_, i) => ({
      set_number: i + 1,
      weight: "60",
      reps: "10",
      rpe: "8",
      completed: false,
      kind: "normal" as const,
    })),
  };
}

describe("adaptiveSessionEngine", () => {
  it("trims accessory volume for a 30-minute time budget while keeping compounds and original routine untouched", () => {
    const squat = makeEx("ex-1", "Sentadilla en Multipower", "upper legs", "quads", "squat");
    const press = makeEx("ex-2", "Press Inclinado en Máquina", "chest", "pectorals", "push");
    const curl = makeEx("ex-3", "Curl de bíceps en polea", "upper arms", "biceps", "isolation");
    const calf = makeEx("ex-4", "Elevación de talones sentado", "lower legs", "calves", "isolation");

    const originalItems = [
      makeDraftItem("k1", squat, 4),
      makeDraftItem("k2", press, 4),
      makeDraftItem("k3", curl, 4),
      makeDraftItem("k4", calf, 4),
    ];

    const plan = adaptSessionForReadiness({
      items: originalItems,
      availableMinutes: 30,
      jointDiscomfort: [],
      catalog: [],
    });

    expect(plan.estimatedMinutes).toBeLessThanOrEqual(30);
    expect(plan.trimmedSetsCount + plan.droppedExercisesCount).toBeGreaterThan(0);
    // Primary compounds remain in session
    expect(plan.adaptedItems.some((i) => i.exercise.id === "ex-1")).toBe(true);
    // Original template input was never mutated
    expect(originalItems).toHaveLength(4);
    expect(originalItems[2].sets).toHaveLength(4);
  });

  it("swaps conflicting exercises when shoulder discomfort is reported", () => {
    const militaryPress = makeEx("ex-ohp", "Press Militar con Barra", "shoulders", "delts", "overhead_push");
    const lateralRaise = makeEx("ex-safe", "Elevaciones laterales en máquina", "shoulders", "delts", "isolation");

    const plan = adaptSessionForReadiness({
      items: [makeDraftItem("k1", militaryPress, 3)],
      availableMinutes: 60,
      jointDiscomfort: ["shoulder"],
      catalog: [militaryPress, lateralRaise],
    });

    expect(plan.swaps).toHaveLength(1);
    expect(plan.adaptedItems[0].exercise.id).toBe("ex-safe");
  });
});
