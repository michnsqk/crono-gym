/**
 * installPrompt.ts — Captures `beforeinstallprompt` globally and tracks PWA
 * installability/standalone state across mobile and desktop browsers.
 */

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

export type PwaPlatform = "android" | "ios" | "desktop";

export interface PwaInstallState {
  canPrompt: boolean;
  isInstalled: boolean;
  platform: PwaPlatform;
  isInAppBrowser: boolean;
  outcome: "accepted" | "dismissed" | null;
}

type Listener = (state: PwaInstallState) => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let capturedOutcome: "accepted" | "dismissed" | null = null;
let appInstalledFlag = false;
let initialized = false;
const listeners = new Set<Listener>();

export function detectPwaPlatform(ua = typeof navigator !== "undefined" ? navigator.userAgent : ""): PwaPlatform {
  if (/iPad|iPhone|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

export function detectInAppBrowser(ua = typeof navigator !== "undefined" ? navigator.userAgent : ""): boolean {
  return /Instagram|FBAN|FBAV|WhatsApp|TikTok|Line\/|MicroMessenger/i.test(ua);
}

export function isStandaloneDisplayMode(): boolean {
  if (typeof window === "undefined") return false;
  const mediaMatch =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(mediaMatch || nav.standalone === true || appInstalledFlag);
}

export function getPwaInstallState(): PwaInstallState {
  return {
    canPrompt: deferredPrompt !== null && !isStandaloneDisplayMode(),
    isInstalled: isStandaloneDisplayMode(),
    platform: detectPwaPlatform(),
    isInAppBrowser: detectInAppBrowser(),
    outcome: capturedOutcome,
  };
}

function notify(): void {
  const snapshot = getPwaInstallState();
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function initPwaInstallCapture(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener("appinstalled", () => {
    appInstalledFlag = true;
    deferredPrompt = null;
    capturedOutcome = "accepted";
    notify();
  });
}

export function subscribePwaInstall(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function promptPwaInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferredPrompt) return "unavailable";
  const promptEvent = deferredPrompt;
  try {
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    capturedOutcome = outcome;
    if (outcome === "accepted") {
      appInstalledFlag = true;
      deferredPrompt = null;
    }
    notify();
    return outcome;
  } catch {
    return "unavailable";
  }
}

/** Testing helper to reset internal module state cleanly between unit tests. */
export function resetPwaInstallCaptureForTests(): void {
  deferredPrompt = null;
  capturedOutcome = null;
  appInstalledFlag = false;
  initialized = false;
  listeners.clear();
}
