/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RouteErrorFallback } from "./RouteErrorFallback";
import { CHUNK_RELOAD_STORAGE_KEY } from "@/lib/pwa/chunkRecovery";

const routeErrorMock = vi.fn<() => unknown>(() => new Error("Unexpected crash"));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useRouteError: () => routeErrorMock(),
  };
});

describe("RouteErrorFallback", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders friendly update message for stale dynamic import errors without reload loop", () => {
    // Active cooldown simulates recent auto-reload so fallback renders cleanly without looping
    sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(Date.now()));
    routeErrorMock.mockReturnValue(
      new TypeError(
        "Failed to fetch dynamically imported module: https://cronogym.vercel.app/assets/RoutinesPage-123.js",
      ),
    );

    render(<RouteErrorFallback />);

    expect(
      screen.getByRole("heading", { name: "Hay una nueva versión de Cronos Gym disponible" }),
    ).toBeTruthy();

    const reloadBtn = screen.getByRole("button", { name: /Actualizar y recargar/i });
    const homeBtn = screen.getByRole("button", { name: /Volver al inicio/i });
    expect(reloadBtn.className).toContain("h-12");
    expect(homeBtn.className).toContain("h-12");
  });

  it("renders generic fallback and wires reload and home buttons on non-chunk errors", () => {
    const reloadSpy = vi.fn();
    const assignSpy = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...window.location, reload: reloadSpy, assign: assignSpy },
    });

    routeErrorMock.mockReturnValue(new Error("Render boom"));

    render(<RouteErrorFallback />);

    expect(
      screen.getByRole("heading", { name: "Algo no salió como esperábamos" }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Actualizar y recargar/i }));
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Volver al inicio/i }));
    expect(assignSpy).toHaveBeenCalledWith("/inicio");
  });
});
