import type { SupabaseClient } from "@supabase/supabase-js";

export interface PartnerReferralCampaign {
  code: string;
  label: string;
  feePct: number;
  expiresAt: string; // ISO-8601 timestamp when BOTH new signups & existing promo rates revert to standard 2.0%
  expiresLabel: string;
  note: string;
  headline: string;
}

/**
 * The Owambe Party 6-month promotional cutoff (6 months from Dec 20, 2026 -> Jun 20, 2027 23:59:59 WAT).
 * After this timestamp:
 *  1. Existing Owambe QR users automatically revert to standard 2.0% (unless they earned a lower referral tier).
 *  2. Anyone scanning old printed banners no longer receives the 1.5% perk (standard 2.0% applies).
 */
export const OWAMBE_PROMO_EXPIRES_AT = "2027-06-20T23:59:59+01:00";

/**
 * Official event & partner referral codes.
 * Any user signing up via `?ref=OWAMBE` (including the printed 8x8ft & roll-up banners)
 * while the campaign is active is automatically attributed to the primary Super Admin account
 * and receives the time-limited 1.5% VIP fee until June 20, 2027.
 */
export const PARTNER_REFERRAL_CAMPAIGNS: Record<string, PartnerReferralCampaign> = {
  OWAMBE: {
    code: "OWAMBE",
    label: "The Owambe Party VIP",
    feePct: 1.5,
    expiresAt: OWAMBE_PROMO_EXPIRES_AT,
    expiresLabel: "June 20, 2027",
    note: "The Owambe Party Partner QR (1.5% VIP Fee — reverts to 2.0% after Jun 20, 2027)",
    headline: "Owambe VIP Perk Active — 1.5% Platform Fee (Valid until Jun 20, 2027)",
  },
};

export function getPartnerReferralCampaign(rawCode?: string | null): PartnerReferralCampaign | null {
  if (!rawCode) return null;
  const clean = rawCode.trim().toUpperCase();
  return PARTNER_REFERRAL_CAMPAIGNS[clean] || null;
}

export function isPartnerCampaignActive(
  campaign: PartnerReferralCampaign | null,
  nowMs: number = Date.now()
): boolean {
  if (!campaign) return false;
  const expiryMs = Date.parse(campaign.expiresAt);
  if (Number.isNaN(expiryMs)) return false;
  return nowMs <= expiryMs;
}

/**
 * Resolves a user's active custom_platform_fee_pct, automatically returning `null`
 * (reverts to standard 2.0% / earned referral tier) if `custom_fee_expires_at` has passed.
 */
export function getActiveCustomFeePct(
  meta?: Record<string, unknown> | null,
  fallbackProfileFee?: unknown,
  nowMs: number = Date.now()
): number | null {
  const expiresAtRaw = meta?.custom_fee_expires_at;
  if (typeof expiresAtRaw === "string" && expiresAtRaw.trim()) {
    const expiryMs = Date.parse(expiresAtRaw);
    if (!Number.isNaN(expiryMs) && nowMs > expiryMs) {
      return null;
    }
  }

  const metaFee = meta?.custom_platform_fee_pct;
  if (typeof metaFee === "number" && Number.isFinite(metaFee) && metaFee >= 0) {
    return metaFee;
  }

  if (
    typeof fallbackProfileFee === "number" &&
    Number.isFinite(fallbackProfileFee) &&
    fallbackProfileFee >= 0
  ) {
    return fallbackProfileFee;
  }

  return null;
}

export interface ApplyReferralResult {
  success: boolean;
  status?: number;
  error?: string;
  message?: string;
  code?: string;
  referrerId?: string;
  referrerName?: string;
  appliedFeePct?: number | null;
  campaignLabel?: string | null;
}

/**
 * Resolves a referral code (standard member code OR official partner campaign like `OWAMBE`),
 * attributes `referred_by` + `public.referrals`, and locks in any campaign VIP fee override
 * across BOTH Supabase Auth `user_metadata` and `public.users`.
 */
export async function applyReferralCodeToUser(
  supabaseAdmin: SupabaseClient,
  userId: string,
  rawCode: string,
  options?: {
    onlyIfNotAlreadyReferred?: boolean;
  }
): Promise<ApplyReferralResult> {
  const cleanCode = (rawCode || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32);
  if (!cleanCode) {
    return { success: false, status: 400, error: "Referral code is required." };
  }

  const campaign = getPartnerReferralCampaign(cleanCode);

  // Check if user already has a referrer when running automatic OAuth/signup attribution
  if (options?.onlyIfNotAlreadyReferred) {
    try {
      const { data: currentUser } = await supabaseAdmin
        .from("users")
        .select("referred_by")
        .eq("id", userId)
        .maybeSingle();

      if (currentUser?.referred_by) {
        return {
          success: true,
          code: cleanCode,
          message: "Referral already attributed.",
          appliedFeePct: null,
          campaignLabel: campaign?.label || null,
        };
      }
    } catch {
      // Ignore if column doesn't exist yet
    }
  }

  // 1. Resolve referrer: check explicit referral_code first
  let referrer: { id: string; first_name?: string | null } | null = null;
  try {
    const { data: directMatch, error: directErr } = await supabaseAdmin
      .from("users")
      .select("id, first_name")
      .ilike("referral_code", cleanCode)
      .maybeSingle();

    if (directErr && directErr.code === "42703" && !campaign) {
      return {
        success: false,
        status: 503,
        error: "Referral system database migration is pending in Supabase.",
      };
    }

    if (directMatch) {
      referrer = directMatch;
    }
  } catch {
    // Fall through to Super Admin attribution if partner campaign
  }

  // 2. For official partner campaigns (e.g. OWAMBE), fall back to the primary Super Admin account
  if (!referrer && campaign) {
    try {
      const { data: superAdmins } = await supabaseAdmin
        .from("users")
        .select("id, first_name")
        .eq("is_super_admin", true)
        .order("created_at", { ascending: true })
        .limit(1);

      if (superAdmins && superAdmins.length > 0) {
        referrer = superAdmins[0];
      }
    } catch {
      // Best effort
    }
  }

  if (!referrer && !campaign) {
    return { success: false, status: 404, error: "Invalid referral code." };
  }

  if (referrer && referrer.id === userId) {
    return { success: false, status: 400, error: "You cannot refer yourself." };
  }

  // 3. Attribute referral in public.users and public.referrals (if referrer resolved)
  if (referrer) {
    try {
      await supabaseAdmin
        .from("users")
        .update({ referred_by: referrer.id })
        .eq("id", userId);
    } catch {
      // Best-effort if column is pending migration
    }

    try {
      await supabaseAdmin.from("referrals").upsert(
        {
          referrer_id: referrer.id,
          referred_user_id: userId,
          referral_code: cleanCode,
        },
        { onConflict: "referred_user_id" }
      );
    } catch {
      // Fallback insert without explicit onConflict target
      try {
        await supabaseAdmin.from("referrals").upsert({
          referrer_id: referrer.id,
          referred_user_id: userId,
          referral_code: cleanCode,
        });
      } catch {
        // Ignore duplicate / schema notice
      }
    }
  }

  // 4. If official partner campaign (e.g. OWAMBE) is STILL ACTIVE (before Jun 20, 2027), lock in 1.5% with expiry
  let appliedFeePct: number | null = null;
  const campaignActive = isPartnerCampaignActive(campaign);
  if (campaign && campaignActive) {
    try {
      const { data: authUserRes } = await supabaseAdmin.auth.admin.getUserById(userId);
      const existingMeta = (authUserRes?.user?.user_metadata || {}) as Record<string, unknown>;
      const existingActiveFee = getActiveCustomFeePct(existingMeta);
      const hasBetterExistingRate =
        existingActiveFee !== null && existingActiveFee < campaign.feePct;

      const targetFee = hasBetterExistingRate ? existingActiveFee : campaign.feePct;
      appliedFeePct = targetFee;

      await supabaseAdmin.auth.admin.updateUserById(userId, {
        user_metadata: {
          ...existingMeta,
          custom_platform_fee_pct: targetFee,
          custom_fee_note: hasBetterExistingRate ? existingMeta.custom_fee_note : campaign.note,
          custom_fee_expires_at: hasBetterExistingRate
            ? existingMeta.custom_fee_expires_at ?? null
            : campaign.expiresAt,
          custom_fee_updated_at: new Date().toISOString(),
          custom_fee_updated_by: `Partner QR: ${campaign.code}`,
          referral_campaign: campaign.code,
        },
      });

      // Mirror into public.users for direct SQL / referralTiers queries
      try {
        await supabaseAdmin
          .from("users")
          .update({
            custom_platform_fee_pct: targetFee,
            custom_fee_note: campaign.note,
          })
          .eq("id", userId);
      } catch {
        // Ignore if optional columns are not yet present in public.users
      }
    } catch (feeErr) {
      console.warn(`[PartnerReferral] Could not apply ${campaign.code} fee override:`, feeErr);
    }
  }

  return {
    success: true,
    code: cleanCode,
    referrerId: referrer?.id,
    referrerName: referrer?.first_name || (campaign ? campaign.label : "a member"),
    appliedFeePct,
    campaignLabel: campaignActive ? campaign?.label || null : null,
    message:
      campaign && campaignActive
        ? `${campaign.label} applied! Your ${campaign.feePct.toFixed(1)}% VIP platform fee is active until ${campaign.expiresLabel}.`
        : campaign
          ? `Welcome to Àjọṣe! Your referral was recorded (the 6-month ${campaign.code} promo window ended on ${campaign.expiresLabel}).`
          : `Referral code applied! You were referred by ${referrer?.first_name || "a member"}.`,
  };
}
