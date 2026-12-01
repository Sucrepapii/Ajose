import { createAdminClient } from "@/utils/supabase/admin";
import { getPublicDisplayName } from "@/utils/alias";

export interface CircleAccessResult {
  allowed: boolean;
  isAdmin: boolean;
  isClosed: boolean;
  group: { id: string; name: string; admin_id: string; status?: string } | null;
  membership: { id: string; role: string; payout_turn: number | null; status: string } | null;
  userAlias: string;
}

/**
 * Verifies that `userId` belongs to `groupId` (either via memberships or groups.admin_id).
 * Always resolves strictly to the user's public @alias (never legal name).
 */
export async function verifyCircleChatAccess(
  groupId: string,
  userId: string
): Promise<CircleAccessResult> {
  const adminClient = createAdminClient();

  const [{ data: group }, { data: membership }, { data: userRow }] = await Promise.all([
    adminClient
      .from("groups")
      .select("id, name, admin_id, status")
      .eq("id", groupId)
      .maybeSingle(),
    adminClient
      .from("memberships")
      .select("id, role, payout_turn, status")
      .eq("group_id", groupId)
      .eq("user_id", userId)
      .maybeSingle(),
    adminClient
      .from("users")
      .select("id, nickname")
      .eq("id", userId)
      .maybeSingle(),
  ]);

  if (!group) {
    return {
      allowed: false,
      isAdmin: false,
      isClosed: false,
      group: null,
      membership: null,
      userAlias: getPublicDisplayName(userRow),
    };
  }

  const isAdmin = group.admin_id === userId || membership?.role === "admin";
  const allowed = Boolean(isAdmin || membership);
  const isClosed = String(group.status || "").toLowerCase() === "completed";

  return {
    allowed,
    isAdmin,
    isClosed,
    group,
    membership: membership || null,
    userAlias: getPublicDisplayName(userRow),
  };
}

/**
 * Posts an automated alias-safe system event message into a Circle's chat room.
 * Non-blocking: silently skips if the chat migration has not been executed yet.
 */
export async function postCircleSystemMessage(groupId: string, body: string): Promise<void> {
  if (!groupId || !body.trim()) return;
  try {
    const adminClient = createAdminClient();
    await adminClient.from("group_messages").insert({
      group_id: groupId,
      sender_id: null,
      sender_alias: "Àjọṣe",
      sender_role: "system",
      message_type: "system",
      body: body.trim().slice(0, 1000),
    });
  } catch (err) {
    console.warn("[CircleChat] System message skipped:", err);
  }
}

/**
 * Extracts unique lowercased @alias handles mentioned inside a chat message.
 */
export function extractMentionedAliases(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9_]{3,20})/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}

// Lightweight per-user sliding window rate limiter (20 messages / 60s)
const userMessageTimestamps = new Map<string, number[]>();
const CHAT_RATE_LIMIT_MAX = 20;
const CHAT_RATE_LIMIT_WINDOW_MS = 60_000;

export function checkChatRateLimit(userId: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const recent = (userMessageTimestamps.get(userId) || []).filter(
    (ts) => now - ts < CHAT_RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= CHAT_RATE_LIMIT_MAX) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((CHAT_RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000));
    userMessageTimestamps.set(userId, recent);
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  userMessageTimestamps.set(userId, recent);
  return { allowed: true, retryAfterSec: 0 };
}
