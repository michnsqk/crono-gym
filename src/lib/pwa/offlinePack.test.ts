/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hapticLight, hapticMedium, hapticSuccess } from "./haptics";
import {
  getDocumentedPhotoUrls,
  getOfflinePackStatus,
  prepareOfflinePack,
} from "./offlinePack";

vi.mock("@/lib/catalog/catalogLoader", () => ({
  loadCatalog: async () => [],
}));

vi.mock("@/lib/offlineStore", () => ({
  queueLength: async () => 2,
}));

describe("haptics", () => {
  const originalVibrate = navigator.vibrate;

  afterEach(() => {
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: originalVibrate,
    });
  });

  it("calls navigator.vibrate when motion is not reduced", () => {
    const vibrateMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: vibrateMock,
    });
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });

    hapticLight();
    hapticMedium();
    hapticSuccess();

    expect(vibrateMock).toHaveBeenNthCalledWith(1, 10);
    expect(vibrateMock).toHaveBeenNthCalledWith(2, 18);
    expect(vibrateMock).toHaveBeenNthCalledWith(3, [12, 40, 18]);
  });

  it("skips vibration when prefers-reduced-motion is enabled", () => {
    const vibrateMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: vibrateMock,
    });
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });

    hapticLight();
    expect(vibrateMock).not.toHaveBeenCalled();
  });
});

describe("offlinePack", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("lists all 75 documented equipment photos", () => {
    const urls = getDocumentedPhotoUrls();
    expect(urls.length).toBe(75);
    expect(urls.every((u) => u.startsWith("/images/gym-equipment/"))).toBe(true);
  });

  it("prepares offline pack and persists completion timestamp", async () => {
    const added: string[] = [];
    const fakeCache = {
      match: async () => undefined,
      add: async (url: string) => {
        added.push(url);
      },
      keys: async () => added.map((url) => ({ url: `https://cronogym.vercel.app${url}` })),
    };

    Object.defineProperty(window, "caches", {
      configurable: true,
      value: {
        open: async () => fakeCache,
      },
    });

    const pcts: number[] = [];
    const result = await prepareOfflinePack((pct) => {
      pcts.push(pct);
    });

    expect(pcts[pcts.length - 1]).toBe(100);
    expect(result.catalogReady).toBe(true);
    expect(result.cachedPhotosCount).toBe(75);
    expect(result.totalPhotosCount).toBe(75);
    expect(result.pendingSessions).toBe(2);
    expect(result.lastPreparedAt).not.toBeNull();

    const statusAgain = await getOfflinePackStatus();
    expect(statusAgain.cachedPhotosCount).toBe(75);
  });
});
