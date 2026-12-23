/**
 * detrainingScale.ts — Modo Regreso Inteligente (IDEA-07).
 *
 * Pure function that detects inactivity gaps (>= 10 days since the most recent
 * logged exercise) and computes a safe, non-destructive load readaptation factor
 * to prevent extreme DOMS or overload on day 1 back.
 */

export interface DetrainingPlan {
  active: boolean;
  daysInactive: number;
  tier: "none" | "light" | "medium" | "reset";
  /** Multiplier applied to working set loads (e.g. 0.90 = -10%). */
  loadFactor: number;
  reductionPercent: number;
  maxSuggestedRpe: number | null;
  title: string;
  subtitle: string;
}

const MS_PER_DAY = 86_400_000;

export function computeDetrainingPlan(
  lastPerformedDatesIso: readonly (string | null | undefined)[],
  nowMs: number = Date.now(),
): DetrainingPlan {
  let latestMs: number | null = null;
  for (const iso of lastPerformedDatesIso) {
    if (!iso) continue;
    const parsed = Date.parse(iso);
    if (!Number.isFinite(parsed)) continue;
    if (latestMs === null || parsed > latestMs) {
      latestMs = parsed;
    }
  }

  if (latestMs === null) {
    return {
      active: false,
      daysInactive: 0,
      tier: "none",
      loadFactor: 1,
      reductionPercent: 0,
      maxSuggestedRpe: null,
      title: "",
      subtitle: "",
    };
  }

  const daysInactive = Math.max(0, Math.floor((nowMs - latestMs) / MS_PER_DAY));
  if (daysInactive < 10) {
    return {
      active: false,
      daysInactive,
      tier: "none",
      loadFactor: 1,
      reductionPercent: 0,
      maxSuggestedRpe: null,
      title: "",
      subtitle: "",
    };
  }

  if (daysInactive <= 20) {
    return {
      active: true,
      daysInactive,
      tier: "light",
      loadFactor: 0.9,
      reductionPercent: 10,
      maxSuggestedRpe: 8,
      title: `Modo Regreso · ${daysInactive} días sin entrenar`,
      subtitle: "Ajusta −10% solo hoy (RPE máx. 8) para retomar sin agujetas extremas.",
    };
  }

  if (daysInactive <= 45) {
    return {
      active: true,
      daysInactive,
      tier: "medium",
      loadFactor: 0.85,
      reductionPercent: 15,
      maxSuggestedRpe: 7.5,
      title: `Modo Regreso · ${daysInactive} días sin entrenar`,
      subtitle: "Readaptación segura −15% solo hoy (RPE máx. 7–8) sin alterar tu rutina base.",
    };
  }

  return {
    active: true,
    daysInactive,
    tier: "reset",
    loadFactor: 0.75,
    reductionPercent: 25,
    maxSuggestedRpe: 7,
    title: `Semana de Retorno · ${daysInactive} días de pausa`,
    subtitle: "Reinicio controlado −25% solo hoy (RPE máx. 7) para proteger articulaciones.",
  };
}
