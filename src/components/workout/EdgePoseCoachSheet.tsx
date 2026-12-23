/**
 * EdgePoseCoachSheet.tsx — Real-time on-device Pose Estimation (MediaPipe PoseLandmarker Lite),
 * 33-landmark skeleton vector overlay and biomechanical rep validator ("Cuenta / No cuenta").
 *
 * 100% local in browser: zero video frames or landmarks leave the device.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Camera,
  CheckCircle2,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import { AppleSelect } from "@/components/ui/AppleSelect";
import { ACCENT, GLASS, SCRIM, STATUS, SURFACE, TEXT, Z_INDEX } from "@/design/tokens";
import { useWakeLock } from "@/hooks/useWakeLock";
import { playBeep } from "@/lib/audio";
import type { MovementPattern } from "@/lib/catalog/types";
import { checkEdgePoseCapabilities } from "@/lib/ai/edgePoseEngine";
import {
  createMediaPipePoseRuntime,
  type MediaPipePoseRuntime,
} from "@/lib/ai/mediapipePoseRuntime";
import { OneEuroFilter } from "@/lib/ai/oneEuroFilter";
import {
  BIOMECH_MODE_OPTIONS,
  BIOMECH_SPECS,
  angleBetweenDeg,
  createBiomechJudgeState,
  resolveBiomechMode,
  selectActiveTriplet,
  stepBiomechJudge,
  type BiomechExerciseMode,
  type BiomechJudgeState,
  type JudgeStrictness,
} from "@/lib/ai/poseBiomechanics";
import { renderPoseOverlay } from "@/lib/ai/poseCanvasRenderer";
import { hapticLight, hapticMedium, hapticSuccess } from "@/lib/pwa/haptics";

export interface EdgePoseCoachSheetProps {
  isOpen: boolean;
  exerciseName: string;
  movementPattern?: MovementPattern | string | null;
  activeSetNumber?: number | null;
  onClose: () => void;
  onApplyReps?: (reps: number) => void;
}

const MIN_INFERENCE_INTERVAL_MS = 42; // ~24 FPS cap to save battery/thermals
const UI_SYNC_INTERVAL_MS = 160; // <= 6 Hz React HUD updates unless state transitions

export function EdgePoseCoachSheet({
  isOpen,
  exerciseName,
  movementPattern,
  activeSetNumber = null,
  onClose,
  onApplyReps,
}: EdgePoseCoachSheetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const runtimeRef = useRef<MediaPipePoseRuntime | null>(null);
  const angleFilterRef = useRef<OneEuroFilter>(new OneEuroFilter());
  const judgeRef = useRef<BiomechJudgeState>(
    createBiomechJudgeState(resolveBiomechMode(movementPattern, exerciseName)),
  );
  const lastInferenceMsRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastUiSyncMsRef = useRef<number>(0);
  const viewportRef = useRef<{ width: number; height: number }>({ width: 320, height: 426 });

  const capabilities = useMemo(() => checkEdgePoseCapabilities(), []);
  const initialMode = useMemo(
    () => resolveBiomechMode(movementPattern, exerciseName),
    [movementPattern, exerciseName],
  );
  const [mode, setMode] = useState<BiomechExerciseMode>(initialMode);
  const [strictness, setStrictness] = useState<JudgeStrictness>("guided");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [judge, setJudge] = useState<BiomechJudgeState>(() =>
    createBiomechJudgeState(initialMode, "guided"),
  );
  const [loadingStatus, setLoadingStatus] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [delegateLabel, setDelegateLabel] = useState<"GPU" | "CPU" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const facingModeRef = useRef(facingMode);
  facingModeRef.current = facingMode;

  useWakeLock(running);

  const resetJudge = useCallback(
    (nextMode: BiomechExerciseMode, nextStrictness: JudgeStrictness) => {
      angleFilterRef.current.reset();
      const fresh = createBiomechJudgeState(nextMode, nextStrictness);
      judgeRef.current = fresh;
      setJudge(fresh);
    },
    [],
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (runtimeRef.current) {
      runtimeRef.current.close();
      runtimeRef.current = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setLoadingStatus(null);
    setRunning(false);
  }, []);

  // Sync mode when exercise changes while closed
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return undefined;
    }
    resetJudge(mode, strictness);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        stopCamera();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      stopCamera();
    };
  }, [isOpen, mode, strictness, onClose, resetJudge, stopCamera]);

  // Keep canvas buffer sized cleanly via ResizeObserver (zero per-frame re-allocations)
  useEffect(() => {
    if (!isOpen) return undefined;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const cssW = Math.max(1, Math.round(rect.width));
      const cssH = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewportRef.current = { width: cssW, height: cssH };
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    syncSize();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(syncSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [isOpen]);

  const startTracking = useCallback(
    async (targetFacing: "user" | "environment" = facingModeRef.current) => {
      if (!capabilities.supported) {
        setErrorMsg(capabilities.reason ?? "Dispositivo no compatible con Pose AI.");
        return;
      }
      stopCamera();
      hapticLight();
      setErrorMsg(null);
      setLoadingStatus("Solicitando cámara local…");

      try {
        const [stream, runtime] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: 640 },
              height: { ideal: 480 },
              frameRate: { ideal: 30, max: 30 },
            },
            audio: false,
          }),
          createMediaPipePoseRuntime((status) => setLoadingStatus(status)),
        ]);

        streamRef.current = stream;
        runtimeRef.current = runtime;
        setDelegateLabel(runtime.delegate);
        setLoadingStatus(null);

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        resetJudge(mode, strictness);
        lastInferenceMsRef.current = 0;
        lastVideoTimeRef.current = -1;
        lastUiSyncMsRef.current = 0;
        setRunning(true);

        const tick = (nowMs: number) => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          const rt = runtimeRef.current;

          if (
            video &&
            canvas &&
            rt &&
            video.readyState >= 2 &&
            video.videoWidth > 0 &&
            nowMs - lastInferenceMsRef.current >= MIN_INFERENCE_INTERVAL_MS &&
            video.currentTime !== lastVideoTimeRef.current
          ) {
            lastInferenceMsRef.current = nowMs;
            lastVideoTimeRef.current = video.currentTime;

            const landmarks = rt.detectForVideo(video, nowMs);
            const prev = judgeRef.current;
            let smoothedAngle: number | undefined;

            if (landmarks && landmarks.length >= 29) {
              const { triplet, visibility } = selectActiveTriplet(
                landmarks,
                prev.mode,
                prev.activeSide,
                prev.lastSideSwitchMs,
                nowMs,
              );
              if (visibility >= 0.55) {
                const rawAngle = angleBetweenDeg(
                  landmarks[triplet.a],
                  landmarks[triplet.b],
                  landmarks[triplet.c],
                );
                smoothedAngle = angleFilterRef.current.filter(rawAngle, nowMs);
              }
            }

            const next = stepBiomechJudge(prev, landmarks, nowMs, smoothedAngle);
            judgeRef.current = next;

            if (next.validReps > prev.validReps) {
              hapticSuccess();
              if (soundEnabledRef.current) playBeep(784, 85);
            } else if (next.missedReps > prev.missedReps) {
              hapticMedium();
              if (soundEnabledRef.current) playBeep(260, 120);
            }

            const ctx = canvas.getContext("2d");
            if (ctx) {
              renderPoseOverlay(
                ctx,
                landmarks,
                next,
                {
                  videoWidth: video.videoWidth,
                  videoHeight: video.videoHeight,
                  canvasWidth: viewportRef.current.width,
                  canvasHeight: viewportRef.current.height,
                  mirrored: facingModeRef.current === "user",
                },
                nowMs,
              );
            }

            const stateChanged =
              next.validReps !== prev.validReps ||
              next.missedReps !== prev.missedReps ||
              next.phase !== prev.phase ||
              next.activeFault !== prev.activeFault;
            if (stateChanged || nowMs - lastUiSyncMsRef.current >= UI_SYNC_INTERVAL_MS) {
              lastUiSyncMsRef.current = nowMs;
              setJudge(next);
            }
          }

          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.toLowerCase().includes("permission") || msg.toLowerCase().includes("denied")) {
          setErrorMsg(
            "Permiso de cámara denegado. Habilita el acceso a cámara en los ajustes del navegador.",
          );
        } else {
          setErrorMsg(
            "No se pudo iniciar la cámara o el modelo local de postura. Verifica tu conexión inicial o permisos.",
          );
        }
        stopCamera();
      }
    },
    [capabilities, mode, resetJudge, stopCamera, strictness],
  );

  const toggleFacingMode = () => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    facingModeRef.current = next;
    if (running) {
      void startTracking(next);
    }
  };

  if (!isOpen) return null;

  const spec = BIOMECH_SPECS[mode];
  const lastVerdict = judge.lastVerdict;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Juez Biomecánico Pose AI"
      className="fixed inset-0 flex items-end justify-center p-3 sm:items-center sm:p-4"
      style={{
        zIndex: Z_INDEX.modal,
        backgroundColor: SCRIM.modal,
        backdropFilter: GLASS.blurPlain12,
        WebkitBackdropFilter: GLASS.blurPlain12,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-3 overflow-y-auto rounded-3xl border p-4 shadow-2xl"
        style={{
          backgroundColor: SURFACE.l1,
          borderColor: GLASS.borderStrong,
          maxHeight: "90vh",
          paddingBottom: "max(16px, env(safe-area-inset-bottom))",
        }}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Activity size={18} style={{ color: ACCENT.base, flexShrink: 0 }} aria-hidden="true" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate text-sm font-bold" style={{ color: TEXT.primary }}>
                  Postura IA · {exerciseName}
                </h3>
                {delegateLabel && (
                  <span
                    className="shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold"
                    style={{ backgroundColor: STATUS.success.muted, color: STATUS.success.text }}
                  >
                    {delegateLabel}
                  </span>
                )}
              </div>
              <p className="truncate text-xs" style={{ color: TEXT.secondary }}>
                Esqueleto 33 puntos · 100% local en tu dispositivo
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

        {/* Mode + Strictness Controls */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <AppleSelect
            ariaLabel="Patrón biomecánico"
            value={mode}
            onChange={(v) => setMode(v as BiomechExerciseMode)}
            options={BIOMECH_MODE_OPTIONS}
          />
          <button
            type="button"
            onClick={() => setStrictness((s) => (s === "guided" ? "strict" : "guided"))}
            aria-pressed={strictness === "strict"}
            className="h-11 shrink-0 rounded-xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: strictness === "strict" ? ACCENT.subtle : SURFACE.l2,
              borderColor: strictness === "strict" ? ACCENT.border : GLASS.border,
              color: strictness === "strict" ? ACCENT.text : TEXT.primary,
            }}
          >
            {strictness === "strict" ? "Estricto" : "Guiado"}
          </button>
        </div>

        {/* Camera + Real-Time Vector Skeleton Viewport */}
        <div
          ref={containerRef}
          className="relative aspect-[3/4] max-h-[46vh] w-full overflow-hidden rounded-2xl border"
          style={{ backgroundColor: SURFACE.base, borderColor: GLASS.border }}
        >
          <video
            ref={videoRef}
            muted
            playsInline
            autoPlay
            className="h-full w-full object-cover"
            style={{
              transform: facingMode === "user" ? "scaleX(-1)" : undefined,
            }}
          />
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {/* Top overlay controls: flip camera, sound, reset */}
          <div className="absolute right-2 top-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleFacingMode}
              aria-label="Cambiar cámara frontal o trasera"
              className="flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-transform active:scale-[0.96]"
              style={{
                backgroundColor: SURFACE.overlay,
                borderColor: GLASS.borderStrong,
                color: TEXT.primary,
              }}
            >
              <RefreshCw size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              aria-label={soundEnabled ? "Silenciar avisos de audio" : "Activar avisos de audio"}
              className="flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-transform active:scale-[0.96]"
              style={{
                backgroundColor: SURFACE.overlay,
                borderColor: GLASS.borderStrong,
                color: soundEnabled ? TEXT.primary : TEXT.tertiary,
              }}
            >
              {soundEnabled ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
            </button>
            {running && (judge.validReps > 0 || judge.missedReps > 0) && (
              <button
                type="button"
                onClick={() => resetJudge(mode, strictness)}
                aria-label="Reiniciar conteo"
                className="flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-transform active:scale-[0.96]"
                style={{
                  backgroundColor: SURFACE.overlay,
                  borderColor: GLASS.borderStrong,
                  color: TEXT.primary,
                }}
              >
                <RotateCcw size={16} aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Idle / Loading prompt inside viewport */}
          {!running && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
              <Camera size={28} style={{ color: TEXT.tertiary }} aria-hidden="true" />
              <p className="m-0 text-xs font-semibold" style={{ color: TEXT.primary }}>
                {loadingStatus ?? spec.cameraHint}
              </p>
              <p className="m-0 text-[11px]" style={{ color: TEXT.tertiary }}>
                Vectores en vivo · valida rango completo ({spec.validTargetDeg}°) sin enviar video
              </p>
            </div>
          )}

          {/* Live verdict pill at bottom of viewport */}
          {running && lastVerdict && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
              <div
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md"
                style={{
                  backgroundColor:
                    lastVerdict.kind === "valid" ? STATUS.success.muted : ACCENT.subtle,
                  borderColor:
                    lastVerdict.kind === "valid" ? STATUS.success.border : ACCENT.border,
                  color: lastVerdict.kind === "valid" ? STATUS.success.text : ACCENT.text,
                }}
              >
                {lastVerdict.kind === "valid" ? (
                  <CheckCircle2 size={14} className="shrink-0" aria-hidden="true" />
                ) : (
                  <XCircle size={14} className="shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{lastVerdict.reason}</span>
              </div>
            </div>
          )}
        </div>

        {/* Live Telemetry HUD */}
        <div
          className="grid grid-cols-3 gap-2 rounded-2xl border p-3"
          style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
        >
          <div className="text-center">
            <span className="text-[11px]" style={{ color: TEXT.tertiary }}>
              Válidas
            </span>
            <p
              className="m-0 font-mono text-2xl font-bold tabular-nums"
              style={{ color: STATUS.success.text }}
            >
              {judge.validReps}
            </p>
          </div>
          <div className="text-center">
            <span className="text-[11px]" style={{ color: TEXT.tertiary }}>
              No contaron
            </span>
            <p
              className="m-0 font-mono text-2xl font-bold tabular-nums"
              style={{ color: judge.missedReps > 0 ? ACCENT.text : TEXT.secondary }}
            >
              {judge.missedReps}
            </p>
          </div>
          <div className="text-center">
            <span className="text-[11px]" style={{ color: TEXT.tertiary }}>
              Ángulo
            </span>
            <p
              className="m-0 font-mono text-2xl font-bold tabular-nums"
              style={{ color: TEXT.primary }}
            >
              {judge.currentAngleDeg != null ? `${judge.currentAngleDeg}°` : "—"}
            </p>
          </div>
        </div>

        <p className="m-0 text-xs font-medium" style={{ color: errorMsg ? ACCENT.text : TEXT.secondary }}>
          {errorMsg || capabilities.reason || judge.cue}
        </p>

        {/* Primary Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={(!capabilities.supported && !running) || Boolean(loadingStatus)}
            onClick={() => (running ? stopCamera() : void startTracking())}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-xs font-bold transition-transform active:scale-[0.98] disabled:opacity-40"
            style={{
              backgroundColor: running ? SURFACE.l2 : ACCENT.base,
              color: running ? TEXT.primary : TEXT.onAccent,
              border: `1px solid ${running ? GLASS.border : ACCENT.border}`,
            }}
          >
            {running ? <Square size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
            <span>
              {loadingStatus
                ? "Cargando…"
                : running
                  ? "Detener cámara"
                  : "Iniciar cámara + vectores"}
            </span>
          </button>

          {onApplyReps && judge.validReps > 0 && (
            <button
              type="button"
              onClick={() => {
                onApplyReps(judge.validReps);
                onClose();
              }}
              className="h-12 shrink-0 rounded-2xl border px-3.5 font-mono text-xs font-bold tabular-nums transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: STATUS.success.muted,
                borderColor: STATUS.success.border,
                color: STATUS.success.text,
              }}
            >
              Aplicar {judge.validReps}
              {activeSetNumber ? ` → S${activeSetNumber}` : " reps"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
