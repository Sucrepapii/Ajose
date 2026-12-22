import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { hasSoloPotAccess, syncSoloPotBalanceFromLedger } from "@/utils/soloPots";

export const dynamic = "force-dynamic";

/**
 * GET /api/solo-pots/[id]/verify-topup?tx_ref=...&transaction_id=...
 * Verifies a Flutterwave Quick Add payment server-side and atomically credits the pot ledger.
 */
export async function GET(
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
      .select("is_super_admin")
      .eq("id", user.id)
      .maybeSingle();

    const meta = (user.user_metadata || {}) as Record<string, unknown>;
    if (!hasSoloPotAccess(meta, Boolean(profile?.is_super_admin))) {
      return NextResponse.json({ error: "Solo Pots is invite-only." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const txRef = (searchParams.get("tx_ref") || searchParams.get("reference") || "").trim();
    const flwTxId = (searchParams.get("transaction_id") || "").trim();

    if (!txRef) {
      return NextResponse.json({ error: "tx_ref is required." }, { status: 400 });
    }

    const { data: txRow, error: txErr } = await adminClient
      .from("solo_pot_transactions")
      .select("*")
      .eq("reference", txRef)
      .eq("pot_id", potId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (txErr || !txRow) {
      return NextResponse.json({ error: "Top-up record not found." }, { status: 404 });
    }

    // Already verified idempotently
    if (txRow.status === "successful") {
      const balance = await syncSoloPotBalanceFromLedger(adminClient, potId);
      return NextResponse.json({
        success: true,
        verified: true,
        alreadyProcessed: true,
        balance,
        deposited: Number(txRow.net_amount || 0),
      });
    }

    const flwSecretKey = process.env.FLW_SECRET_KEY;
    if (!flwSecretKey) {
      return NextResponse.json({ error: "Flutterwave secret key missing." }, { status: 500 });
    }

    const verifyUrl = flwTxId
      ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(flwTxId)}/verify`
      : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`;

    const flwRes = await fetch(verifyUrl, {
      headers: {
        Authorization: `Bearer ${flwSecretKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(15000),
    });

    const flwJson = await flwRes.json().catch(() => ({}));
    const flwData = flwJson?.data;

    const isSuccessful =
      flwRes.ok &&
      flwJson?.status === "success" &&
      String(flwData?.status || "").toLowerCase() === "successful" &&
      String(flwData?.currency || "").toUpperCase() === "NGN" &&
      String(flwData?.tx_ref || "") === txRef &&
      Number(flwData?.amount || 0) >= Number(txRow.amount || 0);

    if (!isSuccessful) {
      return NextResponse.json({
        success: false,
        verified: false,
        status: flwData?.status || "pending",
        message: "Payment is still processing or could not be verified yet.",
      });
    }

    await adminClient
      .from("solo_pot_transactions")
      .update({
        status: "successful",
        provider_tx_id: flwData?.id ? String(flwData.id) : txRow.provider_tx_id,
        metadata: {
          ...(typeof txRow.metadata === "object" && txRow.metadata ? txRow.metadata : {}),
          flw_ref: flwData?.flw_ref || null,
          payment_type: flwData?.payment_type || null,
          verified_at: new Date().toISOString(),
        },
      })
      .eq("id", txRow.id);

    const newBalance = await syncSoloPotBalanceFromLedger(adminClient, potId);

    return NextResponse.json({
      success: true,
      verified: true,
      balance: newBalance,
      deposited: Number(txRow.net_amount || 0),
    });
  } catch (err: unknown) {
    console.error("[Solo Pot Verify Topup Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verification failed." },
      { status: 500 }
    );
  }
}
