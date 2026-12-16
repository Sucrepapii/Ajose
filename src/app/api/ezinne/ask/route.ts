import { NextRequest, NextResponse } from "next/server";
import { getClientIp } from "@/utils/rateLimit";
import { answerAjoseQuestion } from "@/utils/ezinneKnowledge";

export const dynamic = "force-dynamic";

// Lightweight in-memory per-IP throttle (30 questions / minute) — zero DB/API cost
const askRateMap = new Map<string, { count: number; resetAt: number }>();

function checkAskThrottle(ip: string): boolean {
  const now = Date.now();
  const rec = askRateMap.get(ip);
  if (!rec || now > rec.resetAt) {
    askRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    if (askRateMap.size > 2000) {
      for (const [k, v] of askRateMap.entries()) {
        if (now > v.resetAt) askRateMap.delete(k);
      }
    }
    return true;
  }
  if (rec.count >= 30) return false;
  rec.count += 1;
  return true;
}

/**
 * POST /api/ezinne/ask
 * Strictly-scoped Q&A endpoint for Ezinne on the Àjọṣe marketing site.
 * Answers ONLY questions about the Àjọṣe application and declines everything outside it.
 */
export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!checkAskThrottle(ip)) {
      return NextResponse.json(
        { error: "You're asking very fast! Please wait a few seconds before asking Ezinne again." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const raw = typeof body.question === "string" ? body.question.trim() : "";

    if (!raw) {
      return NextResponse.json(
        { error: "Please enter a question about Àjọṣe." },
        { status: 400 }
      );
    }

    if (raw.length > 320) {
      return NextResponse.json(
        { error: "Please keep your question under 320 characters." },
        { status: 400 }
      );
    }

    const result = answerAjoseQuestion(raw);
    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err: any) {
    console.error("POST /api/ezinne/ask error:", err);
    return NextResponse.json(
      { error: "Ezinne had a hiccup. Please try asking again." },
      { status: 500 }
    );
  }
}
