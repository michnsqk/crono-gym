/**
 * OfflinePackCard.tsx — Apple HIG OLED card letting athletes pre-download
 * the full exercise catalog + all 75 machine photos for true 0-signal gym use.
 */

import { useEffect, useState } from "react";
import { CheckCircle2, CloudOff, Download, RefreshCw, Wifi } from "lucide-react";
import { ACCENT, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import {
  getOfflinePackStatus,
  prepareOfflinePack,
  type OfflinePackStatus,
} from "@/lib/pwa/offlinePack";
import { hapticLight, hapticSuccess } from "@/lib/pwa/haptics";

export function OfflinePackCard() {
  const [status, setStatus] = useState<OfflinePackStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [stageLabel, setStageLabel] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void getOfflinePackStatus().then(setStatus);
  }, []);

  const handlePrepare = async () => {
    if (busy) return;
    hapticLight();
    setBusy(true);
    setProgressPct(5);
    setErrorMsg(null);
    try {
      const updated = await prepareOfflinePack((pct, label) => {
        setProgressPct(pct);
        setStageLabel(label);
      });
      setStatus(updated);
      hapticSuccess();
    } catch {
      setErrorMsg("No se pudo completar la descarga. Verifica tu conexión e intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  const isReady =
    status !== null &&
    status.catalogReady &&
    status.cachedPhotosCount >= status.totalPhotosCount;

  return (
    <section
      className="space-y-4 rounded-2xl border border-white/10 p-4"
      style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {status?.online === false ? (
              <CloudOff className="h-4 w-4 shrink-0" style={{ color: ACCENT.text }} aria-hidden="true" />
            ) : (
              <Wifi className="h-4 w-4 shrink-0" style={{ color: STATUS.success.text }} aria-hidden="true" />
            )}
            <h3 className="text-sm font-bold text-white">Modo Sin Señal (Gym Offline)</h3>
          </div>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: TEXT.secondary }}>
            Descarga el catálogo de ejercicios y las fotos de las{" "}
            <span className="font-mono tabular-nums text-white">
              {status?.totalPhotosCount ?? 75}
            </span>{" "}
            estaciones en este teléfono para entrenar sin Wi-Fi ni datos.
          </p>
        </div>
        {isReady && (
          <CheckCircle2
            className="h-5 w-5 shrink-0"
            style={{ color: STATUS.success.text }}
            aria-label="Paquete offline listo"
          />
        )}
      </div>

      {status && (
        <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center">
          <div className="min-w-0">
            <p className="font-mono text-sm font-bold tabular-nums text-white">
              {status.cachedPhotosCount}/{status.totalPhotosCount}
            </p>
            <p className="text-[11px]" style={{ color: TEXT.secondary }}>
              Fotos listas
            </p>
          </div>
          <div className="min-w-0 border-x border-white/10 px-1">
            <p className="font-mono text-sm font-bold tabular-nums text-white">
              {status.pendingSessions}
            </p>
            <p className="text-[11px]" style={{ color: TEXT.secondary }}>
              En cola
            </p>
          </div>
          <div className="min-w-0">
            <p className="font-mono text-sm font-bold tabular-nums text-white">
              {status.storageUsedMb !== null ? `${status.storageUsedMb} MB` : "—"}
            </p>
            <p className="text-[11px]" style={{ color: TEXT.secondary }}>
              Uso local
            </p>
          </div>
        </div>
      )}

      {busy && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="truncate" style={{ color: TEXT.secondary }}>
              {stageLabel || "Preparando paquete offline…"}
            </span>
            <span className="font-mono font-bold tabular-nums text-white">
              {progressPct}%
            </span>
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: SURFACE.l2 }}
          >
            <div
              className="h-full rounded-full transition-all duration-150"
              style={{ width: `${progressPct}%`, backgroundColor: ACCENT.base }}
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="text-xs" style={{ color: STATUS.error.text }}>
          {errorMsg}
        </p>
      )}

      <button
        type="button"
        onClick={() => void handlePrepare()}
        disabled={busy}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white transition-transform duration-150 active:scale-[0.98] disabled:opacity-60"
        style={{ backgroundColor: isReady ? SURFACE.l2 : ACCENT.base }}
      >
        {busy ? (
          <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Download className="h-4 w-4" aria-hidden="true" />
        )}
        <span>
          {busy
            ? "Descargando para uso sin señal…"
            : isReady
              ? "Actualizar paquete offline"
              : "Preparar Modo Sin Señal"}
        </span>
      </button>
    </section>
  );
}
