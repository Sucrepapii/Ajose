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
      return NextResponse.json({ authenticated: false, email: null, vendor: null });
    }

    const adminClient = createAdminClient();
    const { data: vendor, error } = await adminClient
      .from("flexsplit_vendors")
      .select("id, business_name, slug, category, tier, status, cac_number, fee_pct, fee_payer, created_at")
      .eq("owner_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error && (error.code === "42P01" || error.message?.includes("does not exist"))) {
      return NextResponse.json({ authenticated: true, email: user.email || null, tablesMissing: true, vendor: null });
    }
    if (error) throw new Error(error.message);

    return NextResponse.json({
      authenticated: true,
      email: user.email || null,
      tablesMissing: false,
      vendor: vendor || null,
    });
  } catch (err: any) {
    console.error("GET /api/flexsplit/vendors/signup error:", err);
    return NextResponse.json({ error: err.message || "Failed to check vendor status." }, { status: 500 });
  }
}

/**
 * POST /api/flexsplit/vendors/signup
 * Unified Vendor Sign-Up & Storefront Registration (uses CAC Number instead of BVN).
 * - If not logged in: creates the vendor's Àjọṣe auth account + users profile (no BVN required) + storefront.
 * - If already logged in: attaches the storefront to the logged-in user using their CAC Number.
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user: existingSessionUser } } = await supabase.auth.getUser();

    const body = await req.json().catch(() => ({}));
    const businessName = String(body.businessName || "").trim();
    const category = String(body.category || "").trim().toLowerCase();
    const tagline = String(body.tagline || "").trim().slice(0, 140);
    const description = String(body.description || "").trim().slice(0, 1000);
    const address = String(body.address || "").trim().slice(0, 280);
    const ownerFullName = String(body.ownerFullName || "").trim();
    const contactEmail = String(body.contactEmail || existingSessionUser?.email || "").trim().toLowerCase();
    const contactPhone = String(body.contactPhone || "").trim();
    const password = String(body.password || "");
    const cacNumber = String(body.cacNumber || "").trim().toUpperCase().replace(/\s+/g, "").slice(0, 40);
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
      return NextResponse.json({ error: "Business / Store name must be at least 2 characters." }, { status: 400 });
    }
    if (!ALLOWED_VENDOR_CATEGORIES.includes(category as any)) {
      return NextResponse.json({ error: "Select a valid vendor category." }, { status: 400 });
    }
    if (!contactEmail || !contactEmail.includes("@")) {
      return NextResponse.json({ error: "A valid business email address is required." }, { status: 400 });
    }
    if (contactPhone.length < 7) {
      return NextResponse.json({ error: "A valid business phone/WhatsApp number is required." }, { status: 400 });
    }
    // CAC Registration Number is REQUIRED for vendor verification (instead of BVN)
    if (!cacNumber || cacNumber.length < 5 || !/[0-9]{4,}/.test(cacNumber)) {
      return NextResponse.json(
        { error: "A valid CAC Registration Number (e.g., RC-123456 or BN-1234567) is required for vendor signup." },
        { status: 400 }
      );
    }
    if (!bankName || accountNumber.length !== 10 || !accountName) {
      return NextResponse.json(
        { error: "Settlement bank name, 10-digit NUBAN account number, and business account name are required." },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();

    // Quick pre-check that FlexSplit tables exist before creating any auth user
    const { error: tableProbeErr } = await adminClient
      .from("flexsplit_vendors")
      .select("id")
      .limit(1);

    if (tableProbeErr && (tableProbeErr.code === "42P01" || tableProbeErr.message?.includes("does not exist"))) {
      return NextResponse.json(
        { error: "FlexSplit database tables are not migrated yet. Run supabase/migrations/20261204_ajose_flexsplit.sql first." },
        { status: 503 }
      );
    }

    let ownerUserId = existingSessionUser?.id || "";
    let accountCreated = false;

    // If unauthenticated, create the vendor's Àjọṣe account seamlessly (CAC-based, zero BVN)
    if (!ownerUserId) {
      if (ownerFullName.length < 2) {
        return NextResponse.json({ error: "Contact person / owner full name is required." }, { status: 400 });
      }
      if (password.length < 8) {
        return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
      }

      const nameParts = ownerFullName.split(/\s+/).filter(Boolean);
      const firstName = nameParts[0] || businessName.split(/\s+/)[0] || "Vendor";
      const lastName = nameParts.slice(1).join(" ") || "Merchant";
      const cleanAliasBase = slugifyVendorName(businessName).replace(/-/g, "_").slice(0, 14) || "store";
      const vendorAlias = `${cleanAliasBase}_${crypto.randomBytes(2).toString("hex")}`.slice(0, 20);
      const nowIso = new Date().toISOString();

      const { data: createdAuth, error: authCreateErr } = await adminClient.auth.admin.createUser({
        email: contactEmail,
        password,
        email_confirm: true,
        user_metadata: {
          first_name: firstName,
          last_name: lastName,
          full_name: ownerFullName,
          phone: contactPhone,
          account_type: "vendor",
          cac_number: cacNumber,
          nickname: vendorAlias,
          alias_set_at: nowIso,
        },
      });

      if (authCreateErr || !createdAuth?.user) {
        const msg = authCreateErr?.message || "Could not create vendor account.";
        const alreadyExists = /already|registered|exists/i.test(msg);
        return NextResponse.json(
          {
            error: alreadyExists
              ? "An Àjọṣe account already exists with this email. Please log in first, then complete your vendor storefront."
              : msg,
          },
          { status: alreadyExists ? 409 : 400 }
        );
      }

      ownerUserId = createdAuth.user.id;
      accountCreated = true;

      // Upsert public.users profile (no BVN needed for vendor accounts)
      await adminClient.from("users").upsert(
        {
          id: ownerUserId,
          email: contactEmail,
          first_name: firstName,
          last_name: lastName,
          phone: contactPhone,
          nickname: vendorAlias,
          alias_set_at: nowIso,
          alias_auto_generated: false,
          kyc_tier: 1,
        },
        { onConflict: "id" }
      );
    }

    // Prevent duplicate storefronts for same owner
    const { data: existing } = await adminClient
      .from("flexsplit_vendors")
      .select("id, business_name, slug, status, cac_number")
      .eq("owner_user_id", ownerUserId)
      .limit(1)
      .maybeSingle();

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
        owner_user_id: ownerUserId,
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
        cac_number: cacNumber,
        bank_name: bankName,
        account_number: accountNumber,
        account_name: accountName,
        fee_pct: 1.5,
        fee_payer: "customer",
      })
      .select("id, business_name, slug, category, tier, status, cac_number, fee_pct, fee_payer, created_at")
      .single();

    if (insertErr) throw new Error(insertErr.message);

    return NextResponse.json({
      success: true,
      accountCreated,
      message: "Vendor account & CAC storefront application submitted! Redirecting to your Vendor Portal...",
      vendor: created,
    });
  } catch (err: any) {
    console.error("POST /api/flexsplit/vendors/signup error:", err);
    return NextResponse.json({ error: err.message || "Vendor signup failed." }, { status: 500 });
  }
}
