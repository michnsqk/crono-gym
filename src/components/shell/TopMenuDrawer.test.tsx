/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { TopMenuDrawer } from "./TopMenuDrawer";

vi.mock("@/hooks/useAdvancedMode", () => ({
  useAdvancedMode: () => [false, vi.fn()] as const,
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    canAccessCoach: false,
    canAccessAdmin: false,
  }),
}));

function LocationEcho() {
  const { pathname, search } = useLocation();
  return <div data-testid="location">{`${pathname}${search}`}</div>;
}

function renderDrawer(props: Partial<Parameters<typeof TopMenuDrawer>[0]> = {}) {
  const onClose = props.onClose ?? vi.fn();
  const onOpenStore = props.onOpenStore ?? vi.fn();
  const onOpenTour = props.onOpenTour ?? vi.fn();
  return {
    onClose,
    onOpenStore,
    onOpenTour,
    ...render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route
            path="*"
            element={
              <>
                <LocationEcho />
                <TopMenuDrawer
                  open={props.open ?? true}
                  onClose={onClose}
                  onOpenStore={onOpenStore}
                  onOpenTour={onOpenTour}
                />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    ),
  };
}

describe("TopMenuDrawer — submenú estilo iOS 18 Settings", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renderiza las listas agrupadas estilo Apple HIG con Perfil, Biometría, Ajustes, Tienda y Modo Avanzado", () => {
    renderDrawer();

    expect(screen.getByRole("dialog", { name: "Menú principal" })).toBeTruthy();
    expect(screen.getByText("Cuenta y Biometría")).toBeTruthy();
    expect(screen.getByText("Club y Progreso")).toBeTruthy();
    expect(screen.getByText("Preferencias")).toBeTruthy();
    expect(screen.getByText("Mi Perfil")).toBeTruthy();
    expect(screen.getByText("Biometría y Metas")).toBeTruthy();
    expect(screen.getByText("Ajustes y Gimnasio")).toBeTruthy();
    expect(screen.getByText("Tienda y Clases")).toBeTruthy();
    expect(screen.getByText("Rangos Anatómicos")).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Modo Avanzado" })).toBeTruthy();
  });

  it("navega a Biometría y Ajustes con su pestaña correspondiente y cierra el drawer", () => {
    const { onClose } = renderDrawer();

    fireEvent.click(screen.getByText("Biometría y Metas"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("location").textContent).toBe("/perfil?tab=biometric");
  });

  it("cierra al tocar el backdrop fuera del panel y al presionar Escape", () => {
    const { onClose } = renderDrawer();

    fireEvent.click(screen.getByRole("dialog", { name: "Menú principal" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
