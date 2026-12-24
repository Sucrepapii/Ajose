 import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";

import { createClient } from "@/utils/supabase/server";

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized. You must be logged in." }, { status: 401 });
    }

    const body = await req.json();
    const { transactionId, action, groupId, currentTurn, memberUserId, amount, memberName } = body;

    if (!transactionId || !action || !groupId) {
      return NextResponse.json({ error: "Missing required fields." }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();

    // Verify caller is group admin
    const { data: groupRecord } = await supabaseAdmin
      .from("groups")
      .select("admin_id")
      .eq("id", groupId)
      .single();

    if (!groupRecord || groupRecord.admin_id !== user.id) {
      return NextResponse.json({ error: "Forbidden. Only the group admin can confirm transfers." }, { status: 403 });
    }

    // Verify the transaction actually belongs to a membership in THIS group (prevents cross-group IDOR)
    const { data: txRecord } = await supabaseAdmin
      .from("transactions")
      .select("id, status, type, amount, cycle_turn, membership_id, memberships!inner(id, group_id, user_id)")
      .eq("id", transactionId)
      .maybeSingle();

    const txMembership = Array.isArray((txRecord as any)?.memberships)
      ? (txRecord as any).memberships[0]
      : (txRecord as any)?.memberships;

    if (!txRecord || !txMembership || txMembership.group_id !== groupId) {
      return NextResponse.json({ error: "Transaction not found in this circle." }, { status: 404 });
    }

    if (txRecord.type !== "contribution") {
      return NextResponse.json({ error: "Only contribution transfers can be reviewed here." }, { status: 400 });
    }

    if (txRecord.status !== "pending") {
      return NextResponse.json({ error: "Transaction is already processed." }, { status: 400 });
    }

    const authoritativeMemberUserId: string | null = txMembership.user_id || null;
    const authoritativeTurn = txRecord.cycle_turn ?? Number(currentTurn || 1);
    const authoritativeAmount = Number(txRecord.amount ?? amount ?? 0);

    if (action === "confirm") {
      // 1. Atomically update this pending transaction status to 'successful'
      const { data: updatedTx, error: updateError } = await supabaseAdmin
        .from("transactions")
        .update({ status: "successful" })
        .eq("id", transactionId)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();

      if (updateError) {
        throw new Error(updateError.message);
      }
      if (!updatedTx) {
        return NextResponse.json({ error: "Transaction was already processed." }, { status: 409 });
      }

      // 2. Clear any prior failed debit transaction for this turn and membership
      await supabaseAdmin
        .from("transactions")
        .delete()
        .eq("membership_id", txRecord.membership_id)
        .eq("cycle_turn", authoritativeTurn)
        .eq("type", "contribution")
        .eq("status", "failed");

      // 3. Restore credit score penalty (+10) for the authoritative transaction owner only
      if (authoritativeMemberUserId) {
        const { data: profile } = await supabaseAdmin
          .from("users")
          .select("credit_score")
          .eq("id", authoritativeMemberUserId)
          .maybeSingle();

        if (profile) {
          await supabaseAdmin
            .from("users")
            .update({ credit_score: Math.min(100, (profile.credit_score ?? 60) + 10) })
            .eq("id", authoritativeMemberUserId);
        }

        // 4. Send in-app notification to member
        await supabaseAdmin.from("notifications").insert({
          user_id: authoritativeMemberUserId,
          title: "Manual Transfer Confirmed!",
          message: `Your manual contribution of ₦${authoritativeAmount.toLocaleString()} for Turn ${authoritativeTurn} was verified and confirmed by the Admin. Trust Score penalty restored!`,
          type: "success"
        });
      }

      return NextResponse.json({
        success: true,
        message: `Contribution confirmed for ${memberName || 'member'}! Turn ledger updated.`
      });
    }

    if (action === "reject") {
      // 1. Atomically mark pending transaction as failed
      const { data: updatedTx, error: updateError } = await supabaseAdmin
        .from("transactions")
        .update({ status: "failed" })
        .eq("id", transactionId)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();

      if (updateError) {
        throw new Error(updateError.message);
      }
      if (!updatedTx) {
        return NextResponse.json({ error: "Transaction was already processed." }, { status: 409 });
      }

      // 2. Notify authoritative member
      if (authoritativeMemberUserId) {
        await supabaseAdmin.from("notifications").insert({
          user_id: authoritativeMemberUserId,
          title: "Transfer Not Received",
          message: `The Group Admin could not verify your transfer of ₦${authoritativeAmount.toLocaleString()} for Turn ${authoritativeTurn}. Please verify with your bank and retry.`,
          type: "error"
        });
      }

      return NextResponse.json({
        success: true,
        message: `Transfer marked as unverified/rejected.`
      });
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });

  } catch (error: any) {
    console.error("Confirm transfer error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to process transfer review" },
      { status: 500 }
    );
  }
}
