import { describe, expect, it } from "vitest";
import { getProfileGoals } from "./profile";
import { validateOnboardingStep, type OnboardingValidationInput } from "./onboardingValidation";

const valid: OnboardingValidationInput = {
  birthDate: "1990-01-01",
  sex: "other",
  heightCm: 170,
  weightKg: 70,
  guardianConsent: false,
  experience: "beginner",
  activity: "moderate",
  goals: ["gain_muscle"],
  weeklyDaysTarget: 4,
  preferredSessionMinutes: 60,
  trainingLocation: "commercial_gym",
};

describe("validateOnboardingStep", () => {
  it("requires a valid birth date and sex in the about step", () => {
    const errors = validateOnboardingStep({ ...valid, birthDate: "", sex: null }, "about");
    expect(errors).toHaveProperty("birthDate");
    expect(errors).toHaveProperty("sex");
  });

  it("rejects impossible dates, unsupported ages, and invalid sex values", () => {
    const invalidDate = validateOnboardingStep({ ...valid, birthDate: "2000-02-31" }, "about");
    const excessiveAge = validateOnboardingStep({ ...valid, birthDate: "1800-01-01" }, "about");
    const invalidSex = validateOnboardingStep({ ...valid, sex: "unknown" }, "about");

    expect(invalidDate).toHaveProperty("birthDate");
    expect(excessiveAge).toHaveProperty("birthDate");
    expect(invalidSex).toHaveProperty("sex");
  });

  it("validates metric body ranges", () => {
    const errors = validateOnboardingStep({ ...valid, heightCm: 99, weightKg: 401 }, "body");
    expect(errors).toHaveProperty("heightCm");
    expect(errors).toHaveProperty("weightKg");
  });

  it("requires one to three goals and numeric training preferences", () => {
    const errors = validateOnboardingStep({
      ...valid,
      goals: [],
      weeklyDaysTarget: 1,
      preferredSessionMinutes: null,
      trainingLocation: null,
    }, "training");
    expect(errors).toHaveProperty("goals");
    expect(errors).toHaveProperty("weeklyDaysTarget");
    expect(errors).toHaveProperty("preferredSessionMinutes");
    expect(errors).toHaveProperty("trainingLocation");
  });

  it("rejects more than three selected goals", () => {
    const errors = validateOnboardingStep({
      ...valid,
      goals: ["lose_weight", "gain_muscle", "strength", "endurance"],
    }, "training");
    expect(errors).toHaveProperty("goals");
  });

  it("revalidates every section on the summary step", () => {
    const errors = validateOnboardingStep({
      ...valid,
      birthDate: "",
      sex: null,
      heightCm: null,
      weightKg: null,
      goals: [],
    }, "summary");
    expect(errors).toEqual(expect.objectContaining({
      birthDate: expect.any(String),
      sex: expect.any(String),
      heightCm: expect.any(String),
      weightKg: expect.any(String),
      goals: expect.any(String),
    }));
  });
});

describe("getProfileGoals", () => {
  it("uses the primary scalar goal as the compatibility fallback", () => {
    expect(getProfileGoals("strength", undefined)).toEqual(["strength"]);
  });

  it("returns the selected array when it is present", () => {
    expect(getProfileGoals("strength", ["lose_weight", "strength"]))
      .toEqual(["lose_weight", "strength"]);
  });
});
