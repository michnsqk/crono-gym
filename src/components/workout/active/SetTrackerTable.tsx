import { useEffect, useMemo, useState } from "react";
import { Check, History, Trash2 } from "lucide-react";
import type { SetEntry } from "@/lib/workout/types";
import type { OverloadTarget } from "@/lib/overload";
import { ACCENT, SCRIM, SURFACE, TEXT, TYPE, Z_INDEX } from "@/design/tokens";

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
}

const RPE_OPTIONS = ["", "6", "7", "7.5", "8", "8.5", "9", "9.5", "10"] as const;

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
    bg: "rgba(44, 44, 46, 1)",
    border: "rgba(255, 255, 255, 0.10)",
    badgeBg: "#3F3F46",
    badgeText: "#FFFFFF",
    badgeBorder: "transparent",
    help: "Serie efectiva de trabajo con tu peso objetivo manteniendo entre 1 y 3 repeticiones en reserva (RIR 1–3).",
  },
  {
    kind: "warmup",
    badge: "W",
    title: "Calentamiento (Warm-up)",
    color: "#FF9F0A",
    bg: "rgba(255, 159, 10, 0.15)",
    border: "rgba(255, 159, 10, 0.40)",
    badgeBg: "rgba(255, 159, 10, 0.20)",
    badgeText: "#FF9F0A",
    badgeBorder: "rgba(255, 159, 10, 0.40)",
    help: "Serie de aproximación con menor peso (40%–70%) para lubricar articulaciones y activar el sistema nervioso sin generar fatiga. No cuenta como serie efectiva.",
  },
  {
    kind: "failure",
    badge: "F",
    title: "Al Fallo Muscular (Failure)",
    color: "#FF3B30",
    bg: "rgba(255, 59, 48, 0.15)",
    border: "rgba(255, 59, 48, 0.40)",
    badgeBg: "rgba(255, 59, 48, 0.20)",
    badgeText: "#FF3B30",
    badgeBorder: "rgba(255, 59, 48, 0.40)",
    help: "Serie llevada al límite donde no puedes completar ni una repetición más con buena técnica (RIR 0 / RPE 10). Úsala preferiblemente en la última serie del ejercicio.",
  },
  {
    kind: "drop",
    badge: "D",
    title: "Serie Descendente (Drop Set)",
    color: "#BF5AF2",
    bg: "rgba(191, 90, 242, 0.15)",
    border: "rgba(191, 90, 242, 0.40)",
    badgeBg: "rgba(191, 90, 242, 0.20)",
    badgeText: "#BF5AF2",
    badgeBorder: "rgba(191, 90, 242, 0.40)",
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
  canRemove = false,
  totalSets = 1,
  isActiveSet = false,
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

  const selectRpe = (rpe: string) => {
    onChange(index, { ...entry, rpe });
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate([10]);
    }
  };

  const badgeLabel = (entry.kind ?? "normal") === "normal" ? String(setNumber) : currentOption.badge;

  const handleFillFromPrevious = () => {
    if (hasPrevious && onFillFromPrevious) {
      onFillFromPrevious(index);
      closeTypeMenu();
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate([15]);
      }
    }
  };

  const handleRemove = () => {
    if (canRemove) {
      closeTypeMenu();
      onRemove(index);
    }
  };

  return (
    <div
      role="group"
      aria-label={`Serie ${setNumber}`}
      className={
        isActiveSet
          ? "rounded-2xl border border-white/15 px-2 py-2 transition-all"
          : "rounded-2xl border border-transparent px-2 py-1.5 transition-all"
      }
      style={{
        borderTop: index > 0 && !isActiveSet ? "1px solid rgba(255, 255, 255, 0.06)" : undefined,
        background: isCompleted
          ? "rgba(48, 209, 88, 0.07)"
          : isActiveSet
            ? "rgba(255, 255, 255, 0.035)"
            : "transparent",
        opacity: isCompleted ? 0.78 : 1,
      }}
    >
      {/* Single clean Hevy / Apple Fitness+ row: # | KG | REPS | ✓ */}
      <div className="grid grid-cols-[34px_1fr_1fr_44px] items-center gap-2.5">
        {/* Serie Badge - Tap to open contextual menu (type, RPE, fill, delete) */}
        <button
          type="button"
          onClick={openTypeMenu}
          aria-label={`Serie ${setNumber} tipo: ${currentOption.title}${hasRpe ? `, RPE ${entry.rpe}` : ""}. Toca para cambiar.`}
          style={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 34,
            height: 34,
            borderRadius: 11,
            background: currentOption.bg,
            border: `1px solid ${currentOption.border}`,
            color: currentOption.color,
            fontSize: "12px",
            fontWeight: 700,
            fontFamily: TYPE.mono.font,
            fontVariantNumeric: "tabular-nums",
            cursor: "pointer",
            flexShrink: 0,
            transition:
              "transform 150ms ease, box-shadow 150ms ease, background 150ms ease, border-color 150ms ease",
          }}
          className="active:scale-90"
        >
          {badgeLabel}
          {hasRpe && (
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                top: 3,
                right: 3,
                width: 5,
                height: 5,
                borderRadius: 9999,
                backgroundColor: ACCENT.base,
              }}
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
              backdropFilter: "blur(8px)",
              WebkitBackdropFilter: "blur(8px)",
              padding: "16px",
            }}
            onClick={closeTypeMenu}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="rounded-3xl border border-white/15 p-4 shadow-2xl"
              style={{
                backgroundColor: SURFACE.l1,
                width: "100%",
                maxWidth: 460,
                maxHeight: "84vh",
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
                    Serie #{setNumber}
                  </h3>
                  <p className="text-xs text-neutral-400" style={{ margin: "3px 0 0" }}>
                    Tipo de estímulo, RPE y acciones
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Cerrar selector de tipo de serie"
                  onClick={closeTypeMenu}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 9999,
                    border: "1px solid rgba(255,255,255,0.15)",
                    background: "rgba(255,255,255,0.06)",
                    color: "#D4D4D8",
                    fontSize: 18,
                    lineHeight: 1,
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  ×
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {SET_TYPE_OPTIONS.map((opt) => {
                  const selected = (entry.kind ?? "normal") === opt.kind;
                  const optionBadge = opt.kind === "normal" ? String(setNumber) : opt.badge;
                  const helpOpen = helpKind === opt.kind;
                  return (
                    <div
                      key={opt.kind}
                      className="rounded-2xl border border-white/10 p-3 transition-all"
                      style={{
                        borderColor: selected ? opt.border : "rgba(255,255,255,0.08)",
                        background: selected ? "rgba(44,44,46,0.95)" : "#242428",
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
                              fontSize: "12px",
                              fontWeight: 700,
                              fontFamily: TYPE.mono.font,
                              flexShrink: 0,
                            }}
                          >
                            {optionBadge}
                          </span>
                          <span style={{ fontSize: "14px", fontWeight: 600, color: TEXT.primary }}>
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
                          className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/10 font-mono text-xs font-bold text-neutral-300"
                          style={{ cursor: "pointer", flexShrink: 0 }}
                        >
                          ?
                        </button>
                      </div>
                      {helpOpen && (
                        <div className="mt-2 border-t border-white/10 pt-2 text-xs leading-relaxed text-neutral-300">
                          {opt.help}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Compact RPE selector */}
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-300">
                    Esfuerzo percibido (RPE)
                  </span>
                  <span className="font-mono text-xs tabular-nums text-neutral-400">
                    {hasRpe ? `RPE ${entry.rpe}` : "Opcional"}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {RPE_OPTIONS.map((value) => {
                    const active = (entry.rpe || "") === value;
                    return (
                      <button
                        key={value || "none"}
                        type="button"
                        onClick={() => selectRpe(value)}
                        aria-pressed={active}
                        aria-label={
                          value ? `RPE ${value} serie ${setNumber}` : `Sin RPE serie ${setNumber}`
                        }
                        className="h-9 rounded-xl font-mono text-xs font-bold tabular-nums transition-transform duration-150 active:scale-95"
                        style={{
                          backgroundColor: active ? ACCENT.base : "#242428",
                          border: active
                            ? `1px solid ${ACCENT.base}`
                            : "1px solid rgba(255, 255, 255, 0.09)",
                          color: active ? "#FFFFFF" : TEXT.secondary,
                          cursor: "pointer",
                        }}
                      >
                        {value || "—"}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Secondary set actions: fill previous & delete */}
              {((hasPrevious && onFillFromPrevious) || (canRemove && totalSets > 1)) && (
                <div className="mt-4 flex flex-col gap-2 border-t border-white/10 pt-3">
                  {hasPrevious && onFillFromPrevious && (
                    <button
                      type="button"
                      onClick={handleFillFromPrevious}
                      aria-label={`Rellenar con valores anteriores: ${previousText}`}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 px-3 text-xs font-semibold text-white transition-transform duration-150 active:scale-[0.98]"
                      style={{ backgroundColor: "#242428", cursor: "pointer" }}
                    >
                      <History size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Usar anterior ({previousText})</span>
                    </button>
                  )}
                  {canRemove && totalSets > 1 && (
                    <button
                      type="button"
                      onClick={handleRemove}
                      aria-label={`Eliminar serie ${setNumber}`}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl px-3 text-xs font-semibold transition-transform duration-150 active:scale-[0.98]"
                      style={{
                        backgroundColor: "rgba(255, 59, 48, 0.12)",
                        border: "1px solid rgba(255, 59, 48, 0.30)",
                        color: ACCENT.text,
                        cursor: "pointer",
                      }}
                    >
                      <Trash2 size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Eliminar serie {setNumber}</span>
                    </button>
                  )}
                </div>
              )}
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
          className="cronos-set-input h-11 w-full rounded-xl text-center font-mono text-[16px] font-bold tabular-nums transition-colors duration-150"
          style={{
            backgroundColor: "#222226",
            border: "1px solid rgba(255, 255, 255, 0.09)",
            padding: "0 6px",
            color: TEXT.primary,
            outline: "none",
          }}
          onFocusCapture={(e) => {
            e.currentTarget.style.borderColor = "rgba(255, 59, 48, 0.65)";
            e.currentTarget.style.boxShadow = "0 0 0 2px rgba(255, 59, 48, 0.22)";
          }}
          onBlurCapture={(e) => {
            e.currentTarget.style.borderColor = "rgba(255, 255, 255, 0.09)";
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
          className="cronos-set-input h-11 w-full rounded-xl text-center font-mono text-[16px] font-bold tabular-nums transition-colors duration-150"
          style={{
            backgroundColor: "#222226",
            border: "1px solid rgba(255, 255, 255, 0.09)",
            padding: "0 6px",
            color: TEXT.primary,
            outline: "none",
          }}
          onFocusCapture={(e) => {
            e.currentTarget.style.borderColor = "rgba(255, 59, 48, 0.65)";
            e.currentTarget.style.boxShadow = "0 0 0 2px rgba(255, 59, 48, 0.22)";
          }}
          onBlurCapture={(e) => {
            e.currentTarget.style.borderColor = "rgba(255, 255, 255, 0.09)";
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
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform duration-150 active:scale-90"
          style={{
            background: isCompleted ? "#30D158" : "#242428",
            color: isCompleted ? "#000" : "rgba(255, 255, 255, 0.48)",
            border: isCompleted ? "1px solid #30D158" : "1px solid rgba(255, 255, 255, 0.09)",
            cursor: "pointer",
            boxShadow: isCompleted ? "0 0 16px rgba(48, 209, 88, 0.38)" : "none",
          }}
        >
          <Check size={16} strokeWidth={3} />
        </button>
      </div>
    </div>
  );
}
