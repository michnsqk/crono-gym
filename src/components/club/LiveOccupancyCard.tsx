/**
 * LiveOccupancyCard.tsx — Apple HIG OLED live gym occupancy & active station
 * card for both athletes and admins. Never exposes other members' identities.
 */

import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, RefreshCw, Users } from "lucide-react";
import { ACCENT, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import { hapticLight } from "@/lib/pwa/haptics";
import {
  getGymFloorPulse,
  type GymFloorPulseSnapshot,
} from "@/services/phase5CommunityFloorService";

const CAPACITY_BADGE: Record<
  GymFloorPulseSnapshot["capacityLevel"],
  { label: string; color: string; bg: string }
> = {
  fluido: { label: "Flujo fluido", color: STATUS.success.text, bg: STATUS.success.muted },
  moderado: { label: "Flujo moderado", color: STATUS.warning.text, bg: STATUS.warning.muted },
  pico: { label: "Hora pico", color: ACCENT.text, bg: ACCENT.subtle },
};

export function LiveOccupancyCard() {
  const [snapshot, setSnapshot] = useState<GymFloorPulseSnapshot | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getGymFloorPulse();
      setSnapshot(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const badge = CAPACITY_BADGE[snapshot?.capacityLevel ?? "fluido"];

  return (
    <section
      aria-label="Ocupación en vivo del gimnasio"
      className="space-y-3 rounded-2xl border p-4"
      style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity size={16} style={{ color: ACCENT.base }} aria-hidden="true" />
            <h3 className="text-sm font-bold" style={{ color: TEXT.primary }}>
              Pulso de Piso en Vivo
            </h3>
          </div>
          <p className="mt-0.5 text-xs" style={{ color: TEXT.secondary }}>
            Aforo de hoy, estaciones activas y estado de máquinas
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            hapticLight();
            void load();
          }}
          aria-label="Actualizar ocupación"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform duration-150 active:scale-[0.98]"
          style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} aria-hidden="true" />
        </button>
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
        style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
      >
        <div className="flex items-center gap-2">
          <Users size={15} style={{ color: TEXT.secondary }} aria-hidden="true" />
          <span
            className="font-mono text-sm font-bold tabular-nums"
            style={{ color: TEXT.primary }}
          >
            {snapshot?.attendanceToday ?? 0} check-ins hoy
          </span>
        </div>
        <span
          className="rounded-full px-2.5 py-1 text-[11px] font-bold"
          style={{ backgroundColor: badge.bg, color: badge.color }}
        >
          {badge.label}
        </span>
      </div>

      {snapshot && snapshot.activeStations.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: TEXT.tertiary }}>
            Estaciones en uso ahora ({snapshot.activeStationsCount})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {snapshot.activeStations.slice(0, 8).map((st) => (
              <span
                key={st.equipmentId}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium"
                style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS.warning.base }} />
                <span className="max-w-[160px] truncate">{st.stationName}</span>
                <span className="font-mono font-bold tabular-nums" style={{ color: STATUS.warning.text }}>
                  {st.activeCount}
                </span>
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-xs" style={{ color: TEXT.tertiary }}>
          Las zonas principales lucen despejadas en los últimos 15 minutos.
        </p>
      )}

      {snapshot && snapshot.maintenanceAlerts.length > 0 && (
        <div
          className="space-y-1.5 rounded-xl border p-2.5"
          style={{ backgroundColor: STATUS.warning.muted, borderColor: STATUS.warning.border }}
        >
          <div className="flex items-center gap-1.5">
            <AlertTriangle size={13} style={{ color: STATUS.warning.text }} aria-hidden="true" />
            <span className="text-[11px] font-bold" style={{ color: STATUS.warning.text }}>
              Equipos en revisión ({snapshot.maintenanceAlerts.length})
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {snapshot.maintenanceAlerts.slice(0, 4).map((alert) => (
              <span
                key={alert.id}
                className="inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: SURFACE.l1,
                  borderColor: STATUS.warning.border,
                  color: TEXT.primary,
                }}
              >
                <span className="truncate">{alert.equipmentName}</span>
                <span className="shrink-0 text-[10px]" style={{ color: TEXT.tertiary }}>
                  · {alert.reason}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
