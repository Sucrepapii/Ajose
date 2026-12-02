import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  buildInstallmentSchedule,
  calculateFlexSplitTotals,
  clampFeePct,
  FLEXSPLIT_AGREEMENT_VERSION,
  FLEXSPLIT_DEFAULT_CUSTOM_FEE_PCT,
  FLEXSPLIT_GRACE_DAYS,
  FlexSplitCategory,
  FlexSplitFrequency,
  FlexSplitMode,
  generatePlanCode,
  getAgreementTextHash,
} from "@/utils/flexsplit";
import { getPublicDisplayName } from "@/utils/alias";

export const dynamic = "force-dynamic";

/**
 * GET /api/flexsplit/plans
 * - ?code=AJ-FX-XXXXXX : Public/shared tracker view (PII-sanitized — zero contributor emails/phones)
 * - ?mine=true         : Authenticated user's Solo & Group FlexSplit plans
 */
export async function GET(req: NextRequest) {
  try {
    const code = req.nextUrl.searchParams.get("code")?.trim();
    const mine = req.nextUrl.searchParams.get("mine") === "true";
    const adminClient = createAdminClient();

    if (mine) {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }

      const { data: plans, error } = await adminClient
        .from("flexsplit_plans")
        .select(`
          id, plan_code, vendor_id, catalog_item_id, initiated_by, payout_destination,
          mode, title, category, item_type, target_amount_naira, fee_pct, fee_amount_naira,
          total_payable_naira, amount_paid_naira, installment_count, frequency, group_slots,
          auto_debit_enabled, is_hard_deadline, deadline_at, grace_deadline_at, grace_used,
          status, voucher_code, redeemed_at, created_at,
          flexsplit_vendors ( id, business_name, slug, tier, category, address )
        `)
        .or(`creator_user_id.eq.${user.id},buyer_email.ilike.${user.email || ""}`)
        .order("created_at", { ascending: false });

      if (error && (error.code === "42P01" || error.message?.includes("does not exist"))) {
        return NextResponse.json({ success: true, tablesMissing: true, plans: [] });
      }
      if (error) throw new Error(error.message);

      return NextResponse.json({ success: true, tablesMissing: false, plans: plans || [] });
    }

    if (!code) {
      return NextResponse.json({ error: "Provide ?code= or ?mine=true." }, { status: 400 });
    }

    const { data: plan, error: planErr } = await adminClient
      .from("flexsplit_plans")
      .select(`
        id, plan_code, vendor_id, catalog_item_id, initiated_by, payout_destination,
        creator_user_id, buyer_name, mode, title, product_url, category, item_type,
        target_amount_naira, fee_pct, fee_amount_naira, total_payable_naira, amount_paid_naira,
        installment_count, frequency, group_slots, auto_debit_enabled,
        is_hard_deadline, deadline_at, grace_deadline_at, grace_used,
        status, voucher_code, redeemed_at, created_at,
        flexsplit_vendors ( id, business_name, slug, tier, category, address, tagline )
      `)
      .ilike("plan_code", code)
      .maybeSingle();

    if (planErr && (planErr.code === "42P01" || planErr.message?.includes("does not exist"))) {
      return NextResponse.json({ error: "FlexSplit tables are not migrated yet.", tablesMissing: true }, { status: 503 });
    }

    if (!plan) {
      return NextResponse.json({ error: "FlexSplit plan not found." }, { status: 404 });
    }

    // Check if logged-in viewer is the plan creator (only creator sees their voucher code)
    let viewerUserId: string | null = null;
    let viewerEmail: string | null = null;
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        viewerUserId = user.id;
        viewerEmail = user.email || null;
      }
    } catch (_) {}

    const isOwner = Boolean(viewerUserId && plan.creator_user_id === viewerUserId);

    const [{ data: installments }, { data: consentRow }] = await Promise.all([
      adminClient
        .from("flexsplit_installments")
        .select("id, slot_number, label, participant_alias, participant_name, amount_due_naira, amount_paid_naira, due_date, status, paid_at")
        .eq("plan_id", plan.id)
        .order("slot_number", { ascending: true }),
      viewerEmail
        ? adminClient
            .from("flexsplit_legal_consents")
            .select("id, accepted_at, agreement_version")
            .eq("plan_id", plan.id)
            .ilike("payer_email", viewerEmail)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    // Strictly sanitize installment rows: NEVER expose emails or phone numbers publicly
    const safeInstallments = ((installments || []) as any[]).map((inst) => ({
      id: inst.id,
      slot_number: inst.slot_number,
      label: inst.label,
      display_name:
        inst.participant_alias ||
        (plan.mode === "group_split" && inst.participant_name
          ? inst.participant_name.split(" ")[0]
          : null),
      amount_due_naira: Number(inst.amount_due_naira),
      amount_paid_naira: Number(inst.amount_paid_naira),
      due_date: inst.due_date,
      status: inst.status,
      paid_at: inst.paid_at,
    }));

    return NextResponse.json({
      success: true,
      plan: {
        ...plan,
        // Mask voucher code for unauthenticated strangers on group links unless owner or guest solo
        voucher_code:
          isOwner || plan.mode === "group_split" ? plan.voucher_code : null,
        vendor: (plan as any).flexsplit_vendors || null,
      },
      installments: safeInstallments,
      isOwner,
      hasSignedConsent: Boolean(consentRow),
    });
  } catch (err: any) {
    console.error("GET /api/flexsplit/plans error:", err);
    return NextResponse.json({ error: err.message || "Failed to fetch plan." }, { status: 500 });
  }
}

/**
 * POST /api/flexsplit/plans
 * Creates a new FlexSplit Solo Installment Plan OR Group Split-Pay Plan.
 * - Solo plans REQUIRE login (tracked in /dashboard/flexsplit).
 * - Custom plans with NO vendor strictly set payout_destination = 'user_account'.
 * - Catalog plans always compute authoritative pricing server-side from flexsplit_catalog_items.
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const adminClient = createAdminClient();

    const body = await req.json().catch(() => ({}));
    const mode: FlexSplitMode = body.mode === "group_split" ? "group_split" : "solo";
    const catalogItemId: string | null = body.catalogItemId || null;
    const frequency: FlexSplitFrequency = ["daily", "weekly", "biweekly", "monthly", "flexible"].includes(body.frequency)
      ? body.frequency
      : "weekly";
    const autoDebitEnabled = Boolean(body.autoDebitEnabled && user && mode === "solo");

    // Rule #2: Solo plans require an Àjọṣe account
    if (mode === "solo" && !user) {
      return NextResponse.json(
        { error: "Please log in or sign up to start a Solo FlexSplit installment plan." },
        { status: 401 }
      );
    }

    // Resolve creator identity
    let buyerName = String(body.buyerName || "").trim();
    let buyerEmail = String(body.buyerEmail || "").trim().toLowerCase();
    let buyerPhone = String(body.buyerPhone || "").trim();
    let creatorAlias = "";

    if (user) {
      const { data: profile } = await adminClient
        .from("users")
        .select("id, first_name, last_name, nickname, email, phone")
        .eq("id", user.id)
        .maybeSingle();

      buyerName =
        buyerName ||
        `${profile?.first_name || ""} ${profile?.last_name || ""}`.trim() ||
        user.email?.split("@")[0] ||
        "Àjọṣe Member";
      buyerEmail = buyerEmail || profile?.email || user.email || "";
      buyerPhone = buyerPhone || profile?.phone || "";
      creatorAlias = getPublicDisplayName(profile);
    }

    if (!buyerName || !buyerEmail) {
      return NextResponse.json(
        { error: "Your name and email address are required to create a FlexSplit plan." },
        { status: 400 }
      );
    }

    let vendorId: string | null = null;
    let payoutDestination: "vendor" | "user_account" = "user_account";
    let title = String(body.title || "").trim();
    const rawProductUrl = String(body.productUrl || "").trim().slice(0, 500);
    const productUrl = /^https?:\/\/.+/i.test(rawProductUrl) ? rawProductUrl : null;
    let category: FlexSplitCategory = ["gadgets", "household", "groceries", "events", "services", "custom"].includes(body.category)
      ? body.category
      : "custom";
    let itemType = "custom";
    let targetAmountNaira = Number(body.targetAmountNaira || 0);
    let feePct = clampFeePct(FLEXSPLIT_DEFAULT_CUSTOM_FEE_PCT);
    let feePayer: "customer" | "vendor" | "split" = "customer";
    let isHardDeadline = category === "events";
    let deadlineDate = body.deadlineAt ? new Date(body.deadlineAt) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    let maxInstallments = 24;
    let maxGroupSize = 50;

    // Authoritative server-side pricing when tied to a Vendor Catalog item
    if (catalogItemId) {
      const { data: item } = await adminClient
        .from("flexsplit_catalog_items")
        .select(`
          *,
          flexsplit_vendors ( id, status, fee_pct, fee_payer, business_name )
        `)
        .eq("id", catalogItemId)
        .eq("is_active", true)
        .maybeSingle();

      if (!item || (item as any).flexsplit_vendors?.status !== "approved") {
        return NextResponse.json(
          { error: "Selected catalog item is unavailable or vendor is not active." },
          { status: 404 }
        );
      }

      if (mode === "solo" && !item.allow_solo) {
        return NextResponse.json({ error: "This item only supports Group Split-Pay." }, { status: 400 });
      }
      if (mode === "group_split" && !item.allow_group_split) {
        return NextResponse.json({ error: "This item only supports Solo Installments." }, { status: 400 });
      }

      const v = (item as any).flexsplit_vendors;
      vendorId = v.id;
      payoutDestination = "vendor";
      title = title ? `${item.title} — ${title}` : item.title;
      category = item.category;
      itemType = item.item_type;
      targetAmountNaira = Number(item.price_naira);
      feePct = clampFeePct(v.fee_pct);
      feePayer = v.fee_payer || "customer";
      maxInstallments = item.max_installments || 12;
      maxGroupSize = item.max_group_size || 10;

      if (item.hard_deadline_at) {
        isHardDeadline = true;
        deadlineDate = new Date(item.hard_deadline_at);
      } else {
        isHardDeadline = item.category === "events";
        const lockDays = item.price_lock_days || 60;
        const maxDeadlineMs = Date.now() + lockDays * 24 * 60 * 60 * 1000;
        if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() > maxDeadlineMs) {
          deadlineDate = new Date(maxDeadlineMs);
        }
      }
    } else {
      // Custom User Plan (NO vendor) -> strictly disburses to user's own verified bank account!
      payoutDestination = "user_account";
      if (!title || title.length < 3) {
        return NextResponse.json({ error: "Please give your FlexSplit plan a title (at least 3 characters)." }, { status: 400 });
      }
      if (!Number.isFinite(targetAmountNaira) || targetAmountNaira < 5000) {
        return NextResponse.json({ error: "Minimum FlexSplit target amount is ₦5,000." }, { status: 400 });
      }
      if (targetAmountNaira > 50_000_000) {
        return NextResponse.json({ error: "Maximum custom FlexSplit target is ₦50,000,000." }, { status: 400 });
      }
    }

    if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() < Date.now() + 12 * 60 * 60 * 1000) {
      deadlineDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    }

    const requestedCount =
      mode === "group_split"
        ? Math.min(maxGroupSize, Math.max(2, Number(body.groupSlots || 4)))
        : Math.min(maxInstallments, Math.max(1, Number(body.installmentCount || 4)));

    const totals = calculateFlexSplitTotals(targetAmountNaira, feePct, feePayer);
    const planCode = generatePlanCode(category.slice(0, 2).toUpperCase());

    const graceDeadlineAt = isHardDeadline
      ? null
      : new Date(deadlineDate.getTime() + FLEXSPLIT_GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString();

    const { data: createdPlan, error: createErr } = await adminClient
      .from("flexsplit_plans")
      .insert({
        plan_code: planCode,
        vendor_id: vendorId,
        catalog_item_id: catalogItemId,
        initiated_by: "customer",
        payout_destination: payoutDestination,
        creator_user_id: user?.id || null,
        buyer_name: buyerName,
        buyer_email: buyerEmail,
        buyer_phone: buyerPhone || null,
        mode,
        title,
        product_url: productUrl,
        category,
        item_type: itemType,
        target_amount_naira: totals.targetAmountNaira,
        fee_pct: totals.feePct,
        fee_amount_naira: totals.feeAmountNaira,
        total_payable_naira: totals.totalPayableNaira,
        amount_paid_naira: 0,
        installment_count: requestedCount,
        frequency,
        group_slots: mode === "group_split" ? requestedCount : 1,
        auto_debit_enabled: autoDebitEnabled,
        is_hard_deadline: isHardDeadline,
        deadline_at: deadlineDate.toISOString(),
        grace_deadline_at: graceDeadlineAt,
        status: "active",
      })
      .select("*")
      .single();

    if (createErr) {
      if (createErr.code === "42P01" || createErr.message?.includes("does not exist")) {
        return NextResponse.json(
          { error: "FlexSplit database migration has not been run yet. Run supabase/migrations/20261204_ajose_flexsplit.sql in Supabase." },
          { status: 503 }
        );
      }
      throw new Error(createErr.message);
    }

    // Build and insert scheduled installments / group slots
    const schedule = buildInstallmentSchedule({
      mode,
      totalPayableNaira: totals.totalPayableNaira,
      count: requestedCount,
      frequency,
      deadlineAt: deadlineDate,
      creatorName: creatorAlias || buyerName.split(" ")[0],
    });

    const installmentInserts = schedule.map((row) => ({
      plan_id: createdPlan.id,
      slot_number: row.slot_number,
      label: row.label,
      participant_user_id: mode === "solo" ? (user?.id || null) : row.slot_number === 1 ? (user?.id || null) : null,
      participant_alias: mode === "solo" ? (creatorAlias || null) : row.slot_number === 1 ? (creatorAlias || null) : null,
      amount_due_naira: row.amount_due_naira,
      due_date: row.due_date,
      status: "pending",
    }));

    await adminClient.from("flexsplit_installments").insert(installmentInserts);

    // If buyer explicitly accepted the Neutral Channel & Due-Diligence Agreement during creation, log it immutably
    if (body.consentAccepted === true) {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
      const ua = req.headers.get("user-agent") || "unknown";
      await adminClient.from("flexsplit_legal_consents").insert({
        plan_id: createdPlan.id,
        vendor_id: vendorId,
        user_id: user?.id || null,
        payer_email: buyerEmail,
        agreement_version: FLEXSPLIT_AGREEMENT_VERSION,
        consent_text_sha256: getAgreementTextHash(),
        ip_address: ip,
        user_agent: ua,
      });
    }

    return NextResponse.json({
      success: true,
      planCode: createdPlan.plan_code,
      plan: createdPlan,
    });
  } catch (err: any) {
    console.error("POST /api/flexsplit/plans error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to create FlexSplit plan." },
      { status: 500 }
    );
  }
}
