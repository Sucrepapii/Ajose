import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { slugifyVendorName } from "@/utils/flexsplit";

export const dynamic = "force-dynamic";

const ALLOWED_VENDOR_CATEGORIES = ["gadgets", "household", "groceries", "events", "services"] as const;

/**
 * GET /api/flexsplit/vendors/signup
 * Returns the authenticated user's existing vendor profile (if any).
 */
export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ authenticated: false, vendor: null });
    }

    const adminClient = createAdminClient();
    const { data: vendor, error } = await adminClient
      .from("flexsplit_vendors")
      .select("id, business_name, slug, category, tier, status, fee_pct, fee_payer, created_at")
      .eq("owner_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error && (error.code === "42P01" || error.message?.includes("does not exist"))) {
      return NextResponse.json({ authenticated: true, tablesMissing: true, vendor: null });
    }
    if (error) throw new Error(error.message);

    return NextResponse.json({ authenticated: true, tablesMissing: false, vendor: vendor || null });
  } catch (err: any) {
    console.error("GET /api/flexsplit/vendors/signup error:", err);
    return NextResponse.json({ error: err.message || "Failed to check vendor status." }, { status: 500 });
  }
}

/**
 * POST /api/flexsplit/vendors/signup
 * Self-service vendor registration across Gadgets, Household, Supermarkets/Groceries (e.g., Ebeano), Events & Services.
 * Requires logged-in Àjọṣe account so owner_user_id is cryptographically bound.
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please log in or create an Àjọṣe account before applying as a FlexSplit vendor." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const businessName = String(body.businessName || "").trim();
    const category = String(body.category || "").trim().toLowerCase();
    const tagline = String(body.tagline || "").trim().slice(0, 140);
    const description = String(body.description || "").trim().slice(0, 1000);
    const address = String(body.address || "").trim().slice(0, 280);
    const contactEmail = String(body.contactEmail || user.email || "").trim().toLowerCase();
    const contactPhone = String(body.contactPhone || "").trim();
    const cacNumber = String(body.cacNumber || "").trim().slice(0, 40);
    const bankName = String(body.bankName || "").trim().slice(0, 80);
    const accountNumber = String(body.accountNumber || "").replace(/\D/g, "").slice(0, 10);
    const accountName = String(body.accountName || "").trim().slice(0, 120);
    const branchesRaw = Array.isArray(body.branches)
      ? body.branches
      : typeof body.branches === "string"
      ? body.branches.split(",").map((b: string) => b.trim()).filter(Boolean)
      : [];
    const branches = branchesRaw.slice(0, 20).map((b: any) => String(b).trim()).filter(Boolean);

    if (businessName.length < 2) {
      return NextResponse.json({ error: "Business name must be at least 2 characters." }, { status: 400 });
    }
    if (!ALLOWED_VENDOR_CATEGORIES.includes(category as any)) {
      return NextResponse.json({ error: "Select a valid vendor category." }, { status: 400 });
    }
    if (!contactEmail || !contactEmail.includes("@")) {
      return NextResponse.json({ error: "A valid business contact email is required." }, { status: 400 });
    }
    if (contactPhone.length < 7) {
      return NextResponse.json({ error: "A valid business phone/WhatsApp number is required." }, { status: 400 });
    }
    if (!bankName || accountNumber.length !== 10 || !accountName) {
      return NextResponse.json(
        { error: "Settlement bank name, 10-digit NUBAN account number, and account name are required." },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();

    // Prevent duplicate storefronts for same owner
    const { data: existing, error: existingErr } = await adminClient
      .from("flexsplit_vendors")
      .select("id, business_name, slug, status")
      .eq("owner_user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (existingErr && (existingErr.code === "42P01" || existingErr.message?.includes("does not exist"))) {
      return NextResponse.json(
        { error: "FlexSplit database tables are not migrated yet. Run supabase/migrations/20261204_ajose_flexsplit.sql first." },
        { status: 503 }
      );
    }

    if (existing) {
      return NextResponse.json(
        {
          error: `Your account already has a registered vendor profile (${existing.business_name} — ${existing.status}). Visit your Vendor Portal to manage it.`,
          vendor: existing,
        },
        { status: 409 }
      );
    }

    // Generate collision-free storefront slug
    const baseSlug = slugifyVendorName(businessName) || `vendor-${crypto.randomBytes(2).toString("hex")}`;
    const { data: slugConflict } = await adminClient
      .from("flexsplit_vendors")
      .select("id")
      .eq("slug", baseSlug)
      .maybeSingle();

    const finalSlug = slugConflict
      ? `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`
      : baseSlug;

    const { data: created, error: insertErr } = await adminClient
      .from("flexsplit_vendors")
      .insert({
        owner_user_id: user.id,
        business_name: businessName,
        slug: finalSlug,
        category,
        tier: "independent",
        status: "pending",
        tagline: tagline || null,
        description: description || null,
        address: address || null,
        branches,
        contact_email: contactEmail,
        contact_phone: contactPhone,
        cac_number: cacNumber || null,
        bank_name: bankName,
        account_number: accountNumber,
        account_name: accountName,
        fee_pct: 1.5,
        fee_payer: "customer",
      })
      .select("id, business_name, slug, category, tier, status, fee_pct, fee_payer, created_at")
      .single();

    if (insertErr) throw new Error(insertErr.message);

    return NextResponse.json({
      success: true,
      message: "Application submitted! Our operations team will review and approve your FlexSplit storefront.",
      vendor: created,
    });
  } catch (err: any) {
    console.error("POST /api/flexsplit/vendors/signup error:", err);
    return NextResponse.json({ error: err.message || "Vendor signup failed." }, { status: 500 });
  }
}
