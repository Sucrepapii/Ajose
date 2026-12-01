import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { sanitizeUserProfile } from "@/utils/security/piiSanitizer";
import { whitelistAndValidate, USER_PROFILE_UPDATE_FIELDS } from "@/utils/security/schemaGuard";
import { extractUserProfileFromAuthUser, syncUserDatabaseProfile } from "@/utils/authHelpers";
import { validateAlias, getAliasCooldownStatus } from "@/utils/alias";
import crypto from "crypto";

function hashPin(pin: string, userId: string): string {
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY || "ajose_secure_pin_salt_2026";
  return crypto
    .createHash("sha256")
    .update(`${pin}:${userId}:${salt}`)
    .digest("hex");
}

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let { data: dbUser } = await supabase
      .from("users")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    const { firstName, lastName, phone, email, nickname } = extractUserProfileFromAuthUser(user);

    // Auto-heal if database record is missing or incomplete
    if (!dbUser || !dbUser.first_name || !dbUser.last_name || !dbUser.phone) {
      try {
        const synced = await syncUserDatabaseProfile(user);
        if (synced) {
          dbUser = synced;
        }
      } catch (_) {}
    }

    const userMeta = user.user_metadata || {};
    
    const mergedProfile = {
      ...userMeta,
      ...(dbUser || {}),
      first_name: dbUser?.first_name || firstName || userMeta.first_name || "",
      last_name: dbUser?.last_name || lastName || userMeta.last_name || "",
      nickname: dbUser?.nickname || nickname || userMeta.nickname || "",
      alias_set_at: dbUser?.alias_set_at || userMeta.alias_set_at || null,
      alias_auto_generated: Boolean(dbUser?.alias_auto_generated),
      phone: dbUser?.phone || phone || userMeta.phone || "",
      id: user.id,
      email: user.email || email,
      bank_name: dbUser?.bank_name ?? null,
      account_number: dbUser?.account_number ?? null,
      account_name: dbUser?.account_name ?? null,
      bvn: dbUser?.bvn || userMeta.bvn || null,
      nin: dbUser?.nin || userMeta.nin || null,
      bvn_verified: Boolean(dbUser?.bvn_verified),
      has_pin: Boolean(userMeta.has_pin || userMeta.pin_hash)
    };

    // PII Protection: Sanitize profile and mask BVN/NIN before sending to client
    const safeProfile = sanitizeUserProfile(mergedProfile, true);

    return NextResponse.json({ success: true, profile: safeProfile });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch profile." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    // 1. IDOR Protection: Always strictly bind to authenticated session user
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized. Please log in." }, { status: 401 });
    }

    const rawBody = await req.json().catch(() => ({}));

    // 2. Mass Assignment Protection: Strict Schema Whitelisting
    const validation = whitelistAndValidate<any>(rawBody, USER_PROFILE_UPDATE_FIELDS);
    if (!validation.isValid) {
      return validation.errorResponse!;
    }

    const { pin } = rawBody;
    const sanitized = validation.sanitized;
    const adminSupabase = createAdminClient();

    // 3. IDOR Guard: Verify that bank account changes are protected by transaction PIN
    const { data: currentDbUser } = await adminSupabase
      .from("users")
      .select("bank_name, account_number, first_name, last_name, nickname, alias_normalized, alias_set_at, alias_auto_generated")
      .eq("id", user.id)
      .maybeSingle();

    const userHasPin = Boolean(user.user_metadata?.has_pin && user.user_metadata?.pin_hash);
    const bankChanged = 
      (rawBody.bank_name && rawBody.bank_name !== currentDbUser?.bank_name) ||
      (rawBody.account_number && rawBody.account_number !== currentDbUser?.account_number);

    if (userHasPin && bankChanged) {
      if (!pin) {
        return NextResponse.json({
          error: "A 4-digit PIN is required to authorize changes to your payout bank account.",
          requiresPin: true
        }, { status: 403 });
      }

      const enteredHash = hashPin(pin, user.id);
      if (enteredHash !== user.user_metadata.pin_hash) {
        return NextResponse.json({
          error: "Incorrect 4-digit Transaction PIN. Bank account update rejected.",
          requiresPin: true
        }, { status: 403 });
      }
    }

    // 4. Enforce Public Alias Governance if nickname is being modified
    const coreUpdatePayload: Record<string, any> = {
      first_name: sanitized.first_name || "",
      last_name: sanitized.last_name || "",
      phone: sanitized.phone || ""
    };

    let resolvedNickname = currentDbUser?.nickname || user.user_metadata?.nickname || "";
    let resolvedAliasSetAt = currentDbUser?.alias_set_at || user.user_metadata?.alias_set_at || null;

    if (typeof sanitized.nickname === "string" && sanitized.nickname.trim() !== "") {
      const requestedClean = sanitized.nickname.trim().replace(/^@+/, "");
      const currentClean = (currentDbUser?.nickname || "").trim();
      const aliasIsChanging =
        requestedClean.toLowerCase() !== currentClean.toLowerCase() ||
        requestedClean !== currentClean ||
        Boolean(currentDbUser?.alias_auto_generated);

      if (aliasIsChanging) {
        const aliasCheck = validateAlias(requestedClean, {
          firstName: sanitized.first_name || currentDbUser?.first_name,
          lastName: sanitized.last_name || currentDbUser?.last_name,
        });
        if (!aliasCheck.valid) {
          return NextResponse.json({ error: aliasCheck.error }, { status: 400 });
        }

        // Enforce 30-day cooldown if an explicit alias was already set
        if (resolvedAliasSetAt && !currentDbUser?.alias_auto_generated) {
          const cooldown = getAliasCooldownStatus(resolvedAliasSetAt);
          if (!cooldown.canChange) {
            return NextResponse.json(
              {
                error: `Your public alias is locked for ${cooldown.daysRemaining} more day${cooldown.daysRemaining === 1 ? "" : "s"} (30-day cooldown). Other profile fields can be saved without changing your alias.`,
              },
              { status: 429 }
            );
          }
        }

        // Global case-insensitive uniqueness check
        const { data: existingAlias } = await adminSupabase
          .from("users")
          .select("id")
          .or(`alias_normalized.eq.${aliasCheck.normalized},nickname.ilike.${aliasCheck.cleaned}`)
          .limit(2);

        if ((existingAlias || []).some((row: any) => row.id !== user.id)) {
          return NextResponse.json(
            { error: `@${aliasCheck.cleaned} is already taken. Please choose another alias.` },
            { status: 409 }
          );
        }

        resolvedNickname = aliasCheck.cleaned;
        resolvedAliasSetAt = new Date().toISOString();
        coreUpdatePayload.nickname = aliasCheck.cleaned;
        coreUpdatePayload.alias_normalized = aliasCheck.normalized;
        coreUpdatePayload.alias_set_at = resolvedAliasSetAt;
        coreUpdatePayload.alias_auto_generated = false;
      }
    }

    const { error: dbError } = await adminSupabase
      .from("users")
      .update(coreUpdatePayload)
      .eq("id", user.id);

    if (dbError) {
      if (dbError.message?.includes("column") && dbError.message?.includes("does not exist")) {
        const legacyPayload = {
          first_name: coreUpdatePayload.first_name,
          last_name: coreUpdatePayload.last_name,
          phone: coreUpdatePayload.phone,
          ...(coreUpdatePayload.nickname ? { nickname: coreUpdatePayload.nickname } : {}),
        };
        await adminSupabase.from("users").update(legacyPayload).eq("id", user.id);
      } else {
        console.warn("Could not update public.users table directly:", dbError.message);
      }
    }

    // 5. Update Supabase Auth user_metadata with sanitized whitelist
    const updatedMetadata = {
      ...user.user_metadata,
      first_name: sanitized.first_name ?? user.user_metadata?.first_name,
      last_name: sanitized.last_name ?? user.user_metadata?.last_name,
      nickname: resolvedNickname,
      ...(resolvedAliasSetAt ? { alias_set_at: resolvedAliasSetAt } : {}),
      phone: sanitized.phone ?? user.user_metadata?.phone,
      bank_name: null,
      account_number: null,
      account_name: null,
      next_of_kin_name: sanitized.next_of_kin_name || "",
      next_of_kin_relationship: sanitized.next_of_kin_relationship || "",
      next_of_kin_phone: sanitized.next_of_kin_phone || "",
      next_of_kin_email: sanitized.next_of_kin_email || "",
      next_of_kin_address: sanitized.next_of_kin_address || "",
      guarantor_name: sanitized.guarantor_name || "",
      guarantor_phone: sanitized.guarantor_phone || "",
      guarantor_relationship: sanitized.guarantor_relationship || ""
    };

    const { error: authUpdateError } = await adminSupabase.auth.admin.updateUserById(user.id, {
      user_metadata: updatedMetadata
    });

    if (authUpdateError) {
      throw new Error(authUpdateError.message);
    }

    return NextResponse.json({
      success: true,
      message: "Profile and Next of Kin records saved successfully!"
    });
  } catch (err: any) {
    console.error("Profile update error:", err);
    return NextResponse.json({ error: err.message || "Failed to update profile." }, { status: 500 });
  }
}
