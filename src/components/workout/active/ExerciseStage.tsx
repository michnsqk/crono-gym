import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  Bell,
  ChevronDown,
  ChevronRight,
  Compass,
  Disc,
  Dumbbell,
  FileText,
  Info,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pin,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Video,
  X,
  Zap,
} from "lucide-react";
import type { EquipmentEntry } from "@/data/equipmentCatalog";
import { ACCENT, GLASS, SCRIM, SURFACE, TEXT, TYPE, Z_INDEX } from "@/design/tokens";
import { SET_LOGGER_LABELS } from "@/lib/i18n";
import { resolveMedia } from "@/lib/media/mediaResolver";
import { useMediaSrc } from "@/lib/media/useMediaSrc";
import { cleanEquipmentLabel, type ExerciseRankResult } from "@/lib/workout/cronosSmartEngine";
import type { Exercise } from "@/types/supabase";
import { getExerciseDisplayName } from "@/utils/exerciseTranslation";

function cleanExerciseName(name: string): string {
  return name.replace(/\s*[•·-]\s*\d{3,5}$/, "");
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export interface ExerciseStageProps {
  exercise: Exercise;
  completedSets: number;
  totalSets: number;
  lastSessionShort: string | null;
  equipment: EquipmentEntry | null;
  locationLabel: string;
  guidesOpen: boolean;
  onToggleGuides: () => void;
  onDemo?: () => void;
  onAdvance?: () => void;
  onChangeExercise: () => void;
  onAdjustEquipment: () => void;
  rank: ExerciseRankResult;
  onOpenRank: () => void;
  restSeconds: number;
  onAdjustRest: () => void;
  onAddWarmup: () => void;
  prBadge?: { e1rmKg: number; weightKg: number; reps: number } | null;
  onOpenBiomechanics?: () => void;
  biomechanicsNote?: string | null;
  onOpenPlates?: () => void;
  onRequestSpot?: () => void;
  onReportMachine?: () => void;
  onOpenEdgePose?: () => void;
  onAddApproximationWarmups?: () => void;
  onOpenPrRecorder?: () => void;
  compactGif?: boolean;
  onToggleCompactGif?: () => void;
  cues?: readonly string[];
  stationNote?: string;
  onChangeStationNote?: (next: string) => void;
  stationNoteSyncState?: "idle" | "saving" | "saved" | "offline";
}

export function ExerciseStage({
  exercise,
  completedSets,
  totalSets,
  lastSessionShort,
  equipment,
  locationLabel,
  guidesOpen,
  onToggleGuides,
  onDemo,
  onAdvance,
  onChangeExercise,
  onAdjustEquipment,
  rank,
  onOpenRank,
  restSeconds,
  onAdjustRest,
  onAddWarmup,
  prBadge,
  onOpenBiomechanics,
  biomechanicsNote,
  onOpenPlates,
  onRequestSpot,
  onReportMachine,
  onOpenEdgePose,
  onAddApproximationWarmups,
  onOpenPrRecorder,
  compactGif = false,
  onToggleCompactGif,
  cues,
  stationNote = "",
  onChangeStationNote,
  stationNoteSyncState = "idle",
}: ExerciseStageProps) {
  const [toolsSheetOpen, setToolsSheetOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const media = resolveMedia("exercise-gif", exercise.id, exercise.gif_url);
  const { src, failed, onLoad, onError } = useMediaSrc(media);
  const cleanLocation = cleanEquipmentLabel(locationLabel);
  const displayName = cleanExerciseName(getExerciseDisplayName(exercise));
  const topCues = (cues ?? exercise.instructions ?? []).filter(Boolean).slice(0, 3);

  useEffect(() => {
    if (!toolsSheetOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setToolsSheetOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toolsSheetOpen]);

  return (
    <section
      className="mx-auto flex w-full min-w-0 max-w-md flex-col items-center gap-2 overflow-hidden px-4"
    >
      {compactGif ? (
        <div
          className="flex w-full min-w-0 max-w-full items-center gap-3 overflow-hidden rounded-2xl border px-3 py-2"
          style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
        >
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl"
            style={{ backgroundColor: SURFACE.base }}
          >
            {media.url && !failed ? (
              <img
                src={src}
                alt={`Demo de ${displayName}`}
                onLoad={onLoad}
                onError={onError}
                className="h-12 w-12 object-contain"
                style={{ filter: "invert(1) hue-rotate(180deg) contrast(125%) brightness(110%)" }}
              />
            ) : (
              <Dumbbell size={18} style={{ color: TEXT.tertiary }} aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-white">{displayName}</p>
            {equipment && (
              <button
                type="button"
                onClick={onAdjustEquipment}
                className="flex max-w-full items-center gap-1 truncate text-left text-xs"
                style={{ color: TEXT.secondary }}
              >
                <Dumbbell size={11} style={{ color: ACCENT.base, flexShrink: 0 }} aria-hidden="true" />
                <span className="truncate">{cleanLocation}</span>
              </button>
            )}
          </div>
          {onToggleCompactGif && (
            <button
              type="button"
              onClick={onToggleCompactGif}
              aria-label="Expandir animación del ejercicio"
              title="Expandir animación"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform active:scale-[0.98]"
              style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
            >
              <Maximize2 size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      ) : (
        <div
          className="relative flex w-full min-w-0 max-w-full items-center justify-center overflow-hidden"
          style={{ height: 150 }}
        >
          {onToggleCompactGif && (
            <button
              type="button"
              onClick={onToggleCompactGif}
              aria-label="Compactar animación para ver más series"
              title="Compactar animación"
              className="absolute right-0 top-1 z-10 flex h-11 w-11 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: SURFACE.l2,
                borderColor: GLASS.border,
                color: TEXT.primary,
              }}
            >
              <Minimize2 size={16} aria-hidden="true" />
            </button>
          )}
          {media.url && !failed ? (
            <img
              src={src}
              alt={`Demo de ${displayName}`}
              onLoad={onLoad}
              onError={onError}
              style={{
                maxWidth: "220px",
                height: "150px",
                objectFit: "contain",
                background: "transparent",
                filter: "invert(1) hue-rotate(180deg) contrast(125%) brightness(110%)",
                imageRendering: "-webkit-optimize-contrast",
              }}
              width={640}
              height={360}
            />
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                height: "100%",
                gap: 8,
                color: TEXT.tertiary,
                fontSize: TYPE.caption.size,
              }}
            >
              <Dumbbell size={32} strokeWidth={1.5} aria-hidden="true" />
              Sin demo disponible
            </div>
          )}

          {equipment && (
            <button
              type="button"
              onClick={onAdjustEquipment}
              aria-label={SET_LOGGER_LABELS.machineAriaLabel(cleanLocation)}
              className="absolute bottom-1 left-1/2 flex max-w-[calc(100%-8px)] -translate-x-1/2 items-center gap-2 rounded-full border px-3.5 py-1.5 text-left shadow-lg backdrop-blur-md transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: SURFACE.l2,
                borderColor: GLASS.borderStrong,
              }}
            >
              <Dumbbell
                size={14}
                strokeWidth={2}
                aria-hidden="true"
                style={{ color: ACCENT.base, flexShrink: 0 }}
              />
              <span className="min-w-0 truncate text-xs font-semibold" style={{ color: TEXT.primary }}>
                {cleanLocation}
              </span>
              <span className="flex shrink-0 items-center gap-0.5 text-xs font-semibold" style={{ color: TEXT.secondary }}>
                Ver foto
                <ChevronRight size={12} strokeWidth={2.5} aria-hidden="true" />
              </span>
            </button>
          )}
        </div>
      )}

      <div className="flex w-full min-w-0 items-center justify-between gap-2.5 px-1">
        <h2
          className="min-w-0 flex-1 text-left text-lg font-bold leading-snug tracking-tight text-white"
          style={{ margin: 0, overflowWrap: "break-word" }}
        >
          {displayName}
        </h2>
        <button
          type="button"
          onClick={onOpenRank}
          aria-label={`Rango del ejercicio: ${rank.currentRank.tier}`}
          title={`${rank.currentRank.tier} · siguiente ${rank.nextRank.tier}`}
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md"
          style={{
            borderColor: rank.currentRank.colorHex,
            backgroundColor: GLASS.fillSubtle,
            color: rank.currentRank.colorHex,
          }}
        >
          <Shield size={12} strokeWidth={2} aria-hidden="true" />
          {rank.currentRank.tier}
        </button>
      </div>
      {lastSessionShort && (
        <p
          className="w-full px-1 text-left"
          style={{
            margin: 0,
            fontSize: TYPE.caption.size,
            fontFamily: TYPE.mono.font,
            fontVariantNumeric: "tabular-nums",
            color: TEXT.tertiary,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            maxWidth: "100%",
          }}
        >
          {lastSessionShort}
        </p>
      )}
      {prBadge && (
        <div className="w-full px-1">
          <div
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
            style={{
              background: ACCENT.subtle,
              color: ACCENT.text,
              border: `1px solid ${ACCENT.border}`,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <Award size={13} strokeWidth={2} aria-hidden="true" />
            <span>Nuevo PR · {prBadge.e1rmKg} kg e1RM</span>
          </div>
        </div>
      )}
      {(topCues.length > 0 || onChangeStationNote || biomechanicsNote) && (
        <div className="w-full min-w-0">
          <button
            type="button"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((prev) => !prev)}
            className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl px-2 text-left text-xs font-medium transition-transform active:scale-[0.98]"
            style={{ color: TEXT.secondary }}
          >
            <span className="min-w-0 truncate">
              Instrucciones y ajuste{stationNote.trim() ? ` · ${stationNote.trim()}` : ""}
            </span>
            <ChevronDown
              size={15}
              className={`shrink-0 transition-transform ${detailsOpen ? "rotate-180" : "rotate-0"}`}
              aria-hidden="true"
            />
          </button>

          {detailsOpen && (
            <div className="mt-1.5 space-y-2.5 px-1 pb-1">
              {topCues.length > 0 && (
                <ul className="w-full space-y-1 text-left text-xs" style={{ color: TEXT.secondary }}>
                  {topCues.map((cue, idx) => (
                    <li key={idx} className="whitespace-normal leading-snug">
                      • {cue}
                    </li>
                  ))}
                </ul>
              )}
              {onChangeStationNote && (
                <div
                  className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl border px-3"
                  style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
                >
                  <Pin size={13} className="shrink-0" style={{ color: ACCENT.text }} aria-hidden="true" />
                  <input
                    type="text"
                    value={stationNote}
                    onChange={(e) => onChangeStationNote(e.target.value)}
                    placeholder="Ajuste fijo (ej. Asiento en 4, agarre neutro)"
                    aria-label="Ajuste físico de la estación"
                    className="min-w-0 flex-1 bg-transparent text-xs outline-none"
                    style={{ color: TEXT.primary }}
                  />
                  {stationNoteSyncState !== "idle" && (
                    <span className="shrink-0 text-xs font-medium" style={{ color: TEXT.tertiary }}>
                      {stationNoteSyncState === "saving"
                        ? "Guardando…"
                        : stationNoteSyncState === "offline"
                          ? "Local"
                          : "Fijado"}
                    </span>
                  )}
                </div>
              )}
              {biomechanicsNote && (
                <button
                  type="button"
                  onClick={onOpenBiomechanics}
                  className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border px-3 text-xs font-semibold"
                  style={{
                    backgroundColor: GLASS.fillSubtle,
                    color: TEXT.primary,
                    borderColor: ACCENT.border,
                  }}
                >
                  <Compass size={12} strokeWidth={2} aria-hidden="true" style={{ color: ACCENT.text }} />
                  <span className="truncate">{biomechanicsNote}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Barra iOS 18 de 3 cápsulas elegantes (h-11): ⟳ 01:30 | Notas | ••• */}
      <div
        role="toolbar"
        aria-label="Acciones del ejercicio"
        className="grid w-full min-w-0 grid-cols-3 gap-2"
      >
        <span className="sr-only">
          {completedSets} / {totalSets} series
        </span>
        <PrimaryDockButton
          label={`Ajustar descanso (${formatClock(restSeconds)})`}
          onClick={onAdjustRest}
          icon={<RefreshCw size={14} strokeWidth={2} aria-hidden="true" />}
        >
          <span className="font-mono tabular-nums">{formatClock(restSeconds)}</span>
        </PrimaryDockButton>
        <PrimaryDockButton
          label="Avance"
          onClick={onAdvance ?? (() => {})}
          icon={<FileText size={14} strokeWidth={2} aria-hidden="true" />}
        >
          Avance
        </PrimaryDockButton>
        <button
          type="button"
          aria-label="Más herramientas"
          aria-expanded={toolsSheetOpen}
          aria-haspopup="dialog"
          onClick={() => setToolsSheetOpen(true)}
          className="flex h-11 min-w-0 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
          style={{
            backgroundColor: SURFACE.l2,
            borderColor: GLASS.border,
            color: TEXT.primary,
          }}
        >
          <MoreHorizontal size={18} aria-hidden="true" />
        </button>
      </div>

      {toolsSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Herramientas del ejercicio"
          className="fixed inset-0 flex items-end justify-center p-4"
          style={{
            zIndex: Z_INDEX.modal,
            backgroundColor: SCRIM.modal,
            backdropFilter: GLASS.blurPlain12,
            WebkitBackdropFilter: GLASS.blurPlain12,
          }}
          onClick={() => setToolsSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 overflow-y-auto rounded-3xl border p-4 shadow-2xl"
            style={{
              backgroundColor: SURFACE.l1,
              borderColor: GLASS.borderStrong,
              maxHeight: "82vh",
              paddingBottom: "max(16px, env(safe-area-inset-bottom))",
            }}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="min-w-0 truncate text-sm font-bold" style={{ color: TEXT.primary }}>
                Herramientas · {displayName}
              </h3>
              <button
                type="button"
                aria-label="Cerrar herramientas"
                onClick={() => setToolsSheetOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
                style={{
                  backgroundColor: SURFACE.l2,
                  borderColor: GLASS.border,
                  color: TEXT.primary,
                }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {onDemo && (
                <SheetActionButton
                  label="Tutorial"
                  ariaLabel="Tutorial"
                  icon={<Play size={15} aria-hidden="true" />}
                  onClick={() => {
                    onDemo();
                    setToolsSheetOpen(false);
                  }}
                />
              )}
              <SheetActionButton
                label="Reemplazar"
                ariaLabel="Reemplazar"
                icon={<ArrowRight size={15} aria-hidden="true" />}
                onClick={() => {
                  onChangeExercise();
                  setToolsSheetOpen(false);
                }}
              />
              <SheetActionButton
                label="+ Calentamiento"
                ariaLabel="+ Calentamiento (W)"
                icon={<Plus size={15} aria-hidden="true" />}
                onClick={() => {
                  onAddWarmup();
                  setToolsSheetOpen(false);
                }}
              />
              {onAddApproximationWarmups && (
                <SheetActionButton
                  label="+ Aproximación W"
                  ariaLabel="Generar series de aproximación"
                  icon={<Zap size={15} aria-hidden="true" />}
                  onClick={() => {
                    onAddApproximationWarmups();
                    setToolsSheetOpen(false);
                  }}
                />
              )}
              {onOpenPlates && (
                <SheetActionButton
                  label="Calculadora de Discos"
                  ariaLabel="Calculadora de discos"
                  icon={<Disc size={15} aria-hidden="true" />}
                  onClick={() => {
                    onOpenPlates();
                    setToolsSheetOpen(false);
                  }}
                />
              )}
              {onOpenPrRecorder && (
                <SheetActionButton
                  label="Grabar Video PR"
                  ariaLabel="Grabar serie para PR"
                  icon={<Video size={15} aria-hidden="true" />}
                  onClick={() => {
                    onOpenPrRecorder();
                    setToolsSheetOpen(false);
                  }}
                />
              )}
              <SheetActionButton
                label="Postura IA"
                ariaLabel="Postura IA"
                icon={<Activity size={15} aria-hidden="true" />}
                onClick={() => {
                  setToolsSheetOpen(false);
                  if (onOpenEdgePose) onOpenEdgePose();
                  else onOpenBiomechanics?.();
                }}
              />
              <SheetActionButton
                label="Guía de Series"
                ariaLabel={SET_LOGGER_LABELS.guideAriaLabel}
                active={guidesOpen}
                icon={<Info size={15} aria-hidden="true" />}
                onClick={() => {
                  onToggleGuides();
                  setToolsSheetOpen(false);
                }}
              />
              {onOpenBiomechanics && (
                <SheetActionButton
                  label="Agarre / Biomecánica"
                  ariaLabel="Postura / Agarre"
                  icon={<Compass size={15} aria-hidden="true" />}
                  onClick={() => {
                    onOpenBiomechanics();
                    setToolsSheetOpen(false);
                  }}
                />
              )}
              {onRequestSpot && (
                <SheetActionButton
                  label="Pedir Spotter"
                  ariaLabel="Pedir Spot o ayuda al coach en piso"
                  icon={<Bell size={15} aria-hidden="true" />}
                  onClick={() => {
                    onRequestSpot();
                    setToolsSheetOpen(false);
                  }}
                />
              )}
              {onReportMachine && (
                <SheetActionButton
                  label="Reportar Falla"
                  ariaLabel="Reportar falla en esta máquina"
                  icon={<AlertTriangle size={15} aria-hidden="true" />}
                  onClick={() => {
                    onReportMachine();
                    setToolsSheetOpen(false);
                  }}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function PrimaryDockButton({
  label,
  icon,
  onClick,
  children,
}: {
  label: string;
  icon: JSX.Element;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      title={label}
      className="flex h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
      style={{
        backgroundColor: SURFACE.l2,
        borderColor: GLASS.border,
        color: TEXT.primary,
      }}
    >
      <span aria-hidden="true" className="flex shrink-0 items-center" style={{ color: TEXT.secondary }}>
        {icon}
      </span>
      <span className="truncate">{children}</span>
    </button>
  );
}

function SheetActionButton({
  label,
  ariaLabel,
  icon,
  active = false,
  onClick,
}: {
  label: string;
  ariaLabel: string;
  icon: JSX.Element;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={active || undefined}
      onClick={onClick}
      className="flex h-11 items-center gap-2 rounded-xl border px-3 text-left text-xs font-semibold transition-transform active:scale-[0.98]"
      style={{
        backgroundColor: active ? ACCENT.subtle : SURFACE.l2,
        borderColor: active ? ACCENT.border : GLASS.border,
        color: TEXT.primary,
      }}
    >
      <span aria-hidden="true" className="flex shrink-0 items-center" style={{ color: ACCENT.text }}>
        {icon}
      </span>
      <span className="truncate">{label}</span>
    </button>
  );
}
