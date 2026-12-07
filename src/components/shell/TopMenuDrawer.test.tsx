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

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({
    user: { userId: "u1", email: "mich@cronogym.mx", displayName: "Mich" },
    ready: true,
    activeRole: "athlete",
    setActiveRole: vi.fn(),
  }),
}));

vi.mock("@lib/supabase", () => ({
  supabase: {
    auth: {
      signOut: vi.fn(async () => ({ error: null })),
    },
  },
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
                  displayName={props.displayName}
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

describe("TopMenuDrawer — submenú Bottom Sheet estilo iOS 18", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renderiza encabezado de usuario, filas planas (Rutinas, Tienda, Rangos, Guía, Ajustes) y Cerrar sesión", () => {
    renderDrawer({ displayName: "Mich" });

    expect(screen.getByRole("dialog", { name: "Menú principal" })).toBeTruthy();
    expect(screen.getByText("Mich")).toBeTruthy();
    expect(screen.getByText("Ver mi perfil")).toBeTruthy();
    expect(screen.getByText("Rutinas")).toBeTruthy();
    expect(screen.getByText("Tienda y Clases")).toBeTruthy();
    expect(screen.getByText("Rangos Anatómicos")).toBeTruthy();
    expect(screen.getByText("Guía Rápida")).toBeTruthy();
    expect(screen.getByText("Ajustes")).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Modo Avanzado" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeTruthy();
  });

  it("navega a Ajustes (/perfil?tab=preferences) y a Mi Perfil (/perfil) cerrando el sheet", () => {
    const { onClose } = renderDrawer();

    fireEvent.click(screen.getByText("Ajustes"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("location").textContent).toBe("/perfil?tab=preferences");

    fireEvent.click(screen.getByRole("button", { name: "Ver mi perfil" }));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("location").textContent).toBe("/perfil");
  });

  it("cierra al tocar el backdrop fuera del sheet y al presionar Escape", () => {
    const { onClose } = renderDrawer();

    fireEvent.click(screen.getByRole("dialog", { name: "Menú principal" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
