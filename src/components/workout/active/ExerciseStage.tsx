import { useEffect, useState, type ReactNode } from "react";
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
  MoreHorizontal,
  Play,
  Plus,
  Shield,
  Target,
  Timer,
  X,
} from "lucide-react";
import type { EquipmentEntry } from "@/data/equipmentCatalog";
import { ACCENT, GLASS, SCRIM, TEXT, TYPE, Z_INDEX } from "@/design/tokens";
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
  const [toolsOpen, setToolsOpen] = useState(false);
  const media = resolveMedia("exercise-gif", exercise.id, exercise.gif_url);
  const { src, failed, onLoad, onError } = useMediaSrc(media);
  const cleanLocation = cleanEquipmentLabel(locationLabel);
  const displayName = cleanExerciseName(getExerciseDisplayName(exercise));

  useEffect(() => {
    if (!toolsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setToolsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toolsOpen]);

  const runToolAction = (action?: () => void) => {
    setToolsOpen(false);
    action?.();
  };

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
            alt={`Demo de ${displayName}`}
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

      {/* Compact single-row Apple Fitness+ action dock (3 primary actions) */}
      <div
        role="toolbar"
        aria-label="Acciones del ejercicio"
        className="grid w-full grid-cols-3 items-center gap-1.5 rounded-full border border-white/10 p-1.5"
        style={{
          borderRadius: 20,
          backgroundColor: "#141416",
          boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.04)",
        }}
      >
        <span className="sr-only">
          {completedSets} / {totalSets} series
        </span>
        <PrimaryDockButton
          label={`Ajustar descanso (${formatClock(restSeconds)})`}
          onClick={onAdjustRest}
          icon={<Timer size={14} strokeWidth={2.1} aria-hidden="true" />}
        >
          <span className="font-mono tabular-nums">{formatClock(restSeconds)}</span>
        </PrimaryDockButton>
        {onOpenPlates ? (
          <PrimaryDockButton
            label="Calculadora de discos"
            onClick={onOpenPlates}
            icon={<Disc size={14} strokeWidth={2.1} aria-hidden="true" />}
          >
            Discos
          </PrimaryDockButton>
        ) : (
          <PrimaryDockButton
            label="Demo"
            onClick={onDemo ?? (() => {})}
            icon={<Play size={14} strokeWidth={2.1} aria-hidden="true" />}
          >
            Tutorial
          </PrimaryDockButton>
        )}
        <PrimaryDockButton
          label="Más herramientas"
          onClick={() => setToolsOpen(true)}
          active={toolsOpen || guidesOpen}
          icon={<MoreHorizontal size={16} strokeWidth={2.2} aria-hidden="true" />}
        >
          Más
        </PrimaryDockButton>
      </div>

      {/* iOS-style bottom sheet for secondary exercise tools */}
      {toolsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Herramientas del ejercicio"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: Z_INDEX.modal,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            background: SCRIM.modal,
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            padding: "16px",
          }}
          onClick={() => setToolsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-3xl border border-white/15 p-4 shadow-2xl"
            style={{
              backgroundColor: "rgba(20, 20, 22, 0.96)",
              maxWidth: 440,
              maxHeight: "82vh",
              overflowY: "auto",
              paddingBottom: "max(16px, env(safe-area-inset-bottom))",
            }}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-white" style={{ margin: 0 }}>
                  {displayName}
                </h3>
                <p className="mt-0.5 text-xs text-neutral-400" style={{ margin: 0 }}>
                  Herramientas del ejercicio
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar herramientas"
                onClick={() => setToolsOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 text-neutral-300 transition-transform duration-150 active:scale-95"
                style={{ backgroundColor: "rgba(255, 255, 255, 0.06)" }}
              >
                <X size={15} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              <ToolGroup>
                <ToolSheetRow
                  ariaLabel="Demo"
                  title="Tutorial"
                  subtitle="Video y ejecución paso a paso"
                  icon={<Play size={15} strokeWidth={2.1} aria-hidden="true" />}
                  onClick={() => runToolAction(onDemo)}
                />
                <ToolSheetRow
                  ariaLabel="Avance"
                  title="Notas"
                  subtitle="Historial y notas del movimiento"
                  icon={<Target size={15} strokeWidth={2.1} aria-hidden="true" />}
                  onClick={() => runToolAction(onAdvance)}
                />
                <ToolSheetRow
                  ariaLabel="Cambiar"
                  title="Reemplazar"
                  subtitle="Cambiar por otra máquina o variante"
                  icon={<ArrowRight size={15} strokeWidth={2.1} aria-hidden="true" />}
                  onClick={() => runToolAction(onChangeExercise)}
                  last
                />
              </ToolGroup>

              <ToolGroup>
                <ToolSheetRow
                  ariaLabel="+ Calentamiento (W)"
                  title="+ Calentamiento"
                  subtitle="Añadir series de aproximación (W)"
                  icon={<Plus size={15} strokeWidth={2.2} aria-hidden="true" />}
                  onClick={() => runToolAction(onAddWarmup)}
                />
                <ToolSheetRow
                  ariaLabel="Postura / Agarre"
                  title="Postura"
                  subtitle={biomechanicsNote || "Agarre, asiento y biomecánica"}
                  icon={<Compass size={15} strokeWidth={2.1} aria-hidden="true" />}
                  onClick={() => runToolAction(onOpenBiomechanics)}
                  last={totalSets <= 0}
                />
                {totalSets > 0 && (
                  <ToolSheetRow
                    ariaLabel={SET_LOGGER_LABELS.guideAriaLabel}
                    title="Guía"
                    subtitle={
                      guidesOpen
                        ? "Ocultar guía de tipos de serie"
                        : "Ver tipos de serie (W, F, D)"
                    }
                    icon={<Info size={15} strokeWidth={2.1} aria-hidden="true" />}
                    active={guidesOpen}
                    onClick={() => runToolAction(onToggleGuides)}
                    last
                  />
                )}
              </ToolGroup>

              {(onRequestSpot || onReportMachine) && (
                <ToolGroup>
                  {onRequestSpot && (
                    <ToolSheetRow
                      ariaLabel="Pedir Spot o ayuda al coach en piso"
                      title="Spot"
                      subtitle="Pedir ayuda al coach en piso"
                      icon={<Bell size={15} strokeWidth={2.1} aria-hidden="true" />}
                      onClick={() => runToolAction(onRequestSpot)}
                      last={!onReportMachine}
                    />
                  )}
                  {onReportMachine && (
                    <ToolSheetRow
                      ariaLabel="Reportar falla en esta máquina"
                      title="Reportar falla"
                      subtitle="Avisar mantenimiento de esta máquina"
                      icon={<AlertTriangle size={15} strokeWidth={2.1} aria-hidden="true" />}
                      danger
                      onClick={() => runToolAction(onReportMachine)}
                      last
                    />
                  )}
                </ToolGroup>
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
      className="flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/10 px-2.5 text-xs font-semibold text-white transition-transform duration-150 active:scale-[0.97]"
      style={{
        backgroundColor: active ? "rgba(255, 255, 255, 0.14)" : "#222226",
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

function ToolGroup({ children }: { children: ReactNode }) {
  return (
    <div
      className="overflow-hidden rounded-2xl border border-white/10"
      style={{ backgroundColor: "#1C1C1E" }}
    >
      {children}
    </div>
  );
}

function ToolSheetRow({
  ariaLabel,
  title,
  subtitle,
  icon,
  onClick,
  active = false,
  danger = false,
  last = false,
}: {
  ariaLabel: string;
  title: string;
  subtitle: string;
  icon: JSX.Element;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  last?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors duration-150 active:bg-white/10"
      style={{
        background: "transparent",
        border: "none",
        borderBottom: last ? "none" : "0.5px solid rgba(255, 255, 255, 0.08)",
        cursor: "pointer",
      }}
    >
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
        style={{
          backgroundColor: danger
            ? "rgba(255, 59, 48, 0.14)"
            : active
              ? "rgba(255, 255, 255, 0.16)"
              : "rgba(255, 255, 255, 0.07)",
          color: danger ? ACCENT.base : "#FFFFFF",
        }}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className="block truncate text-sm font-semibold"
          style={{ color: danger ? ACCENT.text : TEXT.primary }}
        >
          {title}
        </span>
        <span className="block truncate text-xs text-neutral-400">{subtitle}</span>
      </span>
      <ChevronRight size={15} className="shrink-0 text-neutral-500" aria-hidden="true" />
    </button>
  );
}
