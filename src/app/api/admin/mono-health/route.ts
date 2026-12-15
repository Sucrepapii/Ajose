import { NextResponse } from "next/server";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { createAdminClient } from "@/utils/supabase/admin";
import { getMonoGuardSnapshot } from "@/utils/monoGuard";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/mono-health
 * Powers the dedicated Mono & Auto-Sweep Control Plane (/admin/mono).
 */
export async function GET() {
  try {
    const session = await getSuperAdminSession();
    if (!session.isAuthenticated) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role === "Event Partner") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const supabase = createAdminClient();

    const [authUsersRes, dbUsersRes, failedTxsRes, pendingTxsRes, monoGuard] = await Promise.all([
      supabase.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      supabase
        .from("users")
        .select("id, first_name, last_name, nickname, email, bank_name, account_number, bvn_verified, credit_score"),
      supabase
        .from("transactions")
        .select(`
          id, amount, type, status, cycle_turn, created_at,
          memberships (
            user_id, group_id,
            groups ( id, name ),
            users ( id, first_name, last_name, nickname, email, bank_name )
          )
        `)
        .eq("status", "failed")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("transactions")
        .select(`
          id, amount, type, status, cycle_turn, created_at,
          memberships (
            user_id, group_id,
            groups ( id, name ),
            users ( id, first_name, last_name, nickname, bank_name )
          )
        `)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(50),
      getMonoGuardSnapshot(),
    ]);

    const dbUserMap = new Map((dbUsersRes.data || []).map((u: any) => [u.id, u]));
    const authUsers = authUsersRes.data?.users || [];

    const mandateSummary = {
      approved: 0,
      awaiting: 0,
      reauthRequired: 0,
      unlinked: 0,
    };

    const reauthList: any[] = [];
    const awaitingList: any[] = [];
    const bvnLockedList: any[] = [];

    for (const u of authUsers) {
      const meta = u.user_metadata || {};
      const dbU = dbUserMap.get(u.id);
      const name = `${dbU?.first_name || meta.first_name || ""} ${dbU?.last_name || meta.last_name || ""}`.trim() || u.email;
      const alias = dbU?.nickname ? (dbU.nickname.startsWith("@") ? dbU.nickname : `@${dbU.nickname}`) : null;

      if (!dbU?.bvn_verified && (meta.bvn_locked_at || Number(meta.bvn_failed_attempts || 0) >= 2)) {
        bvnLockedList.push({
          userId: u.id,
          name,
          alias,
          email: u.email,
          failedAttempts: Number(meta.bvn_failed_attempts || 0),
          lastReason: meta.bvn_last_failed_reason || "failed_verification",
          lockedAt: meta.bvn_locked_at || meta.bvn_last_failed_at || u.updated_at,
        });
      }

      if (meta.mono_reauth_required === true || meta.mono_sync_status === "REAUTHORISATION_REQUIRED") {
        mandateSummary.reauthRequired++;
        reauthList.push({
          userId: u.id,
          name,
          alias,
          email: u.email,
          bankName: dbU?.bank_name || "Bank",
          syncStatus: meta.mono_sync_status || "REAUTHORISATION_REQUIRED",
          flaggedAt: meta.mono_reauth_required_at || u.updated_at,
        });
      }

      if (meta.mono_mandate_status === "approved" || meta.mono_mandate_approved === true) {
        mandateSummary.approved++;
      } else if (meta.mono_mandate_status === "awaiting_authorization") {
        mandateSummary.awaiting++;
        awaitingList.push({
          userId: u.id,
          name,
          alias,
          email: u.email,
          bankName: dbU?.bank_name || "Bank",
          updatedAt: meta.mono_mandate_updated_at || u.updated_at,
        });
      } else {
        mandateSummary.unlinked++;
      }
    }

    const failedDebits = (failedTxsRes.data || []).map((t: any) => {
      const m = t.memberships || {};
      const u = m.users || {};
      const g = m.groups || {};
      return {
        id: t.id,
        reference: `TX-${String(t.id).slice(0, 8).toUpperCase()}`,
        userId: u.id || m.user_id || null,
        memberName: `${u.first_name || ""} ${u.last_name || ""}`.trim() || u.email || "Member",
        memberAlias: u.nickname ? (u.nickname.startsWith("@") ? u.nickname : `@${u.nickname}`) : null,
        bankName: u.bank_name || "Bank",
        groupId: g.id || m.group_id || null,
        groupName: g.name || "Circle",
        cycleTurn: t.cycle_turn || 1,
        amount: Number(t.amount || 0),
        type: t.type,
        createdAt: t.created_at,
      };
    });

    const pendingQueue = (pendingTxsRes.data || []).map((t: any) => {
      const m = t.memberships || {};
      const u = m.users || {};
      const g = m.groups || {};
      return {
        id: t.id,
        reference: `TX-${String(t.id).slice(0, 8).toUpperCase()}`,
        userId: u.id || m.user_id || null,
        memberName: `${u.first_name || ""} ${u.last_name || ""}`.trim() || "Member",
        memberAlias: u.nickname ? (u.nickname.startsWith("@") ? u.nickname : `@${u.nickname}`) : null,
        bankName: u.bank_name || "Bank",
        groupId: g.id || m.group_id || null,
        groupName: g.name || "Circle",
        cycleTurn: t.cycle_turn || 1,
        amount: Number(t.amount || 0),
        type: t.type,
        createdAt: t.created_at,
      };
    });

    const envStatus = {
      paymentsKeySet: Boolean(process.env.MONO_PAYMENTS_SECRET_KEY || process.env.LIVE_MONO_PAYMENTS_SECRET_KEY),
      lookupKeySet: Boolean(process.env.NEW_MONO_BVN_KEY || process.env.MONO_LOOKUP_SECRET_KEY || process.env.LIVE_MONO_LOOKUP_SECRET_KEY),
      connectKeySet: Boolean(process.env.MONO_CONNECT_SECRET_KEY || process.env.MONO_SECRET_KEY),
      webhookSecretSet: Boolean(process.env.MONO_WEBHOOK_SECRET),
    };

    return NextResponse.json({
      success: true,
      envStatus,
      monoGuard,
      mandateSummary,
      reauthList,
      awaitingList,
      bvnLockedList,
      failedDebits,
      pendingQueue,
    });
  } catch (err: any) {
    console.error("GET /api/admin/mono-health error:", err);
    return NextResponse.json({ error: err.message || "Failed to load Mono health." }, { status: 500 });
  }
}
