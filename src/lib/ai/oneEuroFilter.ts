/**
 * oneEuroFilter.ts — Adaptive low-pass filter for real-time pose landmarks and joint angles.
 *
 * Eliminates high-frequency jitter while standing still without adding noticeable lag
 * during fast concentric/eccentric phases (Casiez et al., CHI 2012).
 */

import type { PoseLandmark } from "./poseBiomechanics";

export interface OneEuroOptions {
  /** Minimum cutoff frequency in Hz (lower = smoother at rest). */
  minCutoff?: number;
  /** Speed coefficient (higher = less lag during fast movement). */
  beta?: number;
  /** Cutoff frequency for derivative in Hz. */
  dCutoff?: number;
}

function alpha(cutoffHz: number, dtSec: number): number {
  const tau = 1 / (2 * Math.PI * Math.max(0.001, cutoffHz));
  return 1 / (1 + tau / Math.max(1e-4, dtSec));
}

export class OneEuroFilter {
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly dCutoff: number;
  private prevValue: number | null = null;
  private prevDerivative = 0;
  private prevTimestampMs: number | null = null;

  constructor(options: OneEuroOptions = {}) {
    this.minCutoff = options.minCutoff ?? 1.4;
    this.beta = options.beta ?? 0.015;
    this.dCutoff = options.dCutoff ?? 1.0;
  }

  filter(value: number, timestampMs: number): number {
    if (!Number.isFinite(value)) return this.prevValue ?? 0;
    if (this.prevValue === null || this.prevTimestampMs === null) {
      this.prevValue = value;
      this.prevTimestampMs = timestampMs;
      this.prevDerivative = 0;
      return value;
    }

    const dtMs = timestampMs - this.prevTimestampMs;
    if (dtMs <= 0) {
      return this.prevValue;
    }
    const dtSec = Math.min(0.25, dtMs / 1000);

    const rawDerivative = (value - this.prevValue) / dtSec;
    const aDeriv = alpha(this.dCutoff, dtSec);
    const smoothDerivative =
      aDeriv * rawDerivative + (1 - aDeriv) * this.prevDerivative;

    const cutoff = this.minCutoff + this.beta * Math.abs(smoothDerivative);
    const aValue = alpha(cutoff, dtSec);
    const smoothed = aValue * value + (1 - aValue) * this.prevValue;

    this.prevValue = smoothed;
    this.prevDerivative = smoothDerivative;
    this.prevTimestampMs = timestampMs;
    return smoothed;
  }

  reset(): void {
    this.prevValue = null;
    this.prevDerivative = 0;
    this.prevTimestampMs = null;
  }
}

/**
 * Smooths all 33 MediaPipe Pose landmarks (x, y, z) independently with One-Euro filters
 * so skeleton vectors remain rock-steady at rest yet snap accurately during fast lifts.
 */
export class PoseLandmarkSmoother {
  private readonly filters: Array<[OneEuroFilter, OneEuroFilter, OneEuroFilter]> = [];
  private readonly options: OneEuroOptions;

  constructor(options: OneEuroOptions = { minCutoff: 1.6, beta: 0.035, dCutoff: 1.0 }) {
    this.options = options;
  }

  smooth(landmarks: readonly PoseLandmark[] | null, timestampMs: number): PoseLandmark[] | null {
    if (!landmarks || landmarks.length === 0) return null;

    while (this.filters.length < landmarks.length) {
      this.filters.push([
        new OneEuroFilter(this.options),
        new OneEuroFilter(this.options),
        new OneEuroFilter(this.options),
      ]);
    }

    const out: PoseLandmark[] = new Array(landmarks.length);
    for (let i = 0; i < landmarks.length; i += 1) {
      const lm = landmarks[i];
      const [fx, fy, fz] = this.filters[i];
      const vis = lm.visibility ?? 1;
      // Avoid contaminating filter state when a landmark is temporarily occluded
      if (vis < 0.25) {
        out[i] = { x: lm.x, y: lm.y, z: lm.z, visibility: lm.visibility };
        continue;
      }
      out[i] = {
        x: fx.filter(lm.x, timestampMs),
        y: fy.filter(lm.y, timestampMs),
        z: typeof lm.z === "number" ? fz.filter(lm.z, timestampMs) : lm.z,
        visibility: lm.visibility,
      };
    }
    return out;
  }

  reset(): void {
    for (const [fx, fy, fz] of this.filters) {
      fx.reset();
      fy.reset();
      fz.reset();
    }
  }
}
