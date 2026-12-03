import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { STANDARD_DEMO_TABLES, TableFundRecord } from "@/utils/owambeConfig";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { fundId, slot, name, email, phone, squadName, tableName } = body;

    if (!fundId || !slot || !name || !email) {
      return NextResponse.json(
        { error: "Missing required payment fields (fundId, slot, name, email)." },
        { status: 400 }
      );
    }

    const safeName = String(name || "").trim().slice(0, 100);
    const safeEmail = String(email || "").trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(safeEmail)) {
      return NextResponse.json(
        { error: "Please enter a valid email address (e.g. name@gmail.com) to receive your entry ticket." },
        { status: 400 }
      );
    }

    const cleanFundId = String(fundId).replace(/[^a-zA-Z0-9_-]/g, "");
    const slotNum = Number(slot);
    if (!cleanFundId || !Number.isInteger(slotNum) || slotNum < 1) {
      return NextResponse.json({ error: "Invalid table or seat slot." }, { status: 400 });
    }

    // Resolve authoritative per-seat price server-side (NEVER trust client-supplied amount!)
    let resolvedTable: TableFundRecord | null = null;
    try {
      const supabase = createAdminClient();
      const { data: record } = await supabase
        .from("feedback")
        .select("message")
        .eq("category", "owambe_table")
        .eq("location", cleanFundId)
        .limit(1)
        .maybeSingle();

      if (record?.message) {
        resolvedTable = JSON.parse(record.message);
      }
    } catch (_) {}

    if (!resolvedTable) {
      resolvedTable =
        STANDARD_DEMO_TABLES.find((t) => t.id.toLowerCase() === cleanFundId.toLowerCase()) || null;
    }

    if (!resolvedTable) {
      return NextResponse.json({ error: "Squad table not found." }, { status: 404 });
    }

    const numericAmount = Math.round(Number(resolvedTable.perMemberTotal || 0));
    if (!numericAmount || numericAmount <= 0) {
      return NextResponse.json({ error: "Invalid authoritative table seat amount." }, { status: 400 });
    }

    const flwSecretKey = process.env.FLW_SECRET_KEY;
    if (!flwSecretKey) {
      console.error("[Flutterwave Configuration Error]: Missing FLW_SECRET_KEY environment variable.");
      return NextResponse.json(
        { error: "Payment gateway is not properly configured. Please contact support." },
        { status: 500 }
      );
    }

    // Format phone number for Nigerian telcos (e.g. 08012345678)
    let formattedPhone = String(phone || "08012345678").trim();
    if (formattedPhone.startsWith("+234")) {
      formattedPhone = "0" + formattedPhone.slice(4);
    } else if (formattedPhone.startsWith("234")) {
      formattedPhone = "0" + formattedPhone.slice(3);
    }

    // Strictly use server-configured trusted base URL (prevents Origin header spoofing!)
    const trustedOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://ajose.ng").replace(/\/+$/, "");

    const safeRef = `owm_${cleanFundId.slice(0, 8)}_${slotNum}_${Date.now().toString().slice(-6)}`;

    const redirectUrl = `${trustedOrigin}/table/${cleanFundId}?payment=success&slot=${slotNum}&name=${encodeURIComponent(
      safeName
    )}&email=${encodeURIComponent(safeEmail)}&phone=${encodeURIComponent(
      formattedPhone
    )}&ref=${safeRef}`;

    const payload = {
      tx_ref: safeRef,
      amount: String(numericAmount),
      currency: "NGN",
      redirect_url: redirectUrl,
      payment_options: "card,banktransfer,ussd,opay",
      customer: {
        email: safeEmail,
        phonenumber: formattedPhone,
        name: safeName,
      },
      customizations: {
        title: `The Owambe Party - ${resolvedTable.squadName || squadName || tableName || "Squad"} Table`,
        description: `Squad Seat #${slotNum} Reservation (₦${numericAmount.toLocaleString()})`,
        logo: `${trustedOrigin}/owambe-poster.jpg`,
      },
      meta: {
        fundId: cleanFundId,
        slot: slotNum,
        name: safeName,
      },
    };

    const flwRes = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${flwSecretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });

    const data = await flwRes.json().catch(() => null);

    if (!flwRes.ok || data?.status !== "success" || !data?.data?.link) {
      const errMsg =
        data?.message || `Payment initialization failed (HTTP ${flwRes.status})`;
      console.error("[Flutterwave Owambe Pay Error]:", errMsg, data);
      return NextResponse.json({ error: errMsg }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      payment_url: data.data.link,
      reference: safeRef,
      amount: numericAmount,
    });
  } catch (err: any) {
    console.error("[Flutterwave Owambe Pay Exception]:", err);
    return NextResponse.json(
      { error: err.message || "Failed to initiate payment." },
      { status: 500 }
    );
  }
}
