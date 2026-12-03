import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { sendEmail } from "@/utils/resend";
import { getContributionReceiptEmailTemplate } from "@/utils/emailTemplates";
import { requireUser } from "@/utils/authHelpers";
import { initiateMonoDirectDebit } from "@/utils/mono";
import { resolveUserEffectiveFeePct } from "@/utils/referralTiers";

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const userId = user.id;

    const body = await req.json().catch(() => ({}));
    const { groupId, currentTurn, method } = body;

    const turnNum = Number(currentTurn);
    if (!groupId || !Number.isInteger(turnNum) || turnNum < 1) {
      return NextResponse.json({ error: "Valid groupId and currentTurn are required." }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();

    // 1. Locate active membership for this authenticated user in the circle
    const { data: memberRecord, error: memError } = await supabaseAdmin
      .from("memberships")
      .select("id, user_id, group_id, status")
      .eq("group_id", groupId)
      .eq("user_id", userId)
      .eq("status", "active")
      .maybeSingle();

    if (memError || !memberRecord) {
      return NextResponse.json({ error: "Active circle membership not found." }, { status: 404 });
    }

    // 2. Fetch authoritative Circle pricing (NEVER trust client-supplied amount!)
    const { data: group } = await supabaseAdmin
      .from("groups")
      .select("id, name, admin_id, contribution_amount, frequency, status")
      .eq("id", groupId)
      .maybeSingle();

    if (!group || group.status !== "active") {
      return NextResponse.json({ error: "Circle is not active." }, { status: 400 });
    }

    const baseContribution = Number(group.contribution_amount || 0);
    if (baseContribution <= 0) {
      return NextResponse.json({ error: "Invalid circle contribution amount." }, { status: 400 });
    }

    // Prevent duplicate pending or successful contributions for the same turn
    const { data: existingTx } = await supabaseAdmin
      .from("transactions")
      .select("id, status")
      .eq("membership_id", memberRecord.id)
      .eq("cycle_turn", turnNum)
      .eq("type", "contribution")
      .in("status", ["pending", "successful"])
      .maybeSingle();

    if (existingTx) {
      return NextResponse.json(
        {
          error:
            existingTx.status === "successful"
              ? `Your contribution for Turn ${turnNum} is already marked paid.`
              : `A contribution for Turn ${turnNum} is already pending confirmation.`,
        },
        { status: 409 }
      );
    }

    // Compute authoritative total debit (base contribution + automation fee)
    const isDaily = group.frequency === "daily";
    const isWeekly = group.frequency === "weekly";
    const feePct = await resolveUserEffectiveFeePct(supabaseAdmin, userId, null);
    const automationFee = isDaily
      ? 100
      : isWeekly
      ? 300
      : Math.round((baseContribution * feePct) / 100);
    const authoritativeTotal = baseContribution + automationFee;

    // Case A: Manual Bank Transfer Submission (Strictly status: "pending" for Admin review)
    if (method === "transfer") {
      const { data: tx, error: txError } = await supabaseAdmin
        .from("transactions")
        .insert({
          membership_id: memberRecord.id,
          amount: baseContribution,
          type: "contribution",
          status: "pending",
          cycle_turn: turnNum,
        })
        .select("id")
        .single();

      if (txError) throw new Error(txError.message);

      if (group.admin_id) {
        await supabaseAdmin.from("notifications").insert({
          user_id: group.admin_id,
          title: "Manual Transfer Submitted",
          message: `A member reported a manual bank transfer of ₦${baseContribution.toLocaleString()} for Turn ${turnNum} in ${group.name}. Please verify and confirm.`,
          type: "info",
        });
      }

      return NextResponse.json({
        success: true,
        status: "pending",
        transactionId: tx?.id,
        message: "Manual transfer submitted for Admin review.",
      });
    }

    // Case B: Auto-Debit — MUST execute a real verified Mono Direct Debit (never self-credit!)
    const mandateId = user.user_metadata?.mono_mandate_id;
    const mandateApproved =
      user.user_metadata?.mono_mandate_status === "approved" ||
      user.user_metadata?.mono_mandate_approved === true;

    if (!mandateId || !mandateApproved) {
      return NextResponse.json(
        {
          error:
            "No active approved Mono Direct Debit mandate found. Please authorize your mandate or submit a manual bank transfer.",
        },
        { status: 400 }
      );
    }

    const reference = `cnt${Date.now().toString().slice(-8)}${Math.random().toString(36).slice(2, 6)}`
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 24);

    // Pre-debit atomic lock row ('pending') BEFORE calling Mono
    let lockRes = await supabaseAdmin
      .from("transactions")
      .insert({
        membership_id: memberRecord.id,
        amount: authoritativeTotal,
        type: "contribution",
        status: "pending",
        cycle_turn: turnNum,
        reference,
      })
      .select("id")
      .single();

    if (lockRes.error && lockRes.error.code === "42703") {
      lockRes = await supabaseAdmin
        .from("transactions")
        .insert({
          membership_id: memberRecord.id,
          amount: authoritativeTotal,
          type: "contribution",
          status: "pending",
          cycle_turn: turnNum,
        })
        .select("id")
        .single();
    }

    if (lockRes.error) {
      if (lockRes.error.code === "23505") {
        return NextResponse.json(
          { error: "A contribution for this turn is already in progress." },
          { status: 409 }
        );
      }
      throw new Error(lockRes.error.message);
    }

    const lockTxId = lockRes.data.id;

    // Execute live Mono Direct Debit
    const debitResult = await initiateMonoDirectDebit({
      mandateId,
      amount: authoritativeTotal,
      narration: `Àjọṣe Contribution Turn ${turnNum} - ${group.name.slice(0, 15)}`,
      reference,
    });

    if (!debitResult.success) {
      await supabaseAdmin
        .from("transactions")
        .update({ status: "failed" })
        .eq("id", lockTxId);

      return NextResponse.json(
        {
          error:
            debitResult.message ||
            "Mono direct debit could not be completed. Please submit a manual transfer instead.",
        },
        { status: 402 }
      );
    }

    // Mark pre-reserved lock row as successful ONLY after verified Mono response
    await supabaseAdmin
      .from("transactions")
      .update({ status: "successful" })
      .eq("id", lockTxId);

    const { data: profile } = await supabaseAdmin
      .from("users")
      .select("credit_score, first_name, last_name, email")
      .eq("id", userId)
      .maybeSingle();

    if (profile) {
      await supabaseAdmin
        .from("users")
        .update({ credit_score: Math.min(100, (profile.credit_score ?? 60) + 5) })
        .eq("id", userId);

      if (profile.email) {
        try {
          await sendEmail({
            to: profile.email,
            subject: `Contribution Payment Receipt - ₦${authoritativeTotal.toLocaleString()}`,
            html: getContributionReceiptEmailTemplate({
              userName: profile.first_name || "Member",
              groupName: group.name || "Àjọ Circle",
              amount: authoritativeTotal,
              reference,
              date: new Date().toLocaleString(),
            }),
          });
        } catch (emailErr) {
          console.warn("Could not dispatch contribution receipt email:", emailErr);
        }
      }
    }

    if (group.admin_id) {
      await supabaseAdmin.from("notifications").insert({
        user_id: group.admin_id,
        title: "New Contribution Received",
        message: `Auto-debit sweep succeeded: ₦${authoritativeTotal.toLocaleString()} deposited for Turn ${turnNum} in ${group.name}.`,
        type: "success",
      });
    }

    return NextResponse.json({
      success: true,
      status: "successful",
      transactionId: lockTxId,
      reference,
      message: "Contribution debited and verified via Mono.",
    });
  } catch (error: any) {
    console.error("Contribute error:", error);
    const message = error?.message || "Failed to process contribution";
    const status = message.toLowerCase().includes("unauthorized")
      ? 401
      : message.toLowerCase().includes("forbidden")
      ? 403
      : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
