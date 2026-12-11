import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { initiateMonoDirectDebit, initiatePayoutWithMono, getBankCode } from "@/utils/mono";

export async function POST(req: Request) {
  try {
    const { groupId, membershipId, fineAmount: customFine, reason } = await req.json();

    if (!groupId || !membershipId) {
      return NextResponse.json(
        { error: "groupId and membershipId are required" },
        { status: 400 }
      );
    }

    // 1. Authenticate requesting user
    const supabaseUser = await createClient();
    const { data: { user } } = await supabaseUser.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized. Please log in." },
        { status: 401 }
      );
    }

    const supabaseAdmin = createAdminClient();

    // 2. Verify requesting user is the Group Admin
    const { data: group, error: groupErr } = await supabaseAdmin
      .from("groups")
      .select("*")
      .eq("id", groupId)
      .single();

    if (groupErr || !group) {
      return NextResponse.json({ error: "Group not found." }, { status: 404 });
    }

    const { data: adminMembership } = await supabaseAdmin
      .from("memberships")
      .select("role")
      .eq("group_id", groupId)
      .eq("user_id", user.id)
      .maybeSingle();

    const isAdmin = adminMembership?.role === "admin" || group.admin_id === user.id;
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Only the group Admin trustee can remove members." },
        { status: 403 }
      );
    }

    // 3. Fetch target membership
    const { data: targetMember, error: memberErr } = await supabaseAdmin
      .from("memberships")
      .select("*, users(*)")
      .eq("id", membershipId)
      .eq("group_id", groupId)
      .single();

    if (memberErr || !targetMember) {
      return NextResponse.json({ error: "Member not found in this group." }, { status: 404 });
    }

    if (targetMember.role === "admin") {
      return NextResponse.json(
        { error: "Cannot remove the Admin trustee of the group." },
        { status: 400 }
      );
    }

    const isCycleActive = group.status === "active";

    // Derive current turn accurately from completed payouts (groups table has no current_turn column)
    const { data: allGroupMembers } = await supabaseAdmin
      .from("memberships")
      .select("id, role, user_id")
      .eq("group_id", groupId);
    const allMemberIds = (allGroupMembers || []).map((m: any) => m.id);
    const { data: completedPayouts } = allMemberIds.length > 0
      ? await supabaseAdmin
          .from("transactions")
          .select("cycle_turn")
          .in("membership_id", allMemberIds)
          .eq("type", "payout")
          .eq("status", "successful")
      : { data: [] };
    const maxPaidTurn = (completedPayouts || []).reduce((max: number, p: any) => Math.max(max, p.cycle_turn || 0), 0);
    const currentTurn = maxPaidTurn + 1;
    const memberTurn = targetMember.payout_turn || 1;
    const hasAlreadyCollected = memberTurn < currentTurn;

    // SCENARIO 1: Cycle has NOT started (pending) -> Remove cleanly, NO FINE
    if (!isCycleActive) {
      const { error: deleteErr } = await supabaseAdmin
        .from("memberships")
        .delete()
        .eq("id", membershipId);

      if (deleteErr) throw deleteErr;

      // Re-index remaining members payout turns cleanly
      const { data: remainingMembers } = await supabaseAdmin
        .from("memberships")
        .select("id, payout_turn")
        .eq("group_id", groupId)
        .neq("role", "admin")
        .order("payout_turn", { ascending: true });

      if (remainingMembers && remainingMembers.length > 0) {
        for (let i = 0; i < remainingMembers.length; i++) {
          await supabaseAdmin
            .from("memberships")
            .update({ payout_turn: i + 1 })
            .eq("id", remainingMembers[i].id);
        }
      }

      return NextResponse.json({
        success: true,
        isMidCycle: false,
        fineApplied: 0,
        message: `Member removed from roster before cycle launch. No fines or penalties applied.`
      });
    }

    // SCENARIO 2: Cycle is ACTIVE (mid-cycle) -> Levy 15% Fine (10% Àjọṣe, 5% Admin)
    const contribAmount = group.contribution_amount || 50000;
    const adminShare = Math.round(contribAmount * 0.05);
    const platformShare = Math.round(contribAmount * 0.10);
    const fineToApply = adminShare + platformShare; // 15% total enforced from server policy (S13 fix)

    const actualAdminShare = adminShare;
    const actualPlatformShare = platformShare;

    // Resolve departing member's Mono mandate ID from auth metadata
    let memberMandateId: string | undefined = (targetMember.users as any)?.mono_mandate_id;
    if (!memberMandateId && targetMember.user_id) {
      try {
        const { data: authTarget } = await supabaseAdmin.auth.admin.getUserById(targetMember.user_id);
        memberMandateId = authTarget?.user?.user_metadata?.mono_mandate_id;
      } catch {}
    }

    const adminMembershipRow = (allGroupMembers || []).find((m: any) => m.role === "admin" || m.user_id === group.admin_id);

    // 1. Execute Mono Direct Debit for the 15% exit fine from the departing member
    let monoDebitResult: any = null;
    if (fineToApply > 0) {
      const debitRef = `ajosefine${groupId.replace(/-/g, "").slice(0, 6)}${Date.now().toString().slice(-6)}`;
      monoDebitResult = await initiateMonoDirectDebit({
        mandateId: memberMandateId,
        amount: fineToApply,
        narration: `Àjọṣe Mid-Cycle 15% Departure Fine (${group.name})`,
        reference: debitRef
      });

      // Record fine penalty transaction using valid schema (membership_id, cycle_turn, transaction_status enum)
      await supabaseAdmin.from("transactions").insert({
        membership_id: targetMember.id,
        amount: fineToApply,
        type: "penalty",
        status: monoDebitResult.success ? "successful" : "pending",
        cycle_turn: currentTurn
      });
    }

    // 2. Execute Mono Payout for the 5% Admin compensation share ONLY IF DEBIT SETTLES (S13 fix)
    let monoAdminPayoutResult: any = null;
    if (actualAdminShare > 0 && monoDebitResult?.success) {
      const { data: adminUser } = await supabaseAdmin
        .from("users")
        .select("first_name, last_name, bank_name, account_number, account_name")
        .eq("id", group.admin_id || user.id)
        .single();

      if (!adminUser?.account_number) {
        throw new Error("Admin has no bank account configured to receive the fine compensation.");
      }

      const payoutRef = `ajoseadm${groupId.replace(/-/g, "").slice(0, 8)}${Date.now().toString().slice(-6)}`;
      monoAdminPayoutResult = await initiatePayoutWithMono({
        recipientAccountNumber: adminUser.account_number,
        recipientBankCode: getBankCode(adminUser?.bank_name),
        amount: actualAdminShare,
        narration: `Àjọṣe Fine: 5% Admin Share (${group.name})`,
        reference: payoutRef
      });

      // Record Admin payout transaction in ledger using valid schema
      if (adminMembershipRow?.id) {
        await supabaseAdmin.from("transactions").insert({
          membership_id: adminMembershipRow.id,
          amount: actualAdminShare,
          type: "payout",
          status: monoAdminPayoutResult.success ? "successful" : "pending",
          cycle_turn: currentTurn
        });
      }
    }

    // 2. Adjust credit score
    // -50 points if already collected (material default); -25 points if leaving before turn
    const scorePenalty = hasAlreadyCollected ? 50 : 25;
    const currentScore = targetMember.users?.credit_score ?? 80;
    const newScore = Math.max(20, currentScore - scorePenalty);

    await supabaseAdmin
      .from("users")
      .update({ credit_score: newScore })
      .eq("id", targetMember.user_id);

    // 3. Send notification to user with specific wait-turn / payment terms
    const notifMessage = hasAlreadyCollected
      ? `You were removed from '${group.name}' after receiving your payout. A 15% breach fine of ₦${fineToApply.toLocaleString()} (10% to Àjọṣe, 5% to Admin) has been levied and your Mono mandate remains active for scheduled collections.`
      : `You exited '${group.name}' mid-cycle. A 15% departure fine of ₦${fineToApply.toLocaleString()} (10% to Àjọṣe, 5% to Admin) was levied. Per Àjọṣe rules, you must wait until Turn ${memberTurn} to collect your reconciled past contributions minus the fine.`;

    await supabaseAdmin.from("notifications").insert({
      user_id: targetMember.user_id,
      title: "Mid-Cycle Exit Fine Levied (15%)",
      message: notifMessage,
      type: "warning"
    });

    // 4. Delete the membership so the turn slot is opened for an Admin replacement member
    const { error: deleteErr } = await supabaseAdmin
      .from("memberships")
      .delete()
      .eq("id", membershipId);

    if (deleteErr) throw deleteErr;

    return NextResponse.json({
      success: true,
      isMidCycle: true,
      hasAlreadyCollected,
      fineApplied: fineToApply,
      adminShare: actualAdminShare,
      platformShare: actualPlatformShare,
      vacatedTurn: memberTurn,
      mustWaitTurn: !hasAlreadyCollected,
      message: hasAlreadyCollected
        ? `Member removed mid-cycle. 15% fine of ₦${fineToApply.toLocaleString()} levied (10% to Àjọṣe, 5% to Admin). Defaulter owes remaining rounds.`
        : `Member removed mid-cycle. 15% fine of ₦${fineToApply.toLocaleString()} levied (10% to Àjọṣe, 5% to Admin). Member must wait until Turn ${memberTurn} to collect net funds. Turn ${memberTurn} is now open for replacement.`
    });

  } catch (err: any) {
    console.error("Remove member API error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to remove member." },
      { status: 500 }
    );
  }
}
