import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { verifyVoucherPin } from "@/utils/flexsplit";

export const dynamic = "force-dynamic";

/**
 * POST /api/flexsplit/vendor/redeem
 * In-store / delivery Voucher Redemption Desk.
 * Verified vendor enters customer's AJOSE-FX-... code + 6-digit one-time Release PIN
 * ONLY AFTER customer inspects and receives the item/voucher.
 * Transitions plan atomically: fully_funded -> redeemed (queuing escrow settlement).
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminClient = createAdminClient();
    const { data: vendor } = await adminClient
      .from("flexsplit_vendors")
      .select("id, business_name, status, fee_pct, fee_payer")
      .eq("owner_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!vendor) {
      return NextResponse.json({ error: "Vendor profile not found." }, { status: 404 });
    }
    if (vendor.status !== "approved") {
      return NextResponse.json({ error: "Only approved vendors can redeem FlexSplit vouchers." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const voucherCode = String(body.voucherCode || "").trim().toUpperCase();
    const pin = String(body.pin || "").trim();

    if (!voucherCode || !/^\d{6}$/.test(pin)) {
      return NextResponse.json(
        { error: "Enter a valid AJOSE-FX voucher code and 6-digit customer release PIN." },
        { status: 400 }
      );
    }

    const { data: plan } = await adminClient
      .from("flexsplit_plans")
      .select("*")
      .ilike("voucher_code", voucherCode)
      .eq("vendor_id", vendor.id)
      .maybeSingle();

    if (!plan) {
      return NextResponse.json(
        { error: "Voucher code not found for your storefront. Double-check the code." },
        { status: 404 }
      );
    }

    if (plan.status === "redeemed" || plan.status === "settled") {
      return NextResponse.json(
        { error: `This voucher was already redeemed on ${new Date(plan.redeemed_at || plan.updated_at).toLocaleString()}.` },
        { status: 409 }
      );
    }

    if (plan.status !== "fully_funded") {
      return NextResponse.json(
        { error: `Cannot redeem: this plan is currently '${plan.status.replace("_", " ")}' and not 100% funded.` },
        { status: 400 }
      );
    }

    if (!plan.voucher_pin_hash || !verifyVoucherPin(plan.voucher_code, pin, plan.voucher_pin_hash)) {
      return NextResponse.json(
        { error: "Invalid 6-digit release PIN. Ask the buyer to verify their PIN from their Àjọṣe email/receipt." },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error: updateErr } = await adminClient
      .from("flexsplit_plans")
      .update({
        status: "redeemed",
        redeemed_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", plan.id)
      .eq("status", "fully_funded")
      .select("id, plan_code, title, buyer_name, target_amount_naira, fee_pct, voucher_code, redeemed_at")
      .maybeSingle();

    if (updateErr || !updated) {
      return NextResponse.json({ error: "Voucher was already redeemed concurrently." }, { status: 409 });
    }

    const fullFee = Math.round((Number(updated.target_amount_naira) * Number(vendor.fee_pct || 0)) / 100);
    const vendorFeeShare =
      vendor.fee_payer === "vendor" ? fullFee : vendor.fee_payer === "split" ? Math.round(fullFee / 2) : 0;
    const netSettlementNaira = Math.max(0, Number(updated.target_amount_naira) - vendorFeeShare);

    return NextResponse.json({
      success: true,
      message: `Voucher ${updated.voucher_code} verified & redeemed! ₦${netSettlementNaira.toLocaleString()} is queued for settlement to your registered bank account.`,
      redemption: {
        planCode: updated.plan_code,
        title: updated.title,
        buyerName: updated.buyer_name,
        targetAmountNaira: Number(updated.target_amount_naira),
        vendorFeeShareNaira: vendorFeeShare,
        netSettlementNaira,
        redeemedAt: updated.redeemed_at,
      },
    });
  } catch (err: any) {
    console.error("POST /api/flexsplit/vendor/redeem error:", err);
    return NextResponse.json({ error: err.message || "Voucher redemption failed." }, { status: 500 });
  }
}
