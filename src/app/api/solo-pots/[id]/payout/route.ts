import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { sendEmail } from "@/utils/resend";
import {
  hasSoloPotAccess,
  isPotMatured,
  syncSoloPotBalanceFromLedger,
} from "@/utils/soloPots";

export const dynamic = "force-dynamic";

/**
 * POST /api/solo-pots/[id]/payout
 * Strictly hard-locked member payout workflow:
 *  - action: "request_payout" (ONLY allowed once unlock_at has passed!)
 *  - action: "confirm_receipt" (2-way handshake after Admin marks Moniepoint transfer sent)
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: potId } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminClient = createAdminClient();
    const { data: profile } = await adminClient
      .from("users")
      .select("id, first_name, last_name, email, bank_name, account_number, account_name, bvn_verified, is_super_admin")
      .eq("id", user.id)
      .maybeSingle();

    const meta = (user.user_metadata || {}) as Record<string, unknown>;
    if (!hasSoloPotAccess(meta, Boolean(profile?.is_super_admin))) {
      return NextResponse.json({ error: "Solo Pots is invite-only." }, { status: 403 });
    }

    const { data: pot, error: potErr } = await adminClient
      .from("solo_pots")
      .select("*")
      .eq("id", potId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (potErr || !pot) {
      return NextResponse.json({ error: "Solo Pot not found." }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "").trim();

    if (action === "request_payout") {
      // STRICT HARD LOCK: zero early withdrawals under any circumstance
      if (!isPotMatured(pot)) {
        return NextResponse.json(
          {
            error: `Hard Lock active. This pot cannot be withdrawn until ${new Date(
              pot.unlock_at
            ).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })}.`,
          },
          { status: 403 }
        );
      }

      if (pot.status !== "active" && pot.status !== "matured") {
        return NextResponse.json(
          { error: `Payout cannot be requested from current status (${pot.status}).` },
          { status: 400 }
        );
      }

      const balance = Number(pot.current_balance || 0);
      if (balance <= 0) {
        return NextResponse.json(
          { error: "This Solo Pot has ₦0 balance available to withdraw." },
          { status: 400 }
        );
      }

      const accountNumber = profile?.account_number || (meta.account_number as string);
      const bankName = profile?.bank_name || (meta.bank_name as string);
      if (!accountNumber || !bankName) {
        return NextResponse.json(
          {
            error:
              "Please add your BVN-verified bank account in Profile & Bank Settings before requesting payout.",
          },
          { status: 400 }
        );
      }

      const nowIso = new Date().toISOString();
      const { data: updated, error: updErr } = await adminClient
        .from("solo_pots")
        .update({
          status: "payout_requested",
          auto_debit_enabled: false,
          payout_requested_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", pot.id)
        .select("*")
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }

      // Alert Super Admin via email so they can transfer from Moniepoint app promptly
      try {
        const { data: admins } = await adminClient
          .from("users")
          .select("email")
          .eq("is_super_admin", true)
          .limit(3);

        const adminEmails = (admins || [])
          .map((a) => a.email)
          .filter((e): e is string => Boolean(e));

        const memberName =
          `${profile?.first_name || ""} ${profile?.last_name || ""}`.trim() ||
          profile?.email ||
          "Member";

        for (const adminEmail of adminEmails) {
          void sendEmail({
            to: adminEmail,
            subject: `Solo Pot Payout Requested: ₦${balance.toLocaleString()} (${memberName})`,
            html: `
              <div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#0B3022;">
                <h2 style="margin-bottom:8px;">Moniepoint Solo Pot Payout Ready</h2>
                <p><strong>${memberName}</strong> has requested their matured Solo Pot payout:</p>
                <div style="background:#FAF7F0;border:1px solid #D4A843;border-radius:12px;padding:16px;margin:16px 0;">
                  <p style="margin:4px 0;"><strong>Pot:</strong> ${pot.name}</p>
                  <p style="margin:4px 0;"><strong>Amount to Send:</strong> ₦${balance.toLocaleString()} (0% withdrawal fee)</p>
                  <p style="margin:4px 0;"><strong>Bank:</strong> ${bankName}</p>
                  <p style="margin:4px 0;"><strong>Account Number:</strong> ${accountNumber}</p>
                  <p style="margin:4px 0;"><strong>Account Name:</strong> ${profile?.account_name || memberName}</p>
                </div>
                <p>Open <strong>https://ajose.ng/admin/solo-pots</strong> to transfer via Moniepoint and mark it sent.</p>
              </div>
            `,
          });
        }
      } catch {
        // Non-fatal
      }

      return NextResponse.json({
        success: true,
        pot: updated,
        message: `Payout of ₦${balance.toLocaleString()} requested! Àjọṣe Ops has been notified to disburse to your ${bankName} account.`,
      });
    }

    if (action === "confirm_receipt") {
      if (pot.status !== "payout_sent") {
        return NextResponse.json(
          { error: "Receipt can only be confirmed after Àjọṣe marks your Moniepoint transfer sent." },
          { status: 400 }
        );
      }

      const balance = Number(pot.current_balance || 0);
      const payoutRef = `payout_${pot.id.replace(/-/g, "").slice(0, 12)}`;

      // Record immutable maturity_payout ledger entry (idempotent via unique reference)
      await adminClient.from("solo_pot_transactions").upsert(
        {
          pot_id: pot.id,
          user_id: user.id,
          type: "maturity_payout",
          rail: "moniepoint_manual",
          amount: balance,
          fee_amount: 0,
          net_amount: balance,
          status: "successful",
          reference: payoutRef,
          provider_tx_id: pot.payout_reference || null,
          metadata: {
            confirmed_by_member: true,
            confirmed_at: new Date().toISOString(),
          },
        },
        { onConflict: "reference" }
      );

      await syncSoloPotBalanceFromLedger(adminClient, pot.id);

      const nowIso = new Date().toISOString();
      const { data: closed, error: closeErr } = await adminClient
        .from("solo_pots")
        .update({
          status: "withdrawn",
          current_balance: 0,
          payout_confirmed_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", pot.id)
        .select("*")
        .single();

      if (closeErr) {
        return NextResponse.json({ error: closeErr.message }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        pot: closed,
        message: "Receipt confirmed! Your Solo Pot payout is officially complete.",
      });
    }

    return NextResponse.json({ error: "Invalid payout action." }, { status: 400 });
  } catch (err: unknown) {
    console.error("[Solo Pot Payout Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Payout action failed." },
      { status: 500 }
    );
  }
}
