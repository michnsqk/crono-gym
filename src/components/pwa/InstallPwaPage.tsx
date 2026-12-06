/**
 * InstallPwaPage.tsx — Public zero-login 1-tap PWA installer landing (`/instalar`).
 *
 * Designed for QR scans inside the gym: captures Chrome/Android `beforeinstallprompt`
 * for 1-tap installation, provides an explicit 2-step Safari guide on iOS, warns
 * when opened inside an in-app browser (WhatsApp/Instagram), and works cleanly
 * without requiring authentication.
 */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Copy,
  Download,
  Dumbbell,
  ExternalLink,
  PlusSquare,
  QrCode,
  Share,
  Smartphone,
  WifiOff,
  Zap,
} from "lucide-react";
import { ACCENT, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import {
  getPwaInstallState,
  initPwaInstallCapture,
  promptPwaInstall,
  subscribePwaInstall,
  type PwaInstallState,
} from "@/lib/pwa/installPrompt";

export function InstallPwaPage() {
  const navigate = useNavigate();
  const [installState, setInstallState] = useState<PwaInstallState>(() => getPwaInstallState());
  const [installing, setInstalling] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    initPwaInstallCapture();
    setInstallState(getPwaInstallState());
    return subscribePwaInstall((next) => {
      setInstallState(next);
    });
  }, []);

  const handleInstallClick = async () => {
    if (installing) return;
    setInstalling(true);
    try {
      await promptPwaInstall();
      setInstallState(getPwaInstallState());
    } finally {
      setInstalling(false);
    }
  };

  const handleCopyUrl = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard?.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const benefits = [
    {
      icon: WifiOff,
      title: "Entrena offline dentro del gym",
      detail: "Registra series y pesos incluso sin señal en piso; se sincroniza al instante.",
    },
    {
      icon: Zap,
      title: "Acceso instantáneo sin tienda",
      detail: "Ligera, directa en tu pantalla de inicio y con actualizaciones automáticas.",
    },
    {
      icon: QrCode,
      title: "Escáner QR de máquinas",
      detail: "Escanea cualquier equipo de Cronos Gym para ver su foto, ejercicios y técnica.",
    },
  ];

  return (
    <main
      className="min-h-screen w-full max-w-full overflow-x-hidden px-4 pb-24 pt-6 text-white"
      style={{ backgroundColor: SURFACE.base }}
    >
      <div className="mx-auto max-w-md space-y-6">
        {/* Hero */}
        <section
          className="rounded-2xl border border-white/10 p-6 text-center"
          style={{ backgroundColor: SURFACE.l1 }}
        >
          <img
            src="/icons/icon-192.png"
            alt="Cronos Gym"
            width={80}
            height={80}
            className="mx-auto h-20 w-20 rounded-2xl border border-white/10 object-cover"
          />
          <p
            className="mt-4 text-[11px] font-bold uppercase tracking-widest"
            style={{ color: ACCENT.text }}
          >
            APP OFICIAL CRONOS GYM
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white">
            Instala Cronos Gym
          </h1>
          <p className="mt-2 text-xs leading-relaxed" style={{ color: TEXT.secondary }}>
            Lleva tus rutinas, progreso muscular y guía técnica de las máquinas directo en tu celular.
          </p>

          <div className="mt-5 space-y-2.5">
            {installState.isInstalled ? (
              <div
                className="flex flex-col items-center gap-3 rounded-xl border border-white/10 p-4"
                style={{ backgroundColor: SURFACE.l2 }}
              >
                <CheckCircle2
                  className="h-7 w-7"
                  style={{ color: STATUS.success.text }}
                  aria-hidden="true"
                />
                <p className="text-sm font-bold text-white">
                  ¡Cronos Gym ya está instalada!
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/inicio")}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white transition-transform duration-150 active:scale-[0.98]"
                  style={{ backgroundColor: ACCENT.base }}
                >
                  <Dumbbell className="h-4 w-4" aria-hidden="true" />
                  <span>Abrir Cronos Gym</span>
                </button>
              </div>
            ) : installState.canPrompt ? (
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                disabled={installing}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-white transition-transform duration-150 active:scale-[0.98] disabled:opacity-60"
                style={{ backgroundColor: ACCENT.base }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{installing ? "Instalando…" : "Instalar App ahora"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate("/inicio")}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-white transition-transform duration-150 active:scale-[0.98]"
                style={{ backgroundColor: ACCENT.base }}
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Continuar en la web</span>
              </button>
            )}

            {!installState.isInstalled && installState.canPrompt && (
              <button
                type="button"
                onClick={() => navigate("/inicio")}
                className="flex h-11 w-full items-center justify-center rounded-xl border border-white/10 px-4 text-xs font-semibold transition-transform duration-150 active:scale-[0.98]"
                style={{ backgroundColor: SURFACE.l2, color: TEXT.secondary }}
              >
                Entrar sin instalar por ahora
              </button>
            )}
          </div>
        </section>

        {/* Platform specific guidance when browser didn't trigger automatic prompt */}
        {!installState.isInstalled && !installState.canPrompt && (
          <section
            className="space-y-3 rounded-2xl border border-white/10 p-5"
            style={{ backgroundColor: SURFACE.l1 }}
          >
            {installState.isInAppBrowser ? (
              <>
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 shrink-0" style={{ color: ACCENT.text }} aria-hidden="true" />
                  <h2 className="text-sm font-bold text-white">
                    Abre en Chrome o Safari para instalar
                  </h2>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: TEXT.secondary }}>
                  El navegador integrado bloquea las descargas automáticas de apps. Toca el menú (⋮ o Compartir) y elige{" "}
                  <strong className="text-white">Abrir en navegador</strong>, o copia el enlace:
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-4 text-xs font-semibold text-white transition-transform duration-150 active:scale-[0.98]"
                  style={{ backgroundColor: SURFACE.l2 }}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copied ? "Enlace copiado" : "Copiar enlace de instalación"}</span>
                </button>
              </>
            ) : installState.platform === "ios" ? (
              <>
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 shrink-0" style={{ color: ACCENT.text }} aria-hidden="true" />
                  <h2 className="text-sm font-bold text-white">
                    Cómo instalar en iPhone / iPad (Safari)
                  </h2>
                </div>
                <ol className="space-y-2.5 text-xs" style={{ color: TEXT.secondary }}>
                  <li className="flex items-center gap-3">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: SURFACE.l2 }}
                    >
                      <Share className="h-4 w-4 text-white" aria-hidden="true" />
                    </span>
                    <span>
                      <strong className="text-white">1. Toca Compartir</strong> en la barra inferior o superior de Safari.
                    </span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: SURFACE.l2 }}
                    >
                      <PlusSquare className="h-4 w-4 text-white" aria-hidden="true" />
                    </span>
                    <span>
                      <strong className="text-white">2. Elige &ldquo;Agregar a inicio&rdquo;</strong> y confirma en Agregar.
                    </span>
                  </li>
                </ol>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 shrink-0" style={{ color: ACCENT.text }} aria-hidden="true" />
                  <h2 className="text-sm font-bold text-white">
                    Cómo instalar en Android / Escritorio
                  </h2>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: TEXT.secondary }}>
                  Toca el botón de menú del navegador (<strong className="text-white">⋮</strong>) o el icono de instalación en la barra de direcciones y selecciona{" "}
                  <strong className="text-white">&ldquo;Instalar aplicación&rdquo;</strong>.
                </p>
              </>
            )}
          </section>
        )}

        {/* Benefits */}
        <section
          className="divide-y divide-white/10 rounded-2xl border border-white/10 px-4"
          style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
        >
          {benefits.map(({ icon: Icon, title, detail }) => (
            <div key={title} className="flex items-start gap-3 py-3.5">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: SURFACE.l2 }}
              >
                <Icon className="h-4 w-4" style={{ color: ACCENT.text }} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white">{title}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed" style={{ color: TEXT.secondary }}>
                  {detail}
                </p>
              </div>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
