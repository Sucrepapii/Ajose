import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  SOLO_POT_FLAT_FEE_NGN,
  SOLO_POT_MAX_CONTRIBUTION_NGN,
  SOLO_POT_MIN_CONTRIBUTION_NGN,
  getFlutterwaveSoloSubaccountId,
  hasSoloPotAccess,
} from "@/utils/soloPots";

export const dynamic = "force-dynamic";

/**
 * POST /api/solo-pots/[id]/topup
 * Initializes a Flutterwave Checkout for an anytime Quick Add top-up into a locked Solo Pot.
 * Charges: depositAmount + ₦200 flat fee.
 * Routes settlement via FLW_SOLO_POT_SUBACCOUNT_ID (RS_...) straight to Moniepoint MFB!
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: potId } = await context.params;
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
      .select("id, first_name, last_name, email, phone, is_super_admin")
      .eq("id", user.id)
      .maybeSingle();

    const meta = (user.user_metadata || {}) as Record<string, unknown>;
    if (!hasSoloPotAccess(meta, Boolean(profile?.is_super_admin))) {
      return NextResponse.json({ error: "Solo Pots is invite-only." }, { status: 403 });
    }

    const { data: pot, error: potErr } = await adminClient
      .from("solo_pots")
      .select("*")
      .eq("id", potId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (potErr || !pot) {
      return NextResponse.json({ error: "Solo Pot not found." }, { status: 404 });
    }

    if (pot.status !== "active") {
      return NextResponse.json(
        { error: "This Solo Pot is no longer accepting top-ups." },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const depositAmount = Math.round(Number(body.amount || 0));

    if (
      !Number.isFinite(depositAmount) ||
      depositAmount < SOLO_POT_MIN_CONTRIBUTION_NGN ||
      depositAmount > SOLO_POT_MAX_CONTRIBUTION_NGN
    ) {
      return NextResponse.json(
        {
          error: `Top-up amount must be between ₦${SOLO_POT_MIN_CONTRIBUTION_NGN.toLocaleString()} and ₦${SOLO_POT_MAX_CONTRIBUTION_NGN.toLocaleString()}.`,
        },
        { status: 400 }
      );
    }

    const flwSecretKey = process.env.FLW_SECRET_KEY;
    if (!flwSecretKey) {
      return NextResponse.json(
        { error: "Flutterwave payment gateway is not configured." },
        { status: 500 }
      );
    }

    const subaccountId = getFlutterwaveSoloSubaccountId();
    const feeAmount = SOLO_POT_FLAT_FEE_NGN;
    const grossChargeAmount = depositAmount + feeAmount;

    const txRef = `spot_${potId.replace(/-/g, "").slice(0, 8)}_${Date.now().toString().slice(-7)}${Math.random()
      .toString(36)
      .slice(2, 5)}`;

    // Record pending ledger entry BEFORE redirecting to Flutterwave
    const { error: txErr } = await adminClient.from("solo_pot_transactions").insert({
      pot_id: pot.id,
      user_id: user.id,
      type: "manual_topup",
      rail: "flutterwave",
      amount: grossChargeAmount,
      fee_amount: feeAmount,
      net_amount: depositAmount,
      status: "pending",
      reference: txRef,
      metadata: {
        subaccount_id: subaccountId || null,
        pot_name: pot.name,
      },
    });

    if (txErr) {
      return NextResponse.json({ error: txErr.message }, { status: 500 });
    }

    const trustedOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://ajose.ng").replace(/\/+$/, "");
    const redirectUrl = `${trustedOrigin}/dashboard/solo-pots?topup=verify&potId=${encodeURIComponent(
      pot.id
    )}&tx_ref=${encodeURIComponent(txRef)}`;

    let phone = String(profile?.phone || (meta.phone as string) || "08012345678").trim();
    if (phone.startsWith("+234")) phone = "0" + phone.slice(4);
    else if (phone.startsWith("234")) phone = "0" + phone.slice(3);

    const customerName =
      `${profile?.first_name || ""} ${profile?.last_name || ""}`.trim() ||
      (meta.first_name as string) ||
      "Àjọṣe Member";
    const customerEmail = (profile?.email || user.email || "").trim().toLowerCase();

    const flwPayload: Record<string, unknown> = {
      tx_ref: txRef,
      amount: String(grossChargeAmount),
      currency: "NGN",
      redirect_url: redirectUrl,
      payment_options: "card,banktransfer,ussd,opay",
      customer: {
        email: customerEmail,
        phonenumber: phone,
        name: customerName,
      },
      customizations: {
        title: `Àjọṣe Solo Pot — ${pot.name}`,
        description: `Save ₦${depositAmount.toLocaleString()} (+ ₦${feeAmount} flat fee)`,
        logo: `${trustedOrigin}/ajose-brand-pot.png`,
      },
      meta: {
        kind: "solo_pot_topup",
        potId: pot.id,
        userId: user.id,
        depositAmount,
        feeAmount,
      },
    };

    // Route principal straight into the dedicated Moniepoint subaccount,
    // retaining the flat ₦200 fee on the parent Flutterwave account!
    if (subaccountId) {
      flwPayload.subaccounts = [
        {
          id: subaccountId,
          transaction_charge_type: "flat",
          transaction_charge: feeAmount,
        },
      ];
    }

    const flwRes = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${flwSecretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(flwPayload),
      signal: AbortSignal.timeout(15000),
    });

    const flwData = await flwRes.json().catch(() => ({}));
    if (!flwRes.ok || flwData?.status !== "success" || !flwData?.data?.link) {
      await adminClient
        .from("solo_pot_transactions")
        .update({ status: "failed", metadata: { error: flwData?.message || "Init failed" } })
        .eq("reference", txRef);

      return NextResponse.json(
        { error: flwData?.message || "Could not launch Flutterwave checkout." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      checkoutUrl: flwData.data.link,
      reference: txRef,
      depositAmount,
      feeAmount,
      grossChargeAmount,
      routedToSubaccount: Boolean(subaccountId),
    });
  } catch (err: unknown) {
    console.error("[Solo Pot Topup Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to start top-up." },
      { status: 500 }
    );
  }
}
