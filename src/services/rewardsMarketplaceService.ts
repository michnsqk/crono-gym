/**
 * rewardsMarketplaceService.ts — Saldo de puntos (`reward_points_ledger`),
 * catálogo de beneficios canjeables (`products`) y canje seguro vía RPC
 * `redeem_reward_points` (`SECURITY DEFINER`) sin escritura directa de cliente.
 */

import { supabase } from "@lib/supabase";

export type RewardLedgerReason = "streak" | "challenge" | "redeem";

export interface RewardLedgerEntry {
  id: string;
  userId: string;
  deltaPoints: number;
  reason: RewardLedgerReason;
  refId: string | null;
  createdAt: string;
}

export interface RedeemableRewardItem {
  id: string;
  productId: string | null;
  name: string;
  description: string;
  pointsCost: number;
  categoryLabel: string;
}

export interface RewardRedemptionTicket {
  id: string;
  ticketNumber: string;
  userId: string;
  status: string;
  notes: string | null;
  createdAt: string;
}

const FALLBACK_REWARDS: readonly RedeemableRewardItem[] = [
  {
    id: "rew-shake",
    productId: null,
    name: "Batido Proteína Post-Entreno",
    description: "1 scoop whey en barra Cronos Gym",
    pointsCost: 120,
    categoryLabel: "Barra",
  },
  {
    id: "rew-guest-pass",
    productId: null,
    name: "Pase de Invitado (1 día)",
    description: "Trae a un compañero a entrenar gratis",
    pointsCost: 200,
    categoryLabel: "Acceso",
  },
  {
    id: "rew-discount-15",
    productId: null,
    name: "15% Descuento Mensualidad / Tienda",
    description: "Aplicable en recepción Cronos",
    pointsCost: 350,
    categoryLabel: "Beneficio",
  },
];

function safeUuid(val: string | null | undefined): string | null {
  if (!val) return null;
  const t = val.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(t)
    ? t
    : null;
}

/**
 * Calcula el saldo neto actual a partir de los movimientos del ledger.
 */
export function computeRewardBalance(entries: readonly Pick<RewardLedgerEntry, "deltaPoints">[]): number {
  const total = entries.reduce(
    (acc, item) => acc + (Number.isFinite(item.deltaPoints) ? item.deltaPoints : 0),
    0,
  );
  return Math.max(0, total);
}

/**
 * Estima puntos ganados por rachas activas y retos completados cuando el ledger aún no tiene movimientos.
 */
export function estimateActivityPoints(input: {
  streakDays: number;
  completedChallenges: number;
}): { streakPoints: number; challengePoints: number; totalEstimated: number } {
  const streakDays = Math.max(0, Math.floor(input.streakDays || 0));
  const completedChallenges = Math.max(0, Math.floor(input.completedChallenges || 0));
  const streakPoints = streakDays * 15;
  const challengePoints = completedChallenges * 100;
  return {
    streakPoints,
    challengePoints,
    totalEstimated: streakPoints + challengePoints,
  };
}

export function canRedeemReward(balance: number, cost: number): boolean {
  return Number.isFinite(balance) && Number.isFinite(cost) && cost > 0 && balance >= cost;
}

export async function getUserRewardsLedger(userId: string): Promise<RewardLedgerEntry[]> {
  const validUser = safeUuid(userId);
  if (!validUser) return [];
  try {
    const { data, error } = await supabase
      .from("reward_points_ledger")
      .select("*")
      .eq("user_id", validUser)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error || !Array.isArray(data)) return [];
    return data.map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      deltaPoints: Number(row.delta_points) || 0,
      reason:
        row.reason === "challenge" || row.reason === "redeem" ? row.reason : "streak",
      refId: typeof row.ref_id === "string" ? row.ref_id : null,
      createdAt: String(row.created_at),
    }));
  } catch {
    return [];
  }
}

export async function listRedeemableRewards(): Promise<RedeemableRewardItem[]> {
  try {
    const { data, error } = await supabase
      .from("products")
      .select("id, name, description, price, is_active")
      .eq("is_active", true)
      .order("price", { ascending: true })
      .limit(12);

    if (!error && Array.isArray(data) && data.length > 0) {
      return data.map((prod) => {
        const priceNum = Number(prod.price) || 50;
        const pointsCost = Math.max(80, Math.round(priceNum * 2));
        return {
          id: String(prod.id),
          productId: String(prod.id),
          name: String(prod.name),
          description: String(prod.description || "Canje directo en recepción Cronos"),
          pointsCost,
          categoryLabel: "Tienda",
        };
      });
    }
  } catch {
    // Fallback offline or empty store.
  }
  return [...FALLBACK_REWARDS];
}

export async function redeemRewardWithPoints(input: {
  productId: string | null;
  pointsCost: number;
  notes: string;
}): Promise<{ ok: boolean; ticketNumber?: string; newBalance?: number; error?: string }> {
  try {
    const fallbackUuid = "00000000-0000-4000-8000-000000000000";
    const { data, error } = await supabase.rpc("redeem_reward_points", {
      p_product_id: input.productId ?? fallbackUuid,
      p_points_cost: input.pointsCost,
      p_notes: input.notes,
    });

    if (error) return { ok: false, error: error.message };
    const res = data as Record<string, unknown> | null;
    if (!res || res.ok !== true) {
      return {
        ok: false,
        error: typeof res?.error === "string" ? res.error : "Saldo insuficiente",
      };
    }

    return {
      ok: true,
      ticketNumber: typeof res.ticket_number === "string" ? res.ticket_number : undefined,
      newBalance: typeof res.new_balance === "number" ? res.new_balance : undefined,
    };
  } catch {
    return { ok: false, error: "Sin conexión para validar el canje seguro" };
  }
}

export async function adminGrantRewardPoints(input: {
  userId: string;
  deltaPoints: number;
  reason: "streak" | "challenge";
  refId?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const validUser = safeUuid(input.userId);
  if (!validUser) return { ok: false, error: "UUID de usuario inválido" };
  if (!Number.isFinite(input.deltaPoints) || input.deltaPoints === 0) {
    return { ok: false, error: "Cantidad de puntos inválida" };
  }
  try {
    const { error } = await supabase.from("reward_points_ledger").insert({
      user_id: validUser,
      delta_points: Math.round(input.deltaPoints),
      reason: input.reason,
      ref_id: input.refId?.trim() || null,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch {
    return { ok: false, error: "Error de red al acreditar puntos" };
  }
}

export async function listRewardRedemptionTickets(): Promise<RewardRedemptionTicket[]> {
  try {
    const { data, error } = await supabase
      .from("purchase_tickets")
      .select("id, ticket_number, user_id, status, notes, created_at")
      .like("ticket_number", "REW-%")
      .order("created_at", { ascending: false })
      .limit(30);

    if (error || !Array.isArray(data)) return [];
    return data.map((row) => ({
      id: String(row.id),
      ticketNumber: String(row.ticket_number),
      userId: String(row.user_id),
      status: String(row.status),
      notes: typeof row.notes === "string" ? row.notes : null,
      createdAt: String(row.created_at),
    }));
  } catch {
    return [];
  }
}

export async function markRewardTicketDelivered(ticketId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from("purchase_tickets")
      .update({ status: "delivered" })
      .eq("id", ticketId);
    return !error;
  } catch {
    return false;
  }
}
