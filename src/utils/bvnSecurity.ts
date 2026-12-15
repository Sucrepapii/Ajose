import crypto from "crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { sendEmail } from "@/utils/resend";
import { getMonoGuardConfig } from "@/utils/monoGuard";

export const MAX_BVN_FAILED_ATTEMPTS = 2;
export const MAX_DISTINCT_BVNS_PER_USER_DAY = 2;
export const MAX_DISTINCT_BVNS_PER_IP_DAY = 2;
const BVN_HASH_CATEGORY = "bvn_hash_registry";
const SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes (matches Mono iGree session TTL)

interface BvnSessionBinding {
  userId: string;
  bvnHash: string;
  createdAt: number;
}

interface IpBvnRecord {
  dateKey: string;
  hashes: Set<string>;
}

const sessionBindings = new Map<string, BvnSessionBinding>();
const ipDistinctBvns = new Map<string, IpBvnRecord>();

if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [sid, rec] of sessionBindings.entries()) {
      if (now - rec.createdAt > SESSION_TTL_MS) {
        sessionBindings.delete(sid);
      }
    }
    const today = getUtcDateKey();
    for (const [ip, rec] of ipDistinctBvns.entries()) {
      if (rec.dateKey !== today) {
        ipDistinctBvns.delete(ip);
      }
    }
  }, 180_000).unref?.();
}

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getBvnHashSecret(): string {
  return (
    process.env.BVN_HASH_SALT ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CRON_SECRET ||
    "ajose-bvn-hmac-fallback-v1"
  );
}

/**
 * Computes an irreversible salted HMAC-SHA256 hash of an 11-digit BVN.
 * Àjọṣe NEVER persists raw BVN digits.
 */
export function hashBvn(bvn: string): string {
  const clean = String(bvn || "").replace(/\D/g, "");
  return crypto
    .createHmac("sha256", getBvnHashSecret())
    .update(`bvn:${clean}`)
    .digest("hex");
}

function normalizeNameToken(val: string): string {
  return String(val || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .trim();
}

/**
 * Strict full-name matcher against Mono BVN payload.
 * Requires BOTH first name AND last name to match when provided (blocks single-token guessing).
 * NEVER exposes Mono's returned name back to the caller.
 */
export function verifyStrictBvnNameMatch(
  bvnRecord: Record<string, any> | null | undefined,
  firstName?: string | null,
  lastName?: string | null
): { matched: boolean; resolvedFirstName: string; resolvedLastName: string } {
  const recFirst = String(bvnRecord?.first_name || bvnRecord?.firstName || "").trim();
  const recLast = String(bvnRecord?.last_name || bvnRecord?.lastName || "").trim();
  const recMiddle = String(bvnRecord?.middle_name || bvnRecord?.middleName || "").trim();
  const recFull = String(bvnRecord?.full_name || bvnRecord?.name || "").trim();

  const returnedTokens = `${recFirst} ${recMiddle} ${recLast} ${recFull}`
    .split(/\s+/)
    .map(normalizeNameToken)
    .filter((t) => t.length >= 2);

  const pFirst = normalizeNameToken(firstName || "");
  const pLast = normalizeNameToken(lastName || "");

  // If user has no registered name yet (e.g., blank OAuth profile), allow OTP-verified BVN to populate it
  if (!pFirst && !pLast) {
    return { matched: true, resolvedFirstName: recFirst, resolvedLastName: recLast };
  }

  if (returnedTokens.length === 0) {
    return { matched: false, resolvedFirstName: "", resolvedLastName: "" };
  }

  const matchesToken = (target: string) =>
    returnedTokens.some(
      (r) =>
        r === target ||
        (target.length >= 3 && r.length >= 3 && (r.startsWith(target) || target.startsWith(r)))
    );

  const firstOk = !pFirst || matchesToken(pFirst);
  const lastOk = !pLast || matchesToken(pLast);

  return {
    matched: Boolean(firstOk && lastOk),
    resolvedFirstName: recFirst || String(firstName || "").trim(),
    resolvedLastName: recLast || String(lastName || "").trim(),
  };
}

/**
 * Checks whether this user is locked out (2 failed attempts) OR has exceeded
 * distinct BVN probes today (per user and per IP).
 */
export function checkBvnAttemptGuards(opts: {
  user: any;
  bvnHash: string;
  ip: string;
}): { allowed: boolean; errorResponse?: NextResponse } {
  const { user, bvnHash, ip } = opts;
  const meta = user?.user_metadata || {};

  // 1. Permanent 2-strike lockout until admin unlock
  const failedAttempts = Number(meta.bvn_failed_attempts || 0);
  if (meta.bvn_locked_at || failedAttempts >= MAX_BVN_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      errorResponse: NextResponse.json(
        {
          error:
            "BVN verification has been locked on this account after 2 failed attempts for security. Please contact Àjọṣe Support to unlock.",
          code: "BVN_ACCOUNT_LOCKED",
          locked: true,
        },
        { status: 423 }
      ),
    };
  }

  // 2. Per-user distinct BVN cap per UTC day (max 2 distinct BVNs/day)
  const today = getUtcDateKey();
  const prevDate = String(meta.bvn_attempts_date || "");
  const prevHashes: string[] =
    prevDate === today && Array.isArray(meta.bvn_distinct_hashes_today)
      ? meta.bvn_distinct_hashes_today.map(String)
      : [];

  if (!prevHashes.includes(bvnHash) && prevHashes.length >= MAX_DISTINCT_BVNS_PER_USER_DAY) {
    return {
      allowed: false,
      errorResponse: NextResponse.json(
        {
          error:
            "You have reached the maximum number of distinct BVN verification attempts allowed today. Please use your own BVN or contact support.",
          code: "BVN_DISTINCT_LIMIT_EXCEEDED",
        },
        { status: 429 }
      ),
    };
  }

  // 3. Per-IP distinct BVN cap per UTC day (max 2 distinct BVNs/IP/day)
  let ipRec = ipDistinctBvns.get(ip);
  if (!ipRec || ipRec.dateKey !== today) {
    ipRec = { dateKey: today, hashes: new Set<string>() };
    ipDistinctBvns.set(ip, ipRec);
  }
  if (!ipRec.hashes.has(bvnHash) && ipRec.hashes.size >= MAX_DISTINCT_BVNS_PER_IP_DAY) {
    return {
      allowed: false,
      errorResponse: NextResponse.json(
        {
          error:
            "Too many different BVN verification attempts from this network today. Please try again tomorrow or contact support.",
          code: "BVN_IP_DISTINCT_LIMIT_EXCEEDED",
        },
        { status: 429 }
      ),
    };
  }

  return { allowed: true };
}

/**
 * Tracks a distinct BVN hash attempt for this user (persisted in user_metadata) and IP.
 */
export async function recordDistinctBvnProbe(opts: {
  user: any;
  bvnHash: string;
  ip: string;
}): Promise<void> {
  const { user, bvnHash, ip } = opts;
  const today = getUtcDateKey();

  let ipRec = ipDistinctBvns.get(ip);
  if (!ipRec || ipRec.dateKey !== today) {
    ipRec = { dateKey: today, hashes: new Set<string>() };
    ipDistinctBvns.set(ip, ipRec);
  }
  ipRec.hashes.add(bvnHash);

  try {
    const meta = user?.user_metadata || {};
    const prevDate = String(meta.bvn_attempts_date || "");
    const prevHashes: string[] =
      prevDate === today && Array.isArray(meta.bvn_distinct_hashes_today)
        ? meta.bvn_distinct_hashes_today.map(String)
        : [];

    if (!prevHashes.includes(bvnHash)) {
      const nextHashes = [...prevHashes, bvnHash].slice(0, 5);
      const adminClient = createAdminClient();
      await adminClient.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...meta,
          bvn_attempts_date: today,
          bvn_distinct_hashes_today: nextHashes,
        },
      });
    }
  } catch (err) {
    console.warn("[BvnSecurity] Could not persist distinct BVN probe metadata:", err);
  }
}

function escapeHtml(val: string): string {
  return String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Dispatches BOTH an instant Resend email AND Super Admin push/in-app notifications
 * whenever a member hits the 2-strike BVN lockout or taps "Nudge Support to Unlock".
 */
export async function notifyAdminsOfBvnEvent(opts: {
  kind: "lockout" | "nudge";
  user: any;
  reason?: string;
  note?: string;
  ip?: string;
}): Promise<void> {
  const { kind, user, reason, note, ip } = opts;
  try {
    const supabase = createAdminClient();
    const [{ config }, { data: profile }, { data: superAdmins }] = await Promise.all([
      getMonoGuardConfig(),
      supabase
        .from("users")
        .select("first_name, last_name, nickname, email, phone")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("users")
        .select("id, email")
        .eq("is_super_admin", true)
        .limit(10),
    ]);

    const meta = user?.user_metadata || {};
    const memberName =
      `${profile?.first_name || meta.first_name || ""} ${profile?.last_name || meta.last_name || ""}`.trim() ||
      profile?.email ||
      user?.email ||
      "Member";
    const memberEmail = profile?.email || user?.email || "unknown";
    const memberAlias = profile?.nickname
      ? profile.nickname.startsWith("@")
        ? profile.nickname
        : `@${profile.nickname}`
      : meta.nickname
      ? `@${meta.nickname}`
      : "No alias";
    const cleanReason = String(reason || meta.bvn_last_failed_reason || "failed_verification").replace(
      /_/g,
      " "
    );

    const isNudge = kind === "nudge";
    const subject = isNudge
      ? `BVN Unlock Nudge: ${memberName} (${memberAlias}) requested an unlock`
      : `Security Alert: BVN Verification Locked for ${memberName} (${memberAlias})`;

    const title = isNudge
      ? `BVN Unlock Nudge: ${memberName}`
      : `BVN Lockout Triggered: ${memberName}`;

    const notifBody = isNudge
      ? `${memberName} (${memberEmail}) nudged support to unlock their 2-strike BVN lockout.${note ? ` Note: "${note.slice(0, 140)}"` : ""} Open /admin/mono → BVN Locked to review.`
      : `${memberName} (${memberEmail}) was locked out of BVN verification after 2 failed attempts (${cleanReason}). Open /admin/mono → BVN Locked to inspect or unlock.`;

    // 1. In-app + browser/mobile push notification for all Super Admins
    if (superAdmins && superAdmins.length > 0) {
      await Promise.allSettled(
        superAdmins.map((admin: any) =>
          supabase.from("notifications").insert({
            user_id: admin.id,
            title,
            message: notifBody,
            type: "warning",
          })
        )
      );
    }

    // 2. Instant Push Email via Resend to configured alert email + Super Admins
    const recipientSet = new Set<string>();
    if (config.alertEmail && config.alertEmail.includes("@")) {
      recipientSet.add(config.alertEmail.trim().toLowerCase());
    }
    for (const admin of superAdmins || []) {
      if (admin.email && String(admin.email).includes("@")) {
        recipientSet.add(String(admin.email).trim().toLowerCase());
      }
    }
    const recipients = Array.from(recipientSet).slice(0, 5);

    if (recipients.length > 0) {
      await sendEmail({
        to: recipients,
        subject,
        html: `
          <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;color:#0B3022;background:#FAF7F0;padding:24px;border-radius:16px;border:1px solid #D4A843;">
            <p style="font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:${isNudge ? "#B58927" : "#B91C1C"};margin:0 0 8px;">
              ${isNudge ? "Member Unlock Request (Nudge)" : "BVN Anti-Snooping Lockout"}
            </p>
            <h2 style="margin:0 0 12px;font-size:20px;">${escapeHtml(title)}</h2>
            <p style="font-size:14px;line-height:1.6;margin:0 0 14px;">
              ${
                isNudge
                  ? "A locked member tapped <strong>Nudge Support to Unlock</strong> inside their mandatory BVN verification modal."
                  : "A member hit the <strong>2-strike BVN verification limit</strong> and has been automatically locked from further Mono Lookup calls."
              }
            </p>
            <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:14px;margin-bottom:16px;font-size:13px;">
              <p style="margin:4px 0;"><strong>Member:</strong> ${escapeHtml(memberName)} (${escapeHtml(memberAlias)})</p>
              <p style="margin:4px 0;"><strong>Email:</strong> ${escapeHtml(memberEmail)}</p>
              ${profile?.phone ? `<p style="margin:4px 0;"><strong>Phone:</strong> ${escapeHtml(profile.phone)}</p>` : ""}
              <p style="margin:4px 0;"><strong>Trigger Reason:</strong> ${escapeHtml(cleanReason)}</p>
              ${ip ? `<p style="margin:4px 0;"><strong>Source IP:</strong> <code>${escapeHtml(ip)}</code></p>` : ""}
              ${
                note
                  ? `<p style="margin:8px 0 0;padding-top:8px;border-top:1px solid #f3f4f6;"><strong>Member Note:</strong> "${escapeHtml(note)}"</p>`
                  : ""
              }
            </div>
            <a href="https://ajose.ng/admin/mono" style="display:inline-block;background:#0B3022;color:#D4A843;text-decoration:none;font-weight:800;font-size:13px;padding:11px 18px;border-radius:10px;">
              Review &amp; Unlock in /admin/mono →
            </a>
          </div>
        `,
      });
    }
  } catch (err) {
    console.warn("[BvnSecurity] Failed to send admin BVN alert:", err);
  }
}

/**
 * Increments a user's failed BVN strike counter and locks their account after 2 failures.
 */
export async function recordBvnFailedAttempt(
  user: any,
  reason: string,
  ip?: string
): Promise<{ attempts: number; locked: boolean; remaining: number }> {
  const meta = user?.user_metadata || {};
  const attempts = Number(meta.bvn_failed_attempts || 0) + 1;
  const locked = attempts >= MAX_BVN_FAILED_ATTEMPTS;

  try {
    const adminClient = createAdminClient();
    await adminClient.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...meta,
        bvn_failed_attempts: attempts,
        bvn_last_failed_reason: reason.slice(0, 120),
        bvn_last_failed_at: new Date().toISOString(),
        ...(locked ? { bvn_locked_at: new Date().toISOString() } : {}),
      },
    });
  } catch (err) {
    console.warn("[BvnSecurity] Could not persist BVN strike count:", err);
  }

  if (locked) {
    void notifyAdminsOfBvnEvent({
      kind: "lockout",
      user,
      reason,
      ip,
    });
  }

  return {
    attempts,
    locked,
    remaining: Math.max(0, MAX_BVN_FAILED_ATTEMPTS - attempts),
  };
}

/**
 * Checks whether a salted BVN hash is already claimed by ANOTHER verified Àjọṣe member.
 * Prevents multi-account BVN reuse BEFORE hitting Mono (₦0 API cost).
 */
export async function checkBvnHashUniqueness(
  bvnHash: string,
  currentUserId: string
): Promise<{ available: boolean; errorResponse?: NextResponse }> {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("feedback")
      .select("id, location")
      .eq("category", BVN_HASH_CATEGORY)
      .eq("source_url", `system://bvn-hash/${bvnHash}`)
      .limit(1)
      .maybeSingle();

    if (!error && data && data.location && data.location !== currentUserId) {
      return {
        available: false,
        errorResponse: NextResponse.json(
          {
            error:
              "This BVN is already verified on another Àjọṣe account. Each BVN can only be linked to one member.",
            code: "BVN_ALREADY_REGISTERED",
          },
          { status: 409 }
        ),
      };
    }
  } catch (err) {
    console.warn("[BvnSecurity] Uniqueness lookup warning:", err);
  }
  return { available: true };
}

/**
 * Permanently registers a verified one-way salted BVN hash for this user.
 */
export async function registerVerifiedBvnHash(
  bvnHash: string,
  userId: string,
  email: string
): Promise<void> {
  const sourceUrl = `system://bvn-hash/${bvnHash}`;
  try {
    const supabase = createAdminClient();
    const { data: existing } = await supabase
      .from("feedback")
      .select("id")
      .eq("category", BVN_HASH_CATEGORY)
      .eq("source_url", sourceUrl)
      .limit(1)
      .maybeSingle();

    if (!existing) {
      await supabase.from("feedback").insert({
        name: "BVN Hash Registry",
        email: email || "system@ajose.ng",
        category: BVN_HASH_CATEGORY,
        rating: 5,
        message: JSON.stringify({ userId, verifiedAt: new Date().toISOString() }),
        location: userId,
        source_url: sourceUrl,
        is_featured: false,
      });
    }
  } catch (err) {
    console.warn("[BvnSecurity] Could not persist BVN hash registry:", err);
  }
}

/**
 * Binds a Mono iGree sessionId to the exact authenticated user + hashed BVN
 * (both in memory and in user_metadata for restart resilience).
 */
export async function bindBvnSession(opts: {
  sessionId: string;
  user: any;
  bvnHash: string;
}): Promise<void> {
  const { sessionId, user, bvnHash } = opts;
  const now = Date.now();
  sessionBindings.set(sessionId, { userId: user.id, bvnHash, createdAt: now });

  try {
    const adminClient = createAdminClient();
    await adminClient.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...(user.user_metadata || {}),
        bvn_active_session_id: sessionId,
        bvn_active_session_hash: bvnHash,
        bvn_active_session_at: new Date(now).toISOString(),
      },
    });
  } catch (err) {
    console.warn("[BvnSecurity] Could not persist BVN session binding:", err);
  }
}

/**
 * Verifies that `sessionId` was initiated by this exact authenticated user
 * and is within Mono's 10-minute session window.
 */
export function verifyBvnSessionOwnership(
  sessionId: string,
  user: any
): { valid: boolean; bvnHash: string | null } {
  const mem = sessionBindings.get(sessionId);
  if (mem) {
    if (mem.userId === user.id && Date.now() - mem.createdAt <= SESSION_TTL_MS) {
      return { valid: true, bvnHash: mem.bvnHash };
    }
    return { valid: false, bvnHash: null };
  }

  const meta = user?.user_metadata || {};
  if (meta.bvn_active_session_id === sessionId && meta.bvn_active_session_at) {
    const ageMs = Date.now() - new Date(meta.bvn_active_session_at).getTime();
    if (ageMs >= 0 && ageMs <= SESSION_TTL_MS) {
      return { valid: true, bvnHash: meta.bvn_active_session_hash || null };
    }
  }

  return { valid: false, bvnHash: null };
}
