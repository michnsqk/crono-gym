import { describe, expect, it } from "vitest";
import { computeDetrainingPlan } from "./detrainingScale";

const NOW = Date.parse("2026-12-22T12:00:00.000Z");
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

describe("detrainingScale (Modo Regreso Inteligente)", () => {
  it("stays silent when athlete trained within the last 9 days or has no history", () => {
    expect(computeDetrainingPlan([], NOW).active).toBe(false);
    expect(computeDetrainingPlan([daysAgo(4), daysAgo(15)], NOW).active).toBe(false);
    expect(computeDetrainingPlan([daysAgo(9)], NOW).active).toBe(false);
  });

  it("proposes light (-10%), medium (-15%), and reset (-25%) tiers across inactivity gaps", () => {
    const light = computeDetrainingPlan([daysAgo(14)], NOW);
    expect(light.active).toBe(true);
    expect(light.tier).toBe("light");
    expect(light.loadFactor).toBe(0.9);
    expect(light.reductionPercent).toBe(10);

    const medium = computeDetrainingPlan([daysAgo(28)], NOW);
    expect(medium.active).toBe(true);
    expect(medium.tier).toBe("medium");
    expect(medium.loadFactor).toBe(0.85);
    expect(medium.reductionPercent).toBe(15);

    const reset = computeDetrainingPlan([daysAgo(60)], NOW);
    expect(reset.active).toBe(true);
    expect(reset.tier).toBe("reset");
    expect(reset.loadFactor).toBe(0.75);
    expect(reset.reductionPercent).toBe(25);
  });
});
