/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";

const { fromMock } = vi.hoisted(() => ({
  fromMock: vi.fn(),
}));

vi.mock("@lib/supabase", () => ({
  supabase: {
    from: (...args: unknown[]) => fromMock(...args),
  },
}));

import { useProgress, useRoutines } from "./useGymData";

function chainError(message: string) {
  const result = { data: null, error: { message } };
  const builder: Record<string, unknown> = {
    select: () => builder,
    eq: () => builder,
    in: () => builder,
    order: () => builder,
    limit: () => builder,
    then: (resolve: (val: typeof result) => unknown) => Promise.resolve(resolve(result)),
  };
  return builder;
}

describe("useGymData offline-first caching", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("useRoutines hydrates from localStorage cache and retains routines when offline error occurs", async () => {
    const cachedRoutines = [
      {
        id: "r-1",
        user_id: "user-offline",
        title: "Empuje Pesado",
        description: "",
        is_favorite: true,
        created_at: "2026-11-01T10:00:00.000Z",
        exercises: [],
        routineMode: "single",
      },
    ];
    window.localStorage.setItem(
      "cronos:routines_cache_v1:user-offline",
      JSON.stringify(cachedRoutines),
    );

    fromMock.mockImplementation(() => chainError("Failed to fetch"));

    const { result } = renderHook(() => useRoutines("user-offline"));

    expect(result.current.routines).toHaveLength(1);
    expect(result.current.routines[0].title).toBe("Empuje Pesado");

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.routines).toHaveLength(1);
    expect(result.current.routines[0].title).toBe("Empuje Pesado");
    expect(result.current.error).toBeNull();
  });

  it("useProgress hydrates from localStorage cache and preserves stats on offline failure", async () => {
    const cachedStats = {
      totalWorkouts: 14,
      workoutsThisMonth: 5,
      bestWeight: 120,
      monthlyVolume: 18450,
      week: [{ label: "lun", date: "2026-12-01", count: 1 }],
      recent: [
        {
          id: "log-1",
          started_at: "2026-12-01T10:00:00.000Z",
          routineTitle: "Pierna Fuerza",
          sets: 12,
          volume: 4200,
        },
      ],
    };
    window.localStorage.setItem(
      "cronos:progress_cache_v1:user-offline",
      JSON.stringify(cachedStats),
    );

    fromMock.mockImplementation(() => {
      throw new Error("Network request failed");
    });

    const { result } = renderHook(() => useProgress("user-offline"));

    expect(result.current.stats.totalWorkouts).toBe(14);
    expect(result.current.stats.bestWeight).toBe(120);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.stats.totalWorkouts).toBe(14);
    expect(result.current.stats.recent[0].routineTitle).toBe("Pierna Fuerza");
    expect(result.current.error).toBeNull();
  });
});
