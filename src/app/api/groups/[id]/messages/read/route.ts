import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { verifyCircleChatAccess } from "@/utils/circleChat";

export const dynamic = "force-dynamic";

/**
 * POST /api/groups/[id]/messages/read
 * Marks the circle's chat as read up to the current timestamp for the authenticated user.
 */
export async function POST(
  req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id: groupId } = await props.params;
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await verifyCircleChatAccess(groupId, user.id);
    if (!access.allowed) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    const adminClient = createAdminClient();
    const nowIso = new Date().toISOString();
    const { error } = await adminClient
      .from("group_message_reads")
      .upsert(
        { group_id: groupId, user_id: user.id, last_read_at: nowIso },
        { onConflict: "group_id,user_id" }
      );

    if (error && error.code !== "42P01") {
      throw new Error(error.message);
    }

    return NextResponse.json({ success: true, last_read_at: nowIso });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to mark messages read." },
      { status: 500 }
    );
  }
}
