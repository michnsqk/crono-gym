import { describe, expect, it } from "vitest";
import {
  canRedeemReward,
  computeRewardBalance,
  estimateActivityPoints,
} from "./rewardsMarketplaceService";

describe("rewardsMarketplaceService pure logic", () => {
  it("computes net reward balance safely across positive and negative ledger rows", () => {
    const balance = computeRewardBalance([
      { deltaPoints: 150 },
      { deltaPoints: 100 },
      { deltaPoints: -120 },
    ]);
    expect(balance).toBe(130);
    expect(computeRewardBalance([{ deltaPoints: -50 }])).toBe(0);
  });

  it("estimates activity points from streak days and completed challenges", () => {
    const res = estimateActivityPoints({ streakDays: 5, completedChallenges: 2 });
    expect(res.streakPoints).toBe(75);
    expect(res.challengePoints).toBe(200);
    expect(res.totalEstimated).toBe(275);
  });

  it("validates redemption eligibility strictly", () => {
    expect(canRedeemReward(200, 200)).toBe(true);
    expect(canRedeemReward(199, 200)).toBe(false);
    expect(canRedeemReward(300, 0)).toBe(false);
  });
});
