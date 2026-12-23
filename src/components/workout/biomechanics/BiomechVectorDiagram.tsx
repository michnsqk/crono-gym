/**
 * BiomechVectorDiagram.tsx — Clean interactive biomechanical SVG diagrams in iOS 18 OLED aesthetic.
 *
 * Uses strictly tokens from `src/design/tokens.ts` (zero raw hex/rgba literals):
 * - FootplateVectorSvg: anatomical left/right foot silhouettes, toe-out angle, plantar pressure point
 * - SagittalPostureSvg: side-profile biomechanical skeleton with torso angle, force vector, & calibrated arc
 * - GripWidthSvg: frontal bar grip width relative to biacromial shoulder width + palm orientation
 * - TransverseElbowSvg: overhead view of torso & elbow abduction angle (15° lats / 45° scapular / 60° upper back)
 */

import { ACCENT, DIAGRAM, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import type { BiomechDiagramSpec } from "@/lib/workout/biomechanicalTaxonomy";

export interface BiomechVectorDiagramProps {
  spec: BiomechDiagramSpec;
  compact?: boolean;
}

export function BiomechVectorDiagram({ spec, compact = false }: BiomechVectorDiagramProps) {
  const heightClass = compact ? "h-28" : "h-40";
  return (
    <div
      className={`flex w-full items-center justify-center overflow-hidden rounded-2xl border p-2 ${heightClass}`}
      style={{ backgroundColor: SURFACE.base, borderColor: GLASS.border }}
    >
      {spec.kind === "footplate" && <FootplateVectorSvg {...spec} />}
      {spec.kind === "sagittal" && <SagittalPostureSvg {...spec} />}
      {spec.kind === "grip_width" && <GripWidthSvg {...spec} />}
      {spec.kind === "transverse" && <TransverseElbowSvg {...spec} />}
    </div>
  );
}

function FootplateVectorSvg({
  leftX,
  rightX,
  y,
  toeDeg,
  pressure,
}: Extract<BiomechDiagramSpec, { kind: "footplate" }>) {
  const pressureYOffset = pressure === "heel" ? 8 : pressure === "forefoot" ? -8 : 0;
  return (
    <svg viewBox="0 0 180 120" className="h-full w-full" role="img" aria-label="Diagrama de postura de pies en plataforma">
      {/* Platform plate */}
      <rect
        x="16"
        y="10"
        width="148"
        height="100"
        rx="12"
        fill={SURFACE.l1}
        stroke={GLASS.borderStrong}
        strokeWidth="1.5"
      />
      {/* Grid reference lines */}
      <line x1="16" y1="43" x2="164" y2="43" stroke={GLASS.border} strokeDasharray="3 4" />
      <line x1="16" y1="77" x2="164" y2="77" stroke={GLASS.border} strokeDasharray="3 4" />
      <line x1="90" y1="10" x2="90" y2="110" stroke={GLASS.border} strokeDasharray="2 4" />

      {/* Left & Right anatomical footprints */}
      {[
        { cx: 16 + (leftX / 100) * 148, rot: -toeDeg },
        { cx: 16 + (rightX / 100) * 148, rot: toeDeg },
      ].map((foot, idx) => {
        const cy = 10 + (y / 100) * 100;
        return (
          <g key={idx} transform={`translate(${foot.cx}, ${cy}) rotate(${foot.rot})`}>
            {/* Sole contour */}
            <path
              d="M -7 -16 C -8 -6, -6 4, -5 15 C -3 18, 3 18, 5 15 C 6 4, 8 -6, 7 -16 C 5 -20, -5 -20, -7 -16 Z"
              fill={ACCENT.subtle}
              stroke={ACCENT.base}
              strokeWidth="2"
            />
            {/* Plantar pressure hotspot */}
            <circle cx="0" cy={pressureYOffset} r="3.5" fill={STATUS.progression.base} />
          </g>
        );
      })}

      {/* Toe angle label */}
      <text
        x="90"
        y="104"
        textAnchor="middle"
        fill={TEXT.secondary}
        fontSize="9"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontWeight="700"
      >
        PUNTAS {toeDeg}° · PRESIÓN {pressure === "heel" ? "TALÓN" : pressure === "forefoot" ? "METATARSOS" : "TRÍPODE"}
      </text>
    </svg>
  );
}

function SagittalPostureSvg({
  torsoDeg,
  jointAngleLabel,
  forceDir,
  support,
}: Extract<BiomechDiagramSpec, { kind: "sagittal" }>) {
  const hipX = 84;
  const hipY = 74;
  const rad = (torsoDeg * Math.PI) / 180;
  const torsoLen = 42;
  const shX = hipX + Math.cos(rad) * torsoLen * (support === "bench" ? -1 : 1);
  const shY = hipY - Math.sin(rad) * torsoLen;
  const headX = shX + Math.cos(rad) * 11 * (support === "bench" ? -1 : 1);
  const headY = shY - Math.sin(rad) * 11;

  const kneeX = support === "bench" ? hipX + 26 : hipX + 22;
  const kneeY = support === "bench" ? hipY + 8 : hipY + 18;
  const ankleX = support === "bench" ? kneeX + 4 : hipX + 12;
  const ankleY = 104;

  const forceStartX = forceDir === "cable_behind" ? shX - 24 : shX;
  const forceStartY = forceDir === "up" ? shY + 10 : shY - 22;
  const forceEndX = forceDir === "pull_back" ? shX - 26 : shX;
  const forceEndY = forceDir === "up" ? shY - 24 : shY + 18;

  return (
    <svg viewBox="0 0 180 120" className="h-full w-full" role="img" aria-label={`Diagrama lateral biomecánico ${jointAngleLabel}`}>
      {/* Floor / Bench reference */}
      <line x1="16" y1="106" x2="164" y2="106" stroke={GLASS.borderStrong} strokeWidth="1.5" />
      {support === "bench" && (
        <line
          x1={hipX + 12}
          y1={hipY + 6}
          x2={shX - 8}
          y2={shY + 6}
          stroke={DIAGRAM.figureStroke}
          strokeWidth="5"
          strokeLinecap="round"
        />
      )}
      {support === "pad_front" && (
        <line
          x1={shX + 16}
          y1={shY + 6}
          x2={shX + 26}
          y2={shY + 34}
          stroke={DIAGRAM.figureStroke}
          strokeWidth="5"
          strokeLinecap="round"
        />
      )}
      {support === "pad_back" && (
        <line
          x1={hipX - 10}
          y1={hipY + 4}
          x2={hipX - 12}
          y2={shY}
          stroke={DIAGRAM.figureStroke}
          strokeWidth="5"
          strokeLinecap="round"
        />
      )}

      {/* Vertical plumb reference */}
      <line
        x1={hipX}
        y1={hipY}
        x2={hipX}
        y2="16"
        stroke={GLASS.border}
        strokeWidth="1.2"
        strokeDasharray="3 4"
      />

      {/* Lower body skeleton */}
      <polyline
        points={`${hipX},${hipY} ${kneeX},${kneeY} ${ankleX},${ankleY}`}
        fill="none"
        stroke={DIAGRAM.figureStroke}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Active torso vector */}
      <line
        x1={hipX}
        y1={hipY}
        x2={shX}
        y2={shY}
        stroke={ACCENT.base}
        strokeWidth="4"
        strokeLinecap="round"
      />

      {/* Head node */}
      <circle cx={headX} cy={headY} r="7" fill={SURFACE.l2} stroke={DIAGRAM.figureStroke} strokeWidth="2" />

      {/* Force line vector */}
      <line
        x1={forceStartX}
        y1={forceStartY}
        x2={forceEndX}
        y2={forceEndY}
        stroke={STATUS.progression.base}
        strokeWidth="2.2"
        strokeDasharray="4 3"
      />
      <circle cx={forceEndX} cy={forceEndY} r="3.2" fill={STATUS.progression.base} />

      {/* Primary joint rings */}
      <circle cx={hipX} cy={hipY} r="5" fill={ACCENT.base} stroke={SURFACE.base} strokeWidth="1.5" />
      <circle cx={shX} cy={shY} r="4.5" fill={ACCENT.text} stroke={SURFACE.base} strokeWidth="1.5" />
      <circle cx={kneeX} cy={kneeY} r="3.5" fill={DIAGRAM.figureStroke} />

      {/* Calibrated angle badge */}
      <rect x="122" y="14" width="46" height="22" rx="7" fill={SURFACE.l2} stroke={ACCENT.border} />
      <text
        x="145"
        y="28"
        textAnchor="middle"
        fill={TEXT.primary}
        fontSize="10"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontWeight="700"
      >
        {jointAngleLabel}
      </text>
    </svg>
  );
}

function GripWidthSvg({
  widthRatio,
  palm,
  direction,
}: Extract<BiomechDiagramSpec, { kind: "grip_width" }>) {
  const halfShoulder = 28;
  const halfGrip = Math.min(68, Math.max(16, Math.round(halfShoulder * widthRatio)));
  const palmLabel =
    palm === "pronated" ? "PRONO" : palm === "supinated" ? "SUPINO" : "NEUTRO";

  return (
    <svg viewBox="0 0 180 120" className="h-full w-full" role="img" aria-label={`Diagrama de agarre ${palmLabel} ${widthRatio}x`}>
      {/* Bar / Handle */}
      <line x1="16" y1="38" x2="164" y2="38" stroke={DIAGRAM.figureStroke} strokeWidth="5" strokeLinecap="round" />

      {/* Biacromial shoulder reference (1.0x) */}
      <line
        x1={90 - halfShoulder}
        y1="82"
        x2={90 + halfShoulder}
        y2="82"
        stroke={GLASS.borderStrong}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <line
        x1={90 - halfShoulder}
        y1="42"
        x2={90 - halfShoulder}
        y2="82"
        stroke={GLASS.border}
        strokeDasharray="3 3"
      />
      <line
        x1={90 + halfShoulder}
        y1="42"
        x2={90 + halfShoulder}
        y2="82"
        stroke={GLASS.border}
        strokeDasharray="3 3"
      />

      {/* Arms connecting shoulders to grip */}
      <line
        x1={90 - halfShoulder}
        y1="82"
        x2={90 - halfGrip}
        y2="38"
        stroke={ACCENT.base}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <line
        x1={90 + halfShoulder}
        y1="82"
        x2={90 + halfGrip}
        y2="38"
        stroke={ACCENT.base}
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Grip hand markers */}
      <circle cx={90 - halfGrip} cy="38" r="6" fill={STATUS.progression.base} stroke={SURFACE.base} strokeWidth="2" />
      <circle cx={90 + halfGrip} cy="38" r="6" fill={STATUS.progression.base} stroke={SURFACE.base} strokeWidth="2" />

      {/* Force direction arrow */}
      <line
        x1="90"
        y1={direction === "push" ? "30" : "46"}
        x2="90"
        y2={direction === "push" ? "12" : "68"}
        stroke={STATUS.progression.base}
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      <text
        x="90"
        y="104"
        textAnchor="middle"
        fill={TEXT.secondary}
        fontSize="9.5"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontWeight="700"
      >
        AGARRE {widthRatio.toFixed(1)}× HOMBROS · {palmLabel}
      </text>
    </svg>
  );
}

function TransverseElbowSvg({
  elbowAbductionDeg,
  mode,
}: Extract<BiomechDiagramSpec, { kind: "transverse" }>) {
  // Overhead view: torso oval centered at (90, 62), arms abducting from shoulders
  const rad = ((90 - elbowAbductionDeg) * Math.PI) / 180;
  const armLen = 38;
  const lShX = 68;
  const rShX = 112;
  const shY = 62;
  const lElbX = lShX - Math.cos(rad) * armLen;
  const rElbX = rShX + Math.cos(rad) * armLen;
  const elbY = mode === "push" ? shY + Math.sin(rad) * armLen : shY + Math.sin(rad) * armLen;

  return (
    <svg viewBox="0 0 180 120" className="h-full w-full" role="img" aria-label={`Vista cenital de abducción de codo ${elbowAbductionDeg}°`}>
      {/* Warning 90° T-line reference */}
      <line
        x1="22"
        y1={shY}
        x2="158"
        y2={shY}
        stroke={STATUS.warning.border}
        strokeWidth="1.2"
        strokeDasharray="3 4"
      />
      {/* Torso oval */}
      <ellipse
        cx="90"
        cy={shY}
        rx="24"
        ry="15"
        fill={SURFACE.l1}
        stroke={GLASS.borderStrong}
        strokeWidth="2"
      />
      {/* Head top */}
      <circle cx="90" cy={shY - 12} r="9" fill={SURFACE.l2} stroke={DIAGRAM.figureStroke} strokeWidth="1.8" />

      {/* Humerus vectors */}
      <line x1={lShX} y1={shY} x2={lElbX} y2={elbY} stroke={ACCENT.base} strokeWidth="4" strokeLinecap="round" />
      <line x1={rShX} y1={shY} x2={rElbX} y2={elbY} stroke={ACCENT.base} strokeWidth="4" strokeLinecap="round" />

      {/* Elbow nodes */}
      <circle cx={lElbX} cy={elbY} r="5.5" fill={STATUS.progression.base} stroke={SURFACE.base} strokeWidth="1.5" />
      <circle cx={rElbX} cy={elbY} r="5.5" fill={STATUS.progression.base} stroke={SURFACE.base} strokeWidth="1.5" />

      <text
        x="90"
        y="108"
        textAnchor="middle"
        fill={TEXT.secondary}
        fontSize="9.5"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontWeight="700"
      >
        VISTA SUPERIOR · CODOS {elbowAbductionDeg}° RESPECTO AL TORSO
      </text>
    </svg>
  );
}
