import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { sendEmail } from "@/utils/resend";

export type MonoBillableEndpoint =
  | "bvn_initiate"
  | "bvn_verify"
  | "bvn_details"
  | "verify_identity"
  | "exchange_token"
  | "reauth"
  | "verify_transfer"
  | "mandate_initiate"
  | "mandate_status";

export interface MonoGuardConfig {
  paused: boolean;
  pauseReason: string;
  pausedAt: string | null;
  pausedBy: string | null;
  dailyCallCap: number;
  requireVerifiedEmail: boolean;
  alertEmail: string;
  updatedAt: string;
}

export interface MonoGuardRecentEvent {
  at: string;
  endpoint: MonoBillableEndpoint;
  actor: string;
  ip: string;
  costNgn: number;
}

export interface MonoGuardDailyUsage {
  dateKey: string;
  totalCalls: number;
  estimatedCostNgn: number;
  byEndpoint: Record<string, number>;
  recentEvents: MonoGuardRecentEvent[];
  alertSentAt: string | null;
}

export interface MonoGuardSnapshot {
  config: MonoGuardConfig;
  envPaused: boolean;
  effectivePaused: boolean;
  usage: MonoGuardDailyUsage;
  breakerTripped: boolean;
  remainingCallsToday: number;
}

const CONFIG_CATEGORY = "mono_guard_config";
const USAGE_CATEGORY = "mono_guard_usage";
const CONFIG_SOURCE_URL = "system://mono-guard/config";

const CONFIG_CACHE_TTL_MS = 15_000;
const USAGE_SYNC_TTL_MS = 10_000;

// Common disposable / throwaway email domains blocked on paid banking routes
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "tempmail.com",
  "temp-mail.org",
  "guerrillamail.com",
  "guerrillamail.net",
  "10minutemail.com",
  "10minutemail.net",
  "yopmail.com",
  "yopmail.fr",
  "trashmail.com",
  "sharklasers.com",
  "getnada.com",
  "dispostable.com",
  "maildrop.cc",
  "fakeinbox.com",
  "mohmal.com",
  "burnermail.io",
  "throwawaymail.com",
]);

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getDefaultAlertEmail(): string {
  return (
    process.env.ADMIN_ALERT_EMAIL ||
    process.env.ADMIN_EMAIL ||
    "hello@ajose.ng"
  );
}

function getDefaultDailyCap(): number {
  const parsed = Number(process.env.MONO_DAILY_CALL_CAP || 40);
  if (!Number.isFinite(parsed) || parsed < 5) return 40;
  return Math.min(500, Math.round(parsed));
}

export function isEnvMonoPaused(): boolean {
  const val = String(process.env.MONO_API_PAUSED || "").trim().toLowerCase();
  return val === "true" || val === "1" || val === "yes";
}

function createDefaultConfig(): MonoGuardConfig {
  return {
    paused: false,
    pauseReason: "",
    pausedAt: null,
    pausedBy: null,
    dailyCallCap: getDefaultDailyCap(),
    requireVerifiedEmail: true,
    alertEmail: getDefaultAlertEmail(),
    updatedAt: new Date().toISOString(),
  };
}

function createEmptyUsage(dateKey: string): MonoGuardDailyUsage {
  return {
    dateKey,
    totalCalls: 0,
    estimatedCostNgn: 0,
    byEndpoint: {},
    recentEvents: [],
    alertSentAt: null,
  };
}

// In-memory cache + atomic burst counter so rapid concurrent requests
// cannot race past the daily ceiling before Supabase writes settle.
let cachedConfig: { value: MonoGuardConfig; fetchedAt: number; rowId: string | null } | null = null;
let cachedUsage: { value: MonoGuardDailyUsage; fetchedAt: number; rowId: string | null } | null = null;

export function invalidateMonoGuardCache(): void {
  cachedConfig = null;
  cachedUsage = null;
}

export async function getMonoGuardConfig(forceRefresh = false): Promise<{
  config: MonoGuardConfig;
  rowId: string | null;
}> {
  const now = Date.now();
  if (!forceRefresh && cachedConfig && now - cachedConfig.fetchedAt < CONFIG_CACHE_TTL_MS) {
    return { config: cachedConfig.value, rowId: cachedConfig.rowId };
  }

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("feedback")
      .select("id, message, created_at")
      .eq("category", CONFIG_CATEGORY)
      .eq("source_url", CONFIG_SOURCE_URL)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data?.message) {
      const parsed = JSON.parse(data.message);
      const defaults = createDefaultConfig();
      const merged: MonoGuardConfig = {
        paused: Boolean(parsed.paused),
        pauseReason: String(parsed.pauseReason || ""),
        pausedAt: parsed.pausedAt ? String(parsed.pausedAt) : null,
        pausedBy: parsed.pausedBy ? String(parsed.pausedBy) : null,
        dailyCallCap:
          Number.isFinite(Number(parsed.dailyCallCap)) && Number(parsed.dailyCallCap) >= 5
            ? Math.min(500, Math.round(Number(parsed.dailyCallCap)))
            : defaults.dailyCallCap,
        requireVerifiedEmail:
          typeof parsed.requireVerifiedEmail === "boolean"
            ? parsed.requireVerifiedEmail
            : defaults.requireVerifiedEmail,
        alertEmail: String(parsed.alertEmail || defaults.alertEmail).trim() || defaults.alertEmail,
        updatedAt: String(parsed.updatedAt || data.created_at || defaults.updatedAt),
      };
      cachedConfig = { value: merged, fetchedAt: now, rowId: data.id };
      return { config: merged, rowId: data.id };
    }
  } catch (err) {
    console.warn("[MonoGuard] Failed to read config from DB, using defaults:", err);
  }

  const fallback = cachedConfig?.value || createDefaultConfig();
  cachedConfig = { value: fallback, fetchedAt: now, rowId: cachedConfig?.rowId || null };
  return { config: fallback, rowId: cachedConfig.rowId };
}

export async function updateMonoGuardConfig(
  patch: Partial<MonoGuardConfig>,
  actorEmail: string
): Promise<MonoGuardConfig> {
  const { config: current, rowId } = await getMonoGuardConfig(true);
  const nowIso = new Date().toISOString();

  const nextPaused = typeof patch.paused === "boolean" ? patch.paused : current.paused;
  const nextCap =
    patch.dailyCallCap !== undefined && Number.isFinite(Number(patch.dailyCallCap))
      ? Math.min(500, Math.max(5, Math.round(Number(patch.dailyCallCap))))
      : current.dailyCallCap;

  const updated: MonoGuardConfig = {
    paused: nextPaused,
    pauseReason:
      patch.pauseReason !== undefined ? String(patch.pauseReason).trim().slice(0, 200) : current.pauseReason,
    pausedAt: nextPaused ? (current.paused ? current.pausedAt || nowIso : nowIso) : null,
    pausedBy: nextPaused ? actorEmail : null,
    dailyCallCap: nextCap,
    requireVerifiedEmail:
      typeof patch.requireVerifiedEmail === "boolean"
        ? patch.requireVerifiedEmail
        : current.requireVerifiedEmail,
    alertEmail:
      patch.alertEmail && String(patch.alertEmail).includes("@")
        ? String(patch.alertEmail).trim()
        : current.alertEmail,
    updatedAt: nowIso,
  };

  const supabase = createAdminClient();
  if (rowId) {
    const { error } = await supabase
      .from("feedback")
      .update({
        name: "Mono Wallet Guard Config",
        email: actorEmail,
        message: JSON.stringify(updated),
      })
      .eq("id", rowId);

    if (error) throw new Error(error.message);
    cachedConfig = { value: updated, fetchedAt: Date.now(), rowId };
  } else {
    const { data, error } = await supabase
      .from("feedback")
      .insert({
        name: "Mono Wallet Guard Config",
        email: actorEmail,
        category: CONFIG_CATEGORY,
        rating: 5,
        message: JSON.stringify(updated),
        source_url: CONFIG_SOURCE_URL,
        is_featured: false,
      })
      .select("id")
      .single();

    if (error) throw new Error(error.message);
    cachedConfig = { value: updated, fetchedAt: Date.now(), rowId: data?.id || null };
  }

  return updated;
}

export async function getMonoDailyUsage(forceRefresh = false): Promise<{
  usage: MonoGuardDailyUsage;
  rowId: string | null;
}> {
  const dateKey = getUtcDateKey();
  const sourceUrl = `system://mono-guard/usage/${dateKey}`;
  const now = Date.now();

  if (
    !forceRefresh &&
    cachedUsage &&
    cachedUsage.value.dateKey === dateKey &&
    now - cachedUsage.fetchedAt < USAGE_SYNC_TTL_MS
  ) {
    return { usage: cachedUsage.value, rowId: cachedUsage.rowId };
  }

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("feedback")
      .select("id, message")
      .eq("category", USAGE_CATEGORY)
      .eq("source_url", sourceUrl)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data?.message) {
      const parsed = JSON.parse(data.message);
      const dbUsage: MonoGuardDailyUsage = {
        dateKey,
        totalCalls: Math.max(0, Number(parsed.totalCalls || 0)),
        estimatedCostNgn: Math.max(0, Number(parsed.estimatedCostNgn || 0)),
        byEndpoint:
          parsed.byEndpoint && typeof parsed.byEndpoint === "object" ? parsed.byEndpoint : {},
        recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents.slice(0, 20) : [],
        alertSentAt: parsed.alertSentAt ? String(parsed.alertSentAt) : null,
      };

      // Preserve the higher count if local in-memory bursts are ahead of DB
      if (cachedUsage && cachedUsage.value.dateKey === dateKey && cachedUsage.value.totalCalls > dbUsage.totalCalls) {
        dbUsage.totalCalls = cachedUsage.value.totalCalls;
        dbUsage.estimatedCostNgn = Math.max(dbUsage.estimatedCostNgn, cachedUsage.value.estimatedCostNgn);
      }

      cachedUsage = { value: dbUsage, fetchedAt: now, rowId: data.id };
      return { usage: dbUsage, rowId: data.id };
    }
  } catch (err) {
    console.warn("[MonoGuard] Failed to read daily usage from DB:", err);
  }

  const fresh =
    cachedUsage && cachedUsage.value.dateKey === dateKey
      ? cachedUsage.value
      : createEmptyUsage(dateKey);
  cachedUsage = { value: fresh, fetchedAt: now, rowId: cachedUsage?.value.dateKey === dateKey ? cachedUsage.rowId : null };
  return { usage: fresh, rowId: cachedUsage.rowId };
}

async function persistDailyUsage(usage: MonoGuardDailyUsage, existingRowId: string | null): Promise<string | null> {
  const sourceUrl = `system://mono-guard/usage/${usage.dateKey}`;
  try {
    const supabase = createAdminClient();
    if (existingRowId) {
      const { error } = await supabase
        .from("feedback")
        .update({ message: JSON.stringify(usage) })
        .eq("id", existingRowId);
      if (!error) return existingRowId;
    }

    const { data, error } = await supabase
      .from("feedback")
      .insert({
        name: `Mono Guard Usage ${usage.dateKey}`,
        email: "system@ajose.ng",
        category: USAGE_CATEGORY,
        rating: 5,
        message: JSON.stringify(usage),
        source_url: sourceUrl,
        is_featured: false,
      })
      .select("id")
      .single();

    if (!error && data?.id) return data.id;
  } catch (err) {
    console.warn("[MonoGuard] Failed to persist daily usage:", err);
  }
  return existingRowId;
}

export async function resetTodayMonoUsage(): Promise<MonoGuardDailyUsage> {
  const dateKey = getUtcDateKey();
  const { rowId } = await getMonoDailyUsage(true);
  const empty = createEmptyUsage(dateKey);
  const savedId = await persistDailyUsage(empty, rowId);
  cachedUsage = { value: empty, fetchedAt: Date.now(), rowId: savedId };
  return empty;
}

export async function getMonoGuardSnapshot(): Promise<MonoGuardSnapshot> {
  const [{ config }, { usage }] = await Promise.all([
    getMonoGuardConfig(true),
    getMonoDailyUsage(true),
  ]);
  const envPaused = isEnvMonoPaused();
  const effectivePaused = envPaused || config.paused;
  const breakerTripped = usage.totalCalls >= config.dailyCallCap;

  return {
    config,
    envPaused,
    effectivePaused,
    usage,
    breakerTripped,
    remainingCallsToday: Math.max(0, config.dailyCallCap - usage.totalCalls),
  };
}

function isDisposableEmail(email?: string | null): boolean {
  if (!email) return false;
  const parts = email.trim().toLowerCase().split("@");
  if (parts.length !== 2) return false;
  return DISPOSABLE_EMAIL_DOMAINS.has(parts[1]);
}

function isUserEmailVerified(user: any): boolean {
  if (!user) return false;
  return Boolean(
    user.email_confirmed_at ||
      user.confirmed_at ||
      user.user_metadata?.email_verified === true ||
      user.app_metadata?.provider === "google" ||
      user.app_metadata?.provider === "apple"
  );
}

async function sendCircuitBreakerAlert(
  config: MonoGuardConfig,
  usage: MonoGuardDailyUsage,
  triggerEndpoint: MonoBillableEndpoint,
  triggerIp: string
): Promise<void> {
  try {
    const breakdownRows = Object.entries(usage.byEndpoint)
      .map(
        ([ep, count]) =>
          `<tr><td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;font-family:monospace;">${ep}</td><td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;font-weight:700;text-align:right;">${count}</td></tr>`
      )
      .join("");

    await sendEmail({
      to: config.alertEmail,
      subject: `URGENT: Àjọṣe Mono Circuit Breaker Tripped (${usage.totalCalls}/${config.dailyCallCap} calls today)`,
      html: `
        <div style="font-family:system-ui,-apple-system,sans-serif;max-width:580px;margin:0 auto;color:#0B3022;background:#FAF7F0;padding:24px;border-radius:16px;border:1px solid #D4A843;">
          <p style="font-size:12px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#B91C1C;margin:0 0 8px;">Mono Wallet Protection Alert</p>
          <h2 style="margin:0 0 12px;font-size:20px;">Global Daily Mono API Cap Reached</h2>
          <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">
            Àjọṣe has automatically <strong>blocked further billable Mono API calls</strong> for UTC day <code>${usage.dateKey}</code> to protect your Mono wallet balance.
          </p>
          <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:14px;margin-bottom:16px;font-size:13px;">
            <p style="margin:4px 0;"><strong>Calls Today:</strong> ${usage.totalCalls} / ${config.dailyCallCap}</p>
            <p style="margin:4px 0;"><strong>Estimated Spend:</strong> ₦${Math.round(usage.estimatedCostNgn).toLocaleString("en-NG")}</p>
            <p style="margin:4px 0;"><strong>Last Triggered By:</strong> <code>${triggerEndpoint}</code> from IP <code>${triggerIp}</code></p>
          </div>
          ${
            breakdownRows
              ? `<table style="width:100%;border-collapse:collapse;background:#ffffff;border-radius:10px;overflow:hidden;margin-bottom:16px;font-size:13px;">
                  <thead><tr style="background:#0B3022;color:#FAF7F0;"><th style="padding:8px 10px;text-align:left;">Endpoint</th><th style="padding:8px 10px;text-align:right;">Calls</th></tr></thead>
                  <tbody>${breakdownRows}</tbody>
                </table>`
              : ""
          }
          <a href="https://ajose.ng/admin/mono" style="display:inline-block;background:#0B3022;color:#D4A843;text-decoration:none;font-weight:800;font-size:13px;padding:11px 18px;border-radius:10px;">
            Open Mono Control Plane →
          </a>
        </div>
      `,
    });
  } catch (err) {
    console.warn("[MonoGuard] Failed to send circuit breaker email alert:", err);
  }
}

export interface EnforceMonoGuardOptions {
  endpoint: MonoBillableEndpoint;
  estimatedCostNgn: number;
  ip: string;
  user?: {
    id: string;
    email?: string | null;
    email_confirmed_at?: string | null;
    confirmed_at?: string | null;
    user_metadata?: Record<string, any>;
    app_metadata?: Record<string, any>;
  } | null;
  /**
   * When true, counts against the global daily circuit breaker and logs a forensic event.
   * Set false for low-cost status checks that only need kill-switch enforcement.
   */
  billable?: boolean;
  /**
   * Enforce verified-email + anti-disposable-email check when an authenticated user is present.
   */
  checkVerifiedEmail?: boolean;
}

export interface EnforceMonoGuardResult {
  allowed: boolean;
  errorResponse?: NextResponse;
}

/**
 * Unified 3-layer safeguard for all billable Mono API routes:
 *  1. Emergency Kill Switch (env MONO_API_PAUSED=true OR Admin Console toggle)
 *  2. Strict Anti-Bot Gate (blocks unverified & disposable-email accounts on paid routes)
 *  3. DB-Backed Global Daily Spend Circuit Breaker (survives restarts + alerts admin)
 */
export async function enforceMonoGuard(
  opts: EnforceMonoGuardOptions
): Promise<EnforceMonoGuardResult> {
  const {
    endpoint,
    estimatedCostNgn,
    ip,
    user = null,
    billable = true,
    checkVerifiedEmail = true,
  } = opts;

  const { config } = await getMonoGuardConfig();

  // 1. Emergency Kill Switch (instant env override or Admin Console toggle)
  if (isEnvMonoPaused() || config.paused) {
    return {
      allowed: false,
      errorResponse: NextResponse.json(
        {
          error:
            config.pauseReason ||
            "Banking & identity verification is temporarily paused for security maintenance. Please try again shortly.",
          code: "MONO_API_PAUSED",
        },
        { status: 503 }
      ),
    };
  }

  // 2. Strict Anti-Bot Gate on authenticated accounts
  if (checkVerifiedEmail && user && config.requireVerifiedEmail) {
    if (isDisposableEmail(user.email)) {
      return {
        allowed: false,
        errorResponse: NextResponse.json(
          {
            error:
              "Disposable email addresses cannot be used for banking or identity verification. Please register with a permanent email.",
            code: "DISPOSABLE_EMAIL_BLOCKED",
          },
          { status: 403 }
        ),
      };
    }

    if (!isUserEmailVerified(user)) {
      return {
        allowed: false,
        errorResponse: NextResponse.json(
          {
            error:
              "Please verify your email address first before linking a bank account or running identity checks.",
            code: "EMAIL_VERIFICATION_REQUIRED",
          },
          { status: 403 }
        ),
      };
    }
  }

  if (!billable) {
    return { allowed: true };
  }

  // 3. Global Daily Spend Circuit Breaker (DB-backed, survives server restarts)
  const { usage, rowId } = await getMonoDailyUsage();

  if (usage.totalCalls >= config.dailyCallCap) {
    // Fire one urgent alert email per UTC day if not already sent
    if (!usage.alertSentAt) {
      usage.alertSentAt = new Date().toISOString();
      cachedUsage = { value: usage, fetchedAt: Date.now(), rowId };
      void persistDailyUsage(usage, rowId);
      void sendCircuitBreakerAlert(config, usage, endpoint, ip);
    }

    return {
      allowed: false,
      errorResponse: NextResponse.json(
        {
          error:
            "Daily banking verification safety limit reached. Our operations team has been alerted — please try again shortly.",
          code: "MONO_CIRCUIT_BREAKER_TRIPPED",
        },
        { status: 503 }
      ),
    };
  }

  // Record billable call immediately in memory + persist to Supabase
  usage.totalCalls += 1;
  usage.estimatedCostNgn = Math.round((usage.estimatedCostNgn + estimatedCostNgn) * 100) / 100;
  usage.byEndpoint[endpoint] = (usage.byEndpoint[endpoint] || 0) + 1;
  usage.recentEvents = [
    {
      at: new Date().toISOString(),
      endpoint,
      actor: user?.email || (user?.id ? `user:${user.id.slice(0, 8)}` : "guest-captcha"),
      ip,
      costNgn: estimatedCostNgn,
    },
    ...usage.recentEvents,
  ].slice(0, 20);

  // If this exact call just hit the cap, queue the alert immediately
  const justTripped = usage.totalCalls >= config.dailyCallCap && !usage.alertSentAt;
  if (justTripped) {
    usage.alertSentAt = new Date().toISOString();
  }

  const savedRowId = await persistDailyUsage(usage, rowId);
  cachedUsage = { value: usage, fetchedAt: Date.now(), rowId: savedRowId };

  if (justTripped) {
    void sendCircuitBreakerAlert(config, usage, endpoint, ip);
  }

  return { allowed: true };
}
