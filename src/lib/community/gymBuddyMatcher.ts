/**
 * gymBuddyMatcher.ts — Emparejamiento puro de Gym Buddy / Spotter Inteligente.
 * Cruza horario de entrenamiento, tier de fuerza (derivado de useMuscleRanks)
 * y enfoque muscular sin exponer PII ni métricas sensibles de otros socios.
 */

export type TrainingTimeWindow = "manana" | "mediodia" | "tarde" | "noche";
export type StrengthTier = "principiante" | "intermedio" | "avanzado" | "elite";

export interface GymBuddyCandidate {
  id: string;
  userId: string;
  alias: string;
  timeWindow: TrainingTimeWindow;
  strengthTier: StrengthTier;
  muscleFocus: string;
  stationLabel: string;
  exerciseName?: string;
}

export interface GymBuddyMatch {
  id: string;
  alias: string;
  timeWindow: TrainingTimeWindow;
  strengthTier: StrengthTier;
  muscleFocus: string;
  stationLabel: string;
  compatibilityScore: number;
  matchReason: string;
}

const TIER_ORDER: Record<StrengthTier, number> = {
  principiante: 0,
  intermedio: 1,
  avanzado: 2,
  elite: 3,
};

const WINDOW_ORDER: Record<TrainingTimeWindow, number> = {
  manana: 0,
  mediodia: 1,
  tarde: 2,
  noche: 3,
};

export const TIME_WINDOW_OPTIONS: readonly { value: TrainingTimeWindow; label: string }[] = [
  { value: "manana", label: "Mañana (06:00–11:00)" },
  { value: "mediodia", label: "Mediodía (11:00–15:00)" },
  { value: "tarde", label: "Tarde (15:00–19:00)" },
  { value: "noche", label: "Noche (19:00–23:00)" },
];

export const STRENGTH_TIER_LABEL: Record<StrengthTier, string> = {
  principiante: "Base",
  intermedio: "Intermedio",
  avanzado: "Avanzado",
  elite: "Élite",
};

/**
 * Mapea el índice promedio de rango muscular (0..7) hacia un tier seguro.
 */
export function deriveStrengthTierFromRank(avgRankIndex: number): StrengthTier {
  if (!Number.isFinite(avgRankIndex) || avgRankIndex < 1.5) return "principiante";
  if (avgRankIndex < 3.5) return "intermedio";
  if (avgRankIndex < 5.5) return "avanzado";
  return "elite";
}

/**
 * Limita el alias visible para no exponer apellidos completos ni correos.
 */
export function toSafeBuddyAlias(rawName: string): string {
  const clean = rawName.trim().split(/\s+/)[0] || "Socio";
  return clean.includes("@") ? "Socio Cronos" : clean.slice(0, 18);
}

export function matchGymBuddies(
  me: {
    userId: string;
    timeWindow: TrainingTimeWindow;
    strengthTier: StrengthTier;
    muscleFocus: string;
  },
  candidates: readonly GymBuddyCandidate[],
  limit = 6,
): GymBuddyMatch[] {
  const myTierIdx = TIER_ORDER[me.strengthTier];
  const myWinIdx = WINDOW_ORDER[me.timeWindow];
  const myFocus = me.muscleFocus.trim().toLowerCase();

  const matches: GymBuddyMatch[] = [];

  for (const candidate of candidates) {
    if (!candidate.userId || candidate.userId === me.userId) continue;

    const winDiff = Math.abs(WINDOW_ORDER[candidate.timeWindow] - myWinIdx);
    const tierDiff = Math.abs(TIER_ORDER[candidate.strengthTier] - myTierIdx);

    // Excluir horarios muy lejanos (>1 bloque) o brechas de fuerza >1 nivel
    if (winDiff > 1 || tierDiff > 1) continue;

    let score = 50;
    const reasons: string[] = [];

    if (winDiff === 0) {
      score += 25;
      reasons.push("Mismo horario");
    } else {
      score += 10;
      reasons.push("Horario cercano");
    }

    if (tierDiff === 0) {
      score += 15;
      reasons.push("Nivel idéntico");
    } else {
      score += 5;
      reasons.push("Nivel compatible");
    }

    const candFocus = candidate.muscleFocus.trim().toLowerCase();
    if (myFocus && candFocus && (candFocus === myFocus || candFocus.includes(myFocus) || myFocus.includes(candFocus))) {
      score += 10;
      reasons.push(`Enfoque ${candidate.muscleFocus}`);
    }

    matches.push({
      id: candidate.id,
      alias: toSafeBuddyAlias(candidate.alias),
      timeWindow: candidate.timeWindow,
      strengthTier: candidate.strengthTier,
      muscleFocus: candidate.muscleFocus,
      stationLabel: candidate.stationLabel,
      compatibilityScore: Math.min(100, score),
      matchReason: reasons.join(" · "),
    });
  }

  return matches
    .sort((a, b) => b.compatibilityScore - a.compatibilityScore)
    .slice(0, Math.max(1, limit));
}
