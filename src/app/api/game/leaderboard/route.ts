import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { createAdminClient } from "@/utils/supabase/admin";
import { createClient } from "@/utils/supabase/server";
import { cleanAliasInput, validateAlias } from "@/utils/alias";
import {
  ARCHETYPES,
  MAX_POT,
  TOTAL_MONTHS,
  computeGameScore,
  getCurrentNigeriaWeekKey,
  pickArchetype,
  type GameMode,
} from "@/data/ajoGameCards";

export const dynamic = "force-dynamic";

function getClientHash(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for") || "";
  const realIp = req.headers.get("x-real-ip") || "";
  const ip = (forwarded.split(",")[0] || realIp || "unknown").trim();
  const ua = (req.headers.get("user-agent") || "").slice(0, 80);
  return crypto
    .createHash("sha256")
    .update(`ajose_game_v1:${ip}:${ua}`)
    .digest("hex")
    .slice(0, 32);
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /ajo_game_scores/i.test(error.message || "") && /does not exist|schema cache/i.test(error.message || "")
  );
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const modeParam = (searchParams.get("mode") || "manual").toLowerCase();
  const mode: GameMode | "all" =
    modeParam === "auto" ? "auto" : modeParam === "all" ? "all" : "manual";
  const weekKey = getCurrentNigeriaWeekKey();

  try {
    const admin = createAdminClient();
    let query = admin
      .from("ajo_game_scores")
      .select(
        "id, alias, mode, score, month_reached, trust_score, pot_balance, peace_score, archetype_id, archetype_title, survived, week_key, created_at"
      )
      .eq("week_key", weekKey)
      .order("score", { ascending: false })
      .order("trust_score", { ascending: false })
      .order("pot_balance", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(15);

    if (mode !== "all") {
      query = query.eq("mode", mode);
    }

    const { data, error, count } = await query;

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({
          weekKey,
          mode,
          entries: [],
          totalEntries: 0,
          tablePending: true,
        });
      }
      console.error("Leaderboard GET error:", error);
      return NextResponse.json(
        { error: "Unable to load leaderboard right now." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      weekKey,
      mode,
      entries: data || [],
      totalEntries: typeof count === "number" ? count : (data || []).length,
      tablePending: false,
    });
  } catch (err) {
    console.error("Leaderboard GET exception:", err);
    return NextResponse.json({
      weekKey,
      mode,
      entries: [],
      totalEntries: 0,
      tablePending: false,
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawAlias = String(body?.alias || "");
    const cleanedAlias = cleanAliasInput(rawAlias);
    const aliasCheck = validateAlias(cleanedAlias);

    if (!aliasCheck.valid) {
      return NextResponse.json(
        { error: aliasCheck.error || "Please choose a valid nickname (3–20 letters/numbers)." },
        { status: 400 }
      );
    }

    const mode: GameMode = body?.mode === "auto" ? "auto" : "manual";
    const monthReached = Math.max(1, Math.min(TOTAL_MONTHS, Math.round(Number(body?.monthReached) || 1)));
    const potBalance = Math.max(0, Math.min(MAX_POT, Math.round(Number(body?.potBalance) || 0)));
    const peaceScore = Math.max(0, Math.min(100, Math.round(Number(body?.peaceScore) || 0)));
    const trustScore = Math.max(300, Math.min(1000, Math.round(Number(body?.trustScore) || 300)));
    const survived = Boolean(body?.survived) && monthReached === TOTAL_MONTHS && potBalance > 0 && peaceScore > 0;

    // Recompute score & archetype server-side so scores cannot be spoofed
    const serverScore = computeGameScore({
      survived,
      monthReached,
      potBalance,
      peaceScore,
      trustScore,
      mode,
    });
    const archetype = pickArchetype({
      survived,
      monthReached,
      potBalance,
      peaceScore,
      trustScore,
      mode,
    });
    const safeArchetype = ARCHETYPES[archetype.id] || archetype;
    const weekKey = getCurrentNigeriaWeekKey();
    const clientHash = getClientHash(req);

    // Optional logged-in user association (never returned publicly)
    let userId: string | null = null;
    try {
      const supabase = await createClient();
      const { data: authData } = await supabase.auth.getUser();
      userId = authData?.user?.id || null;
    } catch {
      userId = null;
    }

    const admin = createAdminClient();

    // Basic anti-spam rate limit: max 8 submissions per client hash per hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: recentCount, error: rateErr } = await admin
      .from("ajo_game_scores")
      .select("id", { count: "exact", head: true })
      .eq("client_hash", clientHash)
      .gte("created_at", oneHourAgo);

    if (rateErr && isMissingTableError(rateErr)) {
      return NextResponse.json(
        {
          error: "Leaderboard migration is pending setup. Your game score is saved locally so you can still share your card!",
          tablePending: true,
        },
        { status: 503 }
      );
    }

    if (typeof recentCount === "number" && recentCount >= 8) {
      return NextResponse.json(
        { error: "Too many submissions this hour. Please wait a bit before submitting again." },
        { status: 429 }
      );
    }

    const { data: inserted, error: insertError } = await admin
      .from("ajo_game_scores")
      .insert({
        alias: aliasCheck.cleaned,
        mode,
        score: serverScore,
        month_reached: monthReached,
        trust_score: trustScore,
        pot_balance: potBalance,
        peace_score: peaceScore,
        archetype_id: safeArchetype.id,
        archetype_title: safeArchetype.title,
        survived,
        week_key: weekKey,
        user_id: userId,
        client_hash: clientHash,
      })
      .select(
        "id, alias, mode, score, month_reached, trust_score, pot_balance, peace_score, archetype_id, archetype_title, survived, week_key, created_at"
      )
      .single();

    if (insertError) {
      if (isMissingTableError(insertError)) {
        return NextResponse.json(
          {
            error: "Leaderboard migration is pending setup. You can still share your score card!",
            tablePending: true,
          },
          { status: 503 }
        );
      }
      console.error("Leaderboard POST error:", insertError);
      return NextResponse.json(
        { error: "Could not save your score. Please try again." },
        { status: 500 }
      );
    }

    // Calculate player's current rank for this week & mode
    const { count: higherCount } = await admin
      .from("ajo_game_scores")
      .select("id", { count: "exact", head: true })
      .eq("week_key", weekKey)
      .eq("mode", mode)
      .gt("score", serverScore);

    const rank = (higherCount || 0) + 1;

    return NextResponse.json(
      {
        entry: inserted,
        rank,
        weekKey,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Leaderboard POST exception:", err);
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
