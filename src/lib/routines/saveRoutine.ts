import { supabase } from "@lib/supabase";
import type { RoutineDraftV2 } from "./routineDayModel";
import { buildRoutineDescription } from "./routineMeta";
import { newDraftKey } from "./routineDayModel";
import { validateDraft } from "./routineDayModel";
import { createRoutineSaveQueue, type SaveJob, type SaveOrigin } from "./routineSaveQueue";

export type SaveResult =
  | { ok: true; routineId: string }
  | {
      ok: false;
      error:
        | "validation"
        | "external_change"
        | "not_found"
        | "save_failed"
        | "verify_failed"
        | "rowIdNotOwned";
      detail?: string;
    };

type SupabaseLikeError = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

function formatSupabaseError(err: unknown): string | undefined {
  if (!err) return undefined;
  if (typeof err === "string") return err.trim() || undefined;
  if (err instanceof Error) return err.message.trim() || undefined;
  if (typeof err === "object") {
    const e = err as SupabaseLikeError;
    const message = typeof e.message === "string" ? e.message.trim() : "";
    const details = typeof e.details === "string" ? e.details.trim() : "";
    const code = typeof e.code === "string" ? e.code.trim() : "";
    const combined = details && !message.includes(details) ? `${message} (${details})` : message;
    if (code && combined) return `${code}: ${combined}`;
    if (combined) return combined;
    if (code) return code;
  }
  return undefined;
}

function isExerciseForeignKeyError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as SupabaseLikeError;
  const code = typeof e.code === "string" ? e.code : "";
  const haystack = `${e.message ?? ""} ${e.details ?? ""}`;
  return (
    code === "23503" ||
    /routine_exercises_exercise_id_fkey|foreign key constraint.*exercise_id/i.test(haystack)
  );
}

/**
 * Deriva el ID canónico de 4 dígitos en `public.exercises` a partir de la ruta del GIF/imagen
 * (ej. `videos/2330-LEprlgG.gif` → `"2330"`). Todos los ejercicios curados `cg-mach-*`
 * comparten media con su ejercicio base verificado en la tabla `public.exercises`.
 */
function extractCanonicalCatalogId(exercise: {
  gif_url?: string | null;
  image?: string | null;
}): string | null {
  const candidates = [exercise.gif_url, exercise.image];
  for (const raw of candidates) {
    if (typeof raw !== "string" || !raw) continue;
    const match =
      raw.match(/(?:^|\/)(\d{4})-[A-Za-z0-9_-]+\.(?:gif|jpg|jpeg|png|webp)/i) ??
      raw.match(/(?:videos|images)\/(\d{4})\b/i);
    if (match?.[1]) return match[1];
  }
  return null;
}

type RoutineExerciseRowPayload = {
  id: string;
  routine_id: string;
  exercise_id: string;
  target_sets: number;
  rest_seconds: number;
  order_index: number;
  day_index: number;
  day_label: string;
  target_reps_min: number | null;
  target_reps_max: number | null;
};

/**
 * Resuelve IDs de ejercicio que no tienen fila física en `public.exercises`
 * (por ejemplo `cg-mach-*` locales cuando la tabla remota solo contiene el catálogo base)
 * hacia su ejercicio canónico verificado en `public.exercises`.
 */
async function resolveMissingExerciseIds(
  rows: RoutineExerciseRowPayload[],
  draft: RoutineDraftV2,
): Promise<RoutineExerciseRowPayload[] | null> {
  const exerciseById = new Map<
    string,
    { gif_url?: string | null; image?: string | null; body_part?: string | null; target?: string | null }
  >();
  for (const day of draft.days) {
    for (const ex of day.exercises) {
      exerciseById.set(ex.exercise.id, ex.exercise as {
        gif_url?: string | null;
        image?: string | null;
        body_part?: string | null;
        target?: string | null;
      });
    }
  }

  const uniqueIds = [...new Set(rows.map((r) => r.exercise_id))];
  let existingIds: Set<string> | null = null;
  try {
    const check = await supabase.from("exercises").select("id").in("id", uniqueIds);
    if (!check.error && Array.isArray(check.data)) {
      existingIds = new Set(check.data.map((row: { id: string }) => String(row.id)));
    }
  } catch {
    existingIds = null;
  }

  const missingIds = uniqueIds.filter((id) => {
    if (existingIds !== null) return !existingIds.has(id);
    const meta = exerciseById.get(id);
    const canonical = meta ? extractCanonicalCatalogId(meta) : null;
    return Boolean(canonical && canonical !== id);
  });

  if (missingIds.length === 0) return null;

  const canonicalByMissing = new Map<string, string>();
  const canonicalCandidates = new Set<string>();
  for (const missingId of missingIds) {
    const meta = exerciseById.get(missingId);
    const canonical = meta ? extractCanonicalCatalogId(meta) : null;
    if (canonical) {
      canonicalByMissing.set(missingId, canonical);
      canonicalCandidates.add(canonical);
    }
  }

  let verifiedCanonicals: Set<string> | null = null;
  if (canonicalCandidates.size > 0) {
    try {
      const verify = await supabase
        .from("exercises")
        .select("id")
        .in("id", [...canonicalCandidates]);
      if (!verify.error && Array.isArray(verify.data)) {
        verifiedCanonicals = new Set(verify.data.map((row: { id: string }) => String(row.id)));
      }
    } catch {
      verifiedCanonicals = null;
    }
  }

  const resolvedMap = new Map<string, string>();
  const stillMissing: string[] = [];
  for (const missingId of missingIds) {
    const candidate = canonicalByMissing.get(missingId);
    if (candidate && (verifiedCanonicals === null || verifiedCanonicals.has(candidate))) {
      resolvedMap.set(missingId, candidate);
    } else {
      stillMissing.push(missingId);
    }
  }

  // Fallback de último recurso por body_part / target contra filas reales en public.exercises
  if (stillMissing.length > 0) {
    const bodyParts = [
      ...new Set(
        stillMissing
          .map((id) => exerciseById.get(id)?.body_part)
          .filter((bp): bp is string => typeof bp === "string" && bp.trim().length > 0),
      ),
    ];
    if (bodyParts.length > 0) {
      try {
        const fallbackQuery = await supabase
          .from("exercises")
          .select("id, body_part, target")
          .in("body_part", bodyParts);
        if (!fallbackQuery.error && Array.isArray(fallbackQuery.data)) {
          const candidates = fallbackQuery.data as Array<{
            id: string;
            body_part?: string | null;
            target?: string | null;
          }>;
          const used = new Set<string>([...(existingIds ?? []), ...resolvedMap.values()]);
          for (const missingId of stillMissing) {
            const meta = exerciseById.get(missingId);
            const target = (meta?.target ?? "").toLowerCase();
            const bodyPart = (meta?.body_part ?? "").toLowerCase();
            const match =
              candidates.find(
                (c) =>
                  !used.has(c.id) &&
                  target &&
                  (c.target ?? "").toLowerCase() === target,
              ) ??
              candidates.find(
                (c) =>
                  !used.has(c.id) &&
                  bodyPart &&
                  (c.body_part ?? "").toLowerCase() === bodyPart,
              ) ??
              candidates.find((c) => (c.body_part ?? "").toLowerCase() === bodyPart);
            if (match?.id) {
              resolvedMap.set(missingId, match.id);
              used.add(match.id);
            }
          }
        }
      } catch {
        // Sin tabla exercises disponible en este cliente
      }
    }
  }

  if (resolvedMap.size === 0) return null;

  let changed = false;
  const remapped = rows.map((row) => {
    const replacement = resolvedMap.get(row.exercise_id);
    if (replacement && replacement !== row.exercise_id) {
      changed = true;
      return { ...row, exercise_id: replacement };
    }
    return row;
  });

  return changed ? remapped : null;
}

type PendingSave = {
  resolve: (result: SaveResult) => void;
  reject: (err: unknown) => void;
};

const pendingSaves = new Map<string, PendingSave>();

let nextGeneration = 0;
function nextGen(): number {
  nextGeneration += 1;
  return nextGeneration;
}

const draftRoutineIds = new Map<string, string>(); // draftKey -> routineId generado en el primer intento
const draftUserIds = new Map<string, string>(); // draftKey -> userId del guardado

function draftKeyOf(draft: RoutineDraftV2): string {
  return draft.draftKey;
}

function completeSave(draftKey: string, result: SaveResult): void {
  draftRoutineIds.delete(draftKey);
  draftUserIds.delete(draftKey);
  const pending = pendingSaves.get(draftKey);
  pending?.resolve(result);
  pendingSaves.delete(draftKey);
}

async function persistRoutine(job: SaveJob): Promise<boolean> {
  const { draft, routineId } = job;
  const draftKey = draftKeyOf(draft);
  try {
    const userId = draftUserIds.get(draftKey);
    if (!userId) {
      completeSave(draftKey, {
        ok: false,
        error: "save_failed",
        detail: "Sesión de usuario no disponible.",
      });
      return false;
    }
    const problems = validateDraft(draft);
    if (problems.length > 0) {
      completeSave(draftKey, {
        ok: false,
        error: "validation",
        detail: problems.join(", "),
      });
      return false;
    }

    // Resolver el targetId: nuevo (una sola vez) o el id existente de la rutina.
    let targetId: string;
    if (routineId !== null) {
      targetId = routineId;
    } else {
      const memorizado = draftRoutineIds.get(draftKey);
      if (memorizado) {
        targetId = memorizado;
      } else {
        targetId = crypto.randomUUID();
        draftRoutineIds.set(draftKey, targetId);
      }
      // Escribir el id generado en el draft antes de la llamada de red, para que
      // reintentos y UI lo vean.
      draft.id = targetId;
    }

    // checkNoExternalChange: para rutinas existentes, verificar que la descripción
    // cruda en BD coincida con el snapshot (la descripción tal como se cargó).
    if (routineId !== null) {
      const { data: existing, error } = await supabase
        .from("routines")
        .select("description")
        .eq("id", routineId)
        .single();
      if (error || !existing) {
        completeSave(draftKey, {
          ok: false,
          error: "not_found",
          ...(formatSupabaseError(error) ? { detail: formatSupabaseError(error) } : {}),
        });
        return false;
      }
      const existingDesc = existing.description ?? "";
      const snapshotDesc = draft.snapshot?.description ?? "";
      if (existingDesc !== snapshotDesc) {
        completeSave(draftKey, { ok: false, error: "external_change" });
        return false;
      }
    }

    // N4: verificar que cada rowId no nulo pertenezca a esta rutina (solo en actualización).
    // Va ANTES de cualquier escritura (update/upsert) para que un rowIdNotOwned no
    // deje la rutina sobrescrita y envenene reintentos posteriores.
    if (routineId !== null) {
      const allRowIds = draft.days
        .flatMap((d) => d.exercises)
        .map((e) => e.rowId)
        .filter((id): id is string => Boolean(id));
      if (allRowIds.length > 0) {
        const { data: ownedRows, error: ownershipError } = await supabase
          .from("routine_exercises")
          .select("id, routine_id")
          .in("id", allRowIds);
        if (ownershipError) {
          const detail = formatSupabaseError(ownershipError);
          console.error("[saveRoutine] routine_exercises ownership check failed", ownershipError);
          completeSave(draftKey, {
            ok: false,
            error: "save_failed",
            ...(detail ? { detail } : {}),
          });
          return false;
        }
        const foreign = (ownedRows ?? []).filter((r) => r.routine_id !== targetId);
        if (foreign.length > 0) {
          completeSave(draftKey, { ok: false, error: "rowIdNotOwned" });
          return false;
        }
      }
    }

    const supersets: Record<string, string> = {};
    const notes: Record<string, string> = {};
    for (const d of draft.days) {
      for (const ex of d.exercises) {
        if (ex.rowId && ex.groupId) {
          supersets[ex.rowId] = ex.groupId;
        }
        if (ex.rowId && ex.note) {
          const cleanNote = ex.note.trim().slice(0, 120);
          if (cleanNote.length > 0) {
            notes[ex.rowId] = cleanNote;
          }
        }
      }
    }

    const description = buildRoutineDescription(draft.description, {
      mode: draft.mode,
      days: draft.days.map((d) => ({
        id: d.id,
        order: d.order,
        weekday: d.weekday,
        label: d.label,
        kind: d.kind,
      })),
      ...(Object.keys(supersets).length > 0 ? { supersets } : {}),
      ...(Object.keys(notes).length > 0 ? { notes } : {}),
    });

    if (routineId !== null) {
      // Ruta de actualización: update (no upsert) para no reescribir user_id ni insertar filas nuevas.
      const { data: routineData, error: routineError } = await supabase
        .from("routines")
        .update({ title: draft.title, description })
        .eq("id", targetId)
        .select("id")
        .single();

      if (routineError || !routineData) {
        completeSave(draftKey, {
          ok: false,
          error: "not_found",
          ...(formatSupabaseError(routineError) ? { detail: formatSupabaseError(routineError) } : {}),
        });
        return false;
      }
    } else {
      // Ruta de creación: upsert con user_id.
      const { data: routineData, error: routineError } = await supabase
        .from("routines")
        .upsert(
          {
            id: targetId,
            user_id: userId,
            title: draft.title,
            description,
          },
          { onConflict: "id" },
        )
        .select("id")
        .single();

      if (routineError || !routineData) {
        const detail = formatSupabaseError(routineError);
        console.error("[saveRoutine] routines upsert failed", routineError);
        completeSave(draftKey, {
          ok: false,
          error: "save_failed",
          ...(detail ? { detail } : {}),
        });
        return false;
      }
    }

    // Upsert de ejercicios por rowId (onConflict: "id")
    let rows: RoutineExerciseRowPayload[] = draft.days.flatMap((day) =>
      day.exercises.map((ex) => ({
        id: ex.rowId!,
        routine_id: targetId,
        exercise_id: ex.exercise.id,
        target_sets: ex.target_sets,
        rest_seconds: ex.rest_seconds,
        order_index: ex.order_index,
        day_index: day.order,
        day_label: day.label,
        target_reps_min: ex.target_reps_min,
        target_reps_max: ex.target_reps_max,
      })),
    );

    if (rows.length > 0) {
      let { error: exercisesError } = await supabase
        .from("routine_exercises")
        .upsert(rows, { onConflict: "id" });

      if (exercisesError && isExerciseForeignKeyError(exercisesError)) {
        const remappedRows = await resolveMissingExerciseIds(rows, draft);
        if (remappedRows) {
          rows = remappedRows;
          const retry = await supabase
            .from("routine_exercises")
            .upsert(rows, { onConflict: "id" });
          exercisesError = retry.error;
        }
      }

      if (exercisesError) {
        const detail = formatSupabaseError(exercisesError);
        console.error("[saveRoutine] routine_exercises upsert failed", exercisesError);
        if (routineId === null) {
          try {
            await supabase.from("routines").delete().eq("id", targetId);
          } catch {
            // Limpieza best-effort de rutina recién creada sin ejercicios
          }
          draft.id = null;
        }
        completeSave(draftKey, {
          ok: false,
          error: "save_failed",
          ...(detail ? { detail } : {}),
        });
        return false;
      }
    }

    // Cleanup solo para rutinas existentes: borrar ejercicios que ya no están en el draft
    if (routineId !== null) {
      const keptRowIds = new Set(
        draft.days.flatMap((d) => d.exercises.map((e) => e.rowId).filter(Boolean)),
      );
      const { data: allExercises } = await supabase
        .from("routine_exercises")
        .select("id")
        .eq("routine_id", targetId);
      const toDelete = (allExercises ?? [])
        .filter((e) => e.id && !keptRowIds.has(e.id))
        .map((e) => e.id!);
      if (toDelete.length > 0) {
        await supabase.from("routine_exercises").delete().in("id", toDelete);
      }
    }

    // verifySave: leer de vuelta y verificar título, descripción y filas de ejercicios.
    const { data: verifyData, error: verifyError } = await supabase
      .from("routines")
      .select("id, title, description")
      .eq("id", targetId)
      .single();

    // Index esperado por rowId (no por posición del array de días)
    const expectedByRowId = new Map<
      string,
      { day_index: number; order_index: number; target_reps_min: number | null; target_reps_max: number | null }
    >();
    for (const r of rows) {
      expectedByRowId.set(r.id, {
        day_index: r.day_index,
        order_index: r.order_index,
        target_reps_min: r.target_reps_min,
        target_reps_max: r.target_reps_max,
      });
    }

    const { data: verifyRows, error: verifyRowsError } = await supabase
      .from("routine_exercises")
      .select("id, day_index, order_index, target_reps_min, target_reps_max")
      .eq("routine_id", targetId)
      .order("day_index")
      .order("order_index");

    let rowsMatch = true;
    if (verifyRowsError || (verifyRows?.length ?? 0) !== expectedByRowId.size) {
      rowsMatch = false;
    } else {
      for (const r of verifyRows ?? []) {
        const expected = expectedByRowId.get(r.id);
        if (
          !expected ||
          expected.day_index !== r.day_index ||
          expected.order_index !== r.order_index ||
          expected.target_reps_min !== r.target_reps_min ||
          expected.target_reps_max !== r.target_reps_max
        ) {
          rowsMatch = false;
          break;
        }
      }
    }

    const verifyDetail =
      formatSupabaseError(verifyError) ??
      formatSupabaseError(verifyRowsError) ??
      (!verifyData
        ? "No se encontró la rutina tras guardarla."
        : verifyData.title !== draft.title
          ? "El título guardado no coincide con el esperado."
          : verifyData.description !== description
            ? "Los metadatos de días no coinciden tras guardar."
            : !rowsMatch
              ? "Las filas de ejercicios guardadas no coinciden."
              : undefined);

    const result: SaveResult =
      verifyError ||
      !verifyData ||
      verifyData.title !== draft.title ||
      verifyData.description !== description ||
      verifyRowsError ||
      !rowsMatch
        ? { ok: false, error: "verify_failed", ...(verifyDetail ? { detail: verifyDetail } : {}) }
        : { ok: true, routineId: targetId };

    completeSave(draftKey, result);
    return result.ok;
  } catch (err) {
    const detail = formatSupabaseError(err);
    console.error("[saveRoutine] unexpected exception during persistRoutine", err);
    completeSave(draftKey, {
      ok: false,
      error: "save_failed",
      ...(detail ? { detail } : {}),
    });
    return false;
  }
}

const queue = createRoutineSaveQueue(persistRoutine);

export function saveRoutine(
  userId: string,
  draft: RoutineDraftV2,
  origin: SaveOrigin = "editor",
): Promise<SaveResult> {
  const draftKey = draftKeyOf(draft);
  draftUserIds.set(draftKey, userId);
  const job: SaveJob = {
    draftKey,
    routineId: draft.id,
    draft,
    generation: nextGen(),
    origin,
  };

  return new Promise<SaveResult>((resolve, reject) => {
    const existing = pendingSaves.get(draftKey);
    if (existing) {
      // Un guardado más nuevo reemplaza al pendiente para el mismo draftKey:
      // resolver la promesa anterior para que nunca quede colgada.
      existing.resolve({ ok: false, error: "save_failed" });
    }
    pendingSaves.set(draftKey, { resolve, reject });
    queue.enqueue(job);
  });
}

export function flushSave(key: string): Promise<boolean> {
  // Para rutinas nuevas el estado de la cola está bajo `draft:${draftKey}`;
  // probar ambas claves para que la UI solo necesite draft.draftKey.
  const direct = queue.flush(key);
  const prefixed = queue.flush(`draft:${key}`);
  return Promise.all([direct, prefixed]).then(([a, b]) => a || b);
}

export function saveState(key: string): "idle" | "saving" | "dirty" | "error" {
  const direct = queue.state(key);
  if (direct !== "idle") return direct;
  return queue.state(`draft:${key}`);
}

export function subscribeSave(
  key: string,
  listener: (state: "idle" | "saving" | "dirty" | "error") => void,
): () => void {
  const unsub1 = queue.subscribe(key, listener);
  const unsub2 = queue.subscribe(`draft:${key}`, listener);
  return () => {
    unsub1();
    unsub2();
  };
}

export function duplicateRoutine(draft: RoutineDraftV2, newTitle: string): RoutineDraftV2 {
  return {
    draftKey: newDraftKey(),
    id: null,
    title: newTitle,
    description: draft.description,
    mode: draft.mode,
    days: draft.days.map((day) => ({
      id: crypto.randomUUID(),
      order: day.order,
      weekday: day.weekday,
      label: day.label,
      kind: day.kind,
      exercises: day.exercises.map((ex) => ({
        exercise: ex.exercise,
        rowId: crypto.randomUUID(),
        target_sets: ex.target_sets,
        rest_seconds: ex.rest_seconds,
        order_index: ex.order_index,
        target_reps_min: ex.target_reps_min,
        target_reps_max: ex.target_reps_max,
      })),
    })),
    snapshot: null,
    needsModeConfirmation: false,
  };
}

export function restoreRoutine(
  routineId: string,
  title: string,
  description: string,
  mode: RoutineDraftV2["mode"],
  days: RoutineDraftV2["days"],
): RoutineDraftV2 {
  return {
    draftKey: newDraftKey(),
    id: routineId,
    title,
    description,
    mode,
    days,
    snapshot: null,
    needsModeConfirmation: false,
  };
}
