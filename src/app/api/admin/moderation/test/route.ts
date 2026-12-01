import { NextRequest, NextResponse } from "next/server";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { evaluateMessageModeration } from "@/utils/chatModeration";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/moderation/test
 * Dry-run tester so Admins can verify how any sample sentence is handled by the live word filter & safety patterns.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSuperAdminSession();
    if (!session.isAuthenticated || session.role === "Event Partner") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const sample = typeof body.sample === "string" ? body.sample.trim() : "";
    if (!sample) {
      return NextResponse.json({ error: "Enter a sample message to test." }, { status: 400 });
    }

    const result = await evaluateMessageModeration(sample);
    return NextResponse.json({
      success: true,
      decision: result.decision,
      sanitizedBody: result.sanitizedBody,
      matchedRule: result.matchedRule,
      matchedCategory: result.matchedCategory,
      userMessage: result.userMessage,
      allMatches: result.allMatches,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Test failed." }, { status: 500 });
  }
}
