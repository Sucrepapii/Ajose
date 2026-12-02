import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * GET /api/flexsplit/catalog?category=gadgets&vendorSlug=lagos-tech-hub
 * Public catalog & approved vendor storefronts.
 * PRIVACY: Never returns vendor bank account numbers or private settlement fields.
 */
export async function GET(req: NextRequest) {
  try {
    const category = req.nextUrl.searchParams.get("category")?.trim().toLowerCase();
    const vendorSlug = req.nextUrl.searchParams.get("vendorSlug")?.trim().toLowerCase();
    const search = req.nextUrl.searchParams.get("q")?.trim().toLowerCase();

    const adminClient = createAdminClient();

    // 1. Fetch approved public vendors
    let vendorsQuery = adminClient
      .from("flexsplit_vendors")
      .select("id, business_name, slug, category, tier, tagline, description, logo_url, address, branches, fee_pct, fee_payer, created_at")
      .eq("status", "approved")
      .order("tier", { ascending: true })
      .order("created_at", { ascending: false });

    if (vendorSlug) {
      vendorsQuery = vendorsQuery.eq("slug", vendorSlug);
    } else if (category && category !== "all") {
      vendorsQuery = vendorsQuery.eq("category", category);
    }

    const { data: vendors, error: vendorErr } = await vendorsQuery;

    if (vendorErr && (vendorErr.code === "42P01" || vendorErr.message?.includes("does not exist"))) {
      return NextResponse.json({
        success: true,
        tablesMissing: true,
        vendors: [],
        items: [],
      });
    }

    // 2. Fetch active catalog items belonging to approved vendors
    const approvedVendorIds = (vendors || []).map((v: any) => v.id);
    let items: any[] = [];

    if (approvedVendorIds.length > 0) {
      let itemsQuery = adminClient
        .from("flexsplit_catalog_items")
        .select(`
          id,
          vendor_id,
          slug,
          title,
          subtitle,
          description,
          category,
          item_type,
          image_url,
          price_naira,
          min_deposit_pct,
          max_installments,
          price_lock_days,
          hard_deadline_at,
          allow_solo,
          allow_group_split,
          max_group_size,
          stock_quantity,
          is_featured,
          created_at
        `)
        .eq("is_active", true)
        .in("vendor_id", approvedVendorIds)
        .order("is_featured", { ascending: false })
        .order("created_at", { ascending: false });

      if (category && category !== "all" && !vendorSlug) {
        itemsQuery = itemsQuery.eq("category", category);
      }

      const { data: rawItems } = await itemsQuery;
      const vendorMap = new Map((vendors || []).map((v: any) => [v.id, v]));

      items = (rawItems || [])
        .map((it: any) => {
          const v = vendorMap.get(it.vendor_id);
          return {
            ...it,
            vendor: v
              ? {
                  id: v.id,
                  business_name: v.business_name,
                  slug: v.slug,
                  tier: v.tier,
                  category: v.category,
                  fee_pct: Number(v.fee_pct),
                  fee_payer: v.fee_payer,
                  address: v.address,
                }
              : null,
          };
        })
        .filter((it: any) => {
          if (!search) return true;
          return (
            it.title.toLowerCase().includes(search) ||
            (it.subtitle || "").toLowerCase().includes(search) ||
            (it.vendor?.business_name || "").toLowerCase().includes(search)
          );
        });
    }

    return NextResponse.json({
      success: true,
      tablesMissing: false,
      vendors: vendors || [],
      items,
    });
  } catch (err: any) {
    console.error("GET /api/flexsplit/catalog error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load FlexSplit catalog." },
      { status: 500 }
    );
  }
}
