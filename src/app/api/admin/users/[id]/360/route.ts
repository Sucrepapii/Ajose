import { NextRequest, NextResponse } from "next/server";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { createAdminClient } from "@/utils/supabase/admin";
import { clearFailedLoginAttempts } from "@/utils/security/accountLockout";
import { logAdminAction } from "@/utils/adminAudit";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/users/[id]/360
 * Full 360° profile for the Slide-Over User Inspector Drawer.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSuperAdminSession();
    if (!session.isAuthenticated) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role === "Event Partner") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await context.params;
    const supabase = createAdminClient();

    const [profileRes, authRes, membershipsRes, auditRes] = await Promise.all([
      supabase
        .from("users")
        .select("*")
        .eq("id", id)
        .maybeSingle(),
      supabase.auth.admin.getUserById(id).catch(() => ({ data: { user: null } })),
      supabase
        .from("memberships")
        .select(`
          id, role, status, payout_turn, created_at,
          groups ( id, name, status, contribution_amount, max_members, frequency )
        `)
        .eq("user_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("admin_audit_logs")
        .select("id, actor_email, actor_role, action, reason, created_at")
        .eq("target_type", "user")
        .eq("target_id", id)
        .order("created_at", { ascending: false })
        .limit(10)
        .then((r) => r, () => ({ data: [] })),
    ]);

    const profile = profileRes.data;
    const authUser = authRes?.data?.user;

    if (!profile && !authUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const memberships = membershipsRes.data || [];
    const membershipIds = memberships.map((m: any) => m.id);

    const { data: txs } = membershipIds.length > 0
      ? await supabase
          .from("transactions")
          .select("id, membership_id, amount, type, status, cycle_turn, created_at")
          .in("membership_id", membershipIds)
          .order("created_at", { ascending: false })
          .limit(20)
      : { data: [] };

    const meta = authUser?.user_metadata || {};

    return NextResponse.json({
      success: true,
      user: {
        id,
        firstName: profile?.first_name || meta.first_name || "",
        lastName: profile?.last_name || meta.last_name || "",
        fullName:
          `${profile?.first_name || meta.first_name || ""} ${profile?.last_name || meta.last_name || ""}`.trim() ||
          profile?.email ||
          authUser?.email ||
          "Member",
        alias: profile?.nickname
          ? profile.nickname.startsWith("@")
            ? profile.nickname
            : `@${profile.nickname}`
          : null,
        email: profile?.email || authUser?.email || "",
        phone: profile?.phone || meta.phone || "",
        bvnVerified: Boolean(profile?.bvn_verified),
        bvnSecurity: {
          failedAttempts: Number(meta.bvn_failed_attempts || 0),
          locked: Boolean(meta.bvn_locked_at || Number(meta.bvn_failed_attempts || 0) >= 2),
          lockedAt: meta.bvn_locked_at || null,
          lastFailedReason: meta.bvn_last_failed_reason || null,
          distinctProbesToday: Array.isArray(meta.bvn_distinct_hashes_today)
            ? meta.bvn_distinct_hashes_today.length
            : 0,
        },
        creditScore: profile?.credit_score ?? 60,
        status: profile?.status || "active",
        bankName: profile?.bank_name || null,
        accountNumber: profile?.account_number || null,
        accountName: profile?.account_name || null,
        createdAt: profile?.created_at || authUser?.created_at || null,
        mono: {
          mandateId: meta.mono_mandate_id || null,
          mandateStatus: meta.mono_mandate_status || (meta.mono_mandate_approved ? "approved" : "none"),
          accountId: meta.mono_account_id || null,
          syncStatus: meta.mono_sync_status || "UNKNOWN",
          reauthRequired: Boolean(
            meta.mono_reauth_required || meta.mono_sync_status === "REAUTHORISATION_REQUIRED"
          ),
          customFeePct:
            typeof meta.custom_platform_fee_pct === "number" ? meta.custom_platform_fee_pct : null,
        },
      },
      circles: memberships.map((m: any) => ({
        membershipId: m.id,
        role: m.role,
        status: m.status,
        payoutTurn: m.payout_turn,
        groupId: m.groups?.id,
        groupName: m.groups?.name || "Circle",
        groupStatus: m.groups?.status || "active",
        contributionAmount: Number(m.groups?.contribution_amount || 0),
        maxMembers: m.groups?.max_members || 1,
        frequency: m.groups?.frequency || "monthly",
      })),
      transactions: (txs || []).map((t: any) => ({
        id: t.id,
        reference: `TX-${String(t.id).slice(0, 8).toUpperCase()}`,
        amount: Number(t.amount || 0),
        type: t.type,
        status: t.status,
        cycleTurn: t.cycle_turn,
        createdAt: t.created_at,
      })),
      auditLogs: (auditRes as any)?.data || [],
    });
  } catch (err: any) {
    console.error("GET /api/admin/users/[id]/360 error:", err);
    return NextResponse.json({ error: err.message || "Failed to load 360° profile." }, { status: 500 });
  }
}

/**
 * POST /api/admin/users/[id]/360
 * Executes audited 1-click admin operations on a user from the 360° Drawer.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSuperAdminSession();
    if (!session.isAuthenticated) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role === "Event Partner" || session.role === "Support Auditor") {
      return NextResponse.json({ error: "Forbidden: read-only or partner role cannot mutate accounts." }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const reason = String(body.reason || "").trim().slice(0, 280);
    const supabase = createAdminClient();

    const { data: userRow } = await supabase
      .from("users")
      .select("id, email, first_name, last_name, nickname, status")
      .eq("id", id)
      .maybeSingle();

    const { data: authRes } = await supabase.auth.admin.getUserById(id);
    const authUser = authRes?.user;

    if (!userRow && !authUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const targetEmail = userRow?.email || authUser?.email || "";
    const targetLabel = userRow?.nickname || targetEmail || id;

    if (action === "clear_lockout") {
      if (targetEmail) {
        await clearFailedLoginAttempts(targetEmail);
      }
      await logAdminAction({
        session,
        action: "user.clear_lockout",
        targetType: "user",
        targetId: id,
        targetLabel,
        reason: reason || "Cleared failed login lockout from 360° Inspector",
      });
      return NextResponse.json({ success: true, message: "Account login lockout cleared." });
    }

    if (action === "unlock_bvn_lockout") {
      const existingMeta = authUser?.user_metadata || {};
      await supabase.auth.admin.updateUserById(id, {
        user_metadata: {
          ...existingMeta,
          bvn_failed_attempts: 0,
          bvn_locked_at: null,
          bvn_last_failed_reason: null,
          bvn_last_failed_at: null,
          bvn_distinct_hashes_today: [],
          bvn_attempts_date: null,
          bvn_active_session_id: null,
          bvn_active_session_hash: null,
          bvn_unlocked_by: session.user?.email || "admin@ajose.ng",
          bvn_unlocked_at: new Date().toISOString(),
        },
      });

      try {
        await supabase.from("notifications").insert({
          user_id: id,
          title: "BVN Verification Unlocked",
          message:
            "Àjọṣe Operations has unlocked BVN verification on your account. Please log in and complete your BVN OTP check using your own 11-digit BVN.",
          type: "info",
        });
      } catch {}

      await logAdminAction({
        session,
        action: "user.unlock_bvn_lockout",
        targetType: "user",
        targetId: id,
        targetLabel,
        reason: reason || "Unlocked 2-strike BVN verification lockout",
      });

      return NextResponse.json({
        success: true,
        message: "BVN verification lockout cleared — member can now retry with 2 fresh attempts.",
      });
    }

    if (action === "send_reauth_alert") {
      await supabase.from("notifications").insert({
        user_id: id,
        title: "⚠️ Bank Mandate / Session Renewal Needed",
        message:
          reason ||
          "Àjọṣe Operations noticed your bank connection needs a quick re-authorization. Please visit Verify Identity to renew your session and keep auto-debits uninterrupted.",
        type: "warning",
      });

      await logAdminAction({
        session,
        action: "mono.send_reauth_alert",
        targetType: "user",
        targetId: id,
        targetLabel,
        reason: reason || "Sent bank re-authorization reminder",
      });
      return NextResponse.json({ success: true, message: "Bank re-authorization alert sent to user." });
    }

    if (action === "update_custom_fee") {
      const feeNum = body.feePct === null || body.feePct === "" ? null : Number(body.feePct);
      if (feeNum !== null && (!Number.isFinite(feeNum) || feeNum < 0 || feeNum > 5)) {
        return NextResponse.json({ error: "Custom fee must be between 0% and 5%." }, { status: 400 });
      }

      const existingMeta = authUser?.user_metadata || {};
      const nextMeta = { ...existingMeta };
      if (feeNum === null) delete nextMeta.custom_platform_fee_pct;
      else nextMeta.custom_platform_fee_pct = Math.round(feeNum * 100) / 100;

      await supabase.auth.admin.updateUserById(id, { user_metadata: nextMeta });

      await logAdminAction({
        session,
        action: "user.update_custom_fee",
        targetType: "user",
        targetId: id,
        targetLabel,
        reason: reason || `Set custom fee override to ${feeNum === null ? "default" : `${feeNum}%`}`,
        metadata: { feePct: feeNum },
      });
      return NextResponse.json({
        success: true,
        message: feeNum === null ? "Custom fee reset to standard tier." : `Custom fee set to ${feeNum}%.`,
      });
    }

    if (action === "toggle_status") {
      const nextStatus = body.status === "suspended" ? "suspended" : "active";
      await supabase.from("users").update({ status: nextStatus }).eq("id", id);

      await logAdminAction({
        session,
        action: nextStatus === "suspended" ? "user.suspend" : "user.reinstate",
        targetType: "user",
        targetId: id,
        targetLabel,
        reason: reason || `Account status changed to ${nextStatus}`,
      });
      return NextResponse.json({
        success: true,
        status: nextStatus,
        message: nextStatus === "suspended" ? "User account suspended." : "User account reinstated.",
      });
    }

    return NextResponse.json({ error: "Unsupported 360° admin action." }, { status: 400 });
  } catch (err: any) {
    console.error("POST /api/admin/users/[id]/360 error:", err);
    return NextResponse.json({ error: err.message || "Action failed." }, { status: 500 });
  }
}
