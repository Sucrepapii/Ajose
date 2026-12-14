import { NextRequest, NextResponse } from "next/server";
import { verifyIdentityWithMono } from "@/utils/mono";
import { consumeQuota, createQuotaExceededResponse } from "@/utils/quotaManager";
import { getClientIp } from "@/utils/rateLimit";
import { enforceMonoGuard } from "@/utils/monoGuard";

export async function POST(req: NextRequest) {
  try {
    const { createClient } = await import("@/utils/supabase/server");
    const supabaseServer = await createClient();
    const { data: { user } } = await supabaseServer.auth.getUser();

    // STRICT: Never allow unauthenticated callers to trigger billable Mono Lookup calls!
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized. Please log in to verify your identity." },
        { status: 401 }
      );
    }

    const { bvn, nin, phone, firstName: bodyFirst, lastName: bodyLast } = await req.json().catch(() => ({}));

    if (!bvn || !/^\d{11}$/.test(String(bvn).trim())) {
      return NextResponse.json(
        { error: "A valid 11-digit BVN is required for identity verification." },
        { status: 400 }
      );
    }

    const { data: profile } = await supabaseServer
      .from("users")
      .select("first_name, last_name, bvn_verified")
      .eq("id", user.id)
      .maybeSingle();

    // Prevent redundant billable Mono calls if already verified
    if (profile?.bvn_verified) {
      return NextResponse.json({
        success: true,
        alreadyVerified: true,
        message: "Your identity is already verified on Àjọṣe.",
      });
    }

    // Strict daily quota per authenticated user to stop wallet drain
    const quotaResult = consumeQuota("BVN_LOOKUP", `user:${user.id}`);
    if (!quotaResult.allowed) {
      return createQuotaExceededResponse(quotaResult);
    }

    const guard = await enforceMonoGuard({
      endpoint: "verify_identity",
      estimatedCostNgn: 53.75,
      ip: getClientIp(req),
      user,
      billable: true,
    });
    if (!guard.allowed) {
      return guard.errorResponse!;
    }

    let firstName = profile?.first_name || bodyFirst;
    let lastName = profile?.last_name || bodyLast;

    // Fallback to user_metadata (e.g. Google OAuth metadata) if names are still missing
    if (!firstName || !lastName) {
      const meta = user.user_metadata || {};
      firstName = firstName || meta.first_name || meta.given_name || (meta.full_name ? meta.full_name.split(" ")[0] : "");
      lastName = lastName || meta.last_name || meta.family_name || (meta.full_name ? meta.full_name.split(" ").slice(1).join(" ") : "");
    }

    const verificationResult = await verifyIdentityWithMono({
      bvn,
      nin,
      firstName,
      lastName,
      phone,
    });

    if (!verificationResult.verified) {
      return NextResponse.json(
        { error: verificationResult.message },
        { status: 422 }
      );
    }

    // Strictly check if nameMatch is true
    if (!verificationResult.nameMatch) {
      return NextResponse.json(
        { error: "BVN validation failed: The name associated with this BVN does not match your registered profile." },
        { status: 422 }
      );
    }

    if (user) {
      const { data: existingUser } = await supabaseServer
        .from('users')
        .select('credit_score')
        .eq('id', user.id)
        .maybeSingle();

      const currentScore = existingUser?.credit_score ?? 0;
      const newScore = Math.max(30, currentScore === 0 ? 30 : currentScore);

      const updateData: Record<string, any> = {
        bvn_verified: true,
        credit_score: newScore,
      };

      if (phone) updateData.phone = phone;

      if (verificationResult.details?.firstName) {
        updateData.first_name = verificationResult.details.firstName;
      }
      if (verificationResult.details?.lastName) {
        updateData.last_name = verificationResult.details.lastName;
      }

      const { error: dbErr } = await supabaseServer
        .from('users')
        .update(updateData)
        .eq('id', user.id);

      if (dbErr) {
        console.error("Failed to update user profile upon BVN verification:", dbErr);
        throw new Error("Identity verified, but failed to update profile. Details: " + dbErr.message);
      }
    }

    return NextResponse.json({
      success: true,
      message: verificationResult.message,
      details: verificationResult.details,
    });
  } catch (error: any) {
    console.error("Mono Identity Verification API Error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to verify identity via Mono API" },
      { status: 500 }
    );
  }
}
