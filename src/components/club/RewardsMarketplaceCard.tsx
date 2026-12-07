/**
 * RewardsMarketplaceCard.tsx — Tienda de beneficios por puntos (`reward_points_ledger`)
 * conectados con rachas y retos (`gym_challenges`) para atletas Cronos Gym.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Award, Flame, Gift, RefreshCw } from "lucide-react";
import { ACCENT, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import { hapticLight, hapticSuccess } from "@/lib/pwa/haptics";
import {
  canRedeemReward,
  computeRewardBalance,
  estimateActivityPoints,
  getUserRewardsLedger,
  listRedeemableRewards,
  redeemRewardWithPoints,
  type RedeemableRewardItem,
  type RewardLedgerEntry,
} from "@/services/rewardsMarketplaceService";

interface RewardsMarketplaceCardProps {
  userId: string;
  streakDays?: number;
  completedChallenges?: number;
}

export function RewardsMarketplaceCard({
  userId,
  streakDays = 0,
  completedChallenges = 0,
}: RewardsMarketplaceCardProps) {
  const [ledger, setLedger] = useState<RewardLedgerEntry[]>([]);
  const [rewards, setRewards] = useState<RedeemableRewardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [entries, catalog] = await Promise.all([
      getUserRewardsLedger(userId),
      listRedeemableRewards(),
    ]);
    setLedger(entries);
    setRewards(catalog);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const balance = useMemo(() => computeRewardBalance(ledger), [ledger]);
  const estimated = useMemo(
    () => estimateActivityPoints({ streakDays, completedChallenges }),
    [streakDays, completedChallenges],
  );

  const handleRedeem = async (item: RedeemableRewardItem) => {
    hapticLight();
    setRedeemingId(item.id);
    setFeedback(null);
    const res = await redeemRewardWithPoints({
      productId: item.productId,
      pointsCost: item.pointsCost,
      notes: `Canje: ${item.name}`,
    });
    setRedeemingId(null);
    if (res.ok) {
      hapticSuccess();
      setFeedback({
        ok: true,
        text: `Canje confirmado · Ticket ${res.ticketNumber ?? "REW"} generado para recepción.`,
      });
      await load();
    } else {
      setFeedback({
        ok: false,
        text: res.error ?? "No se pudo completar el canje.",
      });
    }
  };

  return (
    <section
      aria-label="Marketplace de Recompensas"
      className="space-y-3 rounded-2xl border p-4"
      style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Gift size={18} style={{ color: ACCENT.base }} aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold" style={{ color: TEXT.primary }}>
              Cronos Rewards · Beneficios
            </h3>
            <p className="font-mono text-xs tabular-nums" style={{ color: TEXT.secondary }}>
              Saldo confirmado: {balance} pts
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Actualizar puntos"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform active:scale-[0.98]"
          style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border, color: TEXT.primary }}
        >
          <RefreshCw size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div
          className="rounded-xl border p-3"
          style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
        >
          <div className="flex items-center gap-1.5">
            <Flame size={14} style={{ color: STATUS.warning.text }} aria-hidden="true" />
            <span className="text-xs font-semibold" style={{ color: TEXT.secondary }}>
              Racha activa
            </span>
          </div>
          <p className="mt-1 font-mono text-sm font-bold tabular-nums" style={{ color: TEXT.primary }}>
            +{estimated.streakPoints} pts
          </p>
        </div>
        <div
          className="rounded-xl border p-3"
          style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
        >
          <div className="flex items-center gap-1.5">
            <Award size={14} style={{ color: STATUS.success.text }} aria-hidden="true" />
            <span className="text-xs font-semibold" style={{ color: TEXT.secondary }}>
              Retos del club
            </span>
          </div>
          <p className="mt-1 font-mono text-sm font-bold tabular-nums" style={{ color: TEXT.primary }}>
            +{estimated.challengePoints} pts
          </p>
        </div>
      </div>

      {feedback && (
        <p
          role="status"
          className="rounded-xl border px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: feedback.ok ? STATUS.success.muted : STATUS.warning.muted,
            borderColor: feedback.ok ? STATUS.success.border : STATUS.warning.border,
            color: feedback.ok ? STATUS.success.text : STATUS.warning.text,
          }}
        >
          {feedback.text}
        </p>
      )}

      {loading ? (
        <p className="py-2 text-xs" style={{ color: TEXT.secondary }}>
          Cargando catálogo de beneficios…
        </p>
      ) : (
        <div className="space-y-2">
          {rewards.map((item) => {
            const affordable = canRedeemReward(balance, item.pointsCost);
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border p-3"
                style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold" style={{ color: TEXT.primary }}>
                    {item.name}
                  </p>
                  <p className="truncate text-xs" style={{ color: TEXT.secondary }}>
                    {item.description}
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-bold tabular-nums" style={{ color: STATUS.warning.text }}>
                    {item.pointsCost} pts · {item.categoryLabel}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!affordable || redeemingId === item.id}
                  onClick={() => void handleRedeem(item)}
                  className="h-11 shrink-0 rounded-xl px-3 text-xs font-semibold transition-transform active:scale-[0.98] disabled:opacity-40"
                  style={{
                    backgroundColor: affordable ? ACCENT.base : SURFACE.base,
                    color: affordable ? TEXT.onAccent : TEXT.tertiary,
                  }}
                >
                  {redeemingId === item.id ? "Canjeando…" : "Canjear"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
