import { NextRequest, NextResponse } from "next/server";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { createAdminClient } from "@/utils/supabase/admin";

export const dynamic = "force-dynamic";

function resolveRangeCutoff(range: string): Date | null {
  const now = Date.now();
  if (range === "today") {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }
  if (range === "7d") return new Date(now - 7 * 24 * 60 * 60 * 1000);
  if (range === "30d") return new Date(now - 30 * 24 * 60 * 60 * 1000);
  return null;
}

/**
 * GET /api/admin/overview?range=today|7d|30d|all
 * Powers Admin Console v2 Command Center + Live Sidebar Badges.
 * Strictly gated to non-Event-Partner Admin staff.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getSuperAdminSession();
    if (!session.isAuthenticated) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role === "Event Partner") {
      return NextResponse.json({ error: "Forbidden for Event Partner role." }, { status: 403 });
    }

    const range = req.nextUrl.searchParams.get("range") || "30d";
    const cutoff = resolveRangeCutoff(range);
    const supabase = createAdminClient();

    // Fetch core datasets in parallel
    const [
      groupsRes,
      txsRes,
      usersCountRes,
      pendingKycRes,
      modReportsRes,
      authUsersRes,
    ] = await Promise.all([
      supabase
        .from("groups")
        .select("id, name, status, contribution_amount, max_members, frequency, created_at")
        .order("created_at", { ascending: false }),
      supabase
        .from("transactions")
        .select(`
          id,
          membership_id,
          amount,
          type,
          status,
          cycle_turn,
          created_at,
          memberships (
            user_id,
            group_id,
            groups ( id, name ),
            users ( id, first_name, last_name, nickname, email, bank_name )
          )
        `)
        .order("created_at", { ascending: false })
        .limit(500),
      supabase.from("users").select("id", { count: "exact", head: true }),
      supabase.from("users").select("id", { count: "exact", head: true }).eq("bvn_verified", false),
      supabase
        .from("group_message_reports")
        .select("id", { count: "exact", head: true })
        .eq("status", "open")
        .then((r) => r, () => ({ count: 0, error: null })),
      supabase.auth.admin.listUsers({ page: 1, perPage: 1000 }).catch(() => ({ data: { users: [] } })),
    ]);

    const allGroups = groupsRes.data || [];
    const activeGroups = allGroups.filter((g) => g.status === "active");
    const pendingGroups = allGroups.filter((g) => g.status === "pending");
    const completedGroups = allGroups.filter((g) => g.status === "completed");

    const allTxs = (txsRes.data || []) as any[];
    const rangeTxs = cutoff
      ? allTxs.filter((t) => t.created_at && new Date(t.created_at).getTime() >= cutoff.getTime())
      : allTxs;

    // 1. REAL Financial Metrics (not flat projections!)
    const successfulContribs = rangeTxs.filter(
      (t) => t.type === "contribution" && (t.status === "successful" || t.status === "completed")
    );
    const pendingContribs = allTxs.filter(
      (t) => t.type === "contribution" && t.status === "pending"
    );
    const failedContribs = rangeTxs.filter(
      (t) => t.type === "contribution" && t.status === "failed"
    );
    const successfulPayouts = rangeTxs.filter(
      (t) => t.type === "payout" && (t.status === "successful" || t.status === "completed")
    );
    const pendingPayouts = allTxs.filter(
      (t) => t.type === "payout" && t.status === "pending"
    );
    const penaltyTxs = rangeTxs.filter(
      (t) => t.type === "penalty" && (t.status === "successful" || t.status === "completed")
    );

    const actualCashCollected = successfulContribs.reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalDisbursed = successfulPayouts.reduce((s, t) => s + Number(t.amount || 0), 0);
    const activeEscrowPending = Math.max(
      0,
      allTxs
        .filter((t) => t.type === "contribution" && (t.status === "successful" || t.status === "pending"))
        .reduce((s, t) => s + Number(t.amount || 0), 0) -
        allTxs
          .filter((t) => t.type === "payout" && (t.status === "successful" || t.status === "completed"))
          .reduce((s, t) => s + Number(t.amount || 0), 0)
    );
    const realizedPenalties = penaltyTxs.reduce((s, t) => s + Number(t.amount || 0), 0);
    // Conservative realized fee estimate from actual cleared contributions (avg ~1.5% additive fee) + penalties
    const realizedFeeEstimate = Math.round(actualCashCollected * 0.015);
    const realizedNetRevenue = realizedFeeEstimate + realizedPenalties;

    const debitAttempts = successfulContribs.length + failedContribs.length;
    const sweepSuccessRate =
      debitAttempts > 0 ? Math.round((successfulContribs.length / debitAttempts) * 1000) / 10 : 100;

    // 2. Mono Mandate Health from Auth Metadata
    const authUsers = authUsersRes?.data?.users || [];
    let approvedMandates = 0;
    let reauthRequiredCount = 0;
    let staleAwaitingMandates = 0;
    const nowMs = Date.now();

    for (const u of authUsers) {
      const meta = u.user_metadata || {};
      if (meta.mono_mandate_status === "approved" || meta.mono_mandate_approved === true) {
        approvedMandates++;
      } else if (meta.mono_mandate_status === "awaiting_authorization") {
        const updatedAt = meta.mono_mandate_updated_at ? new Date(meta.mono_mandate_updated_at).getTime() : 0;
        if (updatedAt > 0 && nowMs - updatedAt > 24 * 60 * 60 * 1000) {
          staleAwaitingMandates++;
        }
      }
      if (meta.mono_reauth_required === true || meta.mono_sync_status === "REAUTHORISATION_REQUIRED") {
        reauthRequiredCount++;
      }
    }

    // 3. 12-Day Cashflow Chart Series (Collections vs Payouts)
    const dayBuckets: Array<{ key: string; label: string; collections: number; payouts: number }> = [];
    const bucketMap = new Map<string, { key: string; label: string; collections: number; payouts: number }>();

    for (let i = 11; i >= 0; i--) {
      const d = new Date(nowMs - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-NG", { day: "2-digit", month: "short" });
      const entry = { key, label, collections: 0, payouts: 0 };
      dayBuckets.push(entry);
      bucketMap.set(key, entry);
    }

    for (const tx of allTxs) {
      if (!tx.created_at) continue;
      const key = new Date(tx.created_at).toISOString().slice(0, 10);
      const bucket = bucketMap.get(key);
      if (!bucket) continue;
      if (tx.type === "contribution" && (tx.status === "successful" || tx.status === "completed")) {
        bucket.collections += Number(tx.amount || 0);
      } else if (tx.type === "payout" && (tx.status === "successful" || tx.status === "completed")) {
        bucket.payouts += Number(tx.amount || 0);
      }
    }

    // 4. Sanitized Recent Ledger Rows (50 rows with full Inspector link IDs)
    const ledger = rangeTxs.slice(0, 50).map((t) => {
      const m = t.memberships || {};
      const u = m.users || {};
      const g = m.groups || {};
      const fullName = `${u.first_name || ""} ${u.last_name || ""}`.trim() || u.email || "Member";
      return {
        id: t.id,
        reference: `TX-${String(t.id).slice(0, 8).toUpperCase()}`,
        userId: u.id || m.user_id || null,
        memberName: fullName,
        memberAlias: u.nickname ? (u.nickname.startsWith("@") ? u.nickname : `@${u.nickname}`) : null,
        memberEmail: u.email || null,
        bankName: u.bank_name || "Bank",
        groupId: g.id || m.group_id || null,
        groupName: g.name || "Circle",
        cycleTurn: t.cycle_turn || 1,
        type: t.type,
        amount: Number(t.amount || 0),
        status: t.status,
        createdAt: t.created_at,
      };
    });

    // 5. Recent Mono/Activity Feed (top 8 events derived from live transactions)
    const liveFeed = allTxs.slice(0, 8).map((t) => {
      const u = t.memberships?.users || {};
      const g = t.memberships?.groups || {};
      const handle = u.nickname
        ? u.nickname.startsWith("@")
          ? u.nickname
          : `@${u.nickname}`
        : u.first_name || "Member";
      const eventName =
        t.type === "payout"
          ? t.status === "successful"
            ? "disbursement.settled"
            : "disbursement.pending"
          : t.status === "failed"
          ? "direct_debit.failed"
          : t.status === "pending"
          ? "direct_debit.pending"
          : "direct_debit.successful";

      return {
        id: t.id,
        userId: u.id || t.memberships?.user_id || null,
        event: eventName,
        detail: `${handle} • ₦${Number(t.amount || 0).toLocaleString()} • ${g.name || "Circle"}`,
        bank: u.bank_name || "Mono",
        status: t.status,
        createdAt: t.created_at,
      };
    });

    const openModerationReports = (modReportsRes as any)?.count || 0;
    const failedRecentAll = allTxs.filter((t) => t.type === "contribution" && t.status === "failed").length;

    return NextResponse.json({
      success: true,
      range,
      generatedAt: new Date().toISOString(),
      kpis: {
        actualCashCollected,
        activeEscrowPending,
        totalDisbursed,
        realizedNetRevenue,
        realizedFeeEstimate,
        realizedPenalties,
        sweepSuccessRate,
        successfulDebitsCount: successfulContribs.length,
        failedDebitsCount: failedContribs.length,
        totalUsers: usersCountRes.count || authUsers.length,
        activeGroupsCount: activeGroups.length,
        pendingGroupsCount: pendingGroups.length,
        completedGroupsCount: completedGroups.length,
        totalGroupsCount: allGroups.length,
        approvedMandates,
      },
      actionInbox: {
        pendingPayoutsCount: pendingPayouts.length,
        failedDebitsCount: failedRecentAll,
        reauthRequiredCount,
        staleAwaitingMandates,
        openModerationReports,
        pendingKycCount: pendingKycRes.count || 0,
        pendingContribsCount: pendingContribs.length,
      },
      sidebarBadges: {
        activeGroups: activeGroups.length,
        monoAlerts: failedRecentAll + reauthRequiredCount,
        pendingPayouts: pendingPayouts.length + pendingContribs.length,
        openReports: openModerationReports,
      },
      cashflowSeries: dayBuckets,
      liveFeed,
      ledger,
    });
  } catch (err: any) {
    console.error("GET /api/admin/overview error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load admin overview." },
      { status: 500 }
    );
  }
}
