/**
 * poseCanvasRenderer.ts — Next-level real-time biomechanical vector overlay (v2).
 *
 * Visual features (100% design tokens from `src/design/tokens.ts`, zero raw hex/rgba):
 * - Framing corner brackets (emerald when optimal, amber when calibrating/too close, crimson when lost)
 * - Full anatomical vector skeleton (head/neck, shoulder bar, spine midline, hip bar, limbs, hands, feet)
 * - Torso vertical plumb-line reference vector & live torso tilt readout
 * - Target-zone angle radar: translucent sector + dashed target-angle vector ray at vertex B
 * - Glowing tapered bar/joint trajectory ribbon (last ~28 frames of active moving joint)
 * - Upright angle + target badge (`86° / 95°`) & bilateral symmetry badge (`L 92° · R 94°`)
 * - High-contrast right-edge ROM gauge with target threshold tick mark readable from 2.5m away
 */

import { ACCENT, DIAGRAM, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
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

export interface TrailSample {
  x: number;
  y: number;
  rom: number;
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

/** Full anatomical torso, limbs, hands & feet skeleton segments (BlazePose 33). */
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

const EXTREMITY_SEGMENTS: readonly [number, number][] = [
  [POSE_IDX.LEFT_WRIST, POSE_IDX.LEFT_INDEX],
  [POSE_IDX.RIGHT_WRIST, POSE_IDX.RIGHT_INDEX],
  [POSE_IDX.LEFT_ANKLE, POSE_IDX.LEFT_HEEL],
  [POSE_IDX.LEFT_HEEL, POSE_IDX.LEFT_FOOT_INDEX],
  [POSE_IDX.RIGHT_ANKLE, POSE_IDX.RIGHT_HEEL],
  [POSE_IDX.RIGHT_HEEL, POSE_IDX.RIGHT_FOOT_INDEX],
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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

function drawFramingBrackets(
  ctx: CanvasRenderingContext2D,
  vp: ViewportProjection,
  judge: BiomechJudgeState,
): void {
  const pad = 12;
  const len = Math.min(24, Math.max(14, vp.canvasWidth * 0.065));
  const color =
    judge.framingStatus === "optimal" && judge.phase !== "tracking_lost"
      ? STATUS.success.border
      : judge.phase === "tracking_lost" || judge.framingStatus === "no_person"
        ? ACCENT.border
        : STATUS.warning.border;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";

  const corners: Array<[number, number, number, number]> = [
    [pad, pad, 1, 1],
    [vp.canvasWidth - pad, pad, -1, 1],
    [pad, vp.canvasHeight - pad, 1, -1],
    [vp.canvasWidth - pad, vp.canvasHeight - pad, -1, -1],
  ];

  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * len, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * len);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderPoseOverlay(
  ctx: CanvasRenderingContext2D,
  landmarks: readonly PoseLandmark[] | null,
  judge: BiomechJudgeState,
  vp: ViewportProjection,
  nowMs: number,
  trail: readonly TrailSample[] = [],
): void {
  ctx.clearRect(0, 0, vp.canvasWidth, vp.canvasHeight);

  // Always draw subtle biomechanical framing brackets
  drawFramingBrackets(ctx, vp, judge);

  if (!landmarks || landmarks.length < 29) return;

  const spec = BIOMECH_SPECS[judge.mode];
  const [pa, pb, pc] =
    judge.activeSide === "left" ? spec.leftTriplet : spec.rightTriplet;

  const recentValidPulse =
    judge.lastVerdict?.kind === "valid" && nowMs - judge.lastVerdict.timestampMs < 480;
  const recentMissedPulse =
    judge.lastVerdict?.kind === "missed" && nowMs - judge.lastVerdict.timestampMs < 650;

  const primaryColor = recentValidPulse
    ? STATUS.progression.base
    : recentMissedPulse || judge.activeFault
      ? ACCENT.base
      : judge.phase === "target_reached"
        ? STATUS.success.base
        : judge.phase === "in_attempt"
          ? STATUS.warning.base
          : STATUS.success.base;

  const glowColor = recentValidPulse
    ? STATUS.progression.muted
    : judge.activeFault || recentMissedPulse
      ? ACCENT.glow
      : judge.phase === "target_reached"
        ? STATUS.success.muted
        : STATUS.warning.muted;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 1. Glowing movement trajectory ribbon (bar path / hip path)
  if (trail.length >= 2) {
    for (let i = 1; i < trail.length; i += 1) {
      const prevPt = trail[i - 1];
      const currPt = trail[i];
      const ratio = i / trail.length;
      ctx.beginPath();
      ctx.moveTo(prevPt.x, prevPt.y);
      ctx.lineTo(currPt.x, currPt.y);
      ctx.lineWidth = 1.5 + ratio * 3.5;
      ctx.globalAlpha = 0.12 + ratio * 0.72;
      ctx.strokeStyle =
        currPt.rom >= 1
          ? STATUS.success.base
          : currPt.rom >= 0.45
            ? STATUS.warning.base
            : STATUS.progression.base;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // 2. Context skeleton + spine midline + head alignment
  ctx.lineWidth = 2;
  ctx.strokeStyle = DIAGRAM.figureStroke;
  for (const [i, j] of SKELETON_SEGMENTS) {
    const a = projectLandmark(landmarks[i], vp);
    const b = projectLandmark(landmarks[j], vp);
    if (a.visibility < 0.4 || b.visibility < 0.4) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // Extremities (hands & feet) when visible
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = GLASS.borderStrong;
  for (const [i, j] of EXTREMITY_SEGMENTS) {
    if (!landmarks[i] || !landmarks[j]) continue;
    const a = projectLandmark(landmarks[i], vp);
    const b = projectLandmark(landmarks[j], vp);
    if (a.visibility < 0.45 || b.visibility < 0.45) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // Spine midline & neck alignment vector
  const lSh = projectLandmark(landmarks[POSE_IDX.LEFT_SHOULDER], vp);
  const rSh = projectLandmark(landmarks[POSE_IDX.RIGHT_SHOULDER], vp);
  const lHip = projectLandmark(landmarks[POSE_IDX.LEFT_HIP], vp);
  const rHip = projectLandmark(landmarks[POSE_IDX.RIGHT_HIP], vp);
  const nose = landmarks[POSE_IDX.NOSE] ? projectLandmark(landmarks[POSE_IDX.NOSE], vp) : null;

  if (lSh.visibility >= 0.45 && rSh.visibility >= 0.45 && lHip.visibility >= 0.45 && rHip.visibility >= 0.45) {
    const midShX = (lSh.x + rSh.x) / 2;
    const midShY = (lSh.y + rSh.y) / 2;
    const midHipX = (lHip.x + rHip.x) / 2;
    const midHipY = (lHip.y + rHip.y) / 2;

    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = GLASS.borderStrong;
    ctx.beginPath();
    ctx.moveTo(midHipX, midHipY);
    ctx.lineTo(midShX, midShY);
    if (nose && nose.visibility >= 0.45) {
      ctx.lineTo(nose.x, nose.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 3. Torso vertical plumb-line reference vector (for squat, hinge, lunge, press, curl)
  if (spec.showTorsoPlumb) {
    const activeHipIdx = judge.activeSide === "left" ? POSE_IDX.LEFT_HIP : POSE_IDX.RIGHT_HIP;
    const activeShIdx = judge.activeSide === "left" ? POSE_IDX.LEFT_SHOULDER : POSE_IDX.RIGHT_SHOULDER;
    const hipPt = projectLandmark(landmarks[activeHipIdx], vp);
    const shPt = projectLandmark(landmarks[activeShIdx], vp);
    if (hipPt.visibility >= 0.45 && shPt.visibility >= 0.45) {
      const torsoLen = Math.hypot(shPt.x - hipPt.x, shPt.y - hipPt.y);
      ctx.save();
      ctx.setLineDash([3, 5]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = judge.activeFault ? ACCENT.border : GLASS.borderStrong;
      ctx.beginPath();
      ctx.moveTo(hipPt.x, hipPt.y);
      ctx.lineTo(hipPt.x, Math.max(12, hipPt.y - torsoLen * 1.1));
      ctx.stroke();
      ctx.restore();
    }
  }

  // Secondary joint nodes
  ctx.fillStyle = DIAGRAM.figureStroke;
  for (const idx of KEY_JOINTS) {
    if (idx === pa || idx === pb || idx === pc) continue;
    const p = projectLandmark(landmarks[idx], vp);
    if (p.visibility < 0.45) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Highlighted primary biomechanical vector triplet + Target-Zone Angle Radar
  const ptA = projectLandmark(landmarks[pa], vp);
  const ptB = projectLandmark(landmarks[pb], vp);
  const ptC = projectLandmark(landmarks[pc], vp);

  if (ptA.visibility >= 0.4 && ptB.visibility >= 0.4 && ptC.visibility >= 0.4) {
    // Translucent angle sector fill at vertex B
    const ang1 = Math.atan2(ptA.y - ptB.y, ptA.x - ptB.x);
    const ang2 = Math.atan2(ptC.y - ptB.y, ptC.x - ptB.x);
    let diff = ang2 - ang1;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;

    ctx.save();
    ctx.fillStyle = glowColor;
    ctx.beginPath();
    ctx.moveTo(ptB.x, ptB.y);
    ctx.arc(ptB.x, ptB.y, 30, ang1, ang1 + diff, diff < 0);
    ctx.closePath();
    ctx.fill();

    // Dashed target threshold ray showing exact target angle from bone B->A
    const targetRad = (spec.validTargetDeg * Math.PI) / 180;
    const targetDir = diff >= 0 ? ang1 + targetRad : ang1 - targetRad;
    const rayLen = Math.min(72, Math.max(42, Math.hypot(ptC.x - ptB.x, ptC.y - ptB.y) * 0.65));
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = judge.romProgress >= 1 ? STATUS.success.base : STATUS.success.border;
    ctx.beginPath();
    ctx.moveTo(ptB.x, ptB.y);
    ctx.lineTo(ptB.x + Math.cos(targetDir) * rayLen, ptB.y + Math.sin(targetDir) * rayLen);
    ctx.stroke();
    ctx.restore();

    // Outer neon-style glow stroke
    ctx.lineWidth = 9;
    ctx.strokeStyle = glowColor;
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

    // Outer angle arc
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = primaryColor;
    ctx.beginPath();
    ctx.arc(ptB.x, ptB.y, 26, ang1, ang1 + diff, diff < 0);
    ctx.stroke();

    // Concentric biomechanical joint nodes
    for (const pt of [ptA, ptB, ptC]) {
      const isVertex = pt === ptB;
      if (isVertex) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2);
        ctx.strokeStyle = primaryColor;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isVertex ? 6.5 : 5, 0, Math.PI * 2);
      ctx.fillStyle = primaryColor;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = SURFACE.base;
      ctx.stroke();
    }

    // Upright angle + target badge anchored near vertex B (never mirrored)
    if (judge.currentAngleDeg !== null) {
      const label = `${judge.currentAngleDeg}° / ${spec.validTargetDeg}°`;
      ctx.font = "700 12px ui-monospace, SFMono-Regular, Menlo, monospace";
      const textW = ctx.measureText(label).width;
      const boxW = textW + 14;
      const boxH = 24;
      const bx = Math.min(
        Math.max(10, ptB.x + 16),
        Math.max(10, vp.canvasWidth - boxW - 28),
      );
      const by = Math.min(
        Math.max(10, ptB.y - boxH / 2),
        Math.max(10, vp.canvasHeight - boxH - 10),
      );

      ctx.fillStyle = SURFACE.overlay;
      drawRoundedRect(ctx, bx, by, boxW, boxH, 8);
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = primaryColor;
      ctx.stroke();

      ctx.fillStyle = TEXT.primary;
      ctx.textBaseline = "middle";
      ctx.fillText(label, bx + 7, by + boxH / 2 + 0.5);
    }
  }

  // 5. Bilateral L/R symmetry & 3D pill at top-left (upright)
  if (judge.leftAngleDeg !== null && judge.rightAngleDeg !== null && judge.symmetryPct !== null) {
    const symLabel = `L ${judge.leftAngleDeg}° · R ${judge.rightAngleDeg}° (${judge.symmetryPct}%)`;
    ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    const tw = ctx.measureText(symLabel).width;
    const bw = tw + 14;
    const bh = 22;
    ctx.fillStyle = SURFACE.overlay;
    drawRoundedRect(ctx, 12, 12, bw, bh, 999);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle =
      judge.symmetryPct >= 88
        ? STATUS.success.border
        : judge.symmetryPct >= 78
          ? STATUS.warning.border
          : ACCENT.border;
    ctx.stroke();
    ctx.fillStyle = TEXT.primary;
    ctx.textBaseline = "middle";
    ctx.fillText(symLabel, 19, 12 + bh / 2 + 0.5);
  }

  // 6. Vertical ROM progress gauge on right edge with target tick mark
  const barW = 9;
  const barH = Math.min(156, Math.max(80, vp.canvasHeight * 0.44));
  const barX = vp.canvasWidth - barW - 12;
  const barY = (vp.canvasHeight - barH) / 2;

  ctx.fillStyle = SURFACE.overlay;
  drawRoundedRect(ctx, barX, barY, barW, barH, 5);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = GLASS.border;
  ctx.stroke();

  const fillH = Math.max(4, barH * Math.max(0, Math.min(1, judge.romProgress)));
  ctx.fillStyle =
    judge.romProgress >= 1
      ? STATUS.success.base
      : judge.activeFault
        ? ACCENT.base
        : STATUS.warning.base;
  drawRoundedRect(ctx, barX, barY + barH - fillH, barW, fillH, 5);
  ctx.fill();

  // Target line marker at top of ROM gauge (100% = valid target)
  ctx.strokeStyle = STATUS.success.base;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(barX - 4, barY + 1);
  ctx.lineTo(barX + barW + 4, barY + 1);
  ctx.stroke();

  ctx.restore();
}
