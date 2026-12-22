import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { enforceMonoGuard } from "@/utils/monoGuard";
import { sendEmail } from "@/utils/resend";
import {
  SOLO_POT_FLAT_FEE_NGN,
  advanceMonthlyDebitDate,
  getMonoSoloSecretKey,
  isPotMatured,
  isSoloPotsTableMissingError,
  syncSoloPotBalanceFromLedger,
} from "@/utils/soloPots";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/cron/solo-pots
 * Daily automated engine for Solo Pots:
 *  1. Transitions active pots past `unlock_at` -> `matured` and notifies members.
 *  2. Runs monthly Mono Direct Debit sweeps via `MONO_SOLO_PAYMENTS_SECRET_KEY` (Moniepoint settlement)
 *     charging `auto_debit_amount + ₦200` flat fee, guarded by `monoGuard.ts` + atomic pre-debit locks.
 */
export async function POST(req: NextRequest) {
  try {
    // Authorize via CRON_SECRET bearer token OR Super Admin session
    const authHeader = req.headers.get("authorization") || "";
    const cronSecret = (process.env.CRON_SECRET || "").trim();
    let authorized = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

    if (!authorized) {
      const adminSession = await getSuperAdminSession();
      authorized = Boolean(adminSession.isAuthenticated && adminSession.isSuperAdmin);
    }

    if (!authorized) {
      return NextResponse.json({ error: "Unauthorized cron invocation." }, { status: 401 });
    }

    const adminClient = createAdminClient();
    const { data: activePots, error: fetchErr } = await adminClient
      .from("solo_pots")
      .select("*")
      .eq("status", "active");

    if (fetchErr) {
      if (isSoloPotsTableMissingError(fetchErr)) {
        return NextResponse.json({
          success: true,
          migrationPending: true,
          maturedCount: 0,
          debitedCount: 0,
        });
      }
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }

    const now = new Date();
    const nowMs = now.getTime();
    let maturedCount = 0;
    let debitedCount = 0;
    let failedCount = 0;
    const details: Array<Record<string, unknown>> = [];

    const soloSecretKey = getMonoSoloSecretKey();

    for (const pot of activePots || []) {
      // 1. Check maturity first
      if (isPotMatured(pot, nowMs)) {
        await adminClient
          .from("solo_pots")
          .update({
            status: "matured",
            auto_debit_enabled: false,
            updated_at: now.toISOString(),
          })
          .eq("id", pot.id);

        maturedCount += 1;
        details.push({ potId: pot.id, name: pot.name, action: "matured" });

        try {
          const { data: u } = await adminClient
            .from("users")
            .select("email, first_name")
            .eq("id", pot.user_id)
            .maybeSingle();

          await adminClient.from("notifications").insert({
            user_id: pot.user_id,
            title: `🎉 ${pot.name} Unlocked!`,
            message: `Your ${pot.lock_months}-month Solo Pot (₦${Number(
              pot.current_balance || 0
            ).toLocaleString()}) has matured! Open Solo Pots to request your bank payout.`,
            type: "success",
          });

          if (u?.email) {
            void sendEmail({
              to: u.email,
              subject: `🎉 Your Àjọṣe Solo Pot "${pot.name}" Has Unlocked!`,
              html: `
                <div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#0B3022;">
                  <h2>Congratulations ${u.first_name || "Saver"}!</h2>
                  <p>Your <strong>${pot.lock_months}-month</strong> hard-locked Solo Pot <strong>${pot.name}</strong> has reached its unlock date.</p>
                  <p style="font-size:20px;font-weight:bold;color:#0B3022;">Unlocked Balance: ₦${Number(pot.current_balance || 0).toLocaleString()}</p>
                  <p>Log in to <strong>https://ajose.ng/dashboard/solo-pots</strong> to request your 0%-fee maturity payout straight to your verified bank account.</p>
                </div>
              `,
            });
          }
        } catch {
          // Non-fatal
        }
        continue;
      }

      // 2. Check if monthly Mono auto-debit is due
      if (
        !pot.auto_debit_enabled ||
        pot.funding_mode !== "mono_auto" ||
        !pot.next_debit_at ||
        Number(pot.auto_debit_amount || 0) <= 0
      ) {
        continue;
      }

      const dueMs = Date.parse(pot.next_debit_at);
      if (Number.isNaN(dueMs) || dueMs > nowMs) {
        continue;
      }

      if (!soloSecretKey) {
        details.push({
          potId: pot.id,
          action: "skipped",
          reason: "MONO_SOLO_PAYMENTS_SECRET_KEY not configured",
        });
        continue;
      }

      // Check global Mono Kill Switch & Circuit Breaker
      const guard = await enforceMonoGuard({
        endpoint: "mandate_initiate",
        estimatedCostNgn: 50,
        ip: "cron-solo-pots",
        billable: true,
        checkVerifiedEmail: false,
      });
      if (!guard.allowed) {
        details.push({ potId: pot.id, action: "paused_by_mono_guard" });
        break;
      }

      // Fetch user's dedicated Solo Vault mandate ID
      const { data: authUserRes } = await adminClient.auth.admin.getUserById(pot.user_id);
      const userMeta = (authUserRes?.user?.user_metadata || {}) as Record<string, unknown>;
      const mandateId = String(userMeta.mono_solo_mandate_id || "").trim();
      const mandateStatus = String(userMeta.mono_solo_mandate_status || "").toLowerCase();
      const mandateApproved =
        userMeta.mono_solo_mandate_approved === true || mandateStatus === "approved";

      if (!mandateId || !mandateApproved) {
        details.push({
          potId: pot.id,
          action: "skipped",
          reason: "Solo Vault mandate not yet approved",
        });
        continue;
      }

      const monthKey = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
      const reference = `sp${pot.id.replace(/-/g, "").slice(0, 8)}${monthKey}`.slice(0, 24);
      const depositAmount = Math.round(Number(pot.auto_debit_amount));
      const feeAmount = SOLO_POT_FLAT_FEE_NGN;
      const grossDebitNgn = depositAmount + feeAmount;

      // Atomic pre-debit lock row (UNIQUE(reference) prevents double-debits in the same month)
      const { data: lockRow, error: lockErr } = await adminClient
        .from("solo_pot_transactions")
        .insert({
          pot_id: pot.id,
          user_id: pot.user_id,
          type: "auto_debit",
          rail: "mono_solo",
          amount: grossDebitNgn,
          fee_amount: feeAmount,
          net_amount: depositAmount,
          status: "pending",
          reference,
          metadata: { month_key: monthKey, mandate_id: mandateId },
        })
        .select("id")
        .single();

      if (lockErr || !lockRow) {
        details.push({ potId: pot.id, action: "already_debited_this_month", reference });
        continue;
      }

      try {
        const debitRes = await fetch(
          `https://api.withmono.com/v3/payments/mandates/${encodeURIComponent(mandateId)}/debit`,
          {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
              "mono-sec-key": soloSecretKey,
            },
            body: JSON.stringify({
              amount: grossDebitNgn * 100, // kobo
              reference,
              narration: `Ajose Solo Pot: ${pot.name}`.slice(0, 45),
              fee_bearer: "customer",
            }),
            signal: AbortSignal.timeout(20000),
          }
        );

        const debitJson = await debitRes.json().catch(() => ({}));
        const ok =
          debitRes.ok &&
          (String(debitJson?.status || "").toLowerCase() === "successful" ||
            String(debitJson?.data?.status || "").toLowerCase() === "successful");

        if (ok) {
          await adminClient
            .from("solo_pot_transactions")
            .update({
              status: "successful",
              provider_tx_id: debitJson?.data?.id ? String(debitJson.data.id) : null,
              metadata: { month_key: monthKey, mandate_id: mandateId, mono_response: debitJson?.message || "ok" },
            })
            .eq("id", lockRow.id);

          const nextDue = advanceMonthlyDebitDate(pot.debit_day || 25, new Date(dueMs));
          await adminClient
            .from("solo_pots")
            .update({
              next_debit_at: nextDue.toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq("id", pot.id);

          const newBalance = await syncSoloPotBalanceFromLedger(adminClient, pot.id);
          debitedCount += 1;
          details.push({ potId: pot.id, action: "debited", amount: depositAmount, newBalance });

          await adminClient.from("notifications").insert({
            user_id: pot.user_id,
            title: "Solo Pot Auto-Save Successful",
            message: `₦${depositAmount.toLocaleString()} (+ ₦${feeAmount} flat fee) was auto-saved into "${pot.name}". Balance: ₦${newBalance.toLocaleString()}.`,
            type: "success",
          });
        } else {
          await adminClient
            .from("solo_pot_transactions")
            .update({
              status: "failed",
              metadata: {
                month_key: monthKey,
                mandate_id: mandateId,
                error: debitJson?.message || "Debit rejected",
              },
            })
            .eq("id", lockRow.id);

          failedCount += 1;
          details.push({
            potId: pot.id,
            action: "failed",
            error: debitJson?.message || "Debit failed",
          });
        }
      } catch (debitErr: unknown) {
        await adminClient
          .from("solo_pot_transactions")
          .update({
            status: "failed",
            metadata: {
              month_key: monthKey,
              error: debitErr instanceof Error ? debitErr.message : "Network error",
            },
          })
          .eq("id", lockRow.id);
        failedCount += 1;
      }
    }

    return NextResponse.json({
      success: true,
      maturedCount,
      debitedCount,
      failedCount,
      details,
    });
  } catch (err: unknown) {
    console.error("[Solo Pots Cron Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Solo Pots cron failed." },
      { status: 500 }
    );
  }
}
