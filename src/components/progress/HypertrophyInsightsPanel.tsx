import { useMemo } from "react";
import { Activity, Scale, TrendingUp } from "lucide-react";
import { ACCENT, GLASS, SURFACE, TEXT, TYPE } from "@/design/tokens";
import {
  computeHypertrophyAnalytics,
  type AnalyticsSetInput,
} from "@/engines/hypertrophyAnalyticsEngine";
import { useExerciseCatalog } from "@/hooks/useExerciseCatalog";

interface HypertrophyInsightsPanelProps {
  sets?: AnalyticsSetInput[];
  workoutsThisMonth?: number;
}

export function HypertrophyInsightsPanel({
  sets = [],
}: HypertrophyInsightsPanelProps) {
  const { exercises: catalog } = useExerciseCatalog();
  const catalogMap = useMemo(
    () => new Map(catalog.map((ex) => [ex.id, ex])),
    [catalog],
  );

  const report = useMemo(
    () => computeHypertrophyAnalytics(sets, catalogMap),
    [sets, catalogMap],
  );

  const hasRpeData = useMemo(
    () => sets.some((s) => !s.isWarmup && (s.reps ?? 0) > 0 && s.rpe != null),
    [sets],
  );

  const hasWorkingSets = report.totalWorkingSets > 0;
  const stimulusDisplay = hasRpeData ? `${report.effectiveStimulusPercent}%` : "—";
  const symmetryDisplay = hasWorkingSets ? `${report.symmetryIndex}%` : "—";

  return (
    <section
      className="min-w-0 max-w-full overflow-hidden rounded-3xl border p-4 sm:p-5"
      style={{
        backgroundColor: SURFACE.l1,
        borderColor: GLASS.border,
      }}
    >
      <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: ACCENT.subtle,
              border: `1px solid ${ACCENT.border}`,
            }}
          >
            <Activity size={15} color={ACCENT.base} aria-hidden="true" />
          </span>
          <h2
            className="truncate text-sm font-bold tracking-tight"
            style={{ color: TEXT.primary }}
          >
            Analítica de Hipertrofia &amp; Simetría
          </h2>
        </div>
        <span
          className="shrink-0 rounded-full border px-2.5 py-0.5 tabular-nums"
          style={{
            backgroundColor: GLASS.fillSubtle,
            borderColor: GLASS.border,
            color: TEXT.secondary,
            fontFamily: TYPE.mono.font,
            fontSize: TYPE.label.size,
            lineHeight: TYPE.label.lineHeight,
          }}
        >
          {catalog.length} ejercicios
        </span>
      </div>

      <div className="grid min-w-0 grid-cols-2 gap-2.5">
        <div
          className="min-w-0 overflow-hidden rounded-2xl border p-3"
          style={{
            backgroundColor: SURFACE.sunken,
            borderColor: GLASS.border,
          }}
        >
          <div
            className="leading-snug"
            style={{
              fontSize: TYPE.label.size,
              color: TEXT.secondary,
            }}
          >
            Calidad de Estímulo (RIR 0–3)
          </div>
          <div
            className="mt-1.5 font-bold leading-none tabular-nums"
            style={{
              fontFamily: TYPE.mono.font,
              fontSize: TYPE.title2.size,
              color: hasRpeData ? TEXT.primary : TEXT.tertiary,
            }}
          >
            {stimulusDisplay}
          </div>
          {!hasRpeData && (
            <p
              className="mt-1.5 break-words"
              style={{
                fontSize: TYPE.caption.size,
                lineHeight: TYPE.caption.lineHeight,
                color: TEXT.tertiary,
                marginBottom: 0,
              }}
            >
              Registra RPE en tus series
            </p>
          )}
        </div>

        <div
          className="min-w-0 overflow-hidden rounded-2xl border p-3"
          style={{
            backgroundColor: SURFACE.sunken,
            borderColor: GLASS.border,
          }}
        >
          <div
            className="flex items-center gap-1 leading-snug"
            style={{
              fontSize: TYPE.label.size,
              color: TEXT.secondary,
            }}
          >
            <Scale size={12} aria-hidden="true" className="shrink-0" />
            <span className="truncate">Índice de Simetría</span>
          </div>
          <div
            className="mt-1.5 font-bold leading-none tabular-nums"
            style={{
              fontFamily: TYPE.mono.font,
              fontSize: TYPE.title2.size,
              color: hasWorkingSets ? ACCENT.text : TEXT.tertiary,
            }}
          >
            {symmetryDisplay}
          </div>
          {!hasWorkingSets && (
            <p
              className="mt-1.5 break-words"
              style={{
                fontSize: TYPE.caption.size,
                lineHeight: TYPE.caption.lineHeight,
                color: TEXT.tertiary,
                marginBottom: 0,
              }}
            >
              Completa sesiones para calcular
            </p>
          )}
        </div>
      </div>

      {report.topForecasts.length > 0 && (
        <div
          className="mt-3 border-t pt-2"
          style={{ borderColor: GLASS.border }}
        >
          {report.topForecasts.map((f, index) => (
            <div
              key={f.exerciseId}
              className="flex min-w-0 items-center justify-between gap-2 py-2 text-xs"
              style={
                index > 0
                  ? { borderTop: `1px solid ${GLASS.border}` }
                  : undefined
              }
            >
              <span
                className="flex min-w-0 items-center gap-1.5 font-medium"
                style={{ color: TEXT.primary }}
              >
                <TrendingUp
                  size={13}
                  color={ACCENT.base}
                  aria-hidden="true"
                  className="shrink-0"
                />
                <span className="truncate">{f.exerciseName}</span>
              </span>
              <span
                className="shrink-0 tabular-nums"
                style={{
                  fontFamily: TYPE.mono.font,
                  color: TEXT.secondary,
                }}
              >
                Actual {f.currentBestE1rmKg} kg →{" "}
                <strong style={{ color: TEXT.primary }}>
                  30d: {f.projected30dE1rmKg} kg
                </strong>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
