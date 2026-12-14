import { NextRequest, NextResponse } from "next/server";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { logAdminAction } from "@/utils/adminAudit";
import {
  getMonoGuardSnapshot,
  resetTodayMonoUsage,
  updateMonoGuardConfig,
} from "@/utils/monoGuard";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getSuperAdminSession();
    if (!session.isAuthenticated) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role === "Event Partner") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const snapshot = await getMonoGuardSnapshot();
    return NextResponse.json({ success: true, monoGuard: snapshot });
  } catch (err: any) {
    console.error("GET /api/admin/mono-guard error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load Mono Wallet Guard status." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSuperAdminSession();
    if (!session.isAuthenticated || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role === "Event Partner" || session.role === "Support Auditor") {
      return NextResponse.json(
        { error: "Forbidden. Only Super Admins, Operations Leads, or Risk officers can modify Mono Wallet Guard." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const actorEmail = session.user.email || "admin@ajose.ng";

    if (body.action === "reset_daily_counter") {
      await resetTodayMonoUsage();
      await logAdminAction({
        session,
        action: "mono_guard_reset_daily_counter",
        targetType: "system",
        targetLabel: "Mono Daily Circuit Breaker",
        reason: body.reason || "Admin reset daily billable Mono API counter",
      });
      const snapshot = await getMonoGuardSnapshot();
      return NextResponse.json({
        success: true,
        message: "Today's Mono daily circuit breaker counter has been reset.",
        monoGuard: snapshot,
      });
    }

    const patch: Record<string, any> = {};
    if (typeof body.paused === "boolean") patch.paused = body.paused;
    if (typeof body.pauseReason === "string") patch.pauseReason = body.pauseReason;
    if (body.dailyCallCap !== undefined) patch.dailyCallCap = Number(body.dailyCallCap);
    if (typeof body.requireVerifiedEmail === "boolean") {
      patch.requireVerifiedEmail = body.requireVerifiedEmail;
    }
    if (typeof body.alertEmail === "string") patch.alertEmail = body.alertEmail;

    const updated = await updateMonoGuardConfig(patch, actorEmail);

    await logAdminAction({
      session,
      action:
        typeof body.paused === "boolean"
          ? body.paused
            ? "mono_kill_switch_enabled"
            : "mono_kill_switch_disabled"
          : "mono_guard_config_updated",
      targetType: "system",
      targetLabel: "Mono Wallet Protection Guard",
      reason: body.pauseReason || `Daily cap: ${updated.dailyCallCap}, Verified email gate: ${updated.requireVerifiedEmail}`,
      metadata: {
        paused: updated.paused,
        dailyCallCap: updated.dailyCallCap,
        requireVerifiedEmail: updated.requireVerifiedEmail,
        alertEmail: updated.alertEmail,
      },
    });

    const snapshot = await getMonoGuardSnapshot();
    const message =
      typeof body.paused === "boolean"
        ? body.paused
          ? "Emergency Kill Switch ENABLED — all billable Mono APIs are now frozen."
          : "Kill Switch disabled — Mono banking APIs are live again."
        : "Mono Wallet Guard settings saved.";

    return NextResponse.json({
      success: true,
      message,
      monoGuard: snapshot,
    });
  } catch (err: any) {
    console.error("PATCH /api/admin/mono-guard error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to update Mono Wallet Guard settings." },
      { status: 500 }
    );
  }
}
