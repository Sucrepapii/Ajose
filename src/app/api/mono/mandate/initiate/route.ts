import { getActiveCustomFeePct } from "@/utils/partnerReferral";
import { resolveUserEffectiveFeePct } from "@/utils/referralTiers";
import { calculatePlatformDebitFee } from "@/utils/pricingConfig";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getBankCode } from "@/utils/mono";
import { consumeQuota, createQuotaExceededResponse } from "@/utils/quotaManager";
import { getClientIp } from "@/utils/rateLimit";
import { enforceMonoGuard } from "@/utils/monoGuard";

export const dynamic = "force-dynamic";

/**
 * Initiates a live Mono Direct Debit Mandate (E-Mandate)
 * 
 * Supports both self-initiation by member, and Admin-initiated mandate generation
 * for circle members.
 * Includes cost controls:
 * 1. Checks and reuses existing active unexpired mandate session within 30 minutes
 * 2. Enforces daily usage quotas on mandate generation
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized. Please log in." }, { status: 401 });
    }

    const adminClient = createAdminClient();
    const body = await req.json().catch(() => ({}));
    const { groupId, amount: customAmount, targetUserId } = body;

    let targetUser = user;
    let isInitiatedByAdmin = false;

    // If an Admin is initiating a mandate link on behalf of a group member:
    if (targetUserId && targetUserId !== user.id) {
      if (!groupId) {
        return NextResponse.json({ error: "Group ID required to generate member mandate link." }, { status: 400 });
      }

      const { data: grp } = await adminClient
        .from("groups")
        .select("admin_id")
        .eq("id", groupId)
        .maybeSingle();

      if (!grp || grp.admin_id !== user.id) {
        return NextResponse.json({ error: "Only the Circle Admin can generate mandate links for members." }, { status: 403 });
      }

      const { data: authTarget } = await adminClient.auth.admin.getUserById(targetUserId);
      if (!authTarget?.user) {
        return NextResponse.json({ error: "Target member not found." }, { status: 404 });
      }

      targetUser = authTarget.user;
      isInitiatedByAdmin = true;
    }

    // Cost Control: Check daily mandate generation quota (5/day)
    const quotaResult = consumeQuota("MANDATE_INITIATION", targetUser.id);
    if (!quotaResult.allowed) {
      return createQuotaExceededResponse(quotaResult);
    }

    const forceFresh = body.force === true || req.nextUrl.searchParams.get("force") === "true";
    const replaceExisting = body.replaceExisting === true;

    // Safeguard 1: Block accidental duplicate mandate creation when user already has an approved mandate
    const existingMandateId = targetUser.user_metadata?.mono_mandate_id;
    const existingMandateUrl = targetUser.user_metadata?.mono_mandate_url;
    const existingStatus = targetUser.user_metadata?.mono_mandate_status;
    const existingApproved =
      existingStatus === "approved" ||
      existingStatus === "active" ||
      targetUser.user_metadata?.mono_mandate_approved === true;
    const existingUpdatedAt = targetUser.user_metadata?.mono_mandate_updated_at;

    if (!replaceExisting && existingMandateId && existingApproved) {
      return NextResponse.json({
        success: true,
        alreadyApproved: true,
        mandateId: existingMandateId,
        status: "approved",
        message:
          "Your bank already has an active approved Direct Debit mandate on Àjọṣe. No duplicate mandate was created.",
      });
    }

    // Cost Control: Check for existing unexpired mandate created in the last 30 minutes (unless force is requested)
    if (
      !forceFresh &&
      existingMandateId &&
      existingMandateUrl &&
      existingStatus === "awaiting_authorization" &&
      existingUpdatedAt
    ) {
      const timeDiff = Date.now() - new Date(existingUpdatedAt).getTime();
      if (timeDiff < 1_800_000) { // 30 minutes
        return NextResponse.json({
          success: true,
          mandateId: existingMandateId,
          monoUrl: existingMandateUrl,
          reference: targetUser.user_metadata?.mono_mandate_reference || `ref_cached_${Date.now()}`,
          status: "awaiting_authorization",
          reused: true,
        });
      }
    }

    // Global Kill Switch, Verified-Email Anti-Bot Gate & DB-Backed Daily Circuit Breaker
    // Checked after free reuse/alreadyApproved returns so cached mandates never consume daily budget
    const guard = await enforceMonoGuard({
      endpoint: "mandate_initiate",
      estimatedCostNgn: 50,
      ip: getClientIp(req),
      user,
      billable: true,
    });
    if (!guard.allowed) {
      return guard.errorResponse!;
    }

    // Fetch target user profile from database
    const { data: profile, error: profileErr } = await adminClient
      .from("users")
      .select("id, email, phone, first_name, last_name, bank_name, account_number, account_name, bvn_verified")
      .eq("id", targetUser.id)
      .single();

    if (profileErr || !profile) {
      return NextResponse.json({ error: "User profile not found." }, { status: 404 });
    }

    let mandateAmountNaira = customAmount || 200000000;
    let groupName = "Àjọṣe Rotational Circle";

    if (groupId) {
      const { data: group } = await adminClient
        .from("groups")
        .select("name, contribution_amount, frequency, max_members, admin_id")
        .eq("id", groupId)
        .maybeSingle();

      if (group) {
        groupName = group.name;
        const cyclesPerYear = group.frequency === "daily" ? 365 
          : group.frequency === "weekly" ? 52 
          : group.frequency === "biweekly" ? 26 
          : 12;
        const totalRounds = Math.max(group.max_members || 1, cyclesPerYear);
        const isDaily = group.frequency === "daily";
        const isWeekly = group.frequency === "weekly";

        const profileFee = getActiveCustomFeePct(
          (targetUser as any)?.user_metadata || (profile as any)?.user_metadata,
          (profile as any)?.custom_platform_fee_pct
        );
        let feePct = await resolveUserEffectiveFeePct(adminClient, targetUser.id, profileFee);
        if (group.admin_id) {
          try {
            const { data: adminAuth } = await adminClient.auth.admin.getUserById(group.admin_id);
            const authFee = getActiveCustomFeePct(adminAuth?.user?.user_metadata);
            if (authFee !== null) {
              feePct = Math.min(feePct, authFee);
            }
          } catch {}
        }

        const automationFee = calculatePlatformDebitFee(
          group.contribution_amount || 400,
          isDaily ? "daily" : isWeekly ? "weekly" : "monthly",
          feePct
        );
        const perTurnDebit = (group.contribution_amount || 400) + automationFee;
        const circleCeiling = perTurnDebit * totalRounds;
        mandateAmountNaira = Math.max(customAmount || 0, circleCeiling, 200000000);
      }
    }

    const rawKeys = [
      process.env.MONO_PAYMENTS_SECRET_KEY,
      process.env.LIVE_MONO_PAYMENTS_SECRET_KEY,
      process.env.LIVE_MONO_SECRET_KEY,
      process.env.MONO_SECRET_KEY,
    ];

    const candidateKeys = Array.from(
      new Set(
        rawKeys
          .filter((k): k is string => Boolean(k && typeof k === "string"))
          .map(k => k.trim().replace(/^["']|["']$/g, ""))
          .filter(k => k.length > 5 && (process.env.NODE_ENV === "production" ? !k.startsWith("test_") : true))
      )
    );

    if (candidateKeys.length === 0) {
      return NextResponse.json({ error: "Mono payments secret key is not configured." }, { status: 500 });
    }

    const rawRef = `mnd${Date.now().toString().slice(-8)}${Math.random().toString(36).substring(2, 6)}`;
    const reference = rawRef.replace(/[^a-zA-Z0-9]/g, "").slice(0, 24);

    const bankCode = getBankCode(profile.bank_name);
    const customerName = profile.account_name || `${profile.first_name || ""} ${profile.last_name || ""}`.trim() || "Account Holder";

    const customerEmail = profile.email || targetUser.email || "saver@ajose.ng";
    let customerPhone = profile.phone || (targetUser.user_metadata?.phone as string) || "08012345678";
    if (customerPhone.startsWith("+234")) {
      customerPhone = "0" + customerPhone.slice(4);
    } else if (customerPhone.startsWith("234")) {
      customerPhone = "0" + customerPhone.slice(3);
    }

    const origin = req.headers.get("origin") || process.env.NEXT_PUBLIC_APP_URL || "https://ajose.ng";
    const redirectUrl = groupId 
      ? `${origin}/dashboard/groups/${groupId}?mandate=success&ref=${reference}`
      : `${origin}/dashboard/account?mandate=success&ref=${reference}`;

    const startDate = new Date().toISOString().split("T")[0];
    const endDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

    const isMmoBank = bankCode === "999992" || bankCode === "999991" || !profile.account_number;

    const initiatePayload: any = {
      amount: mandateAmountNaira * 100, // amount in kobo
      type: "recurring-debit",
      method: "mandate",
      mandate_type: "emandate",
      debit_type: "variable",
      description: "Àjọṣe Mandate: Automated Contributions",
      reference,
      redirect_url: redirectUrl,
      customer: {
        name: customerName,
        email: customerEmail,
        phone: customerPhone,
        address: "Lagos, Nigeria",
        identity: {
          type: "bvn",
          number: (targetUser.user_metadata?.bvn as string) || "22222222222"
        }
      },
      start_date: startDate,
      end_date: endDate
    };

    if (!isMmoBank && profile.account_number) {
      initiatePayload.account_number = profile.account_number;
      initiatePayload.bank_code = bankCode;
    }

    let monoData: any = null;
    let successfulKey = "";
    let lastError = "";

    for (const key of candidateKeys) {
      try {
        const monoRes = await fetch("https://api.withmono.com/v2/payments/initiate", {
          method: "POST",
          headers: {
            "mono-sec-key": key,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(initiatePayload),
          signal: AbortSignal.timeout(15000),
        });

        const data = await monoRes.json().catch(() => null);

        if (monoRes.ok && data?.status === "successful" && data?.data?.mono_url) {
          monoData = data;
          successfulKey = key;
          break;
        }

        const msg = data?.message || (data?.data?.[0]?.message) || `HTTP ${monoRes.status}`;
        lastError = msg;
        console.warn(`[Mono Mandate Initiate] Key ${key.substring(0, 10)}... failed: ${msg}`);
      } catch (err: any) {
        lastError = err.message;
      }
    }

    if (!monoData || !monoData.data?.mono_url) {
      console.error("[Mono Mandate Initiate Failed All Keys]:", lastError);
      return NextResponse.json({ error: lastError || "Failed to initiate live mandate with Mono." }, { status: 400 });
    }

    const mandateId = monoData.data?.mandate_id;
    const monoUrl = monoData.data?.mono_url;

    // Persist mandate metadata in Supabase Auth user_metadata
    await adminClient.auth.admin.updateUserById(targetUser.id, {
      user_metadata: {
        ...targetUser.user_metadata,
        mono_mandate_id: mandateId,
        mono_mandate_status: "awaiting_authorization",
        mono_mandate_reference: reference,
        mono_mandate_url: monoUrl,
        mono_mandate_updated_at: new Date().toISOString()
      }
    });

    // If initiated by Admin, send notification to member
    if (isInitiatedByAdmin) {
      await adminClient.from("notifications").insert({
        user_id: targetUser.id,
        title: `⚡ Action Required: Authorize Mandate for ${groupName}`,
        message: `Your Circle Admin has prepared your automated direct debit mandate (₦${mandateAmountNaira.toLocaleString()}). Please click to authorize it with your bank.`,
        type: "warning"
      });
    }

    return NextResponse.json({
      success: true,
      mandateId,
      monoUrl,
      reference,
      status: "awaiting_authorization"
    });

  } catch (err: any) {
    console.error("[Mono Mandate Initiate Exception]:", err);
    return NextResponse.json({ error: err.message || "Internal server error." }, { status: 500 });
  }
}
