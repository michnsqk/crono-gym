/**
 * VariantCompareView.tsx — Compact A vs B biomechanical comparison view (mobile-first 360px+).
 * Uses strictly tokens from `src/design/tokens.ts`.
 */

import { ACCENT, COPPER, DANGER, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import type { BiomechanicalVariant, JointStressLevel } from "@/lib/workout/biomechanicalTaxonomy";
import { BiomechVectorDiagram } from "./BiomechVectorDiagram";

export interface VariantCompareViewProps {
  variantA: BiomechanicalVariant;
  variantB: BiomechanicalVariant;
  allVariantsInPattern: readonly BiomechanicalVariant[];
  onSelectA: (id: string) => void;
  onSelectB: (id: string) => void;
}

function stressColor(level: JointStressLevel): { bg: string; text: string; label: string } {
  if (level === "low") {
    return { bg: STATUS.success.muted, text: STATUS.success.text, label: "Bajo" };
  }
  if (level === "moderate") {
    return { bg: STATUS.warning.muted, text: STATUS.warning.text, label: "Moderado" };
  }
  return { bg: DANGER.subtle, text: DANGER.text, label: "Alto" };
}

function romLabel(rom: BiomechanicalVariant["romProfile"]): string {
  switch (rom) {
    case "stretched":
      return "Estiramiento máx.";
    case "shortened":
      return "Contracción pico";
    case "midrange":
      return "Rango medio";
    default:
      return "Rango completo";
  }
}

export function VariantCompareView({
  variantA,
  variantB,
  allVariantsInPattern,
  onSelectA,
  onSelectB,
}: VariantCompareViewProps) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {[
        { slot: "A", variant: variantA, onSelect: onSelectA, badgeBg: ACCENT.subtle, badgeColor: ACCENT.text },
        { slot: "B", variant: variantB, onSelect: onSelectB, badgeBg: COPPER.muted, badgeColor: COPPER.text },
      ].map(({ slot, variant, onSelect, badgeBg, badgeColor }) => (
        <div
          key={slot}
          className="flex min-w-0 flex-col gap-2 rounded-2xl border p-2.5"
          style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
        >
          <div className="flex items-center justify-between gap-1">
            <span
              className="rounded-full px-2 py-0.5 font-mono text-[10px] font-bold"
              style={{ backgroundColor: badgeBg, color: badgeColor }}
            >
              Variante {slot}
            </span>
            <span className="truncate font-mono text-[10px]" style={{ color: TEXT.tertiary }}>
              {romLabel(variant.romProfile)}
            </span>
          </div>

          <select
            aria-label={`Seleccionar variante ${slot}`}
            value={variant.id}
            onChange={(e) => onSelect(e.target.value)}
            className="h-10 w-full rounded-xl border px-2 text-xs font-semibold outline-none"
            style={{
              backgroundColor: SURFACE.l2,
              borderColor: GLASS.borderStrong,
              color: TEXT.primary,
            }}
          >
            {allVariantsInPattern.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.shortLabel}
              </option>
            ))}
          </select>

          <BiomechVectorDiagram spec={variant.diagram} compact />

          {/* Muscle shift deltas */}
          <div className="space-y-1">
            <p className="m-0 text-[10px] font-bold uppercase tracking-wider" style={{ color: TEXT.tertiary }}>
              Énfasis muscular
            </p>
            <div className="flex flex-wrap gap-1">
              {variant.muscleShifts.slice(0, 3).map((m) => (
                <span
                  key={`${variant.id}-${m.muscle}`}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor:
                      m.delta.startsWith("+")
                        ? STATUS.progression.muted
                        : m.delta === "-1"
                          ? SURFACE.l2
                          : GLASS.fillSubtle,
                    color:
                      m.delta.startsWith("+")
                        ? STATUS.progression.text
                        : m.delta === "-1"
                          ? TEXT.tertiary
                          : TEXT.secondary,
                  }}
                >
                  <span>{m.delta === "+2" ? "↑↑" : m.delta === "+1" ? "↑" : m.delta === "-1" ? "↓" : "•"}</span>
                  <span className="truncate">{m.muscle}</span>
                </span>
              ))}
            </div>
          </div>

          {/* Joint stress */}
          <div className="space-y-1">
            <p className="m-0 text-[10px] font-bold uppercase tracking-wider" style={{ color: TEXT.tertiary }}>
              Estrés articular
            </p>
            {variant.jointStress.slice(0, 2).map((js) => {
              const tone = stressColor(js.level);
              return (
                <div key={js.joint} className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="truncate" style={{ color: TEXT.secondary }}>
                    {js.joint}
                  </span>
                  <span
                    className="shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold"
                    style={{ backgroundColor: tone.bg, color: tone.text }}
                  >
                    {tone.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Top cue */}
          <p className="m-0 text-[11px] leading-snug" style={{ color: TEXT.secondary }}>
            • {variant.cues[0]}
          </p>
        </div>
      ))}
    </div>
  );
}
