/**
 * useWakeLock.ts — Keeps the mobile screen awake during an active workout session
 * via the Screen Wake Lock API, re-acquiring when returning from another app/tab
 * and failing silently on unsupported browsers.
 */

import { useEffect } from "react";

interface WakeLockSentinelLike {
  released?: boolean;
  release?: () => Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request?: (type: "screen") => Promise<WakeLockSentinelLike>;
  };
}

export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || typeof navigator === "undefined" || typeof document === "undefined") {
      return undefined;
    }

    const nav = navigator as unknown as NavigatorWithWakeLock;
    if (typeof nav.wakeLock?.request !== "function") {
      return undefined;
    }

    let cancelled = false;
    let sentinel: WakeLockSentinelLike | null = null;

    const acquire = async () => {
      if (cancelled || document.visibilityState === "hidden") return;
      try {
        const lock = await nav.wakeLock?.request?.("screen");
        if (!lock) return;
        if (cancelled) {
          void lock.release?.();
          return;
        }
        sentinel = lock;
      } catch {
        // Battery saver, iOS low-power mode, or unsupported policy: fail silently.
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && !cancelled) {
        if (!sentinel || sentinel.released) {
          void acquire();
        }
      }
    };

    void acquire();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (sentinel) {
        void sentinel.release?.().catch(() => {});
        sentinel = null;
      }
    };
  }, [enabled]);
}
