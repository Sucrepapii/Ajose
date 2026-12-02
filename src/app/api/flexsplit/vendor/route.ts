import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  buildInstallmentSchedule,
  calculateFlexSplitTotals,
  clampFeePct,
  FLEXSPLIT_GRACE_DAYS,
  FlexSplitFrequency,
  FlexSplitMode,
  generatePlanCode,
  slugifyVendorName,
} from "@/utils/flexsplit";

export const dynamic = "force-dynamic";

async function getAuthenticatedVendor(adminClient: ReturnType<typeof createAdminClient>, userId: string) {
  const { data: vendor, error } = await adminClient
    .from("flexsplit_vendors")
    .select("*")
    .eq("owner_user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error && (error.code === "42P01" || error.message?.includes("does not exist"))) {
    return { tablesMissing: true, vendor: null };
  }
  if (error) throw new Error(error.message);
  return { tablesMissing: false, vendor: vendor || null };
}

/**
 * GET /api/flexsplit/vendor
 * Returns the authenticated vendor's profile, catalog items, buyer plans, and escrow metrics.
 */
export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminClient = createAdminClient();
    const { tablesMissing, vendor } = await getAuthenticatedVendor(adminClient, user.id);

    if (tablesMissing) {
      return NextResponse.json({ success: true, tablesMissing: true, vendor: null, catalog: [], plans: [], stats: null });
    }
    if (!vendor) {
      return NextResponse.json({ success: true, tablesMissing: false, vendor: null, catalog: [], plans: [], stats: null });
    }

    const [{ data: catalog }, { data: plans }] = await Promise.all([
      adminClient
        .from("flexsplit_catalog_items")
        .select("*")
        .eq("vendor_id", vendor.id)
        .order("created_at", { ascending: false }),
      adminClient
        .from("flexsplit_plans")
        .select(`
          id, plan_code, initiated_by, mode, title, category, item_type,
          buyer_name, buyer_phone, target_amount_naira, fee_pct, fee_amount_naira,
          total_payable_naira, amount_paid_naira, installment_count, frequency,
          group_slots, is_hard_deadline, deadline_at, grace_deadline_at, grace_used,
          status, redeemed_at, settled_at, created_at
        `)
        .eq("vendor_id", vendor.id)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    const safePlans = plans || [];
    const stats = {
      activePlansCount: safePlans.filter((p) => ["active", "grace_period"].includes(p.status)).length,
      activeEscrowNaira: safePlans
        .filter((p) => ["active", "grace_period", "fully_funded"].includes(p.status))
        .reduce((sum, p) => sum + Number(p.amount_paid_naira || 0), 0),
      readyToRedeemCount: safePlans.filter((p) => p.status === "fully_funded").length,
      redeemedCount: safePlans.filter((p) => p.status === "redeemed").length,
      settledNaira: safePlans
        .filter((p) => p.status === "settled")
        .reduce((sum, p) => sum + Number(p.target_amount_naira || 0), 0),
    };

    return NextResponse.json({
      success: true,
      tablesMissing: false,
      vendor,
      catalog: catalog || [],
      plans: safePlans,
      stats,
    });
  } catch (err: any) {
    console.error("GET /api/flexsplit/vendor error:", err);
    return NextResponse.json({ error: err.message || "Failed to load vendor portal." }, { status: 500 });
  }
}

/**
 * POST /api/flexsplit/vendor
 * - action: 'create_item'       -> Add a product, shopping voucher, event, or service to vendor catalog
 * - action: 'create_buyer_plan' -> Vendor sets up an installment/split link directly for a walk-in or WhatsApp buyer
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminClient = createAdminClient();
    const { vendor } = await getAuthenticatedVendor(adminClient, user.id);

    if (!vendor) {
      return NextResponse.json({ error: "No vendor profile found for your account." }, { status: 404 });
    }
    if (vendor.status !== "approved") {
      return NextResponse.json(
        { error: `Your vendor storefront is currently '${vendor.status}'. You can publish items and create buyer plans once approved.` },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "create_item") {
      const title = String(body.title || "").trim();
      const subtitle = String(body.subtitle || "").trim().slice(0, 140);
      const description = String(body.description || "").trim().slice(0, 1200);
      const itemType = ["product", "voucher", "event", "service"].includes(body.itemType)
        ? body.itemType
        : vendor.category === "groceries"
        ? "voucher"
        : vendor.category === "events"
        ? "event"
        : vendor.category === "services"
        ? "service"
        : "product";
      const priceNaira = Math.round(Number(body.priceNaira || 0));
      const minDepositPct = Math.min(100, Math.max(5, Number(body.minDepositPct || 10)));
      const maxInstallments = Math.min(52, Math.max(1, Math.round(Number(body.maxInstallments || 8))));
      const priceLockDays = Math.min(365, Math.max(1, Math.round(Number(body.priceLockDays || 60))));
      const allowSolo = body.allowSolo !== false;
      const allowGroupSplit = body.allowGroupSplit !== false;
      const maxGroupSize = Math.min(100, Math.max(2, Math.round(Number(body.maxGroupSize || 10))));
      const stockQuantity = body.stockQuantity ? Math.max(1, Math.round(Number(body.stockQuantity))) : null;
      const imageUrl = String(body.imageUrl || "").trim().slice(0, 500) || null;
      const hardDeadlineAt = body.hardDeadlineAt ? new Date(body.hardDeadlineAt).toISOString() : null;

      if (title.length < 3) {
        return NextResponse.json({ error: "Item title must be at least 3 characters." }, { status: 400 });
      }
      if (!Number.isFinite(priceNaira) || priceNaira < 5000) {
        return NextResponse.json({ error: "Minimum catalog price is ₦5,000." }, { status: 400 });
      }
      if (!allowSolo && !allowGroupSplit) {
        return NextResponse.json({ error: "Enable at least Solo Installments or Group Split-Pay." }, { status: 400 });
      }

      const slug = `${slugifyVendorName(title)}-${crypto.randomBytes(3).toString("hex")}`;

      const { data: createdItem, error: insertErr } = await adminClient
        .from("flexsplit_catalog_items")
        .insert({
          vendor_id: vendor.id,
          slug,
          title,
          subtitle: subtitle || null,
          description: description || null,
          category: vendor.category,
          item_type: itemType,
          image_url: imageUrl,
          price_naira: priceNaira,
          min_deposit_pct: minDepositPct,
          max_installments: maxInstallments,
          price_lock_days: priceLockDays,
          hard_deadline_at: hardDeadlineAt,
          allow_solo: allowSolo,
          allow_group_split: allowGroupSplit,
          max_group_size: maxGroupSize,
          stock_quantity: stockQuantity,
          is_active: true,
        })
        .select("*")
        .single();

      if (insertErr) throw new Error(insertErr.message);
      return NextResponse.json({ success: true, item: createdItem });
    }

    if (action === "create_buyer_plan") {
      const buyerName = String(body.buyerName || "").trim();
      const buyerEmail = String(body.buyerEmail || "").trim().toLowerCase();
      const buyerPhone = String(body.buyerPhone || "").trim();
      const mode: FlexSplitMode = body.mode === "group_split" ? "group_split" : "solo";
      const frequency: FlexSplitFrequency = ["daily", "weekly", "biweekly", "monthly", "flexible"].includes(body.frequency)
        ? body.frequency
        : "weekly";
      const catalogItemId = body.catalogItemId ? String(body.catalogItemId) : null;

      if (!buyerName || !buyerEmail || !buyerEmail.includes("@")) {
        return NextResponse.json({ error: "Buyer's full name and valid email address are required." }, { status: 400 });
      }

      let title = String(body.title || "").trim();
      let targetAmountNaira = Math.round(Number(body.targetAmountNaira || 0));
      let itemType = vendor.category === "groceries" ? "voucher" : vendor.category === "events" ? "event" : vendor.category === "services" ? "service" : "product";
      let isHardDeadline = vendor.category === "events";
      let deadlineDate = body.deadlineAt
        ? new Date(body.deadlineAt)
        : new Date(Date.now() + 45 * 24 * 60 * 60 * 1000);

      if (catalogItemId) {
        const { data: item } = await adminClient
          .from("flexsplit_catalog_items")
          .select("*")
          .eq("id", catalogItemId)
          .eq("vendor_id", vendor.id)
          .maybeSingle();

        if (!item) {
          return NextResponse.json({ error: "Selected catalog item does not belong to your storefront." }, { status: 404 });
        }
        title = title ? `${item.title} (${title})` : item.title;
        targetAmountNaira = Math.round(Number(item.price_naira));
        itemType = item.item_type;
        if (item.hard_deadline_at) {
          isHardDeadline = true;
          deadlineDate = new Date(item.hard_deadline_at);
        }
      }

      if (title.length < 3) {
        return NextResponse.json({ error: "Provide a clear item or order title for the buyer." }, { status: 400 });
      }
      if (!Number.isFinite(targetAmountNaira) || targetAmountNaira < 5000 || targetAmountNaira > 100_000_000) {
        return NextResponse.json({ error: "Order amount must be between ₦5,000 and ₦100,000,000." }, { status: 400 });
      }
      if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() < Date.now() + 12 * 60 * 60 * 1000) {
        deadlineDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      }

      const count =
        mode === "group_split"
          ? Math.min(50, Math.max(2, Math.round(Number(body.groupSlots || 4))))
          : Math.min(24, Math.max(1, Math.round(Number(body.installmentCount || 4))));

      const feePct = clampFeePct(vendor.fee_pct);
      const totals = calculateFlexSplitTotals(targetAmountNaira, feePct, vendor.fee_payer || "customer");
      const planCode = generatePlanCode(vendor.category.slice(0, 2).toUpperCase());
      const graceDeadlineAt = isHardDeadline
        ? null
        : new Date(deadlineDate.getTime() + FLEXSPLIT_GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString();

      // Match existing buyer account by email if they already have an Àjọṣe profile
      const { data: buyerUser } = await adminClient
        .from("users")
        .select("id")
        .ilike("email", buyerEmail)
        .maybeSingle();

      const { data: createdPlan, error: planErr } = await adminClient
        .from("flexsplit_plans")
        .insert({
          plan_code: planCode,
          vendor_id: vendor.id,
          catalog_item_id: catalogItemId,
          initiated_by: "vendor",
          payout_destination: "vendor",
          creator_user_id: buyerUser?.id || null,
          buyer_name: buyerName,
          buyer_email: buyerEmail,
          buyer_phone: buyerPhone || null,
          mode,
          title,
          category: vendor.category,
          item_type: itemType,
          target_amount_naira: totals.targetAmountNaira,
          fee_pct: totals.feePct,
          fee_amount_naira: totals.feeAmountNaira,
          total_payable_naira: totals.totalPayableNaira,
          amount_paid_naira: 0,
          installment_count: count,
          frequency,
          group_slots: mode === "group_split" ? count : 1,
          is_hard_deadline: isHardDeadline,
          deadline_at: deadlineDate.toISOString(),
          grace_deadline_at: graceDeadlineAt,
          status: "active",
        })
        .select("*")
        .single();

      if (planErr) throw new Error(planErr.message);

      const schedule = buildInstallmentSchedule({
        mode,
        totalPayableNaira: totals.totalPayableNaira,
        count,
        frequency,
        deadlineAt: deadlineDate,
        creatorName: buyerName.split(" ")[0],
      });

      await adminClient.from("flexsplit_installments").insert(
        schedule.map((row) => ({
          plan_id: createdPlan.id,
          slot_number: row.slot_number,
          label: row.label,
          amount_due_naira: row.amount_due_naira,
          due_date: row.due_date,
          status: "pending",
        }))
      );

      return NextResponse.json({
        success: true,
        planCode: createdPlan.plan_code,
        plan: createdPlan,
      });
    }

    return NextResponse.json({ error: "Unsupported vendor action." }, { status: 400 });
  } catch (err: any) {
    console.error("POST /api/flexsplit/vendor error:", err);
    return NextResponse.json({ error: err.message || "Vendor operation failed." }, { status: 500 });
  }
}

/**
 * PATCH /api/flexsplit/vendor
 * Allows vendor to toggle/update their own catalog items or storefront contact/bank info.
 * Strictly blocks self-modifying status, tier, fee_pct, or fee_payer.
 */
export async function PATCH(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminClient = createAdminClient();
    const { vendor } = await getAuthenticatedVendor(adminClient, user.id);
    if (!vendor) {
      return NextResponse.json({ error: "Vendor profile not found." }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "toggle_item") {
      const itemId = String(body.itemId || "");
      const isActive = Boolean(body.isActive);
      const { error } = await adminClient
        .from("flexsplit_catalog_items")
        .update({ is_active: isActive, updated_at: new Date().toISOString() })
        .eq("id", itemId)
        .eq("vendor_id", vendor.id);
      if (error) throw new Error(error.message);
      return NextResponse.json({ success: true });
    }

    if (action === "update_profile") {
      const updates: Record<string, any> = { updated_at: new Date().toISOString() };
      if (typeof body.tagline === "string") updates.tagline = body.tagline.trim().slice(0, 140);
      if (typeof body.description === "string") updates.description = body.description.trim().slice(0, 1000);
      if (typeof body.address === "string") updates.address = body.address.trim().slice(0, 280);
      if (typeof body.contactPhone === "string" && body.contactPhone.trim().length >= 7) {
        updates.contact_phone = body.contactPhone.trim();
      }
      if (typeof body.bankName === "string" && body.bankName.trim()) updates.bank_name = body.bankName.trim().slice(0, 80);
      if (typeof body.accountNumber === "string" && body.accountNumber.replace(/\D/g, "").length === 10) {
        updates.account_number = body.accountNumber.replace(/\D/g, "");
      }
      if (typeof body.accountName === "string" && body.accountName.trim()) {
        updates.account_name = body.accountName.trim().slice(0, 120);
      }

      const { data: updated, error } = await adminClient
        .from("flexsplit_vendors")
        .update(updates)
        .eq("id", vendor.id)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return NextResponse.json({ success: true, vendor: updated });
    }

    return NextResponse.json({ error: "Unsupported update action." }, { status: 400 });
  } catch (err: any) {
    console.error("PATCH /api/flexsplit/vendor error:", err);
    return NextResponse.json({ error: err.message || "Update failed." }, { status: 500 });
  }
}
