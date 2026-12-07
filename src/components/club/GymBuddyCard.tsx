/**
 * GymBuddyCard.tsx — Emparejamiento inteligente de Spotter / Gym Buddy por horario
 * y tier de fuerza (`useMuscleRanks`) sin exponer datos privados de otros socios.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, ShieldCheck, Users } from "lucide-react";
import { AppleSelect } from "@/components/ui/AppleSelect";
import { ACCENT, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import { useMuscleRanks } from "@/hooks/useMuscleRanks";
import {
  deriveStrengthTierFromRank,
  matchGymBuddies,
  STRENGTH_TIER_LABEL,
  TIME_WINDOW_OPTIONS,
  type GymBuddyCandidate,
  type TrainingTimeWindow,
} from "@/lib/community/gymBuddyMatcher";
import type { RankId } from "@/lib/ranks/rankConfig";
import { hapticLight, hapticSuccess } from "@/lib/pwa/haptics";
import { listSpotRequests, requestFloorSpot } from "@/services/gymOperationsService";

const MUSCLE_FOCUS_OPTIONS = [
  { value: "Pecho / Empuje", label: "Pecho / Empuje" },
  { value: "Pierna / Sentadilla", label: "Pierna / Sentadilla" },
  { value: "Espalda / Jalón", label: "Espalda / Jalón" },
  { value: "Full Body", label: "Full Body" },
] as const;

interface GymBuddyCardProps {
  userId: string;
  athleteAlias: string;
}

export function GymBuddyCard({ userId, athleteAlias }: GymBuddyCardProps) {
  const ranksState = useMuscleRanks(userId);
  const [timeWindow, setTimeWindow] = useState<TrainingTimeWindow>("tarde");
  const [muscleFocus, setMuscleFocus] = useState<string>("Pecho / Empuje");
  const [stationLabel, setStationLabel] = useState("Zona Libre");
  const [candidates, setCandidates] = useState<GymBuddyCandidate[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const myTier = useMemo(() => {
    const rankOrder: readonly RankId[] = [
      "unranked",
      "bronze",
      "silver",
      "gold",
      "platinum",
      "diamond",
      "elite",
      "obsidian",
    ];
    let totalCount = 0;
    let weightedSum = 0;
    rankOrder.forEach((rankId, idx) => {
      const count = ranksState.distribution[rankId] ?? 0;
      totalCount += count;
      weightedSum += idx * count;
    });
    if (totalCount === 0) return "intermedio" as const;
    return deriveStrengthTierFromRank(weightedSum / totalCount);
  }, [ranksState.distribution]);

  const loadSpots = useCallback(async () => {
    const rows = await listSpotRequests();
    const mapped: GymBuddyCandidate[] = rows.map((row) => ({
      id: row.id,
      userId: row.userId || row.id,
      alias: row.athleteName,
      timeWindow: (row.timeWindow as TrainingTimeWindow) || "tarde",
      strengthTier:
        row.strengthTier === "principiante" ||
        row.strengthTier === "intermedio" ||
        row.strengthTier === "avanzado" ||
        row.strengthTier === "elite"
          ? row.strengthTier
          : "intermedio",
      muscleFocus: row.muscleFocus || row.exerciseName || "Full Body",
      stationLabel: row.stationLabel || "Piso",
      exerciseName: row.exerciseName,
    }));
    setCandidates(mapped);
  }, []);

  useEffect(() => {
    void loadSpots();
  }, [loadSpots]);

  const matches = useMemo(
    () =>
      matchGymBuddies(
        {
          userId,
          timeWindow,
          strengthTier: myTier,
          muscleFocus,
        },
        candidates,
      ),
    [userId, timeWindow, myTier, muscleFocus, candidates],
  );

  const handlePublish = async () => {
    hapticLight();
    setPublishing(true);
    await requestFloorSpot({
      userId,
      athleteName: athleteAlias,
      exerciseName: muscleFocus,
      stationLabel,
      timeWindow,
      strengthTier: myTier,
      muscleFocus,
    });
    hapticSuccess();
    setPublishing(false);
    setNotice("Disponibilidad publicada en piso para spotters compatibles.");
    await loadSpots();
  };

  return (
    <section
      aria-label="Gym Buddy y Spotter Inteligente"
      className="space-y-3 rounded-2xl border p-4"
      style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Users size={18} style={{ color: ACCENT.base }} aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold" style={{ color: TEXT.primary }}>
              Gym Buddy · Spotter Inteligente
            </h3>
            <p className="font-mono text-xs tabular-nums" style={{ color: TEXT.secondary }}>
              Tu nivel: {STRENGTH_TIER_LABEL[myTier]} · Privacidad protegida
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadSpots()}
          aria-label="Actualizar spotters"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform active:scale-[0.98]"
          style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
        >
          <RefreshCw size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <AppleSelect
          ariaLabel="Horario de entrenamiento"
          value={timeWindow}
          onChange={(v) => setTimeWindow(v as TrainingTimeWindow)}
          options={[...TIME_WINDOW_OPTIONS]}
        />
        <AppleSelect
          ariaLabel="Enfoque muscular"
          value={muscleFocus}
          onChange={(v) => setMuscleFocus(v)}
          options={[...MUSCLE_FOCUS_OPTIONS]}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={stationLabel}
          onChange={(e) => setStationLabel(e.target.value)}
          placeholder="Zona / Estación (ej. Rack 2)"
          className="h-11 min-w-0 flex-1 rounded-xl border px-3 text-xs outline-none"
          style={{
            backgroundColor: SURFACE.l2,
            borderColor: GLASS.border,
            color: TEXT.primary,
          }}
        />
        <button
          type="button"
          disabled={publishing}
          onClick={() => void handlePublish()}
          className="h-11 rounded-xl px-4 text-xs font-semibold transition-transform active:scale-[0.98] disabled:opacity-40"
          style={{ backgroundColor: ACCENT.base, color: TEXT.onAccent }}
        >
          {publishing ? "Publicando…" : "Buscar Spotter"}
        </button>
      </div>

      {notice && (
        <p
          role="status"
          className="rounded-xl border px-3 py-2 text-xs"
          style={{
            backgroundColor: STATUS.success.muted,
            borderColor: STATUS.success.border,
            color: STATUS.success.text,
          }}
        >
          {notice}
        </p>
      )}

      {matches.length === 0 ? (
        <p className="text-xs" style={{ color: TEXT.tertiary }}>
          Aún no hay otros socios en este bloque horario. Publica tu disponibilidad arriba.
        </p>
      ) : (
        <div className="space-y-2">
          {matches.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-2 rounded-xl border p-3"
              style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck size={14} style={{ color: STATUS.success.text }} aria-hidden="true" />
                  <p className="truncate text-xs font-bold" style={{ color: TEXT.primary }}>
                    {m.alias} · {m.stationLabel}
                  </p>
                </div>
                <p className="truncate text-xs" style={{ color: TEXT.secondary }}>
                  {m.matchReason}
                </p>
              </div>
              <span
                className="shrink-0 rounded-full px-2.5 py-1 font-mono text-xs font-bold tabular-nums"
                style={{ backgroundColor: STATUS.success.muted, color: STATUS.success.text }}
              >
                {m.compatibilityScore}% match
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
