import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { fetchMonoLookup, getMonoLookupCandidateKeys } from "@/utils/mono";
import { getClientIp } from "@/utils/rateLimit";
import { consumeQuota, createQuotaExceededResponse } from "@/utils/quotaManager";
import { enforceMonoGuard } from "@/utils/monoGuard";
import {
  checkBvnHashUniqueness,
  hashBvn,
  MAX_BVN_FAILED_ATTEMPTS,
  recordBvnFailedAttempt,
  registerVerifiedBvnHash,
  verifyBvnSessionOwnership,
  verifyStrictBvnNameMatch,
} from "@/utils/bvnSecurity";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const body = await req.json().catch(() => ({}));
    const { sessionId, otp, bvn, phone } = body;

    // 1. STRICT AUTH: Must be logged in
    const supabaseServer = await createClient();
    const {
      data: { user },
    } = await supabaseServer.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please log in to your Àjọṣe account to complete BVN verification." },
        { status: 401 }
      );
    }

    // 2. Check 2-strike lockout
    const meta = user.user_metadata || {};
    if (meta.bvn_locked_at || Number(meta.bvn_failed_attempts || 0) >= MAX_BVN_FAILED_ATTEMPTS) {
      return NextResponse.json(
        {
          error:
            "BVN verification is locked on this account after 2 failed attempts for security. Please contact Àjọṣe Support to unlock.",
          code: "BVN_ACCOUNT_LOCKED",
          locked: true,
        },
        { status: 423 }
      );
    }

    if (
      !sessionId ||
      !otp ||
      typeof sessionId !== "string" ||
      !/^[a-zA-Z0-9_-]{8,120}$/.test(sessionId) ||
      !/^\d{4,8}$/.test(String(otp).trim())
    ) {
      return NextResponse.json({ error: "Missing or invalid OTP verification fields." }, { status: 400 });
    }

    // 3. Verify session ownership (blocks cross-user session hijacking)
    const ownership = verifyBvnSessionOwnership(sessionId, user);
    if (!ownership.valid) {
      return NextResponse.json(
        { error: "Your BVN verification session has expired or is invalid. Please start again." },
        { status: 403 }
      );
    }

    const quotaResult = consumeQuota("BVN_LOOKUP", `user:${user.id}`);
    if (!quotaResult.allowed) {
      return createQuotaExceededResponse(quotaResult);
    }

    if (getMonoLookupCandidateKeys().length === 0) {
      return NextResponse.json({ error: "Mono configuration error." }, { status: 500 });
    }

    const guard = await enforceMonoGuard({
      endpoint: "bvn_details",
      estimatedCostNgn: 53.75,
      ip: clientIp,
      user,
      billable: true,
    });
    if (!guard.allowed) {
      return guard.errorResponse!;
    }

    const { response, data } = await fetchMonoLookup(
      "https://api.withmono.com/v2/lookup/bvn/details",
      {
        method: "POST",
        headers: {
          "x-session-id": sessionId,
        },
        body: JSON.stringify({ otp: String(otp).trim() }),
      }
    );

    if (!response.ok || data.status !== "successful") {
      const strike = await recordBvnFailedAttempt(user, "invalid_otp", clientIp);
      return NextResponse.json(
        {
          error: strike.locked
            ? "Invalid OTP. Your BVN verification is now locked after 2 failed attempts — please contact Àjọṣe Support."
            : `Invalid or expired OTP. ${strike.remaining} attempt remaining before security lockout.`,
          locked: strike.locked,
          remainingAttempts: strike.remaining,
        },
        { status: strike.locked ? 423 : response.status === 200 ? 400 : response.status }
      );
    }

    const bvnRecord = data.data || {};
    const adminClient = createAdminClient();

    // Compute canonical BVN hash from session binding or verified record (never store raw BVN)
    const canonicalBvnHash =
      ownership.bvnHash ||
      (bvnRecord?.bvn ? hashBvn(String(bvnRecord.bvn)) : bvn ? hashBvn(String(bvn)) : null);

    if (canonicalBvnHash) {
      const uniqueCheck = await checkBvnHashUniqueness(canonicalBvnHash, user.id);
      if (!uniqueCheck.available) {
        return uniqueCheck.errorResponse!;
      }
    }

    // Fetch existing user profile to verify full-name match server-side
    const { data: existingUser } = await adminClient
      .from("users")
      .select("first_name, last_name, credit_score")
      .eq("id", user.id)
      .maybeSingle();

    const registeredFirst =
      existingUser?.first_name || meta.first_name || meta.given_name || "";
    const registeredLast =
      existingUser?.last_name || meta.last_name || meta.family_name || "";

    const nameCheck = verifyStrictBvnNameMatch(bvnRecord, registeredFirst, registeredLast);
    if (!nameCheck.matched) {
      const strike = await recordBvnFailedAttempt(user, "otp_name_mismatch", clientIp);
      // BLIND RESPONSE: Never leak Mono's returned BVN name, phone, or DOB!
      return NextResponse.json(
        {
          error: strike.locked
            ? "BVN verification failed because the details do not match your registered profile. Verification is now locked after 2 failed attempts — please contact Àjọṣe Support."
            : `BVN verification failed: details do not match your registered profile name. ${strike.remaining} attempt remaining before security lockout.`,
          locked: strike.locked,
          remainingAttempts: strike.remaining,
        },
        { status: strike.locked ? 423 : 422 }
      );
    }

    const currentScore = existingUser?.credit_score ?? 0;
    const newScore = Math.max(30, currentScore === 0 ? 30 : currentScore);

    const updateData: Record<string, any> = {
      bvn_verified: true,
      credit_score: newScore,
    };
    if (!existingUser?.first_name && nameCheck.resolvedFirstName) {
      updateData.first_name = nameCheck.resolvedFirstName;
    }
    if (!existingUser?.last_name && nameCheck.resolvedLastName) {
      updateData.last_name = nameCheck.resolvedLastName;
    }
    if (phone && typeof phone === "string" && phone.trim().length >= 10) {
      updateData.phone = phone.trim().slice(0, 24);
    }

    const { error: dbErr } = await adminClient
      .from("users")
      .update(updateData)
      .eq("id", user.id);

    if (dbErr) {
      console.error("Failed to update user profile upon OTP BVN verification:", dbErr);
      return NextResponse.json(
        { error: "Verification succeeded, but profile sync failed. Please retry." },
        { status: 500 }
      );
    }

    // Persist salted BVN hash uniqueness & clear any prior strike flags
    if (canonicalBvnHash) {
      await registerVerifiedBvnHash(canonicalBvnHash, user.id, user.email || "");
    }

    await adminClient.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...meta,
        bvn_verified: true,
        bvn_verified_at: new Date().toISOString(),
        ...(canonicalBvnHash ? { bvn_hash: canonicalBvnHash } : {}),
        bvn_failed_attempts: 0,
        bvn_locked_at: null,
        bvn_active_session_id: null,
        bvn_active_session_hash: null,
      },
    });

    // CRITICAL PRIVACY: Never return raw Mono BVN payload (name, phone, DOB, raw BVN) to browser!
    return NextResponse.json({
      success: true,
      verified: true,
      message: "Identity verified successfully via Mono OTP.",
    });
  } catch (err: any) {
    console.error("BVN Details Error:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
