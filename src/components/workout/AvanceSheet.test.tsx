/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AvanceSheet } from "./AvanceSheet";

afterEach(cleanup);

describe("AvanceSheet", () => {
  it("muestra estado vacío honesto sin datos ficticios cuando history está vacío", () => {
    render(
      <AvanceSheet
        isOpen
        onClose={vi.fn()}
        exerciseName="Press de banca"
        history={[]}
      />,
    );

    expect(screen.getByText(/Aún no hay historial registrado para este ejercicio/)).toBeTruthy();
    expect(screen.queryByText("48 kg")).toBeNull();
    expect(screen.queryByText("1440 kg")).toBeNull();
    expect(screen.queryByText("Hace 3 días")).toBeNull();
  });

  it("calcula y muestra métricas reales, curva SVG y sesiones cuando hay historial", () => {
    const onClose = vi.fn();
    render(
      <AvanceSheet
        isOpen
        onClose={onClose}
        exerciseName="Sentadilla"
        history={[
          { date: "10 dic", sets: [{ weight: 80, reps: 8, rpe: 8 }] },
          { date: "17 dic", sets: [{ weight: 100, reps: 5, rpe: 9 }] },
        ]}
      />,
    );

    expect(screen.getByText("100 kg")).toBeTruthy();
    expect(screen.getByText("17 dic")).toBeTruthy();
    expect(screen.getByText("100 kg × 5 @9")).toBeTruthy();
    expect(screen.getByLabelText("Curva de progresión real")).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
