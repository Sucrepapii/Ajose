export type GameMode = "manual" | "auto";
export type ChoiceSide = "A" | "B";
export type CardBand = "warmup" | "chaos" | "crisis" | "resolution";
export type ChoiceStyle = "verify" | "diplomat" | "cover_pocket" | "risky" | "neutral";

export interface Outcome {
  pot: number;
  peace: number;
  trust: number;
  line: string;
  chip?: string; // Auto mode short chip (<= 6 words)
  locked?: boolean; // Visually locked padlock in Auto mode
}

export interface CardChoice {
  label: string;
  style: ChoiceStyle;
  manual: Outcome;
  auto: Outcome;
  autoLabel?: string; // Optional alternate button text in Auto mode
}

export interface Card {
  id: string;
  band: CardBand;
  fixedMonth?: 1 | 12;
  character: string;
  role: string;
  initial: string;
  bubbleTime: string;
  setup: string;
  attachment?: string; // Optional e.g. blurry screenshot hint inside bubble
  A: CardChoice;
  B: CardChoice;
}

export interface Archetype {
  id: string;
  title: string;
  tagline: string;
  badge: string;
}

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

export const STARTING_POT = 1_000_000;
export const STARTING_PEACE = 70;
export const STARTING_TRUST = 60;
export const TOTAL_MONTHS = 12;
export const MAX_POT = 1_200_000;

export const ARCHETYPES: Record<string, Archetype> = {
  chief_no_wahala: {
    id: "chief_no_wahala",
    title: "Chief No-Wahala",
    badge: "Gold Standard",
    tagline: "Every turn landed clean and the group chat stayed calm from Month 1 to 12.",
  },
  soft_heart_treasurer: {
    id: "soft_heart_treasurer",
    title: "The Soft-Heart Treasurer",
    badge: "Too Kind",
    tagline: "You survived by quietly paying out of your own pocket more than once.",
  },
  turn_one_survivor: {
    id: "turn_one_survivor",
    title: "Turn #1 Survivor",
    badge: "Barely Made It",
    tagline: "You reached Month 12, though your blood pressure paid the full price.",
  },
  receipt_inspector: {
    id: "receipt_inspector",
    title: "Receipt Inspector",
    badge: "Eagle Eyes",
    tagline: "Not one blurry alert or soft excuse got past your strict verification gate.",
  },
  voice_note_diplomat: {
    id: "voice_note_diplomat",
    title: "Voice-Note Diplomat",
    badge: "Peacekeeper",
    tagline: "You kept the circle together with long calm voice notes and patience.",
  },
  chairman_late_excuses: {
    id: "chairman_late_excuses",
    title: "Chairman of Late Excuses",
    badge: "Collapsed Early",
    tagline: "The chat got louder than the alerts. Time to let the system handle the chasing.",
  },
};

export const BASE_GAME_CARDS: Card[] = [
  // ================= FIXED MONTH 1 =================
  {
    id: "tunde_no_bvn",
    band: "warmup",
    fixedMonth: 1,
    character: "Brother Tunde",
    role: "Turn #1 collector",
    initial: "T",
    bubbleTime: "09:14",
    setup: "I'm a family friend o. Why I go need BVN?",
    A: {
      label: "Give him Turn #1 on trust",
      autoLabel: "Be flexible",
      style: "risky",
      manual: {
        pot: 0,
        peace: 5,
        trust: -10,
        line: "Tunde is happy. You are now nervous.",
      },
      auto: {
        pot: 0,
        peace: 0,
        trust: -4,
        line: "Verification is built in, so even the nice guys pass the same gate.",
        chip: "BVN-verified before start",
      },
    },
    B: {
      label: "Insist on BVN and a check",
      style: "verify",
      manual: {
        pot: 0,
        peace: -8,
        trust: 8,
        line: "Tunde goes quiet in the group for two days.",
      },
      auto: {
        pot: 0,
        peace: 2,
        trust: 10,
        line: "Àjọṣe handled it: verified once, no awkward conversation.",
        chip: "Verified once, privately",
      },
    },
  },

  // ================= WARM-UP POOL =================
  {
    id: "friend_of_friend",
    band: "warmup",
    character: "Seyi",
    role: "New invitee",
    initial: "S",
    bubbleTime: "10:02",
    setup: "My neighbour wants in. I vouch for him with my chest. No need to verify.",
    A: {
      label: "Add him on Seyi's word",
      style: "risky",
      manual: {
        pot: -50_000,
        peace: 4,
        trust: -10,
        line: "Seyi vanished from the thread once payment day arrived.",
      },
      auto: {
        pot: 0,
        peace: 0,
        trust: -3,
        line: "Invite sent, but every seat stays closed until BVN clears.",
        chip: "Every member BVN-verified",
      },
    },
    B: {
      label: "Require BVN before adding",
      style: "verify",
      manual: {
        pot: 0,
        peace: -7,
        trust: 8,
        line: "Seyi calls you overly serious, then his neighbour completes the check.",
      },
      auto: {
        pot: 0,
        peace: 4,
        trust: 7,
        line: "Clean onboarding: verified first, visible turn order second.",
        chip: "Invite gated by BVN",
      },
    },
  },
  {
    id: "public_holiday_payout",
    band: "warmup",
    character: "Madam Kemi",
    role: "Turn #2 recipient",
    initial: "K",
    bubbleTime: "08:30",
    setup: "Monday is a public holiday. My payout day clashes. Are we shifting the whole calendar?",
    A: {
      label: "Reassure with a long voice note",
      style: "diplomat",
      manual: {
        pot: 0,
        peace: 3,
        trust: -2,
        line: "Half the group plays it at 2x speed and still asks again tomorrow.",
      },
      auto: {
        pot: 0,
        peace: 5,
        trust: 3,
        line: "Everyone checks the visible turn order and relaxes.",
        chip: "Visible turn schedule",
      },
    },
    B: {
      label: "Confirm date on the group ledger",
      style: "verify",
      manual: {
        pot: 0,
        peace: -4,
        trust: 6,
        line: "You edit the pinned message for the fifth time this quarter.",
      },
      auto: {
        pot: 0,
        peace: 6,
        trust: 6,
        line: "The shared ledger updates payout status cleanly for everyone.",
        chip: "Live shared ledger",
      },
    },
  },

  // ================= RISING CHAOS POOL (Months 3–7) =================
  {
    id: "chidi_blurry_screenshot",
    band: "chaos",
    character: "Chidi",
    role: "Always has network",
    initial: "C",
    bubbleTime: "23:48",
    attachment: "IMG_4029_cropped.jpg (very blurry)",
    setup: "Network don hang, alert go enter tomorrow.",
    A: {
      label: "Accept it and mark him paid",
      style: "risky",
      manual: {
        pot: -100_000,
        peace: 2,
        trust: -9,
        line: "The alert never entered.",
      },
      auto: {
        pot: 0,
        peace: 0,
        trust: -2,
        line: "Àjọṣe handled it: the debit retried by itself.",
        chip: "Auto-retries 12 PM & 6 PM",
      },
    },
    B: {
      label: "Hold payout till bank clears",
      style: "verify",
      manual: {
        pot: 0,
        peace: -10,
        trust: 6,
        line: "Chidi calls you 'strict' in three voice notes.",
      },
      auto: {
        pot: 0,
        peace: 3,
        trust: 6,
        line: "Àjọṣe handled it: payout waits for the real debit.",
        chip: "Real debit, zero screenshots",
      },
    },
  },
  {
    id: "adaeze_turn_swap",
    band: "chaos",
    character: "Adaeze",
    role: "Detty December flight",
    initial: "A",
    bubbleTime: "14:21",
    setup: "Abeg swap my Turn #9 with Turn #2. It's one favour.",
    A: {
      label: "Swap quietly",
      style: "risky",
      manual: {
        pot: 0,
        peace: -15,
        trust: -12,
        line: "Turn #4 finds out in 40 minutes.",
      },
      auto: {
        pot: 0,
        peace: 4,
        trust: 5,
        line: "Àjọṣe handled it: turn order is locked, so nobody has to negotiate.",
        chip: "Turn order locked",
        locked: true,
      },
    },
    B: {
      label: "Put it to a group vote",
      style: "diplomat",
      manual: {
        pot: 0,
        peace: -4,
        trust: 5,
        line: "Eleven messages later, a vote happens.",
      },
      auto: {
        pot: 0,
        peace: 2,
        trust: 6,
        line: "Àjọṣe handled it: the order is visible to everyone.",
        chip: "Locked visible roster",
      },
    },
  },
  {
    id: "group_chat_fight",
    band: "chaos",
    character: "The group chat",
    role: "84 unread messages",
    initial: "G",
    bubbleTime: "21:05",
    setup: "WHO COLLECTED IN MARCH?? STOP CHANGING THE LIST BEFORE I LEAVE THIS GROUP!",
    A: {
      label: "Drop a voice note begging for peace",
      style: "diplomat",
      manual: {
        pot: 0,
        peace: 4,
        trust: -3,
        line: "Four minutes of 'my people, my people'.",
      },
      auto: {
        pot: 0,
        peace: 6,
        trust: 0,
        line: "You kept it brief and dropped the link to the live ledger.",
        chip: "One visible ledger",
      },
    },
    B: {
      label: "Share the turn ledger",
      style: "verify",
      manual: {
        pot: 0,
        peace: -3,
        trust: 4,
        line: "Which ledger? The Excel from March?",
      },
      auto: {
        pot: 0,
        peace: 10,
        trust: 8,
        line: "Àjọṣe handled it: one live ledger, argument over.",
        chip: "Live shared ledger",
      },
    },
  },
  {
    id: "double_payment_refund",
    band: "chaos",
    character: "Damilola",
    role: "Fast fingers",
    initial: "D",
    bubbleTime: "11:19",
    setup: "Oops, I transferred ₦100,000 twice by mistake. Send the extra back right now please!",
    A: {
      label: "Refund immediately without checking",
      style: "cover_pocket",
      manual: {
        pot: -100_000,
        peace: 4,
        trust: -6,
        line: "The second alert reversed later. You just funded her weekend.",
      },
      auto: {
        pot: 0,
        peace: 2,
        trust: 3,
        line: "Scheduled auto-debit prevents manual double transfers cleanly.",
        chip: "Auto-debit exact amount",
      },
    },
    B: {
      label: "Confirm bank statement first",
      style: "verify",
      manual: {
        pot: 0,
        peace: -6,
        trust: 7,
        line: "She called you twice, then thanked you once the bank confirmed.",
      },
      auto: {
        pot: 0,
        peace: 5,
        trust: 6,
        line: "One ledger entry per cycle means zero accidental double sends.",
        chip: "Clean cycle ledger",
      },
    },
  },
  {
    id: "account_upgrade_excuse",
    band: "chaos",
    character: "Emeka",
    role: "Tech troubles",
    initial: "E",
    bubbleTime: "16:40",
    setup: "My bank app says 'account upgrade in progress'. I fit send next week?",
    A: {
      label: "Pay his turn from your pocket",
      style: "cover_pocket",
      manual: {
        pot: -100_000,
        peace: 5,
        trust: 2,
        line: "Emeka sends a thumbs up. Your own rent budget sends a warning.",
      },
      auto: {
        pot: 0,
        peace: 0,
        trust: 0,
        line: "Àjọṣe handled it: auto-debit retries at 12:00 PM and 6:00 PM.",
        chip: "Retries at 12 PM & 6 PM",
      },
    },
    B: {
      label: "Ask for a backup transfer today",
      style: "verify",
      manual: {
        pot: 0,
        peace: -8,
        trust: 5,
        line: "Turns out his upgrade ended three days ago. Paid before midnight.",
      },
      auto: {
        pot: 0,
        peace: 4,
        trust: 5,
        line: "Failed debits retry automatically before payout goes out.",
        chip: "Automated retry schedule",
      },
    },
  },
  {
    id: "month_six_new_member",
    band: "chaos",
    character: "Bolu",
    role: "Late arrival",
    initial: "B",
    bubbleTime: "13:12",
    setup: "Abeg squeeze me into Month 6. I promise I'll catch up small small.",
    A: {
      label: "Squeeze him in manually",
      style: "risky",
      manual: {
        pot: -50_000,
        peace: -10,
        trust: -10,
        line: "Nobody agrees on what Bolu owes and math leaves the building.",
      },
      auto: {
        pot: 0,
        peace: 3,
        trust: 4,
        line: "Active groups lock rosters at start. Bolu can join the next cycle.",
        chip: "Members locked at start",
        locked: true,
      },
    },
    B: {
      label: "Politely point him to Cycle 2",
      style: "diplomat",
      manual: {
        pot: 0,
        peace: 2,
        trust: 6,
        line: "He grumbles once, then puts his name down for the next circle.",
      },
      auto: {
        pot: 0,
        peace: 6,
        trust: 6,
        line: "Locked roster keeps everyone's payout amount predictable.",
        chip: "Locked roster protection",
      },
    },
  },
  {
    id: "duplicate_transfer_confusion",
    band: "chaos",
    character: "Ibrahim & Ngozi",
    role: "Same-day senders",
    initial: "I",
    bubbleTime: "17:55",
    setup: "We both sent ₦100,000 using the same bank narration: 'Ajo'. Who owns the second alert?",
    A: {
      label: "Guess and reconcile later",
      style: "risky",
      manual: {
        pot: -100_000,
        peace: -12,
        trust: -8,
        line: "You marked the wrong person unpaid. Now both are angry.",
      },
      auto: {
        pot: 0,
        peace: 4,
        trust: 5,
        line: "Every member's auto-debit maps straight to their own name on the ledger.",
        chip: "Matched automatically",
      },
    },
    B: {
      label: "Call the bank and check receipts",
      style: "verify",
      manual: {
        pot: 0,
        peace: -5,
        trust: 7,
        line: "45 minutes on hold later, mystery solved.",
      },
      auto: {
        pot: 0,
        peace: 6,
        trust: 7,
        line: "Zero narration guessing. The ledger updates each member individually.",
        chip: "Clear per-member ledger",
      },
    },
  },

  // ================= CRISIS POOL (Months 8–10) =================
  {
    id: "member_one_blank_dp",
    band: "crisis",
    character: "Member #1",
    role: "Collected ₦1,000,000 in Month 1",
    initial: "M",
    bubbleTime: "07:03",
    setup: "No message. She just changed her profile photo to a blank white circle.",
    A: {
      label: "Start paying her share yourself",
      style: "cover_pocket",
      manual: {
        pot: -100_000,
        peace: 3,
        trust: 4,
        line: "You are now a charity.",
      },
      auto: {
        pot: 0,
        peace: 0,
        trust: 0,
        line: "Àjọṣe handled it: remaining members are protected; leaving early carries a 15% penalty.",
        chip: "15% early exit penalty",
      },
    },
    B: {
      label: "Pause the cycle and tell the group",
      style: "diplomat",
      manual: {
        pot: 0,
        peace: -18,
        trust: 3,
        line: "The group chat has a funeral energy.",
      },
      auto: {
        pot: 0,
        peace: 2,
        trust: 7,
        line: "Rules were locked before Month 1, so the circle stays protected.",
        chip: "Protected by exit penalty",
      },
    },
  },
  {
    id: "exit_after_receiving",
    band: "crisis",
    character: "Kolawole",
    role: "Already cashed out",
    initial: "K",
    bubbleTime: "19:22",
    setup: "My car broke down. I collected Turn #3 already, abeg I want to exit the circle now.",
    A: {
      label: "Let him walk to avoid drama",
      style: "cover_pocket",
      manual: {
        pot: -150_000,
        peace: -6,
        trust: -14,
        line: "Now everybody else is staring at you nervously.",
      },
      auto: {
        pot: 0,
        peace: 2,
        trust: 4,
        line: "Early mid-cycle exit triggers the mandatory 15% penalty.",
        chip: "15% exit penalty enforced",
        locked: true,
      },
    },
    B: {
      label: "Hold him to the circle agreement",
      style: "verify",
      manual: {
        pot: 0,
        peace: -14,
        trust: 8,
        line: "He cooled down after two days and stayed in the rotation.",
      },
      auto: {
        pot: 0,
        peace: 4,
        trust: 8,
        line: "Members are locked in once a group starts. Everyone else stays protected.",
        chip: "Locked once circle starts",
      },
    },
  },
  {
    id: "borrowed_small",
    band: "crisis",
    character: "Squad Treasurer",
    role: "Big heart, small memory",
    initial: "Q",
    bubbleTime: "20:11",
    setup: "Don't shout. I borrowed ₦200,000 from the pot for a quick business run. I'll drop it Friday.",
    A: {
      label: "Cover the gap silently for now",
      style: "cover_pocket",
      manual: {
        pot: -200_000,
        peace: 2,
        trust: -6,
        line: "Friday turned into 'next month by God's grace'.",
      },
      auto: {
        pot: 0,
        peace: 4,
        trust: 6,
        line: "Direct auto-debits and locked turn payouts leave zero cash sitting to borrow.",
        chip: "No loose cash to borrow",
      },
    },
    B: {
      label: "Call an emergency group meeting",
      style: "diplomat",
      manual: {
        pot: -50_000,
        peace: -20,
        trust: 4,
        line: "The meeting ran till 11 PM. Half returned, half promised.",
      },
      auto: {
        pot: 0,
        peace: 5,
        trust: 7,
        line: "Every contribution shows clearly on the shared ledger with zero side deals.",
        chip: "Transparent live ledger",
      },
    },
  },
  {
    id: "salary_delay_office",
    band: "crisis",
    character: "Office members",
    role: "Three colleagues at once",
    initial: "O",
    bubbleTime: "15:08",
    setup: "HR just sent an email. Salary is three days late this month.",
    A: {
      label: "Panic and ring all ten people",
      style: "diplomat",
      manual: {
        pot: 0,
        peace: -8,
        trust: -4,
        line: "Your airtime is also on strike.",
      },
      auto: {
        pot: 0,
        peace: -1,
        trust: 0,
        line: "One quick note. The system handles the retry schedule calmly.",
        chip: "Auto-retries handle delays",
      },
    },
    B: {
      label: "Wait it out",
      style: "neutral",
      manual: {
        pot: -100_000,
        peace: -6,
        trust: -3,
        line: "One person quietly forgot once salary finally landed.",
      },
      auto: {
        pot: 0,
        peace: 4,
        trust: 3,
        line: "Àjọṣe handled it: failed debits retry at 12:00 PM and 6:00 PM.",
        chip: "Retries 12:00 PM & 6:00 PM",
      },
    },
  },

  // ================= RESOLUTION POOL (Month 11) =================
  {
    id: "referral_fee_question",
    band: "resolution",
    character: "Yusuf",
    role: "Sharp calculator",
    initial: "Y",
    bubbleTime: "12:14",
    setup: "We are almost done! Does the organiser fee change if more active friends join via invite link?",
    A: {
      label: "Reply 'let me check my notes'",
      style: "diplomat",
      manual: {
        pot: 0,
        peace: -3,
        trust: -2,
        line: "You never checked. Yusuf asked again on Friday.",
      },
      auto: {
        pot: 0,
        peace: 4,
        trust: 5,
        line: "Platform fee is 2% and goes down to 1% as active friends join via invite link.",
        chip: "2% down to 1% via invites",
      },
    },
    B: {
      label: "Share the clear fee breakdown",
      style: "verify",
      manual: {
        pot: 0,
        peace: 2,
        trust: 5,
        line: "Everyone respects straight numbers over guesswork.",
      },
      auto: {
        pot: 0,
        peace: 6,
        trust: 7,
        line: "Crystal clear: 2% down to 1% as active friends join through your invite link.",
        chip: "Clear 2% to 1% fee",
      },
    },
  },
  {
    id: "final_turn_panic",
    band: "resolution",
    character: "Uche",
    role: "Turn #11 collector",
    initial: "U",
    bubbleTime: "18:02",
    setup: "I waited ten whole months for this turn. Please don't tell me someone is tired now.",
    A: {
      label: "Send encouraging stickers to all",
      style: "diplomat",
      manual: {
        pot: 0,
        peace: 4,
        trust: 2,
        line: "Good vibes carried Month 11 across the finish line.",
      },
      auto: {
        pot: 0,
        peace: 5,
        trust: 4,
        line: "Auto-debit cleared cleanly while you were sending celebration stickers.",
        chip: "Automated bank debits",
      },
    },
    B: {
      label: "Check every seat before payout",
      style: "verify",
      manual: {
        pot: 0,
        peace: -4,
        trust: 6,
        line: "Two late pings later, Uche got his full pot.",
      },
      auto: {
        pot: 0,
        peace: 6,
        trust: 7,
        line: "Visible ledger showed green across all ten seats before payout.",
        chip: "All 10 seats verified",
      },
    },
  },

  // ================= EXTRA CHAOS/RESOLUTION POOL (total 20) =================
  {
    id: "wrong_account_digit",
    band: "chaos",
    character: "Funmi",
    role: "Copy-paste queen",
    initial: "F",
    bubbleTime: "11:42",
    setup: "I sent my Naira share to the old account number pinned in 2025.",
    A: {
      label: "Tell her not to worry, you'll track it",
      style: "cover_pocket",
      manual: {
        pot: -100_000,
        peace: 2,
        trust: -4,
        line: "The old account belongs to your former roommate. Long story.",
      },
      auto: {
        pot: 0,
        peace: 3,
        trust: 4,
        line: "No copy-pasting account numbers. Auto-debits handle collection cleanly.",
        chip: "No manual account typing",
      },
    },
    B: {
      label: "Trace the transfer before updating",
      style: "verify",
      manual: {
        pot: 0,
        peace: -7,
        trust: 5,
        line: "She recovered it after a long trip to the bank.",
      },
      auto: {
        pot: 0,
        peace: 5,
        trust: 6,
        line: "Bank-verified mandates keep every debit on the right rails.",
        chip: "Verified debit flow",
      },
    },
  },
  {
    id: "silent_lurker",
    band: "resolution",
    character: "Segun",
    role: "Read receipts off",
    initial: "S",
    bubbleTime: "22:30",
    setup: "Blue ticks disabled. Last seen hidden. Still hasn't confirmed whether he paid.",
    A: {
      label: "Call his cousin to check on him",
      style: "diplomat",
      manual: {
        pot: 0,
        peace: -9,
        trust: 1,
        line: "His cousin is now asking why you didn't invite her to the circle.",
      },
      auto: {
        pot: 0,
        peace: 3,
        trust: 4,
        line: "No blue ticks needed. The ledger shows his debit status in real time.",
        chip: "Live status, no chasing",
      },
    },
    B: {
      label: "Verify directly against bank alert",
      style: "verify",
      manual: {
        pot: 0,
        peace: -4,
        trust: 6,
        line: "Turns out he paid at 6 AM and simply hates group chats.",
      },
      auto: {
        pot: 0,
        peace: 6,
        trust: 6,
        line: "Automatic status updates keep even the quiet members effortless.",
        chip: "Automatic ledger update",
      },
    },
  },
  {
    id: "mid_month_rumour",
    band: "crisis",
    character: "Anonymous forward",
    role: "Forwarded many times",
    initial: "!",
    bubbleTime: "06:45",
    setup: "Someone forwarded a scary voice note claiming 'all digital circles stop paying at Month 9'.",
    A: {
      label: "Drop a calm message for the group",
      style: "diplomat",
      manual: {
        pot: 0,
        peace: 5,
        trust: 2,
        line: "Most people calmed down once they stopped forwarding panic.",
      },
      auto: {
        pot: 0,
        peace: 5,
        trust: 4,
        line: "A transparent shared ledger shuts down rumours faster than voice notes.",
        chip: "Open shared ledger",
      },
    },
    B: {
      label: "Pin full turn history for proof",
      style: "verify",
      manual: {
        pot: 0,
        peace: -4,
        trust: 7,
        line: "Three months of messy screenshots did the job eventually.",
      },
      auto: {
        pot: 0,
        peace: 7,
        trust: 8,
        line: "Every completed turn is visible to every member in the circle.",
        chip: "Full turn history visible",
      },
    },
  },

  // ================= FIXED MONTH 12 =================
  {
    id: "rival_circle_finale",
    band: "resolution",
    fixedMonth: 12,
    character: "The rival circle",
    role: "Watching from afar",
    initial: "R",
    bubbleTime: "10:00",
    setup: "Oga, how did you survive this long? We want to join your circle.",
    A: {
      label: "Keep running the Excel sheet",
      style: "neutral",
      manual: {
        pot: 0,
        peace: 0,
        trust: 2,
        line: "The spreadsheet has 14 tabs. One is called 'FINAL FINAL 2'.",
      },
      auto: {
        pot: 0,
        peace: 0,
        trust: 2,
        line: "You still have nostalgia for formulas. Respect.",
      },
    },
    B: {
      label: "Move the squad to Àjọṣe",
      style: "diplomat",
      manual: {
        pot: 0,
        peace: 6,
        trust: 6,
        line: "Everyone is relieved. Nobody says it.",
      },
      auto: {
        pot: 0,
        peace: 8,
        trust: 8,
        line: "You were already here. Welcome.",
        chip: "Automated & transparent",
      },
    },
  },
];

import { EXTRA_GAME_CARDS } from "@/data/ajoGameCardsExtra";

export const GAME_CARDS: Card[] = [...BASE_GAME_CARDS, ...EXTRA_GAME_CARDS];
