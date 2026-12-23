/**
 * useWarmupGenerator.ts — Progressive warm-up (approximation) set engine v2.
 *
 * - Preserves `buildWarmupSetEntries` for backward compatibility.
 * - Adds `buildSmartWarmupPlan`:
 *   1. Smart fallback cascade (entered -> overload -> previous best -> 1RM -> cold start -> technical protocol)
 *      so athletes NEVER hit a dead-end "Peso demasiado ligero" error on 0 kg / light / barbell-only / bodyweight sets.
 *   2. Equipment-aware snapping: ONLY `barbell` uses `barKg` + `nearestLoadable`; dumbbells use 2/4 kg steps;
 *      cables & machines use 2.5/5 kg steps; bodyweight uses 0 kg activation protocol.
 *   3. Physiological PAP rest recommendations (45s -> 60s -> 75s -> 90s) per step.
 */

import { useCallback } from "react";
import { useGymSettings } from "@/context/GymSettingsContext";
import type { EquipmentCategory } from "@/lib/workout/cronosSmartEngine";
import type { SetEntry } from "@/lib/workout/types";
import { nearestLoadable, type PlateInventory } from "@/lib/workout/weightUtils";

export const APPROXIMATION_STEPS = [
  { pct: 0.5, reps: "8" },
  { pct: 0.7, reps: "5" },
  { pct: 0.85, reps: "3" },
] as const;

export interface BuildWarmupOptions {
  targetWeightKg: number;
  barKg?: number;
  inventory?: PlateInventory;
}

export type WarmupFallbackSource =
  | "active_input"
  | "overload_target"
  | "previous_best"
  | "strength_model_1rm"
  | "cold_start"
  | "empty_bar_protocol"
  | "bodyweight_activation"
  | "light_technical";

export interface SmartWarmupStep {
  entry: SetEntry;
  pct: number | null;
  restSeconds: 45 | 60 | 75 | 90;
  purpose: string;
}

export interface SmartWarmupPlanOptions {
  enteredWeightKg?: number | null;
  overloadTargetKg?: number | null;
  previousBestKg?: number | null;
  estimated1RmKg?: number | null;
  coldStartWeightKg?: number | null;
  targetReps?: number;
  category: EquipmentCategory;
  isBodyweight?: boolean;
  musclePreviouslyWorked?: boolean;
  barKg?: number;
  inventory?: PlateInventory;
}

export interface SmartWarmupPlanResult {
  resolvedTargetKg: number;
  source: WarmupFallbackSource;
  bannerMessage: string;
  steps: SmartWarmupStep[];
  entries: SetEntry[];
}

function hasAnyPlates(inventory: PlateInventory | undefined): boolean {
  if (!inventory) return false;
  return Object.values(inventory).some((count) => typeof count === "number" && count > 0);
}

function roundToGymStep(weightKg: number, step = 2.5): number {
  return Math.max(step, Math.round(weightKg / step) * step);
}

function roundDownToStep(weightKg: number, step: number): number {
  return Math.max(step, Math.floor(weightKg / step) * step);
}

function makeWarmupEntry(
  setNumber: number,
  weightKg: number,
  reps: number | string,
  rpe: string,
): SetEntry {
  return {
    set_number: setNumber,
    weight: String(weightKg),
    reps: String(reps),
    rpe,
    completed: false,
    kind: "warmup",
  };
}

export function buildWarmupSetEntries({
  targetWeightKg,
  barKg = 20,
  inventory,
}: BuildWarmupOptions): SetEntry[] {
  if (!Number.isFinite(targetWeightKg) || targetWeightKg <= 0) {
    return [];
  }

  const useInventory = hasAnyPlates(inventory) && inventory !== undefined;
  const floorKg = useInventory ? Math.max(barKg, 2.5) : 2.5;
  const seenWeights = new Set<number>();
  const entries: SetEntry[] = [];

  for (const step of APPROXIMATION_STEPS) {
    const raw = targetWeightKg * step.pct;
    const snapped = useInventory
      ? Math.max(nearestLoadable(raw, barKg, inventory), floorKg)
      : roundToGymStep(raw);

    if (snapped >= targetWeightKg) continue;
    if (seenWeights.has(snapped)) continue;
    seenWeights.add(snapped);

    entries.push({
      set_number: entries.length + 1,
      weight: String(snapped),
      reps: step.reps,
      rpe: "5",
      completed: false,
      kind: "warmup",
    });
  }

  return entries;
}

function resolvePositive(val: number | null | undefined): number | null {
  return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : null;
}

function snapWarmupLoad(
  rawKg: number,
  category: EquipmentCategory,
  barKg: number,
  inventory: PlateInventory | undefined,
): number {
  if (category === "barbell") {
    const useInv = hasAnyPlates(inventory) && inventory !== undefined;
    const snapped = useInv
      ? nearestLoadable(rawKg, barKg, inventory)
      : roundToGymStep(rawKg, 2.5);
    return Math.max(barKg, snapped);
  }
  if (category === "dumbbell") {
    const step = rawKg <= 20 ? 2 : 4;
    return roundDownToStep(rawKg, step);
  }
  if (category === "cable" || category === "machine") {
    const step = rawKg <= 40 ? 2.5 : 5;
    return roundToGymStep(rawKg, step);
  }
  return 0;
}

const SOURCE_LABELS: Record<WarmupFallbackSource, string> = {
  active_input: "tu carga actual",
  overload_target: "tu meta de sobrecarga",
  previous_best: "tu marca previa",
  strength_model_1rm: "tu 1RM estimado",
  cold_start: "estimación inicial",
  empty_bar_protocol: "barra vacía",
  bodyweight_activation: "activación corporal",
  light_technical: "activación ligera",
};

/**
 * Equipment-aware progressive warmup generator with intelligent fallback cascade.
 * Guarantees actionable approximation / activation sets for every exercise and load.
 */
export function buildSmartWarmupPlan(options: SmartWarmupPlanOptions): SmartWarmupPlanResult {
  const {
    category,
    isBodyweight = category === "bodyweight",
    musclePreviouslyWorked = false,
    barKg = 20,
    inventory,
  } = options;
  const targetReps = Math.max(1, Math.round(options.targetReps ?? 8));

  // 1. Bodyweight protocol
  if (isBodyweight || category === "bodyweight") {
    const steps: SmartWarmupStep[] = musclePreviouslyWorked
      ? [
          {
            entry: makeWarmupEntry(1, 0, 8, "4"),
            pct: null,
            restSeconds: 45,
            purpose: "Activación rápida del patrón articular",
          },
        ]
      : [
          {
            entry: makeWarmupEntry(1, 0, 10, "4"),
            pct: null,
            restSeconds: 45,
            purpose: "Activación técnica y rango completo",
          },
          {
            entry: makeWarmupEntry(2, 0, 8, "5"),
            pct: null,
            restSeconds: 60,
            purpose: "Tempo controlado previo a serie efectiva",
          },
        ];
    return {
      resolvedTargetKg: 0,
      source: "bodyweight_activation",
      bannerMessage: `Activación corporal (${steps.length} ${steps.length === 1 ? "serie" : "series"} · sin fatiga).`,
      steps,
      entries: steps.map((s) => s.entry),
    };
  }

  // 2. Target weight fallback cascade
  let resolvedTargetKg = 0;
  let source: WarmupFallbackSource = "light_technical";

  const entered = resolvePositive(options.enteredWeightKg);
  const overload = resolvePositive(options.overloadTargetKg);
  const prevBest = resolvePositive(options.previousBestKg);
  const est1Rm = resolvePositive(options.estimated1RmKg);
  const coldStart = resolvePositive(options.coldStartWeightKg);

  if (entered !== null) {
    resolvedTargetKg = entered;
    source = "active_input";
  } else if (overload !== null) {
    resolvedTargetKg = overload;
    source = "overload_target";
  } else if (prevBest !== null) {
    resolvedTargetKg = prevBest;
    source = "previous_best";
  } else if (est1Rm !== null) {
    resolvedTargetKg = Math.round((est1Rm / (1 + targetReps / 30)) / 2.5) * 2.5;
    source = "strength_model_1rm";
  } else if (coldStart !== null) {
    resolvedTargetKg = coldStart;
    source = "cold_start";
  }

  // 3. Barbell empty-bar protocol when load is 0 or <= barKg (e.g. Front Squat with 0 kg entered)
  if (category === "barbell" && resolvedTargetKg <= barKg) {
    const steps: SmartWarmupStep[] = musclePreviouslyWorked
      ? [
          {
            entry: makeWarmupEntry(1, barKg, 8, "4"),
            pct: null,
            restSeconds: 45,
            purpose: "Activación técnica con barra vacía",
          },
        ]
      : [
          {
            entry: makeWarmupEntry(1, barKg, 10, "4"),
            pct: null,
            restSeconds: 45,
            purpose: "Activación técnica con barra vacía (patrón motor)",
          },
          {
            entry: makeWarmupEntry(2, barKg, 6, "5"),
            pct: null,
            restSeconds: 60,
            purpose: "Fijación de profundidad y control excéntrico",
          },
        ];
    return {
      resolvedTargetKg: barKg,
      source: "empty_bar_protocol",
      bannerMessage: `Aproximación técnica con barra vacía (${barKg} kg · ${steps.length} ${steps.length === 1 ? "serie" : "series"}).`,
      steps,
      entries: steps.map((s) => s.entry),
    };
  }

  // 4. Light technical fallback for non-barbell when weight is 0 or very light
  const minFloor = category === "dumbbell" ? 4 : 5;
  if (resolvedTargetKg <= minFloor) {
    const lightLoad =
      resolvedTargetKg > 0
        ? category === "dumbbell"
          ? Math.max(2, roundDownToStep(resolvedTargetKg * 0.5, 2))
          : Math.max(2.5, roundDownToStep(resolvedTargetKg * 0.5, 2.5))
        : 0;
    const steps: SmartWarmupStep[] = [
      {
        entry: makeWarmupEntry(1, lightLoad, 10, "4"),
        pct: resolvedTargetKg > 0 ? 0.5 : null,
        restSeconds: 45,
        purpose:
          lightLoad > 0
            ? "Activación técnica ligera antes de carga"
            : "Patrón técnico sin carga (ingresa tu peso objetivo)",
      },
    ];
    return {
      resolvedTargetKg,
      source: "light_technical",
      bannerMessage:
        lightLoad > 0
          ? `1 serie de aproximación ligera (${lightLoad} kg × 10 · 45s).`
          : "Activación técnica inicial (1×10 · ajusta el peso de tu serie efectiva).",
      steps,
      entries: steps.map((s) => s.entry),
    };
  }

  // 5. Muscle already warm -> single fast 65% potentiation set
  if (musclePreviouslyWorked) {
    const raw = resolvedTargetKg * 0.65;
    let snapped = snapWarmupLoad(raw, category, barKg, inventory);
    if (snapped >= resolvedTargetKg) {
      snapped = category === "barbell" ? barKg : Math.max(2, roundDownToStep(resolvedTargetKg * 0.5, category === "dumbbell" ? 2 : 2.5));
    }
    const step: SmartWarmupStep = {
      entry: makeWarmupEntry(1, snapped, Math.min(6, targetReps), "5"),
      pct: 0.65,
      restSeconds: 60,
      purpose: "Músculo ya activo · 1 aproximación rápida de transición",
    };
    return {
      resolvedTargetKg,
      source,
      bannerMessage: `1 serie de aproximación rápida (${snapped} kg · músculo ya activo).`,
      steps: [step],
      entries: [step.entry],
    };
  }

  // 6. Full physiological ramp adapted to equipment category
  type RampSpec = {
    pct: number;
    reps: number;
    restSeconds: 45 | 60 | 75 | 90;
    purpose: string;
    rpe: string;
    forceBar?: boolean;
  };

  let specs: RampSpec[];
  if (category === "barbell") {
    if (resolvedTargetKg >= 80) {
      specs = [
        { pct: 0.4, reps: 8, restSeconds: 45, purpose: "Movilidad articular y ritmo", rpe: "4" },
        { pct: 0.6, reps: 5, restSeconds: 60, purpose: "Aproximación neural media", rpe: "5" },
        { pct: 0.75, reps: 3, restSeconds: 75, purpose: "Adaptación al peso de trabajo", rpe: "6" },
        { pct: 0.85, reps: 2, restSeconds: 90, purpose: "Potenciación PAP previa a carga", rpe: "6" },
      ];
    } else if (resolvedTargetKg >= 40) {
      specs = [
        { pct: 0.5, reps: 8, restSeconds: 45, purpose: "Activación técnica y rango", rpe: "4" },
        { pct: 0.7, reps: 5, restSeconds: 60, purpose: "Aproximación media", rpe: "5" },
        { pct: 0.85, reps: 3, restSeconds: 90, purpose: "Potenciación PAP previa a carga", rpe: "6" },
      ];
    } else {
      specs = [
        { pct: 0.5, reps: 8, restSeconds: 45, purpose: "Activación con barra vacía", rpe: "4", forceBar: true },
        { pct: 0.75, reps: 4, restSeconds: 60, purpose: "Aproximación técnica", rpe: "5" },
      ];
    }
  } else if (category === "dumbbell") {
    if (resolvedTargetKg >= 45) {
      specs = [
        { pct: 0.5, reps: 8, restSeconds: 45, purpose: "Estabilización y rango", rpe: "4" },
        { pct: 0.7, reps: 5, restSeconds: 60, purpose: "Aproximación media", rpe: "5" },
        { pct: 0.85, reps: 2, restSeconds: 90, purpose: "Potenciación PAP previa a carga", rpe: "6" },
      ];
    } else if (resolvedTargetKg >= 20) {
      specs = [
        { pct: 0.5, reps: 8, restSeconds: 45, purpose: "Activación y control", rpe: "4" },
        { pct: 0.75, reps: 4, restSeconds: 60, purpose: "Aproximación previa", rpe: "5" },
      ];
    } else {
      specs = [
        { pct: 0.5, reps: 10, restSeconds: 45, purpose: "Activación técnica con mancuerna ligera", rpe: "4" },
      ];
    }
  } else {
    // cable / machine
    if (resolvedTargetKg > 60) {
      specs = [
        { pct: 0.5, reps: 8, restSeconds: 45, purpose: "Ajuste de palanca y recorrido", rpe: "4" },
        { pct: 0.7, reps: 5, restSeconds: 60, purpose: "Aproximación media", rpe: "5" },
        { pct: 0.85, reps: 3, restSeconds: 90, purpose: "Potenciación PAP previa a carga", rpe: "6" },
      ];
    } else if (resolvedTargetKg >= 30) {
      specs = [
        { pct: 0.5, reps: 8, restSeconds: 45, purpose: "Activación y recorrido", rpe: "4" },
        { pct: 0.75, reps: 4, restSeconds: 60, purpose: "Aproximación previa", rpe: "5" },
      ];
    } else {
      specs = [
        { pct: 0.5, reps: 10, restSeconds: 45, purpose: "Activación técnica ligera", rpe: "4" },
      ];
    }
  }

  const seen = new Set<number>();
  const steps: SmartWarmupStep[] = [];
  for (const spec of specs) {
    const snapped = spec.forceBar
      ? barKg
      : snapWarmupLoad(resolvedTargetKg * spec.pct, category, barKg, inventory);
    if (snapped >= resolvedTargetKg) continue;
    if (seen.has(snapped)) continue;
    seen.add(snapped);
    steps.push({
      entry: makeWarmupEntry(steps.length + 1, snapped, spec.reps, spec.rpe),
      pct: spec.pct,
      restSeconds: spec.restSeconds,
      purpose: spec.purpose,
    });
  }

  // Safety guarantee: never return empty steps
  if (steps.length === 0) {
    const fallbackKg =
      category === "barbell"
        ? barKg
        : Math.max(
            category === "dumbbell" ? 2 : 2.5,
            roundDownToStep(resolvedTargetKg * 0.5, category === "dumbbell" ? 2 : 2.5),
          );
    steps.push({
      entry: makeWarmupEntry(1, fallbackKg, 8, "4"),
      pct: 0.5,
      restSeconds: 45,
      purpose: "Activación técnica previa",
    });
  }

  const weightsSummary = steps.map((s) => `${s.entry.weight} kg`).join(" · ");
  const sourceNote =
    source === "active_input" ? "" : ` (basado en ${SOURCE_LABELS[source]}: ${resolvedTargetKg} kg)`;

  return {
    resolvedTargetKg,
    source,
    bannerMessage: `+${steps.length} ${steps.length === 1 ? "aproximación" : "aproximaciones"} (${weightsSummary})${sourceNote}.`,
    steps,
    entries: steps.map((s) => s.entry),
  };
}

export function useWarmupGenerator() {
  const { barKg, loadableInventory } = useGymSettings();

  const buildForTarget = useCallback(
    (targetWeightKg: number): SetEntry[] =>
      buildWarmupSetEntries({
        targetWeightKg,
        barKg,
        inventory: loadableInventory,
      }),
    [barKg, loadableInventory],
  );

  const buildSmartPlan = useCallback(
    (opts: Omit<SmartWarmupPlanOptions, "barKg" | "inventory">): SmartWarmupPlanResult =>
      buildSmartWarmupPlan({
        ...opts,
        barKg,
        inventory: loadableInventory,
      }),
    [barKg, loadableInventory],
  );

  return { buildForTarget, buildSmartPlan };
}
