import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  verifyCircleChatAccess,
  extractMentionedAliases,
  checkChatRateLimit,
} from "@/utils/circleChat";
import { getPublicDisplayName, cleanAliasInput } from "@/utils/alias";
import {
  evaluateMessageModeration,
  logModerationEvent,
  maybeAutoMuteUser,
} from "@/utils/chatModeration";

export const dynamic = "force-dynamic";

/**
 * GET /api/groups/[id]/messages?before=<iso>&limit=50
 * Returns paginated Circle Group Chat messages + pinned announcement + alias-only member list.
 * PRIVACY GUARANTEE: Never selects or returns first_name, last_name, email, phone, or bank info.
 */
export async function GET(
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
    if (!access.allowed || !access.group) {
      return NextResponse.json(
        { error: "Access denied. You must be a member of this circle to view its chat." },
        { status: 403 }
      );
    }

    const before = req.nextUrl.searchParams.get("before");
    const limitParam = Number(req.nextUrl.searchParams.get("limit") || "50");
    const limit = Math.min(100, Math.max(10, Number.isFinite(limitParam) ? limitParam : 50));

    const adminClient = createAdminClient();

    // 1. Fetch paginated messages (newest first, then reverse for chronological display)
    let query = adminClient
      .from("group_messages")
      .select("id, group_id, sender_id, sender_alias, sender_role, message_type, body, reply_to_id, is_pinned, deleted_at, created_at")
      .eq("group_id", groupId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (before) {
      query = query.lt("created_at", before);
    }

    const { data: rawMessages, error: msgError } = await query;

    if (msgError) {
      if (msgError.code === "42P01" || msgError.message?.includes("does not exist")) {
        return NextResponse.json({
          success: true,
          tableMissing: true,
          messages: [],
          pinnedMessage: null,
          members: [],
          currentUserAlias: access.userAlias,
          isAdmin: access.isAdmin,
        });
      }
      throw new Error(msgError.message);
    }

    // 2. Fetch pinned message (if any), alias-only member directory, and current user's mute status
    const [{ data: pinnedRows }, { data: memberRows }, { data: selfMuteRow }] = await Promise.all([
      adminClient
        .from("group_messages")
        .select("id, group_id, sender_id, sender_alias, sender_role, message_type, body, is_pinned, created_at")
        .eq("group_id", groupId)
        .eq("is_pinned", true)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(1),
      adminClient
        .from("memberships")
        .select("user_id, role, payout_turn, chat_muted_until, users(id, nickname)")
        .eq("group_id", groupId),
      adminClient
        .from("users")
        .select("chat_muted_until, chat_mute_reason")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

    // Fallback if chat_muted_until column doesn't exist yet before migration is run
    let safeMemberRows = memberRows as any[] | null;
    if (!safeMemberRows) {
      const { data: legacyMembers } = await adminClient
        .from("memberships")
        .select("user_id, role, payout_turn, users(id, nickname)")
        .eq("group_id", groupId);
      safeMemberRows = legacyMembers as any[] | null;
    }

    // Build strictly alias-only member directory (ZERO real names, emails, or phones)
    const memberMap = new Map<
      string,
      { userId: string; alias: string; role: string; payoutTurn: number | null; circleMutedUntil: string | null }
    >();

    for (const m of (safeMemberRows || []) as any[]) {
      const u = m.users;
      const alias = getPublicDisplayName(u);
      memberMap.set(m.user_id, {
        userId: m.user_id,
        alias,
        role: m.user_id === access.group.admin_id || m.role === "admin" ? "admin" : "member",
        payoutTurn: m.payout_turn ?? null,
        circleMutedUntil: m.chat_muted_until || null,
      });
    }

    // Resolve active mute status for current user (platform mute OR circle mute)
    const nowMs = Date.now();
    const globalMutedUntil = (selfMuteRow as any)?.chat_muted_until || null;
    const circleMutedUntil = memberMap.get(user.id)?.circleMutedUntil || null;
    const isGlobalMuted = Boolean(globalMutedUntil && new Date(globalMutedUntil).getTime() > nowMs);
    const isCircleMuted = Boolean(circleMutedUntil && new Date(circleMutedUntil).getTime() > nowMs);

    const muteInfo = isGlobalMuted
      ? {
          isMuted: true,
          scope: "platform" as const,
          mutedUntil: globalMutedUntil,
          reason: (selfMuteRow as any)?.chat_mute_reason || "Muted by Àjọṣe Trust & Safety.",
        }
      : isCircleMuted
      ? {
          isMuted: true,
          scope: "circle" as const,
          mutedUntil: circleMutedUntil,
          reason: "Temporarily muted in this circle by the Circle Organizer.",
        }
      : { isMuted: false, scope: null, mutedUntil: null, reason: null };

    // Ensure group admin is also represented even if non-contributing
    if (access.group.admin_id && !memberMap.has(access.group.admin_id)) {
      const { data: adminUserRow } = await adminClient
        .from("users")
        .select("id, nickname")
        .eq("id", access.group.admin_id)
        .maybeSingle();
      memberMap.set(access.group.admin_id, {
        userId: access.group.admin_id,
        alias: getPublicDisplayName(adminUserRow, "@Organizer"),
        role: "admin",
        payoutTurn: null,
        circleMutedUntil: null,
      });
    }

    // Sanitize deleted messages so deleted body text is never exposed
    const messages = (rawMessages || [])
      .map((msg: any) => {
        const senderMeta = msg.sender_id ? memberMap.get(msg.sender_id) : null;
        return {
          id: msg.id,
          group_id: msg.group_id,
          sender_id: msg.sender_id,
          sender_alias: msg.sender_role === "system" ? "Àjọṣe" : (senderMeta?.alias || msg.sender_alias),
          sender_role: msg.sender_role,
          sender_turn: senderMeta?.payoutTurn ?? null,
          message_type: msg.message_type,
          body: msg.deleted_at ? "This message was deleted." : msg.body,
          reply_to_id: msg.reply_to_id,
          is_pinned: Boolean(msg.is_pinned && !msg.deleted_at),
          is_deleted: Boolean(msg.deleted_at),
          created_at: msg.created_at,
        };
      })
      .reverse();

    return NextResponse.json({
      success: true,
      messages,
      hasMore: (rawMessages || []).length === limit,
      pinnedMessage: pinnedRows?.[0] || null,
      members: Array.from(memberMap.values()),
      currentUserAlias: access.userAlias,
      isAdmin: access.isAdmin,
      isArchived: access.group.status === "completed",
      muteInfo,
    });
  } catch (err: any) {
    console.error("GET /api/groups/[id]/messages error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load circle messages." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/groups/[id]/messages
 * Sends a message into the Circle Group Chat using the caller's enforced @alias.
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
    if (!access.allowed || !access.group) {
      return NextResponse.json(
        { error: "Access denied. Only circle members can post in this chat." },
        { status: 403 }
      );
    }

    if (access.group.status === "completed") {
      return NextResponse.json(
        { error: "This circle cycle is complete and its chat has been archived (read-only)." },
        { status: 403 }
      );
    }

    // Rate limiting
    const rate = checkChatRateLimit(user.id);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `You're sending messages too quickly. Please wait ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const payload = await req.json().catch(() => ({}));
    const rawBody = typeof payload.body === "string" ? payload.body.trim() : "";
    const requestedType = payload.message_type === "announcement" ? "announcement" : "text";
    const replyToId = typeof payload.reply_to_id === "string" && payload.reply_to_id ? payload.reply_to_id : null;

    if (!rawBody) {
      return NextResponse.json({ error: "Message cannot be empty." }, { status: 400 });
    }
    if (rawBody.length > 1000) {
      return NextResponse.json({ error: "Message cannot exceed 1,000 characters." }, { status: 400 });
    }
    if (requestedType === "announcement" && !access.isAdmin) {
      return NextResponse.json(
        { error: "Only the Circle Organizer can post announcements." },
        { status: 403 }
      );
    }

    const adminClient = createAdminClient();

    // 1. Check Platform-Wide or Circle-Specific Chat Mute
    try {
      const [{ data: userMute }, { data: memMute }] = await Promise.all([
        adminClient
          .from("users")
          .select("chat_muted_until, chat_mute_reason")
          .eq("id", user.id)
          .maybeSingle(),
        adminClient
          .from("memberships")
          .select("chat_muted_until")
          .eq("group_id", groupId)
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

      const nowMs = Date.now();
      if (userMute?.chat_muted_until && new Date(userMute.chat_muted_until).getTime() > nowMs) {
        const untilText = new Date(userMute.chat_muted_until).toLocaleString();
        return NextResponse.json(
          {
            error: `Your chat access is temporarily muted until ${untilText}. ${userMute.chat_mute_reason || ""}`.trim(),
            muted: true,
            mutedUntil: userMute.chat_muted_until,
          },
          { status: 403 }
        );
      }

      if (memMute?.chat_muted_until && new Date(memMute.chat_muted_until).getTime() > nowMs) {
        const untilText = new Date(memMute.chat_muted_until).toLocaleString();
        return NextResponse.json(
          {
            error: `You have been temporarily muted in this circle by the Organizer until ${untilText}.`,
            muted: true,
            mutedUntil: memMute.chat_muted_until,
          },
          { status: 403 }
        );
      }
    } catch (_) {}

    // 2. Run Automated Word Filter & Fintech Anti-Scam / PII Moderation Engine
    const modResult = await evaluateMessageModeration(rawBody);

    if (modResult.decision === "block") {
      await logModerationEvent({
        groupId,
        targetUserId: user.id,
        action: "auto_blocked",
        matchedRule: modResult.matchedRule,
        sampleText: rawBody,
        reason: modResult.userMessage,
      });

      const autoMuted = await maybeAutoMuteUser(user.id, modResult.settings);

      return NextResponse.json(
        {
          error: autoMuted
            ? `${modResult.userMessage} Because of repeated violations, your chat has been temporarily muted.`
            : modResult.userMessage || "Your message violates Àjọṣe Community Safety guidelines.",
          moderationBlocked: true,
          autoMuted,
        },
        { status: 400 }
      );
    }

    const finalBody = modResult.decision === "mask" ? modResult.sanitizedBody : rawBody;

    // Validate reply_to_id belongs to the same group if provided
    if (replyToId) {
      const { data: replyRow } = await adminClient
        .from("group_messages")
        .select("id")
        .eq("id", replyToId)
        .eq("group_id", groupId)
        .maybeSingle();
      if (!replyRow) {
        return NextResponse.json({ error: "Reply target message not found in this circle." }, { status: 400 });
      }
    }

    const senderRole = access.isAdmin ? "admin" : "member";
    const senderAlias = access.userAlias;

    const { data: inserted, error: insertErr } = await adminClient
      .from("group_messages")
      .insert({
        group_id: groupId,
        sender_id: user.id,
        sender_alias: senderAlias,
        sender_role: senderRole,
        message_type: requestedType,
        body: finalBody,
        reply_to_id: replyToId,
      })
      .select("id, group_id, sender_id, sender_alias, sender_role, message_type, body, reply_to_id, is_pinned, deleted_at, created_at")
      .single();

    if (insertErr) {
      if (insertErr.code === "42P01" || insertErr.message?.includes("does not exist")) {
        return NextResponse.json(
          { error: "Circle chat database tables are not installed yet. Please run the chat migration SQL in Supabase." },
          { status: 503 }
        );
      }
      throw new Error(insertErr.message);
    }

    // Log mask or auto-flag moderation events for Admin Compliance visibility
    if (modResult.decision === "mask") {
      logModerationEvent({
        groupId,
        messageId: inserted.id,
        targetUserId: user.id,
        action: "auto_masked",
        matchedRule: modResult.matchedRule,
        sampleText: rawBody,
        reason: `Censored matched rule "${modResult.matchedRule}" with asterisks.`,
      }).catch(() => {});
    } else if (modResult.decision === "flag") {
      logModerationEvent({
        groupId,
        messageId: inserted.id,
        targetUserId: user.id,
        action: "auto_flagged",
        matchedRule: modResult.matchedRule,
        sampleText: rawBody,
        reason: `Auto-flagged for Admin review (matched: ${modResult.matchedRule}).`,
      }).catch(() => {});

      // Automatically surface in /admin/moderation Reported Messages Queue
      try {
        await adminClient.from("group_message_reports").upsert(
          {
            message_id: inserted.id,
            group_id: groupId,
            reporter_id: user.id,
            reason: `[Auto-Flagged by Safety Filter] Matched rule: "${modResult.matchedRule}" (${modResult.matchedCategory})`,
            status: "open",
          },
          { onConflict: "message_id,reporter_id" }
        );
      } catch (_) {}
    }

    // Mark sender's read cursor up to now
    await adminClient
      .from("group_message_reads")
      .upsert(
        {
          group_id: groupId,
          user_id: user.id,
          last_read_at: new Date().toISOString(),
        },
        { onConflict: "group_id,user_id" }
      )
      .then(() => {}, () => {});

    // Fan-out in-app & push notifications to ALL other circle members (strictly using sender's @alias — NEVER real name)
    const mentionedAliases = extractMentionedAliases(rawBody);
    const isAnnouncement = requestedType === "announcement";

    try {
      const { data: groupMembers } = await adminClient
        .from("memberships")
        .select("user_id, users(id, nickname)")
        .eq("group_id", groupId);

      // Include non-contributing organizer as well
      const recipientMap = new Map<string, { nickname: string }>();
      for (const m of (groupMembers || []) as any[]) {
        if (m.user_id && m.user_id !== user.id) {
          recipientMap.set(m.user_id, {
            nickname: cleanAliasInput(m.users?.nickname || "").toLowerCase(),
          });
        }
      }
      if (access.group.admin_id && access.group.admin_id !== user.id && !recipientMap.has(access.group.admin_id)) {
        const { data: adminRow } = await adminClient
          .from("users")
          .select("nickname")
          .eq("id", access.group.admin_id)
          .maybeSingle();
        recipientMap.set(access.group.admin_id, {
          nickname: cleanAliasInput(adminRow?.nickname || "").toLowerCase(),
        });
      }

      if (recipientMap.size > 0) {
        const preview = finalBody.length > 90 ? `${finalBody.slice(0, 87)}...` : finalBody;
        const groupChatTitle = `💬 ${access.group!.name}`;
        const threeMinsAgo = new Date(Date.now() - 3 * 60 * 1000).toISOString();

        // Check existing recent unread chat notifications for this circle to prevent bell spam
        const recipientIds = Array.from(recipientMap.keys());
        const { data: recentUnread } = await adminClient
          .from("notifications")
          .select("id, user_id")
          .in("user_id", recipientIds)
          .eq("title", groupChatTitle)
          .eq("is_read", false)
          .gte("created_at", threeMinsAgo);

        const recentNotifByUser = new Map<string, string>(
          (recentUnread || []).map((r: any) => [r.user_id, r.id])
        );

        const toInsert: Array<{
          user_id: string;
          title: string;
          message: string;
          type: string;
        }> = [];
        const toUpdate: Array<{ id: string; message: string }> = [];

        for (const [uid, meta] of recipientMap.entries()) {
          const isMentioned = Boolean(meta.nickname && mentionedAliases.includes(meta.nickname));

          if (isAnnouncement) {
            toInsert.push({
              user_id: uid,
              title: `📢 ${access.group!.name}: Organizer Announcement`,
              message: `${senderAlias}: ${preview}`,
              type: "warning",
            });
          } else if (isMentioned) {
            toInsert.push({
              user_id: uid,
              title: `💬 ${senderAlias} mentioned you in ${access.group!.name}`,
              message: `${senderAlias}: ${preview}`,
              type: "info",
            });
          } else {
            const existingId = recentNotifByUser.get(uid);
            if (existingId) {
              toUpdate.push({ id: existingId, message: `${senderAlias}: ${preview}` });
            } else {
              toInsert.push({
                user_id: uid,
                title: groupChatTitle,
                message: `${senderAlias}: ${preview}`,
                type: "info",
              });
            }
          }
        }

        if (toInsert.length > 0) {
          await adminClient.from("notifications").insert(toInsert);
        }
        if (toUpdate.length > 0) {
          await Promise.all(
            toUpdate.map((u) =>
              adminClient
                .from("notifications")
                .update({ message: u.message, created_at: new Date().toISOString() })
                .eq("id", u.id)
            )
          );
        }
      }
    } catch (notifErr) {
      console.warn("Chat notification fan-out skipped:", notifErr);
    }

    return NextResponse.json({
      success: true,
      message: {
        ...inserted,
        sender_turn: access.membership?.payout_turn ?? null,
        is_deleted: false,
      },
    });
  } catch (err: any) {
    console.error("POST /api/groups/[id]/messages error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to send message." },
      { status: 500 }
    );
  }
}
