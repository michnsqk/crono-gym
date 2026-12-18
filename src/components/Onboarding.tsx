/**
 * Onboarding.tsx — first-run profile capture.
 *
 * Multi-step so each screen asks for one kind of input, with the legal
 * minor check surfaced before anything else is submitted. Steps are validated
 * individually: a user can move forward and come back.
 *
 * Body metrics are captured and stored in kg and cm.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Info } from "lucide-react";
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
  { key: "training", title: "Entrenamiento", subtitle: "Tu experiencia y objetivo" },
  { key: "summary", title: "Resumen", subtitle: "Tu punto de partida" },
] as const;

const EXPERIENCE: { value: Profile["experience_level"]; label: string; hint: string }[] = [
  { value: "beginner", label: EXPERIENCE_LABELS.beginner, hint: "Menos de 1 año entrenando" },
  { value: "intermediate", label: EXPERIENCE_LABELS.intermediate, hint: "1 a 3 años" },
  { value: "advanced", label: EXPERIENCE_LABELS.advanced, hint: "Más de 3 años" },
];

const GOALS: { value: ProfileGoal; label: string; description: string }[] = [
  { value: "lose_weight", label: GOAL_LABELS.lose_weight, description: "Reducir grasa de forma gradual." },
  { value: "gain_muscle", label: GOAL_LABELS.gain_muscle, description: "Aumentar masa muscular." },
  { value: "strength", label: GOAL_LABELS.strength, description: "Mejorar tus cargas en los ejercicios." },
  { value: "maintain", label: GOAL_LABELS.maintain, description: "Conservar tu composición y rendimiento." },
  { value: "endurance", label: GOAL_LABELS.endurance, description: "Mejorar tu capacidad y aguante." },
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

  /** Patch helper so step components never see the raw setter. */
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
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-4 py-8 sm:px-6 sm:py-10">
      <header className="mb-6 sm:mb-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-neutral-300">
          <span className="h-1.5 w-1.5 rounded-full bg-[#FF3B30]" aria-hidden="true" />
          Paso {stepIndex + 1} de {STEPS.length}
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          Configura tu perfil
        </h1>
        <p className="mt-1 text-sm text-neutral-400">
          {step.subtitle}
        </p>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className="h-full rounded-full bg-[#FF3B30] transition-all duration-300 ease-out"
            style={{ width: `${((stepIndex + 1) / STEPS.length) * 100}%` }}
          />
        </div>
      </header>

      <div className="rounded-[28px] border border-white/10 bg-[#0A0A0C]/95 p-5 shadow-2xl backdrop-blur-xl sm:p-7">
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
          <div role="alert" className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-[#FF3B30]/30 bg-[#FF3B30]/10 px-4 py-3 text-sm text-[#FF3B30]">
            <span>{error}</span>
            <button type="button" onClick={handleNext} disabled={saving} className="shrink-0 rounded-lg border border-[#FF3B30]/30 px-3 py-1.5 font-semibold disabled:opacity-50">
              Reintentar
            </button>
          </div>
        )}

        <footer className="mt-7 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setShowStepErrors(false);
              setError(null);
              setStepIndex((i) => Math.max(i - 1, 0));
            }}
            disabled={stepIndex === 0}
            className="flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2 text-xs font-medium text-neutral-200 transition hover:bg-white/[0.08] active:scale-[0.98] disabled:opacity-30"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Atrás
          </button>
          <button
            type="button"
            onClick={handleNext}
            disabled={saving || (showStepErrors && !stepValid)}
            aria-disabled={!stepValid || saving}
            aria-busy={saving}
            className="flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#FF3B30] px-6 py-2 text-xs font-semibold text-white shadow-lg shadow-[#FF3B30]/25 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40"
          >
            {step.key === "summary" ? (
              <>
                <Check className="h-4 w-4" /> {saving ? "Guardando..." : "Finalizar"}
              </>
            ) : (
              <>
                Siguiente <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </footer>
      </div>

      <LegalNotice />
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
  // Auto-apply text scale for age >= 45
  useEffect(() => {
    if (age !== null && age >= 45) {
      document.documentElement.setAttribute("data-text-scale", "large");
    }
  }, [age]);
  return (
    <fieldset className="space-y-5">
      <div>
        <label htmlFor="onboarding-birthDate" className="mb-1 block text-xs text-neutral-400">
          Fecha de nacimiento
        </label>
        <input
          id="onboarding-birthDate"
          type="date"
          value={birthDate}
          onChange={(event) => onChange({ birthDate: event.target.value })}
          aria-invalid={Boolean(errors.birthDate)}
          aria-describedby={errors.birthDate ? "onboarding-birthDate-error" : undefined}
          className={`w-full rounded-lg border bg-transparent px-3 py-2 text-base focus:outline-none focus:ring-1 ${
            errors.birthDate
              ? "border-[#FF3B30] focus:border-[#FF3B30] focus:ring-[#FF3B30]"
              : "border-white/10 focus:border-accent focus:ring-accent"
          }`}
        />
        <FieldError id="onboarding-birthDate-error" message={errors.birthDate} />
      </div>

      {needsGuardian && (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <input
            id="onboarding-guardianConsent"
            type="checkbox"
            checked={guardianConsent}
            onChange={(e) => onChange({ guardianConsent: e.target.checked })}
            aria-invalid={Boolean(errors.birthDate)}
            aria-describedby={errors.birthDate ? "onboarding-birthDate-error" : undefined}
            className="mt-0.5 accent-accent"
          />
          <span>
            <span className="block text-xs text-amber-200">
              Menor de 18 años
            </span>
            <span className="block text-[11px] leading-relaxed text-amber-100/70">
              Necesitas el consentimiento de un adulto responsable. Al continuar
              confirmas que lo tienes.
            </span>
          </span>
        </label>
      )}

      <div>
        <span id="onboarding-sex-label" className="mb-1.5 block text-xs text-neutral-400">Sexo biológico</span>
        <p className="mb-2 text-[11px] text-neutral-500">
          Se usa únicamente en la fórmula de energía (Mifflin-St Jeor). Puedes elegir
          &quot;Prefiero no decirlo&quot;.
        </p>
        <div className="grid gap-2 sm:grid-cols-3" role="group" aria-labelledby="onboarding-sex-label">
          {([
            { value: "male", label: "Hombre" },
            { value: "female", label: "Mujer" },
            { value: "other", label: "Prefiero no decirlo" },
          ] as const).map((option) => (
            <button
              key={option.value}
              id={option.value === "male" ? "onboarding-sex" : undefined}
              type="button"
              onClick={() => onChange({ sex: option.value })}
              aria-pressed={sex === option.value}
              aria-invalid={option.value === "male" ? Boolean(errors.sex) : undefined}
              aria-describedby={option.value === "male" && errors.sex ? "onboarding-sex-error" : undefined}
              className={`rounded-lg border px-3 py-2 text-xs transition ${
                sex === option.value
                  ? "border-accent bg-accent/10 text-accent"
                  : errors.sex
                    ? "border-[#FF3B30]/70 text-neutral-300 hover:border-[#FF3B30]"
                    : "border-white/10 text-neutral-300 hover:border-white/20"
              }`}
            >
              {option.label}
            </button>
          ))}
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
    <fieldset className="space-y-5">
      <div>
        <span className="mb-1 block text-xs text-neutral-400">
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
        <span className="mb-1 block text-xs text-neutral-400">Peso actual (kg)</span>
        <NumberField
          id="onboarding-weightKg"
          label="Peso en kilogramos"
          value={draft.weightKg}
          error={errors.weightKg}
          onChange={(v) => setDraft((d) => ({ ...d, weightKg: v }))}
        />
        <FieldError id="onboarding-weightKg-error" message={errors.weightKg} />
        {draft.weightKg !== null && <p className="mt-1.5 text-[11px] text-neutral-500">{draft.weightKg} kg</p>}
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
    <fieldset className="space-y-5">
      <div>
        <span id="onboarding-experience-label" className="mb-1.5 block text-xs text-neutral-400">Nivel de experiencia</span>
        <div className="space-y-2" role="group" aria-labelledby="onboarding-experience-label">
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
        <span id="onboarding-activity-label" className="mb-1.5 block text-xs text-neutral-400">Actividad diaria</span>
        <div className="space-y-2" role="group" aria-labelledby="onboarding-activity-label">
          {ACTIVITY.map((option, index) => (
            <ChoiceRow
              key={option.value}
              id={index === 0 ? "onboarding-activity" : undefined}
              label={option.label}
              hint={`Factor ×${ACTIVITY_FACTORS[option.value]}`}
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
        <span id="onboarding-goals-label" className="mb-1.5 block text-xs text-neutral-400">
          ¿Qué quieres lograr?
        </span>
        <p className="mb-2 text-[11px] text-neutral-500">
          Elige entre 1 y 3 objetivos. Puedes cambiar estos ajustes más adelante desde la app.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {GOALS.map((option, index) => (
            <button
              key={option.value}
              id={index === 0 ? "onboarding-goals" : undefined}
              type="button"
              onClick={() => toggleGoal(option.value)}
              aria-pressed={draft.goals.includes(option.value)}
              aria-invalid={index === 0 ? Boolean(errors.goals) : undefined}
              aria-describedby={index === 0 && errors.goals ? "onboarding-goals-error" : undefined}
              className={`min-h-[42px] rounded-2xl border px-3.5 py-2 text-xs font-medium transition active:scale-[0.98] ${
                draft.goals.includes(option.value)
                  ? "border-[#FF3B30] bg-[#FF3B30]/15 text-white"
                  : errors.goals && index === 0
                    ? "border-[#FF3B30]/70 bg-white/[0.02] text-neutral-300"
                    : "border-white/10 bg-white/[0.02] text-neutral-300 hover:border-white/20"
              }`}
            >
              <span className="block text-left">{option.label}</span>
              <span className="mt-1 block text-left text-[11px] font-normal text-neutral-400">
                {option.description}
              </span>
            </button>
          ))}
        </div>
        <FieldError id="onboarding-goals-error" message={errors.goals} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <span id="onboarding-weeklyDaysTarget-label" className="mb-1.5 block text-xs text-neutral-400">
            ¿Cuántos días a la semana puedes entrenar?
          </span>
          <p className="mb-2 text-[11px] text-neutral-500">
            Lo usamos para armar tu rutina y distribuir tus días de descanso.
          </p>
          <div className="grid grid-cols-5 gap-1.5" role="group" aria-labelledby="onboarding-weeklyDaysTarget-label">
            {WEEKLY_DAYS_OPTIONS.map((days, index) => (
              <button
                key={days}
                id={index === 0 ? "onboarding-weeklyDaysTarget" : undefined}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, weeklyDaysTarget: days }))}
                aria-pressed={draft.weeklyDaysTarget === days}
                aria-invalid={index === 0 ? Boolean(errors.weeklyDaysTarget) : undefined}
                aria-describedby={index === 0 && errors.weeklyDaysTarget ? "onboarding-weeklyDaysTarget-error" : undefined}
                className={`min-h-[40px] rounded-xl border text-xs font-semibold transition active:scale-[0.97] ${
                  draft.weeklyDaysTarget === days
                    ? "border-[#FF3B30] bg-[#FF3B30]/15 text-white"
                    : errors.weeklyDaysTarget && index === 0
                      ? "border-[#FF3B30]/70 bg-white/[0.02] text-neutral-300"
                      : "border-white/10 bg-white/[0.02] text-neutral-300 hover:border-white/20"
                }`}
              >
                {days}
              </button>
            ))}
          </div>
          <FieldError id="onboarding-weeklyDaysTarget-error" message={errors.weeklyDaysTarget} />
        </div>

        <div>
          <span id="onboarding-preferredSessionMinutes-label" className="mb-1.5 block text-xs text-neutral-400">
            Duración por sesión
          </span>
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-labelledby="onboarding-preferredSessionMinutes-label">
            {SESSION_MINUTES_OPTIONS.map((mins, index) => (
              <button
                key={mins}
                id={index === 0 ? "onboarding-preferredSessionMinutes" : undefined}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, preferredSessionMinutes: mins }))}
                aria-pressed={draft.preferredSessionMinutes === mins}
                aria-invalid={index === 0 ? Boolean(errors.preferredSessionMinutes) : undefined}
                aria-describedby={index === 0 && errors.preferredSessionMinutes ? "onboarding-preferredSessionMinutes-error" : undefined}
                className={`min-h-[40px] rounded-xl border text-xs font-semibold transition active:scale-[0.97] ${
                  draft.preferredSessionMinutes === mins
                    ? "border-[#FF3B30] bg-[#FF3B30]/15 text-white"
                    : errors.preferredSessionMinutes && index === 0
                      ? "border-[#FF3B30]/70 bg-white/[0.02] text-neutral-300"
                      : "border-white/10 bg-white/[0.02] text-neutral-300 hover:border-white/20"
                }`}
              >
                {mins}
              </button>
            ))}
          </div>
          <FieldError id="onboarding-preferredSessionMinutes-error" message={errors.preferredSessionMinutes} />
          <p className="mt-1.5 text-[11px] text-neutral-500">minutos</p>
        </div>
      </div>

      <div>
        <span id="onboarding-trainingLocation-label" className="mb-1.5 block text-xs text-neutral-400">
          Equipo y lugar de entrenamiento
        </span>
        <div className="space-y-2" role="group" aria-labelledby="onboarding-trainingLocation-label">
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
        <label htmlFor="onboarding-injuries-notes" className="mb-1.5 block text-xs text-neutral-400">
          Lesiones, molestias o notas para tu Coach e IA (opcional)
        </label>
        <textarea
          id="onboarding-injuries-notes"
          rows={2}
          maxLength={280}
          value={draft.injuriesOrNotes}
          onChange={(e) => setDraft((d) => ({ ...d, injuriesOrNotes: e.target.value }))}
          placeholder="Ej. molestia en hombro derecho, priorizar glúteo o evitar alto impacto..."
          className="w-full resize-none rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-white placeholder:text-neutral-500 focus:border-[#FF3B30]/60 focus:outline-none"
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
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Metabolismo basal" value={energy.bmr !== null ? `${energy.bmr} kcal` : "—"} />
        <Stat label="Gasto total (TDEE)" value={energy.tdee !== null ? `${energy.tdee} kcal` : "—"} />
        <Stat
          label="Objetivo diario"
          value={energy.maintenance > 0 ? `${energy.target} kcal` : "—"}
          highlight
        />
        <Stat
          label="Proteína sugerida"
          value={energy.proteinGrams !== null ? `${energy.proteinGrams} g` : "—"}
        />
      </div>

      {energy.weeklyRate !== 0 && energy.maintenance > 0 && (
        <p className="rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-neutral-400">
          Proyección estimada:{" "}
          <span className="font-semibold text-neutral-200">
            {energy.weeklyRate > 0 ? "+" : ""}
            {energy.weeklyRate} kg/semana
          </span>
          {energy.expectedChangePercent !== null && (
            <> ({(energy.expectedChangePercent > 0 ? "+" : "") + energy.expectedChangePercent}% de tu peso)</>
          )}
          . Es una estimación; ajusta según tu progreso.
        </p>
      )}

      {energy.clampedByFloor && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-200">
          Tu objetivo se ha ajustado al mínimo de {floor} kcal. {" "}
          {needsGuardian ? "Para menores de 18 años el mínimo es 1.200 kcal" : "El mínimo para adultos es 1.500 kcal"}
          , por seguridad. Baja más rápido no es recomendable.
        </div>
      )}

      {needsGuardian && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          Registraremos el consentimiento de tu adulto responsable junto a tu perfil.
        </p>
      )}

      {display && (
        <dl className="space-y-1 border-t border-white/10 pt-4 text-xs">
          <SummaryRow
            label="Medidas"
            value={`${display.height} ${display.heightLabel} · ${display.weight} ${display.weightLabel}`}
          />
          <SummaryRow
            label="Objetivo"
            value={goalSummary}
          />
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
            value={`${draft.weeklyDaysTarget} días/sem · ${draft.preferredSessionMinutes} min/sesión`}
          />
          <SummaryRow
            label="Equipo"
            value={
              TRAINING_LOCATIONS.find((l) => l.value === draft.trainingLocation)?.label ??
              draft.trainingLocation
            }
          />
          {draft.injuriesOrNotes.trim().length > 0 && (
            <SummaryRow
              label="Notas Coach / IA"
              value={draft.injuriesOrNotes.trim()}
            />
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
      className={`w-full rounded-lg border bg-neutral-950/60 px-3 py-2 text-sm ${
        error ? "border-[#FF3B30] focus:border-[#FF3B30]" : "border-white/10"
      }`}
    />
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-xs text-[#FF3B30]">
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
      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition ${
        invalid
          ? "border-[#FF3B30]/70"
          : selected
            ? "border-accent bg-accent/10"
            : "border-white/10 hover:border-white/20"
      }`}
    >
      <span className="text-xs text-neutral-200">{label}</span>
      <span className="text-[11px] text-neutral-500">{hint}</span>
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
      className={`rounded-xl border px-4 py-3 ${
        highlight ? "border-accent/40 bg-accent/10" : "border-white/10 bg-white/[0.03]"
      }`}
    >
      <p className="text-[10px] uppercase tracking-wide text-neutral-500">{label}</p>
      <p
        className={`mt-1 text-lg font-semibold ${highlight ? "text-accent" : "text-neutral-100"}`}
      >
        {value}
      </p>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-neutral-500">{label}</dt>
      <dd className="text-right text-neutral-300">{value}</dd>
    </div>
  );
}

function LegalNotice() {
  return (
    <p className="mt-6 flex items-start gap-2 text-[11px] leading-relaxed text-neutral-600">
      <Info className="mt-0.5 h-3 w-3 shrink-0" />
      <span>
        Los datos de salud y los cálculos de energía son orientativos y no sustituyen
        el consejo de un profesional de la salud. Tus datos se almacenan de forma
        privada y solo tú puedes acceder a ellos.
      </span>
    </p>
  );
}