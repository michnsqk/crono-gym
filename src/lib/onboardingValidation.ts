import {
  PROFILE_GOALS,
  validateProfileInput,
  type BiologicalSex,
} from "./profile";

export type OnboardingStep = "about" | "body" | "training" | "summary";

export interface OnboardingValidationInput {
  birthDate: string;
  sex: string | null;
  heightCm: number | null;
  weightKg: number | null;
  guardianConsent: boolean;
  experience: string | null;
  activity: string | null;
  goals: string[];
  weeklyDaysTarget: number | null;
  preferredSessionMinutes: number | null;
  trainingLocation: string | null;
}

const EXPERIENCE_LEVELS = ["beginner", "intermediate", "advanced"] as const;
const ACTIVITY_LEVELS = ["sedentary", "light", "moderate", "active", "athlete"] as const;
const TRAINING_LOCATIONS = ["commercial_gym", "home_gym", "dumbbells_only"] as const;

export function validateOnboardingStep(
  input: OnboardingValidationInput,
  step: OnboardingStep,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const sex: BiologicalSex | null =
    input.sex === "male" || input.sex === "female" || input.sex === "other" ? input.sex : null;
  const profileErrors = validateProfileInput({
    birthDate: input.birthDate,
    sex,
    heightCm: input.heightCm,
    weightKg: input.weightKg,
    guardianConsent: input.guardianConsent,
  }).errors;

  if (step === "about" || step === "summary") {
    if (profileErrors.birthDate) errors.birthDate = profileErrors.birthDate;
    if (profileErrors.sex) errors.sex = profileErrors.sex;
  }

  if (step === "body" || step === "summary") {
    if (profileErrors.heightCm) errors.heightCm = profileErrors.heightCm;
    if (profileErrors.weightKg) errors.weightKg = profileErrors.weightKg;
  }

  if (step === "training" || step === "summary") {
    if (!input.experience || !(EXPERIENCE_LEVELS as readonly string[]).includes(input.experience)) {
      errors.experience = "Selecciona tu nivel de experiencia.";
    }
    if (!input.activity || !(ACTIVITY_LEVELS as readonly string[]).includes(input.activity)) {
      errors.activity = "Selecciona tu nivel de actividad.";
    }
    if (input.goals.length < 1 || input.goals.length > 3) {
      errors.goals = "Selecciona entre 1 y 3 objetivos.";
    } else if (input.goals.some((goal) => !(PROFILE_GOALS as readonly string[]).includes(goal))) {
      errors.goals = "Selecciona objetivos válidos.";
    }
    if (![2, 3, 4, 5, 6].includes(input.weeklyDaysTarget ?? 0)) {
      errors.weeklyDaysTarget = "Selecciona de 2 a 6 días por semana.";
    }
    if (![30, 45, 60, 90].includes(input.preferredSessionMinutes ?? 0)) {
      errors.preferredSessionMinutes = "Selecciona la duración de tus sesiones.";
    }
    if (!input.trainingLocation || !(TRAINING_LOCATIONS as readonly string[]).includes(input.trainingLocation)) {
      errors.trainingLocation = "Selecciona dónde entrenas.";
    }
  }

  return errors;
}
