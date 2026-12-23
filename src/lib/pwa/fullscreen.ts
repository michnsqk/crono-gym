/**
 * fullscreen.ts — Cross-browser Fullscreen API & Standalone/Custom-Tab helpers.
 *
 * Allows athletes who open Cronos Gym from an Android browser or Custom Tab
 * (showing the native top bar) to enter true fullscreen with 1 tap or launch PWA install.
 */

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
}

export function isFullscreenSupported(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as FullscreenDocument;
  const root = document.documentElement as FullscreenElement;
  return Boolean(
    doc.fullscreenEnabled ||
      doc.webkitFullscreenEnabled ||
      typeof root.requestFullscreen === "function" ||
      typeof root.webkitRequestFullscreen === "function",
  );
}

export function isFullscreenActive(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export async function toggleAppFullscreen(): Promise<boolean> {
  if (typeof document === "undefined") return false;
  const doc = document as FullscreenDocument;
  const root = document.documentElement as FullscreenElement;

  try {
    if (isFullscreenActive()) {
      if (typeof doc.exitFullscreen === "function") {
        await doc.exitFullscreen();
      } else if (typeof doc.webkitExitFullscreen === "function") {
        await doc.webkitExitFullscreen();
      }
      return false;
    }

    if (typeof root.requestFullscreen === "function") {
      await root.requestFullscreen({ navigationUI: "hide" });
      return true;
    }
    if (typeof root.webkitRequestFullscreen === "function") {
      await root.webkitRequestFullscreen();
      return true;
    }
  } catch {
    // Fullscreen can be blocked by in-app webviews (e.g. Instagram/TikTok)
    return false;
  }
  return false;
}
