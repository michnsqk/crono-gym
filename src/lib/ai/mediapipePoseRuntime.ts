/**
 * mediapipePoseRuntime.ts — Lazy-loaded on-device MediaPipe PoseLandmarker runtime (v2).
 *
 * - 0 KB added to the main entry bundle (loaded only when user taps "Iniciar cámara").
 * - Returns BOTH 2D normalized `landmarks` (for exact canvas projection) and 3D metric
 *   `worldLandmarks` (for perspective-invariant joint angle calculation at 30°-45° camera angles).
 * - Supports Lite (fast 30fps) and Full (high-precision 3D) models with automatic fallback
 *   Full -> Lite and GPU -> CPU, plus resilient WASM CDN fallback (jsDelivr -> unpkg).
 */

import type { PoseLandmark } from "./poseBiomechanics";

export type PoseModelQuality = "lite" | "full";

export interface PoseDetectionFrame {
  /** Normalized [0..1] image-space landmarks (33 pts) for canvas projection. */
  landmarks: PoseLandmark[];
  /** Metric 3D world landmarks (meters relative to hip center) for perspective-invariant angles. */
  worldLandmarks: PoseLandmark[] | null;
}

const MEDIAPIPE_WASM_ROOTS = [
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm",
  "https://unpkg.com/@mediapipe/tasks-vision@1.5.0/wasm",
] as const;

const POSE_MODEL_URLS: Record<PoseModelQuality, string> = {
  lite: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  full: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
};

export interface MediaPipePoseRuntime {
  delegate: "GPU" | "CPU";
  quality: PoseModelQuality;
  detectForVideo(video: HTMLVideoElement, timestampMs: number): PoseDetectionFrame | null;
  close(): void;
}

export async function createMediaPipePoseRuntime(
  onStatus?: (message: string) => void,
  requestedQuality: PoseModelQuality = "lite",
): Promise<MediaPipePoseRuntime> {
  onStatus?.("Cargando motor de visión local…");
  const vision = await import("@mediapipe/tasks-vision");

  let fileset: Awaited<ReturnType<typeof vision.FilesetResolver.forVisionTasks>> | null = null;
  let lastWasmErr: unknown = null;
  for (const root of MEDIAPIPE_WASM_ROOTS) {
    try {
      fileset = await vision.FilesetResolver.forVisionTasks(root);
      break;
    } catch (err) {
      lastWasmErr = err;
    }
  }
  if (!fileset) {
    throw lastWasmErr ?? new Error("No se pudo cargar WASM de MediaPipe.");
  }

  const buildLandmarker = async (delegate: "GPU" | "CPU", quality: PoseModelQuality) =>
    vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: POSE_MODEL_URLS[quality],
        delegate,
      },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });

  const attempts: Array<{ delegate: "GPU" | "CPU"; quality: PoseModelQuality; label: string }> =
    requestedQuality === "full"
      ? [
          { delegate: "GPU", quality: "full", label: "Inicializando modelo Preciso 3D (GPU)…" },
          { delegate: "CPU", quality: "full", label: "Inicializando modelo Preciso 3D (CPU)…" },
          { delegate: "GPU", quality: "lite", label: "Cambiando a modelo Rápido (GPU)…" },
          { delegate: "CPU", quality: "lite", label: "Cambiando a modo compatible (CPU)…" },
        ]
      : [
          { delegate: "GPU", quality: "lite", label: "Inicializando esqueleto 33 pts 3D (GPU)…" },
          { delegate: "CPU", quality: "lite", label: "Cambiando a modo compatible (CPU)…" },
        ];

  let delegate: "GPU" | "CPU" = "GPU";
  let activeQuality: PoseModelQuality = requestedQuality;
  let landmarker: Awaited<ReturnType<typeof buildLandmarker>> | null = null;
  let lastInitErr: unknown = null;

  for (const attempt of attempts) {
    try {
      onStatus?.(attempt.label);
      landmarker = await buildLandmarker(attempt.delegate, attempt.quality);
      delegate = attempt.delegate;
      activeQuality = attempt.quality;
      break;
    } catch (err) {
      lastInitErr = err;
    }
  }

  if (!landmarker) {
    throw lastInitErr ?? new Error("No se pudo inicializar PoseLandmarker.");
  }

  let closed = false;
  return {
    delegate,
    quality: activeQuality,
    detectForVideo(video: HTMLVideoElement, timestampMs: number): PoseDetectionFrame | null {
      if (closed || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        return null;
      }
      try {
        const result = landmarker.detectForVideo(video, timestampMs);
        const pose2d = result.landmarks?.[0];
        if (!pose2d || pose2d.length < 29) return null;
        const pose3d = result.worldLandmarks?.[0];
        return {
          landmarks: pose2d as PoseLandmark[],
          worldLandmarks: pose3d && pose3d.length >= 29 ? (pose3d as PoseLandmark[]) : null,
        };
      } catch {
        return null;
      }
    },
    close() {
      if (closed) return;
      closed = true;
      try {
        landmarker.close();
      } catch {
        // Ignore cleanup errors during unmount
      }
    },
  };
}
