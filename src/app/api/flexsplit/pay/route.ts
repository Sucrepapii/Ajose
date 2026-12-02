import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  FLEXSPLIT_AGREEMENT_VERSION,
  getAgreementTextHash,
} from "@/utils/flexsplit";

export const dynamic = "force-dynamic";

/**
 * POST /api/flexsplit/pay
 * Initiates a server-authoritative installment or split-share payment via:
 *  - Primary: Paylode (returns reference + kobo amount for inline Paylode widget)
 *  - Fallback: Flutterwave (calls FLW /v3/payments using env FLW_SECRET_KEY — fails closed if missing)
 *
 * SECURITY GUARANTEES:
 *  1. Enforces immutable Neutral Channel & Buyer Due-Diligence Agreement (403 CONSENT_REQUIRED if unsigned)
 *  2. Computes expected amount strictly server-side from plan/installment balance (never trusts client amounts)
 *  3. Creates unique server reference in flexsplit_payments before checkout opens
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const planCode = String(body.planCode || "").trim();
    const installmentId = body.installmentId ? String(body.installmentId) : null;
    const gateway: "paylode" | "flutterwave" = body.gateway === "flutterwave" ? "flutterwave" : "paylode";
    const consentAccepted = body.consentAccepted === true;

    let payerName = String(body.payerName || "").trim();
    let payerEmail = String(body.payerEmail || "").trim().toLowerCase();
    let payerPhone = String(body.payerPhone || "").trim();
    let payerUserId: string | null = null;

    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        payerUserId = user.id;
        payerEmail = payerEmail || (user.email || "").toLowerCase();
      }
    } catch (_) {}

    if (!planCode || !payerName || !payerEmail) {
      return NextResponse.json(
        { error: "Plan code, your name, and email address are required." },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();
    const { data: plan } = await adminClient
      .from("flexsplit_plans")
      .select("*")
      .ilike("plan_code", planCode)
      .maybeSingle();

    if (!plan) {
      return NextResponse.json({ error: "FlexSplit plan not found." }, { status: 404 });
    }

    if (!["active", "grace_period"].includes(plan.status)) {
      return NextResponse.json(
        { error: `This FlexSplit plan is currently ${plan.status.replace("_", " ")} and cannot accept new payments.` },
        { status: 400 }
      );
    }

    // Check deadline / grace window
    const effectiveCutoff = plan.grace_used && plan.grace_deadline_at ? plan.grace_deadline_at : plan.deadline_at;
    if (effectiveCutoff && Date.now() > new Date(effectiveCutoff).getTime()) {
      return NextResponse.json(
        {
          error: !plan.is_hard_deadline && !plan.grace_used
            ? "Target deadline passed. Activate your optional 7-day grace period to continue contributing."
            : "The funding deadline for this plan has passed.",
        },
        { status: 400 }
      );
    }

    // 1. STRICT LEGAL CONSENT GATE: verify or record immutable Neutral Channel Agreement
    const { data: existingConsent } = await adminClient
      .from("flexsplit_legal_consents")
      .select("id")
      .eq("plan_id", plan.id)
      .ilike("payer_email", payerEmail)
      .maybeSingle();

    if (!existingConsent) {
      if (!consentAccepted) {
        return NextResponse.json(
          {
            error: "You must accept the Àjọṣe Neutral Channel & Buyer Due-Diligence Agreement before making a payment.",
            code: "CONSENT_REQUIRED",
          },
          { status: 403 }
        );
      }

      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
      const ua = req.headers.get("user-agent") || "unknown";
      await adminClient.from("flexsplit_legal_consents").insert({
        plan_id: plan.id,
        vendor_id: plan.vendor_id,
        user_id: payerUserId,
        payer_email: payerEmail,
        agreement_version: FLEXSPLIT_AGREEMENT_VERSION,
        consent_text_sha256: getAgreementTextHash(),
        ip_address: ip,
        user_agent: ua,
      });
    }

    // 2. Compute AUTHORITATIVE server-side payment amount (never trust client price)
    const remainingPlanBalance = Math.max(
      0,
      Number(plan.total_payable_naira) - Number(plan.amount_paid_naira)
    );
    if (remainingPlanBalance <= 0) {
      return NextResponse.json({ error: "This FlexSplit plan is already 100% funded!" }, { status: 400 });
    }

    let expectedAmountNaira = remainingPlanBalance;
    let resolvedInstallmentId: string | null = null;

    if (installmentId) {
      const { data: inst } = await adminClient
        .from("flexsplit_installments")
        .select("*")
        .eq("id", installmentId)
        .eq("plan_id", plan.id)
        .maybeSingle();

      if (!inst) {
        return NextResponse.json({ error: "Selected installment/slot not found." }, { status: 404 });
      }
      if (inst.status === "paid") {
        return NextResponse.json({ error: "This installment/slot has already been paid." }, { status: 400 });
      }

      resolvedInstallmentId = inst.id;
      const instRemaining = Math.max(
        0,
        Number(inst.amount_due_naira) - Number(inst.amount_paid_naira)
      );
      expectedAmountNaira = Math.min(remainingPlanBalance, Math.max(100, instRemaining));
    } else if (body.customTopUpAmountNaira && plan.mode === "solo") {
      // Allow flexible solo top-ups clamped strictly between ₦1,000 and remaining plan balance
      const requested = Math.round(Number(body.customTopUpAmountNaira));
      if (!Number.isFinite(requested) || requested < 1000) {
        return NextResponse.json({ error: "Minimum flexible top-up is ₦1,000." }, { status: 400 });
      }
      expectedAmountNaira = Math.min(remainingPlanBalance, requested);
    }

    const gatewayReference = `AJFX_${plan.plan_code.replace(/[^A-Z0-9]/g, "")}_${Date.now()}_${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    // 3. Persist initiated payment record before opening checkout
    const { data: paymentRecord, error: payInsertErr } = await adminClient
      .from("flexsplit_payments")
      .insert({
        plan_id: plan.id,
        installment_id: resolvedInstallmentId,
        payer_user_id: payerUserId,
        payer_name: payerName,
        payer_email: payerEmail,
        gateway,
        gateway_reference: gatewayReference,
        expected_amount_naira: expectedAmountNaira,
        status: "initiated",
      })
      .select("id, gateway_reference, expected_amount_naira")
      .single();

    if (payInsertErr) throw new Error(payInsertErr.message);

    // 4a. Primary Gateway: Paylode inline widget payload
    if (gateway === "paylode") {
      const paylodePublicKey = process.env.NEXT_PUBLIC_PAYLODE_PUBLIC_KEY || "";
      if (!paylodePublicKey) {
        return NextResponse.json(
          { error: "Paylode checkout is not configured. Please retry with Flutterwave fallback." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        gateway: "paylode",
        publicKey: paylodePublicKey,
        reference: paymentRecord.gateway_reference,
        amountNaira: expectedAmountNaira,
        amountKobo: Math.round(expectedAmountNaira * 100),
        currency: "NGN",
        email: payerEmail,
        name: payerName,
        planCode: plan.plan_code,
      });
    }

    // 4b. Fallback Gateway: Flutterwave (strictly from env FLW_SECRET_KEY — fails closed if missing)
    const flwSecretKey = process.env.FLW_SECRET_KEY;
    if (!flwSecretKey) {
      return NextResponse.json(
        { error: "Flutterwave fallback gateway is not configured on this environment." },
        { status: 500 }
      );
    }

    const appBaseUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      req.headers.get("origin") ||
      "https://ajose.ng";

    const flwPayload = {
      tx_ref: paymentRecord.gateway_reference,
      amount: expectedAmountNaira,
      currency: "NGN",
      redirect_url: `${appBaseUrl}/flexsplit/${plan.plan_code}?verify_ref=${encodeURIComponent(paymentRecord.gateway_reference)}&gw=flutterwave`,
      payment_options: "card,banktransfer,ussd,opay",
      customer: {
        email: payerEmail,
        phonenumber: payerPhone || "08012345678",
        name: payerName,
      },
      customizations: {
        title: `Àjọṣe FlexSplit — ${plan.title}`,
        description: `Escrow Installment (${plan.plan_code})`,
      },
    };

    const flwRes = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${flwSecretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(flwPayload),
    });

    const flwData = await flwRes.json().catch(() => null);
    if (!flwRes.ok || flwData?.status !== "success") {
      return NextResponse.json(
        { error: flwData?.message || "Flutterwave checkout initialization failed." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      gateway: "flutterwave",
      reference: paymentRecord.gateway_reference,
      amountNaira: expectedAmountNaira,
      checkoutUrl: flwData.data?.link,
    });
  } catch (err: any) {
    console.error("POST /api/flexsplit/pay error:", err);
    return NextResponse.json({ error: err.message || "Payment initialization failed." }, { status: 500 });
  }
}
