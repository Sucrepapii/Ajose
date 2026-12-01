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
    return { ok: false as const, response: NextResponse.json({ error: "Forbidden for Event Partner role." }, { status: 403 }) };
  }
  return { ok: true as const, session };
}

/**
 * GET /api/admin/moderation/reports
 * Returns reported & auto-flagged chat messages with verified offender/reporter identity
 * (Super Admin / Compliance only), plus recent moderation audit logs and KPI metrics.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireModerationAdmin();
    if (!auth.ok) return auth.response;

    const statusFilter = req.nextUrl.searchParams.get("status") || "open";
    const adminClient = createAdminClient();

    let reportsQuery = adminClient
      .from("group_message_reports")
      .select(`
        id,
        message_id,
        group_id,
        reporter_id,
        reason,
        status,
        created_at,
        groups ( id, name ),
        group_messages (
          id,
          sender_id,
          sender_alias,
          body,
          deleted_at,
          created_at
        )
      `)
      .order("created_at", { ascending: false })
      .limit(100);

    if (statusFilter !== "all") {
      reportsQuery = reportsQuery.eq("status", statusFilter);
    }

    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [
      { data: reports, error: reportsErr },
      { count: openReportsCount },
      { count: activeWordsCount },
      { count: autoBlocked24h },
      { data: recentLogs },
    ] = await Promise.all([
      reportsQuery,
      adminClient
        .from("group_message_reports")
        .select("id", { count: "exact", head: true })
        .eq("status", "open"),
      adminClient
        .from("chat_blocked_words")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
      adminClient
        .from("chat_moderation_logs")
        .select("id", { count: "exact", head: true })
        .eq("action", "auto_blocked")
        .gte("created_at", twentyFourHoursAgo),
      adminClient
        .from("chat_moderation_logs")
        .select("id, group_id, message_id, actor_id, target_user_id, action, matched_rule, sample_text, reason, created_at")
        .order("created_at", { ascending: false })
        .limit(40),
    ]);

    if (reportsErr && (reportsErr.code === "42P01" || reportsErr.message?.includes("does not exist"))) {
      return NextResponse.json({
        success: true,
        tablesMissing: true,
        reports: [],
        logs: [],
        stats: { openReports: 0, activeWords: 0, autoBlocked24h: 0, mutedUsers: 0 },
      });
    }

    // Collect user IDs to resolve verified legal identity + alias for Compliance review
    const userIds = new Set<string>();
    for (const r of (reports || []) as any[]) {
      if (r.reporter_id) userIds.add(r.reporter_id);
      if (r.group_messages?.sender_id) userIds.add(r.group_messages.sender_id);
    }
    for (const l of (recentLogs || []) as any[]) {
      if (l.target_user_id) userIds.add(l.target_user_id);
      if (l.actor_id) userIds.add(l.actor_id);
    }

    const userMap = new Map<string, any>();
    if (userIds.size > 0) {
      const { data: users } = await adminClient
        .from("users")
        .select("id, first_name, last_name, nickname, email, chat_muted_until")
        .in("id", Array.from(userIds));
      for (const u of (users || []) as any[]) {
        userMap.set(u.id, u);
      }
    }

    const { count: mutedUsersCount } = await adminClient
      .from("users")
      .select("id", { count: "exact", head: true })
      .gt("chat_muted_until", new Date().toISOString());

    const enrichedReports = ((reports || []) as any[]).map((r) => {
      const sender = r.group_messages?.sender_id ? userMap.get(r.group_messages.sender_id) : null;
      const reporter = r.reporter_id ? userMap.get(r.reporter_id) : null;
      return {
        id: r.id,
        message_id: r.message_id,
        group_id: r.group_id,
        group_name: r.groups?.name || "Ajo Circle",
        reason: r.reason,
        status: r.status,
        created_at: r.created_at,
        message: r.group_messages
          ? {
              id: r.group_messages.id,
              body: r.group_messages.body,
              is_deleted: Boolean(r.group_messages.deleted_at),
              sender_alias: r.group_messages.sender_alias,
              created_at: r.group_messages.created_at,
            }
          : null,
        offender: sender
          ? {
              id: sender.id,
              alias: sender.nickname ? `@${sender.nickname}` : r.group_messages?.sender_alias || "@Saver",
              fullName: `${sender.first_name || ""} ${sender.last_name || ""}`.trim() || sender.email,
              email: sender.email,
              chat_muted_until: sender.chat_muted_until || null,
            }
          : null,
        reporter: reporter
          ? {
              id: reporter.id,
              alias: reporter.nickname ? `@${reporter.nickname}` : "@Saver",
              fullName: `${reporter.first_name || ""} ${reporter.last_name || ""}`.trim() || reporter.email,
            }
          : null,
      };
    });

    const enrichedLogs = ((recentLogs || []) as any[]).map((l) => {
      const target = l.target_user_id ? userMap.get(l.target_user_id) : null;
      return {
        ...l,
        targetName: target
          ? `${target.first_name || ""} ${target.last_name || ""}`.trim() || target.email
          : null,
        targetAlias: target?.nickname ? `@${target.nickname}` : null,
      };
    });

    return NextResponse.json({
      success: true,
      tablesMissing: false,
      reports: enrichedReports,
      logs: enrichedLogs,
      stats: {
        openReports: openReportsCount || 0,
        activeWords: activeWordsCount || 0,
        autoBlocked24h: autoBlocked24h || 0,
        mutedUsers: mutedUsersCount || 0,
      },
    });
  } catch (err: any) {
    console.error("GET /api/admin/moderation/reports error:", err);
    return NextResponse.json({ error: err.message || "Failed to load moderation queue." }, { status: 500 });
  }
}

/**
 * PATCH /api/admin/moderation/reports
 * Executes a moderation action on a report:
 *  - "delete_message": soft-deletes the message & marks report reviewed
 *  - "delete_and_mute": soft-deletes message, mutes offender for `muteHours`, marks reviewed
 *  - "dismiss": dismisses report without deleting message
 *  - "mark_reviewed": marks report reviewed
 */
export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireModerationAdmin();
    if (!auth.ok) return auth.response;

    const body = await req.json().catch(() => ({}));
    const { reportId, action, muteHours = 24, note = "" } = body;

    if (!reportId || !action) {
      return NextResponse.json({ error: "reportId and action are required." }, { status: 400 });
    }

    const adminClient = createAdminClient();
    const { data: report } = await adminClient
      .from("group_message_reports")
      .select("id, message_id, group_id, group_messages(id, sender_id, body)")
      .eq("id", reportId)
      .maybeSingle();

    if (!report) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const msgObj: any = (report as any).group_messages;
    const offenderId: string | null = msgObj?.sender_id || null;

    if (action === "delete_message" || action === "delete_and_mute") {
      if (report.message_id) {
        await adminClient
          .from("group_messages")
          .update({ deleted_at: new Date().toISOString(), is_pinned: false })
          .eq("id", report.message_id);
      }

      await logModerationEvent({
        groupId: report.group_id,
        messageId: report.message_id,
        actorId: auth.session.user!.id,
        targetUserId: offenderId,
        action: "admin_deleted",
        sampleText: msgObj?.body || null,
        reason: note || "Deleted by Admin from Moderation Queue.",
      });
    }

    if (action === "delete_and_mute" && offenderId) {
      const hours = Number(muteHours) || 24;
      const mutedUntil =
        hours >= 87600
          ? new Date("2099-12-31T23:59:59.000Z").toISOString()
          : new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
      const muteReason = note || "Chat access suspended due to a community safety violation.";

      await adminClient
        .from("users")
        .update({ chat_muted_until: mutedUntil, chat_mute_reason: muteReason })
        .eq("id", offenderId);

      await logModerationEvent({
        groupId: report.group_id,
        messageId: report.message_id,
        actorId: auth.session.user!.id,
        targetUserId: offenderId,
        action: "muted",
        reason: `${hours >= 87600 ? "Permanent" : `${hours}h`} mute: ${muteReason}`,
      });

      await adminClient
        .from("notifications")
        .insert({
          user_id: offenderId,
          title: "⚠️ Chat Access Muted by Trust & Safety",
          message: muteReason,
          type: "warning",
        })
        .then(() => {}, () => {});
    }

    const nextStatus = action === "dismiss" ? "dismissed" : "reviewed";
    await adminClient
      .from("group_message_reports")
      .update({ status: nextStatus })
      .eq("id", reportId);

    if (action === "dismiss") {
      await logModerationEvent({
        groupId: report.group_id,
        messageId: report.message_id,
        actorId: auth.session.user!.id,
        targetUserId: offenderId,
        action: "report_dismissed",
        reason: note || "Dismissed after review.",
      });
    }

    return NextResponse.json({
      success: true,
      status: nextStatus,
      message:
        action === "delete_and_mute"
          ? "Message deleted and offender muted."
          : action === "delete_message"
          ? "Message deleted and report marked reviewed."
          : action === "dismiss"
          ? "Report dismissed."
          : "Report marked reviewed.",
    });
  } catch (err: any) {
    console.error("PATCH /api/admin/moderation/reports error:", err);
    return NextResponse.json({ error: err.message || "Moderation action failed." }, { status: 500 });
  }
}
