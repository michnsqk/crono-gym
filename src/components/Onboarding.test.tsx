// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Onboarding } from "./Onboarding";
import type { Profile } from "../lib/profile";

afterEach(cleanup);

const PROFILE: Profile = {
  user_id: "user-1",
  display_name: "Alex",
  birth_date: "1990-01-01",
  sex: "female",
  height_cm: 170,
  weight_kg: 70,
  unit_system: "imperial",
  experience_level: "intermediate",
  activity_level: "moderate",
  goal: "gain_muscle",
  goals: ["gain_muscle", "strength"],
  guardian_consent_at: null,
  onboarding_completed_at: null,
  weekly_days_target: 4,
  preferred_session_minutes: 60,
  training_location: "commercial_gym",
  injuries_or_notes: null,
};

function renderWizard(
  profile: Profile = PROFILE,
  onSave: (patch: Partial<Profile>) => Promise<boolean> = vi.fn().mockResolvedValue(true),
  onFinish = vi.fn(),
) {
  render(<Onboarding profile={profile} onSave={onSave} onFinish={onFinish} />);
  return { onSave, onFinish };
}

function reachSummary() {
  for (let step = 0; step < 3; step += 1) {
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  }
  expect(screen.getByText("Paso 4 de 4")).toBeTruthy();
}

describe("Onboarding", () => {
  it("blocks an invalid step, marks the field, and focuses the first error", () => {
    renderWizard({ ...PROFILE, birth_date: null, sex: null });

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));

    expect(screen.getByText("Paso 1 de 4")).toBeTruthy();
    expect(screen.getByText("Introduce una fecha de nacimiento válida.")).toBeTruthy();
    expect(screen.getByLabelText("Fecha de nacimiento").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement?.id).toBe("onboarding-birthDate");
    expect(screen.getByRole("button", { name: "Siguiente" }).hasAttribute("disabled")).toBe(true);
  });

  it("submits metric units, numeric days, and all goals while preserving data for retry", async () => {
    const onSave = vi.fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const onFinish = vi.fn();
    renderWizard(PROFILE, onSave, onFinish);
    reachSummary();

    fireEvent.click(screen.getByRole("button", { name: "Finalizar" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("Paso 4 de 4")).toBeTruthy();
    expect(screen.getByText("Ganar músculo, Ganar fuerza")).toBeTruthy();
    expect(onSave).toHaveBeenNthCalledWith(1, expect.objectContaining({
      unit_system: "metric",
      goal: "gain_muscle",
      goals: ["gain_muscle", "strength"],
      weekly_days_target: 4,
      height_cm: 170,
      weight_kg: 70,
    }));

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledOnce());
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({
      unit_system: "metric",
      goals: ["gain_muscle", "strength"],
      weekly_days_target: 4,
    }));
  });

  it("prevents duplicate saves while the request is pending", async () => {
    let resolveSave: ((saved: boolean) => void) | undefined;
    const onSave = vi.fn(() => new Promise<boolean>((resolve) => {
      resolveSave = resolve;
    }));
    const onFinish = vi.fn();
    renderWizard(PROFILE, onSave, onFinish);
    reachSummary();

    fireEvent.click(screen.getByRole("button", { name: "Finalizar" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardando..." }));

    expect(onSave).toHaveBeenCalledOnce();
    expect(screen.getByText("Guardando...")).toBeTruthy();

    await act(async () => {
      resolveSave?.(true);
    });
    await waitFor(() => expect(onFinish).toHaveBeenCalledOnce());
  });
});
