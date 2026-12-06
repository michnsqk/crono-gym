/**
 * useWorkoutMediaSession.ts — Passive lock-screen metadata & quick controls via
 * navigator.mediaSession.
 *
 * Strict rule: NEVER play silent <audio> loops or request exclusive audio focus,
 * so Spotify / Apple Music / Podcasts running in the background never pause or
 * get hijacked. Everything degrades fail-silent when unsupported.
 */

import { useEffect, useRef } from "react";

export interface WorkoutMediaSessionOptions {
  enabled: boolean;
  exerciseName: string | null;
  stationLabel: string | null;
  restRemainingSeconds: number | null;
  onCompleteNextSet: () => void;
  onExtendRest15s: () => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const min = Math.floor(safe / 60);
  const sec = safe % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function useWorkoutMediaSession({
  enabled,
  exerciseName,
  stationLabel,
  restRemainingSeconds,
  onCompleteNextSet,
  onExtendRest15s,
}: WorkoutMediaSessionOptions): void {
  const completeRef = useRef(onCompleteNextSet);
  completeRef.current = onCompleteNextSet;
  const extendRef = useRef(onExtendRest15s);
  extendRef.current = onExtendRest15s;

  useEffect(() => {
    if (
      !enabled ||
      typeof navigator === "undefined" ||
      typeof window === "undefined" ||
      !("mediaSession" in navigator)
    ) {
      return undefined;
    }

    const session = navigator.mediaSession;
    const MetadataCtor = (window as unknown as { MediaMetadata?: typeof MediaMetadata }).MediaMetadata;

    try {
      if (MetadataCtor && exerciseName) {
        const subtitle =
          restRemainingSeconds !== null && restRemainingSeconds > 0
            ? `Descanso ${formatClock(restRemainingSeconds)}${stationLabel ? ` · ${stationLabel}` : ""}`
            : stationLabel || "Serie en curso · Cronos Gym";

        session.metadata = new MetadataCtor({
          title: exerciseName,
          artist: subtitle,
          album: "Cronos Gym",
          artwork: [
            { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          ],
        });
      }
    } catch {
      // Fail silently on restrictive mobile browsers without hijacking audio focus.
    }

    return undefined;
  }, [enabled, exerciseName, stationLabel, restRemainingSeconds]);

  useEffect(() => {
    if (
      !enabled ||
      typeof navigator === "undefined" ||
      !("mediaSession" in navigator)
    ) {
      return undefined;
    }

    const session = navigator.mediaSession;
    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ["nexttrack", () => completeRef.current()],
      ["seekforward", () => extendRef.current()],
    ];

    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // Browser does not allow overriding this lock-screen action passively.
      }
    }

    return () => {
      for (const [action] of handlers) {
        try {
          session.setActionHandler(action, null);
        } catch {
          // Ignore cleanup failure.
        }
      }
    };
  }, [enabled]);
}
