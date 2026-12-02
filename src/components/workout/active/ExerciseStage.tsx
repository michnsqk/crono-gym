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
  Play,
  Plus,
  RefreshCw,
  Shield,
  Target,
} from "lucide-react";
import type { EquipmentEntry } from "@/data/equipmentCatalog";
import { ACCENT, GLASS, TEXT, TYPE } from "@/design/tokens";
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
}: ExerciseStageProps) {
  const media = resolveMedia("exercise-gif", exercise.id, exercise.gif_url);
  const { src, failed, onLoad, onError } = useMediaSrc(media);
  const cleanLocation = cleanEquipmentLabel(locationLabel);
  const displayName = cleanExerciseName(getExerciseDisplayName(exercise));

  return (
    <section
      className="mx-auto flex w-full max-w-md flex-col items-center gap-2.5 overflow-x-hidden px-3.5"
    >
      <div
        className="relative flex w-full items-center justify-center overflow-hidden border border-white/10"
        style={{
          height: 186,
          borderRadius: 22,
          backgroundColor: "#0A0A0C",
        }}
      >
        {media.url && !failed ? (
          <img
            src={src}
            alt={`Demo de ${cleanExerciseName(getExerciseDisplayName(exercise))}`}
            onLoad={onLoad}
            onError={onError}
            style={{
              maxWidth: "280px",
              height: "178px",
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
            className="absolute bottom-2 left-1/2 flex max-w-[92%] -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-left backdrop-blur-xl transition-transform duration-150 active:scale-[0.98]"
            style={{
              backgroundColor: "rgba(20, 20, 22, 0.92)",
              boxShadow: "0 8px 20px rgba(0, 0, 0, 0.65)",
            }}
          >
            <Dumbbell
              size={13}
              strokeWidth={2}
              aria-hidden="true"
              style={{ color: ACCENT.base, flexShrink: 0 }}
            />
            <span className="min-w-0 truncate text-xs font-semibold text-white">
              {cleanLocation}
            </span>
            <span className="flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-neutral-300">
              Ver foto
              <ChevronRight size={12} strokeWidth={2.5} aria-hidden="true" />
            </span>
          </button>
        )}
      </div>

      <div className="flex w-full items-center justify-between gap-2.5 px-0.5">
        <h2
          className="min-w-0 flex-1 text-left text-[19px] font-bold leading-snug tracking-tight text-white"
          style={{ margin: 0, overflowWrap: "break-word" }}
        >
          {displayName}
        </h2>
        <button
          type="button"
          onClick={onOpenRank}
          aria-label={`Rango del ejercicio: ${rank.currentRank.tier}`}
          title={`${rank.currentRank.tier} · siguiente ${rank.nextRank.tier}`}
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md transition-transform duration-150 active:scale-95"
          style={{
            borderColor: `${rank.currentRank.colorHex}55`,
            backgroundColor: `${rank.currentRank.colorHex}16`,
            color: rank.currentRank.colorHex,
          }}
        >
          <Shield size={12} strokeWidth={2.2} aria-hidden="true" />
          {rank.currentRank.tier}
        </button>
      </div>
      {lastSessionShort && (
        <p
          className="w-full px-0.5 text-left"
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
        <div className="w-full px-0.5">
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
      {biomechanicsNote && (
        <div className="w-full px-0.5">
          <button
            type="button"
            onClick={onOpenBiomechanics}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-transform duration-150 active:scale-95"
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

      {/* Unified Apple HIG two-tier dock: 3-up primary row + hairline divider + wrapped utility pills */}
      <div
        className="flex w-full flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/10 p-2"
        style={{
          borderRadius: 22,
          backgroundColor: "#141416",
          boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.04)",
        }}
      >
        <span className="sr-only">
          {completedSets} / {totalSets} series
        </span>
        <PrimaryDockButton
          label="Demo"
          onClick={onDemo ?? (() => {})}
          icon={<Play size={13} strokeWidth={2.2} aria-hidden="true" />}
        >
          Tutorial
        </PrimaryDockButton>
        <PrimaryDockButton
          label="Avance"
          onClick={onAdvance ?? (() => {})}
          icon={<Target size={13} strokeWidth={2.2} aria-hidden="true" />}
        >
          Notas
        </PrimaryDockButton>
        <PrimaryDockButton
          label="Cambiar"
          onClick={onChangeExercise}
          icon={<ArrowRight size={13} strokeWidth={2.2} aria-hidden="true" />}
        >
          Reemplazar
        </PrimaryDockButton>
        <div
          aria-hidden="true"
          className="my-0.5 h-px w-full bg-white/10"
        />
        <DockButton
          label="Ajustar"
          onClick={onAdjustRest}
          icon={<RefreshCw size={12} strokeWidth={2} aria-hidden="true" />}
        >
          <span className="font-mono tabular-nums">{formatClock(restSeconds)}</span>
        </DockButton>
        <DockButton
          label="+ Calentamiento (W)"
          onClick={onAddWarmup}
          icon={<Plus size={12} strokeWidth={2.2} aria-hidden="true" />}
        >
          Calentamiento
        </DockButton>
        {onOpenPlates && (
          <DockButton
            label="Calculadora de discos"
            onClick={onOpenPlates}
            icon={<Disc size={12} strokeWidth={2} aria-hidden="true" />}
          >
            Discos
          </DockButton>
        )}
        <DockButton
          label="Postura / Agarre"
          onClick={onOpenBiomechanics ?? (() => {})}
          icon={<Compass size={12} strokeWidth={2} aria-hidden="true" />}
        >
          Postura
        </DockButton>
        {totalSets > 0 && (
          <DockButton
            label={SET_LOGGER_LABELS.guideAriaLabel}
            active={guidesOpen}
            onClick={onToggleGuides}
            icon={<Info size={12} strokeWidth={2} aria-hidden="true" />}
          >
            Guía
          </DockButton>
        )}
        {onRequestSpot && (
          <DockButton
            label="Pedir Spot o ayuda al coach en piso"
            onClick={onRequestSpot}
            icon={<Bell size={12} strokeWidth={2} aria-hidden="true" />}
          >
            Spot
          </DockButton>
        )}
        {onReportMachine && (
          <DockButton
            label="Reportar falla en esta máquina"
            onClick={onReportMachine}
            icon={<AlertTriangle size={12} strokeWidth={2} aria-hidden="true" />}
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
      className="flex h-10 flex-[1_1_30%] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/10 px-2 text-xs font-semibold text-white transition-transform duration-150 active:scale-[0.97]"
      style={{
        backgroundColor: "#222226",
        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.05)",
      }}
    >
      <span aria-hidden="true" className="flex shrink-0 items-center text-neutral-300">
        {icon}
      </span>
      <span className="truncate">{children}</span>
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
      className={`flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-medium transition-transform duration-150 active:scale-[0.97] ${
        active
          ? "border-white/20 bg-white/15 text-white"
          : "border-white/10 text-neutral-200"
      }`}
      style={active ? undefined : { backgroundColor: "rgba(255, 255, 255, 0.04)" }}
    >
      <span aria-hidden="true" className="flex shrink-0 items-center text-neutral-400">
        {icon}
      </span>
      {children}
    </button>
  );
}
