import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  ALLOWED_LOCK_MONTHS,
  SOLO_POT_FLAT_FEE_NGN,
  SOLO_POT_MAX_CONTRIBUTION_NGN,
  SOLO_POT_MIN_CONTRIBUTION_NGN,
  computeNextDebitDate,
  computeUnlockDate,
  getFlutterwaveSoloSubaccountId,
  getMonoSoloSecretKey,
  hasSoloPotAccess,
  isPotMatured,
  isSoloPotsTableMissingError,
  isValidLockMonths,
} from "@/utils/soloPots";

export const dynamic = "force-dynamic";

async function getAuthorizedSoloUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const adminClient = createAdminClient();
  const { data: profile } = await adminClient
    .from("users")
    .select(
      "id, first_name, last_name, email, phone, bvn_verified, bank_name, account_number, account_name, is_super_admin"
    )
    .eq("id", user.id)
    .maybeSingle();

  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const isSuperAdmin = Boolean(profile?.is_super_admin);

  if (!hasSoloPotAccess(meta, isSuperAdmin)) {
    return {
      error: NextResponse.json(
        { error: "Solo Pots is currently invite-only. Request access from Àjọṣe Admin." },
        { status: 403 }
      ),
    };
  }

  return { user, profile, meta, isSuperAdmin, adminClient };
}

/**
 * GET /api/solo-pots
 * Lists all Solo Pots & recent ledger rows for the invited member,
 * auto-transitioning any active pots whose unlock_at has arrived -> matured.
 */
export async function GET() {
  try {
    const auth = await getAuthorizedSoloUser();
    if ("error" in auth) return auth.error;

    const { user, profile, meta, adminClient } = auth;

    const { data: pots, error: potsErr } = await adminClient
      .from("solo_pots")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (potsErr) {
      if (isSoloPotsTableMissingError(potsErr)) {
        return NextResponse.json({
          pots: [],
          transactions: [],
          migrationPending: true,
          soloMandateApproved: Boolean(
            meta.mono_solo_mandate_approved === true ||
              String(meta.mono_solo_mandate_status || "").toLowerCase() === "approved"
          ),
          soloMandateId: (meta.mono_solo_mandate_id as string) || null,
          monoSoloConfigured: Boolean(getMonoSoloSecretKey()),
          flwSubaccountConfigured: Boolean(getFlutterwaveSoloSubaccountId()),
          flatFeeNgn: SOLO_POT_FLAT_FEE_NGN,
          bankProfile: {
            bankName: profile?.bank_name || (meta.bank_name as string) || "",
            accountNumber: profile?.account_number || (meta.account_number as string) || "",
            accountName: profile?.account_name || (meta.account_name as string) || "",
            bvnVerified: Boolean(profile?.bvn_verified || meta.bvn_verified),
          },
        });
      }
      return NextResponse.json({ error: potsErr.message }, { status: 500 });
    }

    // Auto-flip any active pot that has passed unlock_at to matured
    const nowIso = new Date().toISOString();
    const updatedPots = await Promise.all(
      (pots || []).map(async (pot) => {
        if (pot.status === "active" && isPotMatured(pot)) {
          await adminClient
            .from("solo_pots")
            .update({ status: "matured", auto_debit_enabled: false, updated_at: nowIso })
            .eq("id", pot.id);
          return { ...pot, status: "matured", auto_debit_enabled: false };
        }
        return pot;
      })
    );

    const { data: transactions } = await adminClient
      .from("solo_pot_transactions")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);

    return NextResponse.json({
      pots: updatedPots,
      transactions: transactions || [],
      migrationPending: false,
      soloMandateApproved: Boolean(
        meta.mono_solo_mandate_approved === true ||
          String(meta.mono_solo_mandate_status || "").toLowerCase() === "approved"
      ),
      soloMandateId: (meta.mono_solo_mandate_id as string) || null,
      monoSoloConfigured: Boolean(getMonoSoloSecretKey()),
      flwSubaccountConfigured: Boolean(getFlutterwaveSoloSubaccountId()),
      flatFeeNgn: SOLO_POT_FLAT_FEE_NGN,
      bankProfile: {
        bankName: profile?.bank_name || (meta.bank_name as string) || "",
        accountNumber: profile?.account_number || (meta.account_number as string) || "",
        accountName: profile?.account_name || (meta.account_name as string) || "",
        bvnVerified: Boolean(profile?.bvn_verified || meta.bvn_verified),
      },
    });
  } catch (err: unknown) {
    console.error("[Solo Pots GET Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Solo Pots." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/solo-pots
 * Creates a strictly hard-locked (3, 6, 9, or 12 months) Solo Pot.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthorizedSoloUser();
    if ("error" in auth) return auth.error;

    const { user, profile, meta, adminClient } = auth;
    const body = await req.json().catch(() => ({}));

    const name = String(body.name || "").trim().slice(0, 60);
    const category = String(body.category || "goal").trim().slice(0, 32);
    const lockMonths = Number(body.lockMonths);
    const fundingMode = body.fundingMode === "manual_only" ? "manual_only" : "mono_auto";
    const autoDebitAmount =
      fundingMode === "mono_auto" ? Math.round(Number(body.autoDebitAmount || 0)) : 0;
    const targetAmount = Math.max(0, Math.round(Number(body.targetAmount || 0)));
    const debitDay = Math.max(1, Math.min(28, Math.floor(Number(body.debitDay || 25))));

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Please give your Solo Pot a name (at least 2 characters)." },
        { status: 400 }
      );
    }

    if (!isValidLockMonths(lockMonths)) {
      return NextResponse.json(
        {
          error: `Lock duration must be strictly one of: ${ALLOWED_LOCK_MONTHS.join(", ")} months.`,
        },
        { status: 400 }
      );
    }

    const bvnVerified = Boolean(profile?.bvn_verified || meta.bvn_verified);
    if (!bvnVerified) {
      return NextResponse.json(
        { error: "Please complete BVN verification before creating a locked Solo Pot." },
        { status: 403 }
      );
    }

    if (fundingMode === "mono_auto") {
      if (
        autoDebitAmount < SOLO_POT_MIN_CONTRIBUTION_NGN ||
        autoDebitAmount > SOLO_POT_MAX_CONTRIBUTION_NGN
      ) {
        return NextResponse.json(
          {
            error: `Monthly auto-save amount must be between ₦${SOLO_POT_MIN_CONTRIBUTION_NGN.toLocaleString()} and ₦${SOLO_POT_MAX_CONTRIBUTION_NGN.toLocaleString()}.`,
          },
          { status: 400 }
        );
      }
    }

    const now = new Date();
    const unlockAt = computeUnlockDate(lockMonths, now);
    const nextDebitAt =
      fundingMode === "mono_auto" ? computeNextDebitDate(debitDay, now).toISOString() : null;

    const { data: created, error: createErr } = await adminClient
      .from("solo_pots")
      .insert({
        user_id: user.id,
        name,
        category,
        target_amount: targetAmount || (fundingMode === "mono_auto" ? autoDebitAmount * lockMonths : 0),
        current_balance: 0,
        funding_mode: fundingMode,
        auto_debit_enabled: fundingMode === "mono_auto",
        auto_debit_amount: autoDebitAmount,
        debit_day: debitDay,
        next_debit_at: nextDebitAt,
        lock_months: lockMonths,
        unlock_at: unlockAt.toISOString(),
        lock_mode: "strict",
        status: "active",
      })
      .select("*")
      .single();

    if (createErr) {
      if (isSoloPotsTableMissingError(createErr)) {
        return NextResponse.json(
          { error: "Solo Pots database migration (20261222_solo_pots.sql) must be applied in Supabase first." },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: createErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      pot: created,
      message: `${name} locked for ${lockMonths} months (unlocks ${unlockAt.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}).`,
    });
  } catch (err: unknown) {
    console.error("[Solo Pots POST Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create Solo Pot." },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/solo-pots
 * Allows invited user to pause/resume Mono auto-debit or adjust monthly debit amount.
 * Strictly forbids altering `unlock_at` or `lock_months` (hard lock).
 */
export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthorizedSoloUser();
    if ("error" in auth) return auth.error;

    const { user, adminClient } = auth;
    const body = await req.json().catch(() => ({}));
    const potId = String(body.potId || "").trim();

    if (!potId) {
      return NextResponse.json({ error: "potId is required." }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await adminClient
      .from("solo_pots")
      .select("*")
      .eq("id", potId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: "Solo Pot not found." }, { status: 404 });
    }

    if (existing.status !== "active") {
      return NextResponse.json(
        { error: "Only active Solo Pots can update auto-save preferences." },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof body.autoDebitEnabled === "boolean") {
      updates.auto_debit_enabled = body.autoDebitEnabled;
      if (body.autoDebitEnabled && !existing.next_debit_at) {
        updates.next_debit_at = computeNextDebitDate(existing.debit_day || 25).toISOString();
      }
    }

    if (body.autoDebitAmount !== undefined) {
      const amount = Math.round(Number(body.autoDebitAmount));
      if (amount < SOLO_POT_MIN_CONTRIBUTION_NGN || amount > SOLO_POT_MAX_CONTRIBUTION_NGN) {
        return NextResponse.json(
          {
            error: `Monthly auto-save amount must be between ₦${SOLO_POT_MIN_CONTRIBUTION_NGN.toLocaleString()} and ₦${SOLO_POT_MAX_CONTRIBUTION_NGN.toLocaleString()}.`,
          },
          { status: 400 }
        );
      }
      updates.auto_debit_amount = amount;
      updates.funding_mode = "mono_auto";
    }

    if (body.debitDay !== undefined) {
      const safeDay = Math.max(1, Math.min(28, Math.floor(Number(body.debitDay))));
      updates.debit_day = safeDay;
      updates.next_debit_at = computeNextDebitDate(safeDay).toISOString();
    }

    const { data: updated, error: updErr } = await adminClient
      .from("solo_pots")
      .update(updates)
      .eq("id", potId)
      .eq("user_id", user.id)
      .select("*")
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, pot: updated });
  } catch (err: unknown) {
    console.error("[Solo Pots PATCH Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update Solo Pot." },
      { status: 500 }
    );
  }
}
