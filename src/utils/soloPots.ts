import type { SupabaseClient } from "@supabase/supabase-js";

export const SOLO_POT_FLAT_FEE_NGN = 200;
export const ALLOWED_LOCK_MONTHS = [3, 6, 9, 12] as const;
export type AllowedLockMonths = (typeof ALLOWED_LOCK_MONTHS)[number];

export const SOLO_POT_MIN_CONTRIBUTION_NGN = 1000;
export const SOLO_POT_MAX_CONTRIBUTION_NGN = 20000000;

export const SOLO_POT_CATEGORIES = [
  { id: "rent", label: "Rent & Housing", emoji: "🏠" },
  { id: "december", label: "Detty December", emoji: "🎉" },
  { id: "business", label: "Business & Capital", emoji: "💼" },
  { id: "travel", label: "Travel & Japa", emoji: "✈️" },
  { id: "education", label: "Tuition & Fees", emoji: "🎓" },
  { id: "emergency", label: "Rainy Day Vault", emoji: "🛡️" },
  { id: "goal", label: "Personal Target", emoji: "🎯" },
] as const;

export type SoloPotStatus =
  | "active"
  | "matured"
  | "payout_requested"
  | "payout_sent"
  | "withdrawn";

export interface SoloPotRecord {
  id: string;
  user_id: string;
  name: string;
  category: string;
  target_amount: number;
  current_balance: number;
  funding_mode: "mono_auto" | "manual_only";
  auto_debit_enabled: boolean;
  auto_debit_amount: number;
  debit_day: number;
  next_debit_at: string | null;
  lock_months: AllowedLockMonths;
  unlock_at: string;
  lock_mode: "strict";
  status: SoloPotStatus;
  payout_requested_at: string | null;
  payout_reference: string | null;
  payout_sent_at: string | null;
  payout_sent_by: string | null;
  payout_confirmed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SoloPotTransactionRecord {
  id: string;
  pot_id: string;
  user_id: string;
  type: "auto_debit" | "manual_topup" | "maturity_payout";
  rail: "mono_solo" | "flutterwave" | "moniepoint_manual";
  amount: number;
  fee_amount: number;
  net_amount: number;
  status: "pending" | "successful" | "failed";
  reference: string;
  provider_tx_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export function isValidLockMonths(val: unknown): val is AllowedLockMonths {
  const num = Number(val);
  return ALLOWED_LOCK_MONTHS.includes(num as AllowedLockMonths);
}

/**
 * Invite-only beta gate: ONLY users explicitly invited by Super Admin
 * (`user_metadata.solo_pots_invited === true`) — or Super Admins previewing —
 * can see or use Solo Pots.
 */
export function hasSoloPotAccess(
  userMeta?: Record<string, unknown> | null,
  isSuperAdmin: boolean = false
): boolean {
  return Boolean(userMeta?.solo_pots_invited === true || isSuperAdmin);
}

/**
 * Dedicated Mono Payments secret key for the separate "Àjọṣe Solo Vaults" Mono App
 * whose settlement bank is configured to Moniepoint MFB (never touches Wema).
 */
export function getMonoSoloSecretKey(): string | null {
  const raw = process.env.MONO_SOLO_PAYMENTS_SECRET_KEY;
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  if (cleaned.length < 6) return null;
  if (process.env.NODE_ENV === "production" && cleaned.startsWith("test_")) {
    return null;
  }
  return cleaned;
}

export function getFlutterwaveSoloSubaccountId(): string | null {
  const raw = process.env.FLW_SOLO_POT_SUBACCOUNT_ID;
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  return cleaned.length > 3 ? cleaned : null;
}

export function computeUnlockDate(lockMonths: AllowedLockMonths, fromDate = new Date()): Date {
  const d = new Date(fromDate.getTime());
  d.setMonth(d.getMonth() + lockMonths);
  return d;
}

/**
 * Computes the next monthly debit date on `debitDay` (1..28) at 09:00 WAT (08:00 UTC).
 */
export function computeNextDebitDate(debitDay: number, fromDate = new Date()): Date {
  const safeDay = Math.max(1, Math.min(28, Math.floor(debitDay || 25)));
  const candidate = new Date(
    Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), safeDay, 8, 0, 0, 0)
  );
  // If today's debit window has already passed (or is less than 24h away), schedule next month
  if (candidate.getTime() <= fromDate.getTime() + 12 * 60 * 60 * 1000) {
    candidate.setUTCMonth(candidate.getUTCMonth() + 1);
  }
  return candidate;
}

export function advanceMonthlyDebitDate(debitDay: number, currentDueDate: Date): Date {
  const safeDay = Math.max(1, Math.min(28, Math.floor(debitDay || 25)));
  const next = new Date(
    Date.UTC(
      currentDueDate.getUTCFullYear(),
      currentDueDate.getUTCMonth() + 1,
      safeDay,
      8,
      0,
      0,
      0
    )
  );
  return next;
}

export function isPotMatured(pot: { unlock_at: string; status?: string }, nowMs = Date.now()): boolean {
  if (
    pot.status === "matured" ||
    pot.status === "payout_requested" ||
    pot.status === "payout_sent" ||
    pot.status === "withdrawn"
  ) {
    return true;
  }
  const unlockMs = Date.parse(pot.unlock_at);
  return !Number.isNaN(unlockMs) && nowMs >= unlockMs;
}

/**
 * Checks whether a Postgres error indicates the solo_pots migration hasn't been applied yet.
 */
export function isSoloPotsTableMissingError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  const msg = String((err as { message?: string })?.message || "").toLowerCase();
  return code === "42P01" || msg.includes("solo_pots") && msg.includes("does not exist");
}

/**
 * Recalculates a pot's authoritative balance strictly from verified `successful` ledger rows.
 * Eliminates any risk of double-crediting when webhook + redirect verify race.
 */
export async function syncSoloPotBalanceFromLedger(
  supabaseAdmin: SupabaseClient,
  potId: string
): Promise<number> {
  const { data: txs, error } = await supabaseAdmin
    .from("solo_pot_transactions")
    .select("type, net_amount, status")
    .eq("pot_id", potId)
    .eq("status", "successful");

  if (error) {
    throw error;
  }

  let balance = 0;
  for (const tx of txs || []) {
    const net = Number(tx.net_amount || 0);
    if (tx.type === "auto_debit" || tx.type === "manual_topup") {
      balance += net;
    } else if (tx.type === "maturity_payout") {
      balance -= net;
    }
  }

  const safeBalance = Math.max(0, Math.round(balance * 100) / 100);

  await supabaseAdmin
    .from("solo_pots")
    .update({
      current_balance: safeBalance,
      updated_at: new Date().toISOString(),
    })
    .eq("id", potId);

  return safeBalance;
}
