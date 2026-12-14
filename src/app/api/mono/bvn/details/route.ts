import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { fetchMonoLookup, getMonoLookupCandidateKeys } from "@/utils/mono";
import { getClientIp } from "@/utils/rateLimit";
import { consumeQuota, createQuotaExceededResponse } from "@/utils/quotaManager";
import { verifyCaptchaToken, createCaptchaErrorResponse } from "@/utils/captcha";
import { enforceMonoGuard } from "@/utils/monoGuard";

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const body = await req.json().catch(() => ({}));
    const { sessionId, otp, bvn, phone, captchaToken } = body;

    let authUser: any = null;
    try {
      const supabaseServer = await createClient();
      const { data: { user } } = await supabaseServer.auth.getUser();
      if (user) authUser = user;
    } catch {}

    if (!authUser) {
      const token = captchaToken || req.headers.get("x-captcha-token");
      const captchaCheck = verifyCaptchaToken(token, clientIp);
      if (!captchaCheck.valid) {
        return createCaptchaErrorResponse(captchaCheck.reason);
      }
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

    const quotaKey = authUser?.id ? `user:${authUser.id}` : `ip:${clientIp}`;
    const quotaResult = consumeQuota("BVN_LOOKUP", quotaKey);
    if (!quotaResult.allowed) {
      return createQuotaExceededResponse(quotaResult);
    }

    let bvnRecord: any = null;

    if (sessionId.startsWith("ses_sim_") && process.env.NODE_ENV !== "production") {
      if (otp !== "123456" && otp.length !== 6) {
        return NextResponse.json({ error: "Invalid test OTP. Please enter 123456." }, { status: 400 });
      }
      bvnRecord = {
        first_name: "DEMO",
        last_name: "USER",
        phone_number: phone || "08012345678",
        bvn: bvn || "22222222222"
      };
    } else {
      if (getMonoLookupCandidateKeys().length === 0) {
        return NextResponse.json({ error: "Mono configuration error." }, { status: 500 });
      }

      const guard = await enforceMonoGuard({
        endpoint: "bvn_details",
        estimatedCostNgn: 53.75,
        ip: clientIp,
        user: authUser,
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
          body: JSON.stringify({ otp }),
        }
      );

      if (!response.ok || data.status !== "successful") {
        return NextResponse.json(
          { error: data.message || "Failed to verify OTP or fetch details." },
          { status: response.status === 200 ? 400 : response.status }
        );
      }

      bvnRecord = data.data;
    }

    // Success! Update Supabase Profile if an authenticated user session already exists
    try {
      const adminClient = createAdminClient();
      const supabaseServer = await createClient();
      const { data: { user } } = await supabaseServer.auth.getUser();

      if (user) {
        const { data: existingUser } = await adminClient
          .from("users")
          .select("credit_score")
          .eq("id", user.id)
          .maybeSingle();

        const currentScore = existingUser?.credit_score ?? 0;
        const newScore = Math.max(30, currentScore === 0 ? 30 : currentScore);

        const updateData: any = {
          bvn_verified: true,
          credit_score: newScore,
        };
        if (bvnRecord?.first_name || bvnRecord?.firstName) {
          updateData.first_name = bvnRecord?.first_name || bvnRecord?.firstName;
        }
        if (bvnRecord?.last_name || bvnRecord?.lastName) {
          updateData.last_name = bvnRecord?.last_name || bvnRecord?.lastName;
        }
        if (bvnRecord?.phone_number || bvnRecord?.phone || phone) {
          updateData.phone = bvnRecord.phone_number || bvnRecord.phone || phone;
        }

        await adminClient.from("users").update(updateData).eq("id", user.id);
      }
    } catch (e) {
      console.warn("Could not auto-update user profile in details route:", e);
    }

    return NextResponse.json({
      success: true,
      message: "Identity verified successfully.",
      details: bvnRecord
    });

  } catch (err: any) {
    console.error("BVN Details Error:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
