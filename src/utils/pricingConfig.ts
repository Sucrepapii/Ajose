/**
 * Single Source of Truth for Àjọṣe Pricing, Fee Caps, and Organizer Limits.
 *
 * Used across both backend billing routes (sweep, reminders, mandate, group create)
 * and public-facing marketing copy so numbers ALWAYS match reality.
 */

export const DAILY_AUTOMATION_FEE_NGN = 100;
export const WEEKLY_AUTOMATION_FEE_NGN = 300;
export const MONTHLY_STANDARD_FEE_PCT = 2.0;
export const MONTHLY_FEE_CAP_NGN = 10000;
export const MAX_ADMIN_COMMISSION_PCT = 10;
export const EARLY_EXIT_FEE_PCT = 15; // 10% platform, 5% circle organizer

/**
 * Calculates the exact platform fee on a single contribution debit.
 *  - Daily: flat ₦100 per debit
 *  - Weekly: flat ₦300 per debit
 *  - Monthly / Biweekly: percentage fee (default 2.0%, lower with referrals/VIP),
 *    strictly capped at ₦10,000 per debit.
 */
export function calculatePlatformDebitFee(
  contributionAmount: number,
  frequency: string = "monthly",
  feePct: number = MONTHLY_STANDARD_FEE_PCT
): number {
  const freq = (frequency || "monthly").toLowerCase();
  const safeAmount = Math.max(0, Number(contributionAmount || 0));

  if (freq === "daily") return DAILY_AUTOMATION_FEE_NGN;
  if (freq === "weekly") return WEEKLY_AUTOMATION_FEE_NGN;

  const safePct = Math.max(0, Number.isFinite(feePct) ? feePct : MONTHLY_STANDARD_FEE_PCT);
  return Math.min(MONTHLY_FEE_CAP_NGN, Math.round((safeAmount * safePct) / 100));
}

/**
 * Clamps organizer/admin commission strictly within 0% to 10%.
 */
export function clampAdminCommissionPct(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(MAX_ADMIN_COMMISSION_PCT, Math.round(num * 100) / 100));
}
