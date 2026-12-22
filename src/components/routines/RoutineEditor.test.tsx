/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

const MOCK_REPLACEMENT: Exercise = {
  id: "ex-3",
  name: "Press inclinado en máquina",
  name_es: "Press inclinado en máquina",
  body_part: "chest",
  target: "pectorals",
  equipment: "leverage machine",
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
    mode,
    onSelectSingle,
    onSelectMultiple,
    onClose,
  }: {
    isOpen: boolean;
    mode: "single" | "multiple";
    onSelectSingle?: (exercise: Exercise) => void;
    onSelectMultiple?: (exercises: Exercise[]) => void;
    onClose: () => void;
  }) => {
    if (!isOpen) return null;
    return (
      <div data-testid="mock-selector" data-mode={mode}>
        {mode === "single" ? (
          <button
            data-testid="selector-replace"
            onClick={() => {
              onSelectSingle?.(MOCK_REPLACEMENT);
              onClose();
            }}
          >
            Reemplazar ejercicio
          </button>
        ) : (
          <>
            <button
              data-testid="selector-confirm"
              onClick={() => {
                onSelectMultiple?.([MOCK_EXERCISE]);
                onClose();
              }}
            >
              Confirmar selección
            </button>
            <button
              data-testid="selector-confirm-two"
              onClick={() => {
                onSelectMultiple?.([MOCK_EXERCISE, MOCK_EXERCISE_2]);
                onClose();
              }}
            >
              Confirmar dos
            </button>
          </>
        )}
        <button data-testid="selector-cancel" onClick={onClose}>
          Cancelar
        </button>
      </div>
    );
  }),
}));

function renderEditor(onClose = vi.fn()) {
  return {
    onClose,
    ...render(
      <MemoryRouter initialEntries={["/rutinas"]}>
        <Routes>
          <Route path="/rutinas" element={<Outlet context={OUTLET_CONTEXT} />}>
            <Route index element={<RoutineEditor onClose={onClose} />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    ),
  };
}

describe("RoutineEditor", () => {
  beforeEach(() => {
    vi.mocked(saveRoutine).mockResolvedValue({ ok: true, routineId: "routine-1" });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("oculta el mapa muscular cuando hay 0 ejercicios y lo revela al agregar el primero", async () => {
    renderEditor();

    expect(screen.getByTestId("muscle-map-empty-state")).toBeTruthy();
    expect(screen.getByText("Aquí se mostrarán los músculos a trabajar")).toBeTruthy();
    expect(
      screen.getByText("Selecciona un ejercicio para visualizar las zonas activas."),
    ).toBeTruthy();
    expect(screen.queryByText("FRONTAL")).toBeNull();
    expect(screen.queryByText("POSTERIOR")).toBeNull();

    fireEvent.click(screen.getByText("Añadir ejercicios a la sesión"));
    await waitFor(() => screen.getByTestId("mock-selector"));
    fireEvent.click(screen.getByTestId("selector-confirm"));

    await waitFor(() => {
      expect(screen.queryByTestId("muscle-map-empty-state")).toBeNull();
      expect(screen.getByText("FRONTAL")).toBeTruthy();
      expect(screen.getByText("POSTERIOR")).toBeTruthy();
      expect(screen.getByTestId("muscle-breakdown")).toBeTruthy();
      expect(screen.getByText(/Sugerencia: Pecho/)).toBeTruthy();
    });

    fireEvent.click(screen.getByText(/Sugerencia: Pecho/));
    const titleInput = screen.getByLabelText("Nombre de la rutina") as HTMLInputElement;
    expect(titleInput.value).toBe("Pecho");
  });

  it("carga una plantilla rápida Push en 1 toque con máquinas reales del gym", async () => {
    renderEditor();

    fireEvent.click(screen.getByRole("button", { name: "Cargar plantilla Push" }));

    await waitFor(() => {
      expect(screen.queryByTestId("muscle-map-empty-state")).toBeNull();
      expect(screen.getByText(/4 ejerc./)).toBeTruthy();
    });

    const titleInput = screen.getByLabelText("Nombre de la rutina") as HTMLInputElement;
    expect(titleInput.value).toBe("Empuje (Push)");
  });

  it("soporta superseries (A1/A2), presets de rango de reps y reemplazo sin perder configuración", async () => {
    renderEditor();

    fireEvent.click(screen.getByText("Añadir ejercicios a la sesión"));
    await waitFor(() => screen.getByTestId("mock-selector"));
    fireEvent.click(screen.getByTestId("selector-confirm-two"));

    await waitFor(() => {
      expect(screen.getByText(/2 ejerc./)).toBeTruthy();
    });

    // Aplicar preset 4–6 Fuerza al primer ejercicio
    const forcePresets = screen.getAllByText("4–6 Fuerza");
    fireEvent.click(forcePresets[0]);
    expect(screen.getByText("4–6")).toBeTruthy();

    // Enlazar superserie A1/A2
    const supersetButtons = screen.getAllByRole("button", { name: "Enlazar superserie" });
    fireEvent.click(supersetButtons[0]);

    await waitFor(() => {
      expect(screen.getByText("SUPERSERIE A1")).toBeTruthy();
      expect(screen.getByText("SUPERSERIE A2")).toBeTruthy();
    });

    // Reemplazar primer ejercicio conservando series/reps/superserie
    const replaceButtons = screen.getAllByRole("button", { name: "Cambiar ejercicio" });
    fireEvent.click(replaceButtons[0]);
    await waitFor(() => expect(screen.getByTestId("mock-selector").getAttribute("data-mode")).toBe("single"));
    fireEvent.click(screen.getByTestId("selector-replace"));

    await waitFor(() => {
      expect(screen.getByText("Press inclinado en máquina")).toBeTruthy();
      expect(screen.getByText("SUPERSERIE A1")).toBeTruthy();
      expect(screen.getByText("4–6")).toBeTruthy();
    });

    // Agregar nota técnica al primer ejercicio
    const noteToggleButtons = screen.getAllByRole("button", { name: "Añadir nota al ejercicio" });
    fireEvent.click(noteToggleButtons[0]);
    const noteInput = screen.getByLabelText("Nota del ejercicio");
    fireEvent.change(noteInput, { target: { value: "Asiento en hoyo 4, pausa 2s" } });

    fireEvent.click(screen.getByRole("button", { name: /Guardar rutina/ }));
    await waitFor(() => expect(saveRoutine).toHaveBeenCalledTimes(1));

    const draft = vi.mocked(saveRoutine).mock.calls[0][1];
    expect(draft.days[0].exercises[0].exercise.id).toBe("ex-3");
    expect(draft.days[0].exercises[0].target_reps_min).toBe(4);
    expect(draft.days[0].exercises[0].target_reps_max).toBe(6);
    expect(draft.days[0].exercises[0].groupId).toBeTruthy();
    expect(draft.days[0].exercises[0].groupId).toBe(draft.days[0].exercises[1].groupId);
    expect(draft.days[0].exercises[0].note).toBe("Asiento en hoyo 4, pausa 2s");
  });

  it("pide confirmación al cancelar cuando hay cambios sin guardar", async () => {
    const { onClose } = renderEditor();

    fireEvent.click(screen.getByText("Añadir ejercicios a la sesión"));
    await waitFor(() => screen.getByTestId("mock-selector"));
    fireEvent.click(screen.getByTestId("selector-confirm"));

    await waitFor(() => expect(screen.getByText(/1 ejerc./)).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByText("¿Descartar cambios?")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("permite reordenar ejercicios con los botones subir y bajar", async () => {
    renderEditor();

    fireEvent.click(screen.getByText("Añadir ejercicios a la sesión"));
    await waitFor(() => screen.getByTestId("mock-selector"));
    fireEvent.click(screen.getByTestId("selector-confirm-two"));

    await waitFor(() => {
      expect(screen.getByText(/2 ejerc./)).toBeTruthy();
    });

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

  it("guarda ejercicios del martes en modo semanal, copia al jueves e intercambia con viernes", async () => {
    renderEditor();

    fireEvent.click(screen.getByRole("tab", { name: "Semanal" }));

    await waitFor(() => {
      const dayTabs = screen.getAllByRole("tab").filter((t) => t.getAttribute("aria-label"));
      expect(dayTabs).toHaveLength(7);
    });

    const dayTabs = screen.getAllByRole("tab").filter((t) => t.getAttribute("aria-label"));
    fireEvent.click(dayTabs[1]);
    await waitFor(() => {
      const updated = screen.getAllByRole("tab").filter((t) => t.getAttribute("aria-label"));
      expect(updated[1].getAttribute("aria-selected")).toBe("true");
    });

    fireEvent.click(screen.getByText("Añadir ejercicios a la sesión"));
    await waitFor(() => screen.getByTestId("mock-selector"));
    fireEvent.click(screen.getByTestId("selector-confirm"));

    await waitFor(() => {
      expect(screen.getByText("Copiar día")).toBeTruthy();
    });

    // Copiar martes al jueves (índice 3)
    fireEvent.click(screen.getByText("Copiar día"));
    fireEvent.click(screen.getByRole("button", { name: "Copiar a Jueves" }));

    // Intercambiar martes (índice 1) con viernes (índice 4)
    fireEvent.click(screen.getByText("Copiar día"));
    fireEvent.click(screen.getByRole("button", { name: "Intercambiar" }));
    fireEvent.click(screen.getByRole("button", { name: "Intercambiar con Viernes" }));

    fireEvent.click(screen.getByRole("button", { name: /Guardar rutina/ }));
    await waitFor(() => expect(saveRoutine).toHaveBeenCalledTimes(1));

    const call = vi.mocked(saveRoutine).mock.calls[0];
    const draft = call[1];
    expect(call[0]).toBe("user-1");
    expect(draft.mode).toBe("weekly");
    expect(draft.days).toHaveLength(7);
    // Jueves conserva la copia y Viernes recibió el contenido del Martes
    expect(draft.days[3].kind).toBe("training");
    expect(draft.days[3].exercises).toHaveLength(1);
    expect(draft.days[4].kind).toBe("training");
    expect(draft.days[4].exercises).toHaveLength(1);
    expect(draft.days[1].exercises).toHaveLength(0);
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

  it("activa modo inmersivo real ocultando MobileNav y CoachFloatingButton mientras está abierto", async () => {
    const { MobileNav } = await import("@/components/MobileNav");
    const { CoachFloatingButton } = await import("@/components/coach/CoachFloatingButton");
    const { ActiveSessionProvider } = await import("@/context/ActiveSessionContext");

    function Wrapper({ open }: { open: boolean }) {
      return (
        <ActiveSessionProvider>
          <MemoryRouter initialEntries={["/rutinas"]}>
            <Routes>
              <Route path="/rutinas" element={<Outlet context={OUTLET_CONTEXT} />}>
                <Route
                  index
                  element={
                    <>
                      {open && <RoutineEditor onClose={vi.fn()} />}
                      <CoachFloatingButton userId="user-1" />
                      <MobileNav />
                    </>
                  }
                />
              </Route>
            </Routes>
          </MemoryRouter>
        </ActiveSessionProvider>
      );
    }

    const { rerender } = render(<Wrapper open={false} />);
    expect(screen.getByRole("navigation", { name: "Navegación principal" })).toBeTruthy();
    expect(screen.getByTestId("coach-fab")).toBeTruthy();

    rerender(<Wrapper open={true} />);
    await waitFor(() => {
      expect(screen.queryByRole("navigation", { name: "Navegación principal" })).toBeNull();
      expect(screen.queryByTestId("coach-fab")).toBeNull();
    });

    rerender(<Wrapper open={false} />);
    await waitFor(() => {
      expect(screen.getByRole("navigation", { name: "Navegación principal" })).toBeTruthy();
      expect(screen.getByTestId("coach-fab")).toBeTruthy();
    });
  });

  it("muestra un único botón de guardado en el dock inferior (sin duplicado en la cabecera) y guarda plantilla Pull", async () => {
    const { flushSave } = await import("@/lib/routines/saveRoutine");
    const { container } = renderEditor();

    // No existe botón Guardar en la cabecera
    const header = container.querySelector("header");
    expect(header?.textContent).not.toMatch(/Guardar/i);

    // Cargar plantilla rápida Jalón (Pull)
    fireEvent.click(screen.getByRole("button", { name: "Cargar plantilla Pull" }));

    await waitFor(() => {
      expect(screen.getByText(/4 ejerc./)).toBeTruthy();
    });

    // Solo existe 1 botón de guardado en todo el editor (el dock inferior)
    const saveButtons = screen.getAllByRole("button", { name: /Guardar rutina/i });
    expect(saveButtons).toHaveLength(1);
    expect(saveButtons[0].textContent).toContain("Guardar Jalón (Pull)");

    fireEvent.click(saveButtons[0]);
    await waitFor(() => expect(saveRoutine).toHaveBeenCalledTimes(1));
    expect(flushSave).toHaveBeenCalledTimes(1);

    const draft = vi.mocked(saveRoutine).mock.calls[0][1];
    expect(draft.title).toBe("Jalón (Pull)");
    expect(draft.days[0].exercises).toHaveLength(4);
  });

  it("muestra el motivo real cuando saveRoutine devuelve error con detail", async () => {
    vi.mocked(saveRoutine).mockResolvedValueOnce({
      ok: false,
      error: "save_failed",
      detail: "23503: clave foránea de ejercicio no encontrada",
    });

    renderEditor();
    fireEvent.click(screen.getByRole("button", { name: "Cargar plantilla Pull" }));
    await waitFor(() => expect(screen.getByText(/4 ejerc./)).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: /Guardar rutina/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("alert").textContent,
      ).toContain("23503: clave foránea de ejercicio no encontrada");
    });
  });

  it("permite editar el nombre general de la rutina y el enfoque del día por separado en modo semanal", async () => {
    renderEditor();

    fireEvent.click(screen.getByRole("tab", { name: "Semanal" }));

    expect(screen.getByText("NOMBRE DE LA RUTINA SEMANAL")).toBeTruthy();
    expect(screen.getByText("LUNES · ENFOQUE DEL DÍA")).toBeTruthy();

    const routineNameInput = screen.getByLabelText("Nombre de la rutina") as HTMLInputElement;
    const dayFocusInput = screen.getByLabelText("Enfoque del día") as HTMLInputElement;

    // Botón limpiar borra el título por defecto
    fireEvent.click(screen.getByRole("button", { name: "Limpiar nombre de la rutina" }));
    expect(routineNameInput.value).toBe("");

    fireEvent.change(routineNameInput, { target: { value: "Push Pull Legs" } });
    fireEvent.change(dayFocusInput, { target: { value: "Empuje Pesado" } });

    fireEvent.click(screen.getByText("Añadir ejercicios a la sesión"));
    await waitFor(() => screen.getByTestId("mock-selector"));
    fireEvent.click(screen.getByTestId("selector-confirm"));

    await waitFor(() => expect(screen.getByText(/1 ejerc./)).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: /Guardar rutina/i }));
    await waitFor(() => expect(saveRoutine).toHaveBeenCalledTimes(1));

    const draft = vi.mocked(saveRoutine).mock.calls[0][1];
    expect(draft.mode).toBe("weekly");
    expect(draft.title).toBe("Push Pull Legs");
    expect(draft.days[0].label).toBe("Empuje Pesado");
  });
});
