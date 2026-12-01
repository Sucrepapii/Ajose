import { createAdminClient } from "@/utils/supabase/admin";

interface CachedEntry {
  blockedUntil: number | null; // ms timestamp; null = permanent
}

const cache = new Map<string, CachedEntry>();
let lastSync = 0;
const SYNC_INTERVAL_MS = 5 * 60_000;

export async function isIpBlocked(ip: string): Promise<boolean> {
  const now = Date.now();

  if (now - lastSync > SYNC_INTERVAL_MS) {
    await syncBlocklist();
  }

  const entry = cache.get(ip);
  if (!entry) return false;
  if (entry.blockedUntil === null) return true;
  if (now < entry.blockedUntil) return true;

  cache.delete(ip);
  return false;
}

export async function blockIp(
  ip: string,
  reason: string,
  durationMs: number | null = null,
  blockedBy = "system"
): Promise<void> {
  const blockedUntil = durationMs ? Date.now() + durationMs : null;
  cache.set(ip, { blockedUntil });

  try {
    const supabase = createAdminClient();
    await supabase.from("ip_blocklist").upsert(
      {
        ip,
        reason,
        blocked_until: blockedUntil ? new Date(blockedUntil).toISOString() : null,
        blocked_by: blockedBy,
      },
      { onConflict: "ip" }
    );
  } catch (err) {
    console.error("[IPBlocklist] Failed to persist block:", err);
  }
}

export async function unblockIp(ip: string): Promise<void> {
  cache.delete(ip);
  try {
    const supabase = createAdminClient();
    await supabase.from("ip_blocklist").delete().eq("ip", ip);
  } catch (err) {
    console.error("[IPBlocklist] Failed to remove block:", err);
  }
}

export async function listBlockedIps(): Promise<
  Array<{ ip: string; reason: string; blockedUntil: string | null; blockedBy: string; createdAt: string }>
> {
  try {
    const supabase = createAdminClient();
    const { data } = await supabase
      .from("ip_blocklist")
      .select("ip, reason, blocked_until, blocked_by, created_at")
      .order("created_at", { ascending: false });

    return (data || []).map((row: any) => ({
      ip: row.ip,
      reason: row.reason,
      blockedUntil: row.blocked_until || null,
      blockedBy: row.blocked_by || "system",
      createdAt: row.created_at,
    }));
  } catch (err) {
    console.error("[IPBlocklist] Failed to list:", err);
    return [];
  }
}

async function syncBlocklist(): Promise<void> {
  try {
    lastSync = Date.now();
    const supabase = createAdminClient();
    const { data } = await supabase
      .from("ip_blocklist")
      .select("ip, blocked_until")
      .or(`blocked_until.is.null,blocked_until.gt.${new Date().toISOString()}`);

    if (data) {
      cache.clear();
      for (const row of data) {
        cache.set(row.ip, {
          blockedUntil: row.blocked_until ? new Date(row.blocked_until).getTime() : null,
        });
      }
    }
  } catch (err) {
    console.error("[IPBlocklist] Sync failed:", err);
  }
}
