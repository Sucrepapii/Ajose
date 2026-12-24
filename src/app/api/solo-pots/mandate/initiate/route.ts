import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getBankCode } from "@/utils/mono";
import { enforceMonoGuard } from "@/utils/monoGuard";
import { getMonoSoloSecretKey, hasSoloPotAccess } from "@/utils/soloPots";

export const dynamic = "force-dynamic";

/**
 * POST /api/solo-pots/mandate/initiate
 * Initiates a dedicated Mono Direct Debit eMandate under the separate
 * "Àjọṣe Solo Vaults" Mono App (settled straight to Moniepoint MFB — zero Wema).
 */
export async function POST(req: NextRequest) {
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
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    const meta = (user.user_metadata || {}) as Record<string, unknown>;
    if (!hasSoloPotAccess(meta, Boolean(profile?.is_super_admin))) {
      return NextResponse.json(
        { error: "Solo Pots is invite-only." },
        { status: 403 }
      );
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";

    const guard = await enforceMonoGuard({
      endpoint: "mandate_initiate",
      estimatedCostNgn: 50,
      ip,
      user,
      billable: true,
      checkVerifiedEmail: true,
    });
    if (!guard.allowed && guard.errorResponse) {
      return guard.errorResponse;
    }

    // Block accidental duplicate Solo Vault mandate creation when one is already approved
    const existingStatus = String(meta.mono_solo_mandate_status || "").toLowerCase();
    if (
      meta.mono_solo_mandate_id &&
      (meta.mono_solo_mandate_approved === true || existingStatus === "approved")
    ) {
      return NextResponse.json({
        success: true,
        alreadyApproved: true,
        mandateId: meta.mono_solo_mandate_id,
        message: "Your Solo Vault Auto-Save mandate is already active.",
      });
    }

    const soloSecretKey = getMonoSoloSecretKey();
    if (!soloSecretKey) {
      return NextResponse.json(
        {
          error:
            "Solo Vault Mono App (MONO_SOLO_PAYMENTS_SECRET_KEY) is not configured yet. You can still fund your Solo Pot anytime with Flutterwave Quick Add!",
          code: "MONO_SOLO_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    if (!profile?.bvn_verified && !meta.bvn_verified) {
      return NextResponse.json(
        { error: "Please complete BVN verification first." },
        { status: 403 }
      );
    }

    const bankName = profile?.bank_name || (meta.bank_name as string) || "";
    const accountNumber = profile?.account_number || (meta.account_number as string) || "";
    const bankCode = getBankCode(bankName);
    const customerName =
      profile?.account_name ||
      `${profile?.first_name || ""} ${profile?.last_name || ""}`.trim() ||
      "Account Holder";
    const customerEmail = profile?.email || user.email || "saver@ajose.ng";

    let customerPhone = profile?.phone || (meta.phone as string) || "08012345678";
    if (customerPhone.startsWith("+234")) {
      customerPhone = "0" + customerPhone.slice(4);
    } else if (customerPhone.startsWith("234")) {
      customerPhone = "0" + customerPhone.slice(3);
    }

    const rawRef = `sol${Date.now().toString().slice(-8)}${Math.random().toString(36).substring(2, 6)}`;
    const reference = rawRef.replace(/[^a-zA-Z0-9]/g, "").slice(0, 24);

    const trustedOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://ajose.ng").replace(/\/+$/, "");
    const redirectUrl = `${trustedOrigin}/dashboard/solo-pots?mandate=success&ref=${reference}`;

    const startDate = new Date().toISOString().split("T")[0];
    const endDate = new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split("T")[0];

    const isMmoBank = bankCode === "999992" || bankCode === "999991" || !accountNumber;

    const initiatePayload: Record<string, unknown> = {
      amount: 250_000_000 * 100, // ₦250M variable ceiling in kobo across 2 years (supports up to ₦20M/mo)
      type: "recurring-debit",
      method: "mandate",
      mandate_type: "emandate",
      debit_type: "variable",
      description: "Àjọṣe Solo Vault: Monthly Auto-Save Mandate",
      reference,
      redirect_url: redirectUrl,
      customer: {
        name: customerName,
        email: customerEmail,
        phone: customerPhone,
        address: "Lagos, Nigeria",
        identity: {
          type: "bvn",
          number: (meta.bvn as string) || "22222222222",
        },
      },
      start_date: startDate,
      end_date: endDate,
    };

    if (!isMmoBank && accountNumber) {
      initiatePayload.account_number = accountNumber;
      initiatePayload.bank_code = bankCode;
    }

    const monoRes = await fetch("https://api.withmono.com/v2/payments/initiate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "mono-sec-key": soloSecretKey,
      },
      body: JSON.stringify(initiatePayload),
      signal: AbortSignal.timeout(15000),
    });

    const monoJson = await monoRes.json().catch(() => ({}));
    if (!monoRes.ok || monoJson.status !== "successful" || !monoJson.data?.mono_url) {
      return NextResponse.json(
        {
          error:
            monoJson?.message ||
            "Could not initiate Solo Vault mandate with Mono. Please verify your bank details and try again.",
        },
        { status: 502 }
      );
    }

    const mandateId = monoJson.data.id || monoJson.data.mandate_id || null;

    await adminClient.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...meta,
        mono_solo_mandate_id: mandateId,
        mono_solo_mandate_ref: reference,
        mono_solo_mandate_status: "initiated",
        mono_solo_mandate_approved: false,
      },
    });

    return NextResponse.json({
      success: true,
      monoUrl: monoJson.data.mono_url,
      mandateId,
      reference,
    });
  } catch (err: unknown) {
    console.error("[Solo Mandate Initiate Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to initiate Solo Vault mandate." },
      { status: 500 }
    );
  }
}
