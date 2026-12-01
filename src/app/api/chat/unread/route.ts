import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * GET /api/chat/unread
 * Returns total and per-group unread message counts for the authenticated user.
 */
export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminClient = createAdminClient();

    const [{ data: mems }, { data: adminGroups }] = await Promise.all([
      adminClient
        .from("memberships")
        .select("group_id, groups(status)")
        .eq("user_id", user.id),
      adminClient
        .from("groups")
        .select("id, status")
        .eq("admin_id", user.id),
    ]);

    // Exclude completed circles — their chats are closed and never accumulate unread badges
    const groupIds = Array.from(
      new Set([
        ...(mems || [])
          .filter((m: any) => String(m.groups?.status || "").toLowerCase() !== "completed")
          .map((m: any) => m.group_id),
        ...(adminGroups || [])
          .filter((g: any) => String(g.status || "").toLowerCase() !== "completed")
          .map((g: any) => g.id),
      ])
    );

    if (groupIds.length === 0) {
      return NextResponse.json({ success: true, totalUnread: 0, byGroup: {} });
    }

    const { data: readRows, error: readErr } = await adminClient
      .from("group_message_reads")
      .select("group_id, last_read_at")
      .eq("user_id", user.id)
      .in("group_id", groupIds);

    if (readErr && (readErr.code === "42P01" || readErr.message?.includes("does not exist"))) {
      return NextResponse.json({ success: true, totalUnread: 0, byGroup: {} });
    }

    const readMap = new Map<string, string>(
      (readRows || []).map((r: any) => [r.group_id, r.last_read_at])
    );

    const byGroup: Record<string, number> = {};
    let totalUnread = 0;

    await Promise.all(
      groupIds.map(async (gid) => {
        const lastRead = readMap.get(gid);
        let q = adminClient
          .from("group_messages")
          .select("id", { count: "exact", head: true })
          .eq("group_id", gid)
          .is("deleted_at", null)
          .neq("sender_id", user.id);

        if (lastRead) {
          q = q.gt("created_at", lastRead);
        }

        const { count } = await q;
        const c = count || 0;
        byGroup[gid] = c;
        totalUnread += c;
      })
    );

    return NextResponse.json({ success: true, totalUnread, byGroup });
  } catch (err: any) {
    return NextResponse.json({ success: true, totalUnread: 0, byGroup: {} });
  }
}
