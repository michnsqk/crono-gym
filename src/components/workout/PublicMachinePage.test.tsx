/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("@lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
    },
  },
}));

vi.mock("@/services/gymOperationsService", () => ({
  submitMachineReport: async () => undefined,
}));

vi.mock("@/lib/catalog/catalogLoader", () => ({
  loadCatalog: async () => [],
}));

import { PublicMachinePage } from "./PublicMachinePage";

function renderPublicMachine(equipmentId: string) {
  return render(
    <MemoryRouter initialEntries={[`/maquina/${equipmentId}`]}>
      <Routes>
        <Route path="/maquina/:equipmentId" element={<PublicMachinePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PublicMachinePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders machine photo and 5-20 exercises for CG-EQP-0001 without login", async () => {
    renderPublicMachine("CG-EQP-0001");

    expect(
      await screen.findByRole("heading", { name: /Extensión de Cuádriceps/i }),
    ).toBeTruthy();
    const heroImg = screen.getByAltText(/Extensión de Cuádriceps.*vista 1/i) as HTMLImageElement;
    expect(heroImg.getAttribute("src")).toContain("/images/gym-equipment/CG-EQP-0001_");

    const expandButtons = screen.getAllByText(/Ver GIF y pasos/i);
    expect(expandButtons.length).toBeGreaterThanOrEqual(5);
    expect(expandButtons.length).toBeLessThanOrEqual(20);

    expect(screen.getByRole("button", { name: /Instalar App Cronos Gym/i })).toBeTruthy();

    fireEvent.click(expandButtons[0]);
    await waitFor(() => {
      expect(screen.getByText(/Ocultar técnica/i)).toBeTruthy();
    });
  });

  it("supports cardio/accessory stations like CG-EQP-0067 with 5 exercises and photo", async () => {
    renderPublicMachine("CG-EQP-0067");

    expect(await screen.findByText(/Caminadora Electrica/i)).toBeTruthy();
    const heroImg = screen.getByAltText(/Caminadora Electrica.*vista 1/i) as HTMLImageElement;
    expect(heroImg.getAttribute("src")).toContain("/images/gym-equipment/CG-EQP-0067_");

    const expandButtons = screen.getAllByText(/Ver GIF y pasos/i);
    expect(expandButtons.length).toBeGreaterThanOrEqual(5);
    expect(expandButtons.length).toBeLessThanOrEqual(20);
  });
});
