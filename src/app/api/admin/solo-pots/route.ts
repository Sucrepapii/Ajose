import { NextRequest, NextResponse } from "next/server";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { createAdminClient } from "@/utils/supabase/admin";
import { sendEmail } from "@/utils/resend";
import {
  getFlutterwaveSoloSubaccountId,
  getMonoSoloSecretKey,
  isSoloPotsTableMissingError,
} from "@/utils/soloPots";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/solo-pots
 * Returns Solo Pots Vault Desk overview:
 *  - All pots enriched with member KYC & BVN-verified bank details
 *  - Moniepoint total locked liability & upcoming maturities
 *  - Invited beta members list + member search pool
 */
export async function GET() {
  try {
    const session = await getSuperAdminSession();
    if (!session.isAuthenticated || !session.isSuperAdmin) {
      return NextResponse.json({ error: "Forbidden. Super Admin only." }, { status: 403 });
    }

    const adminClient = createAdminClient();

    // Load auth users to check `solo_pots_invited` metadata cleanly
    const authUsersMap = new Map<
      string,
      {
        email: string;
        invited: boolean;
        invitedAt: string | null;
        invitedBy: string | null;
        soloMandateApproved: boolean;
        meta: Record<string, unknown>;
      }
    >();

    try {
      const { data: authList } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
      for (const u of authList?.users || []) {
        const meta = (u.user_metadata || {}) as Record<string, unknown>;
        authUsersMap.set(u.id, {
          email: u.email || "",
          invited: Boolean(meta.solo_pots_invited === true),
          invitedAt: (meta.solo_pots_invited_at as string) || null,
          invitedBy: (meta.solo_pots_invited_by as string) || null,
          soloMandateApproved: Boolean(
            meta.mono_solo_mandate_approved === true ||
              String(meta.mono_solo_mandate_status || "").toLowerCase() === "approved"
          ),
          meta,
        });
      }
    } catch {
      // Non-fatal
    }

    const { data: usersList } = await adminClient
      .from("users")
      .select(
        "id, first_name, last_name, nickname, email, phone, bank_name, account_number, account_name, bvn_verified, is_super_admin, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(500);

    const userMap = new Map<string, (typeof usersList extends (infer T)[] | null ? T : never)>();
    const memberDirectory = (usersList || []).map((u) => {
      userMap.set(u.id, u);
      const auth = authUsersMap.get(u.id);
      return {
        id: u.id,
        fullName: `${u.first_name || ""} ${u.last_name || ""}`.trim() || u.email || "Member",
        alias: u.nickname || "",
        email: u.email || auth?.email || "",
        phone: u.phone || "",
        bankName: u.bank_name || (auth?.meta?.bank_name as string) || "",
        accountNumber: u.account_number || (auth?.meta?.account_number as string) || "",
        accountName: u.account_name || (auth?.meta?.account_name as string) || "",
        bvnVerified: Boolean(u.bvn_verified || auth?.meta?.bvn_verified),
        invited: Boolean(auth?.invited),
        invitedAt: auth?.invitedAt || null,
        soloMandateApproved: Boolean(auth?.soloMandateApproved),
      };
    });

    const { data: pots, error: potsErr } = await adminClient
      .from("solo_pots")
      .select("*")
      .order("created_at", { ascending: false });

    const migrationPending = Boolean(potsErr && isSoloPotsTableMissingError(potsErr));

    const { data: recentTxs } = migrationPending
      ? { data: [] }
      : await adminClient
          .from("solo_pot_transactions")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100);

    const enrichedPots = (migrationPending ? [] : pots || []).map((pot) => {
      const u = userMap.get(pot.user_id);
      const auth = authUsersMap.get(pot.user_id);
      return {
        ...pot,
        member: {
          id: pot.user_id,
          fullName:
            `${u?.first_name || ""} ${u?.last_name || ""}`.trim() ||
            auth?.email ||
            "Member",
          alias: u?.nickname || "",
          email: u?.email || auth?.email || "",
          phone: u?.phone || "",
          bankName: u?.bank_name || (auth?.meta?.bank_name as string) || "",
          accountNumber: u?.account_number || (auth?.meta?.account_number as string) || "",
          accountName: u?.account_name || (auth?.meta?.account_name as string) || "",
          bvnVerified: Boolean(u?.bvn_verified || auth?.meta?.bvn_verified),
        },
      };
    });

    return NextResponse.json({
      migrationPending,
      monoSoloConfigured: Boolean(getMonoSoloSecretKey()),
      flwSubaccountConfigured: Boolean(getFlutterwaveSoloSubaccountId()),
      flwWebhookConfigured: Boolean(process.env.FLW_WEBHOOK_HASH),
      pots: enrichedPots,
      transactions: recentTxs || [],
      members: memberDirectory,
    });
  } catch (err: unknown) {
    console.error("[Admin Solo Pots GET Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Admin Solo Pots." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/admin/solo-pots
 * Super Admin operations:
 *  - action: "invite_user" | "revoke_invite"
 *  - action: "mark_transferred" (manual Moniepoint transfer completed -> triggers 2-way member confirmation)
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSuperAdminSession();
    if (!session.isAuthenticated || !session.isSuperAdmin) {
      return NextResponse.json({ error: "Forbidden. Super Admin only." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "").trim();
    const adminClient = createAdminClient();

    if (action === "invite_user" || action === "revoke_invite") {
      const userId = String(body.userId || "").trim();
      if (!userId) {
        return NextResponse.json({ error: "userId is required." }, { status: 400 });
      }

      const { data: authRes, error: authErr } = await adminClient.auth.admin.getUserById(userId);
      if (authErr || !authRes?.user) {
        return NextResponse.json({ error: "User not found." }, { status: 404 });
      }

      const existingMeta = (authRes.user.user_metadata || {}) as Record<string, unknown>;
      const isInviting = action === "invite_user";

      const { error: updErr } = await adminClient.auth.admin.updateUserById(userId, {
        user_metadata: {
          ...existingMeta,
          solo_pots_invited: isInviting,
          solo_pots_invited_at: isInviting ? new Date().toISOString() : null,
          solo_pots_invited_by: isInviting ? session.user?.email || "Super Admin" : null,
        },
      });

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }

      if (isInviting) {
        const firstName = String(existingMeta.first_name || "Saver");
        try {
          await adminClient.from("notifications").insert({
            user_id: userId,
            title: "🔐 You're Invited to Àjọṣe Solo Pots (Beta)",
            message:
              "You now have private access to Solo Pots! Lock your personal savings for 3, 6, 9, or 12 months with monthly auto-save or instant Quick Add.",
            type: "success",
          });

          if (authRes.user.email) {
            void sendEmail({
              to: authRes.user.email,
              subject: "🔐 Private Invite: Àjọṣe Solo Pots Unlocked for Your Account",
              html: `
                <div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#0B3022;">
                  <h2>Welcome to Solo Pots Beta, ${firstName}!</h2>
                  <p>You've been granted private invite-only access to <strong>Àjọṣe Solo Pots</strong>.</p>
                  <p>Create a strictly locked <strong>3, 6, 9, or 12-month</strong> savings vault, auto-save every month or top up anytime (flat ₦200 fee per contribution, <strong>0% fee on maturity</strong>), and receive 100% of your savings back on your unlock date.</p>
                  <p style="margin-top:20px;">
                    <a href="https://ajose.ng/dashboard/solo-pots" style="display:inline-block;background:#0B3022;color:#D4A843;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold;">
                      Open My Solo Pots →
                    </a>
                  </p>
                </div>
              `,
            });
          }
        } catch {
          // Non-fatal
        }
      }

      return NextResponse.json({
        success: true,
        invited: isInviting,
        message: isInviting
          ? "Solo Pots invite granted & notification sent!"
          : "Solo Pots invite revoked for this user.",
      });
    }

    if (action === "mark_transferred") {
      const potId = String(body.potId || "").trim();
      const payoutReference = String(body.payoutReference || "").trim().slice(0, 80);

      if (!potId) {
        return NextResponse.json({ error: "potId is required." }, { status: 400 });
      }

      const { data: pot, error: potErr } = await adminClient
        .from("solo_pots")
        .select("*")
        .eq("id", potId)
        .maybeSingle();

      if (potErr || !pot) {
        return NextResponse.json({ error: "Solo Pot not found." }, { status: 404 });
      }

      if (pot.status !== "payout_requested" && pot.status !== "matured") {
        return NextResponse.json(
          { error: `Pot is not awaiting payout (current status: ${pot.status}).` },
          { status: 400 }
        );
      }

      const nowIso = new Date().toISOString();
      const { data: updated, error: updErr } = await adminClient
        .from("solo_pots")
        .update({
          status: "payout_sent",
          payout_reference: payoutReference || `MP-${Date.now().toString().slice(-8)}`,
          payout_sent_at: nowIso,
          payout_sent_by: session.user?.email || "Super Admin",
          updated_at: nowIso,
        })
        .eq("id", pot.id)
        .select("*")
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }

      // Notify member to confirm receipt (2-way handshake)
      try {
        const { data: u } = await adminClient
          .from("users")
          .select("email, first_name, bank_name, account_number")
          .eq("id", pot.user_id)
          .maybeSingle();

        const amount = Number(pot.current_balance || 0);
        await adminClient.from("notifications").insert({
          user_id: pot.user_id,
          title: "💸 Solo Pot Payout Sent!",
          message: `₦${amount.toLocaleString()} from "${pot.name}" has been transferred to your ${
            u?.bank_name || "bank"
          } account. Open Solo Pots to confirm receipt.`,
          type: "success",
        });

        if (u?.email) {
          void sendEmail({
            to: u.email,
            subject: `💸 Your ₦${amount.toLocaleString()} Solo Pot Payout Has Been Sent!`,
            html: `
              <div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#0B3022;">
                <h2>Payout Sent, ${u.first_name || "Saver"}!</h2>
                <p>We have transferred <strong>₦${amount.toLocaleString()}</strong> from your matured Solo Pot <strong>"${pot.name}"</strong> to your verified bank account (${u.bank_name || "Bank"} • ${u.account_number || ""}).</p>
                ${payoutReference ? `<p><strong>Transfer Ref:</strong> ${payoutReference}</p>` : ""}
                <p>Once your bank alert arrives, please open <strong>https://ajose.ng/dashboard/solo-pots</strong> and hold to confirm receipt.</p>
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
        message: "Marked transferred via Moniepoint! Member notified for 2-way receipt confirmation.",
      });
    }

    return NextResponse.json({ error: "Unsupported admin Solo Pots action." }, { status: 400 });
  } catch (err: unknown) {
    console.error("[Admin Solo Pots POST Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Action failed." },
      { status: 500 }
    );
  }
}
