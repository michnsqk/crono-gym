import { lazy, type ComponentType, type LazyExoticComponent } from "react";

export const CHUNK_RELOAD_STORAGE_KEY = "cronos:chunk-reload-ts";
export const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_PATTERNS = [
  "failed to fetch dynamically imported module",
  "importing a module script failed",
  "chunkloaderror",
  "error loading dynamically imported module",
  "unable to preload css",
  "failed to load module script",
] as const;

function extractErrorText(error: unknown): string {
  if (typeof error === "string") return error.toLowerCase();
  if (error instanceof Error) {
    return `${error.name} ${error.message}`.toLowerCase();
  }
  if (error && typeof error === "object") {
    const rec = error as { name?: unknown; message?: unknown };
    const name = typeof rec.name === "string" ? rec.name : "";
    const message = typeof rec.message === "string" ? rec.message : "";
    return `${name} ${message}`.toLowerCase();
  }
  return "";
}

export function isChunkLoadError(error: unknown): boolean {
  const text = extractErrorText(error);
  if (!text) return false;
  return CHUNK_ERROR_PATTERNS.some((pattern) => text.includes(pattern));
}

function getSafeSessionStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function clearChunkRecoveryCooldown(storage: Storage | null = getSafeSessionStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted webviews.
  }
}

export function attemptChunkRecoveryReload(options?: {
  now?: number;
  storage?: Storage | null;
  reload?: () => void;
}): boolean {
  const now = options?.now ?? Date.now();
  const storage = options && "storage" in options ? (options.storage ?? null) : getSafeSessionStorage();
  const reload =
    options?.reload ??
    (() => {
      if (typeof window !== "undefined") {
        window.location.reload();
      }
    });

  if (storage) {
    try {
      const raw = storage.getItem(CHUNK_RELOAD_STORAGE_KEY);
      if (raw) {
        const lastTs = Number(raw);
        if (Number.isFinite(lastTs) && now - lastTs < CHUNK_RELOAD_COOLDOWN_MS) {
          return false;
        }
      }
      storage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
    } catch {
      // Proceed cautiously if sessionStorage is unavailable.
    }
  }

  reload();
  return true;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithChunkRecovery<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await importer();
    } catch (error) {
      if (isChunkLoadError(error) && attemptChunkRecoveryReload()) {
        // Keep Suspense pending briefly while the browser reloads the new bundle.
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}

export function installChunkRecoveryListeners(): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handlePreloadError = (event: Event) => {
    const custom = event as CustomEvent<unknown> & { payload?: unknown };
    const detail = custom.payload ?? custom.detail;
    const reloaded = attemptChunkRecoveryReload();
    if (reloaded && event.cancelable) {
      event.preventDefault();
    } else if (detail && isChunkLoadError(detail) && event.cancelable) {
      event.preventDefault();
    }
  };

  const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    if (!isChunkLoadError(event.reason)) return;
    if (attemptChunkRecoveryReload() && event.cancelable) {
      event.preventDefault();
    }
  };

  window.addEventListener("vite:preloadError", handlePreloadError);
  window.addEventListener("unhandledrejection", handleUnhandledRejection);

  return () => {
    window.removeEventListener("vite:preloadError", handlePreloadError);
    window.removeEventListener("unhandledrejection", handleUnhandledRejection);
  };
}
