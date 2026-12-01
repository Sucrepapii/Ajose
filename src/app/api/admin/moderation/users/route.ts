import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { logModerationEvent } from "@/utils/chatModeration";

export const dynamic = "force-dynamic";

async function requireModerationAdmin() {
  const session = await getSuperAdminSession();
  if (!session.isAuthenticated || !session.user) {
    return { ok: false as const, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (session.role === "Event Partner") {
    return { ok: false as const, response: NextResponse.json({ error: "Forbidden." }, { status: 403 }) };
  }
  return { ok: true as const, session };
}

/**
 * GET /api/admin/moderation/users
 * Lists currently chat-muted users globally.
 */
export async function GET() {
  try {
    const auth = await requireModerationAdmin();
    if (!auth.ok) return auth.response;

    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from("users")
      .select("id, first_name, last_name, nickname, email, chat_muted_until, chat_mute_reason")
      .gt("chat_muted_until", new Date().toISOString())
      .order("chat_muted_until", { ascending: false });

    if (error && (error.message?.includes("column") || error.code === "42703")) {
      return NextResponse.json({ success: true, tablesMissing: true, mutedUsers: [] });
    }
    if (error) throw new Error(error.message);

    const mutedUsers = ((data || []) as any[]).map((u) => ({
      id: u.id,
      fullName: `${u.first_name || ""} ${u.last_name || ""}`.trim() || u.email,
      alias: u.nickname ? `@${u.nickname}` : "@Saver",
      email: u.email,
      chat_muted_until: u.chat_muted_until,
      chat_mute_reason: u.chat_mute_reason || "Muted by Admin",
    }));

    return NextResponse.json({ success: true, tablesMissing: false, mutedUsers });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch muted users." }, { status: 500 });
  }
}

/**
 * POST /api/admin/moderation/users
 * Mute (`hours > 0`) or Unmute (`hours === 0`) a user across all circle chats.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireModerationAdmin();
    if (!auth.ok) return auth.response;

    const body = await req.json().catch(() => ({}));
    const { userId, hours = 24, reason = "" } = body;

    if (!userId) {
      return NextResponse.json({ error: "userId is required." }, { status: 400 });
    }

    const numHours = Number(hours);
    const isUnmute = numHours <= 0;
    const mutedUntil = isUnmute
      ? null
      : numHours >= 87600
      ? new Date("2099-12-31T23:59:59.000Z").toISOString()
      : new Date(Date.now() + numHours * 60 * 60 * 1000).toISOString();

    const adminClient = createAdminClient();
    const { error } = await adminClient
      .from("users")
      .update({
        chat_muted_until: mutedUntil,
        chat_mute_reason: isUnmute ? null : (reason.trim() || "Muted by Àjọṣe Trust & Safety."),
      })
      .eq("id", userId);

    if (error) throw new Error(error.message);

    await logModerationEvent({
      actorId: auth.session.user!.id,
      targetUserId: userId,
      action: isUnmute ? "unmuted" : "muted",
      reason: isUnmute
        ? "Unmuted by Admin."
        : `${numHours >= 87600 ? "Permanent" : `${numHours}h`} mute: ${reason.trim() || "Safety violation"}`,
    });

    await adminClient
      .from("notifications")
      .insert({
        user_id: userId,
        title: isUnmute ? "🔊 Chat Access Restored" : "🔇 Chat Access Temporarily Muted",
        message: isUnmute
          ? "Your Àjọṣe Circle Chat access has been restored by Trust & Safety."
          : reason.trim() || "Your chat access has been temporarily muted by Trust & Safety.",
        type: isUnmute ? "success" : "warning",
      })
      .then(() => {}, () => {});

    return NextResponse.json({
      success: true,
      mutedUntil,
      message: isUnmute ? "User unmuted." : "User muted across all circle chats.",
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to update user mute." }, { status: 500 });
  }
}
