import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";

export const dynamic = "force-dynamic";

export interface ChatRoomSummary {
  id: string;
  name: string;
  status: string;
  frequency: string;
  memberCount: number;
  isAdmin: boolean;
  unreadCount: number;
  lastMessage: {
    id: string;
    sender_alias: string;
    sender_role: string;
    message_type: string;
    body: string;
    created_at: string;
  } | null;
  createdAt: string;
}

/**
 * GET /api/chat/rooms
 * Returns all circles the authenticated user belongs to (as member or organizer),
 * enriched with last message preview (alias-only) and unread count — sorted
 * WhatsApp-style by most recent message activity.
 */
export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminClient = createAdminClient();

    // 1. Fetch all circles where user is a member or admin
    const [{ data: memRows }, { data: adminGroupRows }] = await Promise.all([
      adminClient
        .from("memberships")
        .select("group_id, role, groups(id, name, status, frequency, max_members, admin_id, created_at)")
        .eq("user_id", user.id),
      adminClient
        .from("groups")
        .select("id, name, status, frequency, max_members, admin_id, created_at")
        .eq("admin_id", user.id),
    ]);

    const groupMap = new Map<string, { group: any; isAdmin: boolean }>();

    // Filter out completed circles from active chats (closed on completion to avoid congestion)
    for (const row of (memRows || []) as any[]) {
      if (row.groups?.id && String(row.groups.status || "").toLowerCase() !== "completed") {
        const isAdmin = row.role === "admin" || row.groups.admin_id === user.id;
        groupMap.set(row.groups.id, { group: row.groups, isAdmin });
      }
    }
    for (const g of (adminGroupRows || []) as any[]) {
      if (g?.id && String(g.status || "").toLowerCase() !== "completed") {
        groupMap.set(g.id, { group: g, isAdmin: true });
      }
    }

    const groupIds = Array.from(groupMap.keys());
    if (groupIds.length === 0) {
      return NextResponse.json({
        success: true,
        rooms: [],
        totalUnread: 0,
        tableMissing: false,
      });
    }

    // 2. Fetch read cursors for this user across all their circles
    const { data: readRows, error: readErr } = await adminClient
      .from("group_message_reads")
      .select("group_id, last_read_at")
      .eq("user_id", user.id)
      .in("group_id", groupIds);

    const tableMissing = Boolean(
      readErr && (readErr.code === "42P01" || readErr.message?.includes("does not exist"))
    );

    const readMap = new Map<string, string>(
      (readRows || []).map((r: any) => [r.group_id, r.last_read_at])
    );

    // 3. Per-circle member count, latest message, and unread count
    const rooms: ChatRoomSummary[] = await Promise.all(
      groupIds.map(async (gid) => {
        const entry = groupMap.get(gid)!;
        const g = entry.group;

        const { count: memberCount } = await adminClient
          .from("memberships")
          .select("id", { count: "exact", head: true })
          .eq("group_id", gid);

        if (tableMissing) {
          return {
            id: g.id,
            name: g.name || "Ajo Circle",
            status: g.status || "pending",
            frequency: g.frequency || "monthly",
            memberCount: memberCount || 0,
            isAdmin: entry.isAdmin,
            unreadCount: 0,
            lastMessage: null,
            createdAt: g.created_at || new Date().toISOString(),
          };
        }

        const lastRead = readMap.get(gid);

        let unreadQuery = adminClient
          .from("group_messages")
          .select("id", { count: "exact", head: true })
          .eq("group_id", gid)
          .is("deleted_at", null)
          .neq("sender_id", user.id);

        if (lastRead) {
          unreadQuery = unreadQuery.gt("created_at", lastRead);
        }

        const [{ data: lastMsgRows }, { count: unreadCount }] = await Promise.all([
          adminClient
            .from("group_messages")
            .select("id, sender_alias, sender_role, message_type, body, deleted_at, created_at")
            .eq("group_id", gid)
            .order("created_at", { ascending: false })
            .limit(1),
          unreadQuery,
        ]);

        const rawLast = lastMsgRows?.[0];
        const lastMessage = rawLast
          ? {
              id: rawLast.id,
              sender_alias: rawLast.sender_role === "system" ? "Àjọṣe" : rawLast.sender_alias,
              sender_role: rawLast.sender_role,
              message_type: rawLast.message_type,
              body: rawLast.deleted_at ? "This message was deleted." : rawLast.body,
              created_at: rawLast.created_at,
            }
          : null;

        return {
          id: g.id,
          name: g.name || "Ajo Circle",
          status: g.status || "pending",
          frequency: g.frequency || "monthly",
          memberCount: memberCount || 0,
          isAdmin: entry.isAdmin,
          unreadCount: unreadCount || 0,
          lastMessage,
          createdAt: g.created_at || new Date().toISOString(),
        };
      })
    );

    // Sort WhatsApp-style: most recent message first, then newest circle
    rooms.sort((a, b) => {
      const timeA = new Date(a.lastMessage?.created_at || a.createdAt).getTime();
      const timeB = new Date(b.lastMessage?.created_at || b.createdAt).getTime();
      return timeB - timeA;
    });

    const totalUnread = rooms.reduce((sum, r) => sum + r.unreadCount, 0);

    return NextResponse.json({
      success: true,
      rooms,
      totalUnread,
      tableMissing,
    });
  } catch (err: any) {
    console.error("GET /api/chat/rooms error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load circle chats." },
      { status: 500 }
    );
  }
}
