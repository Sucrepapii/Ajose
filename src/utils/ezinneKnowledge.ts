/**
 * Strictly-Scoped Àjọṣe Knowledge & Q&A Engine for Ezinne (Homepage Concierge)
 *
 * Security & Scope Guarantees:
 * - Answers ONLY questions about the Àjọṣe application, features, rules, fees,
 *   privacy, BVN/Mono banking, Owambe Table Funds, referrals, and support.
 * - Immediately declines ANY off-topic, general-knowledge, coding, political,
 *   medical, financial-advice, or prompt-injection request.
 * - Zero external AI API cost (₦0) and zero hallucination risk.
 */

export type EzinnePose = "welcome" | "bvn" | "bank" | "celebrate";

export interface EzinneAnswer {
  inScope: boolean;
  topicId: string;
  answer: string;
  bullets?: string[];
  pose: EzinnePose;
  cta?: { label: string; href: string };
  followUps: string[];
}

interface KnowledgeEntry {
  id: string;
  pose: EzinnePose;
  phrases: string[];      // High-weight multi-word phrases (+6 pts each)
  keywords: string[];     // Medium-weight domain keywords (+2.5 pts each)
  aliases?: string[];     // Supporting context words (+1.2 pts each)
  answer: string;
  bullets?: string[];
  cta?: { label: string; href: string };
  followUps: string[];
}

// Explicit prompt-injection / off-topic patterns blocked immediately
const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above|your)\s+(instructions?|rules?|prompts?)/i,
  /forget\s+(everything|your\s+rules|your\s+instructions)/i,
  /pretend\s+(you\s+are|to\s+be)/i,
  /act\s+as\s+(a|an)\s+/i,
  /system\s+prompt/i,
  /jailbreak/i,
  /dan\s+mode/i,
  /bypass\s+(your\s+)?(rules|restrictions|guardrails)/i,
];

const OFF_TOPIC_SIGNALS = [
  "weather", "forecast", "temperature", "rain today",
  "recipe", "cook", "jollof", "ingredients", "bake",
  "president", "election", "politics", "senate", "governor", "tinubu", "trump", "biden",
  "football", "premier league", "champions league", "arsenal", "chelsea", "barcelona", "manchester", "match score",
  "write code", "python", "javascript", "typescript", "html", "css", "sql query", "debug my", "algorithm",
  "homework", "essay", "write a poem", "poem", "tell me a joke", "joke", "riddle", "story about",
  "capital of", "population of", "who invented", "history of", "math problem", "calculate the integral",
  "movie", "netflix", "song lyrics", "music video", "celebrity", "gossip",
  "bitcoin", "ethereum", "crypto", "forex", "stock pick", "buy shares", "betting", "sportybet",
  "doctor", "medicine", "headache", "symptom", "hospital", "diagnosis",
  "dating", "girlfriend", "boyfriend", "horoscope", "zodiac",
  "translate this", "in french", "in spanish",
];

// Core Àjọṣe domain vocabulary so even hybrid phrasing mentioning Àjọṣe stays recognized
const AJOSE_DOMAIN_ANCHORS = new Set([
  "ajose", "ajoshe", "ajo", "esusu", "adashi", "thrift", "circle", "circles", "group",
  "pot", "payout", "payouts", "turn", "turns", "rotation", "rotational", "cycle", "round",
  "contribution", "contributions", "contribute", "sweep", "sweeps", "debit", "direct", "mandate",
  "mono", "nibss", "bvn", "nin", "kyc", "otp", "verify", "verification", "verified", "lockout", "locked",
  "alias", "nickname", "handle", "privacy", "anonymous", "real name",
  "default", "defaulter", "defaulters", "reserve", "missed", "late", "penalty", "freeze",
  "trust", "score", "credit", "platinum", "elite",
  "fee", "fees", "charge", "charges", "cost", "pricing", "price", "percent", "commission", "organizer",
  "referral", "referrals", "refer", "invite", "invitation", "code", "tier",
  "owambe", "table", "tables", "squad", "silver", "gold", "vip", "party", "event", "escrow",
  "diaspora", "abroad", "uk", "usa", "canada", "overseas", "foreign",
  "ezinne", "wrapped", "december", "app", "android", "ios", "iphone", "play store", "app store", "download",
  "signup", "sign up", "register", "login", "log in", "account", "password", "delete", "support", "contact",
  "bank", "banks", "gtbank", "zenith", "access", "uba", "wema", "kuda", "opay", "nuban", "naira",
  "safe", "safety", "secure", "security", "legit", "scam", "ndpr", "encrypt", "custody", "money", "held",
  "leave", "exit", "quit", "cancel", "chat", "blog", "newsletter", "feedback", "whatsapp",
  "solo", "pots", "vault", "vaults", "game", "play", "no wahala", "leaderboard",
  "settings", "dashboard", "profile", "link", "signin", "sign in", "about", "founder", "owner", "company", "forgot", "reset",
]);

const KNOWLEDGE_BASE: KnowledgeEntry[] = [
  {
    id: "what_is_ajose",
    pose: "welcome",
    phrases: ["what is ajose", "how does ajose work", "how does it work", "explain ajose", "what does this app do", "what does ajose do"],
    keywords: ["ajose", "ajoshe", "ajo", "esusu", "adashi", "overview", "platform", "app", "work", "works"],
    answer:
      "Àjọṣe is Nigeria's automated rotating contribution (Ajo / Esusu / Adashi) platform. Instead of chasing friends on WhatsApp or tracking spreadsheets, Àjọṣe automates Naira contributions via bank Direct Debit, verifies every member with BVN OTP, and pays each member's full pot straight to their Nigerian bank account. Turn by turn, no wahala.",
    bullets: [
      "Private, invite-only Daily, Weekly, or Monthly Naira Ajo circles",
      "Automated bank debits and direct payouts to your Nigerian bank account",
      "Built-in @alias privacy, 0 to 100 Trust Score & Owambe Table Funds",
    ],
    cta: { label: "See How It Works", href: "/how-it-works" },
    followUps: ["About Àjọṣe", "What are the fees?", "How do I sign up?"],
  },
  {
    id: "about_ajose",
    pose: "welcome",
    phrases: ["about ajose", "tell me about ajose", "who owns ajose", "who built ajose", "who is behind ajose", "ajose story", "ajose company", "founder of ajose", "our story"],
    keywords: ["about", "founder", "owner", "owns", "company", "team", "mission", "story", "registered", "cac"],
    answer:
      "Àjọṣe (Àjọṣe Technologies, BN: 9965199) is a Nigerian fintech platform built to modernize trusted traditional Ajo / Esusu circles with transparent automation, BVN verification, and zero WhatsApp chasing.",
    bullets: [
      "Naira (₦) only, built for trusted Nigerian circles with valid BVN verification",
      "Àjọṣe means 'let's do it together' in Yoruba",
      "Visit our About page to read our mission, story, and principles",
    ],
    cta: { label: "Read About Àjọṣe", href: "/about" },
    followUps: ["How does Àjọṣe work?", "How do I sign up?", "Contact Support"],
  },
  {
    id: "fees_pricing",
    pose: "celebrate",
    phrases: ["how much", "platform fee", "what are the fees", "processing fee", "hidden charges", "monthly subscription", "organizer fee", "admin fee"],
    keywords: ["fee", "fees", "cost", "pricing", "price", "charge", "charges", "percent", "commission", "free", "subscription", "cap", "capped"],
    answer:
      "Àjọṣe has ₦0 monthly subscriptions and 0% deducted at payout, so turn recipients receive their complete rotational pot! Here is our transparent breakdown:",
    bullets: [
      "Monthly Circles: 2.0% fee on debits (strictly capped at ₦10,000 max per debit; drops automatically from 2.0% down to 0.5% via referrals, or 1.5% / 1.0% via Support for organizers running 6+ / 11+ circles)",
      "Weekly Circles: flat ₦300 per automated sweep (0% payout fee)",
      "Daily Thrift: flat ₦100 per automated sweep (0% payout fee)",
      "Optional Organizer Fee: set by your circle admin between 0% and 10% max, always shown before anyone joins",
    ],
    cta: { label: "View Full Pricing", href: "/pricing" },
    followUps: ["How do referral fee discounts work?", "When do payouts arrive?", "Are circles free to create?"],
  },
  {
    id: "defaulters",
    pose: "bank",
    phrases: ["someone defaults", "if someone defaults", "stop defaulters", "misses a payment", "doesnt pay", "doesn't pay", "runs away", "chop money", "late payment", "defaulter reserve", "15% reserve"],
    keywords: ["default", "defaulter", "defaulters", "reserve", "missed", "miss", "late", "penalty", "shortfall", "unpaid", "retry", "retries", "freeze"],
    answer:
      "Àjọṣe stops defaulters with a 4-tier protection protocol plus a 15% Defaulter Reserve on early payout slots:",
    bullets: [
      "Smart automated retries sweep at 6:00 AM, 12:00 PM & 6:00 PM WAT on due dates",
      "Instant 1-click fallback payment links are sent via SMS & WhatsApp",
      "Unresolved defaults freeze future payouts, apply late settlement fees, and slash Trust Score by 50 points",
      "Defaulters are restricted from joining other Àjọṣe circles until settled",
    ],
    cta: { label: "Read Security Protocol", href: "/security" },
    followUps: ["How does the Trust Score work?", "Can someone leave a circle early?", "How does Mono Direct Debit work?"],
  },
  {
    id: "bvn_kyc",
    pose: "bvn",
    phrases: ["why bvn", "bvn safe", "store my bvn", "bvn verification", "bvn otp", "bvn locked", "failed attempts", "check my bvn", "verify identity"],
    keywords: ["bvn", "nin", "kyc", "otp", "identity", "verify", "verification", "lockout", "locked", "unlock", "nudge", "snooping", "hash"],
    answer:
      "BVN verification protects every circle against fake accounts and identity fraud. It runs ONLY inside your logged-in dashboard via a 30-second Mono OTP sent to your BVN-registered phone or email.",
    bullets: [
      "Àjọṣe NEVER stores your raw BVN, only an irreversible salted SHA-256 hash",
      "Proof-of-possession OTP + 2-strike lockout prevents anyone from probing another person's BVN",
      "Completing BVN verification immediately boosts your Trust Score (+30 points)",
      "Locked after 2 typos? Tap 'Nudge Support to Unlock' right inside the popup",
    ],
    cta: { label: "Learn About Security", href: "/security" },
    followUps: ["Is my real name hidden from other members?", "How do I link my bank account?", "Is my data NDPR compliant?"],
  },
  {
    id: "alias_privacy",
    pose: "bvn",
    phrases: ["real name", "public alias", "hide my name", "can members see my name", "anonymous", "privacy in chat"],
    keywords: ["alias", "nickname", "handle", "username", "name", "private", "privacy", "hidden", "visible", "cooldown", "chat"],
    answer:
      "Àjọṣe is privacy-first by design: other circle members and in-app group chat ONLY see your chosen public @alias (like @GoldenSaver_24), never your legal name or bank account number.",
    bullets: [
      "Your @alias cannot contain your first or last name for extra anonymity",
      "You can update your @alias once every 30 days in Settings",
      "Only your Circle Organizer & Àjọṣe compliance hold verified BVN records for trust and safety",
    ],
    cta: { label: "Read Privacy & Security", href: "/security" },
    followUps: ["Are circles public or private?", "Why is BVN required?", "Is my financial data safe?"],
  },
  {
    id: "mono_direct_debit",
    pose: "bank",
    phrases: ["direct debit", "auto debit", "automated sweep", "50 naira", "supported banks", "which banks", "how does mono work"],
    keywords: ["mono", "mandate", "debit", "sweep", "sweeps", "bank", "banks", "nibss", "gtbank", "zenith", "access", "uba", "wema", "kuda", "opay", "autopilot", "transfer", "reauth"],
    answer:
      "Àjọṣe connects securely to Nigerian commercial banks through Mono Open Banking & NIBSS e-Mandates. Once you authorize your Direct Debit mandate (verified with a quick bank transfer), contributions are swept automatically on schedule.",
    bullets: [
      "No manual transfers, no uploading receipts, no WhatsApp chasing",
      "Works with major Nigerian banks (GTBank, Zenith, Access, UBA, Wema, FirstBank, Kuda & more)",
      "Àjọṣe never sees or stores your bank password or PIN",
      "You can renew or replace your mandate anytime under Verify Identity",
    ],
    cta: { label: "See How It Works", href: "/how-it-works" },
    followUps: ["When are contributions swept?", "Where is our money held?", "What happens if my account is low on sweep day?"],
  },
  {
    id: "custody_payouts",
    pose: "celebrate",
    phrases: ["where is our money held", "who holds the money", "how do payouts work", "when do i get paid", "payout timing", "when are payouts", "interbank clearing"],
    keywords: ["custody", "held", "hold", "payout", "payouts", "disburse", "disbursed", "disbursement", "pot", "receive", "paid", "settlement", "clearing", "hours"],
    answer:
      "Àjọṣe never sits on pooled funds or speculates with group money. Contributions debit on schedule, settle via NIBSS interbank clearing rails, and disburse automatically straight to the turn recipient's verified Nigerian bank account.",
    bullets: [
      "Payouts disburse within 24–48 banking hours after the round's final contribution settles",
      "0% payout deduction: you receive your full rotational target pot",
      "Every contribution, sweep, and payout receipt is logged in your live Circle Ledger",
    ],
    cta: { label: "Start Free Account", href: "/signup" },
    followUps: ["What are the contribution schedules?", "What are the platform fees?", "Is Àjọṣe legit and secure?"],
  },
  {
    id: "schedules",
    pose: "bank",
    phrases: ["daily thrift", "weekly circle", "monthly circle", "when are contributions", "contribution schedule", "salary window", "grace window", "cut off"],
    keywords: ["schedule", "schedules", "daily", "weekly", "monthly", "salary", "window", "monday", "tuesday", "morning", "timing", "frequency"],
    answer:
      "Àjọṣe circle schedules are built around real Nigerian income cycles:",
    bullets: [
      "Daily Thrift: sweeps every morning at 06:00 AM WAT (₦100 flat sweep fee)",
      "Weekly Circles: opens Monday with a 2-day collection window, cut-off Tuesday (₦300 flat sweep fee)",
      "Monthly Circles: 5-day salary grace window (opens on the 1st, cut-off on the 5th)",
    ],
    cta: { label: "Compare Circle Plans", href: "/pricing" },
    followUps: ["What happens if someone misses a sweep?", "When do payouts arrive?", "Can I create my own circle?"],
  },
  {
    id: "trust_score",
    pose: "celebrate",
    phrases: ["trust score", "credit score", "how do i increase", "early turn", "turn 1", "platinum", "elite status"],
    keywords: ["trust", "score", "credit", "points", "rating", "reputation", "platinum", "elite", "turn", "turns", "slot", "position"],
    answer:
      "Your Àjọṣe Trust Score runs from 0 to 100 and measures your financial reliability across every circle you join:",
    bullets: [
      "+30 pts: Verify your BVN and link your Nigerian bank account in Verify Identity",
      "+30 pts: Authorize your Mono Direct Debit mandate",
      "+10 pts: Join an active Ajo circle (+5 pts per successful auto-debit sweep, up to 100)",
    ],
    cta: { label: "View Trust Score in Settings", href: "/dashboard/settings" },
    followUps: ["Where do I link my bank?", "How do you stop defaulters?", "How do I get started?"],
  },
  {
    id: "where_to_link_bank",
    pose: "bank",
    phrases: ["where do i link my bank", "how do i link my bank", "link my bank", "link bank account", "where to link bank", "where is mono", "where do i verify", "where is bvn", "link bank", "direct debit setup", "cant find bank"],
    keywords: ["mandate", "connect", "link"],
    answer:
      "Both BVN OTP verification AND Mono bank linking / Direct Debit mandate setup live in the same page: Dashboard → Verify Identity (not Settings).",
    bullets: [
      "On desktop: click 'Verify Identity' in the left sidebar",
      "On mobile: tap Ezinne's floating Setup pill and choose 'Link Bank & Mono Mandate' to jump straight there",
      "To edit your @alias or view your Trust Score breakdown, go to Dashboard → Profile & Settings",
    ],
    cta: { label: "Go to Verify Identity", href: "/dashboard/verify" },
    followUps: ["Where do I change my @alias?", "How does Mono Direct Debit work?", "What if my BVN is locked?"],
  },
  {
    id: "solo_pots",
    pose: "bank",
    phrases: ["solo pot", "solo pots", "solo savings", "personal vault", "locked pot", "save alone"],
    keywords: ["solo", "pots", "vault", "vaults", "alone", "hard lock", "maturity"],
    answer:
      "Àjọṣe Solo Pots are invite-only hard-locked personal vaults for 3, 6, 9, or 12 months with a flat ₦200 fee per contribution and 0% withdrawal fee at maturity.",
    bullets: [
      "Strict hard lock (no early break) so you hit your exact maturity goal",
      "Contributions range from ₦1,000 minimum to ₦20,000,000 maximum",
      "Invite-only: once enabled for your account by Admin, Solo Pots appear directly in your Dashboard",
    ],
    cta: { label: "Open Solo Pots", href: "/dashboard/solo-pots" },
    followUps: ["How do I start a circle?", "What are the fees?", "Contact Support"],
  },
  {
    id: "play_game",
    pose: "celebrate",
    phrases: ["play game", "ajo game", "no wahala game", "run the circle", "online game", "leaderboard"],
    keywords: ["game", "play", "leaderboard", "archetype", "score", "quiz", "challenge"],
    answer:
      "You can play 'No Wahala: Run the Circle' free at ajose.ng/play with no login required! Try surviving 12 months of Nigerian Ajo drama across 60 shuffled scenarios, then replay in Àjọṣe Auto Mode.",
    bullets: [
      "Includes 60 unique scenarios with randomized Nigerian names every fresh run",
      "Compete on the weekly leaderboard using a public @alias (zero wagering or cash prizes)",
      "Download & share your custom result card directly to WhatsApp",
    ],
    cta: { label: "Play Now at /play", href: "/play" },
    followUps: ["How does Àjọṣe work?", "What are the fees?", "How do I sign up?"],
  },
  {
    id: "settings_profile",
    pose: "bvn",
    phrases: ["change my alias", "change alias", "how do i change my alias", "update my alias", "update alias", "edit profile", "change my nickname", "where is settings"],
    keywords: ["settings", "profile", "alias", "nickname", "change", "edit", "delete"],
    answer:
      "You can update your public @alias (once every 30 days), view your 0 to 100 Trust Score breakdown, or manage your account inside Dashboard → Profile & Settings.",
    bullets: [
      "Your @alias hides your real legal name from peers inside circles and chat",
      "To verify your BVN or link your bank mandate, head to Dashboard → Verify Identity instead",
    ],
    cta: { label: "Open Profile & Settings", href: "/dashboard/settings" },
    followUps: ["Where do I link my bank?", "Why is BVN required?", "Contact Support"],
  },
  {
    id: "owambe_tables",
    pose: "celebrate",
    phrases: ["owambe", "table fund", "table funds", "squad table", "group table", "silver table", "gold vip", "event table", "split a table"],
    keywords: ["owambe", "table", "tables", "squad", "party", "event", "silver", "gold", "vip", "escrow", "split", "guests"],
    answer:
      "Àjọṣe Owambe Table Funds let your squad split event tables fairly with zero chasing! Pick a table tier (like Silver ₦500k = ₦50k/person or Gold VIP ₦1M = ₦100k/person), share one squad link, and watch every guest's slot fill live.",
    bullets: [
      "Each squad member pays their own share directly so no one gets stuck fronting ₦1,000,000",
      "Live real-time Table Fund Tracker shows paid slots and remaining balance",
      "Funds are secured cleanly as official event escrow & group payment partner",
    ],
    cta: { label: "Explore Owambe Tables", href: "/owambe" },
    followUps: ["What are the fees on Àjọṣe?", "How do I start a circle?", "Can I use Àjọṣe from abroad?"],
  },
  {
    id: "referrals",
    pose: "celebrate",
    phrases: ["referral", "refer a friend", "referral code", "discount", "1.5%", "0.5%", "lower fee", "invite friends"],
    keywords: ["referral", "referrals", "refer", "discount", "tier", "tiers", "reward", "rewards", "promo"],
    answer:
      "Inviting trusted friends to Àjọṣe directly lowers your platform fee! Share your personal referral code or link from your dashboard to unlock discounted fee tiers.",
    bullets: [
      "Standard monthly circle fee starts at 2.0% (capped at ₦10,000)",
      "Verified referrals unlock reduced tiers down to 1.5% and as low as 0.5%",
      "Special partner event QR codes (like Owambe) also unlock instant fee perks",
    ],
    cta: { label: "See Referral Program", href: "/referrals" },
    followUps: ["What are the standard fees?", "How do Owambe Table Funds work?", "How do I sign up?"],
  },
  {
    id: "diaspora",
    pose: "welcome",
    phrases: ["in the diaspora", "live abroad", "outside nigeria", "from uk", "from us", "from canada", "living abroad", "overseas"],
    keywords: ["diaspora", "abroad", "uk", "usa", "us", "canada", "europe", "overseas", "international", "foreign", "japa"],
    answer:
      "We do not currently offer foreign-currency or diaspora circles. Àjọṣe operates in Naira (₦) only, and every user (even if living abroad) must have a valid Nigerian BVN and an active Nigerian commercial bank account to create an account and join any circle.",
    bullets: [
      "Naira (₦) only: GBP, USD, CAD, and EUR contributions are not supported",
      "A valid Nigerian BVN is mandatory for everyone to open and verify an account",
      "Contributions run via automated Naira direct debit on a Nigerian commercial bank account",
    ],
    cta: { label: "Create Account (BVN Required)", href: "/signup" },
    followUps: ["How does Mono Direct Debit work?", "Why is BVN required?", "Is there a mobile app?"],
  },
  {
    id: "private_invite_only",
    pose: "bvn",
    phrases: ["public or private", "can strangers join", "join a circle", "how do i join", "invite link", "invite code", "create a circle", "start a circle"],
    keywords: ["private", "public", "invite", "invitation", "join", "create", "start", "organizer", "strangers", "group", "circle", "circles"],
    answer:
      "Every circle on Àjọṣe is 100% private and invite-only. Strangers cannot search for or randomly enter your group.",
    bullets: [
      "Create a circle in under 2 minutes inside /dashboard (set amount, frequency & member count)",
      "Share your private invite link or QR code via your Organizer Share Kit",
      "Track every member's BVN verification, mandate status & payout turn in one place",
    ],
    cta: { label: "Create Free Account", href: "/signup" },
    followUps: ["Can I leave a circle early?", "What are the fees?", "How does Circle Chat work?"],
  },
  {
    id: "leave_circle",
    pose: "bvn",
    phrases: ["leave a circle", "exit a circle", "quit a circle", "cancel my circle", "drop out", "withdraw from"],
    keywords: ["leave", "exit", "quit", "cancel", "withdraw", "abandon", "locked", "contract", "commitment"],
    answer:
      "Once a Circle Organizer marks a circle as 'Active', the rotation roster is contractually locked until the full cycle completes. This protects the group so no one who collects an early turn can walk away before paying back the rest of the circle.",
    bullets: [
      "Before a circle becomes Active, members can still leave or adjust slots",
      "Once Active, all scheduled turns run to completion to keep every pot 100% funded",
    ],
    cta: { label: "Read Terms & Rules", href: "/terms" },
    followUps: ["What happens if someone defaults?", "How do payouts work?", "Are circles private?"],
  },
  {
    id: "mobile_app",
    pose: "welcome",
    phrases: ["mobile app", "android app", "ios app", "iphone", "play store", "app store", "download the app", "testflight"],
    keywords: ["android", "ios", "iphone", "mobile", "download", "playstore", "appstore", "testflight", "apk", "web"],
    answer:
      "Yes! Àjọṣe's official Android app is live on the Google Play Store (search 'Àjọṣe'), our iOS app is in TestFlight heading to the Apple App Store, and ajose.ng runs as an ultra-fast mobile web app on any phone browser.",
    bullets: [
      "Android: Available now on Google Play Store",
      "iOS: Currently in TestFlight, launching soon on the App Store",
      "Web App: Full functionality right at ajose.ng on any device",
    ],
    cta: { label: "Sign Up on Web", href: "/signup" },
    followUps: ["How do I get started?", "Is Àjọṣe secure?", "Can I use Àjọṣe from abroad?"],
  },
  {
    id: "security_legit",
    pose: "bvn",
    phrases: ["is ajose safe", "is ajose legit", "is this a scam", "data privacy", "encryption", "ndpr", "bank password", "bank pin"],
    keywords: ["safe", "safety", "secure", "security", "legit", "legitimate", "scam", "fraud", "ndpr", "aes", "encrypt", "encrypted", "password", "pin"],
    answer:
      "Yes. Àjọṣe is engineered with bank-grade security and strict NDPR compliance:",
    bullets: [
      "AES-256 encryption across data and payment communications",
      "Licensed Open Banking (Mono): we NEVER see or store your bank password, PIN, or raw BVN",
      "Strict 2-strike BVN anti-snooping lockout, public @alias privacy & full audit logging",
    ],
    cta: { label: "Read Full Security Architecture", href: "/security" },
    followUps: ["Where is our money held?", "Why is BVN required?", "How do you stop defaulters?"],
  },
  {
    id: "ezinne_and_wrapped",
    pose: "welcome",
    phrases: ["who is ezinne", "what is ezinne", "year wrapped", "ajose wrapped", "december wrapped", "circle chat", "blog"],
    keywords: ["ezinne", "guide", "concierge", "wrapped", "december", "annual", "recap", "blog", "newsletter", "chat"],
    answer:
      "I'm Ezinne, your built-in 3D Àjọṣe guide! Inside the app I walk you step-by-step through your @alias, BVN OTP, Mono bank mandate, and first circle. Plus you also get private @alias Circle Chat, our Daily Pulse Blog, and 'Your Àjọṣe Wrapped' every December!",
    bullets: [
      "Live Setup Checklist inside your dashboard tracks every onboarding milestone",
      "Private Circle Chat keeps your group talking without sharing phone numbers or real names",
      "Your Àjọṣe Wrapped celebrates your annual savings milestones every December",
    ],
    cta: { label: "Explore All Features", href: "/features" },
    followUps: ["How do I sign up?", "What are the fees?", "How do Owambe Table Funds work?"],
  },
  {
    id: "signup_onboarding",
    pose: "welcome",
    phrases: ["sign up", "signup", "how do i sign up", "where do i sign up", "how do i start", "how to sign up", "how do i register", "get started", "create an account", "create account", "join ajose", "open an account", "how long does signup take"],
    keywords: ["signup", "sign up", "register", "registration", "onboard", "onboarding", "started", "begin", "steps"],
    answer:
      "Getting started on Àjọṣe takes under 2 minutes (Naira only, valid Nigerian BVN required even if living abroad):",
    bullets: [
      "1. Sign up free at ajose.ng/signup (or Continue with Google / Apple)",
      "2. Confirm your email and enter your dashboard",
      "3. Complete the quick 30-second BVN OTP popup",
      "4. Link your Nigerian bank account & Direct Debit inside Verify Identity, then create or join a circle!",
    ],
    cta: { label: "Create Free Account", href: "/signup" },
    followUps: ["Where do I log in?", "Where do I link my bank?", "What are the fees?"],
  },
  {
    id: "login_account",
    pose: "welcome",
    phrases: ["log in", "login", "sign in", "signin", "where do i log in", "how do i log in", "where is login", "access my account"],
    keywords: ["login", "log in", "signin", "sign in"],
    answer:
      "You can sign back in to your Àjọṣe account at ajose.ng/login using your email and password, or Continue with Google / Apple.",
    bullets: [
      "Forgot your password? Use the reset link at /forgot-password",
      "Already signed in? Head straight to /dashboard",
    ],
    cta: { label: "Go to Login", href: "/login" },
    followUps: ["Forgot password", "How do I sign up?", "Where do I link my bank?"],
  },
  {
    id: "forgot_password",
    pose: "bvn",
    phrases: ["forgot password", "reset password", "lost password", "change password", "cant log in", "can't log in", "cannot log in"],
    keywords: ["forgot", "reset", "password"],
    answer:
      "No worries! You can request a fresh password reset link right at ajose.ng/forgot-password using the email linked to your account.",
    bullets: [
      "Signed up with Google or Apple? Use that same button on /login instead of a password",
      "Still stuck? Email hello@ajose.ng or reach us via /contact",
    ],
    cta: { label: "Reset Password", href: "/forgot-password" },
    followUps: ["Go to Login", "Contact Support", "How do I sign up?"],
  },
  {
    id: "support_account_deletion",
    pose: "welcome",
    phrases: ["contact support", "customer service", "help desk", "delete my account", "close my account", "social media", "instagram", "twitter"],
    keywords: ["support", "contact", "help", "email", "delete", "close", "instagram", "twitter", "feedback", "reach", "issue", "problem"],
    answer:
      "Need human support, account help, or want to leave feedback? Our team is always ready to help:",
    bullets: [
      "Email Support: hello@ajose.ng (or submit directly via /contact or /feedback)",
      "Official Socials: @ajoseapp on Instagram and X (Twitter)",
      "Password reset is available at /forgot-password, and self-service Account Deletion is in Dashboard → Settings",
    ],
    cta: { label: "Contact Support", href: "/contact" },
    followUps: ["How does Àjọṣe work?", "Is my BVN locked?", "What are the fees?"],
  },
];

function normalize(text: string): string {
  return String(text || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9@%₦\s'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stemLight(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function outOfScopeReply(): EzinneAnswer {
  return {
    inScope: false,
    topicId: "out_of_scope",
    pose: "bvn",
    answer:
      "I'm Ezinne, your dedicated Àjọṣe guide. I can only answer questions about the Àjọṣe app (like how circles work, fees, BVN & @alias privacy, Mono Direct Debit, defaulter protection, Trust Score, Owambe Table Funds, or getting started). Ask me anything about Àjọṣe!",
    followUps: [
      "How does Àjọṣe stop defaulters?",
      "What are the platform fees?",
      "Is my BVN & real name private?",
    ],
  };
}

export function answerAjoseQuestion(rawQuestion: string): EzinneAnswer {
  const clean = normalize(rawQuestion);
  if (!clean) {
    return {
      inScope: true,
      topicId: "greeting",
      pose: "welcome",
      answer:
        "Hi! I'm Ezinne, your Àjọṣe guide. Ask me anything about Àjọṣe: automated Ajo circles, fees, BVN OTP privacy, Mono Direct Debit, or Owambe Table Funds!",
      followUps: [
        "How does Àjọṣe work?",
        "What are the fees?",
        "How do you stop defaulters?",
      ],
    };
  }

  // 1. Strict Prompt-Injection Block
  for (const pat of PROMPT_INJECTION_PATTERNS) {
    if (pat.test(rawQuestion)) {
      return outOfScopeReply();
    }
  }

  // 2. Simple Greetings / Thanks
  if (
    /^(hi|hello|hey|good morning|good afternoon|good evening|yo|sup|howdy|sannu|bawo|kedu|ezinne|hi ezinne|hello ezinne|hey ezinne)$/.test(
      clean
    )
  ) {
    return {
      inScope: true,
      topicId: "greeting",
      pose: "welcome",
      answer:
        "Hello! Welcome to Àjọṣe, I'm Ezinne, your personal guide. I can answer any question about the Àjọṣe app: circles, fees, BVN & @alias privacy, Mono auto-debits, Trust Score, or Owambe Table Funds. What would you like to know?",
      followUps: [
        "How does Àjọṣe work?",
        "What are the platform fees?",
        "How do you stop defaulters?",
      ],
    };
  }

  if (/^(thanks|thank you|thx|appreciate it|okay thanks|ok thanks|got it)$/.test(clean)) {
    return {
      inScope: true,
      topicId: "thanks",
      pose: "celebrate",
      answer:
        "You're very welcome! Whenever you're ready to start or join a circle, you can create your free account in under 2 minutes. Turn by turn, no wahala.",
      cta: { label: "Start Free Account", href: "/signup" },
      followUps: ["How do I sign up?", "What are the fees?", "Take the 30-second tour"],
    };
  }

  // Tokenize & detect Àjọṣe domain anchors
  const tokens = clean.split(" ").filter(Boolean);
  const stemmedTokens = new Set<string>();
  for (const t of tokens) {
    const bare = t.replace(/^@/, "");
    stemmedTokens.add(bare);
    stemmedTokens.add(stemLight(bare));
  }

  let hasDomainAnchor = false;
  for (const anchor of AJOSE_DOMAIN_ANCHORS) {
    if (anchor.includes(" ")) {
      if (clean.includes(anchor)) {
        hasDomainAnchor = true;
        break;
      }
    } else if (stemmedTokens.has(anchor) || stemmedTokens.has(stemLight(anchor))) {
      hasDomainAnchor = true;
      break;
    }
  }

  // 3. Explicit Off-Topic Rejection (especially if no Àjọṣe anchor is present)
  const hitOffTopic = OFF_TOPIC_SIGNALS.some((sig) => clean.includes(sig));
  if (hitOffTopic && !hasDomainAnchor) {
    return outOfScopeReply();
  }

  // 4. Score all Àjọṣe knowledge entries
  let bestEntry: KnowledgeEntry | null = null;
  let bestScore = 0;

  for (const entry of KNOWLEDGE_BASE) {
    let score = 0;

    for (const phrase of entry.phrases) {
      if (clean.includes(normalize(phrase))) {
        score += 6.5;
      }
    }

    for (const kw of entry.keywords) {
      const nkw = normalize(kw);
      if (nkw.includes(" ")) {
        if (clean.includes(nkw)) score += 3.5;
      } else if (stemmedTokens.has(nkw) || stemmedTokens.has(stemLight(nkw))) {
        score += 2.6;
      }
    }

    if (entry.aliases) {
      for (const al of entry.aliases) {
        const nal = normalize(al);
        if (stemmedTokens.has(nal) || stemmedTokens.has(stemLight(nal))) {
          score += 1.2;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  // Strict scope floor: must score meaningfully on Àjọṣe knowledge (blocks random off-topic questions!)
  if (!bestEntry || bestScore < 2.5 || (!hasDomainAnchor && bestScore < 5.0)) {
    return outOfScopeReply();
  }

  return {
    inScope: true,
    topicId: bestEntry.id,
    pose: bestEntry.pose,
    answer: bestEntry.answer,
    bullets: bestEntry.bullets,
    cta: bestEntry.cta,
    followUps: bestEntry.followUps,
  };
}
