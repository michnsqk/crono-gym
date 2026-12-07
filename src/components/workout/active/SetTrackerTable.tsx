import { useEffect, useMemo, useState } from "react";
import { Check, Disc, Sparkles, Trash2 } from "lucide-react";
import type { SetEntry } from "@/lib/workout/types";
import type { OverloadTarget } from "@/lib/overload";
import { ACCENT, GLASS, SCRIM, STATUS, SURFACE, TEXT, TYPE, Z_INDEX } from "@/design/tokens";

const RPE_OPTIONS = [6, 7, 8, 9, 10] as const;

export interface SetTrackerTableProps {
  index: number;
  entry: SetEntry;
  previousKg?: number | null;
  previousReps?: number | null;
  formatWeight?: (kg: number) => string;
  previousLabel?: string;
  overloadTarget?: OverloadTarget | null;
  onChange: (index: number, entry: SetEntry) => void;
  onRemove: (index: number) => void;
  onFillFromPrevious?: (index: number) => void;
  onOpenPlates?: (index: number, currentWeight: string) => void;
  canRemove?: boolean;
  totalSets?: number;
  isActiveSet?: boolean;
  hideRepeatedPrevious?: boolean;
  e1rmKg?: number | null;
  isPr?: boolean;
}

const SET_TYPE_OPTIONS: Array<{
  kind: NonNullable<SetEntry["kind"]>;
  badge: string;
  title: string;
  color: string;
  bg: string;
  border: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  help: string;
}> = [
  {
    kind: "normal",
    badge: "1",
    title: "Serie Normal (Working Set)",
    color: TEXT.primary,
    bg: SURFACE.l2,
    border: GLASS.border,
    badgeBg: SURFACE.l2,
    badgeText: TEXT.primary,
    badgeBorder: GLASS.border,
    help: "Serie efectiva de trabajo con tu peso objetivo manteniendo entre 1 y 3 repeticiones en reserva (RIR 1–3).",
  },
  {
    kind: "warmup",
    badge: "W",
    title: "Calentamiento (Warm-up)",
    color: STATUS.warning.base,
    bg: STATUS.warning.muted,
    border: STATUS.warning.border,
    badgeBg: STATUS.warning.muted,
    badgeText: STATUS.warning.text,
    badgeBorder: STATUS.warning.border,
    help: "Serie de aproximación con menor peso (40%–70%) para lubricar articulaciones y activar el sistema nervioso sin generar fatiga. No cuenta como serie efectiva.",
  },
  {
    kind: "failure",
    badge: "F",
    title: "Al Fallo Muscular (Failure)",
    color: ACCENT.base,
    bg: ACCENT.subtle,
    border: ACCENT.border,
    badgeBg: ACCENT.subtle,
    badgeText: ACCENT.text,
    badgeBorder: ACCENT.border,
    help: "Serie llevada al límite donde no puedes completar ni una repetición más con buena técnica (RIR 0 / RPE 10). Úsala preferiblemente en la última serie del ejercicio.",
  },
  {
    kind: "drop",
    badge: "D",
    title: "Serie Descendente (Drop Set)",
    color: STATUS.pr.base,
    bg: STATUS.pr.muted,
    border: STATUS.pr.border,
    badgeBg: STATUS.pr.muted,
    badgeText: STATUS.pr.text,
    badgeBorder: STATUS.pr.border,
    help: "Al terminar tus repeticiones cerca del fallo, reduces el peso inmediatamente entre un 20% y 30% y continúas sin descanso para maximizar el estrés metabólico.",
  },
];

export function SetTrackerTable({
  index,
  entry,
  previousKg,
  previousReps,
  formatWeight,
  onChange,
  onRemove,
  onFillFromPrevious,
  onOpenPlates,
  canRemove = false,
  totalSets = 1,
  isActiveSet = false,
  hideRepeatedPrevious: _hideRepeatedPrevious = false,
  e1rmKg = null,
  isPr = false,
}: SetTrackerTableProps) {
  const setNumber = index + 1;
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [helpKind, setHelpKind] = useState<SetEntry["kind"] | null>(null);

  useEffect(() => {
    if (!typeMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setTypeMenuOpen(false);
        setHelpKind(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [typeMenuOpen]);

  const currentOption = useMemo(() => {
    const kind = entry.kind ?? "normal";
    return SET_TYPE_OPTIONS.find((o) => o.kind === kind) ?? SET_TYPE_OPTIONS[0];
  }, [entry.kind]);

  const previousText =
    previousKg != null && previousReps != null
      ? formatWeight
        ? `${formatWeight(previousKg)}×${previousReps}`
        : `${previousKg}kg×${previousReps}`
      : "—";

  const hasPrevious = previousKg != null && previousReps != null;
  const isCompleted = entry.completed;
  const hasRpe = Boolean(entry.rpe && entry.rpe.trim().length > 0);

  const openTypeMenu = () => {
    setTypeMenuOpen(true);
    setHelpKind(null);
  };

  const closeTypeMenu = () => {
    setTypeMenuOpen(false);
    setHelpKind(null);
  };

  const selectKind = (kind: NonNullable<SetEntry["kind"]>) => {
    onChange(index, { ...entry, kind });
    closeTypeMenu();
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate([15]);
    }
  };

  const badgeLabel = (entry.kind ?? "normal") === "normal" ? String(setNumber) : currentOption.badge;

  const handleFillFromPrevious = () => {
    if (hasPrevious && onFillFromPrevious) {
      onFillFromPrevious(index);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate([15]);
      }
    }
  };

  const handleRemove = () => {
    if (canRemove) {
      onRemove(index);
    }
  };

  return (
    <div
      role="group"
      aria-label={`Serie ${setNumber}`}
      className="grid w-full min-w-0 max-w-full grid-cols-[36px_minmax(0,1fr)_minmax(0,1fr)_44px] items-center gap-2.5 px-1 py-2.5"
      style={{
        backgroundColor: isPr && isCompleted
          ? STATUS.warning.muted
          : isCompleted
            ? STATUS.success.muted
            : isActiveSet
              ? GLASS.fillSubtle
              : "transparent",
        opacity: isCompleted && !isPr ? 0.78 : 1,
      }}
    >
      {/* Serie Circle - Tap to open contextual type, RPE, Discos, previous & delete sheet */}
      <button
        type="button"
        onClick={openTypeMenu}
        aria-label={`Serie ${setNumber} tipo: ${currentOption.title}${hasRpe ? `, RPE ${entry.rpe}` : ""}. Toca para cambiar.`}
        className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold tabular-nums transition-transform active:scale-[0.98]"
        style={{
          background: currentOption.bg,
          border: `1px solid ${currentOption.border}`,
          color: currentOption.color,
          cursor: "pointer",
        }}
      >
        {badgeLabel}
        {hasRpe && (
          <span
            aria-hidden="true"
            className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: ACCENT.base }}
          />
        )}
      </button>

      {typeMenuOpen && (
        <div
          role="dialog"
          aria-label="Selector de tipo de serie"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: Z_INDEX.modal,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            background: SCRIM.modal,
            backdropFilter: GLASS.blurPlain12,
            WebkitBackdropFilter: GLASS.blurPlain12,
            padding: "16px",
          }}
          onClick={closeTypeMenu}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="rounded-3xl border p-4 shadow-2xl"
            style={{
              backgroundColor: SURFACE.l1,
              borderColor: GLASS.borderStrong,
              width: "100%",
              maxWidth: 480,
              maxHeight: "82vh",
              overflowY: "auto",
              paddingBottom: "max(16px, env(safe-area-inset-bottom))",
            }}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 12,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <h3 className="text-base font-bold text-white" style={{ margin: 0 }}>
                  Tipo de serie
                </h3>
                <p className="text-xs text-neutral-400" style={{ margin: "4px 0 0" }}>
                  Selecciona el estímulo de la serie #{setNumber}
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar selector de tipo de serie"
                onClick={closeTypeMenu}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border font-semibold transition-transform active:scale-[0.98]"
                style={{
                  borderColor: GLASS.border,
                  backgroundColor: SURFACE.l2,
                  color: TEXT.secondary,
                  fontSize: TYPE.headline.size,
                  lineHeight: 1,
                  cursor: "pointer",
                }}
              >
                ×
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {SET_TYPE_OPTIONS.map((opt) => {
                const selected = (entry.kind ?? "normal") === opt.kind;
                const optionBadge = opt.kind === "normal" ? String(setNumber) : opt.badge;
                const helpOpen = helpKind === opt.kind;
                return (
                  <div
                    key={opt.kind}
                    className="rounded-2xl border p-3 transition-all"
                    style={{
                      borderColor: selected ? opt.border : GLASS.border,
                      backgroundColor: SURFACE.l2,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <button
                        type="button"
                        onClick={() => selectKind(opt.kind)}
                        aria-label={`Seleccionar ${opt.title}`}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          background: "transparent",
                          border: "none",
                          padding: 0,
                          color: "inherit",
                          cursor: "pointer",
                          textAlign: "left",
                        }}
                      >
                        <span
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 8,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: opt.badgeBg,
                            color: opt.badgeText,
                            border: `1px solid ${opt.badgeBorder}`,
                            fontSize: TYPE.caption.size,
                            fontWeight: 700,
                            fontFamily: TYPE.mono.font,
                            flexShrink: 0,
                          }}
                        >
                          {optionBadge}
                        </span>
                        <span style={{ fontSize: TYPE.subhead.size, fontWeight: 600, color: TEXT.primary }}>
                          {opt.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Ayuda: ${opt.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setHelpKind((prev) => (prev === opt.kind ? null : opt.kind));
                        }}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-bold text-neutral-300"
                        style={{
                          borderColor: GLASS.border,
                          backgroundColor: SURFACE.l1,
                          cursor: "pointer",
                        }}
                      >
                        ?
                      </button>
                    </div>
                    {helpOpen && (
                      <div
                        className="mt-2 border-t pt-2 text-xs leading-relaxed text-neutral-300"
                        style={{ borderColor: GLASS.border }}
                      >
                        {opt.help}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 space-y-3 border-t pt-3" style={{ borderColor: GLASS.border }}>
              <div>
                <p className="mb-2 text-xs font-semibold" style={{ color: TEXT.secondary }}>
                  Esfuerzo percibido (RPE)
                </p>
                <div className="grid grid-cols-6 gap-1.5">
                  {RPE_OPTIONS.map((rpeVal) => {
                    const active = entry.rpe === String(rpeVal);
                    return (
                      <button
                        key={rpeVal}
                        type="button"
                        aria-pressed={active}
                        aria-label={`RPE ${rpeVal} serie ${setNumber}`}
                        onClick={() => onChange(index, { ...entry, rpe: active ? "" : String(rpeVal) })}
                        className="h-11 rounded-xl border font-mono text-xs font-bold tabular-nums transition-transform active:scale-[0.98]"
                        style={{
                          backgroundColor: active ? ACCENT.subtle : SURFACE.l2,
                          borderColor: active ? ACCENT.border : GLASS.border,
                          color: active ? ACCENT.text : TEXT.primary,
                        }}
                      >
                        {rpeVal}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-pressed={!entry.rpe}
                    aria-label={`Sin RPE serie ${setNumber}`}
                    onClick={() => onChange(index, { ...entry, rpe: "" })}
                    className="h-11 rounded-xl border font-mono text-xs font-bold transition-transform active:scale-[0.98]"
                    style={{
                      backgroundColor: !entry.rpe ? SURFACE.l2 : SURFACE.base,
                      borderColor: GLASS.border,
                      color: TEXT.tertiary,
                    }}
                  >
                    —
                  </button>
                </div>
              </div>

              {e1rmKg && (
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono text-xs font-semibold tabular-nums"
                    style={{
                      backgroundColor: isPr ? STATUS.warning.muted : SURFACE.l2,
                      color: isPr ? STATUS.warning.text : TEXT.secondary,
                    }}
                  >
                    <Sparkles size={12} aria-hidden="true" />
                    {isPr ? `PR · e1RM ${e1rmKg} kg` : `e1RM ${e1rmKg} kg`}
                  </span>
                </div>
              )}

              <div className="flex flex-col gap-2">
                {onOpenPlates && (
                  <button
                    type="button"
                    onClick={() => {
                      closeTypeMenu();
                      onOpenPlates(index, entry.weight);
                    }}
                    aria-label={`Calcular discos serie ${setNumber}`}
                    className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
                    style={{
                      backgroundColor: SURFACE.l2,
                      borderColor: GLASS.border,
                      color: TEXT.primary,
                    }}
                  >
                    <Disc size={14} aria-hidden="true" />
                    <span>Calculadora de discos</span>
                  </button>
                )}
                {hasPrevious && onFillFromPrevious && (
                  <button
                    type="button"
                    onClick={() => {
                      handleFillFromPrevious();
                      closeTypeMenu();
                    }}
                    aria-label={`Rellenar con valores anteriores: ${previousText}`}
                    className="h-11 w-full rounded-xl border px-3 font-mono text-xs font-semibold tabular-nums transition-transform active:scale-[0.98]"
                    style={{
                      backgroundColor: SURFACE.l2,
                      borderColor: GLASS.border,
                      color: TEXT.primary,
                    }}
                  >
                    Usar anterior ({previousText})
                  </button>
                )}
                {canRemove && totalSets > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      closeTypeMenu();
                      handleRemove();
                    }}
                    aria-label={`Eliminar serie ${setNumber}`}
                    className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
                    style={{
                      backgroundColor: STATUS.error.muted,
                      borderColor: STATUS.error.border,
                      color: STATUS.error.text,
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    <span>Eliminar serie</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KG/LB Input */}
      <input
        type="number"
        inputMode="decimal"
        aria-label={`Peso serie ${setNumber}`}
        value={entry.weight}
        placeholder={previousKg != null ? String(previousKg) : "0"}
        onChange={(e) => onChange(index, { ...entry, weight: e.target.value })}
        onFocus={(e) => {
          e.target.select();
        }}
        className="cronos-set-input h-12 w-full min-w-0 rounded-xl text-center font-mono text-base font-bold tabular-nums transition-transform"
        style={{
          backgroundColor: SURFACE.l2,
          border: `1px solid ${GLASS.border}`,
          padding: "0 6px",
          color: TEXT.primary,
          outline: "none",
        }}
        onFocusCapture={(e) => {
          e.currentTarget.style.borderColor = ACCENT.border;
          e.currentTarget.style.boxShadow = `0 0 0 2px ${ACCENT.glow}`;
        }}
        onBlurCapture={(e) => {
          e.currentTarget.style.borderColor = GLASS.border;
          e.currentTarget.style.boxShadow = "none";
        }}
      />

      {/* REPS Input */}
      <input
        type="number"
        inputMode="numeric"
        aria-label={`Repeticiones serie ${setNumber}`}
        value={entry.reps}
        placeholder={previousReps != null ? String(previousReps) : "10"}
        onChange={(e) => onChange(index, { ...entry, reps: e.target.value })}
        onFocus={(e) => {
          e.target.select();
        }}
        className="cronos-set-input h-12 w-full min-w-0 rounded-xl text-center font-mono text-base font-bold tabular-nums transition-transform"
        style={{
          backgroundColor: SURFACE.l2,
          border: `1px solid ${GLASS.border}`,
          padding: "0 6px",
          color: TEXT.primary,
          outline: "none",
        }}
        onFocusCapture={(e) => {
          e.currentTarget.style.borderColor = ACCENT.border;
          e.currentTarget.style.boxShadow = `0 0 0 2px ${ACCENT.glow}`;
        }}
        onBlurCapture={(e) => {
          e.currentTarget.style.borderColor = GLASS.border;
          e.currentTarget.style.boxShadow = "none";
        }}
      />

      {/* Check Button */}
      <button
        type="button"
        aria-label={
          isCompleted
            ? `Marcar la serie ${setNumber} como no completada`
            : `Marcar la serie ${setNumber} como completada`
        }
        onClick={() => {
          if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            navigator.vibrate(isCompleted ? [15] : [40, 60, 80]);
          }
          onChange(index, { ...entry, completed: !entry.completed });
        }}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform active:scale-[0.98]"
        style={{
          backgroundColor: isCompleted ? STATUS.success.base : SURFACE.l2,
          color: isCompleted ? TEXT.onAccent : TEXT.tertiary,
          border: `1px solid ${isCompleted ? STATUS.success.border : GLASS.border}`,
          cursor: "pointer",
        }}
      >
        <Check size={16} strokeWidth={3} />
      </button>
    </div>
  );
}
