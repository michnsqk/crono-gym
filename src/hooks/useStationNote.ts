/**
 * useStationNote.ts — Persistent physical machine/station setup notes (e.g.
 * "Asiento en 4, agarre neutro"), offline-first via IndexedDB v8 `stationNotes`
 * and synced in background to Supabase `athlete_station_notes`.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@lib/supabase";
import { STATION_NOTES_STORE, tx } from "@/lib/idb";

export type StationNoteSyncState = "idle" | "saving" | "saved" | "offline";

interface StationNoteRecord {
  key: string;
  userId: string;
  equipmentId: string;
  exerciseId: string;
  setupNote: string;
  updatedAt: string;
  pendingSync: boolean;
}

export interface UseStationNoteOptions {
  userId: string | null;
  equipmentId?: string | null;
  exerciseId: string | null;
}

const DEBOUNCE_MS = 350;

function normalizeEquipmentId(equipmentId?: string | null): string {
  const trimmed = equipmentId?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : "NONE";
}

function makeKey(userId: string, equipmentId: string, exerciseId: string): string {
  return `${userId}:${equipmentId}:${exerciseId}`;
}

async function readLocalStationNote(key: string): Promise<StationNoteRecord | null> {
  const result = await tx<StationNoteRecord | undefined>(
    STATION_NOTES_STORE,
    "readonly",
    (store) => store.get(key),
  );
  return result ?? null;
}

async function writeLocalStationNote(record: StationNoteRecord): Promise<void> {
  await tx<IDBValidKey>(STATION_NOTES_STORE, "readwrite", (store) => store.put(record));
}

async function upsertRemoteStationNote(record: StationNoteRecord): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return false;
  }
  try {
    const { error } = await (supabase as any)
      .from("athlete_station_notes")
      .upsert(
        {
          user_id: record.userId,
          equipment_id: record.equipmentId,
          exercise_id: record.exerciseId,
          setup_note: record.setupNote,
          updated_at: record.updatedAt,
        },
        { onConflict: "user_id,equipment_id,exercise_id" },
      );
    return !error;
  } catch {
    return false;
  }
}

export function useStationNote({ userId, equipmentId, exerciseId }: UseStationNoteOptions) {
  const normalizedEq = normalizeEquipmentId(equipmentId);
  const noteKey = userId && exerciseId ? makeKey(userId, normalizedEq, exerciseId) : null;

  const [note, setNoteState] = useState("");
  const [syncState, setSyncState] = useState<StationNoteSyncState>("idle");
  const timerRef = useRef<number | null>(null);
  const currentKeyRef = useRef<string | null>(noteKey);
  currentKeyRef.current = noteKey;

  useEffect(() => {
    let cancelled = false;
    setNoteState("");
    setSyncState("idle");

    if (!noteKey || !userId || !exerciseId) {
      return undefined;
    }

    void (async () => {
      const local = await readLocalStationNote(noteKey);
      if (cancelled || currentKeyRef.current !== noteKey) return;

      if (local) {
        setNoteState(local.setupNote);
        setSyncState(local.pendingSync ? "offline" : "saved");
        if (local.pendingSync && (typeof navigator === "undefined" || navigator.onLine)) {
          const synced = await upsertRemoteStationNote(local);
          if (!cancelled && synced) {
            await writeLocalStationNote({ ...local, pendingSync: false });
            setSyncState("saved");
          }
        }
        return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return;
      }

      try {
        const { data, error } = await (supabase as any)
          .from("athlete_station_notes")
          .select("setup_note, updated_at")
          .eq("user_id", userId)
          .eq("equipment_id", normalizedEq)
          .eq("exercise_id", exerciseId)
          .maybeSingle();

        if (!cancelled && !error && data && currentKeyRef.current === noteKey) {
          const setupNote = typeof data.setup_note === "string" ? data.setup_note : "";
          setNoteState(setupNote);
          if (setupNote) {
            await writeLocalStationNote({
              key: noteKey,
              userId,
              equipmentId: normalizedEq,
              exerciseId,
              setupNote,
              updatedAt: data.updated_at || new Date().toISOString(),
              pendingSync: false,
            });
            setSyncState("saved");
          }
        }
      } catch {
        // Offline / network failure degrades silently.
      }
    })();

    return () => {
      cancelled = true;
      if (timerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [noteKey, userId, normalizedEq, exerciseId]);

  const setNote = useCallback(
    (nextValue: string) => {
      setNoteState(nextValue);
      if (!noteKey || !userId || !exerciseId) return;

      setSyncState("saving");
      if (timerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(timerRef.current);
      }

      const scheduledKey = noteKey;
      const runSave = async () => {
        const record: StationNoteRecord = {
          key: scheduledKey,
          userId,
          equipmentId: normalizedEq,
          exerciseId,
          setupNote: nextValue,
          updatedAt: new Date().toISOString(),
          pendingSync: true,
        };
        await writeLocalStationNote(record);
        const synced = await upsertRemoteStationNote(record);
        if (synced) {
          await writeLocalStationNote({ ...record, pendingSync: false });
        }
        if (currentKeyRef.current === scheduledKey) {
          setSyncState(synced ? "saved" : "offline");
        }
      };

      if (typeof window !== "undefined") {
        timerRef.current = window.setTimeout(() => {
          void runSave();
        }, DEBOUNCE_MS);
      } else {
        void runSave();
      }
    },
    [noteKey, userId, normalizedEq, exerciseId],
  );

  return { note, setNote, syncState };
}
