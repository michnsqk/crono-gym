import { useEffect, useState } from "react";
import { ChevronRight, Sparkles, X, Zap } from "lucide-react";
import { ACCENT, GLASS, SCRIM, STATUS, SURFACE, TEXT, Z_INDEX } from "@/design/tokens";
import type { SessionCheckinInput } from "@/hooks/useProfile";

const SLEEP_CHOICES = [5, 6, 7, 8, 9] as const;
const JOINT_TAGS = ["Ninguna", "Hombro", "Rodilla", "Lumbar"] as const;

export interface PreWorkoutCheckinCardProps {
  onSave: (input: SessionCheckinInput) => Promise<boolean>;
  onDismiss: () => void;
  onApplyRecoveryLoad: () => void;
}

export function PreWorkoutCheckinCard({
  onSave,
  onDismiss,
  onApplyRecoveryLoad,
}: PreWorkoutCheckinCardProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [energy, setEnergy] = useState(4);
  const [sleepHours, setSleepHours] = useState(7);
  const [soreness, setSoreness] = useState(2);
  const [discomfort, setDiscomfort] = useState<string>("Ninguna");
  const [saving, setSaving] = useState(false);
  const [savedRecoveryMode, setSavedRecoveryMode] = useState(false);

  const isLowReadiness = energy <= 2 || sleepHours < 6 || soreness >= 4;

  useEffect(() => {
    if (!sheetOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSheetOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sheetOpen]);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const notes = discomfort !== "Ninguna" ? `Molestia: ${discomfort}` : null;
      await onSave({ energy, sleepHours, soreness, notes });
      if (isLowReadiness) {
        setSavedRecoveryMode(true);
      } else {
        setSheetOpen(false);
        onDismiss();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {/* Collapsed 1-line non-invasive banner so exercise & sets appear first */}
      <div
        aria-label="Banner de check-in rápido"
        className="flex h-10 w-full items-center gap-2 rounded-2xl border border-white/10 px-3"
        style={{ backgroundColor: "#141416" }}
      >
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label="Abrir check-in rápido de 5 segundos"
          className="flex min-w-0 flex-1 items-center gap-2 text-left transition-opacity duration-150 active:opacity-75"
          style={{
            background: "transparent",
            border: "none",
            padding: 0,
            cursor: "pointer",
          }}
        >
          <Zap
            size={13}
            strokeWidth={2.2}
            aria-hidden="true"
            style={{ color: ACCENT.base, flexShrink: 0 }}
          />
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-white">
            {savedRecoveryMode ? "Ajuste de descarga disponible (-10%)" : "Check-in rápido (5s)"}
          </span>
          <ChevronRight size={14} className="shrink-0 text-neutral-400" aria-hidden="true" />
        </button>

        <span aria-hidden="true" className="h-4 w-px shrink-0 bg-white/10" />

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Omitir check-in previo"
          className="shrink-0 rounded-lg px-1.5 py-1 text-[11px] font-medium text-neutral-400 transition-colors active:text-white"
          style={{
            background: "transparent",
            border: "none",
            cursor: "pointer",
          }}
        >
          Omitir
        </button>
      </div>

      {/* Quick iOS bottom sheet when tapped */}
      {sheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            savedRecoveryMode ? "Ajuste automático por check-in" : "Check-in rápido pre-entreno"
          }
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
          onClick={() => setSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-3xl border border-white/15 p-4 shadow-2xl"
            style={{
              backgroundColor: SURFACE.l1,
              maxWidth: 460,
              maxHeight: "85vh",
              overflowY: "auto",
              paddingBottom: "max(16px, env(safe-area-inset-bottom))",
            }}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />

            {savedRecoveryMode ? (
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <Sparkles
                      size={17}
                      style={{ color: ACCENT.text, flexShrink: 0, marginTop: 2 }}
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-bold text-white" style={{ margin: 0 }}>
                        Check-in guardado · Hoy conviene autorregular
                      </p>
                      <p className="mt-1 text-xs leading-relaxed" style={{ color: TEXT.secondary }}>
                        Reportaste energía baja, poco sueño o fatiga alta. Si quieres, bajamos 10%
                        tus cargas de hoy.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Cerrar recomendación de recuperación"
                    onClick={() => {
                      setSheetOpen(false);
                      onDismiss();
                    }}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 text-neutral-300"
                    style={{ backgroundColor: "rgba(255, 255, 255, 0.06)" }}
                  >
                    <X size={15} />
                  </button>
                </div>
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onApplyRecoveryLoad();
                      setSheetOpen(false);
                      onDismiss();
                    }}
                    className="h-11 w-full rounded-2xl text-xs font-bold text-white transition-transform duration-150 active:scale-[0.98]"
                    style={{ backgroundColor: ACCENT.base }}
                  >
                    Aplicar -10% de descarga hoy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSheetOpen(false);
                      onDismiss();
                    }}
                    className="h-10 w-full rounded-2xl px-3 text-xs font-semibold text-neutral-300 transition-transform duration-150 active:scale-[0.98]"
                    style={{
                      backgroundColor: SURFACE.sunken,
                      border: `1px solid ${GLASS.border}`,
                    }}
                  >
                    Mantener cargas
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Zap size={15} style={{ color: ACCENT.base }} aria-hidden="true" />
                    <span className="text-sm font-bold text-white">
                      Check-in 5s · ¿Cómo llegaste hoy?
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSheetOpen(false)}
                    aria-label="Cerrar check-in"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 text-neutral-300"
                    style={{ backgroundColor: "rgba(255, 255, 255, 0.06)" }}
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="mt-3.5 space-y-3">
                  <div>
                    <span className="text-xs" style={{ color: TEXT.secondary }}>
                      Energía (1–5)
                    </span>
                    <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setEnergy(n)}
                          className="h-9 rounded-xl font-mono text-xs font-bold"
                          style={{
                            backgroundColor: energy === n ? ACCENT.base : SURFACE.sunken,
                            border: `1px solid ${energy === n ? ACCENT.base : GLASS.border}`,
                            color: TEXT.primary,
                          }}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-xs" style={{ color: TEXT.secondary }}>
                      Sueño (horas)
                    </span>
                    <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                      {SLEEP_CHOICES.map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setSleepHours(h)}
                          className="h-9 rounded-xl font-mono text-xs font-bold"
                          style={{
                            backgroundColor: sleepHours === h ? ACCENT.base : SURFACE.sunken,
                            border: `1px solid ${sleepHours === h ? ACCENT.base : GLASS.border}`,
                            color: TEXT.primary,
                          }}
                        >
                          {h === 9 ? "9+" : `${h}h`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-xs" style={{ color: TEXT.secondary }}>
                      Fatiga / dolor (1–5)
                    </span>
                    <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setSoreness(n)}
                          className="h-9 rounded-xl font-mono text-xs font-bold"
                          style={{
                            backgroundColor:
                              soreness === n
                                ? n >= 4
                                  ? STATUS.warning.base
                                  : ACCENT.base
                                : SURFACE.sunken,
                            border: `1px solid ${soreness === n ? ACCENT.base : GLASS.border}`,
                            color: TEXT.primary,
                          }}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-xs" style={{ color: TEXT.secondary }}>
                      Molestia articular
                    </span>
                    <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                      {JOINT_TAGS.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setDiscomfort(tag)}
                          className="h-9 truncate rounded-xl px-1.5 text-xs font-semibold"
                          style={{
                            backgroundColor: discomfort === tag ? ACCENT.subtle : SURFACE.sunken,
                            border: `1px solid ${discomfort === tag ? ACCENT.border : GLASS.border}`,
                            color: discomfort === tag ? ACCENT.text : TEXT.secondary,
                          }}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave()}
                    className="h-11 w-full rounded-2xl text-xs font-bold text-white transition-transform duration-150 active:scale-[0.98]"
                    style={{ backgroundColor: ACCENT.base }}
                  >
                    {saving ? "Guardando…" : "Guardar check-in y entrenar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSheetOpen(false);
                      onDismiss();
                    }}
                    className="h-9 w-full rounded-xl text-xs font-medium text-neutral-400"
                    style={{ background: "transparent", border: "none", cursor: "pointer" }}
                  >
                    Omitir por hoy
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
