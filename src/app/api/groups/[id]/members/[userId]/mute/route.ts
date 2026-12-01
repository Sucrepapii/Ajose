import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { verifyCircleChatAccess } from "@/utils/circleChat";
import { logModerationEvent } from "@/utils/chatModeration";

export const dynamic = "force-dynamic";

/**
 * POST /api/groups/[id]/members/[userId]/mute
 * Allows the Circle Organizer to temporarily mute (e.g., 24h) or unmute a disruptive
 * member inside their own circle's chat room.
 */
export async function POST(
  req: NextRequest,
  props: { params: Promise<{ id: string; userId: string }> }
) {
  try {
    const { id: groupId, userId: targetUserId } = await props.params;
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await verifyCircleChatAccess(groupId, user.id);
    if (!access.allowed || !access.isAdmin || !access.group) {
      return NextResponse.json(
        { error: "Only the Circle Organizer can mute or unmute circle members." },
        { status: 403 }
      );
    }

    if (targetUserId === user.id || targetUserId === access.group.admin_id) {
      return NextResponse.json(
        { error: "You cannot mute the Circle Organizer." },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const hours = Number(body.hours ?? 24);
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";

    const adminClient = createAdminClient();
    const isUnmute = hours <= 0;
    const clampedHours = Math.min(168, Math.max(1, hours)); // max 7 days for Organizer
    const mutedUntil = isUnmute
      ? null
      : new Date(Date.now() + clampedHours * 60 * 60 * 1000).toISOString();

    const { error: updateErr } = await adminClient
      .from("memberships")
      .update({ chat_muted_until: mutedUntil })
      .eq("group_id", groupId)
      .eq("user_id", targetUserId);

    if (updateErr) {
      if (updateErr.message?.includes("column") && updateErr.message?.includes("does not exist")) {
        return NextResponse.json(
          { error: "Run supabase/migrations/20261203_chat_moderation.sql in Supabase to enable member muting." },
          { status: 503 }
        );
      }
      throw new Error(updateErr.message);
    }

    await logModerationEvent({
      groupId,
      actorId: user.id,
      targetUserId,
      action: isUnmute ? "circle_unmuted" : "circle_muted",
      reason: isUnmute
        ? "Unmuted by Circle Organizer."
        : reason || `Muted for ${clampedHours}h by Circle Organizer.`,
    });

    await adminClient
      .from("notifications")
      .insert({
        user_id: targetUserId,
        title: isUnmute
          ? `🔊 Chat Unmuted in ${access.group.name}`
          : `🔇 Chat Muted (${clampedHours}h) in ${access.group.name}`,
        message: isUnmute
          ? `The Circle Organizer has restored your chat access in ${access.group.name}.`
          : `The Circle Organizer temporarily muted your chat messages in ${access.group.name} for ${clampedHours} hours.`,
        type: isUnmute ? "info" : "warning",
      })
      .then(() => {}, () => {});

    return NextResponse.json({
      success: true,
      mutedUntil,
      message: isUnmute
        ? "Member unmuted in this circle."
        : `Member muted in this circle for ${clampedHours} hours.`,
    });
  } catch (err: any) {
    console.error("Circle mute error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to update member mute status." },
      { status: 500 }
    );
  }
}
