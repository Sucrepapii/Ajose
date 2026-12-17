import type { SupabaseClient } from "@supabase/supabase-js";

export interface PartnerReferralCampaign {
  code: string;
  label: string;
  feePct: number;
  note: string;
  headline: string;
}

/**
 * Official event & partner referral codes.
 * Any user signing up via `?ref=OWAMBE` (including the printed 8x8ft & roll-up banners)
 * is automatically attributed to the primary Super Admin account (unless a specific user
 * already owns the `OWAMBE` referral code) and receives the locked-in VIP fee rate.
 */
export const PARTNER_REFERRAL_CAMPAIGNS: Record<string, PartnerReferralCampaign> = {
  OWAMBE: {
    code: "OWAMBE",
    label: "The Owambe Party VIP",
    feePct: 1.5,
    note: "The Owambe Party Partner QR (1.5% VIP Fee)",
    headline: "Owambe VIP Perk Active — 1.5% Platform Fee Unlocked",
  },
};

export function getPartnerReferralCampaign(rawCode?: string | null): PartnerReferralCampaign | null {
  if (!rawCode) return null;
  const clean = rawCode.trim().toUpperCase();
  return PARTNER_REFERRAL_CAMPAIGNS[clean] || null;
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

  // 4. If official partner campaign (e.g. OWAMBE), lock in the VIP platform fee (1.5%)
  let appliedFeePct: number | null = null;
  if (campaign) {
    try {
      const { data: authUserRes } = await supabaseAdmin.auth.admin.getUserById(userId);
      const existingMeta = authUserRes?.user?.user_metadata || {};
      const existingFee =
        typeof existingMeta.custom_platform_fee_pct === "number"
          ? existingMeta.custom_platform_fee_pct
          : null;

      // Never worsen an existing lower VIP rate
      const targetFee =
        existingFee !== null && existingFee < campaign.feePct
          ? existingFee
          : campaign.feePct;

      appliedFeePct = targetFee;

      await supabaseAdmin.auth.admin.updateUserById(userId, {
        user_metadata: {
          ...existingMeta,
          custom_platform_fee_pct: targetFee,
          custom_fee_note:
            existingFee !== null && existingFee < campaign.feePct
              ? existingMeta.custom_fee_note
              : campaign.note,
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
    campaignLabel: campaign?.label || null,
    message: campaign
      ? `${campaign.label} applied! Your ${campaign.feePct.toFixed(1)}% VIP platform fee is now locked in.`
      : `Referral code applied! You were referred by ${referrer?.first_name || "a member"}.`,
  };
}
