/**
 * biomechanicsPreferences.ts — Persists an athlete's chosen biomechanical variant / grip
 * preference per exercise in localStorage so it restores automatically next session.
 */

export interface StoredBiomechanicsPreference {
  patternId: string;
  variantId: string;
  attachmentId?: string | null;
  chipSummary: string;
  updatedAt: string;
}

const STORAGE_PREFIX = "cronos:biomech:v1:";

function storageKey(userId: string | null | undefined): string {
  return `${STORAGE_PREFIX}${userId || "guest"}`;
}

export function loadAllBiomechanicsPreferences(
  userId: string | null | undefined,
): Record<string, StoredBiomechanicsPreference> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, StoredBiomechanicsPreference>)
      : {};
  } catch {
    return {};
  }
}

export function loadBiomechanicsPreference(
  userId: string | null | undefined,
  exerciseId: string | null | undefined,
): StoredBiomechanicsPreference | null {
  if (!exerciseId) return null;
  return loadAllBiomechanicsPreferences(userId)[exerciseId] ?? null;
}

export function saveBiomechanicsPreference(
  userId: string | null | undefined,
  exerciseId: string,
  pref: Omit<StoredBiomechanicsPreference, "updatedAt">,
): void {
  if (typeof window === "undefined" || !exerciseId) return;
  try {
    const all = loadAllBiomechanicsPreferences(userId);
    all[exerciseId] = {
      ...pref,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(storageKey(userId), JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}
