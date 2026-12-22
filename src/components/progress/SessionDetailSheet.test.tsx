/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { WorkoutHistory } from "./WorkoutHistory";
import type { RecentSession } from "@/hooks/useGymData";

vi.mock("@/hooks/useExerciseCatalog", () => ({
  useExerciseCatalog: () => ({
    exercises: [
      {
        id: "0043",
        name: "Barbell Full Squat",
        name_es: "Sentadilla con barra",
        body_part: "upper legs",
        target: "quads",
        equipment: "barbell",
        gif_url: "",
        instructions: [],
        is_active: true,
        is_hidden: false,
      },
    ],
  }),
}));

afterEach(cleanup);

const SAMPLE_SESSION: RecentSession = {
  id: "log-1",
  started_at: "2026-12-20T10:00:00.000Z",
  completed_at: "2026-12-20T10:48:00.000Z",
  routine_id: "rot-1",
  routineTitle: "Pierna A",
  notes: "Rodillas sin molestia",
  sets: 2,
  volume: 1600,
  details: [
    {
      exerciseId: "0043",
      setNumber: 1,
      weight: 100,
      reps: 8,
      rpe: 8,
      isWarmup: false,
    },
    {
      exerciseId: "0043",
      setNumber: 2,
      weight: 100,
      reps: 8,
      rpe: 9,
      isWarmup: false,
    },
  ],
};

describe("WorkoutHistory + SessionDetailSheet", () => {
  it("abre el inspector de sesión al tocar una fila y dispara Repetir sesión hoy con los ejercicios", () => {
    const onRepeat = vi.fn();
    render(<WorkoutHistory recent={[SAMPLE_SESSION]} onRepeatSession={onRepeat} />);

    fireEvent.click(screen.getByRole("button", { name: "Ver detalle de Pierna A" }));

    const dialog = screen.getByRole("dialog", { name: "Detalle de sesión: Pierna A" });
    expect(within(dialog).getByText("Sentadilla con barra")).toBeTruthy();
    expect(within(dialog).getByText("Rodillas sin molestia")).toBeTruthy();
    expect(within(dialog).getByText("RPE 9")).toBeTruthy();

    fireEvent.click(within(dialog).getByRole("button", { name: "Repetir sesión hoy" }));

    expect(onRepeat).toHaveBeenCalledTimes(1);
    const [, planned] = onRepeat.mock.calls[0];
    expect(planned).toHaveLength(1);
    expect(planned[0].exercise.id).toBe("0043");
    expect(planned[0].target_sets).toBe(2);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
