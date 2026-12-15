import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getClientIp } from "@/utils/rateLimit";
import {
  MAX_BVN_FAILED_ATTEMPTS,
  notifyAdminsOfBvnEvent,
} from "@/utils/bvnSecurity";

export const dynamic = "force-dynamic";

const NUDGE_COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 hours between nudges per account

/**
 * POST /api/mono/bvn/nudge
 * Lets a BVN-locked member send an instant push email & admin notification
 * requesting manual BVN unlock (rate-limited to once every 2 hours).
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const meta = user.user_metadata || {};
    const isLocked = Boolean(
      meta.bvn_locked_at || Number(meta.bvn_failed_attempts || 0) >= MAX_BVN_FAILED_ATTEMPTS
    );

    if (meta.bvn_verified === true) {
      return NextResponse.json({
        success: true,
        message: "Your BVN is already verified!",
      });
    }

    if (!isLocked) {
      return NextResponse.json(
        { error: "Your account is not locked. You can continue verifying your BVN directly." },
        { status: 400 }
      );
    }

    if (meta.bvn_last_nudge_at) {
      const elapsed = Date.now() - new Date(meta.bvn_last_nudge_at).getTime();
      if (elapsed >= 0 && elapsed < NUDGE_COOLDOWN_MS) {
        const minsLeft = Math.max(1, Math.ceil((NUDGE_COOLDOWN_MS - elapsed) / 60_000));
        return NextResponse.json(
          {
            error: `We already notified Àjọṣe Support! You can send another nudge in ${minsLeft} minute${minsLeft === 1 ? "" : "s"}.`,
            cooldownMinutes: minsLeft,
          },
          { status: 429 }
        );
      }
    }

    const body = await req.json().catch(() => ({}));
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 240) : "";

    const adminClient = createAdminClient();
    await adminClient.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...meta,
        bvn_last_nudge_at: new Date().toISOString(),
        ...(note ? { bvn_last_nudge_note: note } : {}),
      },
    });

    await notifyAdminsOfBvnEvent({
      kind: "nudge",
      user,
      reason: meta.bvn_last_failed_reason || "manual_unlock_nudge",
      note,
      ip: getClientIp(req),
    });

    return NextResponse.json({
      success: true,
      message:
        "Support has been notified! An Àjọṣe admin will review and unlock your BVN check shortly.",
    });
  } catch (err: any) {
    console.error("POST /api/mono/bvn/nudge error:", err);
    return NextResponse.json(
      { error: "Failed to notify support. Please email hello@ajose.ng." },
      { status: 500 }
    );
  }
}
