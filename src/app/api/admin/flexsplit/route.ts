import { NextRequest, NextResponse } from "next/server";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { createAdminClient } from "@/utils/supabase/admin";
import { clampFeePct } from "@/utils/flexsplit";

export const dynamic = "force-dynamic";

async function requireFlexSplitAdmin() {
  const session = await getSuperAdminSession();
  if (!session.isAuthenticated) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (session.role === "Event Partner") {
    return { error: NextResponse.json({ error: "Forbidden for Event Partner role." }, { status: 403 }) };
  }
  return { session };
}

/**
 * GET /api/admin/flexsplit
 * Super Admin / Operations console data:
 *  - All vendors (pending/approved/suspended) with fee configuration
 *  - All FlexSplit escrow plans (vendor & custom user_account)
 *  - Immutable Neutral Channel & Buyer Due-Diligence legal consents log
 */
export async function GET() {
  try {
    const auth = await requireFlexSplitAdmin();
    if (auth.error) return auth.error;

    const adminClient = createAdminClient();

    const [{ data: vendors, error: vErr }, { data: plans }, { data: consents }] = await Promise.all([
      adminClient
        .from("flexsplit_vendors")
        .select("*")
        .order("created_at", { ascending: false }),
      adminClient
        .from("flexsplit_plans")
        .select(`
          id, plan_code, vendor_id, initiated_by, payout_destination, mode, title, category,
          buyer_name, buyer_email, buyer_phone, target_amount_naira, fee_pct, fee_amount_naira,
          total_payable_naira, amount_paid_naira, is_hard_deadline, deadline_at, grace_deadline_at,
          grace_used, status, voucher_code, redeemed_at, settled_at, created_at,
          flexsplit_vendors ( business_name, slug, bank_name, account_number, account_name )
        `)
        .order("created_at", { ascending: false })
        .limit(150),
      adminClient
        .from("flexsplit_legal_consents")
        .select(`
          id, plan_id, vendor_id, payer_email, agreement_version, consent_text_sha256,
          ip_address, user_agent, accepted_at,
          flexsplit_plans ( plan_code, title )
        `)
        .order("accepted_at", { ascending: false })
        .limit(100),
    ]);

    if (vErr && (vErr.code === "42P01" || vErr.message?.includes("does not exist"))) {
      return NextResponse.json({
        success: true,
        tablesMissing: true,
        vendors: [],
        plans: [],
        consents: [],
        stats: null,
      });
    }
    if (vErr) throw new Error(vErr.message);

    const safeVendors = vendors || [];
    const safePlans = plans || [];
    const safeConsents = consents || [];

    const stats = {
      pendingVendors: safeVendors.filter((v) => v.status === "pending").length,
      approvedVendors: safeVendors.filter((v) => v.status === "approved").length,
      totalPlans: safePlans.length,
      totalEscrowHeldNaira: safePlans
        .filter((p) => ["active", "grace_period", "fully_funded", "redeemed"].includes(p.status))
        .reduce((sum, p) => sum + Number(p.amount_paid_naira || 0), 0),
      readyToSettleCount: safePlans.filter(
        (p) => p.status === "redeemed" || (p.status === "fully_funded" && p.payout_destination === "user_account")
      ).length,
      totalSettledNaira: safePlans
        .filter((p) => p.status === "settled")
        .reduce((sum, p) => sum + Number(p.target_amount_naira || 0), 0),
      totalConsentsLogged: safeConsents.length,
    };

    return NextResponse.json({
      success: true,
      tablesMissing: false,
      vendors: safeVendors,
      plans: safePlans,
      consents: safeConsents,
      stats,
    });
  } catch (err: any) {
    console.error("GET /api/admin/flexsplit error:", err);
    return NextResponse.json({ error: err.message || "Failed to load admin FlexSplit data." }, { status: 500 });
  }
}

/**
 * PATCH /api/admin/flexsplit
 * Admin governance actions:
 *  - approve_vendor / suspend_vendor / update_vendor_fee (strictly clamped 0.5% - 2.0%)
 *  - mark_settled / mark_refunded
 */
export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireFlexSplitAdmin();
    if (auth.error) return auth.error;

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const adminClient = createAdminClient();
    const nowIso = new Date().toISOString();

    if (action === "approve_vendor" || action === "suspend_vendor" || action === "update_vendor_fee") {
      const vendorId = String(body.vendorId || "");
      if (!vendorId) {
        return NextResponse.json({ error: "vendorId is required." }, { status: 400 });
      }

      const updates: Record<string, any> = { updated_at: nowIso };
      if (action === "approve_vendor") updates.status = "approved";
      if (action === "suspend_vendor") updates.status = "suspended";

      if (body.feePct !== undefined) {
        updates.fee_pct = clampFeePct(Number(body.feePct));
      }
      if (["customer", "vendor", "split"].includes(body.feePayer)) {
        updates.fee_payer = body.feePayer;
      }
      if (["independent", "enterprise"].includes(body.tier)) {
        updates.tier = body.tier;
      }

      const { data: updated, error } = await adminClient
        .from("flexsplit_vendors")
        .update(updates)
        .eq("id", vendorId)
        .select("*")
        .single();

      if (error) throw new Error(error.message);
      return NextResponse.json({ success: true, vendor: updated });
    }

    if (action === "mark_settled" || action === "mark_refunded") {
      const planId = String(body.planId || "");
      if (!planId) {
        return NextResponse.json({ error: "planId is required." }, { status: 400 });
      }

      const updates: Record<string, any> = {
        status: action === "mark_settled" ? "settled" : "refunded",
        updated_at: nowIso,
      };
      if (action === "mark_settled") updates.settled_at = nowIso;

      const { data: updated, error } = await adminClient
        .from("flexsplit_plans")
        .update(updates)
        .eq("id", planId)
        .select("*")
        .single();

      if (error) throw new Error(error.message);
      return NextResponse.json({ success: true, plan: updated });
    }

    return NextResponse.json({ error: "Unsupported admin FlexSplit action." }, { status: 400 });
  } catch (err: any) {
    console.error("PATCH /api/admin/flexsplit error:", err);
    return NextResponse.json({ error: err.message || "Admin action failed." }, { status: 500 });
  }
}
