import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { sendPreDebitReminderEmail } from "@/utils/resend";
import { verifyCronAuth } from "@/utils/cronAuth";
import { resolveUserEffectiveFeePct } from "@/utils/referralTiers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 24-Hour Pre-Debit Auto-Debit Reminder Cron Route
 *
 * Runs daily (via cron or on-demand trigger) to alert members 1 day before
 * automated sweep day. Sends high-priority email + in-app notification to
 * ensure accounts are funded and prevent failed mandate penalties.
 */
export async function GET(req: NextRequest) {
  return handlePreDebitReminders(req);
}

export async function POST(req: NextRequest) {
  return handlePreDebitReminders(req);
}

async function handlePreDebitReminders(req: NextRequest) {
  try {
    const specificGroupId = req.nextUrl.searchParams.get("groupId");
    let isAuthorized = verifyCronAuth(req);

    // Authenticated SuperAdmin check via session
    if (!isAuthorized) {
      try {
        const { getSuperAdminSession } = await import("@/utils/adminAuth");
        const adminSession = await getSuperAdminSession();
        if (adminSession.isAuthenticated && adminSession.isSuperAdmin) {
          isAuthorized = true;
        }
      } catch {}
    }

    // Authenticated Admin of specific circle
    if (!isAuthorized && specificGroupId) {
      try {
        const { createClient } = await import("@/utils/supabase/server");
        const supabaseUser = await createClient();
        const { data: { user } } = await supabaseUser.auth.getUser();
        if (user) {
          const adminSupabase = createAdminClient();
          const { data: grp } = await adminSupabase
            .from("groups")
            .select("admin_id")
            .eq("id", specificGroupId)
            .maybeSingle();

          if (grp && grp.admin_id === user.id) {
            isAuthorized = true;
          }
        }
      } catch {}
    }

    if (!isAuthorized) {
      return NextResponse.json({ error: "Unauthorized. Valid cron secret or group admin session required." }, { status: 401 });
    }

    const supabase = createAdminClient();

    // Fetch active groups (without nonexistent current_turn column)
    let query = supabase
      .from("groups")
      .select(`
        id,
        name,
        contribution_amount,
        max_members,
        frequency,
        status,
        admin_id,
        admin_commission_pct
      `)
      .eq("status", "active");

    if (specificGroupId) {
      query = query.eq("id", specificGroupId);
    }

    const { data: activeGroups, error: groupsErr } = await query;
    if (groupsErr) {
      throw new Error(`Failed to fetch active groups: ${groupsErr.message}`);
    }

    if (!activeGroups || activeGroups.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No active groups for pre-debit reminders.",
        remindersSent: 0,
        groupsProcessed: 0,
      });
    }

    const results: any[] = [];
    let totalReminded = 0;

    // Calculate tomorrow's formatted date
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const formattedDueDate = tomorrow.toLocaleDateString("en-NG", {
      weekday: "long",
      year: "numeric",
      month: "short",
      day: "numeric",
    });

    for (const group of activeGroups) {
      // 1. Fetch contributing members with contact info first (needed to resolve membership_ids for transactions)
      const { data: members, error: membersErr } = await supabase
        .from("memberships")
        .select(`
          id,
          user_id,
          role,
          payout_turn,
          status,
          users (
            id,
            email,
            first_name,
            last_name,
            nickname,
            phone,
            auto_sweep_enabled
          )
        `)
        .eq("group_id", group.id)
        .eq("status", "active");

      if (membersErr || !members) continue;

      const memberIds = members.map((m: any) => m.id);

      // Derive current turn from completed payout transactions using valid membership_id & transaction_status enum
      const { data: payouts } = memberIds.length > 0
        ? await supabase
            .from("transactions")
            .select("cycle_turn")
            .in("membership_id", memberIds)
            .eq("type", "payout")
            .eq("status", "successful")
        : { data: [] };

      const maxPaidTurn = (payouts || []).reduce((max: number, p: any) => Math.max(max, p.cycle_turn || 0), 0);
      const currentTurn = (group as any).current_turn || (maxPaidTurn + 1);

      // Skip completed circles
      if (currentTurn > (group.max_members || 1)) continue;

      // Fetch group admin custom fee override if configured (stored in auth user_metadata)
      let adminCustomFeePct: number | null = null;
      if (group.admin_id) {
        try {
          const { data: adminAuth } = await supabase.auth.admin.getUserById(group.admin_id);
          const authFee = adminAuth?.user?.user_metadata?.custom_platform_fee_pct;
          if (typeof authFee === "number" && authFee >= 0) {
            adminCustomFeePct = authFee;
          }
        } catch {}
      }

      // 2. Fetch existing pending or successful contributions for this turn (valid transaction_status enum)
      const { data: paidTxs } = memberIds.length > 0
        ? await supabase
            .from("transactions")
            .select("membership_id")
            .in("membership_id", memberIds)
            .eq("cycle_turn", currentTurn)
            .eq("type", "contribution")
            .in("status", ["pending", "successful"])
        : { data: [] };

      const paidMemberIds = new Set((paidTxs || []).map((t: any) => t.membership_id));

      // Filter members who owe contribution for this turn
      // Note: non-contributing pure admins (payout_turn === null) do not pay
      const unpaidMembers = members.filter((m: any) => {
        if (m.role === "admin" && m.payout_turn === null) return false;
        return !paidMemberIds.has(m.id);
      });

      const groupRemindedMembers: string[] = [];
      const notificationsToInsert: any[] = [];
      const emailPromises: Promise<any>[] = [];

      for (const m of unpaidMembers) {
        const u = m.users as any;
        if (!u) continue;

        const userName = `${u.first_name || ""} ${u.last_name || ""}`.trim() || u.nickname || "Valued Member";
        const userEmail = u.email;

        const isDaily = group.frequency === "daily";
        const isWeekly = group.frequency === "weekly";

        let userMetaFee: number | null = null;
        try {
          const { data: authUser } = await supabase.auth.admin.getUserById(u.id);
          const rawFee = authUser?.user?.user_metadata?.custom_platform_fee_pct;
          if (typeof rawFee === "number" && rawFee >= 0) {
            userMetaFee = rawFee;
          }
        } catch {}

        const baseOverride = userMetaFee !== null ? userMetaFee : adminCustomFeePct;
        const feePct = await resolveUserEffectiveFeePct(supabase, u.id, baseOverride);

        const automationFee = isDaily ? 100 : isWeekly ? 300 : Math.round(((group.contribution_amount || 0) * feePct) / 100);
        const totalDebitAmount = (group.contribution_amount || 0) + automationFee;

        // Queue in-app notification for bulk insert
        notificationsToInsert.push({
          user_id: u.id,
          title: `Auto-Debit Tomorrow: ₦${totalDebitAmount.toLocaleString()}`,
          message: `Your scheduled auto-debit of ₦${totalDebitAmount.toLocaleString()} (₦${(group.contribution_amount || 0).toLocaleString()} contribution${automationFee > 0 ? ` + ₦${automationFee} automation charge` : ""}) for "${group.name}" is tomorrow (${formattedDueDate}). Please ensure your account is funded.`,
          type: "warning",
        });

        // Queue email notification for concurrent execution (P5 fix)
        if (userEmail && userEmail.includes("@")) {
          emailPromises.push(
            sendPreDebitReminderEmail({
              to: userEmail,
              userName,
              groupName: group.name,
              amount: totalDebitAmount,
              dueDate: formattedDueDate,
              frequency: group.frequency || "monthly",
            }).catch(err => console.warn(`Failed sending pre-debit email to ${userEmail}:`, err))
          );
        }

        groupRemindedMembers.push(userName);
        totalReminded++;
      }

      if (notificationsToInsert.length > 0) {
        await supabase.from("notifications").insert(notificationsToInsert);
      }
      
      if (emailPromises.length > 0) {
        await Promise.allSettled(emailPromises);
      }

      results.push({
        groupId: group.id,
        groupName: group.name,
        frequency: group.frequency,
        currentTurn,
        remindedCount: groupRemindedMembers.length,
        members: groupRemindedMembers,
      });
    }

    return NextResponse.json({
      success: true,
      message: `Successfully processed pre-debit reminders for ${activeGroups.length} groups.`,
      groupsProcessed: activeGroups.length,
      totalRemindersSent: totalReminded,
      results,
    });
  } catch (error: any) {
    console.error("Pre-debit reminder cron failed:", error);
    return NextResponse.json({ error: error.message || "Pre-debit reminder execution failed." }, { status: 500 });
  }
}
