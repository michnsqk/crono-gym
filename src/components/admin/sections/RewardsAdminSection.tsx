/**
 * RewardsAdminSection.tsx — Panel Admin en `AdminHub` para acreditar puntos por
 * racha o reto (`reward_points_ledger`) y entregar tickets de canje `REW-*`.
 */

import { useCallback, useEffect, useState } from "react";
import { Check, Gift, PlusCircle, RefreshCw } from "lucide-react";
import { AppleSelect } from "@/components/ui/AppleSelect";
import { ACCENT, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import { hapticLight, hapticSuccess } from "@/lib/pwa/haptics";
import {
  adminGrantRewardPoints,
  listRewardRedemptionTickets,
  markRewardTicketDelivered,
  type RewardRedemptionTicket,
} from "@/services/rewardsMarketplaceService";

export function RewardsAdminSection() {
  const [tickets, setTickets] = useState<RewardRedemptionTicket[]>([]);
  const [targetUserId, setTargetUserId] = useState("");
  const [points, setPoints] = useState("100");
  const [reason, setReason] = useState<"streak" | "challenge">("challenge");
  const [refId, setRefId] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    const rows = await listRewardRedemptionTickets();
    setTickets(rows);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleGrant = async () => {
    hapticLight();
    setSubmitting(true);
    setStatusMsg(null);
    const res = await adminGrantRewardPoints({
      userId: targetUserId,
      deltaPoints: Number.parseInt(points, 10) || 0,
      reason,
      refId,
    });
    setSubmitting(false);
    if (res.ok) {
      hapticSuccess();
      setStatusMsg("Puntos acreditados en el ledger del socio.");
      setRefId("");
    } else {
      setStatusMsg(res.error ?? "No se pudieron acreditar los puntos.");
    }
  };

  const handleDeliver = async (ticketId: string) => {
    const ok = await markRewardTicketDelivered(ticketId);
    if (ok) {
      hapticSuccess();
      setStatusMsg("Ticket marcado como entregado en recepción.");
      await load();
    }
  };

  return (
    <section
      aria-label="Gestión de Recompensas Admin"
      className="space-y-4 rounded-2xl border p-4"
      style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gift size={18} style={{ color: ACCENT.base }} aria-hidden="true" />
          <div>
            <h3 className="text-sm font-bold" style={{ color: TEXT.primary }}>
              Recompensas y Canjes (`REW-*`)
            </h3>
            <p className="font-mono text-xs tabular-nums" style={{ color: TEXT.secondary }}>
              {tickets.filter((t) => t.status === "pending").length} canjes pendientes de entrega
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Recargar tickets de recompensa"
          className="flex h-11 w-11 items-center justify-center rounded-xl border transition-transform active:scale-[0.98]"
          style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
        >
          <RefreshCw size={15} aria-hidden="true" />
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

      <div
        className="space-y-2 rounded-xl border p-3"
        style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
      >
        <p className="text-xs font-bold" style={{ color: TEXT.primary }}>
          Acreditar puntos a socio
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={targetUserId}
            onChange={(e) => setTargetUserId(e.target.value)}
            placeholder="UUID del socio"
            className="h-11 rounded-xl border px-3 font-mono text-xs outline-none"
            style={{ backgroundColor: SURFACE.base, borderColor: GLASS.border, color: TEXT.primary }}
          />
          <input
            type="number"
            min={10}
            step={10}
            value={points}
            onChange={(e) => setPoints(e.target.value)}
            placeholder="Puntos"
            className="h-11 rounded-xl border px-3 font-mono text-xs tabular-nums outline-none"
            style={{ backgroundColor: SURFACE.base, borderColor: GLASS.border, color: TEXT.primary }}
          />
          <AppleSelect
            ariaLabel="Motivo de puntos"
            value={reason}
            onChange={(v) => setReason(v === "streak" ? "streak" : "challenge")}
            options={[
              { value: "challenge", label: "Reto del mes (challenge)" },
              { value: "streak", label: "Racha constante (streak)" },
            ]}
          />
          <input
            type="text"
            value={refId}
            onChange={(e) => setRefId(e.target.value)}
            placeholder="Referencia opcional (ej. Reto Noviembre)"
            className="h-11 rounded-xl border px-3 text-xs outline-none"
            style={{ backgroundColor: SURFACE.base, borderColor: GLASS.border, color: TEXT.primary }}
          />
        </div>
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleGrant()}
          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-transform active:scale-[0.98] disabled:opacity-40"
          style={{ backgroundColor: ACCENT.base, color: TEXT.onAccent }}
        >
          <PlusCircle size={15} aria-hidden="true" />
          <span>{submitting ? "Acreditando…" : "Acreditar puntos"}</span>
        </button>
      </div>

      <div className="space-y-2">
        {tickets.length === 0 ? (
          <p className="text-xs" style={{ color: TEXT.tertiary }}>
            No hay canjes de puntos registrados aún.
          </p>
        ) : (
          tickets.map((t) => {
            const delivered = t.status === "delivered";
            return (
              <div
                key={t.id}
                className="flex items-center justify-between gap-2 rounded-xl border p-3"
                style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
              >
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold tabular-nums" style={{ color: TEXT.primary }}>
                    {t.ticketNumber}
                  </p>
                  <p className="truncate text-xs" style={{ color: TEXT.secondary }}>
                    {t.notes || "Canje de beneficio"} · {t.status}
                  </p>
                </div>
                {delivered ? (
                  <span
                    className="rounded-full px-2.5 py-1 text-xs font-semibold"
                    style={{ backgroundColor: STATUS.success.muted, color: STATUS.success.text }}
                  >
                    Entregado
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleDeliver(t.id)}
                    className="flex h-11 items-center gap-1 rounded-xl px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
                    style={{ backgroundColor: STATUS.success.muted, color: STATUS.success.text }}
                  >
                    <Check size={14} aria-hidden="true" />
                    <span>Validar entrega</span>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
