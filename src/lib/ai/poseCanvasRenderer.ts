/**
 * poseCanvasRenderer.ts — Real-time skeleton vector overlay synchronized with object-cover <video>.
 *
 * Uses strictly design tokens from `src/design/tokens.ts` (zero raw hex/rgba literals)
 * and analytic coordinate mirroring so labels remain readable when using front camera.
 */

import { ACCENT, DIAGRAM, STATUS, SURFACE, TEXT } from "@/design/tokens";
import {
  BIOMECH_SPECS,
  POSE_IDX,
  type BiomechJudgeState,
  type PoseLandmark,
} from "./poseBiomechanics";

export interface ViewportProjection {
  videoWidth: number;
  videoHeight: number;
  canvasWidth: number;
  canvasHeight: number;
  mirrored: boolean;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  visibility: number;
}

/** Projects a normalized [0..1] landmark onto an `object-cover` canvas viewport. */
export function projectLandmark(
  lm: PoseLandmark,
  vp: ViewportProjection,
): ProjectedPoint {
  const vw = Math.max(1, vp.videoWidth);
  const vh = Math.max(1, vp.videoHeight);
  const cw = Math.max(1, vp.canvasWidth);
  const ch = Math.max(1, vp.canvasHeight);

  const scale = Math.max(cw / vw, ch / vh);
  const ox = (cw - vw * scale) / 2;
  const oy = (ch - vh * scale) / 2;

  const xRaw = lm.x * vw * scale + ox;
  const x = vp.mirrored ? cw - xRaw : xRaw;
  const y = lm.y * vh * scale + oy;
  return { x, y, visibility: lm.visibility ?? 1 };
}

/** Anatomical torso & limb skeleton segments (BlazePose 33). */
const SKELETON_SEGMENTS: readonly [number, number][] = [
  [POSE_IDX.LEFT_SHOULDER, POSE_IDX.RIGHT_SHOULDER],
  [POSE_IDX.LEFT_HIP, POSE_IDX.RIGHT_HIP],
  [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_HIP],
  [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_HIP],
  [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW],
  [POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
  [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW],
  [POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
  [POSE_IDX.LEFT_HIP, POSE_IDX.LEFT_KNEE],
  [POSE_IDX.LEFT_KNEE, POSE_IDX.LEFT_ANKLE],
  [POSE_IDX.RIGHT_HIP, POSE_IDX.RIGHT_KNEE],
  [POSE_IDX.RIGHT_KNEE, POSE_IDX.RIGHT_ANKLE],
];

const KEY_JOINTS: readonly number[] = [
  POSE_IDX.LEFT_SHOULDER,
  POSE_IDX.RIGHT_SHOULDER,
  POSE_IDX.LEFT_ELBOW,
  POSE_IDX.RIGHT_ELBOW,
  POSE_IDX.LEFT_WRIST,
  POSE_IDX.RIGHT_WRIST,
  POSE_IDX.LEFT_HIP,
  POSE_IDX.RIGHT_HIP,
  POSE_IDX.LEFT_KNEE,
  POSE_IDX.RIGHT_KNEE,
  POSE_IDX.LEFT_ANKLE,
  POSE_IDX.RIGHT_ANKLE,
];

export function renderPoseOverlay(
  ctx: CanvasRenderingContext2D,
  landmarks: readonly PoseLandmark[] | null,
  judge: BiomechJudgeState,
  vp: ViewportProjection,
  nowMs: number,
): void {
  ctx.clearRect(0, 0, vp.canvasWidth, vp.canvasHeight);
  if (!landmarks || landmarks.length < 29) return;

  const spec = BIOMECH_SPECS[judge.mode];
  const [pa, pb, pc] =
    judge.activeSide === "left" ? spec.leftTriplet : spec.rightTriplet;

  const recentValidPulse =
    judge.lastVerdict?.kind === "valid" && nowMs - judge.lastVerdict.timestampMs < 400;
  const recentMissedPulse =
    judge.lastVerdict?.kind === "missed" && nowMs - judge.lastVerdict.timestampMs < 600;

  const primaryColor = recentValidPulse
    ? STATUS.progression.base
    : recentMissedPulse || judge.activeFault
      ? ACCENT.base
      : judge.phase === "target_reached"
        ? STATUS.success.base
        : judge.phase === "in_attempt"
          ? STATUS.warning.base
          : STATUS.success.base;

  // 1. Context skeleton (subtle neutral vectors)
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 2;
  ctx.strokeStyle = DIAGRAM.figureStroke;
  for (const [i, j] of SKELETON_SEGMENTS) {
    const a = projectLandmark(landmarks[i], vp);
    const b = projectLandmark(landmarks[j], vp);
    if (a.visibility < 0.45 || b.visibility < 0.45) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // Secondary joint dots
  ctx.fillStyle = DIAGRAM.figureStroke;
  for (const idx of KEY_JOINTS) {
    if (idx === pa || idx === pb || idx === pc) continue;
    const p = projectLandmark(landmarks[idx], vp);
    if (p.visibility < 0.45) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Highlighted primary biomechanical vector triplet
  const ptA = projectLandmark(landmarks[pa], vp);
  const ptB = projectLandmark(landmarks[pb], vp);
  const ptC = projectLandmark(landmarks[pc], vp);

  if (ptA.visibility >= 0.45 && ptB.visibility >= 0.45 && ptC.visibility >= 0.45) {
    // Outer glow stroke
    ctx.lineWidth = 8;
    ctx.strokeStyle = recentValidPulse
      ? STATUS.progression.muted
      : judge.activeFault || recentMissedPulse
        ? ACCENT.glow
        : judge.phase === "target_reached"
          ? STATUS.success.muted
          : STATUS.warning.muted;
    ctx.beginPath();
    ctx.moveTo(ptA.x, ptA.y);
    ctx.lineTo(ptB.x, ptB.y);
    ctx.lineTo(ptC.x, ptC.y);
    ctx.stroke();

    // Crisp vector bone lines
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(ptA.x, ptA.y);
    ctx.lineTo(ptB.x, ptB.y);
    ctx.lineTo(ptC.x, ptC.y);
    ctx.stroke();

    // Joint angle arc at vertex B
    const ang1 = Math.atan2(ptA.y - ptB.y, ptA.x - ptB.x);
    const ang2 = Math.atan2(ptC.y - ptB.y, ptC.x - ptB.x);
    let diff = ang2 - ang1;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    ctx.lineWidth = 2;
    ctx.strokeStyle = primaryColor;
    ctx.beginPath();
    ctx.arc(ptB.x, ptB.y, 22, ang1, ang1 + diff, diff < 0);
    ctx.stroke();

    // Joint nodes
    for (const pt of [ptA, ptB, ptC]) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt === ptB ? 7 : 5.5, 0, Math.PI * 2);
      ctx.fillStyle = primaryColor;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = SURFACE.base;
      ctx.stroke();
    }

    // Angle readout badge near vertex B (always upright, never mirrored)
    if (judge.currentAngleDeg !== null) {
      const label = `${judge.currentAngleDeg}°`;
      ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
      const textW = ctx.measureText(label).width;
      const boxW = textW + 14;
      const boxH = 24;
      const bx = Math.min(
        Math.max(8, ptB.x + 16),
        Math.max(8, vp.canvasWidth - boxW - 24),
      );
      const by = Math.min(
        Math.max(8, ptB.y - boxH / 2),
        Math.max(8, vp.canvasHeight - boxH - 8),
      );

      ctx.fillStyle = SURFACE.overlay;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(bx, by, boxW, boxH, 8);
      } else {
        ctx.rect(bx, by, boxW, boxH);
      }
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = primaryColor;
      ctx.stroke();

      ctx.fillStyle = TEXT.primary;
      ctx.textBaseline = "middle";
      ctx.fillText(label, bx + 7, by + boxH / 2 + 0.5);
    }
  }

  // 3. Vertical ROM progress gauge on right edge (readable from 2m away)
  const barW = 8;
  const barH = Math.min(140, Math.max(70, vp.canvasHeight * 0.42));
  const barX = vp.canvasWidth - barW - 10;
  const barY = (vp.canvasHeight - barH) / 2;

  ctx.fillStyle = SURFACE.overlay;
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(barX, barY, barW, barH, 4);
  } else {
    ctx.rect(barX, barY, barW, barH);
  }
  ctx.fill();

  const fillH = Math.max(4, barH * Math.max(0, Math.min(1, judge.romProgress)));
  ctx.fillStyle =
    judge.romProgress >= 1 ? STATUS.success.base : judge.activeFault ? ACCENT.base : STATUS.warning.base;
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(barX, barY + barH - fillH, barW, fillH, 4);
  } else {
    ctx.rect(barX, barY + barH - fillH, barW, fillH);
  }
  ctx.fill();

  ctx.restore();
}
