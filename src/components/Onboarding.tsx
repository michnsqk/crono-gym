/**
 * Onboarding.tsx — Compact, zero-overlap iOS 18 OLED first-run profile capture.
 *
 * - Full-screen distraction-free layout (never overlaps MobileNav)
 * - Tight, rhythmic vertical sizing tailored for 360-430px mobile screens
 * - 100% compliant with `src/design/tokens.ts` (zero raw hex/rgba)
 * - Multi-step individual validation with minor guardian guard
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Info } from "lucide-react";
import { ACCENT, GLASS, MOTION, STATUS, SURFACE, TEXT, Z_INDEX } from "@/design/tokens";
import {
  ACTIVITY_FACTORS,
  ageFrom,
  calorieFloor,
  computeEnergyTargets,
  getProfileGoals,
  type BiologicalSex,
  type Profile,
  type ProfileGoal,
} from "../lib/profile";
import { ACTIVITY_LABELS, EXPERIENCE_LABELS, GOAL_LABELS } from "../lib/i18n";
import { validateOnboardingStep, type OnboardingStep } from "../lib/onboardingValidation";

interface Draft {
  birthDate: string;
  sex: BiologicalSex | null;
  weightKg: number | null;
  heightCm: number | null;
  experience: Profile["experience_level"];
  activity: Profile["activity_level"];
  goals: ProfileGoal[];
  weeklyDaysTarget: number;
  preferredSessionMinutes: number;
  trainingLocation: "commercial_gym" | "home_gym" | "dumbbells_only";
  injuriesOrNotes: string;
  guardianConsent: boolean;
}

const WEEKLY_DAYS_OPTIONS = [2, 3, 4, 5, 6] as const;
const SESSION_MINUTES_OPTIONS = [30, 45, 60, 90] as const;
const TRAINING_LOCATIONS: {
  value: Draft["trainingLocation"];
  label: string;
  hint: string;
}[] = [
  {
    value: "commercial_gym",
    label: "Gimnasio completo",
    hint: "Barras, poleas, máquinas y mancuernas",
  },
  {
    value: "home_gym",
    label: "Gimnasio en casa",
    hint: "Rack, barra, banco y discos",
  },
  {
    value: "dumbbells_only",
    label: "Solo mancuernas / corporal",
    hint: "Equipo mínimo en casa o viaje",
  },
];

type DraftPatch = (patch: Partial<Draft>) => void;

const STEP_FOR_ERROR: Record<string, number> = {
  birthDate: 0,
  sex: 0,
  heightCm: 1,
  weightKg: 1,
  experience: 2,
  activity: 2,
  goals: 2,
  weeklyDaysTarget: 2,
  preferredSessionMinutes: 2,
  trainingLocation: 2,
};

interface OnboardingProps {
  profile: Profile;
  onSave: (patch: Partial<Profile>) => Promise<boolean>;
  onFinish: () => void;
}

const STEPS: { key: OnboardingStep; title: string; subtitle: string }[] = [
  { key: "about", title: "Sobre ti", subtitle: "Datos básicos para calcular tu energía" },
  { key: "body", title: "Medidas", subtitle: "Altura y peso de referencia" },
  { key: "training", title: "Entrenamiento", subtitle: "Tu experiencia y objetivos" },
  { key: "summary", title: "Resumen", subtitle: "Tu punto de partida" },
] as const;

const EXPERIENCE: { value: Profile["experience_level"]; label: string; hint: string }[] = [
  { value: "beginner", label: EXPERIENCE_LABELS.beginner, hint: "Menos de 1 año" },
  { value: "intermediate", label: EXPERIENCE_LABELS.intermediate, hint: "1 a 3 años" },
  { value: "advanced", label: EXPERIENCE_LABELS.advanced, hint: "Más de 3 años" },
];

const GOALS: { value: ProfileGoal; label: string; description: string }[] = [
  { value: "lose_weight", label: GOAL_LABELS.lose_weight, description: "Reducir grasa gradualmente." },
  { value: "gain_muscle", label: GOAL_LABELS.gain_muscle, description: "Aumentar masa muscular." },
  { value: "strength", label: GOAL_LABELS.strength, description: "Subir tus cargas." },
  { value: "maintain", label: GOAL_LABELS.maintain, description: "Conservar composición y nivel." },
  { value: "endurance", label: GOAL_LABELS.endurance, description: "Mejorar capacidad y aguante." },
];

const ACTIVITY: { value: Profile["activity_level"]; label: string }[] = [
  { value: "sedentary", label: ACTIVITY_LABELS.sedentary },
  { value: "light", label: ACTIVITY_LABELS.light },
  { value: "moderate", label: ACTIVITY_LABELS.moderate },
  { value: "active", label: ACTIVITY_LABELS.active },
  { value: "athlete", label: ACTIVITY_LABELS.athlete },
];

export function Onboarding({ profile, onSave, onFinish }: OnboardingProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showStepErrors, setShowStepErrors] = useState(false);
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  const saveLock = useRef(false);

  const [draft, setDraft] = useState<Draft>({
    birthDate: profile.birth_date ?? "",
    sex: profile.sex as BiologicalSex | null,
    weightKg: profile.weight_kg,
    heightCm: profile.height_cm,
    experience: profile.experience_level as Profile["experience_level"],
    activity: profile.activity_level as Profile["activity_level"],
    goals: getProfileGoals(profile.goal, profile.goals),
    weeklyDaysTarget: profile.weekly_days_target ?? 4,
    preferredSessionMinutes: profile.preferred_session_minutes ?? 60,
    trainingLocation: (profile.training_location ?? "commercial_gym") as Draft["trainingLocation"],
    injuriesOrNotes: profile.injuries_or_notes ?? "",
    guardianConsent: profile.guardian_consent_at !== null,
  });

  function patchDraft(patch: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...patch }));
    setError(null);
  }

  const step = STEPS[stepIndex];
  const effectiveHeightCm = draft.heightCm;
  const effectiveWeightKg = draft.weightKg;

  const age = ageFrom(draft.birthDate || null);
  const needsGuardian = age !== null && age < 18;
  const primaryGoal = draft.goals[0] ?? profile.goal;

  const energy = useMemo(
    () =>
      computeEnergyTargets({
        birth_date: draft.birthDate || null,
        sex: draft.sex,
        height_cm: effectiveHeightCm,
        weight_kg: effectiveWeightKg,
        activity_level: draft.activity,
        goal: primaryGoal,
        goals: draft.goals,
      }),
    [draft.birthDate, draft.sex, effectiveHeightCm, effectiveWeightKg, draft.activity, primaryGoal, draft.goals],
  );

  const stepErrors = useMemo(
    () => validateOnboardingStep(draft, step.key),
    [draft, step.key],
  );
  const stepValid = Object.keys(stepErrors).length === 0;
  const visibleErrors = showStepErrors ? stepErrors : {};

  useEffect(() => {
    if (!focusTarget) return;
    document.getElementById(`onboarding-${focusTarget}`)?.focus();
    setFocusTarget(null);
  }, [focusTarget, stepIndex]);

  async function handleNext() {
    setError(null);
    const errors = validateOnboardingStep(draft, step.key);
    const firstError = Object.keys(errors)[0];
    if (firstError) {
      setShowStepErrors(true);
      if (step.key === "summary") {
        setStepIndex(STEP_FOR_ERROR[firstError] ?? 0);
      }
      setFocusTarget(firstError);
      return;
    }

    if (step.key === "summary") {
      if (saveLock.current) return;
      const finalErrors = validateOnboardingStep(draft, "summary");
      const finalError = Object.keys(finalErrors)[0];
      if (finalError) {
        setShowStepErrors(true);
        setStepIndex(STEP_FOR_ERROR[finalError] ?? 0);
        setFocusTarget(finalError);
        return;
      }
      saveLock.current = true;
      setSaving(true);
      let ok = false;
      try {
        ok = await onSave({
          unit_system: "metric",
          birth_date: draft.birthDate,
          sex: draft.sex,
          height_cm: effectiveHeightCm,
          weight_kg: effectiveWeightKg,
          experience_level: draft.experience,
          activity_level: draft.activity,
          goal: draft.goals[0],
          goals: draft.goals,
          weekly_days_target: draft.weeklyDaysTarget,
          preferred_session_minutes: draft.preferredSessionMinutes,
          training_location: draft.trainingLocation,
          injuries_or_notes: draft.injuriesOrNotes.trim() || null,
          guardian_consent_at: draft.guardianConsent ? new Date().toISOString() : null,
          onboarding_completed_at: new Date().toISOString(),
        });
      } catch {
        ok = false;
      } finally {
        saveLock.current = false;
        setSaving(false);
      }
      if (!ok) {
        setError("No se pudo guardar tu perfil. Tus respuestas siguen aquí; comprueba tu conexión y reintenta.");
        return;
      }
      onFinish();
      return;
    }
    setShowStepErrors(false);
    setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  }

  const display = useMemo(() => {
    if (effectiveWeightKg === null || effectiveHeightCm === null) return null;
    return {
      weight: effectiveWeightKg,
      height: effectiveHeightCm,
      weightLabel: "kg",
      heightLabel: "cm",
    };
  }, [effectiveWeightKg, effectiveHeightCm]);

  return (
    <div
      className="fixed inset-0 overflow-y-auto"
      style={{
        backgroundColor: SURFACE.base,
        zIndex: Z_INDEX.modal,
        paddingTop: "max(12px, env(safe-area-inset-top))",
        paddingBottom: "max(20px, env(safe-area-inset-bottom))",
      }}
    >
      <div className="mx-auto flex w-full max-w-md flex-col px-3.5 py-2 sm:max-w-lg sm:px-5 sm:py-5">
        <header className="mb-3">
          <div className="flex items-center justify-between gap-2">
            <div
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
              style={{
                backgroundColor: SURFACE.l1,
                borderColor: GLASS.border,
                color: TEXT.secondary,
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: ACCENT.base }}
                aria-hidden="true"
              />
              Paso {stepIndex + 1} de {STEPS.length}
            </div>
            <span className="text-[11px] font-medium" style={{ color: TEXT.tertiary }}>
              {step.title}
            </span>
          </div>

          <h1
            className="mt-2 text-xl font-bold tracking-tight sm:text-2xl"
            style={{ color: TEXT.primary }}
          >
            Configura tu perfil
          </h1>
          <p className="mt-0.5 text-xs" style={{ color: TEXT.secondary }}>
            {step.subtitle}
          </p>
          <div
            className="mt-2.5 h-1 overflow-hidden rounded-full"
            style={{ backgroundColor: GLASS.fill }}
          >
            <div
              className="h-full rounded-full"
              style={{
                backgroundColor: ACCENT.base,
                width: `${((stepIndex + 1) / STEPS.length) * 100}%`,
                transition: `width ${MOTION.normal} ${MOTION.easeOut}`,
              }}
            />
          </div>
        </header>

        <div
          className="rounded-3xl border p-4 shadow-2xl sm:p-5"
          style={{
            backgroundColor: SURFACE.l1,
            borderColor: GLASS.border,
          }}
        >
          {step.key === "about" && (
            <StepAbout
              birthDate={draft.birthDate}
              sex={draft.sex}
              age={age}
              needsGuardian={needsGuardian}
              guardianConsent={draft.guardianConsent}
              errors={visibleErrors}
              onChange={patchDraft}
            />
          )}

          {step.key === "body" && (
            <StepBody
              draft={draft}
              setDraft={setDraft}
              errors={visibleErrors}
            />
          )}

          {step.key === "training" && (
            <StepTraining draft={draft} setDraft={setDraft} errors={visibleErrors} />
          )}

          {step.key === "summary" && (
            <StepSummary
              draft={draft}
              energy={energy}
              display={display}
              needsGuardian={needsGuardian}
            />
          )}

          {error && (
            <div
              role="alert"
              className="mt-3.5 flex flex-col gap-2.5 rounded-2xl border px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              style={{
                backgroundColor: ACCENT.subtle,
                borderColor: ACCENT.border,
                color: ACCENT.text,
              }}
            >
              <span className="leading-snug">{error}</span>
              <button
                type="button"
                onClick={handleNext}
                disabled={saving}
                className="flex h-10 shrink-0 items-center justify-center rounded-xl border px-3.5 text-xs font-bold transition active:scale-[0.98] disabled:opacity-50"
                style={{
                  backgroundColor: SURFACE.l2,
                  borderColor: ACCENT.border,
                  color: TEXT.primary,
                }}
              >
                Reintentar
              </button>
            </div>
          )}

          <footer className="mt-4 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setShowStepErrors(false);
                setError(null);
                setStepIndex((i) => Math.max(i - 1, 0));
              }}
              disabled={stepIndex === 0}
              className="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl border px-4 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-30"
              style={{
                backgroundColor: SURFACE.l2,
                borderColor: GLASS.border,
                color: TEXT.primary,
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Atrás
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={saving || (showStepErrors && !stepValid)}
              aria-disabled={!stepValid || saving}
              aria-busy={saving}
              className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl px-5 text-xs font-bold transition active:scale-[0.98] disabled:opacity-40"
              style={{
                backgroundColor: ACCENT.base,
                color: TEXT.onAccent,
              }}
            >
              {step.key === "summary" ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" /> {saving ? "Guardando..." : "Finalizar"}
                </>
              ) : (
                <>
                  Siguiente <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          </footer>
        </div>

        <LegalNotice />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- steps

function StepAbout({
  birthDate,
  sex,
  age,
  needsGuardian,
  guardianConsent,
  errors,
  onChange,
}: {
  birthDate: string;
  sex: BiologicalSex | null;
  age: number | null;
  needsGuardian: boolean;
  guardianConsent: boolean;
  errors: Record<string, string>;
  onChange: DraftPatch;
}) {
  useEffect(() => {
    if (age !== null && age >= 45) {
      document.documentElement.setAttribute("data-text-scale", "large");
    }
  }, [age]);
  return (
    <fieldset className="space-y-3.5">
      <div>
        <label
          htmlFor="onboarding-birthDate"
          className="mb-1 block text-xs font-medium"
          style={{ color: TEXT.secondary }}
        >
          Fecha de nacimiento
        </label>
        <input
          id="onboarding-birthDate"
          type="date"
          value={birthDate}
          onChange={(event) => onChange({ birthDate: event.target.value })}
          aria-invalid={Boolean(errors.birthDate)}
          aria-describedby={errors.birthDate ? "onboarding-birthDate-error" : undefined}
          className="h-11 w-full rounded-xl border px-3 text-sm outline-none"
          style={{
            backgroundColor: SURFACE.sunken,
            borderColor: errors.birthDate ? ACCENT.base : GLASS.border,
            color: TEXT.primary,
          }}
        />
        <FieldError id="onboarding-birthDate-error" message={errors.birthDate} />
      </div>

      {needsGuardian && (
        <label
          className="flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs"
          style={{
            backgroundColor: STATUS.warning.muted,
            borderColor: STATUS.warning.border,
            color: STATUS.warning.text,
          }}
        >
          <input
            id="onboarding-guardianConsent"
            type="checkbox"
            checked={guardianConsent}
            onChange={(e) => onChange({ guardianConsent: e.target.checked })}
            aria-invalid={Boolean(errors.birthDate)}
            aria-describedby={errors.birthDate ? "onboarding-birthDate-error" : undefined}
            className="mt-0.5"
          />
          <span>
            <span className="block font-semibold">Menor de 18 años</span>
            <span className="block text-[11px] leading-snug opacity-85">
              Necesitas consentimiento de un adulto responsable. Al continuar confirmas que lo tienes.
            </span>
          </span>
        </label>
      )}

      <div>
        <span
          id="onboarding-sex-label"
          className="mb-1 block text-xs font-medium"
          style={{ color: TEXT.secondary }}
        >
          Sexo biológico
        </span>
        <p className="mb-2 text-[11px]" style={{ color: TEXT.tertiary }}>
          Se usa únicamente en la fórmula de energía (Mifflin-St Jeor).
        </p>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-labelledby="onboarding-sex-label">
          {([
            { value: "male", label: "Hombre" },
            { value: "female", label: "Mujer" },
            { value: "other", label: "Prefiero no decirlo" },
          ] as const).map((option) => {
            const active = sex === option.value;
            return (
              <button
                key={option.value}
                id={option.value === "male" ? "onboarding-sex" : undefined}
                type="button"
                onClick={() => onChange({ sex: option.value })}
                aria-pressed={active}
                aria-invalid={option.value === "male" ? Boolean(errors.sex) : undefined}
                aria-describedby={option.value === "male" && errors.sex ? "onboarding-sex-error" : undefined}
                className="flex min-h-11 items-center justify-center rounded-xl border px-2 text-center text-xs font-semibold transition active:scale-[0.98]"
                style={{
                  backgroundColor: active ? ACCENT.subtle : SURFACE.sunken,
                  borderColor: active ? ACCENT.base : errors.sex ? ACCENT.border : GLASS.border,
                  color: active ? ACCENT.text : TEXT.primary,
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <FieldError id="onboarding-sex-error" message={errors.sex} />
      </div>
    </fieldset>
  );
}

function StepBody({
  draft,
  setDraft,
  errors,
}: {
  draft: Draft;
  setDraft: React.Dispatch<React.SetStateAction<Draft>>;
  errors: Record<string, string>;
}) {
  return (
    <fieldset className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      <div>
        <span className="mb-1 block text-xs font-medium" style={{ color: TEXT.secondary }}>
          Altura (cm)
        </span>
        <NumberField
          id="onboarding-heightCm"
          label="Altura en centímetros"
          value={draft.heightCm}
          error={errors.heightCm}
          onChange={(v) => setDraft((d) => ({ ...d, heightCm: v }))}
        />
        <FieldError id="onboarding-heightCm-error" message={errors.heightCm} />
      </div>

      <div>
        <span className="mb-1 block text-xs font-medium" style={{ color: TEXT.secondary }}>
          Peso actual (kg)
        </span>
        <NumberField
          id="onboarding-weightKg"
          label="Peso en kilogramos"
          value={draft.weightKg}
          error={errors.weightKg}
          onChange={(v) => setDraft((d) => ({ ...d, weightKg: v }))}
        />
        <FieldError id="onboarding-weightKg-error" message={errors.weightKg} />
        {draft.weightKg !== null && (
          <p className="mt-1 font-mono text-[11px] tabular-nums" style={{ color: TEXT.tertiary }}>
            {draft.weightKg} kg
          </p>
        )}
      </div>
    </fieldset>
  );
}

function StepTraining({
  draft,
  setDraft,
  errors,
}: {
  draft: Draft;
  setDraft: React.Dispatch<React.SetStateAction<Draft>>;
  errors: Record<string, string>;
}) {
  function toggleGoal(value: ProfileGoal) {
    setDraft((current) => {
      if (current.goals.includes(value)) {
        return current.goals.length > 1
          ? { ...current, goals: current.goals.filter((goal) => goal !== value) }
          : current;
      }
      return current.goals.length < 3
        ? { ...current, goals: [...current.goals, value] }
        : current;
    });
  }

  return (
    <fieldset className="space-y-3.5">
      <div>
        <span
          id="onboarding-experience-label"
          className="mb-1.5 block text-xs font-medium"
          style={{ color: TEXT.secondary }}
        >
          Nivel de experiencia
        </span>
        <div className="space-y-1.5" role="group" aria-labelledby="onboarding-experience-label">
          {EXPERIENCE.map((option, index) => (
            <ChoiceRow
              key={option.value}
              id={index === 0 ? "onboarding-experience" : undefined}
              label={option.label}
              hint={option.hint}
              selected={draft.experience === option.value}
              invalid={index === 0 && Boolean(errors.experience)}
              describedBy={index === 0 && errors.experience ? "onboarding-experience-error" : undefined}
              onSelect={() => setDraft((d) => ({ ...d, experience: option.value }))}
            />
          ))}
        </div>
        <FieldError id="onboarding-experience-error" message={errors.experience} />
      </div>

      <div>
        <span
          id="onboarding-activity-label"
          className="mb-1.5 block text-xs font-medium"
          style={{ color: TEXT.secondary }}
        >
          Actividad diaria
        </span>
        <div className="space-y-1.5" role="group" aria-labelledby="onboarding-activity-label">
          {ACTIVITY.map((option, index) => (
            <ChoiceRow
              key={option.value}
              id={index === 0 ? "onboarding-activity" : undefined}
              label={option.label}
              hint={`×${ACTIVITY_FACTORS[option.value]}`}
              selected={draft.activity === option.value}
              invalid={index === 0 && Boolean(errors.activity)}
              describedBy={index === 0 && errors.activity ? "onboarding-activity-error" : undefined}
              onSelect={() => setDraft((d) => ({ ...d, activity: option.value }))}
            />
          ))}
        </div>
        <FieldError id="onboarding-activity-error" message={errors.activity} />
      </div>

      <div>
        <span
          id="onboarding-goals-label"
          className="mb-1 block text-xs font-medium"
          style={{ color: TEXT.secondary }}
        >
          ¿Qué quieres lograr? (1 a 3)
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {GOALS.map((option, index) => {
            const active = draft.goals.includes(option.value);
            return (
              <button
                key={option.value}
                id={index === 0 ? "onboarding-goals" : undefined}
                type="button"
                onClick={() => toggleGoal(option.value)}
                aria-pressed={active}
                aria-invalid={index === 0 ? Boolean(errors.goals) : undefined}
                aria-describedby={index === 0 && errors.goals ? "onboarding-goals-error" : undefined}
                className="min-h-11 rounded-xl border px-3 py-2 text-left transition active:scale-[0.98]"
                style={{
                  backgroundColor: active ? ACCENT.subtle : SURFACE.sunken,
                  borderColor: active ? ACCENT.base : errors.goals && index === 0 ? ACCENT.border : GLASS.border,
                }}
              >
                <span className="block text-xs font-semibold" style={{ color: TEXT.primary }}>
                  {option.label}
                </span>
                <span className="mt-0.5 block text-[10px] leading-snug" style={{ color: TEXT.tertiary }}>
                  {option.description}
                </span>
              </button>
            );
          })}
        </div>
        <FieldError id="onboarding-goals-error" message={errors.goals} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <span
            id="onboarding-weeklyDaysTarget-label"
            className="mb-1.5 block text-xs font-medium"
            style={{ color: TEXT.secondary }}
          >
            Días por semana
          </span>
          <div className="grid grid-cols-5 gap-1.5" role="group" aria-labelledby="onboarding-weeklyDaysTarget-label">
            {WEEKLY_DAYS_OPTIONS.map((days, index) => {
              const active = draft.weeklyDaysTarget === days;
              return (
                <button
                  key={days}
                  id={index === 0 ? "onboarding-weeklyDaysTarget" : undefined}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, weeklyDaysTarget: days }))}
                  aria-pressed={active}
                  aria-invalid={index === 0 ? Boolean(errors.weeklyDaysTarget) : undefined}
                  aria-describedby={index === 0 && errors.weeklyDaysTarget ? "onboarding-weeklyDaysTarget-error" : undefined}
                  className="h-10 rounded-xl border font-mono text-xs font-bold transition active:scale-[0.97]"
                  style={{
                    backgroundColor: active ? ACCENT.subtle : SURFACE.sunken,
                    borderColor: active ? ACCENT.base : GLASS.border,
                    color: active ? ACCENT.text : TEXT.primary,
                  }}
                >
                  {days}
                </button>
              );
            })}
          </div>
          <FieldError id="onboarding-weeklyDaysTarget-error" message={errors.weeklyDaysTarget} />
        </div>

        <div>
          <span
            id="onboarding-preferredSessionMinutes-label"
            className="mb-1.5 block text-xs font-medium"
            style={{ color: TEXT.secondary }}
          >
            Minutos por sesión
          </span>
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-labelledby="onboarding-preferredSessionMinutes-label">
            {SESSION_MINUTES_OPTIONS.map((mins, index) => {
              const active = draft.preferredSessionMinutes === mins;
              return (
                <button
                  key={mins}
                  id={index === 0 ? "onboarding-preferredSessionMinutes" : undefined}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, preferredSessionMinutes: mins }))}
                  aria-pressed={active}
                  aria-invalid={index === 0 ? Boolean(errors.preferredSessionMinutes) : undefined}
                  aria-describedby={index === 0 && errors.preferredSessionMinutes ? "onboarding-preferredSessionMinutes-error" : undefined}
                  className="h-10 rounded-xl border font-mono text-xs font-bold transition active:scale-[0.97]"
                  style={{
                    backgroundColor: active ? ACCENT.subtle : SURFACE.sunken,
                    borderColor: active ? ACCENT.base : GLASS.border,
                    color: active ? ACCENT.text : TEXT.primary,
                  }}
                >
                  {mins}
                </button>
              );
            })}
          </div>
          <FieldError id="onboarding-preferredSessionMinutes-error" message={errors.preferredSessionMinutes} />
        </div>
      </div>

      <div>
        <span
          id="onboarding-trainingLocation-label"
          className="mb-1.5 block text-xs font-medium"
          style={{ color: TEXT.secondary }}
        >
          Equipo y lugar
        </span>
        <div className="space-y-1.5" role="group" aria-labelledby="onboarding-trainingLocation-label">
          {TRAINING_LOCATIONS.map((option, index) => (
            <ChoiceRow
              key={option.value}
              id={index === 0 ? "onboarding-trainingLocation" : undefined}
              label={option.label}
              hint={option.hint}
              selected={draft.trainingLocation === option.value}
              invalid={index === 0 && Boolean(errors.trainingLocation)}
              describedBy={index === 0 && errors.trainingLocation ? "onboarding-trainingLocation-error" : undefined}
              onSelect={() => setDraft((d) => ({ ...d, trainingLocation: option.value }))}
            />
          ))}
        </div>
        <FieldError id="onboarding-trainingLocation-error" message={errors.trainingLocation} />
      </div>

      <div>
        <label
          htmlFor="onboarding-injuries-notes"
          className="mb-1 block text-xs font-medium"
          style={{ color: TEXT.secondary }}
        >
          Lesiones o notas (opcional)
        </label>
        <textarea
          id="onboarding-injuries-notes"
          rows={2}
          maxLength={280}
          value={draft.injuriesOrNotes}
          onChange={(e) => setDraft((d) => ({ ...d, injuriesOrNotes: e.target.value }))}
          placeholder="Ej. molestia en hombro derecho o priorizar glúteo..."
          className="w-full resize-none rounded-xl border px-3 py-2 text-xs outline-none"
          style={{
            backgroundColor: SURFACE.sunken,
            borderColor: GLASS.border,
            color: TEXT.primary,
          }}
        />
      </div>
    </fieldset>
  );
}

function StepSummary({
  draft,
  energy,
  display,
  needsGuardian,
}: {
  draft: Draft;
  energy: ReturnType<typeof computeEnergyTargets>;
  display: { weight: number; height: number; weightLabel: string; heightLabel: string } | null;
  needsGuardian: boolean;
}) {
  const floor = calorieFloor({ birth_date: draft.birthDate || null });
  const goalSummary = draft.goals
    .map((goal) => GOALS.find((option) => option.value === goal)?.label ?? goal)
    .join(", ");

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Basal (BMR)" value={energy.bmr !== null ? `${energy.bmr} kcal` : "—"} />
        <Stat label="Gasto (TDEE)" value={energy.tdee !== null ? `${energy.tdee} kcal` : "—"} />
        <Stat
          label="Objetivo diario"
          value={energy.maintenance > 0 ? `${energy.target} kcal` : "—"}
          highlight
        />
        <Stat
          label="Proteína"
          value={energy.proteinGrams !== null ? `${energy.proteinGrams} g` : "—"}
        />
      </div>

      {energy.weeklyRate !== 0 && energy.maintenance > 0 && (
        <p
          className="m-0 rounded-xl border px-3 py-2 text-[11px] leading-snug"
          style={{
            backgroundColor: SURFACE.sunken,
            borderColor: GLASS.border,
            color: TEXT.secondary,
          }}
        >
          Proyección estimada:{" "}
          <span className="font-mono font-semibold tabular-nums" style={{ color: TEXT.primary }}>
            {energy.weeklyRate > 0 ? "+" : ""}
            {energy.weeklyRate} kg/sem
          </span>
          {energy.expectedChangePercent !== null && (
            <> ({(energy.expectedChangePercent > 0 ? "+" : "") + energy.expectedChangePercent}%)</>
          )}
          . Ajusta según tu progreso real.
        </p>
      )}

      {energy.clampedByFloor && (
        <div
          className="rounded-xl border px-3 py-2 text-[11px] leading-snug"
          style={{
            backgroundColor: STATUS.warning.muted,
            borderColor: STATUS.warning.border,
            color: STATUS.warning.text,
          }}
        >
          Ajustado al mínimo seguro de {floor} kcal (
          {needsGuardian ? "menores: 1.200 kcal" : "adultos: 1.500 kcal"}).
        </div>
      )}

      {needsGuardian && (
        <p
          className="m-0 rounded-xl border px-3 py-2 text-[11px]"
          style={{
            backgroundColor: STATUS.warning.muted,
            borderColor: STATUS.warning.border,
            color: STATUS.warning.text,
          }}
        >
          Registraremos el consentimiento de tu adulto responsable junto a tu perfil.
        </p>
      )}

      {display && (
        <dl
          className="space-y-1.5 border-t pt-3 text-xs"
          style={{ borderColor: GLASS.border }}
        >
          <SummaryRow
            label="Medidas"
            value={`${display.height} ${display.heightLabel} · ${display.weight} ${display.weightLabel}`}
          />
          <SummaryRow label="Objetivo" value={goalSummary} />
          <SummaryRow
            label="Nivel"
            value={EXPERIENCE.find((e) => e.value === draft.experience)?.label ?? draft.experience}
          />
          <SummaryRow
            label="Actividad"
            value={`${ACTIVITY.find((a) => a.value === draft.activity)?.label ?? draft.activity} (×${ACTIVITY_FACTORS[draft.activity]})`}
          />
          <SummaryRow
            label="Disponibilidad"
            value={`${draft.weeklyDaysTarget} días/sem · ${draft.preferredSessionMinutes} min`}
          />
          <SummaryRow
            label="Equipo"
            value={
              TRAINING_LOCATIONS.find((l) => l.value === draft.trainingLocation)?.label ??
              draft.trainingLocation
            }
          />
          {draft.injuriesOrNotes.trim().length > 0 && (
            <SummaryRow label="Notas" value={draft.injuriesOrNotes.trim()} />
          )}
        </dl>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- atoms

function NumberField({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: number | null;
  error?: string;
  onChange: (v: number | null) => void;
}) {
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      aria-label={label}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? `${id}-error` : undefined}
      value={value === null ? "" : value}
      onChange={(e) => {
        const raw = e.target.value;
        onChange(raw === "" ? null : Number.parseFloat(raw));
      }}
      className="h-11 w-full rounded-xl border px-3 font-mono text-sm font-semibold outline-none"
      style={{
        backgroundColor: SURFACE.sunken,
        borderColor: error ? ACCENT.base : GLASS.border,
        color: TEXT.primary,
      }}
    />
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-xs" style={{ color: ACCENT.text }}>
      {message}
    </p>
  );
}

function ChoiceRow({
  id,
  label,
  hint,
  selected,
  invalid,
  describedBy,
  onSelect,
}: {
  id?: string;
  label: string;
  hint?: string;
  selected: boolean;
  invalid?: boolean;
  describedBy?: string;
  onSelect: () => void;
}) {
  return (
    <button
      id={id}
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition active:scale-[0.99]"
      style={{
        backgroundColor: selected ? ACCENT.subtle : SURFACE.sunken,
        borderColor: invalid ? ACCENT.base : selected ? ACCENT.base : GLASS.border,
      }}
    >
      <span className="text-xs font-semibold" style={{ color: TEXT.primary }}>
        {label}
      </span>
      {hint && (
        <span className="shrink-0 text-[11px]" style={{ color: TEXT.tertiary }}>
          {hint}
        </span>
      )}
    </button>
  );
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className="rounded-xl border px-3 py-2.5"
      style={{
        backgroundColor: highlight ? ACCENT.subtle : SURFACE.sunken,
        borderColor: highlight ? ACCENT.border : GLASS.border,
      }}
    >
      <p
        className="m-0 truncate text-[10px] font-semibold uppercase tracking-wide"
        style={{ color: TEXT.tertiary }}
      >
        {label}
      </p>
      <p
        className="mt-0.5 font-mono text-base font-bold tabular-nums"
        style={{ color: highlight ? ACCENT.text : TEXT.primary }}
      >
        {value}
      </p>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0" style={{ color: TEXT.tertiary }}>
        {label}
      </dt>
      <dd className="m-0 min-w-0 truncate text-right font-medium" style={{ color: TEXT.primary }}>
        {value}
      </dd>
    </div>
  );
}

function LegalNotice() {
  return (
    <p
      className="mt-3 flex items-start gap-1.5 px-1 text-[10px] leading-snug"
      style={{ color: TEXT.tertiary }}
    >
      <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
      <span>
        Los cálculos de energía son orientativos y no sustituyen consejo médico. Tus datos se
        guardan de forma privada solo para ti.
      </span>
    </p>
  );
}