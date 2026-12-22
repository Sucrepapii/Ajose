import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { enforceMonoGuard } from "@/utils/monoGuard";
import { getMonoSoloSecretKey, hasSoloPotAccess } from "@/utils/soloPots";

export const dynamic = "force-dynamic";

/**
 * GET /api/solo-pots/mandate/status
 * Checks approval status of the member's dedicated Solo Vault Mono eMandate.
 */
export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminClient = createAdminClient();
    const { data: profile } = await adminClient
      .from("users")
      .select("is_super_admin")
      .eq("id", user.id)
      .maybeSingle();

    const meta = (user.user_metadata || {}) as Record<string, unknown>;
    if (!hasSoloPotAccess(meta, Boolean(profile?.is_super_admin))) {
      return NextResponse.json({ error: "Solo Pots is invite-only." }, { status: 403 });
    }

    const mandateId = String(meta.mono_solo_mandate_id || "").trim();
    if (!mandateId) {
      return NextResponse.json({
        approved: false,
        status: "not_initiated",
        mandateId: null,
      });
    }

    if (
      meta.mono_solo_mandate_approved === true ||
      String(meta.mono_solo_mandate_status || "").toLowerCase() === "approved"
    ) {
      return NextResponse.json({
        approved: true,
        status: "approved",
        mandateId,
      });
    }

    const soloSecretKey = getMonoSoloSecretKey();
    if (!soloSecretKey) {
      return NextResponse.json({
        approved: false,
        status: String(meta.mono_solo_mandate_status || "initiated"),
        mandateId,
      });
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";

    const guard = await enforceMonoGuard({
      endpoint: "mandate_status",
      estimatedCostNgn: 15,
      ip,
      user,
      billable: true,
      checkVerifiedEmail: true,
    });
    if (!guard.allowed && guard.errorResponse) {
      return guard.errorResponse;
    }

    const res = await fetch(`https://api.withmono.com/v3/payments/mandates/${encodeURIComponent(mandateId)}`, {
      headers: {
        Accept: "application/json",
        "mono-sec-key": soloSecretKey,
      },
      signal: AbortSignal.timeout(12000),
    });

    const data = await res.json().catch(() => ({}));
    const rawStatus = String(data?.data?.status || data?.status || "").toLowerCase();
    const readyToDebit = Boolean(data?.data?.ready_to_debit);
    const approved = readyToDebit || rawStatus === "approved" || rawStatus === "active";

    await adminClient.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...meta,
        mono_solo_mandate_status: approved ? "approved" : rawStatus || "pending",
        mono_solo_mandate_approved: approved,
      },
    });

    return NextResponse.json({
      approved,
      status: approved ? "approved" : rawStatus || "pending",
      mandateId,
    });
  } catch (err: unknown) {
    console.error("[Solo Mandate Status Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to verify Solo Vault mandate." },
      { status: 500 }
    );
  }
}
