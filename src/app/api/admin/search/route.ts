import { NextRequest, NextResponse } from "next/server";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { createAdminClient } from "@/utils/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/search?q=...
 * Global Ctrl+K Omnisearch across Users (@alias, name, email, phone, NUBAN),
 * Circles (name, ID), and Transactions (ID prefix / amount).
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

    const rawQ = req.nextUrl.searchParams.get("q")?.trim() || "";
    if (rawQ.length < 2) {
      return NextResponse.json({ success: true, users: [], groups: [], transactions: [] });
    }

    // Sanitize for safe PostgREST ilike pattern
    const safeQ = rawQ.replace(/[,%()'"]/g, "").replace(/^@/, "").trim();
    if (!safeQ) {
      return NextResponse.json({ success: true, users: [], groups: [], transactions: [] });
    }

    const supabase = createAdminClient();
    const numericQ = Number(safeQ.replace(/[^0-9]/g, ""));

    const [usersRes, groupsRes, txsRes] = await Promise.all([
      supabase
        .from("users")
        .select("id, first_name, last_name, nickname, email, phone, bank_name, account_number, bvn_verified, credit_score, status")
        .or(
          `first_name.ilike.%${safeQ}%,last_name.ilike.%${safeQ}%,nickname.ilike.%${safeQ}%,email.ilike.%${safeQ}%,phone.ilike.%${safeQ}%,account_number.ilike.%${safeQ}%`
        )
        .limit(8),
      supabase
        .from("groups")
        .select("id, name, status, contribution_amount, max_members, frequency")
        .ilike("name", `%${safeQ}%`)
        .limit(6),
      numericQ >= 100
        ? supabase
            .from("transactions")
            .select(`
              id, amount, type, status, cycle_turn, created_at,
              memberships ( user_id, groups ( name ), users ( first_name, last_name, nickname ) )
            `)
            .eq("amount", numericQ)
            .order("created_at", { ascending: false })
            .limit(6)
        : Promise.resolve({ data: [] }),
    ]);

    const users = (usersRes.data || []).map((u: any) => ({
      id: u.id,
      name: `${u.first_name || ""} ${u.last_name || ""}`.trim() || u.email,
      alias: u.nickname ? (u.nickname.startsWith("@") ? u.nickname : `@${u.nickname}`) : null,
      email: u.email,
      phone: u.phone,
      bankName: u.bank_name,
      accountNumber: u.account_number,
      bvnVerified: Boolean(u.bvn_verified),
      creditScore: u.credit_score ?? 60,
      status: u.status || "active",
    }));

    const groups = (groupsRes.data || []).map((g: any) => ({
      id: g.id,
      name: g.name,
      status: g.status,
      contributionAmount: Number(g.contribution_amount || 0),
      maxMembers: g.max_members || 1,
      frequency: g.frequency,
    }));

    const transactions = ((txsRes as any)?.data || []).map((t: any) => ({
      id: t.id,
      reference: `TX-${String(t.id).slice(0, 8).toUpperCase()}`,
      userId: t.memberships?.user_id || null,
      amount: Number(t.amount || 0),
      type: t.type,
      status: t.status,
      cycleTurn: t.cycle_turn,
      groupName: t.memberships?.groups?.name || "Circle",
      memberLabel: t.memberships?.users?.nickname || t.memberships?.users?.first_name || "Member",
      createdAt: t.created_at,
    }));

    return NextResponse.json({
      success: true,
      users,
      groups,
      transactions,
    });
  } catch (err: any) {
    console.error("GET /api/admin/search error:", err);
    return NextResponse.json({ error: err.message || "Search failed." }, { status: 500 });
  }
}
