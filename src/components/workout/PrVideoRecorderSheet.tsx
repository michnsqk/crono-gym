/**
 * PrVideoRecorderSheet.tsx — Lazy-loaded camera + HTML5 Canvas PR Recorder
 * for recording heavy sets with live Cronos Gym telemetry overlay (exercise,
 * weight × reps, RPE, e1RM) without interrupting background music (`audio: false`),
 * ready to share via Web Share API or download as `.webm`.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Download, Send, Share2, Square, Upload, Video, X } from "lucide-react";
import { ACCENT, GLASS, SCRIM, STATUS, SURFACE, TEXT, Z_INDEX } from "@/design/tokens";
import { hapticMedium, hapticSuccess } from "@/lib/pwa/haptics";
import { submitTechniqueVideoReview } from "@/services/techniqueReviewService";

export interface PrVideoRecorderSheetProps {
  isOpen: boolean;
  exerciseName: string;
  weightLabel: string;
  repsLabel: string;
  rpeLabel?: string | null;
  e1rmKg?: number | null;
  userId?: string | null;
  exerciseId?: string;
  weightKg?: number | null;
  reps?: number | null;
  onClose: () => void;
}

export function PrVideoRecorderSheet({
  isOpen,
  exerciseName,
  weightLabel,
  repsLabel,
  rpeLabel,
  e1rmKg,
  userId,
  exerciseId,
  weightKg,
  reps,
  onClose,
}: PrVideoRecorderSheetProps) {
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [cameraReady, setCameraReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sendingCoach, setSendingCoach] = useState(false);
  const [coachSentMsg, setCoachSentMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopHardware = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore recorder stop errors during teardown.
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
    setRecording(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopHardware();
      return undefined;
    }

    let cancelled = false;
    setErrorMsg(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setErrorMsg("La cámara no está disponible en este dispositivo o navegador.");
      return undefined;
    }

    void navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
          void videoPreviewRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg("No se pudo acceder a la cámara. Revisa los permisos del navegador.");
        }
      });

    return () => {
      cancelled = true;
      stopHardware();
    };
  }, [isOpen, stopHardware]);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const startRecording = () => {
    const video = videoPreviewRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !cameraReady) return;
    if (typeof MediaRecorder === "undefined") {
      setErrorMsg("Este navegador no soporta grabación de video en vivo.");
      return;
    }

    hapticMedium();
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
      setRecordedBlob(null);
    }

    const width = video.videoWidth || 720;
    const height = video.videoHeight || 1280;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const drawFrame = () => {
      ctx.drawImage(video, 0, 0, width, height);

      // Subtle OLED telemetry pill stamped in the bottom corner of the video
      const pad = Math.round(width * 0.04);
      const boxH = Math.round(Math.max(88, height * 0.14));
      const boxY = height - boxH - pad;
      ctx.fillStyle = SCRIM.modal;
      ctx.fillRect(pad, boxY, width - pad * 2, boxH);

      ctx.fillStyle = ACCENT.base;
      ctx.font = `700 ${Math.round(boxH * 0.19)}px sans-serif`;
      ctx.fillText("CRONOS GYM · PR RECORDER", pad + 16, boxY + Math.round(boxH * 0.28));

      ctx.fillStyle = TEXT.primary;
      ctx.font = `700 ${Math.round(boxH * 0.25)}px sans-serif`;
      ctx.fillText(exerciseName.slice(0, 34), pad + 16, boxY + Math.round(boxH * 0.58));

      const statsLine = `${weightLabel} × ${repsLabel} reps${rpeLabel ? ` · RPE ${rpeLabel}` : ""}${e1rmKg ? ` · e1RM ${e1rmKg} kg` : ""}`;
      ctx.fillStyle = STATUS.warning.base;
      ctx.font = `700 ${Math.round(boxH * 0.2)}px monospace`;
      ctx.fillText(statsLine, pad + 16, boxY + Math.round(boxH * 0.85));

      rafRef.current = requestAnimationFrame(drawFrame);
    };
    drawFrame();

    const canvasStream = canvas.captureStream(30);
    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";

    const recorder = new MediaRecorder(canvasStream, { mimeType });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    recorder.onstop = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const blob = new Blob(chunksRef.current, { type: "video/webm" });
      setRecordedBlob(blob);
      setRecordedUrl(URL.createObjectURL(blob));
      setRecording(false);
      hapticSuccess();
    };
    recorderRef.current = recorder;
    recorder.start(250);
    setRecording(true);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const handleShareOrDownload = async () => {
    if (!recordedBlob || !recordedUrl) return;
    const filename = `cronos-pr-${Date.now()}.webm`;
    const file = new File([recordedBlob], filename, { type: "video/webm" });

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      (!navigator.canShare || navigator.canShare({ files: [file] }))
    ) {
      try {
        await navigator.share({
          title: `PR en ${exerciseName} · Cronos Gym`,
          text: `${exerciseName} · ${weightLabel} × ${repsLabel} reps`,
          files: [file],
        });
        return;
      } catch {
        // User cancelled or share failed; fall back to download below.
      }
    }

    const link = document.createElement("a");
    link.href = recordedUrl;
    link.download = filename;
    link.click();
  };

  const handleSelectVideoFile = (file: File | undefined) => {
    if (!file) return;
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedBlob(file);
    setRecordedUrl(URL.createObjectURL(file));
    setCoachSentMsg(null);
    setErrorMsg(null);
  };

  const handleSendToCoach = async () => {
    if (!recordedBlob || !userId) {
      setErrorMsg("Inicia sesión para enviar tu video a revisión técnica del coach.");
      return;
    }
    setSendingCoach(true);
    setCoachSentMsg(null);
    const parsedWeight =
      typeof weightKg === "number" && Number.isFinite(weightKg)
        ? weightKg
        : Number.parseFloat(weightLabel) || null;
    const parsedReps =
      typeof reps === "number" && Number.isFinite(reps)
        ? reps
        : Number.parseInt(repsLabel, 10) || null;

    const res = await submitTechniqueVideoReview({
      athleteId: userId,
      exerciseId: exerciseId ?? exerciseName,
      exerciseName,
      videoBlob: recordedBlob,
      weightKg: parsedWeight,
      reps: parsedReps,
    });
    setSendingCoach(false);
    if (res.ok) {
      hapticSuccess();
      setCoachSentMsg(
        res.offline
          ? "Guardado localmente · se enviará al coach al recuperar conexión."
          : "Video enviado a la bandeja técnica de tu coach.",
      );
    } else {
      setErrorMsg(res.error ?? "No se pudo enviar al coach.");
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Grabadora PR Cronos"
      className="fixed inset-0 flex items-end justify-center p-4"
      style={{ zIndex: Z_INDEX.modal, backgroundColor: SCRIM.modal }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-3xl border p-4 shadow-2xl"
        style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.borderStrong }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Video size={18} style={{ color: ACCENT.base }} aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-white">PR Recorder · Cronos</h3>
              <p className="truncate font-mono text-[11px] tabular-nums" style={{ color: TEXT.secondary }}>
                {exerciseName} · {weightLabel} × {repsLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar grabadora"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-transform duration-150 active:scale-[0.98]"
            style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div
          className="relative overflow-hidden rounded-2xl border"
          style={{ backgroundColor: SURFACE.base, borderColor: GLASS.border }}
        >
          {recordedUrl ? (
            <video src={recordedUrl} controls playsInline className="aspect-[9/12] w-full object-cover" />
          ) : (
            <video
              ref={videoPreviewRef}
              muted
              playsInline
              className="aspect-[9/12] w-full object-cover"
            />
          )}
          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

          {!recordedUrl && (
            <div
              className="pointer-events-none absolute inset-x-3 bottom-3 rounded-xl border px-3 py-2"
              style={{ backgroundColor: SURFACE.overlay, borderColor: GLASS.border }}
            >
              <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: ACCENT.text }}>
                Overlay en vivo · Música intacta
              </p>
              <p className="truncate font-mono text-xs font-bold tabular-nums text-white">
                {weightLabel} × {repsLabel}
                {e1rmKg ? ` · e1RM ${e1rmKg} kg` : ""}
              </p>
            </div>
          )}
        </div>

        {errorMsg && (
          <p className="text-xs" style={{ color: ACCENT.text }} role="alert">
            {errorMsg}
          </p>
        )}

        {coachSentMsg && (
          <p
            className="rounded-xl border px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor: STATUS.success.muted,
              borderColor: STATUS.success.border,
              color: STATUS.success.text,
            }}
            role="status"
          >
            {coachSentMsg}
          </p>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => handleSelectVideoFile(e.target.files?.[0])}
        />

        <div className="flex flex-wrap items-center gap-2">
          {!recordedUrl ? (
            <>
              <button
                type="button"
                disabled={!cameraReady && !recording}
                onClick={recording ? stopRecording : startRecording}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-transform active:scale-[0.98] disabled:opacity-40"
                style={{
                  backgroundColor: recording ? SURFACE.l2 : ACCENT.base,
                  color: TEXT.onAccent,
                  border: `1px solid ${recording ? GLASS.borderStrong : ACCENT.border}`,
                }}
              >
                {recording ? (
                  <>
                    <Square size={15} aria-hidden="true" />
                    <span>Detener</span>
                  </>
                ) : (
                  <>
                    <Camera size={16} aria-hidden="true" />
                    <span>Grabar serie</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
                style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
              >
                <Upload size={15} aria-hidden="true" />
                <span>Subir clip</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  if (recordedUrl) URL.revokeObjectURL(recordedUrl);
                  setRecordedUrl(null);
                  setRecordedBlob(null);
                  setCoachSentMsg(null);
                }}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-transform active:scale-[0.98]"
                style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
              >
                <Camera size={15} aria-hidden="true" />
                <span>Grabar otra</span>
              </button>
              <button
                type="button"
                disabled={sendingCoach}
                onClick={() => void handleSendToCoach()}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-transform active:scale-[0.98] disabled:opacity-40"
                style={{
                  backgroundColor: SURFACE.l2,
                  borderColor: STATUS.success.border,
                  color: STATUS.success.text,
                }}
              >
                <Send size={14} aria-hidden="true" />
                <span>{sendingCoach ? "Enviando…" : "Enviar a Coach"}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShareOrDownload()}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-transform active:scale-[0.98]"
                style={{ backgroundColor: ACCENT.base, color: TEXT.onAccent }}
              >
                {typeof navigator !== "undefined" && typeof navigator.share === "function" ? (
                  <Share2 size={15} aria-hidden="true" />
                ) : (
                  <Download size={15} aria-hidden="true" />
                )}
                <span>Compartir PR</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
