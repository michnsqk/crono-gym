/**
 * offlinePack.ts — Pre-caches the exercise catalog (IndexedDB) and equipment
 * photos + PWA shell assets into Cache Storage so Cronos Gym works inside a
 * gym even with zero Wi-Fi and zero mobile data.
 */

import { equipmentMap } from "@/data/equipmentMap";
import { loadCatalog } from "@/lib/catalog/catalogLoader";
import { resolveMediaUrl } from "@/lib/media/mediaResolver";
import { queueLength } from "@/lib/offlineStore";

export const OFFLINE_MEDIA_CACHE = "cronos-media-v1";
const OFFLINE_READY_KEY = "cronos:offline_pack_ready_at";

export interface OfflinePackStatus {
  catalogReady: boolean;
  lastPreparedAt: string | null;
  cachedPhotosCount: number;
  totalPhotosCount: number;
  pendingSessions: number;
  storageUsedMb: number | null;
  online: boolean;
}

export function getDocumentedPhotoUrls(): string[] {
  const urls: string[] = [];
  for (const entry of Object.values(equipmentMap)) {
    if (entry.id === "CG-EQP-0058" || entry.views.length === 0) continue;
    const primary = resolveMediaUrl(entry.views[0].src);
    if (primary.startsWith("/")) urls.push(primary);
  }
  return urls;
}

export async function getOfflinePackStatus(): Promise<OfflinePackStatus> {
  const photoUrls = getDocumentedPhotoUrls();
  let lastPreparedAt: string | null = null;
  try {
    lastPreparedAt =
      typeof localStorage !== "undefined" ? localStorage.getItem(OFFLINE_READY_KEY) : null;
  } catch {
    lastPreparedAt = null;
  }

  let cachedPhotosCount = 0;
  if (typeof caches !== "undefined") {
    try {
      const mediaCache = await caches.open(OFFLINE_MEDIA_CACHE);
      const keys = await mediaCache.keys();
      const cachedPaths = new Set(
        keys.map((req) => {
          try {
            return new URL(req.url).pathname;
          } catch {
            return req.url;
          }
        }),
      );
      cachedPhotosCount = photoUrls.filter((u) => cachedPaths.has(u)).length;
    } catch {
      cachedPhotosCount = 0;
    }
  }

  let storageUsedMb: number | null = null;
  if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === "number") {
        storageUsedMb = Math.round((est.usage / (1024 * 1024)) * 10) / 10;
      }
    } catch {
      storageUsedMb = null;
    }
  }

  const pendingSessions = await queueLength();
  const online = typeof navigator === "undefined" ? true : navigator.onLine;
  const catalogReady = Boolean(lastPreparedAt) || cachedPhotosCount >= photoUrls.length;

  return {
    catalogReady,
    lastPreparedAt,
    cachedPhotosCount,
    totalPhotosCount: photoUrls.length,
    pendingSessions,
    storageUsedMb,
    online,
  };
}

export async function prepareOfflinePack(
  onProgress?: (percent: number, stageLabel: string) => void,
): Promise<OfflinePackStatus> {
  onProgress?.(10, "Descargando catálogo de 1,324+ ejercicios…");
  await loadCatalog();
  onProgress?.(40, "Catálogo guardado en memoria local");

  const photoUrls = getDocumentedPhotoUrls();
  const warmUrls = [
    ...photoUrls,
    "/manifest.json",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
  ];

  if (typeof caches !== "undefined") {
    const cache = await caches.open(OFFLINE_MEDIA_CACHE);
    const batchSize = 8;
    for (let i = 0; i < warmUrls.length; i += batchSize) {
      const batch = warmUrls.slice(i, i + batchSize);
      await Promise.allSettled(
        batch.map(async (url) => {
          const hit = await cache.match(url);
          if (!hit) {
            await cache.add(url);
          }
        }),
      );
      const ratio = (i + batch.length) / warmUrls.length;
      const pct = Math.min(95, 40 + Math.round(ratio * 55));
      onProgress?.(pct, `Guardando fotos de máquinas (${Math.min(i + batch.length, photoUrls.length)}/${photoUrls.length})…`);
    }
  } else if (
    typeof navigator !== "undefined" &&
    navigator.serviceWorker?.controller
  ) {
    navigator.serviceWorker.controller.postMessage({
      type: "WARM_OFFLINE_URLS",
      urls: warmUrls,
    });
  }

  const nowIso = new Date().toISOString();
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(OFFLINE_READY_KEY, nowIso);
    }
  } catch {
    // Ignore storage quota / private mode restriction.
  }

  onProgress?.(100, "Modo sin señal listo");
  return getOfflinePackStatus();
}
