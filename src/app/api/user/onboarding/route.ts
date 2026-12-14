import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/utils/authHelpers";
import { createAdminClient } from "@/utils/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * POST /api/user/onboarding
 * Persists Ezinne 3D Walkthrough & Concierge Dock state into Supabase Auth user_metadata
 * so users switching between Web, iOS, and Android stay seamlessly synced.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json().catch(() => ({}));

    const existingMeta = user.user_metadata || {};
    const updates: Record<string, unknown> = {};

    if (typeof body.tourCompleted === "boolean") {
      updates.onboarding_tour_v2_completed = body.tourCompleted;
      updates.onboarding_tour_v2_updated_at = new Date().toISOString();
    }

    if (typeof body.dockDismissed === "boolean") {
      updates.concierge_dock_dismissed = body.dockDismissed;
    }

    if (typeof body.celebrated100 === "boolean") {
      updates.concierge_celebrated_100 = body.celebrated100;
    }

    if (typeof body.adminTourCompleted === "boolean") {
      updates.admin_onboarding_tour_v1_completed = body.adminTourCompleted;
      updates.admin_onboarding_tour_v1_updated_at = new Date().toISOString();
    }

    if (typeof body.adminDockDismissed === "boolean") {
      updates.admin_concierge_dock_dismissed = body.adminDockDismissed;
    }

    if (typeof body.seenTip === "string" && /^[a-z0-9_-]{2,40}$/i.test(body.seenTip)) {
      const prevTips = Array.isArray(existingMeta.ezinne_seen_tips)
        ? (existingMeta.ezinne_seen_tips as string[])
        : [];
      if (!prevTips.includes(body.seenTip)) {
        updates.ezinne_seen_tips = [...prevTips, body.seenTip].slice(0, 20);
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ success: true, unchanged: true });
    }

    const supabaseAdmin = createAdminClient();
    const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...existingMeta,
        ...updates,
      },
    });

    if (error) {
      console.error("[Onboarding Sync Error]:", error);
      return NextResponse.json({ error: "Failed to save onboarding state." }, { status: 500 });
    }

    return NextResponse.json({ success: true, updated: updates });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to update onboarding state.";
    const status = msg.toLowerCase().includes("unauthorized") ? 401 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
