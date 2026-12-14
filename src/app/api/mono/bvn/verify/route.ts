import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { getClientIp } from "@/utils/rateLimit";
import { consumeQuota, createQuotaExceededResponse } from "@/utils/quotaManager";
import { verifyCaptchaToken, createCaptchaErrorResponse } from "@/utils/captcha";
import { fetchMonoLookup, getMonoLookupCandidateKeys } from "@/utils/mono";
import { enforceMonoGuard } from "@/utils/monoGuard";

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const body = await req.json().catch(() => ({}));
    const { sessionId, method, phone_number, captchaToken } = body;

    // Require EITHER authenticated session OR valid anti-bot CAPTCHA proof token
    let authUser: any = null;
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) authUser = user;
    } catch {}

    if (!authUser) {
      const token = captchaToken || req.headers.get("x-captcha-token");
      const captchaCheck = verifyCaptchaToken(token, clientIp);
      if (!captchaCheck.valid) {
        return createCaptchaErrorResponse(captchaCheck.reason);
      }
    }

    if (!sessionId || !method || typeof sessionId !== "string" || !/^[a-zA-Z0-9_-]{8,120}$/.test(sessionId)) {
      return NextResponse.json({ error: "Missing or invalid BVN verification session." }, { status: 400 });
    }

    const quotaKey = authUser?.id ? `user:${authUser.id}` : `ip:${clientIp}`;
    const quotaResult = consumeQuota("BVN_LOOKUP", quotaKey);
    if (!quotaResult.allowed) {
      return createQuotaExceededResponse(quotaResult);
    }

    if (sessionId.startsWith("ses_sim_") && process.env.NODE_ENV !== "production") {
      return NextResponse.json({
        success: true,
        message: "OTP sent successfully! (Use Test OTP: 123456)"
      });
    }

    if (getMonoLookupCandidateKeys().length === 0) {
      return NextResponse.json({ error: "Mono configuration error." }, { status: 500 });
    }

    const guard = await enforceMonoGuard({
      endpoint: "bvn_verify",
      estimatedCostNgn: 10,
      ip: clientIp,
      user: authUser,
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
        errorMsg = "Alternate phone number not available on this BVN. Please select SMS to Primary Phone or verify instantly with BVN Name Match.";
      }

      return NextResponse.json(
        { error: errorMsg },
        { status: response.status === 200 ? 400 : response.status }
      );
    }

    return NextResponse.json({
      success: true,
      message: data.message
    });

  } catch (err: any) {
    console.error("BVN Verify Error:", err);
    return NextResponse.json({ error: err.message || "Internal server error." }, { status: 500 });
  }
}
