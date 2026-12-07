/**
 * CronosWrappedSheet.tsx — Vista mensual "Cronos Wrapped" con póster en HTML5 Canvas
 * (1080×1920) + Web Share API (o descarga PNG fallback) mostrando tonelaje comparado
 * con objetos reales, sesiones del mes y mejores marcas sin usar colores crudos.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Share2, Sparkles, X } from "lucide-react";
import { supabase } from "@lib/supabase";
import { ACCENT, GLASS, SCRIM, STATUS, SURFACE, TEXT, Z_INDEX } from "@/design/tokens";
import { hapticLight, hapticSuccess } from "@/lib/pwa/haptics";
import {
  buildMonthlyWrappedSummary,
  type WrappedLogSample,
} from "@/lib/workout/cronosWrappedEngine";

interface CronosWrappedSheetProps {
  isOpen: boolean;
  userId: string;
  onClose: () => void;
}

export function CronosWrappedSheet({ isOpen, userId, onClose }: CronosWrappedSheetProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [logs, setLogs] = useState<WrappedLogSample[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !userId) return;
    let active = true;
    setLoading(true);
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    void (async () => {
      try {
        const { data } = await supabase
          .from("workout_logs")
          .select("id, completed_at, completed_sets(weight, reps, is_warmup, exercises(name_es, body_part))")
          .eq("user_id", userId)
          .gte("completed_at", monthStart.toISOString())
          .order("completed_at", { ascending: false })
          .limit(60);

        if (!active) return;
        const rows = Array.isArray(data) ? data : [];
        const samples: WrappedLogSample[] = rows.map((row) => {
          const sets = Array.isArray(row.completed_sets) ? row.completed_sets : [];
          let volumeKg = 0;
          let bestExercise = "";
          let bestWeightKg = 0;
          let bestReps = 0;
          const muscles = new Set<string>();

          for (const s of sets) {
            if (s.is_warmup) continue;
            const w = Number(s.weight) || 0;
            const r = Number(s.reps) || 0;
            volumeKg += w * r;
            const ex = Array.isArray(s.exercises) ? s.exercises[0] : s.exercises;
            if (ex?.body_part) muscles.add(String(ex.body_part));
            if (w > bestWeightKg) {
              bestWeightKg = w;
              bestReps = r;
              bestExercise = String(ex?.name_es ?? "Serie destacada");
            }
          }

          return {
            id: String(row.id),
            completedAt: String(row.completed_at ?? new Date().toISOString()),
            volumeKg,
            muscles: [...muscles],
            bestExercise,
            bestWeightKg,
            bestReps,
          };
        });
        setLogs(samples);
      } catch {
        // Fail-silent offline or missing network.
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [isOpen, userId]);

  const summary = useMemo(() => buildMonthlyWrappedSummary(logs), [logs]);

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = 1080;
    const h = 1920;
    canvas.width = w;
    canvas.height = h;

    ctx.fillStyle = SURFACE.base;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = SURFACE.l1;
    ctx.fillRect(64, 96, w - 128, h - 192);
    ctx.strokeStyle = GLASS.borderStrong;
    ctx.lineWidth = 4;
    ctx.strokeRect(64, 96, w - 128, h - 192);

    ctx.fillStyle = ACCENT.base;
    ctx.font = "700 40px sans-serif";
    ctx.fillText("CRONOS GYM · WRAPPED MENSUAL", 120, 210);

    ctx.fillStyle = TEXT.primary;
    ctx.font = "700 84px sans-serif";
    ctx.fillText(summary.monthLabel.toUpperCase(), 120, 320);

    ctx.fillStyle = TEXT.secondary;
    ctx.font = "600 42px sans-serif";
    ctx.fillText("TONELAJE TOTAL MOVIDO", 120, 480);

    ctx.fillStyle = ACCENT.text;
    ctx.font = "700 120px monospace";
    ctx.fillText(`${summary.totalVolumeKg.toLocaleString("es-MX")} kg`, 120, 620);

    ctx.fillStyle = STATUS.warning.text;
    ctx.font = "600 44px sans-serif";
    ctx.fillText(summary.equivalence.headline.slice(0, 46), 120, 720);

    ctx.fillStyle = TEXT.secondary;
    ctx.font = "600 40px sans-serif";
    ctx.fillText("SESIONES", 120, 920);
    ctx.fillText("RACHA SEMANAL", 560, 920);

    ctx.fillStyle = TEXT.primary;
    ctx.font = "700 96px monospace";
    ctx.fillText(String(summary.sessionsCount), 120, 1030);
    ctx.fillText(`${summary.weeklyStreakEstimate} sem`, 560, 1030);

    ctx.fillStyle = TEXT.secondary;
    ctx.font = "600 40px sans-serif";
    ctx.fillText("MÚSCULOS PROTAGONISTAS", 120, 1220);

    const muscleLine =
      summary.topMuscles.length > 0
        ? summary.topMuscles.map((m) => `${m.muscle} (${m.count})`).join(" · ")
        : "Sigue registrando tus sesiones";
    ctx.fillStyle = TEXT.primary;
    ctx.font = "700 46px sans-serif";
    ctx.fillText(muscleLine.slice(0, 42), 120, 1300);

    if (summary.bestLift) {
      ctx.fillStyle = STATUS.success.text;
      ctx.font = "700 48px monospace";
      ctx.fillText(
        `MEJOR MARCA: ${summary.bestLift.exercise.slice(0, 22)} · ${summary.bestLift.weightKg} kg × ${summary.bestLift.reps}`,
        120,
        1500,
      );
    }

    ctx.fillStyle = TEXT.tertiary;
    ctx.font = "600 34px sans-serif";
    ctx.fillText("cronos.gym · Entrena inteligente", 120, 1730);
  }, [isOpen, summary]);

  const handleShare = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    hapticLight();
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const filename = `cronos-wrapped-${Date.now()}.png`;
      const file = new File([blob], filename, { type: "image/png" });
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        (!navigator.canShare || navigator.canShare({ files: [file] }))
      ) {
        try {
          await navigator.share({
            title: `Mi Cronos Wrapped · ${summary.monthLabel}`,
            text: summary.equivalence.headline,
            files: [file],
          });
          hapticSuccess();
          return;
        } catch {
          // User cancelled share; fallback to PNG download.
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      hapticSuccess();
    }, "image/png");
  }, [summary]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cronos Wrapped mensual"
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ zIndex: Z_INDEX.modal, backgroundColor: SCRIM.modal }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-3xl border p-4 shadow-2xl"
        style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.borderStrong }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={18} style={{ color: ACCENT.base }} aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold" style={{ color: TEXT.primary }}>
                Cronos Wrapped · {summary.monthLabel}
              </h3>
              <p className="font-mono text-xs tabular-nums" style={{ color: TEXT.secondary }}>
                {loading
                  ? "Calculando tu mes…"
                  : `${summary.sessionsCount} sesiones · ${summary.totalVolumeKg.toLocaleString("es-MX")} kg`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Cronos Wrapped"
            className="flex h-11 w-11 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
            style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <p
          className="rounded-xl border px-3 py-2 text-xs font-semibold"
          style={{
            backgroundColor: STATUS.warning.muted,
            borderColor: STATUS.warning.border,
            color: STATUS.warning.text,
          }}
        >
          {summary.equivalence.headline}
        </p>

        <div className="flex justify-center">
          <canvas
            ref={canvasRef}
            className="max-h-72 w-auto rounded-2xl border"
            style={{ borderColor: GLASS.border }}
          />
        </div>

        <button
          type="button"
          onClick={() => void handleShare()}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-transform active:scale-[0.98]"
          style={{ backgroundColor: ACCENT.base, color: TEXT.onAccent }}
        >
          {typeof navigator !== "undefined" && typeof navigator.share === "function" ? (
            <Share2 size={16} aria-hidden="true" />
          ) : (
            <Download size={16} aria-hidden="true" />
          )}
          <span>Compartir Story / Descargar PNG</span>
        </button>
      </div>
    </div>
  );
}
