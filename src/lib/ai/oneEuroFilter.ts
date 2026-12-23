/**
 * oneEuroFilter.ts — Adaptive low-pass filter for real-time pose landmarks and joint angles.
 *
 * Eliminates high-frequency jitter while standing still without adding noticeable lag
 * during fast concentric/eccentric phases (Casiez et al., CHI 2012).
 */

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
