import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getClientIp } from "@/utils/rateLimit";
import { enforceMonoGuard } from "@/utils/monoGuard";

export const dynamic = "force-dynamic";

/**
 * Checks the live status of a Mono Direct Debit Mandate
 * 
 * Calls GET https://api.withmono.com/v3/payments/mandates/{mandateId}
 * Updates user_metadata if approved / active.
 */
export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ownMandateId = user.user_metadata?.mono_mandate_id;
    const requestedMandateId = req.nextUrl.searchParams.get("mandateId");
    if (requestedMandateId && (!ownMandateId || requestedMandateId !== ownMandateId)) {
      return NextResponse.json(
        { error: "Forbidden. You can only query your own Direct Debit mandate status." },
        { status: 403 }
      );
    }
    const mandateId = ownMandateId;

    if (!mandateId) {
      return NextResponse.json({ error: "Mandate ID required" }, { status: 400 });
    }

    const guard = await enforceMonoGuard({
      endpoint: "mandate_status",
      estimatedCostNgn: 0,
      ip: getClientIp(req),
      user,
      billable: false,
    });
    if (!guard.allowed) {
      return guard.errorResponse!;
    }

    const monoSecretKey = process.env.MONO_PAYMENTS_SECRET_KEY || process.env.MONO_SECRET_KEY;
    if (!monoSecretKey) {
      return NextResponse.json({ error: "Mono payments secret key not configured." }, { status: 500 });
    }

    const monoRes = await fetch(`https://api.withmono.com/v3/payments/mandates/${mandateId}`, {
      headers: {
        "mono-sec-key": monoSecretKey,
        "accept": "application/json"
      },
      signal: AbortSignal.timeout(15000),
    });

    const data = await monoRes.json();
    if (!monoRes.ok || data.status !== "successful") {
      return NextResponse.json(
        { error: data.message || "Could not retrieve mandate status." },
        { status: monoRes.status === 200 ? 400 : monoRes.status }
      );
    }

    const mandate = data.data;
    const isApproved = Boolean(
      mandate?.approved ||
      mandate?.ready_to_debit ||
      mandate?.status === "approved" ||
      mandate?.status === "active"
    );

    const adminClient = createAdminClient();
    if (isApproved && (user.user_metadata?.mono_mandate_status !== "approved" || user.user_metadata?.mono_mandate_id !== mandateId)) {
      await adminClient.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...user.user_metadata,
          mono_mandate_id: mandateId,
          mono_mandate_status: "approved",
          mono_mandate_approved: true,
          mono_mandate_ready_to_debit: true,
          mono_mandate_approved_at: new Date().toISOString()
        }
      });

      // Award +30 Trust Score points for activating Direct Debit Mandate (reaching at least 60)
      try {
        const { data: userProfile } = await adminClient
          .from("users")
          .select("credit_score")
          .eq("id", user.id)
          .maybeSingle();

        const currentScore = userProfile?.credit_score ?? 0;
        const newScore = Math.min(100, Math.max(60, currentScore + 30));

        await adminClient
          .from("users")
          .update({ credit_score: newScore })
          .eq("id", user.id);
      } catch (scoreErr) {
        console.warn("Could not boost trust score on mandate approval:", scoreErr);
      }
    }

    return NextResponse.json({
      success: true,
      mandateId,
      status: mandate?.status || "unknown",
      approved: isApproved,
      readyToDebit: Boolean(mandate?.ready_to_debit),
      accountName: mandate?.account_name,
      accountNumber: mandate?.account_number,
      bankName: mandate?.institution?.name,
      nibssCode: mandate?.nibss_code
    });

  } catch (err: any) {
    console.error("[Mono Mandate Status Error]:", err);
    return NextResponse.json({ error: err.message || "Internal server error" }, { status: 500 });
  }
}
