/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  attemptChunkRecoveryReload,
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_STORAGE_KEY,
  clearChunkRecoveryCooldown,
  installChunkRecoveryListeners,
  isChunkLoadError,
} from "./chunkRecovery";

describe("chunkRecovery", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it("detects stale chunk and module preload errors across browsers", () => {
    expect(
      isChunkLoadError(
        new TypeError(
          "Failed to fetch dynamically imported module: https://cronogym.vercel.app/assets/Dashboard-abc.js",
        ),
      ),
    ).toBe(true);
    expect(isChunkLoadError(new Error("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError({ name: "ChunkLoadError", message: "Loading chunk 42 failed" })).toBe(
      true,
    );
    expect(isChunkLoadError("Unable to preload CSS for /assets/style.css")).toBe(true);

    expect(isChunkLoadError(new Error("Network request timed out"))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it("reloads once and enforces a 15s sessionStorage cooldown to avoid loops", () => {
    const reload = vi.fn();

    expect(attemptChunkRecoveryReload({ now: 100_000, reload })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY)).toBe("100000");

    // Within 15s window -> blocked
    expect(attemptChunkRecoveryReload({ now: 105_000, reload })).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    // After 15s window -> allowed again
    expect(
      attemptChunkRecoveryReload({ now: 100_000 + CHUNK_RELOAD_COOLDOWN_MS, reload }),
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);

    // Clearing cooldown resets immediately
    clearChunkRecoveryCooldown();
    expect(sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY)).toBeNull();
  });

  it("handles global vite:preloadError events and respects cooldown", () => {
    const reloadSpy = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...window.location, reload: reloadSpy },
    });

    const cleanup = installChunkRecoveryListeners();

    const firstEvent = new CustomEvent("vite:preloadError", { cancelable: true });
    window.dispatchEvent(firstEvent);
    expect(reloadSpy).toHaveBeenCalledTimes(1);
    expect(firstEvent.defaultPrevented).toBe(true);

    const secondEvent = new CustomEvent("vite:preloadError", { cancelable: true });
    window.dispatchEvent(secondEvent);
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    cleanup();
  });
});
