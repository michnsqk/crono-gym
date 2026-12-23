/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ExerciseStage, type ExerciseStageProps } from "./ExerciseStage";
import type { Exercise } from "@/types/supabase";
import type { ExerciseRankResult } from "@/lib/workout/cronosSmartEngine";

afterEach(cleanup);

const MOCK_EXERCISE: Exercise = {
  id: "0043",
  name: "Sentadilla trasera",
  name_es: "Sentadilla trasera",
  body_part: "upper legs",
  target: "quads",
  equipment: "barbell",
  gif_url: "",
  instructions: [],
  is_active: true,
  is_hidden: false,
} as Exercise;

const MOCK_RANK: ExerciseRankResult = {
  currentRank: {
    tier: "Oro",
    colorHex: "#FFD60A",
    minRatio: 1.25,
    maxRatio: 1.5,
  },
  nextRank: {
    tier: "Platino",
    colorHex: "#64D2FF",
    minRatio: 1.5,
    maxRatio: 1.75,
  },
  progressPct: 45,
  estimated1RmKg: 120,
  ratio: 1.35,
  isBodyweight: false,
} as unknown as ExerciseRankResult;

function renderStage(overrides: Partial<ExerciseStageProps> = {}) {
  const props: ExerciseStageProps = {
    exercise: MOCK_EXERCISE,
    completedSets: 1,
    totalSets: 3,
    lastSessionShort: "Ant: 90×8",
    equipment: null,
    locationLabel: "Rack olímpico",
    guidesOpen: false,
    onToggleGuides: vi.fn(),
    onDemo: vi.fn(),
    onAdvance: vi.fn(),
    onChangeExercise: vi.fn(),
    onAdjustEquipment: vi.fn(),
    rank: MOCK_RANK,
    onOpenRank: vi.fn(),
    restSeconds: 90,
    onAdjustRest: vi.fn(),
    onAddWarmup: vi.fn(),
    onOpenBiomechanics: vi.fn(),
    onOpenPlates: vi.fn(),
    onRequestSpot: vi.fn(),
    onReportMachine: vi.fn(),
    ...overrides,
  };
  return { ...render(<ExerciseStage {...props} />), props };
}

describe("workout/active/ExerciseStage", () => {
  it("muestra exactamente 1 fila compacta de 3 cápsulas principales (descanso, notas, más)", () => {
    const { props } = renderStage();

    const toolbar = screen.getByRole("toolbar", { name: "Acciones del ejercicio" });
    const buttons = within(toolbar).getAllByRole("button");
    expect(buttons).toHaveLength(3);

    fireEvent.click(within(toolbar).getByRole("button", { name: /Ajustar descanso \(01:30\)/ }));
    expect(props.onAdjustRest).toHaveBeenCalledTimes(1);

    fireEvent.click(within(toolbar).getByRole("button", { name: "Avance" }));
    expect(props.onAdvance).toHaveBeenCalledTimes(1);
  });

  it("colapsa por defecto las instrucciones y el ajuste fijo en el acordeón Instrucciones y ajuste", () => {
    const onChangeStationNote = vi.fn();
    renderStage({
      cues: ["Mantén el pecho alto", "Baja controlado", "Empuja con talones"],
      stationNote: "Rack 2 · pin 5",
      onChangeStationNote,
    });

    const toggle = screen.getByRole("button", { name: /Instrucciones y ajuste/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(/Mantén el pecho alto/)).toBeNull();
    expect(screen.queryByLabelText("Ajuste físico de la estación")).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/Mantén el pecho alto/)).toBeTruthy();
    const noteInput = screen.getByLabelText("Ajuste físico de la estación") as HTMLInputElement;
    expect(noteInput.value).toBe("Rack 2 · pin 5");

    fireEvent.change(noteInput, { target: { value: "Rack 2 · pin 6" } });
    expect(onChangeStationNote).toHaveBeenCalledWith("Rack 2 · pin 6");
  });

  it("abre el bottom sheet estilo iOS al tocar Más y ejecuta las acciones secundarias cerrando el menú", () => {
    const { props } = renderStage();

    fireEvent.click(screen.getByRole("button", { name: "Más herramientas" }));
    const sheet = screen.getByRole("dialog", { name: "Herramientas del ejercicio" });

    fireEvent.click(within(sheet).getByRole("button", { name: "Tutorial" }));
    expect(props.onDemo).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog", { name: "Herramientas del ejercicio" })).toBeNull();

    // Reabrir y probar Calculadora de discos, Reemplazar y Reportar falla
    fireEvent.click(screen.getByRole("button", { name: "Más herramientas" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Herramientas del ejercicio" })).getByRole(
        "button",
        { name: "Calculadora de discos" },
      ),
    );
    expect(props.onOpenPlates).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Más herramientas" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Herramientas del ejercicio" })).getByRole(
        "button",
        { name: "Reemplazar" },
      ),
    );
    expect(props.onChangeExercise).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Más herramientas" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Herramientas del ejercicio" })).getByRole(
        "button",
        { name: "Reportar falla en esta máquina" },
      ),
    );
    expect(props.onReportMachine).toHaveBeenCalledTimes(1);
  });

  it("cierra el bottom sheet con Escape", () => {
    renderStage();

    fireEvent.click(screen.getByRole("button", { name: "Más herramientas" }));
    expect(screen.getByRole("dialog", { name: "Herramientas del ejercicio" })).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Herramientas del ejercicio" })).toBeNull();
  });
});
