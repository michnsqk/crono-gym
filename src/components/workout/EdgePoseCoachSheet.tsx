/**
 * EdgePoseCoachSheet.tsx — Next-level on-device Pose Estimation & Vector Rep Judge (v2).
 *
 * Features:
 * - Real MediaPipe PoseLandmarker (Lite or Full 3D) with 33-landmark One-Euro smoothing
 * - Perspective-invariant 3D `worldLandmarks` angles + 10 gym exercise families
 * - Glowing bar/hip trajectory ribbon, target-angle radar ray, torso plumb line & framing brackets
 * - Live bilateral symmetry (L/R%), technique quality score (0-100%), tempo (ecc/conc) & Rep Timeline
 * - Optional Spanish Voice Coach (Web Speech API) + WebAudio chimes + Haptics + Wake Lock
 * - 100% local in browser: zero video frames or landmarks leave the device
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  BrainCircuit,
  Camera,
  CheckCircle2,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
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
import { stripExerciseTags } from "@/lib/ai/cronosIntelligence";
import {
  createMediaPipePoseRuntime,
  type MediaPipePoseRuntime,
  type PoseModelQuality,
} from "@/lib/ai/mediapipePoseRuntime";
import { OneEuroFilter, PoseLandmarkSmoother } from "@/lib/ai/oneEuroFilter";
import { requestPoseAiCoaching } from "@/lib/ai/poseAiFeedback";
import {
  BIOMECH_MODE_OPTIONS,
  BIOMECH_SPECS,
  angleBetween3DDeg,
  angleBetweenDeg,
  createBiomechJudgeState,
  resolveBiomechMode,
  selectActiveTriplet,
  stepBiomechJudge,
  type BiomechExerciseMode,
  type BiomechJudgeState,
  type JudgeStrictness,
} from "@/lib/ai/poseBiomechanics";
import {
  projectLandmark,
  renderPoseOverlay,
  type TrailSample,
} from "@/lib/ai/poseCanvasRenderer";
import { hapticLight, hapticMedium, hapticSuccess } from "@/lib/pwa/haptics";

export interface EdgePoseCoachSheetProps {
  isOpen: boolean;
  exerciseName: string;
  movementPattern?: MovementPattern | string | null;
  activeSetNumber?: number | null;
  initialModeOverride?: BiomechExerciseMode | null;
  biomechanicsHint?: string | null;
  onClose: () => void;
  onApplyReps?: (reps: number) => void;
}

const MIN_INFERENCE_INTERVAL_MS = 34; // ~30 FPS cap for smooth vectors without overheating
const UI_SYNC_INTERVAL_MS = 140;
const MAX_TRAIL_POINTS = 28;

function speakCoachCue(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "es-MX";
    utter.rate = 1.15;
    utter.pitch = 1.0;
    utter.volume = 0.85;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}

export function EdgePoseCoachSheet({
  isOpen,
  exerciseName,
  movementPattern,
  activeSetNumber = null,
  initialModeOverride = null,
  biomechanicsHint = null,
  onClose,
  onApplyReps,
}: EdgePoseCoachSheetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const runtimeRef = useRef<MediaPipePoseRuntime | null>(null);
  const angleFilterRef = useRef<OneEuroFilter>(new OneEuroFilter({ minCutoff: 1.5, beta: 0.02 }));
  const landmarkSmootherRef = useRef<PoseLandmarkSmoother>(new PoseLandmarkSmoother());
  const trailRef = useRef<TrailSample[]>([]);
  const judgeRef = useRef<BiomechJudgeState>(
    createBiomechJudgeState(initialModeOverride ?? resolveBiomechMode(movementPattern, exerciseName)),
  );
  const lastInferenceMsRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastUiSyncMsRef = useRef<number>(0);
  const fpsCounterRef = useRef<{ frames: number; sinceMs: number; fps: number }>({
    frames: 0,
    sinceMs: 0,
    fps: 0,
  });
  const viewportRef = useRef<{ width: number; height: number }>({ width: 320, height: 426 });

  const capabilities = useMemo(() => checkEdgePoseCapabilities(), []);
  const initialMode = useMemo(
    () => initialModeOverride ?? resolveBiomechMode(movementPattern, exerciseName),
    [initialModeOverride, movementPattern, exerciseName],
  );
  const [mode, setMode] = useState<BiomechExerciseMode>(initialMode);
  const [strictness, setStrictness] = useState<JudgeStrictness>("guided");
  const [modelQuality, setModelQuality] = useState<PoseModelQuality>("lite");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [expandedView, setExpandedView] = useState(false);
  const [judge, setJudge] = useState<BiomechJudgeState>(() =>
    createBiomechJudgeState(initialMode, "guided"),
  );
  const [liveFps, setLiveFps] = useState<number>(0);
  const [loadingStatus, setLoadingStatus] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [delegateLabel, setDelegateLabel] = useState<"GPU" | "CPU" | null>(null);
  const [activeQualityLabel, setActiveQualityLabel] = useState<PoseModelQuality | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiDiagnosis, setAiDiagnosis] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const voiceEnabledRef = useRef(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;
  const facingModeRef = useRef(facingMode);
  facingModeRef.current = facingMode;
  const modelQualityRef = useRef(modelQuality);
  modelQualityRef.current = modelQuality;

  useWakeLock(running);

  const clearAiDiagnosis = useCallback(() => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setAiLoading(false);
    setAiError(null);
    setAiDiagnosis(null);
  }, []);

  const resetJudge = useCallback(
    (nextMode: BiomechExerciseMode, nextStrictness: JudgeStrictness) => {
      angleFilterRef.current.reset();
      landmarkSmootherRef.current.reset();
      trailRef.current = [];
      clearAiDiagnosis();
      const fresh = createBiomechJudgeState(nextMode, nextStrictness);
      judgeRef.current = fresh;
      setJudge(fresh);
    },
    [clearAiDiagnosis],
  );

  const requestAiFeedback = useCallback(async () => {
    const snapshot = judgeRef.current;
    if (snapshot.validReps + snapshot.missedReps === 0 || aiLoading) return;
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setAiLoading(true);
    setAiError(null);
    setAiDiagnosis("");
    hapticLight();

    try {
      const finalMsg = await requestPoseAiCoaching(
        { exerciseName, judge: snapshot },
        (partial) => {
          if (!controller.signal.aborted) {
            setAiDiagnosis(stripExerciseTags(partial));
          }
        },
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setAiDiagnosis(stripExerciseTags(finalMsg));
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
        setAiError(
          isOffline
            ? "Sin conexión: el diagnóstico con IA requiere internet. El conteo local sigue activo."
            : err instanceof Error && err.message
              ? "No se pudo consultar a Cronos IA ahora. Intenta de nuevo en unos segundos."
              : "No se pudo consultar a Cronos IA ahora.",
        );
      }
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
      }
      setAiLoading(false);
    }
  }, [aiLoading, exerciseName]);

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
    trailRef.current = [];
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cleanup errors
      }
    }
    setLoadingStatus(null);
    setRunning(false);
    setLiveFps(0);
  }, []);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      clearAiDiagnosis();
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
      clearAiDiagnosis();
    };
  }, [isOpen, mode, strictness, onClose, resetJudge, stopCamera, clearAiDiagnosis]);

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
  }, [isOpen, expandedView]);

  const startTracking = useCallback(
    async (
      targetFacing: "user" | "environment" = facingModeRef.current,
      targetQuality: PoseModelQuality = modelQualityRef.current,
    ) => {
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
              width: { ideal: 720 },
              height: { ideal: 960 },
              frameRate: { ideal: 30, max: 30 },
            },
            audio: false,
          }),
          createMediaPipePoseRuntime((status) => setLoadingStatus(status), targetQuality),
        ]);

        streamRef.current = stream;
        runtimeRef.current = runtime;
        setDelegateLabel(runtime.delegate);
        setActiveQualityLabel(runtime.quality);
        setLoadingStatus(null);

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        resetJudge(mode, strictness);
        lastInferenceMsRef.current = 0;
        lastVideoTimeRef.current = -1;
        lastUiSyncMsRef.current = 0;
        fpsCounterRef.current = { frames: 0, sinceMs: performance.now(), fps: 0 };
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

            // Update FPS meter every ~800ms
            fpsCounterRef.current.frames += 1;
            const fpsElapsed = nowMs - fpsCounterRef.current.sinceMs;
            if (fpsElapsed >= 800) {
              fpsCounterRef.current.fps = Math.round(
                (fpsCounterRef.current.frames * 1000) / Math.max(1, fpsElapsed),
              );
              fpsCounterRef.current.frames = 0;
              fpsCounterRef.current.sinceMs = nowMs;
            }

            const frame = rt.detectForVideo(video, nowMs);
            const smoothed2D = frame
              ? landmarkSmootherRef.current.smooth(frame.landmarks, nowMs)
              : null;
            const world3D = frame?.worldLandmarks ?? null;

            const prev = judgeRef.current;
            let smoothedAngle: number | undefined;

            if (smoothed2D && smoothed2D.length >= 29) {
              const { triplet, visibility } = selectActiveTriplet(
                smoothed2D,
                prev.mode,
                prev.activeSide,
                prev.lastSideSwitchMs,
                nowMs,
              );
              if (visibility >= 0.5) {
                const use3D = Boolean(world3D && world3D.length >= 29);
                const src = use3D ? world3D! : smoothed2D;
                const rawAngle = use3D
                  ? angleBetween3DDeg(src[triplet.a], src[triplet.b], src[triplet.c])
                  : angleBetweenDeg(src[triplet.a], src[triplet.b], src[triplet.c]);
                smoothedAngle = angleFilterRef.current.filter(rawAngle, nowMs);
              }
            }

            const next = stepBiomechJudge(prev, smoothed2D, nowMs, smoothedAngle, world3D);
            judgeRef.current = next;

            // Append trajectory sample for active moving joint
            const vp = {
              videoWidth: video.videoWidth,
              videoHeight: video.videoHeight,
              canvasWidth: viewportRef.current.width,
              canvasHeight: viewportRef.current.height,
              mirrored: facingModeRef.current === "user",
            };

            if (smoothed2D && smoothed2D.length >= 29 && next.phase !== "tracking_lost") {
              const spec = BIOMECH_SPECS[next.mode];
              const trailIdx =
                next.activeSide === "left" ? spec.trailLandmarkLeft : spec.trailLandmarkRight;
              const lm = smoothed2D[trailIdx];
              if (lm && (lm.visibility ?? 1) >= 0.45) {
                const proj = projectLandmark(lm, vp);
                trailRef.current.push({ x: proj.x, y: proj.y, rom: next.romProgress });
                if (trailRef.current.length > MAX_TRAIL_POINTS) {
                  trailRef.current.shift();
                }
              }
            } else if (next.phase === "tracking_lost") {
              trailRef.current = [];
            }

            if (next.validReps > prev.validReps) {
              hapticSuccess();
              if (soundEnabledRef.current) playBeep(880, 90);
              if (voiceEnabledRef.current) speakCoachCue(`${next.validReps}`);
            } else if (next.missedReps > prev.missedReps) {
              hapticMedium();
              if (soundEnabledRef.current) playBeep(240, 140);
              if (voiceEnabledRef.current) speakCoachCue("No contó, baja más");
            }

            const ctx = canvas.getContext("2d");
            if (ctx) {
              renderPoseOverlay(ctx, smoothed2D, next, vp, nowMs, trailRef.current);
            }

            const stateChanged =
              next.validReps !== prev.validReps ||
              next.missedReps !== prev.missedReps ||
              next.phase !== prev.phase ||
              next.activeFault !== prev.activeFault;
            if (stateChanged || nowMs - lastUiSyncMsRef.current >= UI_SYNC_INTERVAL_MS) {
              lastUiSyncMsRef.current = nowMs;
              setJudge(next);
              setLiveFps(fpsCounterRef.current.fps);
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
      void startTracking(next, modelQualityRef.current);
    }
  };

  const toggleModelQuality = () => {
    const next: PoseModelQuality = modelQuality === "lite" ? "full" : "lite";
    setModelQuality(next);
    modelQualityRef.current = next;
    if (running) {
      void startTracking(facingModeRef.current, next);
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
      className={`fixed inset-0 flex items-end justify-center sm:items-center ${expandedView ? "p-1.5 sm:p-3" : "p-3 sm:p-4"}`}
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
        className={`w-full space-y-2.5 overflow-y-auto rounded-3xl border p-3.5 shadow-2xl ${expandedView ? "max-w-lg" : "max-w-md"}`}
        style={{
          backgroundColor: SURFACE.l1,
          borderColor: GLASS.borderStrong,
          maxHeight: expandedView ? "96vh" : "92vh",
          paddingBottom: "max(16px, env(safe-area-inset-bottom))",
        }}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Activity size={18} style={{ color: ACCENT.base, flexShrink: 0 }} aria-hidden="true" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="truncate text-sm font-bold" style={{ color: TEXT.primary }}>
                  Postura IA · {exerciseName}
                </h3>
                {delegateLabel && (
                  <span
                    className="shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold"
                    style={{ backgroundColor: STATUS.success.muted, color: STATUS.success.text }}
                  >
                    {judge.using3D ? "3D" : "2D"} · {delegateLabel}
                    {liveFps > 0 ? ` · ${liveFps}fps` : ""}
                  </span>
                )}
              </div>
              <p className="truncate text-xs" style={{ color: TEXT.secondary }}>
                {biomechanicsHint
                  ? `${biomechanicsHint} · 33 pts 3D`
                  : `Vectores 33 pts · ${activeQualityLabel === "full" ? "Preciso Full" : "Rápido Lite"} · 100% local`}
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

        {/* Mode + Strictness + Precision Controls */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1.5">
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
            className="h-11 shrink-0 rounded-xl border px-2.5 text-xs font-semibold transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: strictness === "strict" ? ACCENT.subtle : SURFACE.l2,
              borderColor: strictness === "strict" ? ACCENT.border : GLASS.border,
              color: strictness === "strict" ? ACCENT.text : TEXT.primary,
            }}
          >
            {strictness === "strict" ? "Estricto" : "Guiado"}
          </button>
          <button
            type="button"
            onClick={toggleModelQuality}
            aria-pressed={modelQuality === "full"}
            title="Alternar entre modelo rápido Lite y modelo preciso Full 3D"
            className="flex h-11 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: modelQuality === "full" ? STATUS.progression.muted : SURFACE.l2,
              borderColor: modelQuality === "full" ? STATUS.progression.border : GLASS.border,
              color: modelQuality === "full" ? STATUS.progression.text : TEXT.secondary,
            }}
          >
            <Sparkles size={13} aria-hidden="true" />
            <span>{modelQuality === "full" ? "Full" : "Lite"}</span>
          </button>
        </div>

        {/* Camera + Real-Time Vector Skeleton Viewport */}
        <div
          ref={containerRef}
          className={`relative w-full overflow-hidden rounded-2xl border ${
            expandedView ? "aspect-[3/4] max-h-[58vh]" : "aspect-[3/4] max-h-[44vh]"
          }`}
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

          {/* Top-right floating camera controls */}
          <div className="absolute right-2 top-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleFacingMode}
              aria-label="Cambiar cámara frontal o trasera"
              className="flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition-transform active:scale-[0.96]"
              style={{
                backgroundColor: SURFACE.overlay,
                borderColor: GLASS.borderStrong,
                color: TEXT.primary,
              }}
            >
              <RefreshCw size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setVoiceEnabled((prev) => !prev)}
              aria-label={voiceEnabled ? "Desactivar conteo por voz" : "Activar conteo por voz"}
              title={voiceEnabled ? "Voz activa" : "Activar conteo por voz"}
              className="flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition-transform active:scale-[0.96]"
              style={{
                backgroundColor: voiceEnabled ? STATUS.success.muted : SURFACE.overlay,
                borderColor: voiceEnabled ? STATUS.success.border : GLASS.borderStrong,
                color: voiceEnabled ? STATUS.success.text : TEXT.tertiary,
              }}
            >
              {voiceEnabled ? <Mic size={15} aria-hidden="true" /> : <MicOff size={15} aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              aria-label={soundEnabled ? "Silenciar avisos de audio" : "Activar avisos de audio"}
              className="flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition-transform active:scale-[0.96]"
              style={{
                backgroundColor: SURFACE.overlay,
                borderColor: GLASS.borderStrong,
                color: soundEnabled ? TEXT.primary : TEXT.tertiary,
              }}
            >
              {soundEnabled ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={() => setExpandedView((prev) => !prev)}
              aria-label={expandedView ? "Reducir visor de cámara" : "Ampliar visor de cámara"}
              className="flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition-transform active:scale-[0.96]"
              style={{
                backgroundColor: SURFACE.overlay,
                borderColor: GLASS.borderStrong,
                color: TEXT.primary,
              }}
            >
              {expandedView ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
            </button>
            {running && (judge.validReps > 0 || judge.missedReps > 0) && (
              <button
                type="button"
                onClick={() => resetJudge(mode, strictness)}
                aria-label="Reiniciar conteo"
                className="flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition-transform active:scale-[0.96]"
                style={{
                  backgroundColor: SURFACE.overlay,
                  borderColor: GLASS.borderStrong,
                  color: TEXT.primary,
                }}
              >
                <RotateCcw size={15} aria-hidden="true" />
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
                Vectores 3D + trayectoria + simetría · meta {spec.validTargetDeg}° sin subir video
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

        {/* Live Telemetry HUD (4 columns: Válidas, No contaron, Ángulo, Técnica/Simetría) */}
        <div
          className="grid grid-cols-4 gap-1.5 rounded-2xl border p-2.5"
          style={{ backgroundColor: SURFACE.sunken, borderColor: GLASS.border }}
        >
          <div className="text-center">
            <span className="text-[10px]" style={{ color: TEXT.tertiary }}>
              Válidas
            </span>
            <p
              className="m-0 font-mono text-xl font-bold tabular-nums"
              style={{ color: STATUS.success.text }}
            >
              {judge.validReps}
            </p>
          </div>
          <div className="text-center">
            <span className="text-[10px]" style={{ color: TEXT.tertiary }}>
              No cont.
            </span>
            <p
              className="m-0 font-mono text-xl font-bold tabular-nums"
              style={{ color: judge.missedReps > 0 ? ACCENT.text : TEXT.secondary }}
            >
              {judge.missedReps}
            </p>
          </div>
          <div className="text-center">
            <span className="text-[10px]" style={{ color: TEXT.tertiary }}>
              Ángulo
            </span>
            <p
              className="m-0 font-mono text-xl font-bold tabular-nums"
              style={{ color: TEXT.primary }}
            >
              {judge.currentAngleDeg != null ? `${judge.currentAngleDeg}°` : "—"}
            </p>
          </div>
          <div className="text-center">
            <span className="text-[10px]" style={{ color: TEXT.tertiary }}>
              {judge.avgTechniqueScore != null ? "Técnica" : "Simetría"}
            </span>
            <p
              className="m-0 font-mono text-xl font-bold tabular-nums"
              style={{
                color:
                  (judge.avgTechniqueScore ?? judge.symmetryPct ?? 100) >= 85
                    ? STATUS.success.text
                    : STATUS.warning.text,
              }}
            >
              {judge.avgTechniqueScore != null
                ? `${judge.avgTechniqueScore}%`
                : judge.symmetryPct != null
                  ? `${judge.symmetryPct}%`
                  : "—"}
            </p>
          </div>
        </div>

        {/* Scrollable Rep Timeline Strip */}
        {judge.repHistory.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {judge.repHistory.slice(-6).map((rep) => (
              <span
                key={`${rep.index}-${rep.timestampMs}`}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums"
                style={{
                  backgroundColor: rep.kind === "valid" ? STATUS.success.muted : ACCENT.subtle,
                  borderColor: rep.kind === "valid" ? STATUS.success.border : ACCENT.border,
                  color: rep.kind === "valid" ? STATUS.success.text : ACCENT.text,
                }}
              >
                <span>#{rep.index}</span>
                <span>{rep.kind === "valid" ? "✓" : "✕"}</span>
                <span>{rep.peakAngleDeg}°</span>
                <span>· {(rep.durationMs / 1000).toFixed(1)}s</span>
              </span>
            ))}
          </div>
        )}

        {/* OpenRouter Biomechanical Coach Diagnosis */}
        {(judge.validReps > 0 || judge.missedReps > 0) && (
          <div className="space-y-2">
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void requestAiFeedback()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98] disabled:opacity-60"
              style={{
                backgroundColor: SURFACE.l2,
                borderColor: ACCENT.border,
                color: ACCENT.text,
              }}
            >
              {aiLoading ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <BrainCircuit size={14} aria-hidden="true" />
              )}
              <span>
                {aiLoading
                  ? "Analizando telemetría con Cronos IA…"
                  : aiDiagnosis
                    ? "Re-analizar técnica con Cronos IA"
                    : "Analizar técnica con Cronos IA"}
              </span>
            </button>

            {(aiDiagnosis || aiError) && (
              <div
                className="rounded-2xl border p-3 space-y-1.5"
                style={{
                  backgroundColor: SURFACE.sunken,
                  borderColor: aiError ? STATUS.warning.border : GLASS.borderStrong,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: aiError ? STATUS.warning.text : ACCENT.text }}
                  >
                    <Sparkles size={11} aria-hidden="true" />
                    <span>Diagnóstico biomecánico IA</span>
                  </span>
                  <span className="text-[10px]" style={{ color: TEXT.tertiary }}>
                    Solo métricas · sin video
                  </span>
                </div>
                <p
                  className="m-0 whitespace-pre-wrap text-xs leading-relaxed"
                  style={{ color: aiError ? STATUS.warning.text : TEXT.primary }}
                >
                  {aiError || aiDiagnosis}
                </p>
              </div>
            )}
          </div>
        )}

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
                  : "Iniciar cámara + vectores 3D"}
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
