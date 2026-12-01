import { createAdminClient } from "@/utils/supabase/admin";

export type ModerationCategory = "profanity" | "scam" | "harassment" | "pii" | "custom";
export type ModerationAction = "block" | "mask" | "flag";

export interface BlockedWordRule {
  id: string;
  phrase: string;
  phrase_normalized: string;
  category: ModerationCategory;
  action: ModerationAction;
  is_active: boolean;
}

export interface ModerationSettings {
  block_phone_numbers: boolean;
  block_external_links: boolean;
  block_bank_or_bvn_numbers: boolean;
  auto_mute_after_violations: number;
  auto_mute_hours: number;
}

export interface ModerationEvaluationResult {
  decision: "allow" | "block" | "mask" | "flag";
  sanitizedBody: string;
  matchedRule: string | null;
  matchedCategory: string | null;
  userMessage: string | null;
  allMatches: Array<{ rule: string; category: string; action: ModerationAction }>;
}

const DEFAULT_SETTINGS: ModerationSettings = {
  block_phone_numbers: true,
  block_external_links: true,
  block_bank_or_bvn_numbers: true,
  auto_mute_after_violations: 5,
  auto_mute_hours: 24,
};

// Fallback baseline rules if SQL migration hasn't been executed yet
const FALLBACK_RULES: BlockedWordRule[] = [
  { id: "fb-1", phrase: "send your bvn", phrase_normalized: "send your bvn", category: "pii", action: "block", is_active: true },
  { id: "fb-2", phrase: "send your otp", phrase_normalized: "send your otp", category: "pii", action: "block", is_active: true },
  { id: "fb-3", phrase: "send your pin", phrase_normalized: "send your pin", category: "pii", action: "block", is_active: true },
  { id: "fb-4", phrase: "double your money", phrase_normalized: "double your money", category: "scam", action: "block", is_active: true },
  { id: "fb-5", phrase: "whatsapp me", phrase_normalized: "whatsapp me", category: "scam", action: "block", is_active: true },
  { id: "fb-6", phrase: "fuck", phrase_normalized: "fuck", category: "profanity", action: "mask", is_active: true },
  { id: "fb-7", phrase: "bitch", phrase_normalized: "bitch", category: "profanity", action: "mask", is_active: true },
];

// Fast 30-second in-memory cache so chat POSTs stay sub-millisecond
let cachedRules: BlockedWordRule[] | null = null;
let cachedSettings: ModerationSettings | null = null;
let cacheExpiresAt = 0;
const CACHE_TTL_MS = 30_000;

export function invalidateModerationCache() {
  cachedRules = null;
  cachedSettings = null;
  cacheExpiresAt = 0;
}

export async function getModerationConfig(): Promise<{
  rules: BlockedWordRule[];
  settings: ModerationSettings;
  tablesMissing: boolean;
}> {
  const now = Date.now();
  if (cachedRules && cachedSettings && now < cacheExpiresAt) {
    return { rules: cachedRules, settings: cachedSettings, tablesMissing: false };
  }

  try {
    const adminClient = createAdminClient();
    const [{ data: wordRows, error: wordErr }, { data: settingsRow, error: settingsErr }] =
      await Promise.all([
        adminClient
          .from("chat_blocked_words")
          .select("id, phrase, phrase_normalized, category, action, is_active")
          .eq("is_active", true),
        adminClient
          .from("chat_moderation_settings")
          .select("block_phone_numbers, block_external_links, block_bank_or_bvn_numbers, auto_mute_after_violations, auto_mute_hours")
          .eq("id", 1)
          .maybeSingle(),
      ]);

    const missing = Boolean(
      (wordErr && (wordErr.code === "42P01" || wordErr.message?.includes("does not exist"))) ||
      (settingsErr && (settingsErr.code === "42P01" || settingsErr.message?.includes("does not exist")))
    );

    if (missing) {
      return {
        rules: FALLBACK_RULES,
        settings: DEFAULT_SETTINGS,
        tablesMissing: true,
      };
    }

    const rules = (wordRows || []) as BlockedWordRule[];
    const settings: ModerationSettings = settingsRow
      ? {
          block_phone_numbers: Boolean(settingsRow.block_phone_numbers),
          block_external_links: Boolean(settingsRow.block_external_links),
          block_bank_or_bvn_numbers: Boolean(settingsRow.block_bank_or_bvn_numbers),
          auto_mute_after_violations: Number(settingsRow.auto_mute_after_violations ?? 5),
          auto_mute_hours: Number(settingsRow.auto_mute_hours ?? 24),
        }
      : DEFAULT_SETTINGS;

    cachedRules = rules;
    cachedSettings = settings;
    cacheExpiresAt = now + CACHE_TTL_MS;

    return { rules, settings, tablesMissing: false };
  } catch (_) {
    return {
      rules: FALLBACK_RULES,
      settings: DEFAULT_SETTINGS,
      tablesMissing: true,
    };
  }
}

/**
 * Normalizes text for evasion-resistant phrase checks (handles leetspeak & punctuation obfuscation).
 */
export function normalizeForModeration(input: string): string {
  return String(input || "")
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/3/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/0/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/7/g, "t")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Collapses repeated letters (e.g. "fuuuuck" -> "fuck", "scaaam" -> "scam") for secondary matching.
 */
function collapseRepeats(text: string): string {
  return text.replace(/([a-z])\1{2,}/g, "$1");
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Builds a regex that matches a phrase on word boundaries, even if the user inserts
 * symbols/asterisks between letters (e.g., "f*u*c*k" or "f.u.c.k").
 */
function buildEvasionRegex(phrase: string): RegExp {
  const words = phrase.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const pattern = words
    .map((word) => {
      if (word.length <= 2) return escapeRegExp(word);
      // Allow optional single separator character or repeated letters inside word
      return word
        .split("")
        .map((ch) => {
          const map: Record<string, string> = {
            a: "[a@4*]",
            e: "[e3*]",
            i: "[i1!|*]",
            o: "[o0*]",
            s: "[s$5*]",
            t: "[t7]",
          };
          const charClass = map[ch] || escapeRegExp(ch);
          return `${charClass}+`;
        })
        .join("[._\\-*\\s]?");
    })
    .join("\\s+");

  return new RegExp(`(?<![a-z0-9])${pattern}(?![a-z0-9])`, "gi");
}

/**
 * Fintech Anti-Scam & Privacy Pattern Detectors
 */
function detectBuiltInPatterns(
  rawBody: string,
  settings: ModerationSettings
): Array<{ rule: string; category: string; action: ModerationAction; userMessage: string }> {
  const hits: Array<{ rule: string; category: string; action: ModerationAction; userMessage: string }> = [];

  // 1. External / WhatsApp / Telegram links (allow ajose.ng)
  if (settings.block_external_links) {
    const linkMatches = rawBody.match(
      /(?:https?:\/\/|www\.|wa\.me\/|chat\.whatsapp\.com\/|t\.me\/|bit\.ly\/|tinyurl\.com\/)[^\s]+/gi
    );
    if (linkMatches) {
      const hasExternal = linkMatches.some((url) => {
        const lower = url.toLowerCase();
        return !lower.includes("ajose.ng");
      });
      if (hasExternal) {
        hits.push({
          rule: "external_or_whatsapp_link",
          category: "scam",
          action: "block",
          userMessage:
            "External links and WhatsApp/Telegram invites are blocked in Circle Chat to protect members from off-platform scams.",
        });
      }
    }
  }

  // 2. Nigerian / International phone numbers (even spaced/dashed)
  if (settings.block_phone_numbers) {
    // Strip spaces, dashes, dots, parentheses inside digit runs
    const ngPhoneRegex = /(?:\+?234[\s.\-()]*(?:0)?[789][01]\d[\s.\-()]*\d{3}[\s.\-()]*\d{4})|(?:\b0[789][01]\d[\s.\-()]*\d{3}[\s.\-()]*\d{4}\b)/;
    const intlPhoneRegex = /\+\d{1,3}[\s.\-()]?\d{3,4}[\s.\-()]?\d{3,4}[\s.\-()]?\d{3,4}/;
    if (ngPhoneRegex.test(rawBody) || intlPhoneRegex.test(rawBody)) {
      hits.push({
        rule: "phone_number",
        category: "pii",
        action: "block",
        userMessage:
          "Phone numbers are blocked in Circle Chat to keep every member's identity alias-protected.",
      });
    }
  }

  // 3. 10-digit NUBAN bank account numbers or 11-digit BVN sequences
  if (settings.block_bank_or_bvn_numbers) {
    // Ignore currency amounts like ₦1,000,000 (which contain commas) or timestamps
    const standaloneDigits = rawBody.match(/(?<![\d,₦#])\b\d{10,11}\b(?![\d,])/g) || [];
    const hasAccountOrBvn = standaloneDigits.some((num) => !/^0[789][01]/.test(num));
    if (hasAccountOrBvn) {
      hits.push({
        rule: "bank_account_or_bvn",
        category: "pii",
        action: "block",
        userMessage:
          "Sharing 10-digit bank account numbers or 11-digit BVNs in chat is blocked for your financial safety. Always use official Àjọṣe payment rails.",
      });
    }
  }

  return hits;
}

/**
 * Evaluates a chat message against built-in fintech safety patterns AND
 * all active Admin-managed blocked words.
 */
export function evaluateMessageWithConfig(
  rawBody: string,
  rules: BlockedWordRule[],
  settings: ModerationSettings
): ModerationEvaluationResult {
  const allMatches: Array<{ rule: string; category: string; action: ModerationAction }> = [];
  let sanitizedBody = rawBody;
  let blockReason: string | null = null;
  let primaryRule: string | null = null;
  let primaryCategory: string | null = null;
  let hasBlock = false;
  let hasMask = false;
  let hasFlag = false;

  // 1. Built-in fintech & privacy pattern detectors
  const patternHits = detectBuiltInPatterns(rawBody, settings);
  for (const hit of patternHits) {
    allMatches.push({ rule: hit.rule, category: hit.category, action: hit.action });
    if (hit.action === "block" && !hasBlock) {
      hasBlock = true;
      blockReason = hit.userMessage;
      primaryRule = hit.rule;
      primaryCategory = hit.category;
    }
  }

  // 2. Dynamic blocked-word / phrase list
  const normalizedBody = normalizeForModeration(rawBody);
  const collapsedBody = collapseRepeats(normalizedBody);

  for (const rule of rules) {
    if (!rule.is_active) continue;
    const normPhrase = normalizeForModeration(rule.phrase_normalized || rule.phrase);
    if (!normPhrase) continue;

    const exactBoundaryRegex = new RegExp(`(?<![a-z0-9])${escapeRegExp(normPhrase)}(?![a-z0-9])`, "i");
    const evasionRegex = buildEvasionRegex(rule.phrase);

    const matched =
      exactBoundaryRegex.test(normalizedBody) ||
      exactBoundaryRegex.test(collapsedBody) ||
      evasionRegex.test(rawBody);

    if (!matched) continue;

    allMatches.push({
      rule: rule.phrase,
      category: rule.category,
      action: rule.action,
    });

    if (rule.action === "block") {
      if (!hasBlock) {
        hasBlock = true;
        primaryRule = rule.phrase;
        primaryCategory = rule.category;
        blockReason =
          rule.category === "scam"
            ? "Your message was blocked because it contains prohibited solicitation or off-platform payment language."
            : rule.category === "pii"
            ? "Your message was blocked because requesting or sharing sensitive personal/banking details is not allowed in Circle Chat."
            : "Your message could not be sent because it contains language restricted by Àjọṣe Community Safety rules.";
      }
    } else if (rule.action === "mask") {
      hasMask = true;
      if (!primaryRule) {
        primaryRule = rule.phrase;
        primaryCategory = rule.category;
      }
      // Replace matched occurrences with asterisks
      sanitizedBody = sanitizedBody.replace(evasionRegex, (m) => "*".repeat(Math.min(m.length, 6)));
      const plainRegex = new RegExp(`(?<![a-z0-9])${escapeRegExp(rule.phrase)}(?![a-z0-9])`, "gi");
      sanitizedBody = sanitizedBody.replace(plainRegex, (m) => "*".repeat(Math.min(m.length, 6)));
    } else if (rule.action === "flag") {
      hasFlag = true;
      if (!primaryRule) {
        primaryRule = rule.phrase;
        primaryCategory = rule.category;
      }
    }
  }

  if (hasBlock) {
    return {
      decision: "block",
      sanitizedBody,
      matchedRule: primaryRule,
      matchedCategory: primaryCategory,
      userMessage: blockReason,
      allMatches,
    };
  }

  if (hasMask) {
    return {
      decision: "mask",
      sanitizedBody,
      matchedRule: primaryRule,
      matchedCategory: primaryCategory,
      userMessage: null,
      allMatches,
    };
  }

  if (hasFlag) {
    return {
      decision: "flag",
      sanitizedBody,
      matchedRule: primaryRule,
      matchedCategory: primaryCategory,
      userMessage: null,
      allMatches,
    };
  }

  return {
    decision: "allow",
    sanitizedBody,
    matchedRule: null,
    matchedCategory: null,
    userMessage: null,
    allMatches: [],
  };
}

export async function evaluateMessageModeration(
  rawBody: string
): Promise<ModerationEvaluationResult & { settings: ModerationSettings }> {
  const { rules, settings } = await getModerationConfig();
  const result = evaluateMessageWithConfig(rawBody, rules, settings);
  return { ...result, settings };
}

/**
 * Writes an audit entry to chat_moderation_logs (fails safely if migration not yet run).
 */
export async function logModerationEvent(entry: {
  groupId?: string | null;
  messageId?: string | null;
  actorId?: string | null;
  targetUserId?: string | null;
  action: string;
  matchedRule?: string | null;
  sampleText?: string | null;
  reason?: string | null;
}): Promise<void> {
  try {
    const adminClient = createAdminClient();
    await adminClient.from("chat_moderation_logs").insert({
      group_id: entry.groupId || null,
      message_id: entry.messageId || null,
      actor_id: entry.actorId || null,
      target_user_id: entry.targetUserId || null,
      action: entry.action,
      matched_rule: entry.matchedRule || null,
      sample_text: entry.sampleText ? entry.sampleText.slice(0, 240) : null,
      reason: entry.reason || null,
    });
  } catch (_) {}
}

/**
 * Auto-mutes repeat offenders who trigger >= threshold blocked messages in 24 hours.
 */
export async function maybeAutoMuteUser(
  userId: string,
  settings: ModerationSettings
): Promise<boolean> {
  if (!settings.auto_mute_after_violations || settings.auto_mute_after_violations <= 0) {
    return false;
  }

  try {
    const adminClient = createAdminClient();
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count } = await adminClient
      .from("chat_moderation_logs")
      .select("id", { count: "exact", head: true })
      .eq("target_user_id", userId)
      .eq("action", "auto_blocked")
      .gte("created_at", since);

    if ((count || 0) >= settings.auto_mute_after_violations) {
      const muteHours = Math.max(1, settings.auto_mute_hours || 24);
      const muteUntil = new Date(Date.now() + muteHours * 60 * 60 * 1000).toISOString();
      await adminClient
        .from("users")
        .update({
          chat_muted_until: muteUntil,
          chat_mute_reason: `Automatic ${muteHours}h chat mute after repeated community safety filter violations.`,
        })
        .eq("id", userId);

      await logModerationEvent({
        targetUserId: userId,
        action: "muted",
        reason: `Auto-muted for ${muteHours}h (${count} blocked messages in 24h).`,
      });

      await adminClient.from("notifications").insert({
        user_id: userId,
        title: "⚠️ Chat Temporarily Muted",
        message: `Your chat access has been paused for ${muteHours} hours due to repeated community safety rule violations.`,
        type: "warning",
      });
      return true;
    }
  } catch (_) {}

  return false;
}
