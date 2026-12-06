/**
 * PushNotificationsCard.tsx — Apple HIG OLED card letting athletes activate OS
 * notifications (rest timer completion + daily reminders + Web Push when VAPID
 * is configured) directly from Perfil.
 */

import { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, CheckCircle2, Smartphone } from "lucide-react";
import { ACCENT, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import { hapticLight, hapticSuccess } from "@/lib/pwa/haptics";
import {
  getNotificationState,
  requestNotificationPermission,
  saveNotificationPrefs,
  sendTestNotification,
  type NotificationPrefs,
  type NotificationStatusSnapshot,
} from "@/lib/pwa/notifications";

export function PushNotificationsCard() {
  const [snapshot, setSnapshot] = useState<NotificationStatusSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    void getNotificationState().then(setSnapshot);
  }, []);

  const permission = snapshot?.permission ?? "default";
  const prefs: NotificationPrefs = snapshot?.prefs ?? { restAlerts: true, dailyReminder: false };

  const statusMeta = (() => {
    if (permission === "granted") {
      return {
        label: "Activas",
        color: STATUS.success.text,
        bg: STATUS.success.muted,
        Icon: BellRing,
      };
    }
    if (permission === "denied") {
      return {
        label: "Bloqueadas",
        color: ACCENT.text,
        bg: ACCENT.subtle,
        Icon: BellOff,
      };
    }
    if (permission === "unsupported") {
      return {
        label: "No soportado",
        color: TEXT.tertiary,
        bg: SURFACE.l2,
        Icon: BellOff,
      };
    }
    return {
      label: "Desactivadas",
      color: TEXT.secondary,
      bg: SURFACE.l2,
      Icon: Bell,
    };
  })();

  const StatusIcon = statusMeta.Icon;

  const handleEnable = async () => {
    if (busy) return;
    hapticLight();
    setBusy(true);
    setFeedback(null);
    try {
      const next = await requestNotificationPermission();
      setSnapshot(next);
      if (next.permission === "granted") {
        hapticSuccess();
        await sendTestNotification();
        setFeedback("Notificaciones activadas en este dispositivo.");
      } else if (next.permission === "denied") {
        setFeedback("Permiso bloqueado en ajustes del navegador.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    if (busy) return;
    hapticLight();
    setBusy(true);
    setFeedback(null);
    try {
      const ok = await sendTestNotification();
      if (ok) {
        hapticSuccess();
        setFeedback("Notificación de prueba enviada.");
      } else {
        setFeedback("No se pudo mostrar la alerta en este navegador.");
      }
    } finally {
      setBusy(false);
    }
  };

  const togglePref = (key: keyof NotificationPrefs) => {
    hapticLight();
    const updated: NotificationPrefs = {
      ...prefs,
      [key]: !prefs[key],
    };
    saveNotificationPrefs(updated);
    setSnapshot((prev) => (prev ? { ...prev, prefs: updated } : prev));
  };

  return (
    <section
      className="space-y-4 rounded-2xl border p-4"
      style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <StatusIcon className="h-4 w-4 shrink-0" style={{ color: statusMeta.color }} aria-hidden="true" />
            <h3 className="text-sm font-bold text-white">Notificaciones Nativa PWA</h3>
          </div>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: TEXT.secondary }}>
            Recibe avisos cuando termine tu descanso entre series o para mantener tu racha diaria.
          </p>
        </div>
        <span
          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
          style={{ backgroundColor: statusMeta.bg, color: statusMeta.color }}
        >
          {permission === "granted" && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
          {statusMeta.label}
        </span>
      </div>

      {snapshot?.isIosBrowserTab && (
        <div
          className="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs"
          style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.secondary }}
        >
          <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: ACCENT.text }} aria-hidden="true" />
          <span>
            En iPhone/iPad, instala Cronos en <strong className="text-white">Pantalla de inicio</strong> para habilitar alertas push de iOS.
          </span>
        </div>
      )}

      <div
        className="divide-y rounded-xl border"
        style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
      >
        <div className="flex min-h-[44px] items-center justify-between gap-3 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white">Alerta fin de descanso</p>
            <p className="text-[11px]" style={{ color: TEXT.tertiary }}>
              Aviso del sistema al llegar a 00:00
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.restAlerts}
            aria-label="Alerta fin de descanso"
            onClick={() => togglePref("restAlerts")}
            className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 active:scale-[0.98]"
            style={{
              backgroundColor: prefs.restAlerts ? STATUS.success.base : GLASS.fillRaised,
            }}
          >
            <span
              className="inline-block h-6 w-6 rounded-full bg-white transition-transform duration-150"
              style={{
                transform: prefs.restAlerts ? "translateX(20px)" : "translateX(0px)",
              }}
            />
          </button>
        </div>

        <div
          className="flex min-h-[44px] items-center justify-between gap-3 px-3 py-2.5"
          style={{ borderColor: GLASS.border }}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white">Recordatorio diario</p>
            <p className="text-[11px]" style={{ color: TEXT.tertiary }}>
              Mantén tu hábito activo en Cronos
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.dailyReminder}
            aria-label="Recordatorio diario"
            onClick={() => togglePref("dailyReminder")}
            className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 active:scale-[0.98]"
            style={{
              backgroundColor: prefs.dailyReminder ? STATUS.success.base : GLASS.fillRaised,
            }}
          >
            <span
              className="inline-block h-6 w-6 rounded-full bg-white transition-transform duration-150"
              style={{
                transform: prefs.dailyReminder ? "translateX(20px)" : "translateX(0px)",
              }}
            />
          </button>
        </div>
      </div>

      {feedback && (
        <p className="text-xs" style={{ color: TEXT.secondary }} role="status">
          {feedback}
        </p>
      )}

      {permission !== "unsupported" && (
        <button
          type="button"
          onClick={() => void (permission === "granted" ? handleTest() : handleEnable())}
          disabled={busy || permission === "denied"}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-transform duration-150 active:scale-[0.98] disabled:opacity-50"
          style={{
            backgroundColor: permission === "granted" ? SURFACE.l2 : ACCENT.base,
            color: permission === "granted" ? TEXT.primary : TEXT.onAccent,
            border: `1px solid ${permission === "granted" ? GLASS.borderStrong : ACCENT.border}`,
          }}
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          <span>
            {busy
              ? "Procesando..."
              : permission === "granted"
                ? "Probar notificación"
                : permission === "denied"
                  ? "Permitir desde ajustes del navegador"
                  : "Activar notificaciones"}
          </span>
        </button>
      )}
    </section>
  );
}
