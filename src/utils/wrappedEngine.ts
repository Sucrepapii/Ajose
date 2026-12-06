import { createAdminClient } from "@/utils/supabase/admin";

export type WrappedPersonaId =
  | "circle_chair"
  | "odogwu_saver"
  | "zero_wahala"
  | "detty_december_boss"
  | "quiet_billionaire"
  | "tribe_pillar"
  | "steady_builder"
  | "fresh_tribe";

export interface WrappedPersona {
  id: WrappedPersonaId;
  title: string;
  tagline: string;
  badgeEmoji: string;
}

export interface MonthlyPulsePoint {
  monthIndex: number; // 0-11
  monthShort: string;
  monthFull: string;
  amount: number;
}

export interface AjoseWrappedData {
  year: number;
  generatedAt: string;
  isPreview: boolean;
  isLowActivity: boolean;
  member: {
    userId: string;
    firstName: string;
    fullName: string;
    alias: string;
    bankName: string;
    creditScore: number;
    trustTier: string;
    joinedYear: number;
    referralCode: string;
    bvnVerified: boolean;
  };
  savings: {
    totalSaved: number;
    contributionCount: number;
    percentileTopPct: number; // e.g., 8 => "Top 8% of Àjọṣe Savers"
    previousYearSaved: number | null;
    yoyGrowthPct: number | null; // only populated when previousYearSaved > 0
  };
  payouts: {
    totalPayouts: number;
    payoutCount: number;
    biggestPayoutAmount: number;
    biggestPayoutCircle: string | null;
    biggestPayoutDate: string | null;
    hadQ4Payout: boolean;
    nextScheduledCircle: string | null;
  };
  discipline: {
    onTimeRate: number; // 0-100
    successfulDebits: number;
    failedDebits: number;
    longestStreak: number;
    isZeroDefaultHero: boolean;
  };
  rhythm: {
    monthlySeries: MonthlyPulsePoint[];
    peakMonthName: string;
    peakMonthAmount: number;
    favoriteFrequency: string;
  };
  tribe: {
    circlesCount: number;
    completedCirclesCount: number;
    coSaversCount: number;
    topCircleName: string | null;
    isOrganizer: boolean;
    organizedCirclesCount: number;
    estimatedOrganizerEarnings: number;
    chatMessagesCount: number;
    referralsCount: number;
  };
  persona: WrappedPersona;
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function getTrustTierLabel(score: number): string {
  if (score >= 85) return "Elite Standing";
  if (score >= 70) return "Excellent";
  if (score >= 55) return "Good Standing";
  if (score >= 30) return "Verified Saver";
  return "Getting Started";
}

function getLagosYearAndMonth(isoString: string): { year: number; monthIdx: number } | null {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "numeric",
  }).formatToParts(dt);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  if (!year || !month) return null;
  return { year, monthIdx: month - 1 };
}

function resolvePersona(params: {
  isLowActivity: boolean;
  isOrganizer: boolean;
  percentileTopPct: number;
  totalSaved: number;
  onTimeRate: number;
  successfulDebits: number;
  failedDebits: number;
  hadQ4Payout: boolean;
  chatMessagesCount: number;
  circlesCount: number;
  referralsCount: number;
  nextYear: number;
}): WrappedPersona {
  if (params.isLowActivity) {
    return {
      id: "fresh_tribe",
      title: "FRESH TRIBE MEMBER",
      tagline: `Verified, locked in, and ready to stack big in ${params.nextYear}.`,
      badgeEmoji: "✨",
    };
  }
  if (params.isOrganizer) {
    return {
      id: "circle_chair",
      title: "THE CIRCLE CHAIR",
      tagline: "You kept the tribe moving and the pots flowing. True leadership energy.",
      badgeEmoji: "👑",
    };
  }
  if (params.percentileTopPct <= 10 && params.totalSaved > 0) {
    return {
      id: "odogwu_saver",
      title: "ODOGWU SAVER",
      tagline: "Heavyweight discipline. Your bank account definitely felt the upgrade.",
      badgeEmoji: "🏆",
    };
  }
  if (params.successfulDebits >= 6 && params.failedDebits === 0 && params.onTimeRate === 100) {
    return {
      id: "zero_wahala",
      title: "ZERO-WAHALA MACHINE",
      tagline: "Not a single missed sweep. Mono didn't even have to knock twice.",
      badgeEmoji: "⚡",
    };
  }
  if (params.hadQ4Payout) {
    return {
      id: "detty_december_boss",
      title: "DETTY DECEMBER BOSS",
      tagline: "While others were calculating budgets, your pot was already landing.",
      badgeEmoji: "🥂",
    };
  }
  if (params.successfulDebits >= 4 && params.chatMessagesCount <= 2) {
    return {
      id: "quiet_billionaire",
      title: "QUIET BILLIONAIRE",
      tagline: "Zero noise in the group chat. Just pure, quiet execution.",
      badgeEmoji: "🕶️",
    };
  }
  if (params.circlesCount >= 3 || params.referralsCount >= 2) {
    return {
      id: "tribe_pillar",
      title: "TRIBE PILLAR",
      tagline: "Every great saving circle needs someone this solid on the roster.",
      badgeEmoji: "🤝",
    };
  }
  return {
    id: "steady_builder",
    title: "STEADY BUILDER",
    tagline: `Brick by brick, turn by turn — ${params.nextYear} is about to be huge.`,
    badgeEmoji: "🧱",
  };
}

function isMissingTableError(error: any): boolean {
  if (!error) return false;
  const msg = String(error.message || "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    error.code === "PGRST204" ||
    msg.includes("does not exist") ||
    msg.includes("schema cache") ||
    msg.includes("could not find the table")
  );
}

/**
 * Computes (or serves from 24h cache) a member's real "Your Àjọṣe Wrapped" payload.
 */
export async function getOrBuildUserWrapped(
  userId: string,
  year: number,
  options: { isPreview?: boolean; bypassCache?: boolean } = {}
): Promise<AjoseWrappedData> {
  const supabase = createAdminClient();
  const isPreview = Boolean(options.isPreview);

  // 1. Attempt 24h snapshot cache hit (skipped in bypassCache mode)
  if (!options.bypassCache) {
    try {
      const { data: cached, error } = await supabase
        .from("wrapped_snapshots")
        .select("payload, updated_at")
        .eq("user_id", userId)
        .eq("year", year)
        .maybeSingle();

      if (!error && cached?.payload && cached.updated_at) {
        const ageMs = Date.now() - new Date(cached.updated_at).getTime();
        if (ageMs < 24 * 60 * 60 * 1000) {
          // Bump viewed_at asynchronously
          supabase
            .from("wrapped_snapshots")
            .update({ viewed_at: new Date().toISOString() })
            .eq("user_id", userId)
            .eq("year", year)
            .then(() => {}, () => {});

          return {
            ...(cached.payload as AjoseWrappedData),
            isPreview,
          };
        }
      }
    } catch {
      // Ignore cache lookup failure if migration not run yet
    }
  }

  // 2. Fetch member profile + auth metadata + memberships + messages + referrals in parallel
  const yearStartIso = `${year}-01-01T00:00:00.000Z`;
  const prevYearStartIso = `${year - 1}-01-01T00:00:00.000Z`;
  const yearEndIso = `${year + 1}-01-02T00:00:00.000Z`; // buffer for UTC+1 boundary

  const [
    profileRes,
    authRes,
    membershipsRes,
    chatRes,
    referralsRes,
    platformYearContribsRes,
  ] = await Promise.all([
    supabase
      .from("users")
      .select("id, first_name, last_name, nickname, email, bank_name, credit_score, bvn_verified, referral_code, created_at")
      .eq("id", userId)
      .maybeSingle(),
    supabase.auth.admin.getUserById(userId).catch(() => ({ data: { user: null } })),
    supabase
      .from("memberships")
      .select(`
        id, role, status, payout_turn, joined_at, created_at,
        groups (
          id, name, status, contribution_amount, max_members, frequency, admin_commission_pct, admin_id, created_at
        )
      `)
      .eq("user_id", userId),
    supabase
      .from("group_messages")
      .select("id", { count: "exact", head: true })
      .eq("sender_id", userId)
      .gte("created_at", yearStartIso)
      .lt("created_at", yearEndIso)
      .then((r) => r, () => ({ count: 0, error: null })),
    supabase
      .from("users")
      .select("id", { count: "exact", head: true })
      .eq("referred_by", userId)
      .then((r) => r, () => ({ count: 0, error: null })),
    // All settled contributions in target year to compute accurate percentile rank
    supabase
      .from("transactions")
      .select("amount, created_at, memberships ( user_id )")
      .eq("type", "contribution")
      .eq("status", "successful")
      .gte("created_at", yearStartIso)
      .lt("created_at", yearEndIso)
      .limit(5000),
  ]);

  const profile = profileRes.data as any;
  const authUser = authRes?.data?.user;
  const meta = authUser?.user_metadata || {};

  const firstName = profile?.first_name || meta.first_name || "Saver";
  const lastName = profile?.last_name || meta.last_name || "";
  const fullName = `${firstName} ${lastName}`.trim() || authUser?.email || "Àjọṣe Member";
  const rawNick = profile?.nickname || meta.nickname || firstName.toLowerCase().replace(/[^a-z0-9_]/g, "");
  const alias = rawNick ? (rawNick.startsWith("@") ? rawNick : `@${rawNick}`) : "@member";
  const creditScore = Number(profile?.credit_score ?? (profile?.bvn_verified ? 30 : 0));
  const joinedIso = profile?.created_at || authUser?.created_at || new Date().toISOString();
  const joinedYear = new Date(joinedIso).getFullYear() || year;
  const referralCode =
    profile?.referral_code ||
    meta.referral_code ||
    rawNick.replace(/^@/, "").toUpperCase().slice(0, 10) ||
    userId.slice(0, 8).toUpperCase();

  const memberships = (membershipsRes.data || []) as any[];
  const membershipIds = memberships.map((m) => m.id);
  const membershipById = new Map(memberships.map((m) => [m.id, m]));
  const groupIds = Array.from(new Set(memberships.map((m) => m.groups?.id).filter(Boolean)));

  // 3. Fetch member's transactions (current year + previous year for YoY) & co-savers in their circles
  const [userTxsRes, coMembersRes] = await Promise.all([
    membershipIds.length > 0
      ? supabase
          .from("transactions")
          .select("id, membership_id, amount, type, status, cycle_turn, created_at")
          .in("membership_id", membershipIds)
          .gte("created_at", prevYearStartIso)
          .lt("created_at", yearEndIso)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as any[] }),
    groupIds.length > 0
      ? supabase
          .from("memberships")
          .select("user_id, group_id")
          .in("group_id", groupIds)
          .neq("user_id", userId)
      : Promise.resolve({ data: [] as any[] }),
  ]);

  const rawTxs = (userTxsRes.data || []) as any[];

  // Filter strictly by Africa/Lagos year
  const yearTxs: any[] = [];
  let previousYearSaved = 0;

  for (const tx of rawTxs) {
    if (!tx.created_at) continue;
    const lagos = getLagosYearAndMonth(tx.created_at);
    if (!lagos) continue;
    if (lagos.year === year) {
      yearTxs.push({ ...tx, _monthIdx: lagos.monthIdx });
    } else if (lagos.year === year - 1 && tx.type === "contribution" && tx.status === "successful") {
      previousYearSaved += Number(tx.amount || 0);
    }
  }

  // Monthly 12-bar series
  const monthlySeries: MonthlyPulsePoint[] = MONTH_SHORT.map((short, idx) => ({
    monthIndex: idx,
    monthShort: short,
    monthFull: MONTH_FULL[idx],
    amount: 0,
  }));

  let totalSaved = 0;
  let contributionCount = 0;
  let failedDebits = 0;
  let totalPayouts = 0;
  let payoutCount = 0;
  let biggestPayoutAmount = 0;
  let biggestPayoutCircle: string | null = null;
  let biggestPayoutDate: string | null = null;
  let hadQ4Payout = false;

  // Track longest streak of consecutive successful contributions
  let currentStreak = 0;
  let longestStreak = 0;

  // Circle volume tally to identify Top Circle
  const circleVolumeMap = new Map<string, { name: string; volume: number }>();

  for (const tx of yearTxs) {
    const amt = Number(tx.amount || 0);
    const mem = membershipById.get(tx.membership_id);
    const grp = mem?.groups;
    const gId = grp?.id;
    const gName = grp?.name || "Ajo Circle";

    if (tx.type === "contribution") {
      if (tx.status === "successful") {
        totalSaved += amt;
        contributionCount++;
        currentStreak++;
        if (currentStreak > longestStreak) longestStreak = currentStreak;
        monthlySeries[tx._monthIdx].amount += amt;

        if (gId) {
          const prev = circleVolumeMap.get(gId) || { name: gName, volume: 0 };
          prev.volume += amt;
          circleVolumeMap.set(gId, prev);
        }
      } else if (tx.status === "failed") {
        failedDebits++;
        currentStreak = 0;
      }
    } else if (tx.type === "payout" && tx.status === "successful") {
      totalPayouts += amt;
      payoutCount++;
      if (tx._monthIdx >= 10) {
        hadQ4Payout = true; // Nov (10) or Dec (11)
      }
      if (amt >= biggestPayoutAmount) {
        biggestPayoutAmount = amt;
        biggestPayoutCircle = gName;
        biggestPayoutDate = new Date(tx.created_at).toLocaleDateString("en-NG", {
          timeZone: "Africa/Lagos",
          day: "numeric",
          month: "short",
          year: "numeric",
        });
      }
    }
  }

  // Peak saving month
  let peakMonthIdx = 0;
  let peakMonthAmount = 0;
  for (const pt of monthlySeries) {
    if (pt.amount > peakMonthAmount) {
      peakMonthAmount = pt.amount;
      peakMonthIdx = pt.monthIndex;
    }
  }

  // Percentile rank across platform savers in `year`
  const totalsByUser = new Map<string, number>();
  for (const row of (platformYearContribsRes.data || []) as any[]) {
    if (!row.created_at) continue;
    const lagos = getLagosYearAndMonth(row.created_at);
    if (!lagos || lagos.year !== year) continue;
    const uid = row.memberships?.user_id;
    if (!uid) continue;
    totalsByUser.set(uid, (totalsByUser.get(uid) || 0) + Number(row.amount || 0));
  }
  if (totalSaved > 0 && !totalsByUser.has(userId)) {
    totalsByUser.set(userId, totalSaved);
  }

  let percentileTopPct = 50;
  if (totalSaved > 0 && totalsByUser.size > 0) {
    const higherCount = Array.from(totalsByUser.values()).filter((v) => v > totalSaved).length;
    percentileTopPct = Math.max(1, Math.min(99, Math.ceil(((higherCount + 1) / totalsByUser.size) * 100)));
  }

  // Circle & Tribe stats
  const uniqueGroups = new Map<string, any>();
  const freqCounts = new Map<string, number>();
  let organizedCirclesCount = 0;
  let estimatedOrganizerEarnings = 0;
  let nextScheduledCircle: string | null = null;

  for (const m of memberships) {
    const g = m.groups;
    if (!g?.id) continue;
    uniqueGroups.set(g.id, g);
    const freq = String(g.frequency || "monthly").toLowerCase();
    freqCounts.set(freq, (freqCounts.get(freq) || 0) + 1);

    if (m.role === "admin" || g.admin_id === userId) {
      organizedCirclesCount++;
      const commPct = Number(g.admin_commission_pct || 0);
      if (commPct > 0) {
        const pool = Number(g.contribution_amount || 0) * Number(g.max_members || 1);
        estimatedOrganizerEarnings += Math.round((pool * commPct) / 100);
      }
    }
    if (!nextScheduledCircle && g.status === "active") {
      nextScheduledCircle = g.name;
    }
  }

  let favoriteFrequency = "Monthly";
  let maxFreqCount = 0;
  for (const [freq, count] of freqCounts.entries()) {
    if (count > maxFreqCount) {
      maxFreqCount = count;
      favoriteFrequency = freq.charAt(0).toUpperCase() + freq.slice(1);
    }
  }

  const completedCirclesCount = Array.from(uniqueGroups.values()).filter(
    (g) => g.status === "completed"
  ).length;

  let topCircleName: string | null = null;
  let topCircleVol = -1;
  for (const entry of circleVolumeMap.values()) {
    if (entry.volume > topCircleVol) {
      topCircleVol = entry.volume;
      topCircleName = entry.name;
    }
  }
  if (!topCircleName && uniqueGroups.size > 0) {
    topCircleName = Array.from(uniqueGroups.values())[0]?.name || null;
  }

  const coSaversSet = new Set(((coMembersRes.data || []) as any[]).map((r) => r.user_id).filter(Boolean));
  const debitAttempts = contributionCount + failedDebits;
  const onTimeRate =
    debitAttempts > 0 ? Math.round((contributionCount / debitAttempts) * 100) : 100;

  const chatMessagesCount = Number((chatRes as any)?.count || 0);
  const referralsCount = Number((referralsRes as any)?.count || 0);
  const isLowActivity = contributionCount === 0 && payoutCount === 0 && organizedCirclesCount === 0;

  const yoyGrowthPct =
    previousYearSaved > 0 && totalSaved > 0
      ? Math.round(((totalSaved - previousYearSaved) / previousYearSaved) * 100)
      : null;

  const persona = resolvePersona({
    isLowActivity,
    isOrganizer: organizedCirclesCount > 0,
    percentileTopPct,
    totalSaved,
    onTimeRate,
    successfulDebits: contributionCount,
    failedDebits,
    hadQ4Payout,
    chatMessagesCount,
    circlesCount: uniqueGroups.size,
    referralsCount,
    nextYear: year + 1,
  });

  const payload: AjoseWrappedData = {
    year,
    generatedAt: new Date().toISOString(),
    isPreview,
    isLowActivity,
    member: {
      userId,
      firstName,
      fullName,
      alias,
      bankName: profile?.bank_name || "Linked Bank",
      creditScore,
      trustTier: getTrustTierLabel(creditScore),
      joinedYear,
      referralCode,
      bvnVerified: Boolean(profile?.bvn_verified),
    },
    savings: {
      totalSaved,
      contributionCount,
      percentileTopPct,
      previousYearSaved: previousYearSaved > 0 ? previousYearSaved : null,
      yoyGrowthPct,
    },
    payouts: {
      totalPayouts,
      payoutCount,
      biggestPayoutAmount,
      biggestPayoutCircle,
      biggestPayoutDate,
      hadQ4Payout,
      nextScheduledCircle,
    },
    discipline: {
      onTimeRate,
      successfulDebits: contributionCount,
      failedDebits,
      longestStreak,
      isZeroDefaultHero: contributionCount >= 3 && failedDebits === 0,
    },
    rhythm: {
      monthlySeries,
      peakMonthName: peakMonthAmount > 0 ? MONTH_FULL[peakMonthIdx] : "December",
      peakMonthAmount,
      favoriteFrequency,
    },
    tribe: {
      circlesCount: uniqueGroups.size,
      completedCirclesCount,
      coSaversCount: coSaversSet.size,
      topCircleName,
      isOrganizer: organizedCirclesCount > 0,
      organizedCirclesCount,
      estimatedOrganizerEarnings,
      chatMessagesCount,
      referralsCount,
    },
    persona,
  };

  // 4. Persist snapshot cache (non-blocking, gracefully ignores missing table before migration)
  if (!isPreview) {
    try {
      const { error } = await supabase.from("wrapped_snapshots").upsert(
        {
          user_id: userId,
          year,
          payload,
          viewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,year" }
      );
      if (error && !isMissingTableError(error)) {
        console.warn("[AjoseWrapped] Snapshot cache write warning:", error.message);
      }
    } catch {
      // Non-fatal
    }
  }

  return payload;
}
