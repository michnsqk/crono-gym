// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockFrom, updateMock } = vi.hoisted(() => {
  const updateMock = vi.fn();
  const mockFrom = vi.fn();
  return { mockFrom, updateMock };
});

vi.mock("@lib/supabase", () => ({
  supabase: {
    from: mockFrom,
  },
}));

import { useProfile } from "./useProfile";

describe("useProfile self-healing onboarding save", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("retries with core columns when Supabase returns 42501 permission denied on extended onboarding columns", async () => {
    const initialRow = {
      user_id: "user-1",
      display_name: "Alex",
      birth_date: null,
      sex: null,
      height_cm: null,
      weight_kg: null,
      unit_system: "metric",
      experience_level: "beginner",
      activity_level: "moderate",
      goal: "maintain",
      guardian_consent_at: null,
      onboarding_completed_at: null,
    };

    const updatedCoreRow = {
      ...initialRow,
      birth_date: "1995-05-10",
      sex: "male",
      height_cm: 170,
      weight_kg: 92,
      activity_level: "light",
      goal: "lose_weight",
      onboarding_completed_at: "2026-12-23T17:00:00Z",
    };

    updateMock
      // First attempt (with goals + weekly_days_target + training_location) fails with 42501
      .mockResolvedValueOnce({
        data: null,
        error: { code: "42501", message: "permission denied for table profiles" },
      })
      // Second attempt (core columns only) succeeds
      .mockResolvedValueOnce({
        data: updatedCoreRow,
        error: null,
      });

    mockFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: initialRow, error: null }),
        }),
      }),
      update: (payload: Record<string, unknown>) => ({
        eq: () => ({
          select: () => ({
            single: () => updateMock(payload),
          }),
        }),
      }),
    }));

    const { result } = renderHook(() => useProfile("user-1"));
    await waitFor(() => expect(result.current.profile?.user_id).toBe("user-1"));

    let ok = false;
    await act(async () => {
      ok = await result.current.update({
        unit_system: "metric",
        birth_date: "1995-05-10",
        sex: "male",
        height_cm: 170,
        weight_kg: 92,
        experience_level: "beginner",
        activity_level: "light",
        goal: "lose_weight",
        goals: ["lose_weight", "gain_muscle"],
        weekly_days_target: 4,
        preferred_session_minutes: 60,
        training_location: "commercial_gym",
        injuries_or_notes: null,
        onboarding_completed_at: "2026-12-23T17:00:00Z",
      });
    });

    expect(ok).toBe(true);
    expect(updateMock).toHaveBeenCalledTimes(2);
    // Second call stripped the extended columns that triggered 42501
    expect(updateMock.mock.calls[1][0]).not.toHaveProperty("goals");
    expect(updateMock.mock.calls[1][0]).not.toHaveProperty("weekly_days_target");
    expect(updateMock.mock.calls[1][0]).toMatchObject({
      goal: "lose_weight",
      height_cm: 170,
      weight_kg: 92,
      onboarding_completed_at: "2026-12-23T17:00:00Z",
    });
    // Yet the hydrated client profile still preserves the user's multi-goals locally!
    expect(result.current.profile?.goals).toEqual(["lose_weight", "gain_muscle"]);
    expect(result.current.profile?.onboarding_completed_at).toBe("2026-12-23T17:00:00Z");
  });
});
