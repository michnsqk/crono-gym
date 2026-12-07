import { useEffect } from "react";
import { useRouteError } from "react-router-dom";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";
import { HOME_PATH } from "@/components/shell/navItems";
import { ACCENT, GLASS, SURFACE, TEXT } from "@/design/tokens";
import {
  attemptChunkRecoveryReload,
  clearChunkRecoveryCooldown,
  isChunkLoadError,
} from "@/lib/pwa/chunkRecovery";

export function RouteErrorFallback() {
  const error = useRouteError();
  const isStaleChunk = isChunkLoadError(error);

  useEffect(() => {
    if (isStaleChunk) {
      attemptChunkRecoveryReload();
    }
  }, [isStaleChunk]);

  const handleReload = () => {
    clearChunkRecoveryCooldown();
    window.location.reload();
  };

  const handleGoHome = () => {
    clearChunkRecoveryCooldown();
    window.location.assign(HOME_PATH);
  };

  return (
    <main
      role="alert"
      aria-live="assertive"
      className="flex min-h-screen w-full items-center justify-center px-4 py-8"
      style={{ backgroundColor: SURFACE.base, color: TEXT.primary }}
    >
      <section
        className="w-full max-w-md space-y-5 rounded-3xl border p-6 text-center"
        style={{
          backgroundColor: SURFACE.l1,
          borderColor: GLASS.border,
        }}
      >
        <div
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{
            backgroundColor: ACCENT.subtle,
            color: ACCENT.base,
          }}
        >
          {isStaleChunk ? (
            <RefreshCw size={22} aria-hidden="true" />
          ) : (
            <AlertTriangle size={22} aria-hidden="true" />
          )}
        </div>

        <div className="space-y-2">
          <h1 className="text-lg font-bold leading-snug text-white">
            {isStaleChunk
              ? "Hay una nueva versión de Cronos Gym disponible"
              : "Algo no salió como esperábamos"}
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: TEXT.secondary }}>
            {isStaleChunk
              ? "Actualizamos la aplicación recientemente. Recarga para continuar sin perder tu progreso."
              : "Tu sesión y progreso local siguen guardados. Puedes recargar la app o volver al inicio."}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleReload}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: ACCENT.base,
              color: TEXT.onAccent,
            }}
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span>Actualizar y recargar</span>
          </button>

          <button
            type="button"
            onClick={handleGoHome}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: SURFACE.l2,
              borderColor: GLASS.borderStrong,
              color: TEXT.primary,
            }}
          >
            <Home size={16} aria-hidden="true" />
            <span>Volver al inicio</span>
          </button>
        </div>
      </section>
    </main>
  );
}
