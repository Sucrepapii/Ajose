import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { syncUserDatabaseProfile } from "@/utils/authHelpers";
import { validateAlias } from "@/utils/alias";
import { applyReferralCodeToUser } from "@/utils/partnerReferral";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/register-profile
 * Server-side profile persistence during account registration.
 *
 * Security guarantees:
 * 1. Requires EITHER an active authenticated session matching `id`, OR a freshly
 *    created Supabase Auth signup (<5 min old) whose email matches and whose
 *    public.users profile has not been initialized yet (one-time signup sync).
 * 2. Strict field allowlist — prevents mass-assignment of privileged columns
 *    (bvn_verified, credit_score, is_super_admin, bank details, etc.).
 */
export async function POST(req: NextRequest) {
  try {
    const payload = await req.json().catch(() => ({}));
    const id = typeof payload.id === "string" ? payload.id.trim() : "";
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    const first_name = typeof payload.first_name === "string" ? payload.first_name.trim().slice(0, 80) : undefined;
    const last_name = typeof payload.last_name === "string" ? payload.last_name.trim().slice(0, 80) : undefined;
    const phone = typeof payload.phone === "string" ? payload.phone.trim().slice(0, 24) : undefined;
    const nickname = typeof payload.nickname === "string" ? payload.nickname.trim().slice(0, 32) : undefined;
    const referral_code =
      typeof payload.referral_code === "string"
        ? payload.referral_code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32)
        : undefined;

    if (!id || !email) {
      return NextResponse.json(
        { error: "User ID and Email are required." },
        { status: 400 }
      );
    }

    const supabaseAdmin = createAdminClient();

    // 1. Check for authenticated session first
    let sessionAuthorized = false;
    try {
      const supabase = await createClient();
      const { data: { user: sessionUser } } = await supabase.auth.getUser();
      if (sessionUser && sessionUser.id === id) {
        sessionAuthorized = true;
      }
    } catch (_) {}

    // 2. Verify user exists in Supabase Auth and email matches
    const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.getUserById(id);
    if (authErr || !authData?.user) {
      return NextResponse.json({ error: "Invalid user account." }, { status: 404 });
    }

    if ((authData.user.email || "").toLowerCase() !== email) {
      return NextResponse.json({ error: "Unauthorized profile update." }, { status: 403 });
    }

    // If caller has no active session (e.g. email confirmation pending right after signUp),
    // allow ONLY a one-time bootstrap within 5 minutes of account creation before profile exists.
    if (!sessionAuthorized) {
      const createdAtMs = authData.user.created_at ? new Date(authData.user.created_at).getTime() : 0;
      const isFreshSignup = createdAtMs > 0 && Date.now() - createdAtMs <= 5 * 60 * 1000;

      const { data: existingProfile } = await supabaseAdmin
        .from("users")
        .select("id, first_name, phone")
        .eq("id", id)
        .maybeSingle();

      const alreadyBootstrapped = Boolean(existingProfile?.first_name && existingProfile?.phone);
      if (!isFreshSignup || alreadyBootstrapped) {
        return NextResponse.json(
          { error: "Unauthorized. Active session required to modify this profile." },
          { status: 401 }
        );
      }
    }

    // 3. Strictly allowlisted fields only (blocks mass-assignment)
    const safePayload: Record<string, any> = {
      ...(first_name ? { first_name } : {}),
      ...(last_name ? { last_name } : {}),
      ...(phone ? { phone } : {}),
    };

    if (nickname) {
      const aliasCheck = validateAlias(nickname, {
        firstName: first_name,
        lastName: last_name,
      });
      if (aliasCheck.valid) {
        safePayload.nickname = aliasCheck.cleaned;
        safePayload.alias_normalized = aliasCheck.normalized;
        safePayload.alias_set_at = new Date().toISOString();
        safePayload.alias_auto_generated = false;
      }
    }

    // 4. Sync user profile into public.users database table
    const updatedProfile = await syncUserDatabaseProfile(authData.user, safePayload);

    // 5. Sync allowlisted Auth user_metadata fields only
    try {
      const existingMeta = authData.user.user_metadata || {};
      const fullName = `${first_name || ""} ${last_name || ""}`.trim();
      await supabaseAdmin.auth.admin.updateUserById(id, {
        user_metadata: {
          ...existingMeta,
          first_name: first_name || existingMeta.first_name,
          last_name: last_name || existingMeta.last_name,
          full_name: fullName || existingMeta.full_name,
          name: fullName || existingMeta.name,
          phone: phone || existingMeta.phone,
          nickname: safePayload.nickname || updatedProfile?.nickname || existingMeta.nickname,
          ...(safePayload.alias_set_at ? { alias_set_at: safePayload.alias_set_at } : {}),
        },
      });
    } catch (metaErr) {
      console.warn("Could not sync Auth user_metadata on register-profile:", metaErr);
    }

    // 6. Apply referral / partner QR campaign (e.g. OWAMBE -> Admin attribution + 1.5% VIP fee)
    if (referral_code) {
      try {
        await applyReferralCodeToUser(supabaseAdmin, id, referral_code, {
          onlyIfNotAlreadyReferred: true,
        });
      } catch (refErr) {
        console.warn("Referral attribution notice on register-profile:", refErr);
      }
    }

    return NextResponse.json({
      success: true,
      profile: updatedProfile,
    });
  } catch (err: any) {
    console.error("Register profile API error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to persist user profile." },
      { status: 500 }
    );
  }
}
