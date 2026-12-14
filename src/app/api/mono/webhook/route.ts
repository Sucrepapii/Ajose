import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { initiatePayoutWithMono, getBankCode } from "@/utils/mono";

export const dynamic = "force-dynamic";

// In-process mutex to prevent concurrent webhook threads from firing duplicate payouts
const inFlightPayoutLocks = new Set<string>();

/**
 * Resolves a Supabase Auth user matching Mono webhook metadata WITHOUT the 100-user limit.
 * 1. Fast O(1) indexed lookup on public.users (by email or account_number) when provided.
 * 2. Fallback paginated scan across Supabase Auth (up to 10,000 users, 1,000/page).
 */
async function findUserByMonoIdentity(
  supabase: ReturnType<typeof createAdminClient>,
  criteria: {
    mandateId?: string | null;
    reference?: string | null;
    accountId?: string | null;
    accountNumber?: string | null;
    email?: string | null;
  }
) {
  // 1. Fast indexed lookup via public.users first
  if (criteria.email) {
    const { data: uRow } = await supabase
      .from("users")
      .select("id")
      .ilike("email", criteria.email.trim())
      .maybeSingle();
    if (uRow?.id) {
      const { data: authRes } = await supabase.auth.admin.getUserById(uRow.id);
      if (authRes?.user) return authRes.user;
    }
  }

  if (criteria.accountNumber) {
    const { data: uRow } = await supabase
      .from("users")
      .select("id")
      .eq("account_number", criteria.accountNumber.trim())
      .maybeSingle();
    if (uRow?.id) {
      const { data: authRes } = await supabase.auth.admin.getUserById(uRow.id);
      if (authRes?.user) return authRes.user;
    }
  }

  // 2. Paginated auth scan (eliminates the old perPage: 100 ceiling)
  const MAX_PAGES = 10;
  const PER_PAGE = 1000;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data: usersPage, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: PER_PAGE,
    });
    if (error || !usersPage?.users?.length) break;

    const matched = usersPage.users.find((u) => {
      const meta = u.user_metadata || {};
      if (criteria.mandateId && meta.mono_mandate_id === criteria.mandateId) return true;
      if (criteria.reference && meta.mono_mandate_reference === criteria.reference) return true;
      if (criteria.accountId && meta.mono_account_id === criteria.accountId) return true;
      if (criteria.accountNumber && meta.mono_mandate_account === criteria.accountNumber) return true;
      return false;
    });

    if (matched) return matched;
    if (usersPage.users.length < PER_PAGE) break;
  }

  return null;
}

/**
 * Mono Webhook Listener for Àjọṣe
 *
 * Endpoint: POST /api/mono/webhook
 * Listens for events from Mono Direct Debit engine:
 * - direct_debit.successful / mono.events.direct_debit.success
 * - direct_debit.failed / mono.events.direct_debit.failed
 * - mandate.approved / mandate.revoked
 * - account_updated / re-authorisation events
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

    // Webhook verification check (timing-safe)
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
    } catch {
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

      if (reference) {
        // Atomically transition in-flight transaction -> successful (idempotent: ignores already-successful/completed rows)
        // Supports both new reference column and legacy description matching
        let updatedTx: any = null;

        const byRef = await supabase
          .from("transactions")
          .update({ status: "successful" })
          .eq("status", "pending")
          .eq("reference", reference)
          .select("id, membership_id, cycle_turn, amount")
          .maybeSingle();

        if (!byRef.error && byRef.data) {
          updatedTx = byRef.data;
        } else {
          // Legacy fallback if reference column isn't populated on older rows
          const byDesc = await supabase
            .from("transactions")
            .update({ status: "successful" })
            .eq("status", "pending")
            .ilike("description", `%${reference}%`)
            .select("id, membership_id, cycle_turn, amount")
            .maybeSingle();
          if (!byDesc.error && byDesc.data) {
            updatedTx = byDesc.data;
          }
        }

        if (updatedTx?.membership_id) {
          const { membership_id, cycle_turn } = updatedTx;

          // Resolve group_id from membership
          const { data: membershipRow } = await supabase
            .from("memberships")
            .select("group_id, user_id")
            .eq("id", membership_id)
            .maybeSingle();

          const group_id = membershipRow?.group_id;
          if (!group_id) {
            return NextResponse.json({ received: true, status: "success_processed" });
          }

          const { data: group } = await supabase
            .from("groups")
            .select("id, name, contribution_amount, admin_commission_pct, max_members")
            .eq("id", group_id)
            .maybeSingle();

          const { data: allMembers } = await supabase
            .from("memberships")
            .select("id, user_id, role, payout_turn")
            .eq("group_id", group_id)
            .eq("status", "active");

          const contributingMembers = (allMembers || []).filter(
            (m) => !(m.role === "admin" && (m.payout_turn === null || m.payout_turn === undefined))
          );
          const memberIds = (allMembers || []).map((m) => m.id);

          const { data: turnTxs } = memberIds.length > 0
            ? await supabase
                .from("transactions")
                .select("membership_id")
                .in("membership_id", memberIds)
                .eq("cycle_turn", cycle_turn)
                .eq("type", "contribution")
                .eq("status", "successful")
            : { data: [] };

          const completedMembershipIds = new Set((turnTxs || []).map((t: any) => t.membership_id));
          const allCleared =
            contributingMembers.length > 0 &&
            contributingMembers.every((m) => completedMembershipIds.has(m.id));

          if (allCleared && group) {
            const payoutLockKey = `${group_id}:${cycle_turn}`;
            if (inFlightPayoutLocks.has(payoutLockKey)) {
              return NextResponse.json({ received: true, status: "payout_in_flight" });
            }
            inFlightPayoutLocks.add(payoutLockKey);

            try {
              // Idempotency check against existing pending/successful payouts for this turn
              const { data: existingPayout } = await supabase
                .from("transactions")
                .select("id, status")
                .in("membership_id", memberIds)
                .eq("cycle_turn", cycle_turn)
                .eq("type", "payout")
                .in("status", ["pending", "successful"])
                .maybeSingle();

              if (existingPayout) {
                return NextResponse.json({ received: true, status: "payout_already_processed" });
              }

              const targetBasePool = group.contribution_amount * contributingMembers.length;
              const finalPayoutAmount = targetBasePool;

              const beneficiary = allMembers?.find((m) => m.payout_turn === cycle_turn);
              const admin = allMembers?.find((m) => m.role === "admin");

              if (admin) {
                const { data: adminUser } = await supabase
                  .from("users")
                  .select("first_name, last_name, email, bank_name, account_number, account_name")
                  .eq("id", admin.user_id)
                  .maybeSingle();

                if (!adminUser?.account_number) {
                  await supabase.from("transactions").insert({
                    membership_id: admin.id,
                    amount: finalPayoutAmount,
                    type: "payout",
                    status: "failed",
                    cycle_turn,
                  });

                  await supabase.from("notifications").insert({
                    user_id: admin.user_id,
                    title: `⚠️ Action Required: Payout Failed`,
                    message: `The payout for Turn ${cycle_turn} could not be completed because you have not linked a bank account. Please link your account in settings.`,
                    type: "warning",
                  });

                  return NextResponse.json({ received: true, status: "payout_failed_missing_account" });
                }

                // ATOMIC PRE-PAYOUT LOCK: reserve payout row BEFORE calling Mono to eliminate double-payout race!
                const payoutReference = `ajosepool${group.id.replace(/-/g, "").slice(0, 8)}t${cycle_turn}${Date.now().toString().slice(-6)}`;
                const { data: reservedPayout, error: reserveErr } = await supabase
                  .from("transactions")
                  .insert({
                    membership_id: admin.id,
                    amount: finalPayoutAmount,
                    type: "payout",
                    status: "pending",
                    cycle_turn,
                  })
                  .select("id")
                  .single();

                if (reserveErr) {
                  if (reserveErr.code === "23505") {
                    return NextResponse.json({ received: true, status: "payout_already_reserved" });
                  }
                  throw new Error(reserveErr.message);
                }

                const payoutResult = await initiatePayoutWithMono({
                  recipientAccountNumber: adminUser.account_number,
                  recipientBankCode: getBankCode(adminUser?.bank_name),
                  amount: finalPayoutAmount,
                  narration: `Àjọṣe Pool (Turn ${cycle_turn}) - ${group.name}`,
                  reference: payoutReference,
                });

                await supabase
                  .from("transactions")
                  .update({ status: payoutResult.success ? "successful" : "failed" })
                  .eq("id", reservedPayout.id);

                if (payoutResult.success) {
                  const isCompleted = cycle_turn + 1 > (group.max_members || 1);
                  if (isCompleted) {
                    await supabase
                      .from("groups")
                      .update({ status: "completed" })
                      .eq("id", group_id);
                  }

                  await supabase.from("notifications").insert({
                    user_id: admin.user_id,
                    title: `💰 ₦${finalPayoutAmount.toLocaleString()} Pool Credited to Your Account!`,
                    message: `All member contributions for Turn ${cycle_turn} in ${group.name} are complete. The full target pot of ₦${finalPayoutAmount.toLocaleString()} has been credited to your bank account.`,
                    type: "success",
                  });

                  if (beneficiary) {
                    await supabase.from("notifications").insert({
                      user_id: beneficiary.user_id,
                      title: `🎉 Turn ${cycle_turn} Contributions Complete!`,
                      message: `All members in ${group.name} have paid! The total pool of ₦${finalPayoutAmount.toLocaleString()} has been settled for Turn ${cycle_turn}.`,
                      type: "success",
                    });
                  }
                }
              }
            } finally {
              inFlightPayoutLocks.delete(payoutLockKey);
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
      const reference = data.reference || data.payment_reference;

      if (reference) {
        const byRef = await supabase
          .from("transactions")
          .update({ status: "failed" })
          .eq("status", "pending")
          .eq("reference", reference);

        if (byRef.error) {
          await supabase
            .from("transactions")
            .update({ status: "failed" })
            .eq("status", "pending")
            .ilike("description", `%${reference}%`);
        }
      }

      return NextResponse.json({ received: true, status: "failure_recorded" });
    }

    // 3. Handle Mandate Approval / Activation (scales beyond 100 users!)
    if (
      event === "mandate.approved" ||
      event === "mandate.authorized" ||
      event === "mandate.activated" ||
      event === "mono.events.mandate.approved"
    ) {
      const mandateId = data.id || data.mandate_id;
      const ref = data.reference;
      const email = data.customer?.email || data.email;
      const accountNumber = data.account_number || data.account?.account_number;

      try {
        const matchedUser = await findUserByMonoIdentity(supabase, {
          mandateId,
          reference: ref,
          email,
          accountNumber,
        });

        if (matchedUser) {
          const alreadyApproved = matchedUser.user_metadata?.mono_mandate_status === "approved" &&
            matchedUser.user_metadata?.mono_mandate_id === mandateId;

          await supabase.auth.admin.updateUserById(matchedUser.id, {
            user_metadata: {
              ...matchedUser.user_metadata,
              mono_mandate_id: mandateId,
              mono_mandate_status: "approved",
              mono_mandate_approved: true,
              mono_mandate_ready_to_debit: true,
              mono_mandate_approved_at: new Date().toISOString(),
            },
          });

          // Idempotent trust-score boost & notification (only on first approval!)
          if (!alreadyApproved) {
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

            await supabase.from("notifications").insert({
              user_id: matchedUser.id,
              title: "✓ Bank Mandate Approved",
              message: "Your NIBSS Direct Debit Mandate has been approved and activated for automated Àjọṣe contributions.",
              type: "success",
            });
          }
        }
      } catch (mandateErr) {
        console.error("[Mono Webhook] Error saving mandate approval:", mandateErr);
      }

      return NextResponse.json({ received: true, status: "mandate_approved" });
    }

    // 3b. Safeguard 2: Handle Mandate Cancellation / Revocation / Expiry
    if (
      event === "mandate.cancelled" ||
      event === "mandate.canceled" ||
      event === "mandate.revoked" ||
      event === "mandate.expired" ||
      event === "mandate.rejected" ||
      event === "mono.events.mandate.cancelled" ||
      event === "mono.events.mandate.canceled" ||
      event === "mono.events.mandate.revoked" ||
      event === "mono.events.mandate.expired"
    ) {
      const mandateId = data.id || data.mandate_id;
      const ref = data.reference;
      const email = data.customer?.email || data.email;
      const accountNumber = data.account_number || data.account?.account_number;
      const normalizedStatus = event.includes("revoked")
        ? "revoked"
        : event.includes("expired")
        ? "expired"
        : event.includes("rejected")
        ? "rejected"
        : "cancelled";

      try {
        const matchedUser = await findUserByMonoIdentity(supabase, {
          mandateId,
          reference: ref,
          email,
          accountNumber,
        });

        if (matchedUser) {
          const currentStoredMandateId = matchedUser.user_metadata?.mono_mandate_id;
          // Only mark cancelled if this event is for the user's CURRENT stored mandate
          // (never let an old/probe mandate cancellation wipe out a newer active mandate!)
          const matchesActiveMandate =
            !currentStoredMandateId || !mandateId || currentStoredMandateId === mandateId;

          if (matchesActiveMandate) {
            const alreadyInactive = matchedUser.user_metadata?.mono_mandate_status === normalizedStatus &&
              matchedUser.user_metadata?.mono_mandate_approved === false;

            await supabase.auth.admin.updateUserById(matchedUser.id, {
              user_metadata: {
                ...matchedUser.user_metadata,
                mono_mandate_status: normalizedStatus,
                mono_mandate_approved: false,
                mono_mandate_ready_to_debit: false,
                mono_mandate_url: null,
                mono_mandate_cancelled_at: new Date().toISOString(),
              },
            });

            if (!alreadyInactive) {
              await supabase.from("notifications").insert({
                user_id: matchedUser.id,
                title: "⚠️ Direct Debit Mandate Cancelled",
                message: `Your NIBSS Direct Debit Mandate was ${normalizedStatus}. Please re-authorize your mandate in Profile & Bank Settings before your next circle turn to avoid missed contributions.`,
                type: "warning",
              });
            }
          }
        }
      } catch (cancelErr) {
        console.error("[Mono Webhook] Error handling mandate cancellation:", cancelErr);
      }

      return NextResponse.json({ received: true, status: `mandate_${normalizedStatus}` });
    }

    // 4. Handle Account Updated & Re-authorisation Requirements (scales beyond 100 users!)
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
        const matchedUser = await findUserByMonoIdentity(supabase, {
          accountId,
          accountNumber,
        });

        if (matchedUser) {
          const isReauthRequired = syncStatus === "REAUTHORISATION_REQUIRED";

          await supabase.auth.admin.updateUserById(matchedUser.id, {
            user_metadata: {
              ...matchedUser.user_metadata,
              mono_account_id: accountId || matchedUser.user_metadata?.mono_account_id,
              mono_sync_status: syncStatus,
              mono_data_status: dataStatus,
              mono_reauth_required: isReauthRequired,
              ...(isReauthRequired
                ? { mono_reauth_required_at: new Date().toISOString() }
                : { mono_reauth_cleared_at: new Date().toISOString() }),
            },
          });

          if (isReauthRequired) {
            await supabase.from("notifications").insert({
              user_id: matchedUser.id,
              title: "⚠️ Bank Re-authorization Required",
              message: "Your bank requires a quick session re-authorization to fetch latest transactions and maintain contribution tracking. Historical data remains available.",
              type: "warning",
            });
          } else if (syncStatus === "AVAILABLE" || syncStatus === "SYNCED") {
            await supabase.from("notifications").insert({
              user_id: matchedUser.id,
              title: "✓ Bank Connection Synced",
              message: "Your bank session is active and transaction sync has completed automatically.",
              type: "success",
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
        dataStatus,
      });
    }

    return NextResponse.json({ received: true, event });
  } catch (error: any) {
    console.error("Mono webhook error:", error);
    return NextResponse.json(
      { error: error.message || "Webhook processing error" },
      { status: 500 }
    );
  }
}
