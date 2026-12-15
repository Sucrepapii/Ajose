import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { getClientIp } from "@/utils/rateLimit";
import { consumeQuota, createQuotaExceededResponse } from "@/utils/quotaManager";
import { fetchMonoLookup, getMonoLookupCandidateKeys } from "@/utils/mono";
import { enforceMonoGuard } from "@/utils/monoGuard";
import { MAX_BVN_FAILED_ATTEMPTS, verifyBvnSessionOwnership } from "@/utils/bvnSecurity";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const body = await req.json().catch(() => ({}));
    const { sessionId, method, phone_number } = body;

    // 1. STRICT AUTH: Must be logged in
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please log in to your Àjọṣe account to continue." },
        { status: 401 }
      );
    }

    // 2. Check 2-strike lockout
    const meta = user.user_metadata || {};
    if (meta.bvn_locked_at || Number(meta.bvn_failed_attempts || 0) >= MAX_BVN_FAILED_ATTEMPTS) {
      return NextResponse.json(
        {
          error:
            "BVN verification is locked on this account after 2 failed attempts. Please contact Àjọṣe Support to unlock.",
          code: "BVN_ACCOUNT_LOCKED",
          locked: true,
        },
        { status: 423 }
      );
    }

    if (
      !sessionId ||
      !method ||
      typeof sessionId !== "string" ||
      !/^[a-zA-Z0-9_-]{8,120}$/.test(sessionId)
    ) {
      return NextResponse.json({ error: "Missing or invalid BVN verification session." }, { status: 400 });
    }

    // 3. Verify this sessionId belongs to THIS exact logged-in user
    const ownership = verifyBvnSessionOwnership(sessionId, user);
    if (!ownership.valid) {
      return NextResponse.json(
        { error: "Your BVN verification session has expired or is invalid. Please restart verification." },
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
      endpoint: "bvn_verify",
      estimatedCostNgn: 10,
      ip: clientIp,
      user,
      billable: true,
    });
    if (!guard.allowed) {
      return guard.errorResponse!;
    }

    const payload: any = { method };
    if (method === "alternate_phone") {
      if (!phone_number) {
        return NextResponse.json(
          { error: "Phone number is required when using an alternate phone." },
          { status: 400 }
        );
      }
      let clean = String(phone_number).replace(/\D/g, "");
      if (clean.startsWith("234") && clean.length >= 13) {
        clean = "0" + clean.slice(-10);
      } else if (clean.length === 10) {
        clean = "0" + clean;
      }
      payload.phone_number = clean;
    }

    const { response, data } = await fetchMonoLookup(
      "https://api.withmono.com/v2/lookup/bvn/verify",
      {
        method: "POST",
        headers: {
          "x-session-id": sessionId,
        },
        body: JSON.stringify(payload),
      }
    );

    if (!response.ok || data.status !== "successful") {
      let errorMsg = data.message || "Failed to send OTP.";
      if (
        method === "alternate_phone" &&
        (errorMsg.toLowerCase().includes("alternate") || errorMsg.toLowerCase().includes("not available"))
      ) {
        errorMsg =
          "Alternate phone number is not registered on this BVN. Please choose SMS to Primary Phone or Email.";
      }

      return NextResponse.json(
        { error: errorMsg },
        { status: response.status === 200 ? 400 : response.status }
      );
    }

    return NextResponse.json({
      success: true,
      message: data.message || "OTP sent successfully.",
    });
  } catch (err: any) {
    console.error("BVN Verify Error:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
