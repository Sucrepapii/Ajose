import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { getWrappedAvailability } from "@/utils/wrappedWindow";
import { getOrBuildUserWrapped, type AjoseWrappedData } from "@/utils/wrappedEngine";
import { AjoseWrappedExperience } from "@/components/wrapped/AjoseWrappedExperience";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Your Àjọṣe Wrapped | Year in Review",
  description: "Unwrap your annual savings milestones, payout moments, and Àjọṣe Saver Persona.",
};

function buildSamplePreview(year: number, alias: string, firstName: string): AjoseWrappedData {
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

export default async function DashboardWrappedPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; demo?: string; year?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/dashboard/wrapped");
  }

  const sp = await searchParams;
  const availability = getWrappedAvailability();
  const wantsPreview = sp.preview === "1";
  const wantsDemo = sp.demo === "1";
  const requestedYear = Number(sp.year || 0);

  let isSuperAdmin = false;
  if (!availability.isLiveWindow || wantsPreview || wantsDemo) {
    const adminSession = await getSuperAdminSession().catch(() => ({
      isAuthenticated: false,
      isSuperAdmin: false,
    }));
    isSuperAdmin = Boolean(adminSession.isAuthenticated && adminSession.isSuperAdmin);
  }

  // Strictly block regular users outside December 2027+
  if (!availability.isLiveWindow && !isSuperAdmin) {
    redirect("/dashboard");
  }

  const editionYear =
    isSuperAdmin && requestedYear >= 2026 && requestedYear <= 2100
      ? requestedYear
      : availability.editionYear;

  const meta = user.user_metadata || {};
  const data =
    isSuperAdmin && wantsDemo
      ? buildSamplePreview(
          editionYear,
          meta.nickname ? `@${String(meta.nickname).replace(/^@/, "")}` : "@tunde_lagos",
          meta.first_name || "Tunde"
        )
      : await getOrBuildUserWrapped(user.id, editionYear, {
          isPreview: !availability.isLiveWindow || wantsPreview,
          bypassCache: wantsPreview,
        });

  return (
    <AjoseWrappedExperience
      initialData={data}
      isSuperAdminPreview={isSuperAdmin && (!availability.isLiveWindow || wantsPreview || wantsDemo)}
      demoMode={Boolean(isSuperAdmin && wantsDemo)}
    />
  );
}
