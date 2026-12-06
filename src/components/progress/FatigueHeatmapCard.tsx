/**
 * FatigueHeatmapCard.tsx — 7-day muscle fatigue heatmap (react-muscle-highlighter)
 * + automatic Deload Detector card for `/progreso`.
 *
 * Strictly flat Apple HIG OLED design (`SURFACE.l1`, `SURFACE.l2`, `tokens.ts`),
 * zero nested cards, zero raw hex/rgba literals, `font-mono tabular-nums`,
 * and >=44px touch targets.
 */

import { useMemo, useState } from "react";
import Body from "react-muscle-highlighter";
import { AlertTriangle, CheckCircle2, Flame } from "lucide-react";
import { ACCENT, DIAGRAM, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import { useFatigueAnalytics, type FatigueLevel } from "@/hooks/useFatigueAnalytics";
import { hapticLight, hapticSuccess } from "@/lib/pwa/haptics";

export interface FatigueHeatmapCardProps {
  userId: string | null;
}

const LEVEL_COLOR: Record<FatigueLevel, string> = {
  recovered: SURFACE.l2,
  optimal: STATUS.success.base,
  overloaded: ACCENT.base,
};

const LEVEL_TEXT_COLOR: Record<FatigueLevel, string> = {
  recovered: TEXT.tertiary,
  optimal: STATUS.success.text,
  overloaded: ACCENT.text,
};

const LEVEL_LABEL: Record<FatigueLevel, string> = {
  recovered: "Recuperado",
  optimal: "Óptimo",
  overloaded: "Sobrecarga",
};

export function FatigueHeatmapCard({ userId }: FatigueHeatmapCardProps) {
  const { muscles, totalSets7d, deload, deloadActive, toggleDeloadActive, loading } =
    useFatigueAnalytics(userId);
  const [side, setSide] = useState<"front" | "back">("front");

  const bodyData = useMemo(
    () =>
      muscles.map((m) => ({
        slug: m.slug,
        styles: {
          fill: m.effectiveSets > 0 ? LEVEL_COLOR[m.level] : DIAGRAM.inert,
          stroke: m.effectiveSets > 0 ? GLASS.borderStrong : DIAGRAM.inert,
          strokeWidth: m.effectiveSets > 0 ? 1.5 : 1,
        },
      })),
    [muscles],
  );

  const activeMuscles = useMemo(
    () =>
      [...muscles]
        .filter((m) => m.effectiveSets > 0)
        .sort((a, b) => b.effectiveSets - a.effectiveSets)
        .slice(0, 6),
    [muscles],
  );

  return (
    <section
      aria-label="Mapa de calor muscular 7 días y detector de descarga"
      className="w-full space-y-4 rounded-2xl border p-4"
      style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Flame size={16} style={{ color: ACCENT.base }} aria-hidden="true" />
            <h3 className="text-sm font-bold text-white">Fatiga Muscular (7 días)</h3>
          </div>
          <p className="mt-0.5 font-mono text-xs tabular-nums" style={{ color: TEXT.secondary }}>
            {loading && totalSets7d === 0
              ? "Analizando últimas sesiones…"
              : `${totalSets7d} series efectivas registradas`}
          </p>
        </div>

        <div
          className="grid grid-cols-2 rounded-xl border p-1"
          style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
          role="group"
          aria-label="Vista anatómica de fatiga"
        >
          {(
            [
              ["front", "Frontal"],
              ["back", "Posterior"],
            ] as const
          ).map(([value, label]) => {
            const active = side === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  hapticLight();
                  setSide(value);
                }}
                className="flex h-11 items-center justify-center rounded-lg px-3 text-xs font-semibold transition-transform duration-150 active:scale-[0.98]"
                style={{
                  backgroundColor: active ? SURFACE.l1 : "transparent",
                  color: active ? TEXT.primary : TEXT.tertiary,
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Leyenda discreta */}
      <div className="flex flex-wrap items-center gap-3 text-[11px]" style={{ color: TEXT.secondary }}>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: DIAGRAM.inert }} />
          Recuperado (&lt;5)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: STATUS.success.base }} />
          Óptimo (5–14)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ACCENT.base }} />
          Sobrecarga (15+)
        </span>
      </div>

      <div className="grid items-center gap-4 sm:grid-cols-[200px_1fr]">
        <div className="mx-auto flex w-[180px] items-center justify-center">
          <Body
            data={bodyData}
            side={side}
            scale={0.78}
            border={DIAGRAM.figureStroke}
            defaultFill={DIAGRAM.inert}
            defaultStroke={DIAGRAM.inert}
            defaultStrokeWidth={1}
          />
        </div>

        <div className="space-y-2">
          {activeMuscles.length === 0 ? (
            <p className="text-xs leading-relaxed" style={{ color: TEXT.tertiary }}>
              Aún no hay series efectivas en los últimos 7 días. Al completar tu próximo entrenamiento verás aquí la distribución de carga por músculo.
            </p>
          ) : (
            <div className="divide-y" style={{ borderColor: GLASS.border }}>
              {activeMuscles.map((m) => (
                <div
                  key={m.slug}
                  className="flex min-h-[44px] items-center justify-between gap-2 py-1.5"
                >
                  <span className="truncate text-xs font-semibold text-white">{m.label}</span>
                  <div className="flex shrink-0 items-center gap-2 font-mono text-xs tabular-nums">
                    <span style={{ color: TEXT.secondary }}>{m.effectiveSets}s</span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: SURFACE.l2,
                        color: LEVEL_TEXT_COLOR[m.level],
                      }}
                    >
                      {LEVEL_LABEL[m.level]}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {(deload.needsDeload || deloadActive) && (
        <div
          role="status"
          className="space-y-2.5 rounded-xl border p-3"
          style={{
            backgroundColor: SURFACE.l2,
            borderColor: deloadActive ? STATUS.success.base : STATUS.warning.base,
          }}
        >
          <div className="flex items-start gap-2">
            {deloadActive ? (
              <CheckCircle2
                size={16}
                className="mt-0.5 shrink-0"
                style={{ color: STATUS.success.text }}
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                size={16}
                className="mt-0.5 shrink-0"
                style={{ color: STATUS.warning.text }}
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white">
                {deloadActive
                  ? "Semana de descarga activa (-15% carga · -40% series)"
                  : "Detector de Deload · Se recomienda descarga"}
              </p>
              {!deloadActive && deload.reasons.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-[11px]" style={{ color: TEXT.secondary }}>
                  {deload.reasons.map((reason) => (
                    <li key={reason}>• {reason}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticSuccess();
              toggleDeloadActive();
            }}
            className="flex h-11 w-full items-center justify-center rounded-xl font-mono text-xs font-bold tabular-nums transition-transform duration-150 active:scale-[0.98]"
            style={{
              backgroundColor: deloadActive ? SURFACE.l1 : STATUS.warning.base,
              color: deloadActive ? TEXT.primary : TEXT.inverse,
              border: `1px solid ${deloadActive ? GLASS.borderStrong : STATUS.warning.base}`,
            }}
          >
            {deloadActive
              ? "Desactivar semana de descarga"
              : `Activar descarga (-${deload.loadReductionPct}% carga · -${deload.volumeReductionPct}% series)`}
          </button>
        </div>
      )}
    </section>
  );
}
