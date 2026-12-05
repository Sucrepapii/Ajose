import { NextRequest, NextResponse } from "next/server";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { createAdminClient } from "@/utils/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/audit
 * Reads the immutable admin_audit_logs ledger.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getSuperAdminSession();
    if (!session.isAuthenticated) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role === "Event Partner") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const filterType = req.nextUrl.searchParams.get("targetType")?.trim();
    const supabase = createAdminClient();

    let query = supabase
      .from("admin_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(150);

    if (filterType && filterType !== "all") {
      query = query.eq("target_type", filterType);
    }

    const { data, error } = await query;

    if (error) {
      const msg = (error.message || "").toLowerCase();
      const isMissingTable =
        error.code === "42P01" ||
        error.code === "PGRST205" ||
        error.code === "PGRST204" ||
        msg.includes("does not exist") ||
        msg.includes("schema cache") ||
        msg.includes("could not find the table");

      if (isMissingTable) {
        return NextResponse.json({ success: true, tablesMissing: true, logs: [] });
      }
      throw new Error(error.message);
    }

    return NextResponse.json({
      success: true,
      tablesMissing: false,
      logs: data || [],
    });
  } catch (err: any) {
    console.error("GET /api/admin/audit error:", err);
    return NextResponse.json({ error: err.message || "Failed to load audit logs." }, { status: 500 });
  }
}
