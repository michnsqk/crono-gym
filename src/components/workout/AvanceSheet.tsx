import { useEffect } from "react";
import { X } from "lucide-react";
import {
  ACCENT,
  GLASS,
  RADIUS,
  SCRIM,
  SPACE,
  SURFACE,
  TEXT,
  TYPE,
  Z_INDEX,
} from "@/design/tokens";
import { getBest1RM } from "@/lib/engines/prCalculatorEngine";

export interface HistoryEntry {
  date: string;
  sets: { weight: number; reps: number; rpe?: number | null }[];
}

export interface AvanceSheetProps {
  isOpen: boolean;
  onClose: () => void;
  exerciseName: string;
  exercise?: { name_es?: string | null; name?: string | null };
  history: HistoryEntry[];
}

const EXERCISE_NAME_ES: Record<string, string> = {
  "sit-up with arms on chest": "Abdominales con brazos en el pecho",
};

function translateExerciseName(name?: string | null): string | undefined {
  if (!name) return undefined;
  const key = name.trim().toLowerCase();
  return EXERCISE_NAME_ES[key] ?? name;
}

export function AvanceSheet({ isOpen, onClose, exerciseName, exercise, history }: AvanceSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const name = translateExerciseName(exercise?.name_es || exercise?.name) || exerciseName;
  const data = (history ?? []).filter((entry) => entry.sets.length > 0);
  const allSets = data.flatMap((h) => h.sets.map((s) => ({ weight: s.weight, reps: s.reps })));
  const hasData = allSets.length > 0;
  const best1RM = hasData ? getBest1RM(allSets) : null;
  const maxWeight = hasData ? Math.max(...allSets.map((s) => s.weight)) : null;
  const totalVolume = hasData
    ? Math.round(allSets.reduce((acc, s) => acc + s.weight * s.reps, 0))
    : 0;
  const recent = data.slice(-6).reverse();

  // Compute real 1RM progression points in chronological order (oldest -> newest)
  const seriesChrono = data.slice(-7).map((entry) => {
    const est = getBest1RM(entry.sets.map((s) => ({ weight: s.weight, reps: s.reps })));
    return est ?? Math.max(...entry.sets.map((s) => s.weight), 0);
  });
  const minVal = seriesChrono.length > 0 ? Math.min(...seriesChrono) : 0;
  const maxVal = seriesChrono.length > 0 ? Math.max(...seriesChrono) : 0;
  const span = Math.max(1, maxVal - minVal);
  const coords = seriesChrono.map((val, idx) => {
    const x =
      seriesChrono.length === 1
        ? 125
        : 14 + (idx / (seriesChrono.length - 1)) * 222;
    const normalized = seriesChrono.length === 1 ? 0.5 : (val - minVal) / span;
    const y = 72 - normalized * 52;
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, val };
  });
  const linePath = coords
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x},${pt.y}`)
    .join(" ");
  const areaPath =
    coords.length >= 2
      ? `${linePath} L ${coords[coords.length - 1].x},84 L ${coords[0].x},84 Z`
      : "";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Avance de ${name}`}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: Z_INDEX.sheet,
        display: "flex",
        alignItems: "flex-end",
        background: SCRIM.modal,
        backdropFilter: GLASS.blurPlain12,
        WebkitBackdropFilter: GLASS.blurPlain12,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] overflow-y-auto"
        style={{
          width: "100%",
          maxWidth: "560px",
          margin: "0 auto",
          display: "flex",
          flexDirection: "column",
          gap: SPACE.sm,
          padding: SPACE.card,
          paddingBottom: "max(24px, env(safe-area-inset-bottom))",
          borderTopLeftRadius: RADIUS.sheet,
          borderTopRightRadius: RADIUS.sheet,
          border: `1px solid ${GLASS.borderStrong}`,
          backgroundColor: SURFACE.l1,
          boxShadow: GLASS.shadow,
        }}
      >
        <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm }}>
          <h3
            className="min-w-0 truncate"
            style={{
              margin: 0,
              fontSize: TYPE.title2.size,
              fontWeight: TYPE.title2.weight,
              color: TEXT.primary,
            }}
          >
            Avance · {name}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar avance"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
            style={{
              borderColor: GLASS.border,
              backgroundColor: SURFACE.l2,
              color: TEXT.secondary,
              cursor: "pointer",
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div
            className="min-w-0 rounded-2xl border p-3 text-center"
            style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
          >
            <div style={{ fontSize: TYPE.caption.size, color: TEXT.tertiary }}>1RM est.</div>
            <div
              className="mt-1 truncate font-mono font-bold tabular-nums"
              style={{ fontSize: TYPE.headline.size, color: TEXT.primary }}
            >
              {best1RM != null ? `${Math.round(best1RM)} kg` : "—"}
            </div>
          </div>
          <div
            className="min-w-0 rounded-2xl border p-3 text-center"
            style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
          >
            <div style={{ fontSize: TYPE.caption.size, color: TEXT.tertiary }}>Peso máx.</div>
            <div
              className="mt-1 truncate font-mono font-bold tabular-nums"
              style={{ fontSize: TYPE.headline.size, color: TEXT.primary }}
            >
              {maxWeight != null ? `${maxWeight} kg` : "—"}
            </div>
          </div>
          <div
            className="min-w-0 rounded-2xl border p-3 text-center"
            style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
          >
            <div style={{ fontSize: TYPE.caption.size, color: TEXT.tertiary }}>Volumen</div>
            <div
              className="mt-1 truncate font-mono font-bold tabular-nums"
              style={{ fontSize: TYPE.headline.size, color: TEXT.primary }}
            >
              {hasData ? `${totalVolume.toLocaleString("es-MX")} kg` : "—"}
            </div>
          </div>
        </div>

        {!hasData ? (
          <div
            className="rounded-2xl border p-5 text-center"
            style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
          >
            <p className="m-0 text-sm font-medium" style={{ color: TEXT.secondary }}>
              Aún no hay historial registrado para este ejercicio.
            </p>
            <p className="mt-1 mb-0 text-xs" style={{ color: TEXT.tertiary }}>
              Completa tus primeras series para ver tu curva real de 1RM y volumen.
            </p>
          </div>
        ) : (
          <>
            <div
              className="rounded-2xl border p-3"
              style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
            >
              <div className="mb-1 flex items-center justify-between text-xs" style={{ color: TEXT.tertiary }}>
                <span>Tendencia 1RM estimado</span>
                <span className="font-mono tabular-nums" style={{ color: TEXT.secondary }}>
                  {coords.length} {coords.length === 1 ? "sesión" : "sesiones"}
                </span>
              </div>
              <svg viewBox="0 0 250 90" width="100%" height="90" preserveAspectRatio="none" aria-label="Curva de progresión real">
                <defs>
                  <linearGradient id="cronosAvanceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={ACCENT.base} stopOpacity="0.24" />
                    <stop offset="100%" stopColor={ACCENT.base} stopOpacity="0" />
                  </linearGradient>
                </defs>
                {areaPath && <path d={areaPath} fill="url(#cronosAvanceGrad)" />}
                {coords.length >= 2 && (
                  <path d={linePath} fill="none" stroke={ACCENT.base} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                )}
                {coords.map((pt, i) => (
                  <circle key={i} cx={pt.x} cy={pt.y} r="3.5" fill={ACCENT.base} />
                ))}
              </svg>
            </div>

            <h4
              style={{
                margin: `${SPACE.xs}px 0 0`,
                fontSize: TYPE.subhead.size,
                fontWeight: 600,
                color: TEXT.primary,
              }}
            >
              Últimas sesiones
            </h4>
            <div className="flex flex-col gap-2">
              {recent.map((h, i) => (
                <div
                  key={`${h.date}-${i}`}
                  className="rounded-xl border px-3 py-2.5"
                  style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
                >
                  <div className="text-xs font-medium" style={{ color: TEXT.tertiary }}>
                    {h.date}
                  </div>
                  <div
                    className="mt-0.5 font-mono text-xs font-semibold tabular-nums"
                    style={{ color: TEXT.primary }}
                  >
                    {h.sets
                      .map((s) => `${s.weight} kg × ${s.reps}${s.rpe != null ? ` @${s.rpe}` : ""}`)
                      .join(" · ")}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
