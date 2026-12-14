import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { consumeQuota, createQuotaExceededResponse } from "@/utils/quotaManager";
import { getClientIp } from "@/utils/rateLimit";
import { enforceMonoGuard } from "@/utils/monoGuard";

const usedExchangeCodes = new Set<string>();

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { code } = await req.json().catch(() => ({}));
    if (!code || typeof code !== "string" || !/^[a-zA-Z0-9_-]{4,180}$/.test(code.trim())) {
      return NextResponse.json({ error: "Valid authorization code is required" }, { status: 400 });
    }
    const cleanCode = code.trim();
    if (usedExchangeCodes.has(cleanCode)) {
      return NextResponse.json({ error: "Authorization code has already been processed." }, { status: 409 });
    }

    // Strict daily wallet-protection quota (max 3 account links per user / 24h)
    const quota = consumeQuota("MONO_ACCOUNT_API", `exchange:${user.id}`);
    if (!quota.allowed) {
      return createQuotaExceededResponse(quota);
    }

    const guard = await enforceMonoGuard({
      endpoint: "exchange_token",
      estimatedCostNgn: 32.25,
      ip: getClientIp(req),
      user,
      billable: true,
    });
    if (!guard.allowed) {
      return guard.errorResponse!;
    }

    usedExchangeCodes.add(cleanCode);
    if (usedExchangeCodes.size > 500) usedExchangeCodes.clear();

    const rawKeys = [
      process.env.MONO_CONNECT_SECRET_KEY,
      process.env.MONO_SECRET_KEY,
      process.env.LIVE_MONO_SECRET_KEY,
      process.env.MONO_LOOKUP_SECRET_KEY,
    ];

    const candidateKeys = Array.from(
      new Set(
        rawKeys
          .filter((k): k is string => Boolean(k && typeof k === "string"))
          .map(k => k.trim().replace(/^["']|["']$/g, ""))
          .filter(k => k.length > 5)
      )
    );

    if (candidateKeys.length === 0) {
      console.error("MONO_SECRET_KEY is missing in environment variables.");
      return NextResponse.json({ error: "Server misconfiguration. Please contact support." }, { status: 500 });
    }

    // 1. Exchange code for Account ID
    let authData: any = null;
    let successfulKey = "";
    let lastError = "";

    for (const key of candidateKeys) {
      try {
        const authRes = await fetch("https://api.withmono.com/v2/accounts/auth", {
          method: "POST",
          headers: {
            "mono-sec-key": key,
            "Content-Type": "application/json",
            "accept": "application/json"
          },
          body: JSON.stringify({ code: cleanCode }),
          signal: AbortSignal.timeout(15000),
        });

        const data = await authRes.json().catch(() => null);

        if (authRes.ok && (data?.id || data?.data?.id)) {
          authData = data;
          successfulKey = key;
          break;
        }

        const msg = data?.message || data?.error || `HTTP ${authRes.status}`;
        lastError = msg;
        console.warn(`[Mono Token Exchange] Key ${key.substring(0, 10)}... failed: ${msg}`);

        // If the error is not about secret key mismatch, do not retry other keys
        const isKeyMismatch = 
          msg.toLowerCase().includes("secret key") || 
          msg.toLowerCase().includes("unauthor") ||
          msg.toLowerCase().includes("app id mismatch") ||
          msg.toLowerCase().includes("mismatch");

        if (!isKeyMismatch) {
          break;
        }
      } catch (err: any) {
        console.error(`[Mono Token Exchange] Network error with key:`, err);
        lastError = err.message;
      }
    }

    if (!authData || !successfulKey) {
      throw new Error(lastError || "Failed to authenticate account with Mono");
    }

    const accountId = authData.id || authData.data?.id;

    // 2. Fetch Account Details
    let accountName = "";
    let accountNumber = "";
    let bankName = "";

    try {
      const detailsRes = await fetch(`https://api.withmono.com/v2/accounts/${accountId}`, {
        headers: {
          "mono-sec-key": successfulKey,
          "accept": "application/json"
        }
      });

      if (detailsRes.ok) {
        const detailsData = await detailsRes.json();
        const acc = detailsData.data?.account || detailsData.data || detailsData.account || detailsData;
        
        accountName = acc.name || acc.accountName || acc.account_name || "";
        accountNumber = acc.accountNumber || acc.account_number || "";
        bankName = acc.institution?.name || acc.bank_name || "";
      }

      // If missing account number, attempt v1 endpoint as fallback
      if (!accountNumber) {
        const v1Res = await fetch(`https://api.withmono.com/v1/accounts/${accountId}`, {
          headers: {
            "mono-sec-key": successfulKey,
            "accept": "application/json"
          }
        });
        if (v1Res.ok) {
          const v1Data = await v1Res.json();
          const acc1 = v1Data.account || v1Data.data || v1Data;
          accountName = accountName || acc1.name || acc1.accountName;
          accountNumber = accountNumber || acc1.accountNumber;
          bankName = bankName || acc1.institution?.name;
        }
      }

      if (!accountNumber) {
        throw new Error("Account number could not be retrieved from Mono.");
      }
    } catch (e: any) {
      console.error("Could not fetch full account details:", e);
      throw new Error("Failed to retrieve valid account details from your bank: " + e.message);
    }

    // 3. Update Supabase user record in database with verified bank details and +30 Trust Score
    const { data: userProfile } = await supabase
      .from("users")
      .select("credit_score")
      .eq("id", user.id)
      .maybeSingle();

    const currentScore = userProfile?.credit_score ?? 0;
    const newScore = Math.max(30, currentScore === 0 ? 30 : currentScore);

    await supabase
      .from("users")
      .update({
        bvn_verified: true,
        credit_score: newScore,
        bank_name: bankName,
        account_number: accountNumber,
        account_name: accountName
      })
      .eq("id", user.id);

    // 4. Update Supabase Auth metadata: save mono_account_id, clear old bank fields, and reset mandate
    // Because NIBSS e-mandates are tied to a specific bank account, changing banks
    // automatically invalidates any old mandate so the user can authorize a fresh one seamlessly.
    try {
      const adminSupabase = createAdminClient();
      await adminSupabase.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...user.user_metadata,
          mono_account_id: accountId,
          mono_sync_status: "AVAILABLE",
          mono_reauth_required: false,
          bank_name: null,
          account_number: null,
          account_name: null,
          mono_mandate_id: null,
          mono_mandate_status: "not_initiated",
          mono_mandate_url: null,
          mono_mandate_reference: null,
          mono_mandate_bank: bankName,
          mono_mandate_account: accountNumber,
          mono_mandate_reset_at: new Date().toISOString()
        }
      });
    } catch (metaErr) {
      console.warn("Could not clean user_metadata during Mono exchange:", metaErr);
    }

    return NextResponse.json({
      success: true,
      accountId,
      bankName,
      accountNumber,
      accountName
    });

  } catch (error: any) {
    console.error("Mono exchange error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to exchange token" },
      { status: 500 }
    );
  }
}
