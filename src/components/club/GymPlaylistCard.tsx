/**
 * GymPlaylistCard.tsx — Collaborative Gym Floor Playlist (BETA).
 *
 * Athlete mode: active checked-in members can propose songs & vote in real time.
 * Admin mode: cabin moderation ("En reproducción" / "Quitar").
 * Mandatory UX: Visible BETA badge + discrete OLED warning banner using `STATUS.warning.*`.
 */

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, Disc3, Flame, Plus, Play, ThumbsUp, Trash2 } from "lucide-react";
import { ACCENT, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import { hapticLight, hapticSuccess } from "@/lib/pwa/haptics";
import {
  canVoteOrProposeTrack,
  checkUserAttendanceToday,
  listTodayPlaylist,
  moderatePlaylistTrack,
  proposePlaylistTrack,
  votePlaylistTrack,
  type PlaylistTrackItem,
} from "@/services/smartGymService";

export interface GymPlaylistCardProps {
  userId: string | null;
  mode?: "athlete" | "admin";
}

export function GymPlaylistCard({ userId, mode = "athlete" }: GymPlaylistCardProps) {
  const [tracks, setTracks] = useState<PlaylistTrackItem[]>([]);
  const [hasCheckedIn, setHasCheckedIn] = useState(mode === "admin");
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [list, checkedIn] = await Promise.all([
      listTodayPlaylist(userId),
      mode === "admin"
        ? Promise.resolve(true)
        : userId
          ? checkUserAttendanceToday(userId)
          : Promise.resolve(false),
    ]);
    setTracks(list);
    setHasCheckedIn(checkedIn);
  }, [userId, mode]);

  useEffect(() => {
    void load();
  }, [load]);

  const votedSet = new Set(tracks.filter((t) => t.userVoted).map((t) => t.id));
  const nowPlaying = tracks.find((t) => t.status === "playing") ?? null;
  const queue = tracks.filter((t) => t.status === "queued");

  const handlePropose = async (event: FormEvent) => {
    event.preventDefault();
    if (!userId || busy) return;
    const guard = canVoteOrProposeTrack({
      hasCheckedInToday: hasCheckedIn || mode === "admin",
      existingVoteTrackIds: votedSet,
    });
    if (!guard.allowed) {
      setFeedback(guard.reason);
      return;
    }
    setBusy(true);
    setFeedback(null);
    hapticLight();
    try {
      const res = await proposePlaylistTrack({ userId, title, artist });
      if (res.ok) {
        hapticSuccess();
        setTitle("");
        setArtist("");
        await load();
      } else {
        setFeedback(res.error ?? "No se pudo agregar la canción.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVote = async (trackId: string) => {
    if (!userId || busy) return;
    const guard = canVoteOrProposeTrack({
      hasCheckedInToday: hasCheckedIn || mode === "admin",
      existingVoteTrackIds: votedSet,
      trackId,
    });
    if (!guard.allowed) {
      setFeedback(guard.reason);
      return;
    }
    hapticLight();
    const ok = await votePlaylistTrack({ userId, trackId });
    if (ok) {
      hapticSuccess();
      await load();
    }
  };

  const handleModerate = async (trackId: string, status: "playing" | "removed") => {
    hapticLight();
    const ok = await moderatePlaylistTrack({ trackId, status });
    if (ok) {
      hapticSuccess();
      await load();
    }
  };

  return (
    <section
      aria-label="Playlist colaborativa de sala"
      className="space-y-3 rounded-2xl border p-4"
      style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Disc3 size={17} style={{ color: ACCENT.base }} aria-hidden="true" />
          <h3 className="truncate text-sm font-bold text-white">Playlist de Sala</h3>
        </div>
        <span
          className="shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider"
          style={{
            backgroundColor: STATUS.warning.muted,
            borderColor: STATUS.warning.base,
            color: STATUS.warning.text,
          }}
        >
          BETA
        </span>
      </div>

      {/* Aviso discreto obligatorio de modo BETA */}
      <div
        role="note"
        className="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs"
        style={{
          backgroundColor: SURFACE.l2,
          borderColor: STATUS.warning.base,
          color: STATUS.warning.text,
        }}
      >
        <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          Función en pruebas en sala: requiere check-in de hoy para proponer/votar y la reproducción está sujeta a moderación de cabina.
        </span>
      </div>

      {nowPlaying && (
        <div
          className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
          style={{ backgroundColor: SURFACE.l2, borderColor: STATUS.success.base }}
        >
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: STATUS.success.text }}>
              Sonando ahora
            </p>
            <p className="truncate text-xs font-bold text-white">{nowPlaying.title}</p>
            {nowPlaying.artist && (
              <p className="truncate text-[11px]" style={{ color: TEXT.secondary }}>
                {nowPlaying.artist}
              </p>
            )}
          </div>
          {mode === "admin" && (
            <button
              type="button"
              onClick={() => void handleModerate(nowPlaying.id, "removed")}
              aria-label={`Quitar ${nowPlaying.title}`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform duration-150 active:scale-[0.98]"
              style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border, color: ACCENT.text }}
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {mode === "athlete" && (
        <form onSubmit={(e) => void handlePropose(e)} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Canción (ej. Till I Collapse)"
            aria-label="Título de canción"
            disabled={!hasCheckedIn || !userId}
            className="h-11 rounded-xl border px-3 text-xs text-white outline-none placeholder:text-zinc-500 disabled:opacity-45"
            style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
          />
          <input
            type="text"
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
            placeholder="Artista (opcional)"
            aria-label="Artista"
            disabled={!hasCheckedIn || !userId}
            className="h-11 rounded-xl border px-3 text-xs text-white outline-none placeholder:text-zinc-500 disabled:opacity-45"
            style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
          />
          <button
            type="submit"
            disabled={busy || !hasCheckedIn || !userId || !title.trim()}
            className="inline-flex h-11 items-center justify-center gap-1 rounded-xl px-3.5 text-xs font-semibold transition-transform duration-150 active:scale-[0.98] disabled:opacity-40"
            style={{ backgroundColor: ACCENT.base, color: TEXT.onAccent }}
          >
            <Plus size={14} aria-hidden="true" />
            <span>Sugerir</span>
          </button>
        </form>
      )}

      {!hasCheckedIn && mode === "athlete" && (
        <p className="text-[11px]" style={{ color: TEXT.tertiary }}>
          Escanea tu check-in en recepción hoy para desbloquear sugerencias y votos.
        </p>
      )}

      {feedback && (
        <p className="text-xs" style={{ color: STATUS.warning.text }} role="status">
          {feedback}
        </p>
      )}

      <div className="divide-y" style={{ borderColor: GLASS.border }}>
        {queue.length === 0 ? (
          <p className="py-2 text-xs" style={{ color: TEXT.tertiary }}>
            Sin canciones en cola todavía hoy.
          </p>
        ) : (
          queue.slice(0, 8).map((track) => (
            <div key={track.id} className="flex min-h-[44px] items-center justify-between gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">{track.title}</p>
                <p className="truncate text-[11px]" style={{ color: TEXT.secondary }}>
                  {track.artist || "Sugerida por socio"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {mode === "athlete" ? (
                  <button
                    type="button"
                    disabled={!hasCheckedIn || track.userVoted || !userId}
                    onClick={() => void handleVote(track.id)}
                    aria-label={`Votar por ${track.title}`}
                    className="inline-flex h-11 items-center gap-1.5 rounded-xl border px-3 font-mono text-xs font-bold tabular-nums transition-transform duration-150 active:scale-[0.98] disabled:opacity-55"
                    style={{
                      backgroundColor: track.userVoted ? ACCENT.subtle : SURFACE.l2,
                      borderColor: track.userVoted ? ACCENT.border : GLASS.border,
                      color: track.userVoted ? ACCENT.text : TEXT.primary,
                    }}
                  >
                    <ThumbsUp size={13} aria-hidden="true" />
                    <span>{track.votesCount}</span>
                  </button>
                ) : (
                  <>
                    <span
                      className="inline-flex h-11 items-center gap-1 rounded-xl border px-2.5 font-mono text-xs font-bold tabular-nums"
                      style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.secondary }}
                    >
                      <Flame size={12} style={{ color: ACCENT.base }} aria-hidden="true" />
                      {track.votesCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleModerate(track.id, "playing")}
                      aria-label={`Marcar en reproducción ${track.title}`}
                      className="inline-flex h-11 items-center gap-1 rounded-xl px-3 text-xs font-semibold transition-transform duration-150 active:scale-[0.98]"
                      style={{ backgroundColor: STATUS.success.base, color: TEXT.inverse }}
                    >
                      <Play size={13} aria-hidden="true" />
                      <span>Sonar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleModerate(track.id, "removed")}
                      aria-label={`Quitar ${track.title}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border transition-transform duration-150 active:scale-[0.98]"
                      style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: ACCENT.text }}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
