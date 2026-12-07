/**
 * EdgePoseCoachSheet.tsx — FASE 5 (Lazy-Loaded + BETA): Análisis de postura y conteo
 * de repeticiones en vivo 100% en navegador con modo fail-silent si falta cámara o WebGL.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, AlertTriangle, Play, Square, X } from "lucide-react";
import { AppleSelect } from "@/components/ui/AppleSelect";
import { ACCENT, GLASS, SCRIM, STATUS, SURFACE, TEXT, Z_INDEX } from "@/design/tokens";
import {
  checkEdgePoseCapabilities,
  createRepCounterState,
  loadOptionalPoseRuntime,
  stepRepCounter,
  type EdgePoseRuntimeHandle,
  type PoseExerciseMode,
} from "@/lib/ai/edgePoseEngine";
import { hapticLight, hapticSuccess } from "@/lib/pwa/haptics";

export interface EdgePoseCoachSheetProps {
  isOpen: boolean;
  exerciseName: string;
  onClose: () => void;
  onApplyReps?: (reps: number) => void;
}

const MODE_OPTIONS: { value: PoseExerciseMode; label: string }[] = [
  { value: "squat", label: "Sentadilla / Bisagra" },
  { value: "press", label: "Press / Empuje" },
  { value: "curl", label: "Curl / Flexión" },
];

export function EdgePoseCoachSheet({
  isOpen,
  exerciseName,
  onClose,
  onApplyReps,
}: EdgePoseCoachSheetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const runtimeRef = useRef<EdgePoseRuntimeHandle | null>(null);
  const prevLumaRef = useRef<number | null>(null);

  const capabilities = useMemo(() => checkEdgePoseCapabilities(), []);
  const [mode, setMode] = useState<PoseExerciseMode>("squat");
  const [counter, setCounter] = useState(() => createRepCounterState("squat"));
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setRunning(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return undefined;
    }
    setCounter(createRepCounterState(mode));
    return () => {
      stopCamera();
    };
  }, [isOpen, mode, stopCamera]);

  const startTracking = async () => {
    if (!capabilities.supported) {
      setErrorMsg(capabilities.reason ?? "Dispositivo no compatible con Pose AI.");
      return;
    }
    hapticLight();
    setErrorMsg(null);
    try {
      const [stream, runtime] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        }),
        loadOptionalPoseRuntime(),
      ]);
      streamRef.current = stream;
      runtimeRef.current = runtime;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setRunning(true);

      const tick = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const rt = runtimeRef.current;
        if (video && canvas && rt && video.readyState >= 2) {
          const w = video.videoWidth || 320;
          const h = video.videoHeight || 240;
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const { angleDeg, nextLuma } = rt.estimateFrameAngle(ctx, w, h, prevLumaRef.current);
            prevLumaRef.current = nextLuma;

            // Guía visual biomecánica en el canvas
            ctx.strokeStyle = ACCENT.base;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(w * 0.35, h * 0.28);
            ctx.lineTo(w * 0.45, h * 0.55);
            ctx.lineTo(w * 0.38, h * 0.82);
            ctx.stroke();

            setCounter((prev) => {
              const next = stepRepCounter(prev, angleDeg);
              if (next.reps > prev.reps) hapticSuccess();
              return next;
            });
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setErrorMsg("Permiso de cámara denegado o no disponible.");
      stopCamera();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edge AI Pose Coach BETA"
      className="fixed inset-0 flex items-end justify-center p-4"
      style={{ zIndex: Z_INDEX.modal, backgroundColor: SCRIM.modal }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-3 rounded-3xl border p-4 shadow-2xl"
        style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.borderStrong }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Activity size={18} style={{ color: ACCENT.base }} aria-hidden="true" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="truncate text-sm font-bold" style={{ color: TEXT.primary }}>
                  Edge Pose AI · {exerciseName}
                </h3>
                <span
                  className="rounded-full px-2 py-0.5 font-mono text-xs font-bold"
                  style={{ backgroundColor: STATUS.warning.muted, color: STATUS.warning.text }}
                >
                  BETA
                </span>
              </div>
              <p className="text-xs" style={{ color: TEXT.secondary }}>
                Procesamiento local en dispositivo · Sin costo de servidor
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Pose AI"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
            style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div
          className="flex items-start gap-2 rounded-xl border p-2.5 text-xs"
          style={{
            backgroundColor: STATUS.warning.muted,
            borderColor: STATUS.warning.border,
            color: STATUS.warning.text,
          }}
        >
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Función experimental BETA: el video nunca sale de tu teléfono y puede degradarse con
            poca luz.
          </span>
        </div>

        <AppleSelect
          ariaLabel="Patrón biomecánico"
          value={mode}
          onChange={(v) => setMode(v as PoseExerciseMode)}
          options={MODE_OPTIONS}
        />

        <div
          className="relative overflow-hidden rounded-2xl border"
          style={{ backgroundColor: SURFACE.base, borderColor: GLASS.border }}
        >
          <video ref={videoRef} muted playsInline className="hidden" />
          <canvas ref={canvasRef} className="aspect-[4/3] w-full object-cover" />
          <div className="grid grid-cols-2 gap-2 border-t p-3" style={{ borderColor: GLASS.border }}>
            <div>
              <span className="text-xs" style={{ color: TEXT.secondary }}>
                Reps detectadas
              </span>
              <p className="font-mono text-xl font-bold tabular-nums" style={{ color: TEXT.primary }}>
                {counter.reps}
              </p>
            </div>
            <div>
              <span className="text-xs" style={{ color: TEXT.secondary }}>
                Ángulo / Fase
              </span>
              <p className="font-mono text-sm font-bold tabular-nums" style={{ color: ACCENT.text }}>
                {counter.lastAngleDeg ?? "—"}° · {counter.phase.toUpperCase()}
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs font-medium" style={{ color: TEXT.secondary }}>
          {errorMsg || capabilities.reason || counter.cue}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!capabilities.supported && !running}
            onClick={() => (running ? stopCamera() : void startTracking())}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-transform active:scale-[0.98] disabled:opacity-40"
            style={{
              backgroundColor: running ? SURFACE.l2 : ACCENT.base,
              color: running ? TEXT.primary : TEXT.onAccent,
            }}
          >
            {running ? <Square size={14} /> : <Play size={14} />}
            <span>{running ? "Detener análisis" : "Iniciar cámara local"}</span>
          </button>

          {onApplyReps && counter.reps > 0 && (
            <button
              type="button"
              onClick={() => {
                onApplyReps(counter.reps);
                onClose();
              }}
              className="h-11 rounded-xl border px-3 font-mono text-xs font-bold tabular-nums transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: STATUS.success.muted,
                borderColor: STATUS.success.border,
                color: STATUS.success.text,
              }}
            >
              Usar {counter.reps} reps
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
