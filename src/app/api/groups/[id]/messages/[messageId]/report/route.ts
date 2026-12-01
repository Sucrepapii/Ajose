import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { verifyCircleChatAccess } from "@/utils/circleChat";

export const dynamic = "force-dynamic";

/**
 * POST /api/groups/[id]/messages/[messageId]/report
 * Submits an abuse / harassment / doxxing report on a chat message for Super Admin review.
 */
export async function POST(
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
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (!reason || reason.length > 500) {
      return NextResponse.json(
        { error: "Please provide a brief reason for your report (max 500 characters)." },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();
    const { data: msg } = await adminClient
      .from("group_messages")
      .select("id")
      .eq("id", messageId)
      .eq("group_id", groupId)
      .maybeSingle();

    if (!msg) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }

    const { error: insertErr } = await adminClient
      .from("group_message_reports")
      .upsert(
        {
          message_id: messageId,
          group_id: groupId,
          reporter_id: user.id,
          reason,
          status: "open",
        },
        { onConflict: "message_id,reporter_id" }
      );

    if (insertErr) throw new Error(insertErr.message);

    return NextResponse.json({
      success: true,
      message: "Message reported to Àjọṣe Trust & Safety. Thank you for keeping your circle safe.",
    });
  } catch (err: any) {
    console.error("Report chat message error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to report message." },
      { status: 500 }
    );
  }
}
