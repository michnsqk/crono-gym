import { useMemo, useState } from "react";
import { Activity, Clock, ShieldAlert, Sparkles, X } from "lucide-react";
import { ACCENT, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import type { SessionCheckinInput } from "@/hooks/useProfile";
import { hapticLight, hapticMedium } from "@/lib/pwa/haptics";
import {
  JOINT_DISCOMFORT_LABELS,
  type AdaptiveSessionPlan,
  type JointDiscomfortArea,
} from "@/lib/workout/adaptiveSessionEngine";

const SLEEP_CHOICES = [5, 6, 7, 8, 9] as const;
const TIME_CHOICES: Array<{ value: number; label: string }> = [
  { value: 30, label: "30 min" },
  { value: 45, label: "45 min" },
  { value: 60, label: "60+ min" },
];
const JOINT_CHOICES: readonly JointDiscomfortArea[] = [
  "shoulder",
  "knee",
  "lower_back",
  "wrist",
  "elbow",
];

export interface PreWorkoutCheckinCardProps {
  onSave: (input: SessionCheckinInput) => Promise<boolean>;
  onDismiss: () => void;
  onApplyRecoveryLoad: () => void;
  previewAdaptation?: (input: {
    availableMinutes: number | null;
    jointDiscomfort: readonly JointDiscomfortArea[];
  }) => AdaptiveSessionPlan;
  onApplyAdaptivePlan?: (plan: AdaptiveSessionPlan) => void;
}

export function PreWorkoutCheckinCard({
  onSave,
  onDismiss,
  onApplyRecoveryLoad,
  previewAdaptation,
  onApplyAdaptivePlan,
}: PreWorkoutCheckinCardProps) {
  const [energy, setEnergy] = useState(4);
  const [sleepHours, setSleepHours] = useState(7);
  const [soreness, setSoreness] = useState(2);
  const [availableMinutes, setAvailableMinutes] = useState<number>(60);
  const [jointDiscomfort, setJointDiscomfort] = useState<JointDiscomfortArea[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedRecoveryMode, setSavedRecoveryMode] = useState(false);
  const [savedPlan, setSavedPlan] = useState<AdaptiveSessionPlan | null>(null);

  const isLowReadiness = energy <= 2 || sleepHours < 6 || soreness >= 4;
  const needsAdaptation = availableMinutes <= 45 || jointDiscomfort.length > 0;

  const livePreview = useMemo(() => {
    if (!previewAdaptation || !needsAdaptation) return null;
    return previewAdaptation({ availableMinutes, jointDiscomfort });
  }, [previewAdaptation, needsAdaptation, availableMinutes, jointDiscomfort]);

  const toggleJoint = (joint: JointDiscomfortArea) => {
    hapticLight();
    setJointDiscomfort((prev) =>
      prev.includes(joint) ? prev.filter((item) => item !== joint) : [...prev, joint],
    );
  };

  const handleSave = async () => {
    if (saving) return;
    hapticLight();
    setSaving(true);
    try {
      const notes =
        jointDiscomfort.length > 0
          ? `Molestia: ${jointDiscomfort.map((j) => JOINT_DISCOMFORT_LABELS[j]).join(", ")}`
          : null;
      await onSave({
        phase: "pre",
        energy,
        sleepHours,
        soreness,
        availableMinutes,
        jointDiscomfort,
        notes,
      });

      const computedPlan =
        needsAdaptation && previewAdaptation
          ? previewAdaptation({ availableMinutes, jointDiscomfort })
          : null;
      const hasChanges =
        computedPlan !== null &&
        (computedPlan.swaps.length > 0 ||
          computedPlan.trimmedSetsCount > 0 ||
          computedPlan.droppedExercisesCount > 0);

      if (isLowReadiness || hasChanges) {
        setSavedPlan(hasChanges ? computedPlan : null);
        setSavedRecoveryMode(true);
      } else {
        onDismiss();
      }
    } finally {
      setSaving(false);
    }
  };

  if (savedRecoveryMode) {
    return (
      <section
        aria-label="Ajuste automático por check-in"
        className="mx-auto mb-3 w-full min-w-0 max-w-md overflow-hidden rounded-2xl border p-4"
        style={{ backgroundColor: SURFACE.l1, borderColor: ACCENT.border }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2">
            <Sparkles size={16} style={{ color: ACCENT.text, flexShrink: 0, marginTop: 2 }} />
            <div className="min-w-0">
              <p className="text-xs font-bold text-white">
                Check-in guardado · Sesión adaptable lista
              </p>
              <p className="mt-0.5 text-xs" style={{ color: TEXT.secondary }}>
                {savedPlan
                  ? `Ajuste solo para hoy (tu rutina base queda intacta): ${
                      savedPlan.swaps.length > 0
                        ? `${savedPlan.swaps.length} reemplazo(s) articular(es)`
                        : ""
                    }${
                      savedPlan.swaps.length > 0 && savedPlan.trimmedSetsCount > 0 ? " · " : ""
                    }${
                      savedPlan.trimmedSetsCount > 0 || savedPlan.droppedExercisesCount > 0
                        ? `~${savedPlan.estimatedMinutes} min estimados`
                        : ""
                    }.`
                  : "Reportaste energía baja, poco sueño o fatiga alta. Si quieres, bajamos 10% tus cargas de hoy."}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Cerrar recomendación de recuperación"
            onClick={onDismiss}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-neutral-400"
          >
            <X size={16} />
          </button>
        </div>

        {savedPlan && savedPlan.swaps.length > 0 && (
          <ul className="mt-2 space-y-1 rounded-xl border px-3 py-2 text-xs" style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.secondary }}>
            {savedPlan.swaps.map((sw) => (
              <li key={sw.itemKey} className="truncate">
                • {sw.originalName} → <strong className="text-white">{sw.replacementExercise.name_es ?? sw.replacementExercise.name}</strong>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          {savedPlan && onApplyAdaptivePlan && (
            <button
              type="button"
              onClick={() => {
                hapticMedium();
                onApplyAdaptivePlan(savedPlan);
                onDismiss();
              }}
              className="flex h-11 flex-1 items-center justify-center rounded-xl px-3 text-xs font-bold text-white transition-transform active:scale-[0.98]"
              style={{ backgroundColor: ACCENT.base }}
            >
              Aplicar ajuste solo hoy
            </button>
          )}
          {isLowReadiness && (
            <button
              type="button"
              onClick={() => {
                hapticMedium();
                onApplyRecoveryLoad();
                onDismiss();
              }}
              className="flex h-11 flex-1 items-center justify-center rounded-xl border px-3 text-xs font-bold text-white transition-transform active:scale-[0.98]"
              style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.borderStrong }}
            >
              Bajar cargas -10%
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            className="flex h-11 items-center justify-center rounded-xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
            style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border, color: TEXT.secondary }}
          >
            Mantener original
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Check-in rápido pre-entreno"
      className="mx-auto mb-3 w-full min-w-0 max-w-md space-y-3 overflow-hidden rounded-2xl border p-4"
      style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Activity size={15} style={{ color: ACCENT.text, flexShrink: 0 }} aria-hidden="true" />
          <span className="truncate text-xs font-bold text-white">Check-in rápido · ¿Cómo llegaste hoy?</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Omitir check-in previo"
          className="flex min-h-[44px] shrink-0 items-center rounded-lg px-2 text-xs text-neutral-400"
        >
          Omitir
        </button>
      </div>

      {/* Tiempo disponible (pills h-11 SURFACE.l2) */}
      <div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: TEXT.secondary }}>
            <Clock size={12} aria-hidden="true" /> Tiempo disponible hoy
          </span>
          {livePreview && (
            <span className="font-mono text-[11px] tabular-nums" style={{ color: STATUS.warning.text }}>
              ~{livePreview.estimatedMinutes} min adaptados
            </span>
          )}
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          {TIME_CHOICES.map((choice) => {
            const active = availableMinutes === choice.value;
            return (
              <button
                key={choice.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  hapticLight();
                  setAvailableMinutes(choice.value);
                }}
                className="flex h-11 items-center justify-center rounded-xl border font-mono text-xs font-bold tabular-nums transition-transform duration-150 active:scale-[0.98]"
                style={{
                  backgroundColor: active ? ACCENT.base : SURFACE.l2,
                  borderColor: active ? ACCENT.base : GLASS.border,
                  color: active ? TEXT.onAccent : TEXT.primary,
                }}
              >
                {choice.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <span className="text-[11px]" style={{ color: TEXT.secondary }}>
            Energía (1–5)
          </span>
          <div className="mt-1 grid grid-cols-5 gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setEnergy(n)}
                className="flex h-11 items-center justify-center rounded-xl border font-mono text-xs font-bold transition-transform duration-150 active:scale-[0.98]"
                style={{
                  backgroundColor: energy === n ? ACCENT.base : SURFACE.l2,
                  borderColor: energy === n ? ACCENT.base : GLASS.border,
                  color: TEXT.primary,
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="text-[11px]" style={{ color: TEXT.secondary }}>
            Sueño (horas)
          </span>
          <div className="mt-1 grid grid-cols-5 gap-1">
            {SLEEP_CHOICES.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setSleepHours(h)}
                className="flex h-11 items-center justify-center rounded-xl border font-mono text-xs font-bold transition-transform duration-150 active:scale-[0.98]"
                style={{
                  backgroundColor: sleepHours === h ? ACCENT.base : SURFACE.l2,
                  borderColor: sleepHours === h ? ACCENT.base : GLASS.border,
                  color: TEXT.primary,
                }}
              >
                {h === 9 ? "9+" : `${h}h`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div>
        <span className="text-[11px]" style={{ color: TEXT.secondary }}>
          Fatiga muscular (1–5)
        </span>
        <div className="mt-1 grid grid-cols-5 gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setSoreness(n)}
              className="flex h-11 items-center justify-center rounded-xl border font-mono text-xs font-bold transition-transform duration-150 active:scale-[0.98]"
              style={{
                backgroundColor:
                  soreness === n
                    ? n >= 4
                      ? STATUS.warning.base
                      : ACCENT.base
                    : SURFACE.l2,
                borderColor: soreness === n ? ACCENT.base : GLASS.border,
                color: TEXT.primary,
              }}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      {/* Molestia articular multi-select (Hombro, Rodilla, Espalda baja, Muñeca, Codo) */}
      <div>
        <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: TEXT.secondary }}>
          <ShieldAlert size={12} aria-hidden="true" /> Molestia articular (opcional)
        </span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {JOINT_CHOICES.map((joint) => {
            const active = jointDiscomfort.includes(joint);
            return (
              <button
                key={joint}
                type="button"
                aria-pressed={active}
                onClick={() => toggleJoint(joint)}
                className="flex h-11 items-center justify-center rounded-xl border px-3 text-xs font-semibold transition-transform duration-150 active:scale-[0.98]"
                style={{
                  backgroundColor: active ? ACCENT.subtle : SURFACE.l2,
                  borderColor: active ? ACCENT.border : GLASS.border,
                  color: active ? ACCENT.text : TEXT.secondary,
                }}
              >
                {JOINT_DISCOMFORT_LABELS[joint]}
              </button>
            );
          })}
        </div>
      </div>

      {livePreview && (livePreview.swaps.length > 0 || livePreview.trimmedSetsCount > 0 || livePreview.droppedExercisesCount > 0) && (
        <div
          className="rounded-xl border px-3 py-2 text-xs"
          style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.secondary }}
        >
          <p className="font-semibold text-white">Vista previa adaptativa (solo sesión de hoy)</p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums">
            {livePreview.swaps.length > 0 ? `${livePreview.swaps.length} reemplazo(s) seguro(s)` : "Sin reemplazos"}
            {livePreview.trimmedSetsCount > 0 ? ` · -${livePreview.trimmedSetsCount} series accesorias` : ""}
            {livePreview.droppedExercisesCount > 0 ? ` · -${livePreview.droppedExercisesCount} ejercicio(s) final(es)` : ""}
          </p>
        </div>
      )}

      <button
        type="button"
        disabled={saving}
        onClick={() => void handleSave()}
        className="flex h-11 w-full items-center justify-center rounded-xl text-xs font-bold text-white transition-transform duration-150 active:scale-[0.98]"
        style={{ backgroundColor: ACCENT.base }}
      >
        {saving ? "Guardando…" : "Guardar check-in y entrenar"}
      </button>
    </section>
  );
}
