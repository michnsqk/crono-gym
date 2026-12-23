// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BiomechanicalGripStanceModal } from "@/components/workout/BiomechanicalGripStanceModal";

afterEach(cleanup);
import { equipmentMap } from "@/data/equipmentMap";
import { FOOT_STANCE_MATRIX } from "@/lib/workout/biomechanicalGripStance";
import {
  BIOMECHANICAL_VARIANTS,
  resolveBiomechanicsContext,
  searchBiomechanicsAtlas,
} from "@/lib/workout/biomechanicalTaxonomy";

vi.mock("@/components/MuscleReadonlyMap", () => ({
  MuscleReadonlyMap: ({ side, label }: { side: string; label?: string }) => (
    <div data-testid="mock-muscle-map" data-side={side} aria-label={label} />
  ),
}));

describe("BiomechanicalGripStanceModal & Atlas Taxonomy v2", () => {
  it("frames the lower body inside lower-body-zoom-frame and auto-switches front/back side", () => {
    render(
      <BiomechanicalGripStanceModal
        open={true}
        onClose={() => undefined}
        exerciseTitle="Prensa 45°"
      />,
    );

    expect(screen.getByTestId("lower-body-zoom-frame")).toBeTruthy();
    expect(screen.getByTestId("mock-muscle-map")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Pies Bajos" }));
    expect(screen.getByTestId("mock-muscle-map").getAttribute("data-side")).toBe("front");

    fireEvent.click(screen.getByRole("button", { name: "Pies Altos" }));
    expect(screen.getByTestId("mock-muscle-map").getAttribute("data-side")).toBe("back");
  });

  it("verifies every compatibleEquipmentId exists in equipmentMap (referential integrity)", () => {
    for (const zone of FOOT_STANCE_MATRIX) {
      for (const id of zone.compatibleMachines) {
        expect(equipmentMap[id], `FOOT_STANCE_MATRIX ${zone.id} -> ${id}`).toBeDefined();
      }
    }
    for (const variant of BIOMECHANICAL_VARIANTS) {
      for (const id of variant.compatibleEquipmentIds) {
        expect(equipmentMap[id], `BIOMECHANICAL_VARIANTS ${variant.id} -> ${id}`).toBeDefined();
      }
    }
  });

  it("resolves accurate starting pattern/variant for diverse exercises & supports accent-insensitive search", () => {
    expect(resolveBiomechanicsContext({ exerciseName: "Peso muerto rumano" })).toEqual({
      patternId: "hinge",
      variantId: "hinge_rdl",
    });
    expect(resolveBiomechanicsContext({ exerciseName: "Press inclinado 30°" })).toEqual({
      patternId: "horizontal_push",
      variantId: "push_bench_30",
    });
    expect(resolveBiomechanicsContext({ movementPattern: "vertical_pull" }).patternId).toBe(
      "vertical_pull",
    );
    expect(resolveBiomechanicsContext({ movementPattern: "anti_rotation" }).patternId).toBe(
      "core_leg_iso",
    );

    const rdlResults = searchBiomechanicsAtlas("rumano isquios");
    expect(rdlResults.some((v) => v.id === "hinge_rdl")).toBe(true);
  });

  it("triggers A vs B comparison and fires onVerifyWithAiCamera with matching poseMode", () => {
    const onVerify = vi.fn();
    render(
      <BiomechanicalGripStanceModal
        open={true}
        onClose={() => undefined}
        exerciseTitle="Sentadilla frontal con barra"
        onVerifyWithAiCamera={onVerify}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Comparar A vs B/i }));
    expect(screen.getByText(/Variante A/i)).toBeTruthy();
    expect(screen.getByText(/Variante B/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Verificar con Cámara AI/i }));
    expect(onVerify).toHaveBeenCalledWith("squat", expect.any(String));
  });
});
