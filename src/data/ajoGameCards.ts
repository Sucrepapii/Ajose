export type GameMode = "manual" | "auto";

export interface GameChoice {
  label: string;
  shortTag: string;
  potDelta: number;
  peaceDelta: number;
  trustDelta: number;
  outcome: string;
  ajoseNote?: string;
}

export interface GameScenario {
  id: string;
  monthSlot: number; // 1..12 natural placement
  tag: string;
  speaker: string;
  avatarEmoji: string;
  prompt: string;
  manual: {
    left: GameChoice;
    right: GameChoice;
  };
  auto: {
    left: GameChoice;
    right: GameChoice;
  };
}

export interface GameArchetype {
  id: string;
  title: string;
  badge: string;
  tagline: string;
  accent: string;
}

export const STARTING_POT = 1_000_000;
export const MAX_POT = 1_200_000;
export const STARTING_PEACE = 78;
export const STARTING_TRUST = 680;
export const TOTAL_MONTHS = 12;

export const ARCHETYPES: Record<string, GameArchetype> = {
  chief_no_wahala: {
    id: "chief_no_wahala",
    title: "Chief No-Wahala",
    badge: "GOLD STANDARD",
    tagline: "Every turn paid, chat stayed peaceful, zero stress. You ran this circle like a pro.",
    accent: "#D4A843",
  },
  turn_one_survivor: {
    id: "turn_one_survivor",
    title: "Turn #1 Survivor",
    badge: "CLUTCH SAVE",
    tagline: "They tried to test you with excuses and fake alerts, yet you still brought the pot home.",
    accent: "#34D399",
  },
  soft_heart_treasurer: {
    id: "soft_heart_treasurer",
    title: "Soft-Heart Treasurer",
    badge: "TOO NICE",
    tagline: "You kept everyone smiling while your own pocket absorbed the drama. Classic WhatsApp Ajo trap.",
    accent: "#F59E0B",
  },
  receipt_inspector: {
    id: "receipt_inspector",
    title: "Receipt Inspector",
    badge: "EAGLE EYES",
    tagline: "Zero blurry screenshots slipped past you. Strict rules kept the pot safe, even when feelings got hurt.",
    accent: "#38BDF8",
  },
  chairman_excuses: {
    id: "chairman_excuses",
    title: "Chairman of Excuses",
    badge: "CHAT EXPLODED",
    tagline: "By mid-cycle, the group chat had more voice notes than contributions. Time to automate.",
    accent: "#FB7185",
  },
  excel_veteran: {
    id: "excel_veteran",
    title: "WhatsApp Sheet Veteran",
    badge: "SURVIVED",
    tagline: "You pushed through 12 months manually. Imagine how calm life gets when debits run automatically.",
    accent: "#A78BFA",
  },
};

export function pickArchetype(params: {
  survived: boolean;
  monthReached: number;
  potBalance: number;
  peaceScore: number;
  trustScore: number;
  mode: GameMode;
}): GameArchetype {
  const { survived, potBalance, peaceScore, trustScore, mode } = params;

  if (survived && trustScore >= 820 && potBalance >= 900_000 && peaceScore >= 70) {
    return ARCHETYPES.chief_no_wahala;
  }
  if (survived && mode === "manual" && potBalance >= 750_000) {
    return ARCHETYPES.turn_one_survivor;
  }
  if (survived && potBalance >= 900_000 && peaceScore < 55) {
    return ARCHETYPES.receipt_inspector;
  }
  if (survived) {
    return ARCHETYPES.excel_veteran;
  }
  if (potBalance <= 200_000 && peaceScore >= 40) {
    return ARCHETYPES.soft_heart_treasurer;
  }
  if (peaceScore <= 25) {
    return ARCHETYPES.chairman_excuses;
  }
  if (trustScore <= 420) {
    return ARCHETYPES.receipt_inspector;
  }
  return ARCHETYPES.soft_heart_treasurer;
}

export function computeGameScore(params: {
  survived: boolean;
  monthReached: number;
  potBalance: number;
  peaceScore: number;
  trustScore: number;
  mode: GameMode;
}): number {
  const safeMonth = Math.max(1, Math.min(TOTAL_MONTHS, Math.round(params.monthReached)));
  const safePot = Math.max(0, Math.min(MAX_POT, Math.round(params.potBalance)));
  const safePeace = Math.max(0, Math.min(100, Math.round(params.peaceScore)));
  const safeTrust = Math.max(300, Math.min(1000, Math.round(params.trustScore)));

  const monthPts = safeMonth * 120;
  const potPts = Math.round((safePot / STARTING_POT) * 800);
  const peacePts = safePeace * 6;
  const trustPts = Math.round(((safeTrust - 300) / 700) * 700);
  const survivalBonus = params.survived ? 500 : 0;
  // Reward surviving the harder manual WhatsApp chaos slightly higher on leaderboard
  const modeBonus = params.mode === "manual" && params.survived ? 350 : 0;

  return Math.max(0, Math.min(5000, monthPts + potPts + peacePts + trustPts + survivalBonus + modeBonus));
}

/**
 * Returns the ISO week key in Africa/Lagos (WAT), e.g. "2026-W53".
 */
export function getCurrentNigeriaWeekKey(date = new Date()): string {
  const lagosParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = Number(lagosParts.find((p) => p.type === "year")?.value || date.getUTCFullYear());
  const month = Number(lagosParts.find((p) => p.type === "month")?.value || date.getUTCMonth() + 1);
  const day = Number(lagosParts.find((p) => p.type === "day")?.value || date.getUTCDate());

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);

  return `${utcDate.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export const GAME_SCENARIOS: GameScenario[] = [
  {
    id: "turn_one_no_bvn",
    monthSlot: 1,
    tag: "Turn #1 Drama",
    speaker: "Brother Tunde",
    avatarEmoji: "😎",
    prompt: "Tunde wants Turn #1 badly. He says: \"I am a family friend, why do you need to verify my BVN?\"",
    manual: {
      left: {
        label: "Give Turn #1 on trust",
        shortTag: "Risky",
        potDelta: -140_000,
        peaceDelta: 8,
        trustDelta: -75,
        outcome: "Everyone hailed you as 'nice', but now nobody has verified identity on record.",
        ajoseNote: "On Àjọṣe, every single member completes BVN verification before a circle even starts.",
      },
      right: {
        label: "Insist on ID check first",
        shortTag: "Strict",
        potDelta: 0,
        peaceDelta: -12,
        trustDelta: 55,
        outcome: "Tunde grumbled in the chat for 2 days, then quietly sent his details. Pot stayed protected.",
        ajoseNote: "Àjọṣe handles BVN checks automatically so you never have to be the 'bad guy'.",
      },
    },
    auto: {
      left: {
        label: "Let Àjọṣe gate Turn #1",
        shortTag: "Auto BVN",
        potDelta: 0,
        peaceDelta: 8,
        trustDelta: 45,
        outcome: "BVN gate stopped the awkward debate instantly. Tunde verified in 60 seconds.",
      },
      right: {
        label: "Require 800+ Trust Score",
        shortTag: "High Trust",
        potDelta: 20_000,
        peaceDelta: 2,
        trustDelta: 60,
        outcome: "Only verified high-trust members unlocked early turns. Zero complaints.",
      },
    },
  },
  {
    id: "blurry_screenshot",
    monthSlot: 2,
    tag: "Fake Alert",
    speaker: "Chidi (Office)",
    avatarEmoji: "🧾",
    prompt: "Chidi drops a blurry screenshot at 11:48 PM: \"Network don hang, alert go drop tomorrow morning.\"",
    manual: {
      left: {
        label: "Mark him paid for now",
        shortTag: "Soft",
        potDelta: -120_000,
        peaceDelta: 4,
        trustDelta: -60,
        outcome: "Tomorrow became next Friday. You are short ₦120,000 before payout day.",
        ajoseNote: "Àjọṣe never relies on screenshots. Bank debits confirm automatically.",
      },
      right: {
        label: "Hold payout till bank clears",
        shortTag: "Firm",
        potDelta: 0,
        peaceDelta: -14,
        trustDelta: 50,
        outcome: "Chidi called you 'unfeeling', then miraculously sent the real transfer 20 minutes later.",
      },
    },
    auto: {
      left: {
        label: "Auto-retry 6AM / 12PM / 6PM",
        shortTag: "Smart Retry",
        potDelta: 0,
        peaceDelta: 6,
        trustDelta: 40,
        outcome: "Direct debit retried cleanly at midday and cleared without one screenshot.",
      },
      right: {
        label: "Send 1-click fallback link",
        shortTag: "SMS Link",
        potDelta: 10_000,
        peaceDelta: 4,
        trustDelta: 45,
        outcome: "Chidi tapped the WhatsApp payment link and the ledger turned green instantly.",
      },
    },
  },
  {
    id: "early_fee_question",
    monthSlot: 3,
    tag: "Hidden Fee?",
    speaker: "Aunty Funke",
    avatarEmoji: "🧐",
    prompt: "Aunty Funke asks the group: \"Organizer, how much are you secretly removing from our ₦1M pot?\"",
    manual: {
      left: {
        label: "Type a 9-paragraph breakdown",
        shortTag: "Stress",
        potDelta: 0,
        peaceDelta: -8,
        trustDelta: 20,
        outcome: "Three people still didn't read it and asked 'so how much is payout again?'",
        ajoseNote: "Àjọṣe shows 0% payout fee and any 0–10% organizer commission before anyone joins.",
      },
      right: {
        label: "Say 'leave it, just pay'",
        shortTag: "Defensive",
        potDelta: -20_000,
        peaceDelta: -18,
        trustDelta: -55,
        outcome: "Silence in the chat. Now two members suspect you are chopping interest.",
      },
    },
    auto: {
      left: {
        label: "Share live transparent fee card",
        shortTag: "Clear",
        potDelta: 0,
        peaceDelta: 10,
        trustDelta: 45,
        outcome: "Everyone saw ₦10,000 cap & 0% payout deduction clearly. Total confidence.",
      },
      right: {
        label: "Pin organizer share (0–10% max)",
        shortTag: "Upfront",
        potDelta: 20_000,
        peaceDelta: 6,
        trustDelta: 40,
        outcome: "Crystal-clear rules pinned before Cycle 1 kept the whole group respectful.",
      },
    },
  },
  {
    id: "salary_delay",
    monthSlot: 4,
    tag: "Salary Delay",
    speaker: "Office Crew (3)",
    avatarEmoji: "⏳",
    prompt: "HR announces salary will land on the 4th instead of the 1st. Three members panic at once.",
    manual: {
      left: {
        label: "Advance ₦150k from your pocket",
        shortTag: "Generous",
        potDelta: -150_000,
        peaceDelta: 10,
        trustDelta: 15,
        outcome: "The group loved you, while your own rent money took a serious hit.",
        ajoseNote: "Àjọṣe Monthly circles already include a 1st to 5th salary grace window.",
      },
      right: {
        label: "Move everyone's payout back",
        shortTag: "Delay",
        potDelta: 0,
        peaceDelta: -16,
        trustDelta: -20,
        outcome: "Turn #4 member was counting on that payout for school fees. Chat heated up.",
      },
    },
    auto: {
      left: {
        label: "Use 1st–5th grace window",
        shortTag: "Built-in",
        potDelta: 0,
        peaceDelta: 10,
        trustDelta: 40,
        outcome: "Debits caught salary smoothly on the 4th. Zero personal money used.",
      },
      right: {
        label: "Enable auto-retry alerts",
        shortTag: "No Panic",
        potDelta: 0,
        peaceDelta: 6,
        trustDelta: 35,
        outcome: "Everyone received calm SMS reminders and cleared before cut-off.",
      },
    },
  },
  {
    id: "turn_swap_request",
    monthSlot: 5,
    tag: "Turn Swap",
    speaker: "Cousin Tope",
    avatarEmoji: "🔄",
    prompt: "Tope DMs privately: \"Abeg swap my Turn #9 with Turn #2. My sister's wedding is next week.\"",
    manual: {
      left: {
        label: "Swap quietly without telling",
        shortTag: "Secret",
        potDelta: -50_000,
        peaceDelta: -24,
        trustDelta: -80,
        outcome: "Member #2 found out on the group chat. Six angry voice notes dropped in 4 minutes.",
      },
      right: {
        label: "Say NO firmly",
        shortTag: "Locked",
        potDelta: 0,
        peaceDelta: -10,
        trustDelta: 45,
        outcome: "Tope pouted at Sunday rice, but the circle roster stayed sacred.",
      },
    },
    auto: {
      left: {
        label: "Keep rotation roster locked",
        shortTag: "Locked",
        potDelta: 0,
        peaceDelta: 4,
        trustDelta: 50,
        outcome: "Active circle rules blocked sneaky turn swaps automatically. Fair to everyone.",
      },
      right: {
        label: "Redirect her to a new circle",
        shortTag: "Smart",
        potDelta: 20_000,
        peaceDelta: 8,
        trustDelta: 40,
        outcome: "She opened a side Owambe circle with her friends instead. Zero drama here.",
      },
    },
  },
  {
    id: "whatsapp_war",
    monthSlot: 6,
    tag: "WhatsApp War",
    speaker: "Group Chat (84 msgs)",
    avatarEmoji: "🔥",
    prompt: "Two members argue over who paid in Month 3 because someone deleted their old receipt photo.",
    manual: {
      left: {
        label: "Scroll 2,000 chats manually",
        shortTag: "2 Hours",
        potDelta: 0,
        peaceDelta: -10,
        trustDelta: 30,
        outcome: "You found the photo at 1:14 AM and went to work exhausted.",
        ajoseNote: "Every payment lives permanently on Àjọṣe's live shared ledger.",
      },
      right: {
        label: "Threaten to lock the chat",
        shortTag: "Chaos",
        potDelta: -30_000,
        peaceDelta: -22,
        trustDelta: -45,
        outcome: "Now everyone is DMing you separately complaining about each other.",
      },
    },
    auto: {
      left: {
        label: "Point to the live ledger",
        shortTag: "Instant",
        potDelta: 0,
        peaceDelta: 12,
        trustDelta: 50,
        outcome: "Both members checked timestamped bank receipts in 3 seconds. Instant peace.",
      },
      right: {
        label: "Keep chat on Circle Chat",
        shortTag: "Clean",
        potDelta: 0,
        peaceDelta: 8,
        trustDelta: 35,
        outcome: "Contribution talk stayed organized right beside the live payout calendar.",
      },
    },
  },
  {
    id: "ghost_alert",
    monthSlot: 7,
    tag: "Ghost Alert",
    speaker: "Sister Bimpe",
    avatarEmoji: "👻",
    prompt: "Bimpe collected Turn #1 (₦1M). Suddenly her WhatsApp profile photo vanished and calls hit busy.",
    manual: {
      left: {
        label: "Cover her share quietly",
        shortTag: "Heavy",
        potDelta: -180_000,
        peaceDelta: 6,
        trustDelta: -10,
        outcome: "You saved this month's payout, but your bank account is crying.",
        ajoseNote: "Àjọṣe lowers Trust Score by 50+ pts, blocks future circles, and logs BVN defaults.",
      },
      right: {
        label: "Expose her in the group",
        shortTag: "Drama",
        potDelta: -100_000,
        peaceDelta: -25,
        trustDelta: 15,
        outcome: "Absolute pandemonium. Two other members now want to quit before paying.",
      },
    },
    auto: {
      left: {
        label: "Trigger default protocol",
        shortTag: "Protected",
        potDelta: -20_000,
        peaceDelta: 2,
        trustDelta: 55,
        outcome: "Trust Score dropped, payouts froze, and SMS/WhatsApp notices fired automatically.",
      },
      right: {
        label: "Apply 15% early exit fee",
        shortTag: "Enforced",
        potDelta: 10_000,
        peaceDelta: 4,
        trustDelta: 60,
        outcome: "The contractual exit rule discouraged ghosting and protected remaining members.",
      },
    },
  },
  {
    id: "early_exit",
    monthSlot: 8,
    tag: "Exit Request",
    speaker: "Kolawole",
    avatarEmoji: "🚪",
    prompt: "\"Guys, my laptop spoiled. Please refund all I paid since Month 1, I am leaving the Ajo today.\"",
    manual: {
      left: {
        label: "Refund him in full",
        shortTag: "Breaks Pot",
        potDelta: -200_000,
        peaceDelta: -14,
        trustDelta: -60,
        outcome: "Now the circle is missing ₦200k and Turn #8's payout is wrecked.",
      },
      right: {
        label: "Refuse until Month 12",
        shortTag: "Firm",
        potDelta: 0,
        peaceDelta: -14,
        trustDelta: 40,
        outcome: "Kolawole was vexed, yet the remaining 9 members breathed a sigh of relief.",
      },
    },
    auto: {
      left: {
        label: "Enforce 15% early exit rule",
        shortTag: "Contract",
        potDelta: 0,
        peaceDelta: 4,
        trustDelta: 50,
        outcome: "10% platform + 5% organizer fee applied clearly before exit. Rules respected.",
      },
      right: {
        label: "Keep roster locked till end",
        shortTag: "Locked",
        potDelta: 0,
        peaceDelta: 6,
        trustDelta: 45,
        outcome: "Kolawole understood the signed commitment and stayed till payout month.",
      },
    },
  },
  {
    id: "wedding_season",
    monthSlot: 9,
    tag: "Owambe Pressure",
    speaker: "Squad Treasurer",
    avatarEmoji: "🎉",
    prompt: "A Saturday Owambe drops! Someone says: \"Let's borrow ₦100k from the Ajo pot for aso-ebi, we'll replace it.\"",
    manual: {
      left: {
        label: "Approve the quick borrow",
        shortTag: "Danger",
        potDelta: -140_000,
        peaceDelta: 8,
        trustDelta: -85,
        outcome: "The party slapped. The repayment? Still pending three months later.",
      },
      right: {
        label: "Tell them to split separately",
        shortTag: "Smart",
        potDelta: 0,
        peaceDelta: -6,
        trustDelta: 55,
        outcome: "Nobody liked hearing no, yet the ₦1M savings pot stayed untouched.",
      },
    },
    auto: {
      left: {
        label: "Open an Owambe Table Fund",
        shortTag: "Zero Mix",
        potDelta: 20_000,
        peaceDelta: 12,
        trustDelta: 50,
        outcome: "Squad split the party table separately. Ajo pot untouched and thriving.",
      },
      right: {
        label: "Keep zero pot commingling",
        shortTag: "Clean",
        potDelta: 0,
        peaceDelta: 8,
        trustDelta: 55,
        outcome: "Direct pass-through means zero pooled cash sitting around to 'borrow'.",
      },
    },
  },
  {
    id: "member_alias_privacy",
    monthSlot: 10,
    tag: "Privacy Check",
    speaker: "New Member",
    avatarEmoji: "🔒",
    prompt: "A member joined with a friend's referral and asks: \"Will strangers see my full name and phone number?\"",
    manual: {
      left: {
        label: "Post full phone list in chat",
        shortTag: "Exposed",
        potDelta: 0,
        peaceDelta: -15,
        trustDelta: -50,
        outcome: "Two members got spam calls and asked to be removed from the spreadsheet.",
      },
      right: {
        label: "Keep details on your laptop",
        shortTag: "Manual",
        potDelta: 0,
        peaceDelta: 4,
        trustDelta: 20,
        outcome: "Slightly safer, though everyone keeps asking you to forward account numbers.",
      },
    },
    auto: {
      left: {
        label: "Show public @alias only",
        shortTag: "Private",
        potDelta: 0,
        peaceDelta: 10,
        trustDelta: 50,
        outcome: "Members see @aliases on the ledger while BVN stays AES-256 encrypted.",
      },
      right: {
        label: "Enforce 2-strike BVN lock",
        shortTag: "Hardened",
        potDelta: 0,
        peaceDelta: 6,
        trustDelta: 55,
        outcome: "Anti-snooping BVN protection reassured every cautious member immediately.",
      },
    },
  },
  {
    id: "detty_december",
    monthSlot: 11,
    tag: "Detty December",
    speaker: "The Whole Circle",
    avatarEmoji: "🎄",
    prompt: "December concerts and flights arrive! Four members beg to skip Month 11 and double up in January.",
    manual: {
      left: {
        label: "Allow December skip",
        shortTag: "Trap",
        potDelta: -160_000,
        peaceDelta: 12,
        trustDelta: -65,
        outcome: "Fun December! Terrible January when Turn #11 still expects full ₦1M.",
      },
      right: {
        label: "Send polite daily reminders",
        shortTag: "Exhausting",
        potDelta: -20_000,
        peaceDelta: -10,
        trustDelta: 45,
        outcome: "You sent 42 WhatsApp reminders in a week, but most members paid up.",
      },
    },
    auto: {
      left: {
        label: "Let scheduled debits run",
        shortTag: "No Stress",
        potDelta: 0,
        peaceDelta: 8,
        trustDelta: 55,
        outcome: "Contributions cleared smoothly before the December concerts drained balances.",
      },
      right: {
        label: "Remind them of +40 Trust",
        shortTag: "Motivated",
        potDelta: 20_000,
        peaceDelta: 10,
        trustDelta: 60,
        outcome: "Everyone protected their Platinum Trust Score for next year's bigger circle.",
      },
    },
  },
  {
    id: "finale_round",
    monthSlot: 12,
    tag: "Month 12 Finale",
    speaker: "Turn #12 Winner",
    avatarEmoji: "🏆",
    prompt: "Final month! Everyone loves the payout day. A rival office group asks how you want to run Year 2.",
    manual: {
      left: {
        label: "Keep running Excel + WhatsApp",
        shortTag: "Old Way",
        potDelta: 0,
        peaceDelta: -8,
        trustDelta: 10,
        outcome: "You made it! Just prepare another 12 months of chasing screenshots.",
      },
      right: {
        label: "Move the squad to Àjọṣe",
        shortTag: "Upgrade",
        potDelta: 50_000,
        peaceDelta: 14,
        trustDelta: 65,
        outcome: "Year 2 unlocked with automated Naira debits, Trust Scores, and zero chasing!",
      },
    },
    auto: {
      left: {
        label: "Share your referral link",
        shortTag: "Lower Fee",
        potDelta: 30_000,
        peaceDelta: 12,
        trustDelta: 60,
        outcome: "Your monthly fee dropped closer to 0.5% as friends joined your next circle.",
      },
      right: {
        label: "Scale up to Year 2 Circle",
        shortTag: "Level Up",
        potDelta: 50_000,
        peaceDelta: 14,
        trustDelta: 70,
        outcome: "12 for 12 smooth payouts! Your squad crowned you Chief No-Wahala.",
      },
    },
  },
];

export interface LeaderboardEntry {
  id: string;
  alias: string;
  mode: GameMode;
  score: number;
  month_reached: number;
  trust_score: number;
  pot_balance: number;
  peace_score: number;
  archetype_id: string;
  archetype_title: string;
  survived: boolean;
  week_key: string;
  created_at: string;
}
