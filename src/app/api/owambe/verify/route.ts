import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Server-side verification for Flutterwave & Mono transactions.
 * Endpoint: GET /api/owambe/verify?reference=REF_STRING&transaction_id=ID
 * Strictly verifies that data.status === "successful" on Flutterwave before confirming.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const reference = searchParams.get("reference") || searchParams.get("tx_ref");
    const transactionId = searchParams.get("transaction_id");

    if (!reference && !transactionId) {
      return NextResponse.json(
        { error: "Reference or transaction_id parameter is required." },
        { status: 400 }
      );
    }

    const flwSecretKey = process.env.FLW_SECRET_KEY;
    if (!flwSecretKey) {
      console.error("[Flutterwave Verification Error]: Missing FLW_SECRET_KEY environment variable.");
      return NextResponse.json(
        { error: "Payment verification gateway not configured." },
        { status: 500 }
      );
    }

    // 1. Try Flutterwave verification
    const flwVerifyUrl = transactionId
      ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`
      : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference!)}`;

    const flwRes = await fetch(flwVerifyUrl, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${flwSecretKey}`,
        "Content-Type": "application/json",
      },
      next: { revalidate: 0 },
    });

    const flwData = await flwRes.json().catch(() => null);

    if (flwRes.ok && flwData?.status === "success" && flwData?.data) {
      const paymentStatus = flwData.data.status; // "successful" | "pending" | "failed"
      if (paymentStatus === "successful") {
        return NextResponse.json({
          verified: true,
          status: "successful",
          reference: flwData.data.tx_ref || reference,
          amount: flwData.data.amount,
          paidAt: flwData.data.created_at || new Date().toISOString(),
          paymentType: flwData.data.payment_type || "bank_transfer",
          flwRef: flwData.data.flw_ref,
        });
      }

      if (paymentStatus === "pending") {
        return NextResponse.json({
          verified: false,
          status: "pending",
          message: "Transaction is still being processed by the bank. Awaiting settlement confirmation.",
        });
      }
    }

    return NextResponse.json({
      verified: false,
      status: flwData?.data?.status || "failed",
      message: flwData?.message || "Payment was not successful or was canceled by user.",
    });
  } catch (err: any) {
    console.error("[Owambe Verify Error]:", err);
    return NextResponse.json(
      { error: err.message || "Internal verification error." },
      { status: 500 }
    );
  }
}
