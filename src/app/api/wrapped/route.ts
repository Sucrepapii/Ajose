import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { getWrappedAvailability } from "@/utils/wrappedWindow";
import { getOrBuildUserWrapped, type AjoseWrappedData } from "@/utils/wrappedEngine";

export const dynamic = "force-dynamic";

function buildDemoSampleWrapped(year: number, alias: string, firstName: string): AjoseWrappedData {
  return {
    year,
    generatedAt: new Date().toISOString(),
    isPreview: true,
    isLowActivity: false,
    member: {
      userId: "demo-preview",
      firstName: firstName || "Tunde",
      fullName: firstName || "Tunde Adeyemi",
      alias: alias || "@tunde_lagos",
      bankName: "GTBank",
      creditScore: 94,
      trustTier: "Elite Standing",
      joinedYear: Math.max(2026, year - 1),
      referralCode: (alias || "TUNDE").replace(/^@/, "").toUpperCase().slice(0, 10),
      bvnVerified: true,
    },
    savings: {
      totalSaved: 2450000,
      contributionCount: 12,
      percentileTopPct: 8,
      previousYearSaved: year >= 2028 ? 1720000 : null,
      yoyGrowthPct: year >= 2028 ? 42 : null,
    },
    payouts: {
      totalPayouts: 2400000,
      payoutCount: 2,
      biggestPayoutAmount: 1200000,
      biggestPayoutCircle: "Lagos Tech Founders Circle",
      biggestPayoutDate: `28 Nov ${year}`,
      hadQ4Payout: true,
      nextScheduledCircle: "Victoria Island Builders",
    },
    discipline: {
      onTimeRate: 100,
      successfulDebits: 12,
      failedDebits: 0,
      longestStreak: 12,
      isZeroDefaultHero: true,
    },
    rhythm: {
      monthlySeries: [
        { monthIndex: 0, monthShort: "Jan", monthFull: "January", amount: 150000 },
        { monthIndex: 1, monthShort: "Feb", monthFull: "February", amount: 150000 },
        { monthIndex: 2, monthShort: "Mar", monthFull: "March", amount: 200000 },
        { monthIndex: 3, monthShort: "Apr", monthFull: "April", amount: 150000 },
        { monthIndex: 4, monthShort: "May", monthFull: "May", amount: 200000 },
        { monthIndex: 5, monthShort: "Jun", monthFull: "June", amount: 200000 },
        { monthIndex: 6, monthShort: "Jul", monthFull: "July", amount: 200000 },
        { monthIndex: 7, monthShort: "Aug", monthFull: "August", amount: 200000 },
        { monthIndex: 8, monthShort: "Sep", monthFull: "September", amount: 250000 },
        { monthIndex: 9, monthShort: "Oct", monthFull: "October", amount: 250000 },
        { monthIndex: 10, monthShort: "Nov", monthFull: "November", amount: 300000 },
        { monthIndex: 11, monthShort: "Dec", monthFull: "December", amount: 200000 },
      ],
      peakMonthName: "November",
      peakMonthAmount: 300000,
      favoriteFrequency: "Monthly",
    },
    tribe: {
      circlesCount: 4,
      completedCirclesCount: 2,
      coSaversCount: 28,
      topCircleName: "Lagos Tech Founders Circle",
      isOrganizer: false,
      organizedCirclesCount: 0,
      estimatedOrganizerEarnings: 0,
      chatMessagesCount: 46,
      referralsCount: 5,
    },
    persona: {
      id: "odogwu_saver",
      title: "ODOGWU SAVER",
      tagline: "Heavyweight discipline. Your bank account definitely felt the upgrade.",
      badgeEmoji: "🏆",
    },
  };
}

/**
 * GET /api/wrapped
 * Returns the authenticated member's "Your Àjọṣe Wrapped" payload.
 * Strictly live during December (WAT) starting 2027+, with Super Admin ?preview=1 support.
 */
export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const availability = getWrappedAvailability();
    const wantsPreview = req.nextUrl.searchParams.get("preview") === "1";
    const wantsDemo = req.nextUrl.searchParams.get("demo") === "1";
    const yearParam = Number(req.nextUrl.searchParams.get("year") || 0);

    let isAdminPreview = false;
    if (!availability.isLiveWindow || wantsPreview || wantsDemo) {
      const adminSession = await getSuperAdminSession().catch(() => ({
        isAuthenticated: false,
        isSuperAdmin: false,
        role: null,
      }));
      isAdminPreview = Boolean(adminSession.isAuthenticated && adminSession.isSuperAdmin);
    }

    if (!availability.isLiveWindow && !isAdminPreview) {
      return NextResponse.json(
        {
          available: false,
          nextLaunchLabel: availability.nextLaunchLabel,
          message: `Your Àjọṣe Wrapped unlocks in ${availability.nextLaunchLabel}.`,
        },
        { status: 403 }
      );
    }

    const targetYear =
      isAdminPreview && yearParam >= 2026 && yearParam <= 2100
        ? yearParam
        : availability.editionYear;

    if (isAdminPreview && wantsDemo) {
      const meta = user.user_metadata || {};
      const demo = buildDemoSampleWrapped(
        targetYear,
        meta.nickname ? `@${String(meta.nickname).replace(/^@/, "")}` : "@tunde_lagos",
        meta.first_name || "Tunde"
      );
      return NextResponse.json({ available: true, data: demo });
    }

    const data = await getOrBuildUserWrapped(user.id, targetYear, {
      isPreview: !availability.isLiveWindow || wantsPreview,
      bypassCache: wantsPreview,
    });

    return NextResponse.json({ available: true, data });
  } catch (err: any) {
    console.error("GET /api/wrapped error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load Your Àjọṣe Wrapped." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/wrapped
 * Records share telemetry (share_count increment) when a user downloads or shares their Wrapped card.
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const year = Number(body.year) || getWrappedAvailability().editionYear;

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from("wrapped_snapshots")
      .select("share_count")
      .eq("user_id", user.id)
      .eq("year", year)
      .maybeSingle();

    if (existing) {
      await admin
        .from("wrapped_snapshots")
        .update({
          share_count: Number(existing.share_count || 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id)
        .eq("year", year);
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: true });
  }
}
