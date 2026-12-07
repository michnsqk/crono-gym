import { describe, expect, it } from "vitest";
import {
  deriveStrengthTierFromRank,
  matchGymBuddies,
  toSafeBuddyAlias,
} from "./gymBuddyMatcher";

describe("gymBuddyMatcher", () => {
  it("maps muscle rank averages into strength tiers", () => {
    expect(deriveStrengthTierFromRank(0.5)).toBe("principiante");
    expect(deriveStrengthTierFromRank(2.2)).toBe("intermedio");
    expect(deriveStrengthTierFromRank(4.0)).toBe("avanzado");
    expect(deriveStrengthTierFromRank(6.1)).toBe("elite");
  });

  it("strips emails and last names to protect athlete privacy", () => {
    expect(toSafeBuddyAlias("Carlos Mendoza Pérez")).toBe("Carlos");
    expect(toSafeBuddyAlias("carlos@cronogym.mx")).toBe("Socio Cronos");
  });

  it("matches compatible buddies by time window and strength tier while excluding self and big gaps", () => {
    const matches = matchGymBuddies(
      {
        userId: "me",
        timeWindow: "tarde",
        strengthTier: "intermedio",
        muscleFocus: "Pecho / Empuje",
      },
      [
        {
          id: "self",
          userId: "me",
          alias: "Yo",
          timeWindow: "tarde",
          strengthTier: "intermedio",
          muscleFocus: "Pecho / Empuje",
          stationLabel: "Rack 1",
        },
        {
          id: "c1",
          userId: "u1",
          alias: "Sofía López",
          timeWindow: "tarde",
          strengthTier: "intermedio",
          muscleFocus: "Pecho / Empuje",
          stationLabel: "Banca 2",
        },
        {
          id: "c2",
          userId: "u2",
          alias: "Diego",
          timeWindow: "manana",
          strengthTier: "intermedio",
          muscleFocus: "Pecho / Empuje",
          stationLabel: "Banca 1",
        },
        {
          id: "c3",
          userId: "u3",
          alias: "Pro",
          timeWindow: "tarde",
          strengthTier: "elite",
          muscleFocus: "Pecho / Empuje",
          stationLabel: "Rack 3",
        },
      ],
    );

    expect(matches).toHaveLength(1);
    expect(matches[0].alias).toBe("Sofía");
    expect(matches[0].compatibilityScore).toBe(100);
  });
});
