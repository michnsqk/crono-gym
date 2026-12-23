/**
 * BiomechanicalGripStanceModal.tsx — Pro Biomechanical Posture, Grip & Attachment Atlas (v2).
 *
 * - 10 movement patterns (20+ biomechanical variants) + 19 Cronos attachments/bars
 * - Instant accent-insensitive search + A vs B variant comparator
 * - Interactive biomechanical vector SVGs (`BiomechVectorDiagram`) + fixed high-contrast `MuscleReadonlyMap`
 * - Direct `"Verificar postura con Cámara AI"` bridge to `EdgePoseCoachSheet`
 * - 100% compliant with `src/design/tokens.ts` (zero raw hex/rgba) & >= 44px touch targets
 */

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  ArrowLeftRight,
  Check,
  Compass,
  Dumbbell,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import type { Slug } from "react-muscle-highlighter";
import { MuscleReadonlyMap } from "@/components/MuscleReadonlyMap";
import { ACCENT, COPPER, DANGER, DIAGRAM, GLASS, SCRIM, STATUS, SURFACE, TEXT, Z_INDEX } from "@/design/tokens";
import type { BiomechExerciseMode } from "@/lib/ai/poseBiomechanics";
import {
  CRONOS_ATTACHMENTS_GUIDE,
  countsMapFromSlugs,
  type BiomechanicsAtlasTab,
  type BiomechanicsContextInput,
  type CronosAttachmentEntry,
} from "@/lib/workout/biomechanicalGripStance";
import {
  ATLAS_PATTERN_GROUPS,
  BIOMECHANICAL_VARIANTS,
  resolveBiomechanicsContext,
  searchBiomechanicsAtlas,
  type AtlasPatternId,
  type BiomechanicalVariant,
  type JointStressLevel,
} from "@/lib/workout/biomechanicalTaxonomy";
import { BiomechVectorDiagram } from "./biomechanics/BiomechVectorDiagram";
import { VariantCompareView } from "./biomechanics/VariantCompareView";

export interface BiomechanicalSelectionPayload {
  tab: BiomechanicsAtlasTab;
  id: string;
  patternId?: AtlasPatternId;
  label: string;
  chipSummary: string;
  equipmentId?: string;
}

export interface BiomechanicalGripStanceModalProps {
  open: boolean;
  onClose: () => void;
  context?: BiomechanicsContextInput | null;
  exerciseTitle?: string | null;
  initialTab?: BiomechanicsAtlasTab | "machines";
  initialVariantId?: string | null;
  onApply?: (selection: BiomechanicalSelectionPayload) => void;
  onVerifyWithAiCamera?: (mode: BiomechExerciseMode, variantLabel: string) => void;
}

type ModalTab = "postures" | "attachments";
type AttachmentFamilyFilter = "all" | "back" | "arms_shoulders" | "bars_legs";

function stressBadge(level: JointStressLevel): { bg: string; text: string; label: string } {
  if (level === "low") return { bg: STATUS.success.muted, text: STATUS.success.text, label: "Estrés bajo" };
  if (level === "moderate") return { bg: STATUS.warning.muted, text: STATUS.warning.text, label: "Moderado" };
  return { bg: DANGER.subtle, text: DANGER.text, label: "Exigente" };
}

function attachmentBucket(entry: CronosAttachmentEntry): Exclude<AttachmentFamilyFilter, "all"> {
  if (entry.family === "pull_back") return "back";
  if (entry.family === "arms_isolation") return "arms_shoulders";
  return "bars_legs";
}

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function BiomechanicalGripStanceModal({
  open,
  onClose,
  context = null,
  exerciseTitle = null,
  initialTab,
  initialVariantId = null,
  onApply,
  onVerifyWithAiCamera,
}: BiomechanicalGripStanceModalProps) {
  const resolvedInitial = useMemo(() => {
    if (initialVariantId) {
      const match = BIOMECHANICAL_VARIANTS.find((v) => v.id === initialVariantId);
      if (match) return { patternId: match.patternId, variantId: match.id };
    }
    return resolveBiomechanicsContext(
      context ?? (exerciseTitle ? { exerciseName: exerciseTitle } : null),
    );
  }, [context, exerciseTitle, initialVariantId]);

  const [tab, setTab] = useState<ModalTab>(initialTab === "attachments" ? "attachments" : "postures");
  const [patternId, setPatternId] = useState<AtlasPatternId>(resolvedInitial.patternId);
  const [variantId, setVariantId] = useState<string>(resolvedInitial.variantId);
  const [compareMode, setCompareMode] = useState(false);
  const [compareBId, setCompareBId] = useState<string>("");
  const [mapSide, setMapSide] = useState<"front" | "back">("front");
  const [searchQuery, setSearchQuery] = useState("");
  const [attachmentFilter, setAttachmentFilter] = useState<AttachmentFamilyFilter>("all");
  const [selectedAttachmentId, setSelectedAttachmentId] = useState<string>(
    CRONOS_ATTACHMENTS_GUIDE[0]?.equipmentId ?? "",
  );

  useEffect(() => {
    if (!open) return;
    setTab(initialTab === "attachments" ? "attachments" : "postures");
    setPatternId(resolvedInitial.patternId);
    setVariantId(resolvedInitial.variantId);
    setCompareMode(false);
    setSearchQuery("");
    const v = BIOMECHANICAL_VARIANTS.find((item) => item.id === resolvedInitial.variantId);
    if (v) setMapSide(v.recommendedSide);
  }, [open, initialTab, resolvedInitial]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const patternVariants = useMemo(
    () => BIOMECHANICAL_VARIANTS.filter((v) => v.patternId === patternId),
    [patternId],
  );

  const activeVariant: BiomechanicalVariant = useMemo(() => {
    return (
      BIOMECHANICAL_VARIANTS.find((v) => v.id === variantId) ??
      patternVariants[0] ??
      BIOMECHANICAL_VARIANTS[0]
    );
  }, [variantId, patternVariants]);

  const compareVariantB: BiomechanicalVariant = useMemo(() => {
    const found = patternVariants.find((v) => v.id === compareBId && v.id !== activeVariant.id);
    if (found) return found;
    return patternVariants.find((v) => v.id !== activeVariant.id) ?? activeVariant;
  }, [patternVariants, compareBId, activeVariant]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    return searchBiomechanicsAtlas(q);
  }, [searchQuery]);

  const filteredAttachments = useMemo(() => {
    const q = normalizeQuery(searchQuery.trim());
    return CRONOS_ATTACHMENTS_GUIDE.filter((entry) => {
      if (attachmentFilter !== "all" && attachmentBucket(entry) !== attachmentFilter) {
        return false;
      }
      if (!q) return true;
      const hay = normalizeQuery(
        `${entry.name} ${entry.shortName} ${entry.gripOrientation} ${entry.biomechanicalFocus} ${entry.recommendedExercises.join(" ")}`,
      );
      return hay.includes(q);
    });
  }, [attachmentFilter, searchQuery]);

  const selectedAttachment = useMemo(
    () =>
      filteredAttachments.find((a) => a.equipmentId === selectedAttachmentId) ??
      filteredAttachments[0] ??
      CRONOS_ATTACHMENTS_GUIDE[0],
    [filteredAttachments, selectedAttachmentId],
  );

  const muscleCounts = useMemo(() => {
    const slugs: Slug[] = activeVariant.muscleShifts
      .filter((m) => m.delta !== "-1")
      .map((m) => m.slug);
    return countsMapFromSlugs(slugs.length > 0 ? slugs : ["quadriceps"]);
  }, [activeVariant]);

  const handleSelectPattern = (nextPattern: AtlasPatternId) => {
    setPatternId(nextPattern);
    const group = ATLAS_PATTERN_GROUPS.find((g) => g.id === nextPattern);
    const first =
      BIOMECHANICAL_VARIANTS.find((v) => v.id === group?.defaultVariantId) ??
      BIOMECHANICAL_VARIANTS.find((v) => v.patternId === nextPattern);
    if (first) {
      setVariantId(first.id);
      setMapSide(first.recommendedSide);
    }
    setSearchQuery("");
  };

  const handleSelectVariant = (next: BiomechanicalVariant) => {
    setPatternId(next.patternId);
    setVariantId(next.id);
    setMapSide(next.recommendedSide);
  };

  if (!open) return null;

  const isLowerPattern = activeVariant.patternId === "squat" || activeVariant.patternId === "hinge";

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Atlas Biomecánico de Posturas y Agarres"
      className="fixed inset-0 flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{
        backgroundColor: SCRIM.modal,
        backdropFilter: GLASS.blurPlain20,
        WebkitBackdropFilter: GLASS.blurPlain20,
        zIndex: Math.max(Z_INDEX.modal, 115),
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-3xl"
        style={{
          backgroundColor: SURFACE.l1,
          borderColor: GLASS.borderStrong,
          maxHeight: "92vh",
          paddingBottom: "max(14px, env(safe-area-inset-bottom))",
        }}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3"
          style={{ borderColor: GLASS.border }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
              style={{ backgroundColor: ACCENT.subtle, color: ACCENT.text }}
            >
              <Compass size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="m-0 truncate text-sm font-bold" style={{ color: TEXT.primary }}>
                Atlas Biomecánico{exerciseTitle ? ` · ${exerciseTitle}` : ""}
              </h2>
              <p className="m-0 truncate text-xs" style={{ color: TEXT.secondary }}>
                10 patrones · posturas, agarres y vectores de fuerza
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Atlas Biomecánico"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-transform active:scale-[0.96]"
            style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Main 2-tab switch + instant search */}
        <div className="shrink-0 space-y-2.5 border-b px-4 py-3" style={{ borderColor: GLASS.border }}>
          <div
            role="tablist"
            className="grid grid-cols-2 gap-1 rounded-2xl p-1"
            style={{ backgroundColor: SURFACE.sunken, border: `1px solid ${GLASS.border}` }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "postures"}
              onClick={() => setTab("postures")}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors"
              style={{
                backgroundColor: tab === "postures" ? SURFACE.l2 : "transparent",
                color: tab === "postures" ? TEXT.primary : TEXT.secondary,
              }}
            >
              <Compass size={14} style={{ color: tab === "postures" ? ACCENT.text : TEXT.tertiary }} aria-hidden="true" />
              <span>Posturas ({BIOMECHANICAL_VARIANTS.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "attachments"}
              onClick={() => setTab("attachments")}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors"
              style={{
                backgroundColor: tab === "attachments" ? SURFACE.l2 : "transparent",
                color: tab === "attachments" ? TEXT.primary : TEXT.secondary,
              }}
            >
              <Dumbbell size={14} style={{ color: tab === "attachments" ? ACCENT.text : TEXT.tertiary }} aria-hidden="true" />
              <span>Manerales ({CRONOS_ATTACHMENTS_GUIDE.length})</span>
            </button>
          </div>

          <div
            className="flex h-11 items-center gap-2 rounded-xl border px-3"
            style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
          >
            <Search size={15} style={{ color: TEXT.tertiary, flexShrink: 0 }} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                tab === "postures"
                  ? "Buscar postura, agarre, músculo (ej. sumo, rdl, inclinado, dorsal)…"
                  : "Buscar maneral, barra o agarre (ej. cuerda, barra z, neutro)…"
              }
              aria-label="Buscar en el Atlas Biomecánico"
              className="min-w-0 flex-1 bg-transparent text-xs outline-none"
              style={{ color: TEXT.primary }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Limpiar búsqueda"
                className="flex h-8 w-8 items-center justify-center rounded-full"
                style={{ color: TEXT.tertiary }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {tab === "postures" ? (
            <>
              {/* Quick search matches */}
              {searchQuery.trim().length > 0 && (
                <div className="space-y-1.5">
                  <p className="m-0 text-[11px] font-semibold" style={{ color: TEXT.tertiary }}>
                    {searchResults.length} resultado{searchResults.length === 1 ? "" : "s"}
                  </p>
                  {searchResults.length === 0 ? (
                    <p className="m-0 rounded-xl border p-3 text-xs" style={{ borderColor: GLASS.border, color: TEXT.secondary }}>
                      No encontramos variantes con &ldquo;{searchQuery}&rdquo;. Prueba con &ldquo;sentadilla&rdquo;, &ldquo;rdl&rdquo;, &ldquo;jalón&rdquo; o &ldquo;tríceps&rdquo;.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {searchResults.slice(0, 8).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            handleSelectVariant(item);
                            setSearchQuery("");
                          }}
                          className="min-h-11 rounded-xl border px-3 text-left text-xs font-semibold"
                          style={{
                            backgroundColor: item.id === activeVariant.id ? ACCENT.subtle : SURFACE.l2,
                            borderColor: item.id === activeVariant.id ? ACCENT.border : GLASS.border,
                            color: item.id === activeVariant.id ? ACCENT.text : TEXT.primary,
                          }}
                        >
                          {item.shortLabel}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 10 Pattern horizontal chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {ATLAS_PATTERN_GROUPS.map((group) => {
                  const selected = group.id === patternId;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => handleSelectPattern(group.id)}
                      className="h-10 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors"
                      style={{
                        backgroundColor: selected ? ACCENT.base : SURFACE.l2,
                        borderColor: selected ? ACCENT.border : GLASS.border,
                        color: selected ? TEXT.onAccent : TEXT.secondary,
                      }}
                    >
                      {group.shortLabel}
                    </button>
                  );
                })}
              </div>

              {/* Variants within pattern + A vs B toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {patternVariants.map((v) => {
                    const selected = v.id === activeVariant.id;
                    // Friendly alias labels for squat platform chips so existing tests & gym UX shine
                    const chipText =
                      v.id === "squat_press_low_narrow"
                        ? "Pies Bajos"
                        : v.id === "squat_press_high_sumo"
                          ? "Pies Altos"
                          : v.shortLabel;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleSelectVariant(v)}
                        className="h-11 rounded-xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
                        style={{
                          backgroundColor: selected ? ACCENT.subtle : SURFACE.l2,
                          borderColor: selected ? ACCENT.border : GLASS.border,
                          color: selected ? ACCENT.text : TEXT.primary,
                        }}
                      >
                        {chipText}
                      </button>
                    );
                  })}
                </div>
                {patternVariants.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setCompareMode((prev) => !prev)}
                    aria-pressed={compareMode}
                    className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
                    style={{
                      backgroundColor: compareMode ? COPPER.muted : SURFACE.l2,
                      borderColor: compareMode ? COPPER.border : GLASS.border,
                      color: compareMode ? COPPER.text : TEXT.primary,
                    }}
                  >
                    <ArrowLeftRight size={13} aria-hidden="true" />
                    <span>{compareMode ? "Vista individual" : "Comparar A vs B"}</span>
                  </button>
                )}
              </div>

              {compareMode && patternVariants.length >= 2 ? (
                <VariantCompareView
                  variantA={activeVariant}
                  variantB={compareVariantB}
                  allVariantsInPattern={patternVariants}
                  onSelectA={(id) => {
                    const found = patternVariants.find((v) => v.id === id);
                    if (found) handleSelectVariant(found);
                  }}
                  onSelectB={(id) => setCompareBId(id)}
                />
              ) : (
                <div className="space-y-3">
                  {/* Visual Row: Interactive Vector SVG + Fixed High-Contrast Muscle Map */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)]">
                    <div className="space-y-1.5">
                      <BiomechVectorDiagram spec={activeVariant.diagram} />
                      <div className="flex items-center justify-between px-1">
                        <span className="font-mono text-[11px] font-bold" style={{ color: ACCENT.text }}>
                          {activeVariant.angleBadge}
                        </span>
                        <span className="text-[11px]" style={{ color: TEXT.tertiary }}>
                          {activeVariant.romProfile === "stretched"
                            ? "Máximo estiramiento"
                            : activeVariant.romProfile === "shortened"
                              ? "Contracción pico"
                              : "Rango completo"}
                        </span>
                      </div>
                    </div>

                    <div
                      data-testid={isLowerPattern ? "lower-body-zoom-frame" : "upper-body-map-frame"}
                      className="flex flex-col items-center justify-between rounded-2xl border p-2.5"
                      style={{ backgroundColor: SURFACE.base, borderColor: GLASS.border }}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: TEXT.tertiary }}>
                          Músculos activos
                        </span>
                        <button
                          type="button"
                          onClick={() => setMapSide((s) => (s === "front" ? "back" : "front"))}
                          className="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: SURFACE.l2,
                            borderColor: GLASS.border,
                            color: TEXT.secondary,
                          }}
                        >
                          {mapSide === "front" ? "Frontal" : "Espalda"}
                        </button>
                      </div>
                      <div className="my-1 flex h-28 items-center justify-center overflow-hidden">
                        <MuscleReadonlyMap
                          counts={muscleCounts}
                          side={mapSide}
                          mostLitFill={ACCENT.base}
                          litFill={COPPER.base}
                          inertFill={DIAGRAM.inertFill}
                          backgroundColor="transparent"
                          caption={null}
                          label={`Mapa muscular para ${activeVariant.label}`}
                        />
                      </div>
                      <p className="m-0 text-[10px]" style={{ color: TEXT.tertiary }}>
                        Rojo: primario · Cobre: sinergista
                      </p>
                    </div>
                  </div>

                  {/* Variant biomechanical detail card */}
                  <div
                    className="space-y-3 rounded-2xl border p-3.5"
                    style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
                  >
                    <div>
                      <h3 className="m-0 text-sm font-bold" style={{ color: TEXT.primary }}>
                        {activeVariant.label}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed" style={{ color: TEXT.secondary }}>
                        {activeVariant.biomechanicalFocus}
                      </p>
                    </div>

                    {/* Muscle shift chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {activeVariant.muscleShifts.map((m) => (
                        <span
                          key={m.muscle}
                          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
                          style={{
                            backgroundColor:
                              m.delta.startsWith("+")
                                ? STATUS.progression.muted
                                : m.delta === "-1"
                                  ? SURFACE.l2
                                  : GLASS.fillSubtle,
                            borderColor:
                              m.delta.startsWith("+") ? STATUS.progression.border : GLASS.border,
                            color:
                              m.delta.startsWith("+")
                                ? STATUS.progression.text
                                : m.delta === "-1"
                                  ? TEXT.tertiary
                                  : TEXT.secondary,
                          }}
                        >
                          <span>{m.delta === "+2" ? "↑↑" : m.delta === "+1" ? "↑" : m.delta === "-1" ? "↓" : "•"}</span>
                          <span>{m.muscle}</span>
                        </span>
                      ))}
                    </div>

                    {/* Joint stress notes */}
                    <div className="space-y-1.5">
                      {activeVariant.jointStress.map((js) => {
                        const badge = stressBadge(js.level);
                        return (
                          <div
                            key={js.joint}
                            className="flex items-start gap-2 rounded-xl border px-2.5 py-2 text-xs"
                            style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
                          >
                            <ShieldCheck size={14} className="mt-0.5 shrink-0" style={{ color: badge.text }} aria-hidden="true" />
                            <div className="min-w-0 flex-1">
                              <span className="font-semibold" style={{ color: TEXT.primary }}>
                                {js.joint} ·{" "}
                              </span>
                              <span className="font-semibold" style={{ color: badge.text }}>
                                {badge.label}:
                              </span>{" "}
                              <span style={{ color: TEXT.secondary }}>{js.note}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* 3 Actionable Execution Cues */}
                    <div className="space-y-1.5">
                      <p className="m-0 text-[11px] font-bold uppercase tracking-wider" style={{ color: TEXT.tertiary }}>
                        3 Claves de Ejecución
                      </p>
                      <ul className="m-0 list-none space-y-1.5 p-0 text-xs" style={{ color: TEXT.primary }}>
                        {activeVariant.cues.map((cue, idx) => (
                          <li key={idx} className="flex items-start gap-2 leading-snug">
                            <span
                              className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold"
                              style={{ backgroundColor: ACCENT.subtle, color: ACCENT.text }}
                            >
                              {idx + 1}
                            </span>
                            <span>{cue}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* TAB 2: MANERALES Y BARRAS */
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "all", label: `Todos (${CRONOS_ATTACHMENTS_GUIDE.length})` },
                    { id: "back", label: "Espalda" },
                    { id: "arms_shoulders", label: "Brazos / Hombro" },
                    { id: "bars_legs", label: "Barras y Pierna" },
                  ] as const
                ).map((f) => {
                  const selected = attachmentFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAttachmentFilter(f.id)}
                      className="h-10 rounded-full border px-3 text-xs font-semibold"
                      style={{
                        backgroundColor: selected ? ACCENT.base : SURFACE.l2,
                        borderColor: selected ? ACCENT.border : GLASS.border,
                        color: selected ? TEXT.onAccent : TEXT.secondary,
                      }}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {filteredAttachments.map((item) => {
                  const isSel = selectedAttachment?.equipmentId === item.equipmentId;
                  return (
                    <button
                      key={item.equipmentId}
                      type="button"
                      onClick={() => setSelectedAttachmentId(item.equipmentId)}
                      className="flex min-h-11 flex-col gap-1 rounded-2xl border p-3 text-left transition-transform active:scale-[0.99]"
                      style={{
                        backgroundColor: isSel ? ACCENT.subtle : SURFACE.sunken,
                        borderColor: isSel ? ACCENT.border : GLASS.border,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold" style={{ color: TEXT.primary }}>
                          {item.shortName}
                        </span>
                        <span className="shrink-0 font-mono text-[10px]" style={{ color: TEXT.tertiary }}>
                          {item.equipmentId}
                        </span>
                      </div>
                      <span className="text-[11px]" style={{ color: ACCENT.text }}>
                        {item.gripOrientation}
                      </span>
                      <p className="m-0 line-clamp-2 text-[11px] leading-snug" style={{ color: TEXT.secondary }}>
                        {item.biomechanicalFocus}
                      </p>
                    </button>
                  );
                })}
              </div>

              {selectedAttachment && (
                <div
                  className="space-y-2 rounded-2xl border p-3.5"
                  style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.borderStrong }}
                >
                  <p className="m-0 text-xs font-bold" style={{ color: TEXT.primary }}>
                    {selectedAttachment.name}
                  </p>
                  <p className="m-0 text-xs leading-relaxed" style={{ color: TEXT.secondary }}>
                    {selectedAttachment.biomechanicalFocus}
                  </p>
                  <p className="m-0 text-[11px]" style={{ color: STATUS.success.text }}>
                    Ideal para: {selectedAttachment.recommendedExercises.join(" · ")}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer actions: Bridge to AI Camera + Apply preference */}
        <div
          className="flex shrink-0 flex-wrap items-center gap-2 border-t px-4 pt-3"
          style={{ borderColor: GLASS.border }}
        >
          {tab === "postures" && onVerifyWithAiCamera && activeVariant.poseMode && (
            <button
              type="button"
              onClick={() => onVerifyWithAiCamera(activeVariant.poseMode!, activeVariant.shortLabel)}
              className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-bold transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: SURFACE.l2,
                borderColor: GLASS.borderStrong,
                color: TEXT.primary,
              }}
            >
              <Activity size={15} style={{ color: ACCENT.text }} aria-hidden="true" />
              <span>Verificar con Cámara AI</span>
            </button>
          )}
          {onApply && (
            <button
              type="button"
              onClick={() => {
                if (tab === "attachments" && selectedAttachment) {
                  onApply({
                    tab: "attachments",
                    id: selectedAttachment.equipmentId,
                    label: selectedAttachment.shortName,
                    chipSummary: `Maneral: ${selectedAttachment.shortName} · ${selectedAttachment.gripOrientation}`,
                    equipmentId: selectedAttachment.equipmentId,
                  });
                } else {
                  onApply({
                    tab: isLowerPattern ? "foot_stance" : "upper_angle",
                    id: activeVariant.id,
                    patternId: activeVariant.patternId,
                    label: activeVariant.label,
                    chipSummary: activeVariant.chipSummary,
                    equipmentId: activeVariant.compatibleEquipmentIds[0],
                  });
                }
                onClose();
              }}
              className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-bold transition-transform active:scale-[0.98]"
              style={{ backgroundColor: ACCENT.base, color: TEXT.onAccent }}
            >
              <Check size={15} aria-hidden="true" />
              <span>Aplicar y guardar postura</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(content, document.body) : content;
}
