/**
 * BrowserChromeHideBanner.tsx — Compact dismissible bar shown ONLY when running
 * inside a mobile browser or Android Custom Tab (`!isStandaloneDisplayMode()`).
 *
 * Gives athletes 1-tap Fullscreen API (hides Android Chrome top bar immediately)
 * or 1-tap PWA install so the app launches permanently borderless without the URL bar.
 */

import { useEffect, useState } from "react";
import { Download, Maximize2, Minimize2, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ACCENT, GLASS, SURFACE, TEXT } from "@/design/tokens";
import {
  isFullscreenActive,
  isFullscreenSupported,
  toggleAppFullscreen,
} from "@/lib/pwa/fullscreen";
import {
  getPwaInstallState,
  promptPwaInstall,
  subscribePwaInstall,
  type PwaInstallState,
} from "@/lib/pwa/installPrompt";

const DISMISS_KEY = "cronos:hide_browser_bar_banner_v1";

export function BrowserChromeHideBanner() {
  const navigate = useNavigate();
  const [pwa, setPwa] = useState<PwaInstallState>(() => getPwaInstallState());
  const [fullscreen, setFullscreen] = useState<boolean>(() => isFullscreenActive());
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const unsub = subscribePwaInstall(setPwa);
    const onFsChange = () => setFullscreen(isFullscreenActive());
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      unsub();
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, []);

  // Already installed as standalone PWA, desktop browser, or dismissed for this session
  if (pwa.isInstalled || pwa.platform === "desktop" || dismissed) {
    return null;
  }

  const fsSupported = isFullscreenSupported();

  const handlePrimaryAction = async () => {
    if (pwa.canPrompt) {
      const outcome = await promptPwaInstall();
      if (outcome === "accepted") return;
    }
    if (fsSupported) {
      const active = await toggleAppFullscreen();
      setFullscreen(active);
      return;
    }
    navigate("/instalar");
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div
      className="mx-auto flex w-full max-w-md items-center justify-between gap-2 px-3 pt-2"
      role="region"
      aria-label="Modo pantalla completa"
    >
      <button
        type="button"
        onClick={() => void handlePrimaryAction()}
        className="flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
        style={{
          backgroundColor: SURFACE.l1,
          borderColor: GLASS.borderStrong,
          color: TEXT.primary,
        }}
      >
        {pwa.canPrompt ? (
          <>
            <Download size={13} style={{ color: ACCENT.text, flexShrink: 0 }} aria-hidden="true" />
            <span className="truncate">Instalar app (ocultar barra superior)</span>
          </>
        ) : fsSupported ? (
          <>
            {fullscreen ? (
              <Minimize2 size={13} style={{ color: ACCENT.text, flexShrink: 0 }} aria-hidden="true" />
            ) : (
              <Maximize2 size={13} style={{ color: ACCENT.text, flexShrink: 0 }} aria-hidden="true" />
            )}
            <span className="truncate">
              {fullscreen ? "Salir de pantalla completa" : "Pantalla completa (ocultar barra)"}
            </span>
          </>
        ) : (
          <>
            <Download size={13} style={{ color: ACCENT.text, flexShrink: 0 }} aria-hidden="true" />
            <span className="truncate">Abrir como App sin barra superior</span>
          </>
        )}
      </button>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Ocultar aviso de pantalla completa"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-transform active:scale-[0.96]"
        style={{
          backgroundColor: SURFACE.l1,
          borderColor: GLASS.border,
          color: TEXT.tertiary,
        }}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
