import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { getModerationConfig, invalidateModerationCache } from "@/utils/chatModeration";

export const dynamic = "force-dynamic";

async function requireModerationAdmin() {
  const session = await getSuperAdminSession();
  if (!session.isAuthenticated || !session.user) {
    return { ok: false as const, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (session.role === "Event Partner") {
    return { ok: false as const, response: NextResponse.json({ error: "Forbidden." }, { status: 403 }) };
  }
  return { ok: true as const, session };
}

export async function GET() {
  try {
    const auth = await requireModerationAdmin();
    if (!auth.ok) return auth.response;

    const { settings, tablesMissing } = await getModerationConfig();
    return NextResponse.json({ success: true, settings, tablesMissing });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch moderation settings." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireModerationAdmin();
    if (!auth.ok) return auth.response;

    const body = await req.json().catch(() => ({}));
    const payload = {
      id: 1,
      block_phone_numbers: Boolean(body.block_phone_numbers),
      block_external_links: Boolean(body.block_external_links),
      block_bank_or_bvn_numbers: Boolean(body.block_bank_or_bvn_numbers),
      auto_mute_after_violations: Math.min(50, Math.max(0, Number(body.auto_mute_after_violations ?? 5))),
      auto_mute_hours: Math.min(720, Math.max(1, Number(body.auto_mute_hours ?? 24))),
      updated_by: auth.session.user!.id,
      updated_at: new Date().toISOString(),
    };

    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from("chat_moderation_settings")
      .upsert(payload, { onConflict: "id" })
      .select("block_phone_numbers, block_external_links, block_bank_or_bvn_numbers, auto_mute_after_violations, auto_mute_hours")
      .single();

    if (error) throw new Error(error.message);

    invalidateModerationCache();
    return NextResponse.json({
      success: true,
      settings: data,
      message: "Safety rules updated live across all circles.",
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to update moderation settings." }, { status: 500 });
  }
}
