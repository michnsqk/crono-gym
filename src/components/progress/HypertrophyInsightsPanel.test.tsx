/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { Exercise } from "@/types/supabase";
import type { AnalyticsSetInput } from "@/engines/hypertrophyAnalyticsEngine";
import { HypertrophyInsightsPanel } from "./HypertrophyInsightsPanel";

const MOCK_CATALOG: Exercise[] = [
  {
    id: "ex-bench",
    name: "Bench Press",
    name_es: "Press de banca",
    body_part: "chest",
    target: "pectorals",
    equipment: "barbell",
    gif_url: "",
    instructions: [],
    is_active: true,
    is_hidden: false,
  },
  {
    id: "ex-row",
    name: "Barbell Row",
    name_es: "Remo con barra",
    body_part: "back",
    target: "lats",
    equipment: "barbell",
    gif_url: "",
    instructions: [],
    is_active: true,
    is_hidden: false,
  },
];

vi.mock("@/hooks/useExerciseCatalog", () => ({
  useExerciseCatalog: () => ({
    exercises: MOCK_CATALOG,
    loading: false,
    error: null,
  }),
}));

afterEach(cleanup);

describe("HypertrophyInsightsPanel", () => {
  it("muestra '—' y microcopy honesto cuando no hay series (nunca 88% ni 94% inventados)", () => {
    render(<HypertrophyInsightsPanel sets={[]} workoutsThisMonth={6} />);

    expect(screen.getAllByText("—")).toHaveLength(2);
    expect(screen.getByText("Registra RPE en tus series")).toBeTruthy();
    expect(screen.getByText("Completa sesiones para calcular")).toBeTruthy();
    expect(screen.queryByText("88%")).toBeNull();
    expect(screen.queryByText("94%")).toBeNull();
  });

  it("muestra '—' en Calidad de Estímulo si las series no tienen RPE pero calcula Índice de Simetría real", () => {
    const setsWithoutRpe: AnalyticsSetInput[] = [
      {
        exerciseId: "ex-bench",
        weightKg: 80,
        reps: 8,
        rpe: null,
        isWarmup: false,
        dateIso: "2026-10-19T10:00:00.000Z",
      },
      {
        exerciseId: "ex-row",
        weightKg: 70,
        reps: 10,
        rpe: null,
        isWarmup: false,
        dateIso: "2026-10-19T10:05:00.000Z",
      },
      // Warmup con RPE NO cuenta como serie efectiva con RPE
      {
        exerciseId: "ex-bench",
        weightKg: 40,
        reps: 10,
        rpe: 8,
        isWarmup: true,
        dateIso: "2026-10-19T09:50:00.000Z",
      },
    ];

    render(<HypertrophyInsightsPanel sets={setsWithoutRpe} workoutsThisMonth={2} />);

    expect(screen.getByText("—")).toBeTruthy();
    expect(screen.getByText("Registra RPE en tus series")).toBeTruthy();
    expect(screen.queryByText("Completa sesiones para calcular")).toBeNull();
    // 1 push set vs 1 pull set -> simetría 100%
    expect(screen.getByText("100%")).toBeTruthy();
  });

  it("calcula y muestra porcentajes reales y proyecciones e1RM cuando existen series con RPE", () => {
    const realSets: AnalyticsSetInput[] = [
      {
        exerciseId: "ex-bench",
        weightKg: 80,
        reps: 8,
        rpe: 8,
        isWarmup: false,
        dateIso: "2026-10-05T10:00:00.000Z",
      },
      {
        exerciseId: "ex-bench",
        weightKg: 85,
        reps: 8,
        rpe: 6,
        isWarmup: false,
        dateIso: "2026-10-19T10:00:00.000Z",
      },
      {
        exerciseId: "ex-row",
        weightKg: 70,
        reps: 10,
        rpe: 9,
        isWarmup: false,
        dateIso: "2026-10-19T10:15:00.000Z",
      },
      {
        exerciseId: "ex-row",
        weightKg: 70,
        reps: 10,
        rpe: 8.5,
        isWarmup: false,
        dateIso: "2026-10-19T10:20:00.000Z",
      },
    ];

    render(<HypertrophyInsightsPanel sets={realSets} workoutsThisMonth={4} />);

    // 3 de 4 series con RPE >= 7 => 75%
    expect(screen.getByText("75%")).toBeTruthy();
    // 2 push, 2 pull => 100%
    expect(screen.getByText("100%")).toBeTruthy();
    expect(screen.queryByText("Registra RPE en tus series")).toBeNull();
    expect(screen.queryByText("Completa sesiones para calcular")).toBeNull();
    // Proyección e1RM visible para ambos ejercicios registrados
    expect(screen.getByText("Press de banca")).toBeTruthy();
    expect(screen.getByText("Remo con barra")).toBeTruthy();
    expect(screen.getAllByText(/30d:/)).toHaveLength(2);
  });
});
