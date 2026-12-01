import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { verifyCircleChatAccess } from "@/utils/circleChat";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/groups/[id]/messages/[messageId]
 * Actions:
 *  - "delete": soft-deletes message (allowed for original sender or Circle Admin)
 *  - "pin" / "unpin": pins or unpins a message (Circle Admin only)
 */
export async function PATCH(
  req: NextRequest,
  props: { params: Promise<{ id: string; messageId: string }> }
) {
  try {
    const { id: groupId, messageId } = await props.params;
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await verifyCircleChatAccess(groupId, user.id);
    if (!access.allowed) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    const adminClient = createAdminClient();
    const { data: existing } = await adminClient
      .from("group_messages")
      .select("id, group_id, sender_id, deleted_at")
      .eq("id", messageId)
      .eq("group_id", groupId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }

    if (action === "delete") {
      if (existing.sender_id !== user.id && !access.isAdmin) {
        return NextResponse.json(
          { error: "You can only delete your own messages." },
          { status: 403 }
        );
      }

      const { error: delErr } = await adminClient
        .from("group_messages")
        .update({ deleted_at: new Date().toISOString(), is_pinned: false })
        .eq("id", messageId);

      if (delErr) throw new Error(delErr.message);

      return NextResponse.json({ success: true, action: "deleted" });
    }

    if (action === "pin" || action === "unpin") {
      if (!access.isAdmin) {
        return NextResponse.json(
          { error: "Only the Circle Organizer can pin or unpin messages." },
          { status: 403 }
        );
      }
      if (existing.deleted_at) {
        return NextResponse.json(
          { error: "Cannot pin a deleted message." },
          { status: 400 }
        );
      }

      if (action === "pin") {
        // Unpin any currently pinned message in this circle first
        await adminClient
          .from("group_messages")
          .update({ is_pinned: false })
          .eq("group_id", groupId)
          .eq("is_pinned", true);
      }

      const { error: pinErr } = await adminClient
        .from("group_messages")
        .update({ is_pinned: action === "pin" })
        .eq("id", messageId);

      if (pinErr) throw new Error(pinErr.message);

      return NextResponse.json({ success: true, action: action === "pin" ? "pinned" : "unpinned" });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err: any) {
    console.error("PATCH /api/groups/[id]/messages/[messageId] error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to update message." },
      { status: 500 }
    );
  }
}
