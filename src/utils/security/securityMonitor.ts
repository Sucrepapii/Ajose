import { createAdminClient } from "@/utils/supabase/admin";
import { blockIp } from "./ipBlocklist";

export type SecurityEventType =
  | "AUTH_BRUTE_FORCE"
  | "RATE_LIMIT_BREACH"
  | "ADMIN_PROBE"
  | "CRON_PROBE"
  | "PAYMENT_TAMPER"
  | "BLOCKED_IP_HIT"
  | "PRIVILEGE_ESCALATION"
  | "WEBHOOK_REPLAY";

export type SecuritySeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface SecurityEvent {
  type: SecurityEventType;
  severity: SecuritySeverity;
  clientIp: string;
  userId?: string;
  path?: string;
  details?: Record<string, unknown>;
}

interface AlertRule {
  threshold: number;
  windowMs: number;
  autoBlockMs: number | null;
  alertCooldownMs: number;
}

const ALERT_RULES: Record<SecurityEventType, AlertRule> = {
  AUTH_BRUTE_FORCE:    { threshold: 3,  windowMs: 5*60_000,       autoBlockMs: 60*60_000,       alertCooldownMs: 10*60_000  },
  RATE_LIMIT_BREACH:   { threshold: 15, windowMs: 5*60_000,       autoBlockMs: 60*60_000,       alertCooldownMs: 15*60_000  },
  ADMIN_PROBE:         { threshold: 5,  windowMs: 5*60_000,       autoBlockMs: 24*60*60_000,    alertCooldownMs: 5*60_000   },
  CRON_PROBE:          { threshold: 1,  windowMs: 60_000,         autoBlockMs: null,            alertCooldownMs: 30*60_000  },
  PAYMENT_TAMPER:      { threshold: 1,  windowMs: 60_000,         autoBlockMs: null,            alertCooldownMs: 30*60_000  },
  BLOCKED_IP_HIT:      { threshold: 5,  windowMs: 5*60_000,       autoBlockMs: null,            alertCooldownMs: 60*60_000  },
  PRIVILEGE_ESCALATION:{ threshold: 1,  windowMs: 60_000,         autoBlockMs: 24*60*60_000,    alertCooldownMs: 30*60_000  },
  WEBHOOK_REPLAY:      { threshold: 2,  windowMs: 5*60_000,       autoBlockMs: null,            alertCooldownMs: 30*60_000  },
};

// In-memory counters: eventType:ip → timestamps[]
const eventCounters = new Map<string, number[]>();
// Alert cooldown: eventType:ip → last alert ms
const alertCooldowns = new Map<string, number>();

if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of eventCounters.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < 10 * 60_000);
      if (fresh.length === 0) {
        eventCounters.delete(key);
      } else {
        eventCounters.set(key, fresh);
      }
    }
  }, 10 * 60_000).unref?.();
}

/**
 * Log a security event. Fire-and-forget — never throws, never blocks the caller.
 */
export function logSecurityEvent(event: SecurityEvent): void {
  try {
    const rule = ALERT_RULES[event.type];
    const counterKey = `${event.type}:${event.clientIp}`;
    const now = Date.now();

    const timestamps = eventCounters.get(counterKey) || [];
    timestamps.push(now);
    eventCounters.set(counterKey, timestamps);

    const recentCount = timestamps.filter((ts) => now - ts < rule.windowMs).length;

    if (recentCount >= rule.threshold) {
      const lastAlert = alertCooldowns.get(counterKey) || 0;
      if (now - lastAlert > rule.alertCooldownMs) {
        alertCooldowns.set(counterKey, now);
        void handleThresholdBreach(event, rule, recentCount);
      }
    }

    void persistEvent(event);
  } catch (err) {
    console.error("[SecurityMonitor] logSecurityEvent error:", err);
  }
}

async function handleThresholdBreach(
  event: SecurityEvent,
  rule: AlertRule,
  count: number
): Promise<void> {
  try {
    if (rule.autoBlockMs) {
      await blockIp(
        event.clientIp,
        `Auto-blocked: ${event.type} (${count} events in window)`,
        rule.autoBlockMs
      );
    }
    await sendSecurityAlertEmail(event, count, rule.autoBlockMs !== null);
  } catch (err) {
    console.error("[SecurityMonitor] Threshold breach handler error:", err);
  }
}

async function persistEvent(event: SecurityEvent): Promise<void> {
  try {
    const supabase = createAdminClient();
    await supabase.from("security_events").insert({
      event_type: event.type,
      severity: event.severity,
      client_ip: event.clientIp,
      user_id: event.userId || null,
      path: event.path || null,
      details: event.details || null,
    });
  } catch {
    // Silently fail — table may not exist yet or Supabase may be unreachable
  }
}

async function sendSecurityAlertEmail(
  event: SecurityEvent,
  count: number,
  wasAutoBlocked: boolean
): Promise<void> {
  try {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) return;

    const { Resend } = await import("resend");
    const client = new Resend(apiKey);
    const adminEmails = (process.env.ADMIN_SECURITY_EMAIL || "gokeakinboro@gmail.com")
      .split(",")
      .map((e) => e.trim())
      .filter(Boolean);

    const severityColors: Record<SecuritySeverity, string> = {
      LOW: "#6B7280",
      MEDIUM: "#F59E0B",
      HIGH: "#EF4444",
      CRITICAL: "#7C3AED",
    };
    const color = severityColors[event.severity];

    const blockedLine = wasAutoBlocked
      ? `<p style="color:#EF4444;font-weight:600;">IP ${event.clientIp} has been automatically blocked.</p>`
      : `<p style="color:#F59E0B;">No automatic block was applied — manual review recommended.</p>`;

    const detailsBlock =
      event.details && Object.keys(event.details).length > 0
        ? `<pre style="background:#f3f4f6;padding:12px;border-radius:6px;font-size:12px;overflow:auto;">${JSON.stringify(event.details, null, 2)}</pre>`
        : "";

    await client.emails.send({
      from: process.env.SENDER_EMAIL || "Àjọṣe Security <noreply@ajose.ng>",
      to: adminEmails,
      subject: `[Ajose Security Alert] ${event.severity}: ${event.type} from ${event.clientIp}`,
      html: `
        <div style="font-family:sans-serif;padding:24px;max-width:600px;background:#fff;">
          <h2 style="color:${color};margin-bottom:4px;">${event.severity}: ${event.type}</h2>
          <p style="color:#6B7280;font-size:13px;margin-top:4px;">
            Àjọṣe Intrusion Monitor &mdash; ${new Date().toUTCString()}
          </p>
          <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
            <tr style="background:#f9fafb;">
              <td style="padding:8px 12px;font-weight:600;width:150px;">IP Address</td>
              <td style="padding:8px 12px;">${event.clientIp}</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;font-weight:600;">Event Count</td>
              <td style="padding:8px 12px;">${count} in threshold window</td>
            </tr>
            <tr style="background:#f9fafb;">
              <td style="padding:8px 12px;font-weight:600;">Path</td>
              <td style="padding:8px 12px;">${event.path || "N/A"}</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;font-weight:600;">User ID</td>
              <td style="padding:8px 12px;">${event.userId || "Unauthenticated"}</td>
            </tr>
          </table>
          ${blockedLine}
          ${detailsBlock}
          <p style="font-size:12px;color:#9CA3AF;margin-top:24px;border-top:1px solid #e5e7eb;padding-top:12px;">
            Manage at /admin/security &mdash; Àjọṣe Platform
          </p>
        </div>
      `,
    });
  } catch (err) {
    console.error("[SecurityMonitor] Alert email failed:", err);
  }
}
