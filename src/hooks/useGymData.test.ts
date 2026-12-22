/**
 * @vitest-environment jsdom
 *
 * useGymData.test.ts — the routines list must not read the whole table.
 *
 * The list used to be three parallel reads: the user's routines, every link in
 * `routine_exercises` and every row in `exercises`. Two of them were
 * unbounded, so a routine of four exercises made the app download 1,324
 * exercises and every link every user had ever written. The links are now read
 * for these routines only, and the exercise each link points at comes with
 * them.
 *
 * The assertions are about the *queries*, not about the rows: a regression
 * here is a payload that grows with the size of the database rather than with
 * the size of the screen.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { useProgress, useRoutines } from "./useGymData";

const { calls, state } = vi.hoisted(() => ({
  calls: [] as { table: string; select: string; filters: string[] }[],
  state: {
    failRoutines: false,
    workoutLogs: [] as Record<string, unknown>[],
    completedSets: [] as Record<string, unknown>[],
  },
}));

vi.mock("@lib/supabase", () => {
  const from = (table: string) => {
    const record = { table, select: "", filters: [] as string[] };
    const builder = {
      select(columns: string) {
        record.select = columns;
        return builder;
      },
      eq(column: string) {
        record.filters.push(`eq:${column}`);
        return builder;
      },
      in(column: string) {
        record.filters.push(`in:${column}`);
        return builder;
      },
      order() {
        return builder;
      },
      limit() {
        return builder;
      },
      then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
        calls.push(record);
        if (table === "routines" && state.failRoutines) {
          return Promise.reject(new Error("db down")).then(resolve, reject);
        }
        let data: unknown[] = [];
        if (table === "routines") {
          data = [{ id: "r-1", user_id: "u-1", title: "Rutina", created_at: "2026-01-01" }];
        } else if (table === "workout_logs") {
          data = state.workoutLogs;
        } else if (table === "completed_sets") {
          data = state.completedSets;
        }
        return Promise.resolve({ data, error: null }).then(resolve, reject);
      },
    };
    return builder;
  };
  return { supabase: { from } };
});

beforeEach(() => {
  window.localStorage.clear();
  calls.length = 0;
  state.failRoutines = false;
  state.workoutLogs = [];
  state.completedSets = [];
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useRoutines", () => {
  it("lee los enlaces de estas rutinas, no todos los enlaces", async () => {
    const { result } = renderHook(() => useRoutines("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));

    const linkCall = calls.find((call) => call.table === "routine_exercises");
    expect(linkCall).toBeDefined();
    expect(linkCall?.filters).toContain("in:routine_id");
  });

  it("no lee la tabla exercises por su cuenta", async () => {
    const { result } = renderHook(() => useRoutines("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));

    // The exercise arrives with the link, not in a read of its own table.
    expect(calls.some((call) => call.table === "exercises")).toBe(false);
  });

  it("deja de cargar cuando la lectura falla, en vez de colgarse", async () => {
    state.failRoutines = true;
    const { result } = renderHook(() => useRoutines("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeTruthy();
    expect(result.current.routines).toEqual([]);
  });

  it("muestra la rutina recién creada sin esperar a la red", async () => {
    const { result } = renderHook(() => useRoutines("u-1"));
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      result.current.upsertLocalRoutine({
        id: "r-2",
        user_id: "u-1",
        title: "Día 0",
        description: null,
        created_at: "2026-01-02",
        is_favorite: false,
        source: "ai",
        authored_by_coach: null,
        is_template: false,
        exercises: [],
        routineMode: "single",
      });
    });

    expect(result.current.routines.map((row) => row.id)).toEqual(["r-2", "r-1"]);
    expect(result.current.loading).toBe(false);
  });
});

describe("useProgress", () => {
  it("consulta exercise_id y rpe, agrupa 4 semanas reales (S1..S4) y mapea analyticsSets de logs completados", async () => {
    // Miércoles 21 oct 2026 -> semana actual S4: lun 19 oct .. dom 25 oct
    // S3: lun 12 oct .. dom 18 oct | S2: lun 5 oct .. dom 11 oct | S1: lun 28 sep .. dom 4 oct
    vi.useFakeTimers({
      now: new Date(2026, 9, 21, 12, 0, 0),
      shouldAdvanceTime: true,
    });

    const s1Date = new Date(2026, 8, 29, 10, 0, 0).toISOString();
    const s3Date = new Date(2026, 9, 14, 10, 0, 0).toISOString();
    const s4DateA = new Date(2026, 9, 19, 9, 0, 0).toISOString();
    const s4DateB = new Date(2026, 9, 21, 9, 0, 0).toISOString();
    const unfinishedDate = new Date(2026, 9, 21, 11, 0, 0).toISOString();

    state.workoutLogs = [
      { id: "log-s4-b", user_id: "u-1", routine_id: "r-1", started_at: s4DateB, completed_at: s4DateB },
      { id: "log-s4-a", user_id: "u-1", routine_id: "r-1", started_at: s4DateA, completed_at: s4DateA },
      { id: "log-open", user_id: "u-1", routine_id: "r-1", started_at: unfinishedDate, completed_at: null },
      { id: "log-s3", user_id: "u-1", routine_id: "r-1", started_at: s3Date, completed_at: s3Date },
      { id: "log-s1", user_id: "u-1", routine_id: "r-1", started_at: s1Date, completed_at: s1Date },
    ];

    state.completedSets = [
      { log_id: "log-s4-b", exercise_id: "ex-bench", weight: "80", reps: "8", rpe: "8.5", is_warmup: false },
      { log_id: "log-s4-a", exercise_id: "ex-row", weight: "60", reps: "10", rpe: null, is_warmup: false },
      { log_id: "log-s4-a", exercise_id: "ex-bench", weight: "40", reps: "10", rpe: "5", is_warmup: true },
      // Serie de un log no completado: NO debe entrar a analyticsSets
      { log_id: "log-open", exercise_id: "ex-bench", weight: "120", reps: "5", rpe: "9", is_warmup: false },
    ];

    const { result } = renderHook(() => useProgress("u-1"));

    await waitFor(() => expect(result.current.stats.totalWorkouts).toBe(4));

    const setsCall = calls.find((call) => call.table === "completed_sets");
    expect(setsCall?.select).toBe("log_id,exercise_id,set_number,weight,reps,rpe,is_warmup,notes");

    expect(result.current.stats.fourWeeks.map((w) => ({ label: w.label, count: w.count }))).toEqual([
      { label: "S1", count: 1 },
      { label: "S2", count: 0 },
      { label: "S3", count: 1 },
      { label: "S4", count: 2 },
    ]);

    expect(result.current.stats.analyticsSets).toEqual([
      {
        exerciseId: "ex-bench",
        weightKg: 80,
        reps: 8,
        rpe: 8.5,
        isWarmup: false,
        dateIso: s4DateB,
      },
      {
        exerciseId: "ex-row",
        weightKg: 60,
        reps: 10,
        rpe: null,
        isWarmup: false,
        dateIso: s4DateA,
      },
      {
        exerciseId: "ex-bench",
        weightKg: 40,
        reps: 10,
        rpe: 5,
        isWarmup: true,
        dateIso: s4DateA,
      },
    ]);
  });

  it("normaliza cachés antiguas en localStorage sin fourWeeks ni analyticsSets", async () => {
    window.localStorage.setItem(
      "cronos:progress_cache_v1:u-legacy",
      JSON.stringify({
        totalWorkouts: 5,
        workoutsThisMonth: 2,
        bestWeight: 95,
        monthlyVolume: 6400,
        week: [{ label: "lun", date: "2026-10-19", count: 1 }],
        recent: [],
      }),
    );

    const { result } = renderHook(() => useProgress("u-legacy"));

    expect(result.current.stats.totalWorkouts).toBe(5);
    expect(result.current.stats.fourWeeks).toEqual([]);
    expect(result.current.stats.analyticsSets).toEqual([]);

    await waitFor(() => expect(result.current.loading).toBe(false));
  });
});
