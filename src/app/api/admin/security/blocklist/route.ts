import { NextRequest, NextResponse } from "next/server";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { listBlockedIps, blockIp, unblockIp } from "@/utils/security/ipBlocklist";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getSuperAdminSession();
    if (!session.isAuthenticated) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const blocklist = await listBlockedIps();
    return NextResponse.json({ blocklist });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSuperAdminSession();
    if (!session.isAuthenticated || !session.isSuperAdmin) {
      return NextResponse.json({ error: "Forbidden. Super Admin only." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const { ip, unblock, reason, durationHours } = body;

    if (!ip || typeof ip !== "string") {
      return NextResponse.json({ error: "ip is required." }, { status: 400 });
    }

    // Basic IP format guard
    const ipPattern = /^(\d{1,3}\.){3}\d{1,3}$|^[0-9a-fA-F:]+$/;
    if (!ipPattern.test(ip.trim())) {
      return NextResponse.json({ error: "Invalid IP format." }, { status: 400 });
    }

    if (unblock) {
      await unblockIp(ip.trim());
      return NextResponse.json({ success: true, action: "unblocked", ip: ip.trim() });
    }

    if (!reason || typeof reason !== "string") {
      return NextResponse.json({ error: "reason is required when blocking." }, { status: 400 });
    }

    const durationMs =
      typeof durationHours === "number" && durationHours > 0
        ? durationHours * 60 * 60 * 1000
        : null; // null = permanent

    await blockIp(ip.trim(), reason.trim(), durationMs, session.user?.email || "admin");

    return NextResponse.json({
      success: true,
      action: "blocked",
      ip: ip.trim(),
      permanent: durationMs === null,
      blockedUntil: durationMs ? new Date(Date.now() + durationMs).toISOString() : null,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
