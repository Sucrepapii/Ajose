import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { syncSoloPotBalanceFromLedger } from "@/utils/soloPots";

export const dynamic = "force-dynamic";

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * POST /api/flutterwave/webhook
 * Cryptographically verifies Flutterwave webhook (`verif-hash`) AND re-verifies
 * transaction via Flutterwave API before crediting any Solo Pot balance.
 */
export async function POST(req: NextRequest) {
  try {
    const expectedHash = (process.env.FLW_WEBHOOK_HASH || "").trim();
    const receivedHash = (req.headers.get("verif-hash") || "").trim();

    if (!expectedHash || !receivedHash || !timingSafeCompare(receivedHash, expectedHash)) {
      return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
    }

    const payload = await req.json().catch(() => ({}));
    const event = String(payload?.event || "");
    const data = payload?.data || {};

    if (event !== "charge.completed") {
      return NextResponse.json({ received: true, ignored: true });
    }

    const txRef = String(data?.tx_ref || "").trim();
    const flwTxId = data?.id ? String(data.id) : "";
    if (!txRef || !txRef.startsWith("spot_")) {
      return NextResponse.json({ received: true, ignored: true });
    }

    const adminClient = createAdminClient();
    const { data: txRow } = await adminClient
      .from("solo_pot_transactions")
      .select("*")
      .eq("reference", txRef)
      .maybeSingle();

    if (!txRow) {
      return NextResponse.json({ received: true, status: "unknown_ref" });
    }

    if (txRow.status === "successful") {
      return NextResponse.json({ received: true, status: "already_processed" });
    }

    // Re-verify directly with Flutterwave API (never trust raw webhook payload alone)
    const flwSecretKey = process.env.FLW_SECRET_KEY;
    if (!flwSecretKey) {
      return NextResponse.json({ error: "FLW_SECRET_KEY missing" }, { status: 500 });
    }

    const verifyUrl = flwTxId
      ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(flwTxId)}/verify`
      : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`;

    const verifyRes = await fetch(verifyUrl, {
      headers: {
        Authorization: `Bearer ${flwSecretKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(15000),
    });

    const verifyJson = await verifyRes.json().catch(() => ({}));
    const verifiedData = verifyJson?.data;

    const ok =
      verifyRes.ok &&
      verifyJson?.status === "success" &&
      String(verifiedData?.status || "").toLowerCase() === "successful" &&
      String(verifiedData?.currency || "").toUpperCase() === "NGN" &&
      String(verifiedData?.tx_ref || "") === txRef &&
      Number(verifiedData?.amount || 0) >= Number(txRow.amount || 0);

    if (!ok) {
      if (String(data?.status || "").toLowerCase() === "failed") {
        await adminClient
          .from("solo_pot_transactions")
          .update({ status: "failed", provider_tx_id: flwTxId || null })
          .eq("id", txRow.id);
      }
      return NextResponse.json({ received: true, verified: false });
    }

    await adminClient
      .from("solo_pot_transactions")
      .update({
        status: "successful",
        provider_tx_id: verifiedData?.id ? String(verifiedData.id) : flwTxId || null,
        metadata: {
          ...(typeof txRow.metadata === "object" && txRow.metadata ? txRow.metadata : {}),
          flw_ref: verifiedData?.flw_ref || null,
          payment_type: verifiedData?.payment_type || null,
          webhook_verified_at: new Date().toISOString(),
        },
      })
      .eq("id", txRow.id);

    const balance = await syncSoloPotBalanceFromLedger(adminClient, txRow.pot_id);

    try {
      await adminClient.from("notifications").insert({
        user_id: txRow.user_id,
        title: "Solo Pot Top-Up Confirmed",
        message: `₦${Number(txRow.net_amount || 0).toLocaleString()} has been added to your locked Solo Pot. New balance: ₦${balance.toLocaleString()}.`,
        type: "success",
      });
    } catch {
      // Non-fatal
    }

    return NextResponse.json({ received: true, verified: true, balance });
  } catch (err: unknown) {
    console.error("[Flutterwave Webhook Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook processing error." },
      { status: 500 }
    );
  }
}
