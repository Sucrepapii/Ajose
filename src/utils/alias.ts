/**
 * Platform-Wide Public Alias Governance & Privacy Utility
 *
 * Enforces that peer members across Àjọṣe ONLY see each other's public @alias
 * (never legal first_name, last_name, email, or phone), while legal names remain
 * restricted to KYC/BVN verification, Mono Open Banking, Circle Admins (for group
 * management/trustee verification), and Àjọṣe Super Admins.
 */

export const ALIAS_COOLDOWN_DAYS = 30;
export const ALIAS_MIN_LENGTH = 3;
export const ALIAS_MAX_LENGTH = 20;
export const ALIAS_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

const RESERVED_ALIASES = new Set([
  "admin",
  "administrator",
  "ajose",
  "ajoseapp",
  "ajose_admin",
  "support",
  "help",
  "staff",
  "moderator",
  "mod",
  "official",
  "system",
  "root",
  "superadmin",
  "compliance",
  "operations",
  "security",
  "escrow",
  "trustee",
  "organizer",
  "mono",
  "paylode",
  "flutterwave",
  "nibss",
  "cbn",
]);

const ADJECTIVES = [
  "Gold",
  "Emerald",
  "Royal",
  "Steady",
  "Wise",
  "Swift",
  "Crown",
  "Prime",
  "Noble",
  "Bright",
  "Kolo",
  "Eko",
  "Zuri",
  "Naira",
  "Trust",
];

const NOUNS = [
  "Saver",
  "Vault",
  "Circle",
  "Mint",
  "Star",
  "Owl",
  "Lion",
  "Pulse",
  "Crest",
  "Keeper",
  "Spark",
  "Chief",
  "Builder",
  "Pilot",
  "Titan",
];

/**
 * Strips leading '@' and surrounding whitespace from an alias input.
 */
export function cleanAliasInput(raw: string): string {
  return String(raw || "").trim().replace(/^@+/, "").trim();
}

/**
 * Lowercase normalized form used for case-insensitive uniqueness checks.
 */
export function normalizeAlias(raw: string): string {
  return cleanAliasInput(raw).toLowerCase();
}

/**
 * Formats an alias with the canonical '@' prefix for display.
 */
export function formatAliasTag(alias?: string | null, fallbackId?: string): string {
  const cleaned = cleanAliasInput(alias || "");
  if (cleaned) {
    return `@${cleaned}`;
  }
  const shortId = (fallbackId || "0000").replace(/-/g, "").substring(0, 4).toUpperCase();
  return `@Saver_${shortId}`;
}

/**
 * Single source of truth for peer-facing display names.
 * NEVER falls back to first_name, last_name, email, or phone.
 */
export function getPublicDisplayName(
  user?: { id?: string | null; nickname?: string | null } | null,
  fallbackLabel?: string
): string {
  const cleaned = cleanAliasInput(user?.nickname || "");
  if (cleaned) {
    return `@${cleaned}`;
  }
  if (fallbackLabel) {
    return fallbackLabel;
  }
  const shortId = (user?.id || "0000").replace(/-/g, "").substring(0, 4).toUpperCase();
  return `@Saver_${shortId}`;
}

/**
 * Generates a neutral, non-PII fallback alias (never uses the user's real name).
 */
export function generateNeutralAlias(seedId?: string): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const suffix = seedId
    ? seedId.replace(/-/g, "").substring(0, 3).toUpperCase()
    : String(Math.floor(100 + Math.random() * 900));
  return `${adj}${noun}_${suffix}`;
}

/**
 * Generates a deterministic temporary fallback alias when auto-provisioning accounts
 * without exposing legal names.
 */
export function generateTemporaryAlias(userId: string): string {
  const shortId = (userId || "").replace(/-/g, "").substring(0, 6).toUpperCase() || String(Math.floor(100000 + Math.random() * 900000));
  return `Saver_${shortId}`;
}

export interface AliasValidationResult {
  valid: boolean;
  cleaned: string;
  normalized: string;
  error?: string;
}

/**
 * Validates an alias for length, allowed characters, reserved words,
 * and ensures it does not expose the user's legal first or last name.
 */
export function validateAlias(
  rawAlias: string,
  legalIdentity?: { firstName?: string | null; lastName?: string | null }
): AliasValidationResult {
  const cleaned = cleanAliasInput(rawAlias);
  const normalized = cleaned.toLowerCase();

  if (!cleaned) {
    return {
      valid: false,
      cleaned,
      normalized,
      error: "Please choose a public alias (3–20 characters).",
    };
  }

  if (cleaned.length < ALIAS_MIN_LENGTH || cleaned.length > ALIAS_MAX_LENGTH) {
    return {
      valid: false,
      cleaned,
      normalized,
      error: `Alias must be between ${ALIAS_MIN_LENGTH} and ${ALIAS_MAX_LENGTH} characters.`,
    };
  }

  if (!ALIAS_REGEX.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      normalized,
      error: "Alias can only contain letters, numbers, and underscores (no spaces or symbols).",
    };
  }

  if (RESERVED_ALIASES.has(normalized)) {
    return {
      valid: false,
      cleaned,
      normalized,
      error: "That alias is reserved. Please pick a different one.",
    };
  }

  // Anti-Real-Name Guard: prevent users from exposing their legal first or last name
  const checkToken = (legalPart?: string | null) => {
    const cleanLegal = String(legalPart || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    // Only enforce when the legal name part is >= 3 characters to avoid blocking short initials
    if (cleanLegal.length >= 3 && normalized.includes(cleanLegal)) {
      return true;
    }
    return false;
  };

  if (
    checkToken(legalIdentity?.firstName) ||
    checkToken(legalIdentity?.lastName)
  ) {
    return {
      valid: false,
      cleaned,
      normalized,
      error:
        "For your privacy, your public alias cannot contain your real first or last name. Pick a fun handle instead!",
    };
  }

  return {
    valid: true,
    cleaned,
    normalized,
  };
}

/**
 * Checks whether the 30-day alias change cooldown is still active.
 */
export function getAliasCooldownStatus(aliasSetAt?: string | null): {
  canChange: boolean;
  daysRemaining: number;
  nextChangeDate: string | null;
} {
  if (!aliasSetAt) {
    return { canChange: true, daysRemaining: 0, nextChangeDate: null };
  }

  const lastSetMs = new Date(aliasSetAt).getTime();
  if (Number.isNaN(lastSetMs)) {
    return { canChange: true, daysRemaining: 0, nextChangeDate: null };
  }

  const cooldownMs = ALIAS_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  const unlockMs = lastSetMs + cooldownMs;
  const remainingMs = unlockMs - Date.now();

  if (remainingMs <= 0) {
    return { canChange: true, daysRemaining: 0, nextChangeDate: null };
  }

  return {
    canChange: false,
    daysRemaining: Math.ceil(remainingMs / (24 * 60 * 60 * 1000)),
    nextChangeDate: new Date(unlockMs).toISOString(),
  };
}

/**
 * Deterministic avatar color & initial token derived strictly from an alias.
 */
const AVATAR_PALETTES = [
  "bg-[#0B3022] text-[#D4A843]",
  "bg-emerald-900 text-amber-300",
  "bg-teal-900 text-amber-200",
  "bg-slate-800 text-[#D4A843]",
  "bg-amber-900 text-amber-100",
  "bg-stone-800 text-[#D4A843]",
];

export function getAliasAvatar(alias?: string | null): {
  initial: string;
  colorClass: string;
} {
  const cleaned = cleanAliasInput(alias || "S");
  let hash = 0;
  for (let i = 0; i < cleaned.length; i++) {
    hash = (hash * 31 + cleaned.charCodeAt(i)) | 0;
  }
  const palette = AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
  return {
    initial: (cleaned.charAt(0) || "S").toUpperCase(),
    colorClass: palette,
  };
}
