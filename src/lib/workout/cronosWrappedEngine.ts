/**
 * cronosWrappedEngine.ts — Cálculo puro de equivalencias reales de tonelaje
 * y resumen mensual "Cronos Wrapped" listo para Canvas / Web Share API.
 */

export interface TonnageEquivalence {
  label: string;
  count: number;
  unitKg: number;
  headline: string;
}

export interface WrappedLogSample {
  id: string;
  completedAt: string;
  volumeKg: number;
  muscles: readonly string[];
  bestExercise?: string;
  bestWeightKg?: number;
  bestReps?: number;
}

export interface MonthlyWrappedSummary {
  monthLabel: string;
  sessionsCount: number;
  totalVolumeKg: number;
  equivalence: TonnageEquivalence;
  topMuscles: { muscle: string; count: number }[];
  bestLift: { exercise: string; weightKg: number; reps: number } | null;
  weeklyStreakEstimate: number;
}

const REAL_OBJECTS: readonly { label: string; plural: string; unitKg: number }[] = [
  { label: "moto deportiva", plural: "motos deportivas", unitKg: 200 },
  { label: "auto compacto", plural: "autos compactos", unitKg: 1150 },
  { label: "elefante africano", plural: "elefantes africanos", unitKg: 5400 },
  { label: "autobús urbano", plural: "autobuses urbanos", unitKg: 12000 },
  { label: "ballena jorobada", plural: "ballenas jorobadas", unitKg: 30000 },
  { label: "Boeing 737", plural: "Boeing 737", unitKg: 41000 },
];

export function getTonnageEquivalence(totalKg: number): TonnageEquivalence {
  const safeKg = Number.isFinite(totalKg) && totalKg > 0 ? Math.round(totalKg) : 0;
  if (safeKg === 0) {
    return {
      label: "mancuerna base",
      count: 0,
      unitKg: 20,
      headline: "Completa tu primera serie para desbloquear tu equivalencia real.",
    };
  }

  let chosen = REAL_OBJECTS[0];
  for (const candidate of REAL_OBJECTS) {
    if (safeKg >= candidate.unitKg) {
      chosen = candidate;
    }
  }

  const ratio = safeKg / chosen.unitKg;
  const rounded = ratio >= 10 ? Math.round(ratio) : Number(ratio.toFixed(1));
  const unitText = rounded === 1 ? chosen.label : chosen.plural;

  return {
    label: chosen.label,
    count: rounded,
    unitKg: chosen.unitKg,
    headline: `Levantaste el equivalente a ${rounded} ${unitText} (${safeKg.toLocaleString("es-MX")} kg)`,
  };
}

export function buildMonthlyWrappedSummary(
  logs: readonly WrappedLogSample[],
  referenceDate: Date = new Date(),
): MonthlyWrappedSummary {
  const targetYear = referenceDate.getUTCFullYear();
  const targetMonth = referenceDate.getUTCMonth();

  const monthLogs = logs.filter((log) => {
    const dt = new Date(log.completedAt);
    return (
      !Number.isNaN(dt.getTime()) &&
      dt.getUTCFullYear() === targetYear &&
      dt.getUTCMonth() === targetMonth
    );
  });

  const totalVolumeKg = Math.round(
    monthLogs.reduce((acc, log) => acc + Math.max(0, log.volumeKg || 0), 0),
  );

  const muscleCounts = new Map<string, number>();
  let bestLift: MonthlyWrappedSummary["bestLift"] = null;
  const uniqueDays = new Set<string>();

  for (const log of monthLogs) {
    const dayKey = new Date(log.completedAt).toISOString().slice(0, 10);
    uniqueDays.add(dayKey);

    for (const m of log.muscles) {
      const clean = m.trim();
      if (!clean) continue;
      muscleCounts.set(clean, (muscleCounts.get(clean) ?? 0) + 1);
    }

    if (
      log.bestExercise &&
      typeof log.bestWeightKg === "number" &&
      log.bestWeightKg > (bestLift?.weightKg ?? 0)
    ) {
      bestLift = {
        exercise: log.bestExercise,
        weightKg: log.bestWeightKg,
        reps: log.bestReps ?? 1,
      };
    }
  }

  const topMuscles = [...muscleCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([muscle, count]) => ({ muscle, count }));

  const monthLabel = referenceDate.toLocaleDateString("es-MX", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return {
    monthLabel,
    sessionsCount: monthLogs.length,
    totalVolumeKg,
    equivalence: getTonnageEquivalence(totalVolumeKg),
    topMuscles,
    bestLift,
    weeklyStreakEstimate: Math.min(4, Math.max(monthLogs.length > 0 ? 1 : 0, Math.round(uniqueDays.size / 3))),
  };
}
