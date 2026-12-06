import type { ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bell,
  ChevronRight,
  Compass,
  Disc,
  Dumbbell,
  Info,
  Maximize2,
  Minimize2,
  Pin,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Target,
} from "lucide-react";
import type { EquipmentEntry } from "@/data/equipmentCatalog";
import { ACCENT, GLASS, SURFACE, TEXT, TYPE } from "@/design/tokens";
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
  compactGif = false,
  onToggleCompactGif,
  cues,
  stationNote = "",
  onChangeStationNote,
  stationNoteSyncState = "idle",
}: ExerciseStageProps) {
  const media = resolveMedia("exercise-gif", exercise.id, exercise.gif_url);
  const { src, failed, onLoad, onError } = useMediaSrc(media);
  const cleanLocation = cleanEquipmentLabel(locationLabel);
  const displayName = cleanExerciseName(getExerciseDisplayName(exercise));
  const topCues = (cues ?? exercise.instructions ?? []).filter(Boolean).slice(0, 3);

  return (
    <section
      className="mx-auto flex w-full max-w-md flex-col items-center gap-2 overflow-x-hidden px-4"
    >
      {compactGif ? (
        <div
          className="flex w-full items-center gap-3 rounded-2xl border px-3 py-2"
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
                className="flex max-w-full items-center gap-1 truncate text-left text-[11px]"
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
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform duration-150 active:scale-[0.98]"
              style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
            >
              <Maximize2 size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      ) : (
        <div
          style={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "100%",
            maxWidth: 280,
            height: 190,
          }}
        >
          {onToggleCompactGif && (
            <button
              type="button"
              onClick={onToggleCompactGif}
              aria-label="Compactar animación para ver más series"
              title="Compactar animación"
              className="absolute right-0 top-1 z-10 flex h-11 w-11 items-center justify-center rounded-full border transition-transform duration-150 active:scale-[0.98]"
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
              alt={`Demo de ${cleanExerciseName(getExerciseDisplayName(exercise))}`}
              onLoad={onLoad}
              onError={onError}
              style={{
                maxWidth: "280px",
                height: "190px",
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
              className="absolute bottom-1 left-1/2 flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-neutral-900/90 px-3.5 py-1.5 text-left shadow-lg backdrop-blur-md"
            >
              <Dumbbell
                size={14}
                strokeWidth={2}
                aria-hidden="true"
                style={{ color: ACCENT.base, flexShrink: 0 }}
              />
              <span className="min-w-0 truncate text-xs font-semibold text-white">
                {cleanLocation}
              </span>
              <span className="flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-neutral-200">
                Ver foto
                <ChevronRight size={12} strokeWidth={2.5} aria-hidden="true" />
              </span>
            </button>
          )}
        </div>
      )}

      <div className="flex w-full items-center justify-between gap-2.5 px-2">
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
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur-md"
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
          className="w-full px-2 text-left"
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
        <div className="w-full px-2">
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
      {!compactGif && topCues.length > 0 && (
        <ul className="w-full space-y-0.5 px-2 text-left text-xs" style={{ color: TEXT.secondary }}>
          {topCues.map((cue, idx) => (
            <li key={idx} className="truncate">
              • {cue}
            </li>
          ))}
        </ul>
      )}
      {onChangeStationNote && (
        <div className="w-full px-2">
          <div
            className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border px-3"
            style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
          >
            <Pin size={13} className="shrink-0" style={{ color: ACCENT.text }} aria-hidden="true" />
            <input
              type="text"
              value={stationNote}
              onChange={(e) => onChangeStationNote(e.target.value)}
              placeholder="Ajuste fijo (ej. Asiento en 4, agarre neutro)"
              aria-label="Ajuste físico de la estación"
              className="min-w-0 flex-1 bg-transparent text-xs text-white outline-none placeholder:text-neutral-500"
            />
            {stationNoteSyncState !== "idle" && (
              <span className="shrink-0 text-[10px] font-medium" style={{ color: TEXT.tertiary }}>
                {stationNoteSyncState === "saving"
                  ? "Guardando…"
                  : stationNoteSyncState === "offline"
                    ? "Local"
                    : "Fijado"}
              </span>
            )}
          </div>
        </div>
      )}
      {biomechanicsNote && (
        <div className="w-full px-2">
          <button
            type="button"
            onClick={onOpenBiomechanics}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: GLASS.fillSubtle,
              color: TEXT.primary,
              border: `1px solid ${ACCENT.border}`,
            }}
          >
            <Compass size={12} strokeWidth={2} aria-hidden="true" style={{ color: ACCENT.text }} />
            <span>{biomechanicsNote}</span>
          </button>
        </div>
      )}

      {/* Unified Apple HIG dock: primary 3-up row (Tutorial | Notas | Reemplazar) + wrapped secondary pills, zero scrollbar */}
      <div
        className="flex w-full flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/10 p-1.5"
        style={{ backgroundColor: "rgb(28, 28, 30)" }}
      >
        <span className="sr-only">
          {completedSets} / {totalSets} series
        </span>
        <PrimaryDockButton
          label="Demo"
          onClick={onDemo ?? (() => {})}
          icon={<Play size={14} strokeWidth={2} aria-hidden="true" />}
        >
          Tutorial
        </PrimaryDockButton>
        <PrimaryDockButton
          label="Avance"
          onClick={onAdvance ?? (() => {})}
          icon={<Target size={14} strokeWidth={2} aria-hidden="true" />}
        >
          Notas
        </PrimaryDockButton>
        <PrimaryDockButton
          label="Cambiar"
          onClick={onChangeExercise}
          icon={<ArrowRight size={14} strokeWidth={2} aria-hidden="true" />}
        >
          Reemplazar
        </PrimaryDockButton>
        <DockButton
          label="Ajustar"
          onClick={onAdjustRest}
          icon={<RefreshCw size={13} strokeWidth={2} aria-hidden="true" />}
        >
          <span className="font-mono tabular-nums">{formatClock(restSeconds)}</span>
        </DockButton>
        <DockButton
          label="+ Calentamiento (W)"
          onClick={onAddWarmup}
          icon={<Plus size={13} strokeWidth={2} aria-hidden="true" />}
        >
          Calentamiento
        </DockButton>
        {onOpenPlates && (
          <DockButton
            label="Calculadora de discos"
            onClick={onOpenPlates}
            icon={<Disc size={13} strokeWidth={2} aria-hidden="true" />}
          >
            Discos
          </DockButton>
        )}
        <DockButton
          label="Postura / Agarre"
          onClick={onOpenBiomechanics ?? (() => {})}
          icon={<Compass size={13} strokeWidth={2} aria-hidden="true" />}
        >
          Postura
        </DockButton>
        {totalSets > 0 && (
          <DockButton
            label={SET_LOGGER_LABELS.guideAriaLabel}
            active={guidesOpen}
            onClick={onToggleGuides}
            icon={<Info size={13} strokeWidth={2} aria-hidden="true" />}
          >
            Guía
          </DockButton>
        )}
        {onRequestSpot && (
          <DockButton
            label="Pedir Spot o ayuda al coach en piso"
            onClick={onRequestSpot}
            icon={<Bell size={13} strokeWidth={2} aria-hidden="true" />}
          >
            Spot
          </DockButton>
        )}
        {onReportMachine && (
          <DockButton
            label="Reportar falla en esta máquina"
            onClick={onReportMachine}
            icon={<AlertTriangle size={13} strokeWidth={2} aria-hidden="true" />}
          >
            Reportar falla
          </DockButton>
        )}
      </div>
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
      className="flex h-11 flex-[1_1_30%] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 text-xs font-medium text-white transition-transform duration-150 active:scale-[0.98]"
      style={{ backgroundColor: "rgb(44, 44, 46)" }}
    >
      <span aria-hidden="true" className="flex shrink-0 items-center">
        {icon}
      </span>
      <span>{children}</span>
    </button>
  );
}

function DockButton({
  label,
  icon,
  onClick,
  active = false,
  children,
}: {
  label: string;
  icon: JSX.Element;
  onClick: () => void;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active || undefined}
      onClick={onClick}
      title={label}
      className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/10 px-2.5 text-xs font-medium transition-transform duration-150 active:scale-[0.98] ${
        active ? "bg-white/15 text-white" : "text-neutral-200"
      }`}
      style={active ? undefined : { backgroundColor: "rgb(28, 28, 30)" }}
    >
      <span aria-hidden="true" className="flex shrink-0 items-center">
        {icon}
      </span>
      {children}
    </button>
  );
}
