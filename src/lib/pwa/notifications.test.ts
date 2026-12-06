/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getNotificationPrefs,
  getNotificationState,
  notifyRestComplete,
  requestNotificationPermission,
  saveNotificationPrefs,
  sendTestNotification,
} from "./notifications";

describe("PWA notifications", () => {
  const showNotificationMock = vi.fn(
    async (_title: string, _options?: NotificationOptions) => undefined,
  );
  const requestPermissionMock = vi.fn(async () => "granted" as NotificationPermission);

  beforeEach(() => {
    window.localStorage.clear();
    showNotificationMock.mockReset().mockResolvedValue(undefined);
    requestPermissionMock.mockReset().mockResolvedValue("granted");

    Object.defineProperty(window, "Notification", {
      configurable: true,
      writable: true,
      value: {
        permission: "granted",
        requestPermission: requestPermissionMock,
      },
    });

    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        ready: Promise.resolve({
          showNotification: showNotificationMock,
          pushManager: {
            getSubscription: async () => null,
            subscribe: async () => ({ endpoint: "https://example.com/push" }),
          },
        }),
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads and persists notification preferences", () => {
    expect(getNotificationPrefs()).toEqual({ restAlerts: true, dailyReminder: false });

    saveNotificationPrefs({ restAlerts: false, dailyReminder: true });
    expect(getNotificationPrefs()).toEqual({ restAlerts: false, dailyReminder: true });
  });

  it("reports current permission state and prefs", async () => {
    const state = await getNotificationState();
    expect(state.supported).toBe(true);
    expect(state.permission).toBe("granted");
    expect(state.prefs.restAlerts).toBe(true);
  });

  it("requests permission via browser Notification API", async () => {
    const snap = await requestNotificationPermission();
    expect(requestPermissionMock).toHaveBeenCalledTimes(1);
    expect(snap.permission).toBe("granted");
  });

  it("sends rest-complete notification only when restAlerts is enabled", async () => {
    saveNotificationPrefs({ restAlerts: false, dailyReminder: false });
    expect(await notifyRestComplete("Press banca")).toBe(false);
    expect(showNotificationMock).not.toHaveBeenCalled();

    saveNotificationPrefs({ restAlerts: true, dailyReminder: false });
    expect(await notifyRestComplete("Press banca")).toBe(true);
    expect(showNotificationMock).toHaveBeenCalledTimes(1);
    expect(showNotificationMock.mock.calls[0][0]).toContain("Descanso terminado");
  });

  it("sends test notification through service worker registration", async () => {
    expect(await sendTestNotification()).toBe(true);
    expect(showNotificationMock).toHaveBeenCalledTimes(1);
    expect(showNotificationMock.mock.calls[0][0]).toBe("Cronos Gym conectado");
  });
});
