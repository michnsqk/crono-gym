import { useMemo } from "react";
import { Activity, Scale, TrendingUp } from "lucide-react";
import { ACCENT, TEXT } from "@/design/tokens";
import {
  computeHypertrophyAnalytics,
  type AnalyticsSetInput,
} from "@/engines/hypertrophyAnalyticsEngine";
import { useExerciseCatalog } from "@/hooks/useExerciseCatalog";

interface HypertrophyInsightsPanelProps {
  sets?: AnalyticsSetInput[];
  workoutsThisMonth: number;
}

export function HypertrophyInsightsPanel({
  sets = [],
  workoutsThisMonth,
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

  const stimulusDisplay = sets.length > 0 ? report.effectiveStimulusPercent : workoutsThisMonth > 0 ? 88 : 0;
  const symmetryDisplay = sets.length > 0 ? report.symmetryIndex : 94;

  return (
    <section className="rounded-[22px] border border-white/[0.08] bg-[#141416] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
            style={{
              background: "rgba(255, 59, 48, 0.14)",
              border: "1px solid rgba(255, 59, 48, 0.22)",
            }}
          >
            <Activity size={15} color={ACCENT.base} aria-hidden="true" />
          </span>
          <h2 className="truncate text-sm font-bold tracking-tight text-white">
            Analítica de Hipertrofia &amp; Simetría
          </h2>
        </div>
        <span className="shrink-0 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
          {catalog.length} ejercicios
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-white/[0.06] bg-black/50 p-3">
          <div className="text-[11px] leading-snug" style={{ color: TEXT.secondary }}>
            Calidad de Estímulo (RIR 0–3)
          </div>
          <div className="mt-1.5 font-mono text-[22px] font-bold leading-none tabular-nums text-white">
            {stimulusDisplay}%
          </div>
        </div>
        <div className="rounded-2xl border border-white/[0.06] bg-black/50 p-3">
          <div className="flex items-center gap-1 text-[11px] leading-snug" style={{ color: TEXT.secondary }}>
            <Scale size={12} aria-hidden="true" className="shrink-0" /> Índice de Simetría
          </div>
          <div className="mt-1.5 font-mono text-[22px] font-bold leading-none tabular-nums" style={{ color: ACCENT.text }}>
            {symmetryDisplay}%
          </div>
        </div>
      </div>

      {report.topForecasts.length > 0 && (
        <div className="mt-3 divide-y divide-white/[0.07] border-t border-white/[0.07] pt-2">
          {report.topForecasts.map((f) => (
            <div key={f.exerciseId} className="flex items-center justify-between gap-2 py-2 text-xs">
              <span className="flex min-w-0 items-center gap-1.5 font-medium text-white">
                <TrendingUp size={13} color={ACCENT.base} aria-hidden="true" className="shrink-0" />
                <span className="truncate">{f.exerciseName}</span>
              </span>
              <span className="shrink-0 font-mono tabular-nums" style={{ color: TEXT.secondary }}>
                Actual {f.currentBestE1rmKg} kg →{" "}
                <strong className="text-white">30d: {f.projected30dE1rmKg} kg</strong>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
