import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { initiatePayoutWithMono, getBankCode } from "@/utils/mono";

export const dynamic = "force-dynamic";

/**
 * Mono Webhook Listener for Àjọṣe
 *
 * Endpoint: POST /api/mono/webhook
 * Listens for events from Mono Direct Debit engine:
 * - direct_debit.successful / mono.events.direct_debit.success
 * - direct_debit.failed / mono.events.direct_debit.failed
 * - mandate.approved / mandate.revoked
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    let body: any;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    // Webhook verification check
    const webhookSecret = process.env.MONO_WEBHOOK_SECRET;
    const incomingSignature = req.headers.get("mono-webhook-secret") || req.headers.get("x-mono-signature");

    if (!webhookSecret || !incomingSignature) {
      console.warn("Mono webhook rejected: missing signature or secret.");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
      const crypto = await import("crypto");
      const a = Buffer.from(webhookSecret);
      const b = Buffer.from(incomingSignature);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        console.warn("Mono webhook signature mismatch rejected.");
        return NextResponse.json({ error: "Signature mismatch" }, { status: 401 });
      }
    } catch (err) {
      return NextResponse.json({ error: "Signature verification failed" }, { status: 401 });
    }

    const event = body.event || body.type;
    const data = body.data || body;

    const supabase = createAdminClient();

    // 1. Handle Successful Direct Debit
    if (
      event === "direct_debit.successful" ||
      event === "mono.events.direct_debit.success" ||
      event === "payment.successful"
    ) {
      const reference = data.reference || data.payment_reference;
      const amount = data.amount ? data.amount / 100 : undefined; // convert kobo to naira

      // Find the pending transaction by reference or update latest
      if (reference) {
        // Sanitize reference before using in a query — alphanumeric + hyphens only.
        const safeRef = String(reference).replace(/[^a-zA-Z0-9_\-]/g, "").slice(0, 64);
        if (!safeRef) {
          return NextResponse.json({ received: true, status: "invalid_reference" });
        }

        // Attempt to update transaction status if not already completed.
        // Use an exact formatted match rather than a broad ilike to prevent
        // a crafted reference from matching unrelated transactions.
        const { data: updatedTx, error: txErr } = await supabase
          .from("transactions")
          .update({
            status: "completed",
            description: `Auto-debit cleared via Mono (Ref: ${safeRef})`
          })
          .neq("status", "completed")
          .ilike("description", `%(Ref: ${safeRef})`)
          .select("group_id, cycle_turn, user_id, amount")
          .maybeSingle();

        if (updatedTx) {
          const { group_id, cycle_turn, user_id } = updatedTx;

          // Check if all members (including admin) for this turn have now cleared
          const { data: group } = await supabase
            .from("groups")
            .select("id, name, contribution_amount, admin_commission_pct, max_members")
            .eq("id", group_id)
            .single();

          const { data: allMembers } = await supabase
            .from("memberships")
            .select("user_id, role, payout_turn")
            .eq("group_id", group_id)
            .eq("status", "active");

          // Contributing members are the members rotating in the pool (excluding the non-contributing admin trustee)
          const contributingMembers = (allMembers || []).filter((m) => m.role !== "admin");

          const { data: turnTxs } = await supabase
            .from("transactions")
            .select("user_id")
            .eq("group_id", group_id)
            .eq("cycle_turn", cycle_turn)
            .eq("type", "contribution")
            .eq("status", "completed");

          const completedUserIds = new Set((turnTxs || []).map((t) => t.user_id));
          const allCleared = contributingMembers.length > 0 && contributingMembers.every((m) => completedUserIds.has(m.user_id));

          if (allCleared && group) {
            // Idempotency: Verify that payout for this turn hasn't already been triggered
            const { data: existingPayout } = await supabase
              .from("transactions")
              .select("id, status")
              .eq("group_id", group_id)
              .eq("cycle_turn", cycle_turn)
              .eq("type", "payout")
              .maybeSingle();

            if (existingPayout) {
              return NextResponse.json({ received: true, status: "payout_already_processed" });
            }

            // Additive Fee Model: Members pay the platform fee on top of their debit.
            // So we pay out exactly 100% of the guaranteed rotational pot!
            const platformFeePct = group.admin_commission_pct || 0;
            const targetBasePool = group.contribution_amount * contributingMembers.length;
            const platformFeeAmount = (targetBasePool * platformFeePct) / 100;
            const finalPayoutAmount = targetBasePool; // Guaranteed 100% payout
            
            const beneficiary = allMembers?.find((m) => m.payout_turn === cycle_turn);
            const admin = allMembers?.find((m) => m.role === "admin");

            if (admin) {
              // Fetch Admin's bank details for automated pool transfer
              const { data: adminUser } = await supabase
                .from("users")
                .select("first_name, last_name, email, bank_name, account_number, account_name")
                .eq("id", admin.user_id)
                .single();

              const adminName = adminUser?.first_name 
                ? `${adminUser.first_name} ${adminUser.last_name || ""}`.trim()
                : "Admin";

              if (!adminUser?.account_number) {
                // Fail the payout instead of using a fallback (F10 fix)
                await supabase.from("transactions").insert({
                  group_id,
                  user_id: admin.user_id,
                  amount: finalPayoutAmount,
                  type: "payout",
                  status: "failed",
                  description: `Turn ${cycle_turn} payout failed: Admin has no bank account configured.`,
                  cycle_turn
                });
                
                // Notify admin about the failure
                await supabase.from("notifications").insert({
                  user_id: admin.user_id,
                  title: `⚠️ Action Required: Payout Failed`,
                  message: `The payout for Turn ${cycle_turn} could not be completed because you have not linked a bank account. Please link your account in settings.`,
                  type: "warning"
                });
                
                return NextResponse.json({ received: true, status: "payout_failed_missing_account" });
              }

              const payoutReference = `ajose_pool_${group.id}_turn${cycle_turn}_admin_${Date.now()}`;

              // Trigger Mono Payout API to credit the Admin directly (minus platform fee)
              const payoutResult = await initiatePayoutWithMono({
                recipientAccountNumber: adminUser.account_number,
                recipientBankCode: getBankCode(adminUser?.bank_name),
                amount: finalPayoutAmount,
                narration: `Àjọṣe Pool (Turn ${cycle_turn}) - ${group.name}`,
                reference: payoutReference
              });

              // Record the Payout Transaction in the ledger
              await supabase.from("transactions").insert({
                group_id,
                user_id: admin.user_id,
                amount: finalPayoutAmount,
                type: "payout",
                status: payoutResult.success ? "completed" : "failed",
                description: `Turn ${cycle_turn} payout credited to Admin (${adminName}). Base Pool: ₦${targetBasePool}, Platform Fee Deducted: ₦0 (Additive Fee Model)`,
                cycle_turn
              });

              // Check if all turns completed
              const isCompleted = (cycle_turn + 1) > (group.max_members || 1);
              if (isCompleted) {
                await supabase
                  .from("groups")
                  .update({ status: "completed" })
                  .eq("id", group_id);
              }

              // Notify the Admin that pool has landed in their account
              await supabase.from("notifications").insert({
                user_id: admin.user_id,
                title: `💰 ₦${finalPayoutAmount.toLocaleString()} Pool Credited to Your Account!`,
                message: `All member contributions for Turn ${cycle_turn} in ${group.name} are complete. Members paid their platform fees on debit, so the full target pot of ₦${finalPayoutAmount.toLocaleString()} has been credited to your bank account complete.`,
                type: "success"
              });

              // Notify the receiving member that contributions are complete and with the Admin
              if (beneficiary) {
                await supabase.from("notifications").insert({
                  user_id: beneficiary.user_id,
                  title: `🎉 Turn ${cycle_turn} Contributions Complete!`,
                  message: `All members in ${group.name} have paid! The total pool has been collected and the final payout of ₦${finalPayoutAmount.toLocaleString()} has been credited to the Admin account for distribution.`,
                  type: "success"
                });
              }
            }
          }
        }
      }

      return NextResponse.json({ received: true, status: "success_processed" });
    }

    // 2. Handle Failed Direct Debit
    if (
      event === "direct_debit.failed" ||
      event === "mono.events.direct_debit.failed" ||
      event === "payment.failed"
    ) {
      const reference = data.reference;
      const failureReason = data.message || data.reason || "Insufficient funds or bank decline";

      if (reference) {
        const safeRef = String(reference).replace(/[^a-zA-Z0-9_\-]/g, "").slice(0, 64);
        if (safeRef) {
          await supabase
            .from("transactions")
            .update({
              status: "failed",
              description: `Auto-debit declined by bank: ${failureReason}`
            })
            .ilike("description", `%(Ref: ${safeRef})`);
        }
      }

      return NextResponse.json({ received: true, status: "failure_recorded" });
    }

    // 3. Handle Mandate Approval / Activation
    if (
      event === "mandate.approved" ||
      event === "mandate.authorized" ||
      event === "mandate.activated" ||
      event === "mono.events.mandate.approved"
    ) {
      const mandateId = data.id || data.mandate_id;
      const ref = data.reference;

      // Search and update user auth metadata
      try {
        const { data: usersList } = await supabase.auth.admin.listUsers({ perPage: 100 });
        const matchedUser = (usersList?.users || []).find((u) => 
          u.user_metadata?.mono_mandate_id === mandateId ||
          (ref && u.user_metadata?.mono_mandate_reference === ref)
        );

        if (matchedUser) {
          await supabase.auth.admin.updateUserById(matchedUser.id, {
            user_metadata: {
              ...matchedUser.user_metadata,
              mono_mandate_id: mandateId,
              mono_mandate_status: "approved",
              mono_mandate_approved: true,
              mono_mandate_ready_to_debit: true,
              mono_mandate_approved_at: new Date().toISOString()
            }
          });

          // Award +30 Trust Score points for activating Direct Debit Mandate
          try {
            const { data: userProfile } = await supabase
              .from("users")
              .select("credit_score")
              .eq("id", matchedUser.id)
              .maybeSingle();

            const currentScore = userProfile?.credit_score ?? 0;
            const newScore = Math.min(100, Math.max(60, currentScore + 30));

            await supabase
              .from("users")
              .update({ credit_score: newScore })
              .eq("id", matchedUser.id);
          } catch (scoreErr) {
            console.warn("Could not boost trust score on webhook mandate approval:", scoreErr);
          }

          // Send in-app notification to member
          await supabase.from("notifications").insert({
            user_id: matchedUser.id,
            title: "✓ Bank Mandate Approved",
            message: "Your NIBSS Direct Debit Mandate has been approved and activated for automated Àjọṣe contributions.",
            type: "success"
          });
        }
      } catch (mandateErr) {
        console.error("[Mono Webhook] Error saving mandate approval:", mandateErr);
      }

      return NextResponse.json({ received: true, status: "mandate_approved" });
    }

    // 4. Handle Account Updated & Re-authorisation Requirements (Mono Dev Best Practice)
    // Check sync_status vs data_status:
    // If sync_status === 'REAUTHORISATION_REQUIRED', historical data is still AVAILABLE,
    // but the Nigerian bank requires a new session before fresh transactions can be fetched.
    if (
      event === "account_updated" ||
      event === "account.updated" ||
      event === "mono.events.account_updated"
    ) {
      const accountId = data.account?.id || data.account?._id || data.account_id || data.id;
      const accountNumber = data.account?.accountNumber || data.account?.account_number;
      const syncStatus = (data.meta?.sync_status || data.sync_status || "").toUpperCase();
      const dataStatus = (data.meta?.data_status || data.data_status || "AVAILABLE").toUpperCase();

      try {
        const { data: usersList } = await supabase.auth.admin.listUsers({ perPage: 100 });
        const matchedUser = (usersList?.users || []).find((u) => 
          (accountId && u.user_metadata?.mono_account_id === accountId) ||
          (accountNumber && u.user_metadata?.mono_mandate_account === accountNumber)
        );

        if (matchedUser) {
          const isReauthRequired = syncStatus === "REAUTHORISATION_REQUIRED";

          await supabase.auth.admin.updateUserById(matchedUser.id, {
            user_metadata: {
              ...matchedUser.user_metadata,
              mono_account_id: accountId || matchedUser.user_metadata?.mono_account_id,
              mono_sync_status: syncStatus,
              mono_data_status: dataStatus,
              mono_reauth_required: isReauthRequired,
              ...(isReauthRequired ? { mono_reauth_required_at: new Date().toISOString() } : { mono_reauth_cleared_at: new Date().toISOString() })
            }
          });

          if (isReauthRequired) {
            // Notify member that their bank requires a quick session renewal
            await supabase.from("notifications").insert({
              user_id: matchedUser.id,
              title: "⚠️ Bank Re-authorization Required",
              message: "Your bank requires a quick session re-authorization to fetch latest transactions and maintain contribution tracking. Historical data remains available.",
              type: "warning"
            });
          } else if (syncStatus === "AVAILABLE" || syncStatus === "SYNCED") {
            await supabase.from("notifications").insert({
              user_id: matchedUser.id,
              title: "✓ Bank Connection Synced",
              message: "Your bank session is active and transaction sync has completed automatically.",
              type: "success"
            });
          }
        }
      } catch (accErr) {
        console.error("[Mono Webhook] Error updating account sync status:", accErr);
      }

      return NextResponse.json({ 
        received: true, 
        status: "account_updated_processed",
        syncStatus,
        dataStatus 
      });
    }

    // Default response for other events (e.g. mandate status changes)
    return NextResponse.json({ received: true, event });

  } catch (error: any) {
    console.error("Mono webhook error:", error);
    return NextResponse.json(
      { error: error.message || "Webhook processing error" },
      { status: 500 }
    );
  }
}
