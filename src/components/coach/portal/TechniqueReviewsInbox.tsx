/**
 * TechniqueReviewsInbox.tsx — Bandeja de revisión técnica por video para CoachPortal.
 * Permite reproducir videos privados, grabar nota de voz (`MediaRecorder`) o texto,
 * y marcar revisiones como `reviewed` siguiendo Apple HIG OLED y tokens estrictos.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Mic, RefreshCw, Square, Video } from "lucide-react";
import { ACCENT, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import { hapticLight, hapticSuccess } from "@/lib/pwa/haptics";
import {
  createSignedTechniqueMediaUrl,
  listTechniqueReviewsForCoach,
  replyTechniqueReview,
  type TechniqueVideoReview,
} from "@/services/techniqueReviewService";

interface TechniqueReviewsInboxProps {
  coachId: string;
}

export function TechniqueReviewsInbox({ coachId }: TechniqueReviewsInboxProps) {
  const [reviews, setReviews] = useState<TechniqueVideoReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [feedbackDraft, setFeedbackDraft] = useState("");
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const rows = await listTechniqueReviewsForCoach();
    setReviews(rows);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openReview = async (review: TechniqueVideoReview) => {
    hapticLight();
    setActiveId(review.id);
    setFeedbackDraft(review.coachFeedback ?? "");
    setAudioBlob(null);
    setStatusMsg(null);
    const [signedVideo, signedAudio] = await Promise.all([
      createSignedTechniqueMediaUrl(review.videoPath),
      createSignedTechniqueMediaUrl(review.coachAudioPath),
    ]);
    setVideoUrl(signedVideo);
    setAudioUrl(signedAudio);
  };

  const toggleVoiceNote = async () => {
    if (recordingAudio && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecordingAudio(false);
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function" ||
      typeof MediaRecorder === "undefined"
    ) {
      setStatusMsg("Grabación de audio no disponible en este dispositivo.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        setAudioBlob(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingAudio(true);
      setStatusMsg(null);
    } catch {
      setStatusMsg("No se pudo acceder al micrófono. Puedes responder con nota de texto.");
    }
  };

  const handleSubmitReply = async (review: TechniqueVideoReview) => {
    if (!feedbackDraft.trim() && !audioBlob) {
      setStatusMsg("Escribe un comentario o graba una nota de voz antes de enviar.");
      return;
    }
    setSubmitting(true);
    const res = await replyTechniqueReview({
      reviewId: review.id,
      coachId,
      feedback: feedbackDraft,
      audioBlob,
    });
    setSubmitting(false);
    if (res.ok) {
      hapticSuccess();
      setStatusMsg("Feedback enviado al atleta y marcado como revisado.");
      setAudioBlob(null);
      await load();
    } else {
      setStatusMsg(res.error ?? "No se pudo guardar el feedback.");
    }
  };

  const activeReview = reviews.find((r) => r.id === activeId) ?? null;

  return (
    <section
      aria-label="Bandeja de revisión técnica"
      className="space-y-4 rounded-2xl border p-4"
      style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Video size={18} style={{ color: ACCENT.base }} aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold" style={{ color: TEXT.primary }}>
              Bandeja de Técnica por Video
            </h2>
            <p className="font-mono text-xs tabular-nums" style={{ color: TEXT.secondary }}>
              {reviews.filter((r) => r.status === "pending").length} pendientes ·{" "}
              {reviews.length} totales
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Actualizar revisiones"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform active:scale-[0.98]"
          style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
        >
          <RefreshCw size={16} aria-hidden="true" />
        </button>
      </div>

      {statusMsg && (
        <p
          role="status"
          className="rounded-xl border px-3 py-2 text-xs"
          style={{
            backgroundColor: STATUS.success.muted,
            borderColor: STATUS.success.border,
            color: STATUS.success.text,
          }}
        >
          {statusMsg}
        </p>
      )}

      {loading ? (
        <p className="py-4 text-xs" style={{ color: TEXT.secondary }}>
          Cargando videos de técnica…
        </p>
      ) : reviews.length === 0 ? (
        <p className="py-4 text-xs" style={{ color: TEXT.secondary }}>
          Sin videos enviados por atletas todavía.
        </p>
      ) : (
        <div className="space-y-2">
          {reviews.map((item) => {
            const isSelected = activeReview?.id === item.id;
            const isReviewed = item.status === "reviewed";
            return (
              <div
                key={item.id}
                className="rounded-xl border p-3"
                style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold" style={{ color: TEXT.primary }}>
                      {item.exerciseName || item.exerciseId}
                    </p>
                    <p className="font-mono text-xs tabular-nums" style={{ color: TEXT.secondary }}>
                      {item.weightKg != null ? `${item.weightKg} kg` : "Carga libre"} ·{" "}
                      {item.reps != null ? `${item.reps} reps` : "—"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className="rounded-full px-2.5 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: isReviewed
                          ? STATUS.success.muted
                          : STATUS.warning.muted,
                        color: isReviewed ? STATUS.success.text : STATUS.warning.text,
                      }}
                    >
                      {isReviewed ? "Revisado" : "Pendiente"}
                    </span>
                    <button
                      type="button"
                      onClick={() => void openReview(item)}
                      className="h-11 rounded-xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
                      style={{
                        backgroundColor: isSelected ? ACCENT.base : SURFACE.base,
                        borderColor: isSelected ? ACCENT.border : GLASS.border,
                        color: TEXT.primary,
                      }}
                    >
                      {isSelected ? "Abierto" : "Revisar"}
                    </button>
                  </div>
                </div>

                {isSelected && (
                  <div className="mt-3 space-y-3 border-t pt-3" style={{ borderColor: GLASS.border }}>
                    {videoUrl ? (
                      <video
                        src={videoUrl}
                        controls
                        playsInline
                        className="max-h-72 w-full rounded-xl object-contain"
                        style={{ backgroundColor: SURFACE.base }}
                      />
                    ) : (
                      <p className="text-xs" style={{ color: TEXT.tertiary }}>
                        Video registrado en archivo privado ({item.videoPath}).
                      </p>
                    )}

                    {audioUrl && (
                      <div className="space-y-1">
                        <p className="text-xs font-semibold" style={{ color: TEXT.secondary }}>
                          Nota de voz del coach
                        </p>
                        <audio src={audioUrl} controls className="w-full" />
                      </div>
                    )}

                    <textarea
                      rows={3}
                      value={feedbackDraft}
                      onChange={(e) => setFeedbackDraft(e.target.value)}
                      placeholder="Corrección de postura, tempo o profundidad…"
                      className="w-full rounded-xl border p-3 text-xs outline-none"
                      style={{
                        backgroundColor: SURFACE.base,
                        borderColor: GLASS.border,
                        color: TEXT.primary,
                      }}
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleVoiceNote()}
                        className="flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
                        style={{
                          backgroundColor: recordingAudio ? ACCENT.subtle : SURFACE.base,
                          borderColor: recordingAudio ? ACCENT.border : GLASS.border,
                          color: recordingAudio ? ACCENT.text : TEXT.primary,
                        }}
                      >
                        {recordingAudio ? <Square size={14} /> : <Mic size={14} />}
                        <span>
                          {recordingAudio
                            ? "Detener audio"
                            : audioBlob
                              ? "Audio listo (regrabar)"
                              : "Grabar nota de voz"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSubmitReply(item)}
                        className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition-transform active:scale-[0.98] disabled:opacity-40"
                        style={{ backgroundColor: ACCENT.base, color: TEXT.onAccent }}
                      >
                        <CheckCircle2 size={15} aria-hidden="true" />
                        <span>{submitting ? "Enviando…" : "Enviar feedback"}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
