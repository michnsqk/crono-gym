/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { MobileNav } from "./MobileNav";
import { setImmersiveEditorActive } from "@/components/shell/immersiveEditorStore";

interface FakeActiveSession {
  session: { routineId: string | null; title: string; startedAt: string } | null;
  isActive: boolean;
}

const sessionMock = vi.fn<() => FakeActiveSession>(() => ({ session: null, isActive: false }));

vi.mock("@/context/ActiveSessionContext", () => ({
  useActiveSession: () => sessionMock(),
}));

function LocationEcho() {
  const { pathname } = useLocation();
  return <div data-testid="pathname">{pathname}</div>;
}

function renderNav(initialPath = "/") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          path="*"
          element={
            <>
              <LocationEcho />
              <MobileNav />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("MobileNav — dock flotante simétrico de 3 elementos", () => {
  beforeEach(() => {
    sessionMock.mockReturnValue({ session: null, isActive: false });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renderiza exactamente 3 elementos simétricos (Inicio, Entrenar al centro, Progreso)", () => {
    renderNav("/");

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(3);
    expect(buttons[0].getAttribute("aria-label")).toBe("Inicio");
    expect(buttons[1].getAttribute("aria-label")).toBe("Entrenar");
    expect(buttons[2].getAttribute("aria-label")).toBe("Progreso");
    expect(screen.queryByRole("button", { name: "Perfil" })).toBeNull();
  });

  it("marca Progreso como activo también cuando el usuario visita /rangos", () => {
    renderNav("/rangos");
    const progressBtn = screen.getByRole("button", { name: "Progreso" });
    expect(progressBtn.getAttribute("aria-current")).toBe("page");
  });

  it("navega a /rutinas con el botón central cuando no hay sesión y a /entrenar cuando hay sesión activa", () => {
    const view = renderNav("/");
    fireEvent.click(screen.getByRole("button", { name: "Entrenar" }));
    expect(screen.getByTestId("pathname").textContent).toBe("/rutinas");
    view.unmount();

    sessionMock.mockReturnValue({
      session: { routineId: "r1", title: "Push A", startedAt: "2026-10-05T10:00:00Z" },
      isActive: true,
    });
    renderNav("/");
    fireEvent.click(screen.getByRole("button", { name: "Continuar entrenamiento" }));
    expect(screen.getByTestId("pathname").textContent).toBe("/entrenar");
  });

  it("se oculta por completo mientras el modo inmersivo del editor está activo", () => {
    renderNav("/rutinas");
    expect(screen.getByRole("navigation", { name: "Navegación principal" })).toBeTruthy();

    act(() => {
      setImmersiveEditorActive(true);
    });
    expect(screen.queryByRole("navigation", { name: "Navegación principal" })).toBeNull();

    act(() => {
      setImmersiveEditorActive(false);
    });
    expect(screen.getByRole("navigation", { name: "Navegación principal" })).toBeTruthy();
  });
});
