import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { validateAlias, getAliasCooldownStatus } from "@/utils/alias";

export const dynamic = "force-dynamic";

/**
 * POST /api/user/alias
 * Sets or updates the authenticated user's public @alias.
 * Enforces:
 *  - Format & reserved-word rules
 *  - Anti-real-name check (cannot include legal first or last name)
 *  - Case-insensitive global uniqueness
 *  - 30-day cooldown after an alias has been explicitly set
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized. Please log in." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const rawAlias = String(body.alias || "");

    const adminClient = createAdminClient();
    const { data: dbUser } = await adminClient
      .from("users")
      .select("id, first_name, last_name, nickname, alias_normalized, alias_set_at, alias_auto_generated")
      .eq("id", user.id)
      .maybeSingle();

    const firstName = dbUser?.first_name || user.user_metadata?.first_name || "";
    const lastName = dbUser?.last_name || user.user_metadata?.last_name || "";

    const check = validateAlias(rawAlias, { firstName, lastName });
    if (!check.valid) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    // No-op if user is re-submitting their exact current custom alias
    const isSameAlias =
      dbUser?.alias_normalized === check.normalized &&
      dbUser?.nickname === check.cleaned &&
      Boolean(dbUser?.alias_set_at);

    if (isSameAlias) {
      return NextResponse.json({
        success: true,
        alias: check.cleaned,
        message: `Your public alias is @${check.cleaned}.`,
      });
    }

    // Enforce 30-day cooldown if user already explicitly set an alias before
    const effectiveSetAt = dbUser?.alias_set_at || user.user_metadata?.alias_set_at || null;
    if (effectiveSetAt && !dbUser?.alias_auto_generated) {
      const cooldown = getAliasCooldownStatus(effectiveSetAt);
      if (!cooldown.canChange) {
        return NextResponse.json(
          {
            error: `You can change your public alias again in ${cooldown.daysRemaining} day${cooldown.daysRemaining === 1 ? "" : "s"} (30-day cooldown to protect circle clarity).`,
            cooldown,
          },
          { status: 429 }
        );
      }
    }

    // Check case-insensitive global uniqueness
    const { data: existingByNorm } = await adminClient
      .from("users")
      .select("id")
      .eq("alias_normalized", check.normalized)
      .limit(2);

    const { data: existingByNick } = await adminClient
      .from("users")
      .select("id")
      .ilike("nickname", check.cleaned)
      .limit(2);

    const takenByOther = [...(existingByNorm || []), ...(existingByNick || [])].some(
      (row) => row.id !== user.id
    );

    if (takenByOther) {
      return NextResponse.json(
        { error: `@${check.cleaned} is already taken. Please pick another alias.` },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();

    // Persist to public.users
    const { error: updateErr } = await adminClient
      .from("users")
      .update({
        nickname: check.cleaned,
        alias_normalized: check.normalized,
        alias_set_at: nowIso,
        alias_auto_generated: false,
      })
      .eq("id", user.id);

    if (updateErr) {
      // Fallback if migration columns aren't applied yet: still save nickname cleanly
      if (updateErr.message?.includes("column") && updateErr.message?.includes("does not exist")) {
        const { error: fallbackErr } = await adminClient
          .from("users")
          .update({ nickname: check.cleaned })
          .eq("id", user.id);
        if (fallbackErr) throw new Error(fallbackErr.message);
      } else if (updateErr.code === "23505") {
        return NextResponse.json(
          { error: `@${check.cleaned} is already taken. Please pick another alias.` },
          { status: 409 }
        );
      } else {
        throw new Error(updateErr.message);
      }
    }

    // Sync Supabase Auth user_metadata
    await adminClient.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...(user.user_metadata || {}),
        nickname: check.cleaned,
        alias_set_at: nowIso,
      },
    }).catch((e) => console.warn("Could not sync alias to auth metadata:", e));

    return NextResponse.json({
      success: true,
      alias: check.cleaned,
      alias_set_at: nowIso,
      message: `Public alias set to @${check.cleaned}!`,
    });
  } catch (err: any) {
    console.error("Set alias error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to update alias." },
      { status: 500 }
    );
  }
}
