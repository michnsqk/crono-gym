/**
 * notifications.ts — Native-like PWA OS notifications & optional Web Push subscription.
 *
 * Uses the active Service Worker registration (`showNotification`) so alerts work
 * cleanly on Android Chrome, Desktop, and iOS 16.4+ installed Home Screen PWAs.
 * Supports server Web Push when `VITE_VAPID_PUBLIC_KEY` is configured.
 */

export type NotificationPermissionState = "granted" | "denied" | "default" | "unsupported";

export interface NotificationPrefs {
  restAlerts: boolean;
  dailyReminder: boolean;
}

export interface NotificationStatusSnapshot {
  supported: boolean;
  permission: NotificationPermissionState;
  pushSubscribed: boolean;
  vapidConfigured: boolean;
  isIosBrowserTab: boolean;
  prefs: NotificationPrefs;
}

const PREFS_KEY = "cronos:notification_prefs_v1";

const DEFAULT_PREFS: NotificationPrefs = {
  restAlerts: true,
  dailyReminder: false,
};

export function getNotificationPrefs(): NotificationPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      restAlerts: typeof parsed.restAlerts === "boolean" ? parsed.restAlerts : DEFAULT_PREFS.restAlerts,
      dailyReminder:
        typeof parsed.dailyReminder === "boolean" ? parsed.dailyReminder : DEFAULT_PREFS.dailyReminder,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota or storage restriction errors.
  }
}

function isNotificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

function detectIosBrowserTab(): boolean {
  if (typeof navigator === "undefined" || typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/.test(ua);
  if (!isIos) return false;
  const standalone =
    (navigator as unknown as { standalone?: boolean }).standalone === true ||
    window.matchMedia?.("(display-mode: standalone)").matches === true;
  return !standalone;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getServiceWorkerReady(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
    ]);
  } catch {
    return null;
  }
}

export async function getNotificationState(): Promise<NotificationStatusSnapshot> {
  const prefs = getNotificationPrefs();
  const vapidKey = import.meta.env?.VITE_VAPID_PUBLIC_KEY?.trim() || "";
  const isIosBrowserTab = detectIosBrowserTab();

  if (!isNotificationSupported()) {
    return {
      supported: false,
      permission: "unsupported",
      pushSubscribed: false,
      vapidConfigured: Boolean(vapidKey),
      isIosBrowserTab,
      prefs,
    };
  }

  let pushSubscribed = false;
  const reg = await getServiceWorkerReady();
  if (reg && "pushManager" in reg) {
    try {
      const sub = await reg.pushManager.getSubscription();
      pushSubscribed = Boolean(sub);
    } catch {
      pushSubscribed = false;
    }
  }

  return {
    supported: true,
    permission: Notification.permission as NotificationPermissionState,
    pushSubscribed,
    vapidConfigured: Boolean(vapidKey),
    isIosBrowserTab,
    prefs,
  };
}

export async function requestNotificationPermission(): Promise<NotificationStatusSnapshot> {
  if (!isNotificationSupported()) {
    return getNotificationState();
  }

  const result = await Notification.requestPermission();
  const vapidKey = import.meta.env?.VITE_VAPID_PUBLIC_KEY?.trim() || "";

  if (result === "granted" && vapidKey) {
    const reg = await getServiceWorkerReady();
    if (reg && "pushManager" in reg) {
      try {
        const existing = await reg.pushManager.getSubscription();
        if (!existing) {
          const applicationServerKey = urlBase64ToUint8Array(vapidKey);
          await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
          });
        }
      } catch {
        // Local notifications still work even if remote Web Push subscription is unavailable.
      }
    }
  }

  return getNotificationState();
}

export async function showLocalNotification(
  title: string,
  options: {
    body?: string;
    tag?: string;
    url?: string;
  } = {},
): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== "granted") {
    return false;
  }

  const notificationOptions: NotificationOptions & { vibrate?: number[] } = {
    body: options.body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: options.tag,
    vibrate: [120, 60, 120],
    data: { url: options.url || "/" },
  };

  const reg = await getServiceWorkerReady();
  if (reg && typeof reg.showNotification === "function") {
    try {
      await reg.showNotification(title, notificationOptions);
      return true;
    } catch {
      // Fall back to window Notification constructor below.
    }
  }

  try {
    new Notification(title, notificationOptions);
    return true;
  } catch {
    return false;
  }
}

export async function notifyRestComplete(exerciseName?: string): Promise<boolean> {
  const prefs = getNotificationPrefs();
  if (!prefs.restAlerts) return false;
  const body = exerciseName
    ? `Siguiente serie lista: ${exerciseName}`
    : "Tu descanso terminó. Es momento de la siguiente serie.";
  return showLocalNotification("Descanso terminado · Cronos", {
    body,
    tag: "cronos-rest-complete",
    url: "/entrenar",
  });
}

export async function sendTestNotification(): Promise<boolean> {
  return showLocalNotification("Cronos Gym conectado", {
    body: "Así se verán tus alertas de descanso y recordatorios.",
    tag: "cronos-test",
    url: "/perfil",
  });
}
