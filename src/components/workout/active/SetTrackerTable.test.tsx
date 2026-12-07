/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { SetTrackerTable, type SetTrackerTableProps } from "./SetTrackerTable";
import type { SetEntry } from "@/lib/workout/types";

afterEach(cleanup);

function makeEntry(overrides: Partial<SetEntry> = {}): SetEntry {
  return {
    set_number: 1,
    weight: "80",
    reps: "10",
    rpe: "",
    kind: "normal",
    completed: false,
    ...overrides,
  };
}

function renderSet(overrides: Partial<SetTrackerTableProps> = {}) {
  const props: SetTrackerTableProps = {
    index: 0,
    entry: makeEntry(),
    previousKg: 75,
    previousReps: 8,
    onChange: vi.fn(),
    onRemove: vi.fn(),
    onFillFromPrevious: vi.fn(),
    onOpenPlates: vi.fn(),
    canRemove: true,
    totalSets: 3,
    isActiveSet: true,
    ...overrides,
  };
  return { ...render(<SetTrackerTable {...props} />), props };
}

describe("SetTrackerTable", () => {
  it("renderiza 1 sola línea limpia (# | KG | REPS | ✓) con minmax(0,1fr) y sin botones repetidos por serie", () => {
    renderSet();

    const row = screen.getByRole("group", { name: "Serie 1" });
    expect(row.className).toContain("grid-cols-[36px_minmax(0,1fr)_minmax(0,1fr)_44px]");
    expect(row.className).toContain("min-w-0");
    expect(within(row).getAllByRole("button")).toHaveLength(2);
    const weightInput = within(row).getByLabelText("Peso serie 1");
    const repsInput = within(row).getByLabelText("Repeticiones serie 1");
    expect(weightInput.className).toContain("min-w-0");
    expect(repsInput.className).toContain("min-w-0");
    expect(within(row).queryByText(/Discos/i)).toBeNull();
    expect(within(row).queryByText(/RPE/i)).toBeNull();
  });

  it("abre el menú contextual al tocar # con tipo de serie, RPE, discos, usar anterior y eliminar", () => {
    const { props } = renderSet();

    fireEvent.click(screen.getByRole("button", { name: /^Serie 1 tipo:/ }));
    const dialog = screen.getByRole("dialog", { name: "Selector de tipo de serie" });

    // Seleccionar RPE 8
    fireEvent.click(within(dialog).getByRole("button", { name: "RPE 8 serie 1" }));
    expect(props.onChange).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ rpe: "8" }),
    );

    // Abrir calculadora de discos
    fireEvent.click(within(dialog).getByRole("button", { name: "Calcular discos serie 1" }));
    expect(props.onOpenPlates).toHaveBeenCalledWith(0, "80");
    expect(screen.queryByRole("dialog", { name: "Selector de tipo de serie" })).toBeNull();

    // Reabrir y usar anterior
    fireEvent.click(screen.getByRole("button", { name: /^Serie 1 tipo:/ }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Selector de tipo de serie" })).getByRole(
        "button",
        { name: /Rellenar con valores anteriores:/ },
      ),
    );
    expect(props.onFillFromPrevious).toHaveBeenCalledWith(0);
    expect(screen.queryByRole("dialog", { name: "Selector de tipo de serie" })).toBeNull();

    // Reabrir y eliminar serie
    fireEvent.click(screen.getByRole("button", { name: /^Serie 1 tipo:/ }));
    const reopened = screen.getByRole("dialog", { name: "Selector de tipo de serie" });
    fireEvent.click(within(reopened).getByRole("button", { name: "Eliminar serie 1" }));
    expect(props.onRemove).toHaveBeenCalledWith(0);
  });

  it("oculta Eliminar serie cuando solo queda 1 serie en el ejercicio y cierra con Escape", () => {
    renderSet({ totalSets: 1 });

    fireEvent.click(screen.getByRole("button", { name: /^Serie 1 tipo:/ }));
    const dialog = screen.getByRole("dialog", { name: "Selector de tipo de serie" });
    expect(within(dialog).queryByRole("button", { name: "Eliminar serie 1" })).toBeNull();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Selector de tipo de serie" })).toBeNull();
  });
});
