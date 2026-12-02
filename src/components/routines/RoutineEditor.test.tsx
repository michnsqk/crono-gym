/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import type { WorkspaceOutletContext } from "@/App";
import { RoutineEditor } from "./RoutineEditor";
import type { Exercise } from "@/types/supabase";
import { saveRoutine } from "@/lib/routines/saveRoutine";

const OUTLET_CONTEXT: WorkspaceOutletContext = {
  userId: "user-1",
  email: "user@example.com",
};

const MOCK_EXERCISE: Exercise = {
  id: "ex-1",
  name: "Press banca",
  name_es: null,
  body_part: "chest",
  target: "pectorals",
  equipment: "barbell",
  gif_url: "",
  instructions: [],
  is_active: true,
  is_hidden: false,
};

const MOCK_EXERCISE_2: Exercise = {
  id: "ex-2",
  name: "Extensión de tríceps",
  name_es: "Extensión de tríceps",
  body_part: "upper arms",
  target: "triceps",
  equipment: "cable",
  gif_url: "",
  instructions: [],
  is_active: true,
  is_hidden: false,
};

vi.mock("@/lib/routines/saveRoutine", () => ({
  saveRoutine: vi.fn().mockResolvedValue({ ok: true, routineId: "routine-1" }),
  flushSave: vi.fn().mockResolvedValue(true),
  subscribeSave: vi.fn(() => () => {}),
}));

vi.mock("@/lib/catalog/catalogLoader", () => ({
  loadCatalog: () => Promise.resolve([]),
}));

vi.mock("@/components/UnifiedExerciseSelectorSheet", () => ({
  UnifiedExerciseSelectorSheet: vi.fn(({
    isOpen,
    onSelectMultiple,
    onClose,
  }: {
    isOpen: boolean;
    onSelectMultiple: (exercises: Exercise[]) => void;
    onClose: () => void;
  }) => {
    if (!isOpen) return null;
    return (
      <div data-testid="mock-selector">
        <button
          data-testid="selector-confirm"
          onClick={() => {
            onSelectMultiple([MOCK_EXERCISE]);
            onClose();
          }}
        >
          Confirmar selección
        </button>
        <button
          data-testid="selector-confirm-two"
          onClick={() => {
            onSelectMultiple([MOCK_EXERCISE, MOCK_EXERCISE_2]);
            onClose();
          }}
        >
          Confirmar dos
        </button>
        <button data-testid="selector-cancel" onClick={onClose}>
          Cancelar
        </button>
      </div>
    );
  }),
}));

function renderEditor() {
  return render(
    <MemoryRouter initialEntries={["/rutinas"]}>
      <Routes>
        <Route path="/rutinas" element={<Outlet context={OUTLET_CONTEXT} />}>
          <Route index element={<RoutineEditor onClose={vi.fn()} />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("RoutineEditor", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("oculta el mapa muscular cuando hay 0 ejercicios y lo revela al agregar el primero", async () => {
    renderEditor();

    // Estado vacío: mensaje claro, sin siluetas FRONTAL/POSTERIOR
    expect(screen.getByTestId("muscle-map-empty-state")).toBeTruthy();
    expect(screen.getByText("Aquí se mostrarán los músculos a trabajar")).toBeTruthy();
    expect(screen.queryByText("FRONTAL")).toBeNull();
    expect(screen.queryByText("POSTERIOR")).toBeNull();

    // Agregar primer ejercicio
    fireEvent.click(screen.getByText("Añadir ejercicios a la sesión"));
    await waitFor(() => screen.getByTestId("mock-selector"));
    fireEvent.click(screen.getByTestId("selector-confirm"));

    // Se oculta el estado vacío y aparece el mapa anatómico + desglose + sugerencia de título
    await waitFor(() => {
      expect(screen.queryByTestId("muscle-map-empty-state")).toBeNull();
      expect(screen.getByText("FRONTAL")).toBeTruthy();
      expect(screen.getByText("POSTERIOR")).toBeTruthy();
      expect(screen.getByTestId("muscle-breakdown")).toBeTruthy();
      expect(screen.getByText(/Sugerencia: Pecho/)).toBeTruthy();
    });

    // Aplicar sugerencia de título en 1 toque
    fireEvent.click(screen.getByText(/Sugerencia: Pecho/));
    const titleInput = screen.getByLabelText("Nombre de la rutina") as HTMLInputElement;
    expect(titleInput.value).toBe("Pecho");
  });

  it("permite reordenar ejercicios con los botones subir y bajar", async () => {
    renderEditor();

    fireEvent.click(screen.getByText("Añadir ejercicios a la sesión"));
    await waitFor(() => screen.getByTestId("mock-selector"));
    fireEvent.click(screen.getByTestId("selector-confirm-two"));

    await waitFor(() => {
      expect(screen.getByText(/2 ejerc./)).toBeTruthy();
    });

    // Bajar el primer ejercicio (Press banca) -> ahora Extensión de tríceps queda primero
    const downButtons = screen.getAllByRole("button", { name: "Bajar ejercicio" });
    fireEvent.click(downButtons[0]);

    fireEvent.click(screen.getByRole("button", { name: /Guardar rutina/ }));
    await waitFor(() => expect(saveRoutine).toHaveBeenCalledTimes(1));

    const draft = vi.mocked(saveRoutine).mock.calls[0][1];
    expect(draft.days[0].exercises.map((e) => e.exercise.id)).toEqual(["ex-2", "ex-1"]);
  });

  it("guarda en modo individual con título corto ('ff') e invoca saveRoutine", async () => {
    renderEditor();

    const titleInput = screen.getByLabelText("Nombre de la rutina");
    fireEvent.change(titleInput, { target: { value: "ff" } });

    fireEvent.click(screen.getByText("Añadir ejercicios a la sesión"));
    await waitFor(() => screen.getByTestId("mock-selector"));
    fireEvent.click(screen.getByTestId("selector-confirm"));

    await waitFor(() => {
      expect(screen.getByText(/1 ejerc./)).toBeTruthy();
    });

    expect(saveRoutine).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Guardar rutina/ }));
    await waitFor(() => expect(saveRoutine).toHaveBeenCalledTimes(1));

    const call = vi.mocked(saveRoutine).mock.calls[0];
    expect(call[0]).toBe("user-1");
    expect(call[1].title).toBe("ff");
    expect(call[1].mode).toBe("single");
    expect(call[1].days).toHaveLength(1);
    expect(call[1].days[0].kind).toBe("training");
    expect(call[1].days[0].exercises).toHaveLength(1);
  });

  it("guarda ejercicios del martes en modo semanal y permite copiar el día al jueves", async () => {
    renderEditor();

    fireEvent.click(screen.getByRole("tab", { name: "Semanal" }));

    await waitFor(() => {
      const dayTabs = screen.getAllByRole("tab").filter((t) => t.getAttribute("aria-label"));
      expect(dayTabs).toHaveLength(7);
    });

    // Seleccionar martes (índice 1)
    const dayTabs = screen.getAllByRole("tab").filter((t) => t.getAttribute("aria-label"));
    fireEvent.click(dayTabs[1]);
    await waitFor(() => {
      const updated = screen.getAllByRole("tab").filter((t) => t.getAttribute("aria-label"));
      expect(updated[1].getAttribute("aria-selected")).toBe("true");
    });

    // Agregar ejercicio al martes
    fireEvent.click(screen.getByText("Añadir ejercicios a la sesión"));
    await waitFor(() => screen.getByTestId("mock-selector"));
    fireEvent.click(screen.getByTestId("selector-confirm"));

    await waitFor(() => {
      expect(screen.getByText("Copiar día")).toBeTruthy();
    });

    // Copiar martes al jueves (índice 3)
    fireEvent.click(screen.getByText("Copiar día"));
    fireEvent.click(screen.getByRole("button", { name: "Copiar a Jueves" }));

    fireEvent.click(screen.getByRole("button", { name: /Guardar rutina/ }));
    await waitFor(() => expect(saveRoutine).toHaveBeenCalledTimes(1));

    const call = vi.mocked(saveRoutine).mock.calls[0];
    const draft = call[1];
    expect(call[0]).toBe("user-1");
    expect(draft.title).toBe("Rutina Cronos");
    expect(draft.mode).toBe("weekly");
    expect(draft.days).toHaveLength(7);
    expect(draft.days[1].kind).toBe("training");
    expect(draft.days[1].exercises).toHaveLength(1);
    expect(draft.days[3].kind).toBe("training");
    expect(draft.days[3].exercises).toHaveLength(1);
    expect(draft.days[3].exercises[0].exercise.id).toBe("ex-1");
  });

  it("muestra vista calmada de descanso al activar el switch en modo semanal", async () => {
    renderEditor();

    fireEvent.click(screen.getByRole("tab", { name: "Semanal" }));
    const restCheckbox = screen.getByRole("checkbox");
    fireEvent.click(restCheckbox);

    await waitFor(() => {
      expect(screen.getByTestId("rest-day-card")).toBeTruthy();
      expect(screen.getByText("Día de descanso y recuperación")).toBeTruthy();
      expect(screen.queryByText("Añadir ejercicios a la sesión")).toBeNull();
    });
  });
});
