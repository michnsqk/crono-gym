/**
 * haptics.ts — Subtle mobile tactile feedback via the Vibration API, respecting
 * reduced-motion accessibility preferences and unsupported platforms (iOS Safari).
 */

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function pulse(pattern: number | number[]): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return;
  }
  if (prefersReducedMotion()) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Some embedded webviews disallow vibration synchronously.
  }
}

export function hapticLight(): void {
  pulse(10);
}

export function hapticMedium(): void {
  pulse(18);
}

export function hapticSuccess(): void {
  pulse([12, 40, 18]);
}
