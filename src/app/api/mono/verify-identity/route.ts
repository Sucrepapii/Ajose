import { NextRequest, NextResponse } from "next/server";
import { verifyIdentityWithMono } from "@/utils/mono";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { consumeQuota, createQuotaExceededResponse } from "@/utils/quotaManager";
import { getClientIp } from "@/utils/rateLimit";
import { enforceMonoGuard } from "@/utils/monoGuard";
import {
  checkBvnAttemptGuards,
  checkBvnHashUniqueness,
  hashBvn,
  recordBvnFailedAttempt,
  recordDistinctBvnProbe,
  registerVerifiedBvnHash,
} from "@/utils/bvnSecurity";

export const dynamic = "force-dynamic";

/**
 * POST /api/mono/verify-identity
 * Hardened blind BVN name-match fallback (strictly authenticated, 2-strike lockout,
 * requires BOTH first & last name match, never returns Mono BVN PII to browser).
 */
export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const supabaseServer = await createClient();
    const {
      data: { user },
    } = await supabaseServer.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized. Please log in to verify your identity." },
        { status: 401 }
      );
    }

    const { bvn, nin, phone } = await req.json().catch(() => ({}));
    const cleanBvn = String(bvn || "").replace(/\D/g, "");

    if (!/^\d{11}$/.test(cleanBvn)) {
      return NextResponse.json(
        { error: "A valid 11-digit BVN is required for identity verification." },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();
    const { data: profile } = await adminClient
      .from("users")
      .select("first_name, last_name, bvn_verified, credit_score")
      .eq("id", user.id)
      .maybeSingle();

    // Prevent redundant billable Mono calls if already verified
    if (profile?.bvn_verified || user.user_metadata?.bvn_verified === true) {
      return NextResponse.json({
        success: true,
        verified: true,
        alreadyVerified: true,
        message: "Your identity is already verified on Àjọṣe.",
      });
    }

    // Anti-snooping: 2-strike lockout + max 2 distinct BVNs per user & per IP per day
    const bvnHash = hashBvn(cleanBvn);
    const attemptGuard = checkBvnAttemptGuards({ user, bvnHash, ip: clientIp });
    if (!attemptGuard.allowed) {
      return attemptGuard.errorResponse!;
    }

    // Salted BVN hash uniqueness check BEFORE calling Mono (₦0 cost)
    const uniqueCheck = await checkBvnHashUniqueness(bvnHash, user.id);
    if (!uniqueCheck.available) {
      return uniqueCheck.errorResponse!;
    }

    // Strictly use REGISTERED profile names (never trust arbitrary body firstName/lastName guessing!)
    const meta = user.user_metadata || {};
    const firstName =
      profile?.first_name ||
      meta.first_name ||
      meta.given_name ||
      (meta.full_name ? String(meta.full_name).split(" ")[0] : "");
    const lastName =
      profile?.last_name ||
      meta.last_name ||
      meta.family_name ||
      (meta.full_name ? String(meta.full_name).split(" ").slice(1).join(" ") : "");

    if (!firstName || !lastName) {
      return NextResponse.json(
        {
          error:
            "Please complete your verification using Mono OTP (your profile needs both first and last name for direct match).",
        },
        { status: 400 }
      );
    }

    // Per-user daily quota
    const quotaResult = consumeQuota("BVN_LOOKUP", `user:${user.id}`);
    if (!quotaResult.allowed) {
      return createQuotaExceededResponse(quotaResult);
    }

    // Global Kill Switch, Verified-Email Anti-Bot Gate & DB-Backed Daily Circuit Breaker
    const guard = await enforceMonoGuard({
      endpoint: "verify_identity",
      estimatedCostNgn: 53.75,
      ip: clientIp,
      user,
      billable: true,
    });
    if (!guard.allowed) {
      return guard.errorResponse!;
    }

    await recordDistinctBvnProbe({ user, bvnHash, ip: clientIp });

    const verificationResult = await verifyIdentityWithMono({
      bvn: cleanBvn,
      nin,
      firstName,
      lastName,
      phone,
    });

    if (!verificationResult.verified || !verificationResult.nameMatch) {
      const strike = await recordBvnFailedAttempt(user, "direct_name_mismatch", clientIp);
      // CRITICAL PRIVACY: Blind error message — never reveals Mono's BVN name/phone/DOB
      return NextResponse.json(
        {
          error: strike.locked
            ? "BVN verification failed. Your account verification is now locked after 2 failed attempts — please contact Àjọṣe Support."
            : `BVN verification failed: details do not match your registered profile name. ${strike.remaining} attempt remaining before security lockout.`,
          locked: strike.locked,
          remainingAttempts: strike.remaining,
        },
        { status: strike.locked ? 423 : 422 }
      );
    }

    const currentScore = profile?.credit_score ?? 0;
    const newScore = Math.max(30, currentScore === 0 ? 30 : currentScore);

    const updateData: Record<string, any> = {
      bvn_verified: true,
      credit_score: newScore,
    };
    if (phone && typeof phone === "string" && phone.trim().length >= 10) {
      updateData.phone = phone.trim().slice(0, 24);
    }

    const { error: dbErr } = await adminClient
      .from("users")
      .update(updateData)
      .eq("id", user.id);

    if (dbErr) {
      console.error("Failed to update user profile upon BVN verification:", dbErr);
      throw new Error("Identity verified, but failed to update profile.");
    }

    await registerVerifiedBvnHash(bvnHash, user.id, user.email || "");

    await adminClient.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...meta,
        bvn_verified: true,
        bvn_verified_at: new Date().toISOString(),
        bvn_hash: bvnHash,
        bvn_failed_attempts: 0,
        bvn_locked_at: null,
      },
    });

    // BLIND RESPONSE: Never return raw Mono BVN details back to the client
    return NextResponse.json({
      success: true,
      verified: true,
      message: "Identity verified successfully.",
    });
  } catch (error: any) {
    console.error("Mono Identity Verification API Error:", error);
    return NextResponse.json(
      { error: "Failed to verify identity via Mono API." },
      { status: 500 }
    );
  }
}
