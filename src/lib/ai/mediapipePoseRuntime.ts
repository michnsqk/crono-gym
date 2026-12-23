/**
 * mediapipePoseRuntime.ts — Lazy-loaded on-device MediaPipe PoseLandmarker runtime.
 *
 * - 0 KB added to the main entry bundle (loaded only when user taps "Iniciar cámara").
 * - WASM & pose_landmarker_lite.task fetched from pinned official CDN (0 MB in Git / SiteGround FTPS).
 * - Automatic GPU -> CPU fallback for maximum iOS Safari & Android Chrome compatibility.
 */

import type { PoseLandmark } from "./poseBiomechanics";

const MEDIAPIPE_WASM_ROOT =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const POSE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

export interface MediaPipePoseRuntime {
  delegate: "GPU" | "CPU";
  detectForVideo(video: HTMLVideoElement, timestampMs: number): PoseLandmark[] | null;
  close(): void;
}

export async function createMediaPipePoseRuntime(
  onStatus?: (message: string) => void,
): Promise<MediaPipePoseRuntime> {
  onStatus?.("Cargando motor de visión local…");
  const vision = await import("@mediapipe/tasks-vision");
  const fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);

  const buildLandmarker = async (delegate: "GPU" | "CPU") =>
    vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: POSE_MODEL_URL,
        delegate,
      },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.55,
      minPosePresenceConfidence: 0.55,
      minTrackingConfidence: 0.55,
    });

  let delegate: "GPU" | "CPU" = "GPU";
  let landmarker: Awaited<ReturnType<typeof buildLandmarker>>;
  try {
    onStatus?.("Inicializando esqueleto 33 puntos (GPU)…");
    landmarker = await buildLandmarker("GPU");
  } catch {
    delegate = "CPU";
    onStatus?.("Cambiando a modo compatible (CPU)…");
    landmarker = await buildLandmarker("CPU");
  }

  let closed = false;
  return {
    delegate,
    detectForVideo(video: HTMLVideoElement, timestampMs: number): PoseLandmark[] | null {
      if (closed || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        return null;
      }
      try {
        const result = landmarker.detectForVideo(video, timestampMs);
        const pose = result.landmarks?.[0];
        return pose && pose.length >= 29 ? (pose as PoseLandmark[]) : null;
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
