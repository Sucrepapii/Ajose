import {
  ARCHETYPES,
  GAME_CARDS,
  MAX_POT,
  STARTING_PEACE,
  STARTING_POT,
  STARTING_TRUST,
  TOTAL_MONTHS,
  type Archetype,
  type Card,
  type ChoiceSide,
  type ChoiceStyle,
  type GameMode,
  type Outcome,
} from "@/data/ajoGameCards";

export interface HistoryEntry {
  month: number;
  cardId: string;
  character: string;
  choice: ChoiceSide;
  style: ChoiceStyle;
  outcome: Outcome;
}

export interface GameState {
  seed: number;
  mode: GameMode;
  month: number; // 1..12
  pot: number;
  peace: number;
  trust: number;
  deck: Card[];
  history: HistoryEntry[];
  status: "playing" | "won" | "failed";
  lastCharacter: string | null;
}

export interface BestStats {
  bestScore: number;
  playedAuto: boolean;
  runsCompleted: number;
  recentCardIds: string[];
}

const STORAGE_KEY = "ajose_no_wahala_v2";
const MAX_RECENT_CARDS = 30;

// Diverse, warm everyday Nigerian names shuffled per run seed
const NIGERIAN_NAME_POOL = [
  "Chidi", "Adaeze", "Damilola", "Emeka", "Bolu", "Kolawole", "Yusuf", "Uche",
  "Funmi", "Segun", "Seyi", "Obinna", "Zainab", "Dapo", "Hauwa", "Chuka",
  "Ronke", "Gbenga", "Nneka", "Femi", "Kelechi", "Musa", "Aisha", "Tobi",
  "Osas", "Binta", "Sadiq", "Efe", "Lola", "Ifeoma", "Yetunde", "Amaka",
  "Chisom", "Bello", "Halima", "Yakubu", "Sade", "Ugo", "Kemi", "Chinedu",
  "Ngozi", "Ibrahim", "Dayo", "Fatima", "Wale", "Chinwe", "Abubakar", "Toyin",
  "Onyeka", "Rukayat", "Taiwo", "Chika", "Jide", "Maimuna", "Ejiro", "Titi",
];

// Collective/role characters kept intact so grammar always reads naturally
const KEEP_CHARACTER_FIXED = new Set([
  "Brother Tunde",
  "The rival circle",
  "The group chat",
  "Office members",
  "Squad Treasurer",
  "Member #1",
  "Ibrahim & Ngozi",
  "Anonymous forward",
  "Anonymous member",
  "Two members",
  "Half the chat",
  "Group Auditor",
  "Turn #4 Member",
  "Group Panic",
  "The Whole Group",
  "Turn #11 Collector",
  "Your Gallery",
]);

/**
 * Deterministic mulberry32 PRNG so a ?seed= link reproduces the exact same run
 * (same cards, same shuffled names, same Naira side-amount variations).
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithSeed<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function replaceWholeName(text: string, oldName: string, newName: string): string {
  if (!oldName || oldName === newName) return text;
  const regex = new RegExp(`\\b${escapeRegExp(oldName)}\\b`, "g");
  return text.replace(regex, newName);
}

/**
 * Deterministically swaps non-fixed character names and safe side-amounts
 * while keeping fixed Month 1/12 iconic and keeping all math consistent.
 */
function personalizeCard(
  card: Card,
  newName: string | null,
  sideAmountVariant: number | null
): Card {
  let character = card.character;
  let initial = card.initial;
  let setup = card.setup;
  let A = card.A;
  let B = card.B;

  if (newName && !card.fixedMonth && !KEEP_CHARACTER_FIXED.has(card.character)) {
    const oldCharacter = card.character;
    const isMadam = oldCharacter.startsWith("Madam ");
    const isIya = oldCharacter.startsWith("Iya ");

    const oldCore = isMadam
      ? oldCharacter.replace(/^Madam\s+/, "")
      : isIya
      ? oldCharacter.replace(/^Iya\s+/, "")
      : oldCharacter;

    character = isMadam ? `Madam ${newName}` : isIya ? `Iya ${newName}` : newName;
    initial = (isMadam || isIya ? newName : character).charAt(0).toUpperCase();

    const applyName = (s: string) => replaceWholeName(s, oldCore, newName);
    setup = applyName(setup);
    A = {
      ...A,
      label: applyName(A.label),
      autoLabel: A.autoLabel ? applyName(A.autoLabel) : undefined,
      manual: { ...A.manual, line: applyName(A.manual.line) },
      auto: { ...A.auto, line: applyName(A.auto.line) },
    };
    B = {
      ...B,
      label: applyName(B.label),
      autoLabel: B.autoLabel ? applyName(B.autoLabel) : undefined,
      manual: { ...B.manual, line: applyName(B.manual.line) },
      auto: { ...B.auto, line: applyName(B.auto.line) },
    };
  }

  // Deterministic variation on "small gap" ₦50,000 manual penalties only
  // (keeps main ₦1,000,000 pot / ₦100,000 monthly seat figures strictly exact!)
  if (sideAmountVariant !== null && sideAmountVariant !== 50_000) {
    const formatted = `₦${sideAmountVariant.toLocaleString("en-NG")}`;
    const swapPot = (o: Outcome): Outcome =>
      o.pot === -50_000
        ? {
            ...o,
            pot: -sideAmountVariant,
            line: o.line.replace(/₦50,000/g, formatted),
          }
        : {
            ...o,
            line: o.line.replace(/₦50,000/g, formatted),
          };
    setup = setup.replace(/₦50,000/g, formatted);
    A = { ...A, manual: swapPot(A.manual), auto: swapPot(A.auto) };
    B = { ...B, manual: swapPot(B.manual), auto: swapPot(B.auto) };
  }

  return {
    ...card,
    character,
    initial,
    setup,
    A,
    B,
  };
}

/**
 * Picks cards preferring unseen cards first (when recentCardIds is provided),
 * so players see fresh scenarios across multiple back-to-back runs.
 */
function pickFreshBandCards(
  candidates: Card[],
  count: number,
  rng: () => number,
  recentSet: Set<string>
): Card[] {
  const unseen = shuffleWithSeed(
    candidates.filter((c) => !recentSet.has(c.id)),
    rng
  );
  const seen = shuffleWithSeed(
    candidates.filter((c) => recentSet.has(c.id)),
    rng
  );
  return [...unseen, ...seen].slice(0, count);
}

/**
 * Builds a 12-card deck from the 60-card pool with a designed pacing curve:
 * Month 1: fixed Brother Tunde
 * Month 2: 1 warmup card
 * Months 3-7: 5 rising chaos cards
 * Months 8-10: 3 crisis cards
 * Month 11: 1 resolution card
 * Month 12: fixed Rival Circle
 */
export function buildDeck(
  seed: number,
  pool: Card[] = GAME_CARDS,
  recentCardIds: string[] = []
): Card[] {
  const rng = createSeededRng(seed);
  const recentSet = new Set(recentCardIds);

  const fixedStart = pool.find((c) => c.fixedMonth === 1)!;
  const fixedEnd = pool.find((c) => c.fixedMonth === 12)!;

  const warmups = pickFreshBandCards(
    pool.filter((c) => !c.fixedMonth && c.band === "warmup"),
    1,
    rng,
    recentSet
  );
  const chaos = pickFreshBandCards(
    pool.filter((c) => !c.fixedMonth && c.band === "chaos"),
    5,
    rng,
    recentSet
  );
  const crisis = pickFreshBandCards(
    pool.filter((c) => !c.fixedMonth && c.band === "crisis"),
    3,
    rng,
    recentSet
  );
  const resolution = pickFreshBandCards(
    pool.filter((c) => !c.fixedMonth && c.band === "resolution"),
    1,
    rng,
    recentSet
  );

  const selected: Card[] = [
    fixedStart,
    ...warmups,
    ...chaos,
    ...crisis,
    ...resolution,
    fixedEnd,
  ];

  // Fallback fill if a custom test pool has fewer cards in one band
  if (selected.length < TOTAL_MONTHS) {
    const used = new Set(selected.map((c) => c.id));
    const remaining = shuffleWithSeed(
      pool.filter((c) => !used.has(c.id)),
      rng
    );
    while (selected.length < TOTAL_MONTHS && remaining.length > 0) {
      selected.splice(selected.length - 1, 0, remaining.shift()!);
    }
  }

  // Shuffle Nigerian names & small gap variants deterministically from the run seed
  const nameRng = createSeededRng(seed ^ 0x9e3779b9);
  const shuffledNames = shuffleWithSeed(NIGERIAN_NAME_POOL, nameRng);
  const gapOptions = [40_000, 50_000, 60_000, 75_000];
  let nameCursor = 0;

  return selected.slice(0, TOTAL_MONTHS).map((card) => {
    const canRename = !card.fixedMonth && !KEEP_CHARACTER_FIXED.has(card.character);
    const chosenName = canRename
      ? shuffledNames[nameCursor++ % shuffledNames.length]
      : null;
    const gapVariant = gapOptions[Math.floor(nameRng() * gapOptions.length)];
    return personalizeCard(card, chosenName, gapVariant);
  });
}

export function createRun(
  seed: number,
  mode: GameMode,
  pool: Card[] = GAME_CARDS,
  recentCardIds: string[] = []
): GameState {
  return {
    seed,
    mode,
    month: 1,
    pot: STARTING_POT,
    peace: STARTING_PEACE,
    trust: STARTING_TRUST,
    deck: buildDeck(seed, pool, recentCardIds),
    history: [],
    status: "playing",
    lastCharacter: null,
  };
}

export function isGameOver(state: Pick<GameState, "pot" | "peace" | "trust">): boolean {
  return state.pot <= 0 || state.peace <= 0 || state.trust <= 0;
}

export function applyChoice(
  state: GameState,
  card: Card,
  choice: ChoiceSide
): { nextState: GameState; outcome: Outcome } {
  const chosen = card[choice];
  const outcome = chosen[state.mode];

  const pot = Math.max(0, Math.min(MAX_POT, state.pot + outcome.pot));
  const peace = Math.max(0, Math.min(100, state.peace + outcome.peace));
  const trust = Math.max(0, Math.min(100, state.trust + outcome.trust));

  const historyEntry: HistoryEntry = {
    month: state.month,
    cardId: card.id,
    character: card.character,
    choice,
    style: chosen.style,
    outcome,
  };

  const history = [...state.history, historyEntry];
  const crashed = isGameOver({ pot, peace, trust });
  const finishedMonth12 = state.month >= TOTAL_MONTHS;

  const status: GameState["status"] = crashed
    ? "failed"
    : finishedMonth12
    ? "won"
    : "playing";

  const nextMonth = status === "playing" ? state.month + 1 : state.month;

  return {
    outcome,
    nextState: {
      ...state,
      month: nextMonth,
      pot,
      peace,
      trust,
      history,
      status,
      lastCharacter: card.character,
    },
  };
}

export function monthsSurvived(state: Pick<GameState, "history" | "status">): number {
  if (state.status === "won") return TOTAL_MONTHS;
  return state.history.length;
}

export function score(state: Pick<GameState, "history" | "status" | "trust" | "peace">): number {
  const months = monthsSurvived(state);
  return Math.max(0, Math.round(months * 100 + state.trust * 5 + state.peace * 2));
}

export function pickArchetype(
  history: HistoryEntry[],
  finalState?: Pick<GameState, "status" | "trust" | "peace">
): Archetype {
  const survived = finalState
    ? finalState.status === "won"
    : history.length >= TOTAL_MONTHS;
  const endTrust = finalState ? finalState.trust : STARTING_TRUST;
  const endPeace = finalState ? finalState.peace : STARTING_PEACE;

  const verifyCount = history.filter((h) => h.style === "verify").length;
  const diplomatCount = history.filter((h) => h.style === "diplomat").length;
  const coverPocketCount = history.filter((h) => h.style === "cover_pocket").length;

  // 1. Chairman of Late Excuses: game over before month 8, or peace hit 0
  if (!survived && (history.length < 8 || endPeace <= 0)) {
    return ARCHETYPES.chairman_late_excuses;
  }

  // 2. Chief No-Wahala: survived 12, trust 80 or more
  if (survived && endTrust >= 80) {
    return ARCHETYPES.chief_no_wahala;
  }

  // 3. The Soft-Heart Treasurer: survived, paid out of pocket 2+ times
  if (survived && coverPocketCount >= 2) {
    return ARCHETYPES.soft_heart_treasurer;
  }

  // 4. Turn #1 Survivor: survived, but only just (trust < 40 or peace < 30)
  if (survived && (endTrust < 40 || endPeace < 30)) {
    return ARCHETYPES.turn_one_survivor;
  }

  // 5. Receipt Inspector: chose verify first on 4+ cards
  if (verifyCount >= 4) {
    return ARCHETYPES.receipt_inspector;
  }

  // 6. Voice-Note Diplomat: chose beg-for-peace style on 4+ cards
  if (diplomatCount >= 4) {
    return ARCHETYPES.voice_note_diplomat;
  }

  return survived ? ARCHETYPES.voice_note_diplomat : ARCHETYPES.chairman_late_excuses;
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

export function readBestStats(): BestStats {
  if (typeof window === "undefined") {
    return { bestScore: 0, playedAuto: false, runsCompleted: 0, recentCardIds: [] };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestScore: 0, playedAuto: false, runsCompleted: 0, recentCardIds: [] };
    const parsed = JSON.parse(raw);
    return {
      bestScore: typeof parsed?.bestScore === "number" ? parsed.bestScore : 0,
      playedAuto: Boolean(parsed?.playedAuto),
      runsCompleted: typeof parsed?.runsCompleted === "number" ? parsed.runsCompleted : 0,
      recentCardIds: Array.isArray(parsed?.recentCardIds)
        ? parsed.recentCardIds.filter((id: unknown): id is string => typeof id === "string").slice(-MAX_RECENT_CARDS)
        : [],
    };
  } catch {
    return { bestScore: 0, playedAuto: false, runsCompleted: 0, recentCardIds: [] };
  }
}

export function saveBestStats(next: Partial<BestStats>): BestStats {
  const current = readBestStats();
  const mergedRecent = next.recentCardIds
    ? Array.from(new Set([...current.recentCardIds, ...next.recentCardIds])).slice(-MAX_RECENT_CARDS)
    : current.recentCardIds;
  const merged: BestStats = {
    bestScore: Math.max(current.bestScore, next.bestScore ?? 0),
    playedAuto: current.playedAuto || Boolean(next.playedAuto),
    runsCompleted: next.runsCompleted !== undefined ? current.runsCompleted + next.runsCompleted : current.runsCompleted,
    recentCardIds: mergedRecent,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignore storage quota/privacy failures
    }
  }
  return merged;
}
