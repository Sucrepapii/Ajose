import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { generateVoucherCredentials } from "@/utils/flexsplit";

export const dynamic = "force-dynamic";

/**
 * POST /api/flexsplit/verify
 * Strict server-side anti-replay verification for Paylode & Flutterwave FlexSplit payments.
 *  - Verifies status & exact amount directly with Paylode / Flutterwave API
 *  - Prevents replay via unique gateway_reference & idempotent verified check
 *  - Issues Redemption Voucher Code + 6-digit PIN when plan reaches 100% funding
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const reference = String(body.reference || "").trim();
    const transactionId = body.transactionId ? String(body.transactionId).trim() : null;

    if (!reference) {
      return NextResponse.json({ error: "Transaction reference is required." }, { status: 400 });
    }

    const adminClient = createAdminClient();

    // 1. Lookup authoritative payment record
    const { data: payment } = await adminClient
      .from("flexsplit_payments")
      .select("*")
      .eq("gateway_reference", reference)
      .maybeSingle();

    if (!payment) {
      return NextResponse.json({ error: "Payment reference not recognized." }, { status: 404 });
    }

    // Idempotent guard: already verified
    if (payment.status === "verified") {
      const { data: plan } = await adminClient
        .from("flexsplit_plans")
        .select("plan_code, status, amount_paid_naira, total_payable_naira, voucher_code")
        .eq("id", payment.plan_id)
        .maybeSingle();

      return NextResponse.json({
        success: true,
        verified: true,
        alreadyVerified: true,
        plan,
      });
    }

    // 2. Verify with the exact gateway that created this reference
    let gatewayVerified = false;
    let verifiedAmountNaira = 0;
    let gatewayTxId: string | null = transactionId;
    let rawMeta: any = null;

    if (payment.gateway === "paylode") {
      const secretKey = process.env.PAYLODE_SECRET_KEY;
      if (!secretKey) {
        return NextResponse.json({ error: "Paylode verification not configured." }, { status: 500 });
      }
      const res = await fetch(
        `https://api.paylodeservices.com/api/v1/transactions/status/${encodeURIComponent(reference)}`,
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${secretKey}`,
          },
          cache: "no-store",
        }
      );
      const data = await res.json().catch(() => null);
      rawMeta = data;
      const statusStr = String(data?.data?.status || "").toUpperCase();
      if (res.ok && (statusStr === "SUCCESS" || statusStr === "SUCCESSFUL")) {
        gatewayVerified = true;
        // Paylode returns kobo in data.amount
        verifiedAmountNaira = data?.data?.amount ? Number(data.data.amount) / 100 : 0;
        gatewayTxId = String(data?.data?.id || data?.data?.reference || reference);
      }
    } else if (payment.gateway === "flutterwave") {
      const flwSecretKey = process.env.FLW_SECRET_KEY;
      if (!flwSecretKey) {
        return NextResponse.json({ error: "Flutterwave verification not configured." }, { status: 500 });
      }
      const flwUrl = transactionId
        ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`
        : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`;

      const res = await fetch(flwUrl, {
        headers: { Authorization: `Bearer ${flwSecretKey}` },
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      rawMeta = data;
      if (
        res.ok &&
        data?.status === "success" &&
        data?.data?.status === "successful" &&
        data?.data?.tx_ref === reference &&
        data?.data?.currency === "NGN"
      ) {
        gatewayVerified = true;
        verifiedAmountNaira = Number(data.data.amount || 0);
        gatewayTxId = String(data.data.id || transactionId || reference);
      }
    }

    if (!gatewayVerified) {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          error: "Gateway has not confirmed this payment as successful yet.",
        },
        { status: 400 }
      );
    }

    // 3. Strict amount integrity check (allow ₦1 rounding tolerance)
    const expected = Number(payment.expected_amount_naira);
    if (verifiedAmountNaira + 1 < expected) {
      await adminClient
        .from("flexsplit_payments")
        .update({
          status: "failed",
          verified_amount_naira: verifiedAmountNaira,
          raw_verification_meta: { mismatch: true, expected, verifiedAmountNaira },
        })
        .eq("id", payment.id);

      return NextResponse.json(
        {
          success: false,
          verified: false,
          error: `Amount mismatch: expected ₦${expected.toLocaleString()}, received ₦${verifiedAmountNaira.toLocaleString()}.`,
        },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();

    // 4. Atomically transition payment from 'initiated' -> 'verified' (prevents concurrent double-credit!)
    const { data: lockedPay, error: lockErr } = await adminClient
      .from("flexsplit_payments")
      .update({
        status: "verified",
        verified_amount_naira: verifiedAmountNaira,
        gateway_tx_id: gatewayTxId,
        raw_verification_meta: rawMeta,
        verified_at: nowIso,
      })
      .eq("id", payment.id)
      .eq("status", "initiated")
      .select("id")
      .maybeSingle();

    if (lockErr || !lockedPay) {
      return NextResponse.json({ success: true, verified: true, alreadyVerified: true });
    }

    // 5. Credit target installment row (if specified)
    if (payment.installment_id) {
      const { data: inst } = await adminClient
        .from("flexsplit_installments")
        .select("*")
        .eq("id", payment.installment_id)
        .maybeSingle();

      if (inst) {
        const nextPaid = Number(inst.amount_paid_naira || 0) + verifiedAmountNaira;
        const isFullyPaid = nextPaid + 1 >= Number(inst.amount_due_naira);
        await adminClient
          .from("flexsplit_installments")
          .update({
            amount_paid_naira: nextPaid,
            participant_name: inst.participant_name || payment.payer_name,
            participant_email: inst.participant_email || payment.payer_email,
            status: isFullyPaid ? "paid" : "partial",
            paid_at: isFullyPaid ? nowIso : inst.paid_at,
          })
          .eq("id", inst.id);
      }
    }

    // 6. Recalculate authoritative plan total from verified payments
    const { data: allVerified } = await adminClient
      .from("flexsplit_payments")
      .select("verified_amount_naira")
      .eq("plan_id", payment.plan_id)
      .eq("status", "verified");

    const totalPaid = (allVerified || []).reduce(
      (sum: number, p: any) => sum + Number(p.verified_amount_naira || 0),
      0
    );

    const { data: plan } = await adminClient
      .from("flexsplit_plans")
      .select("*")
      .eq("id", payment.plan_id)
      .single();

    const reachedGoal = totalPaid + 1 >= Number(plan.total_payable_naira);
    const planUpdate: Record<string, any> = {
      amount_paid_naira: totalPaid,
      updated_at: nowIso,
    };

    let issuedVoucherPin: string | null = null;
    if (reachedGoal && plan.status !== "fully_funded" && plan.status !== "redeemed") {
      planUpdate.status = "fully_funded";
      if (!plan.voucher_code) {
        const creds = generateVoucherCredentials();
        planUpdate.voucher_code = creds.voucherCode;
        planUpdate.voucher_pin_hash = creds.voucherPinHash;
        issuedVoucherPin = creds.voucherPin;
      }
    }

    const { data: updatedPlan } = await adminClient
      .from("flexsplit_plans")
      .update(planUpdate)
      .eq("id", plan.id)
      .select("plan_code, title, status, amount_paid_naira, total_payable_naira, voucher_code, payout_destination, buyer_email, buyer_name")
      .single();

    // 7. Notify buyer with their Redemption Voucher & one-time PIN when 100% funded
    if (reachedGoal && updatedPlan?.buyer_email && issuedVoucherPin) {
      try {
        const { sendEmail } = await import("@/utils/resend");
        await sendEmail({
          to: updatedPlan.buyer_email,
          subject: `🎉 100% Funded! Your Àjọṣe FlexSplit Voucher (${updatedPlan.voucher_code})`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #FAF7F0; border-radius: 16px; border: 1px solid #D4A843;">
              <h2 style="color: #0B3022; margin-top: 0;">🎉 Your FlexSplit Plan is 100% Funded!</h2>
              <p style="color: #111613;">Hi ${updatedPlan.buyer_name},</p>
              <p style="color: #111613;"><strong>${updatedPlan.title}</strong> (${updatedPlan.plan_code}) has reached 100% funding (₦${Number(updatedPlan.total_payable_naira).toLocaleString()}).</p>
              <div style="background: #0B3022; color: #F3EEE3; padding: 18px; border-radius: 12px; margin: 18px 0;">
                <p style="margin: 0 0 6px 0; font-size: 12px; color: #D4A843; text-transform: uppercase;">Redemption Voucher Code</p>
                <p style="margin: 0 0 12px 0; font-size: 22px; font-weight: bold; font-family: monospace;">${updatedPlan.voucher_code}</p>
                <p style="margin: 0 0 4px 0; font-size: 12px; color: #D4A843; text-transform: uppercase;">One-Time 6-Digit Release PIN</p>
                <p style="margin: 0; font-size: 26px; font-weight: bold; font-family: monospace; letter-spacing: 4px;">${issuedVoucherPin}</p>
              </div>
              <p style="font-size: 12px; color: #555;">
                ${updatedPlan.payout_destination === "vendor"
                  ? "Only share your 6-digit Release PIN with the vendor AFTER inspecting your item, voucher, or service. Releasing the PIN authorizes final escrow settlement."
                  : "Because this is a Custom FlexSplit plan with no vendor attached, your funds are ready for disbursement directly to your verified Àjọṣe bank account."}
              </p>
            </div>
          `,
        });
      } catch (emailErr) {
        console.warn("FlexSplit voucher email skipped:", emailErr);
      }
    }

    const safePlanResponse = updatedPlan
      ? {
          plan_code: updatedPlan.plan_code,
          title: updatedPlan.title,
          status: updatedPlan.status,
          amount_paid_naira: updatedPlan.amount_paid_naira,
          total_payable_naira: updatedPlan.total_payable_naira,
          voucher_code: updatedPlan.voucher_code,
          payout_destination: updatedPlan.payout_destination,
        }
      : null;

    return NextResponse.json({
      success: true,
      verified: true,
      verifiedAmountNaira,
      reachedGoal,
      plan: safePlanResponse,
      oneTimeVoucherPin: issuedVoucherPin,
    });
  } catch (err: any) {
    console.error("POST /api/flexsplit/verify error:", err);
    return NextResponse.json({ error: err.message || "Payment verification failed." }, { status: 500 });
  }
}
