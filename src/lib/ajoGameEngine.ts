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
}

const STORAGE_KEY = "ajose_no_wahala_v2";

/**
 * Deterministic mulberry32 PRNG so a ?seed= link can reproduce the exact same run.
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

/**
 * Builds a 12-card deck with a designed emotional pacing curve:
 * Month 1: fixed Brother Tunde
 * Month 2: warmup
 * Months 3-7: rising chaos (5 cards)
 * Months 8-10: crisis (3 cards)
 * Month 11: resolution
 * Month 12: fixed Rival Circle
 */
export function buildDeck(seed: number, pool: Card[] = GAME_CARDS): Card[] {
  const rng = createSeededRng(seed);
  const fixedStart = pool.find((c) => c.fixedMonth === 1)!;
  const fixedEnd = pool.find((c) => c.fixedMonth === 12)!;

  const warmups = shuffleWithSeed(
    pool.filter((c) => !c.fixedMonth && c.band === "warmup"),
    rng
  );
  const chaos = shuffleWithSeed(
    pool.filter((c) => !c.fixedMonth && c.band === "chaos"),
    rng
  );
  const crisis = shuffleWithSeed(
    pool.filter((c) => !c.fixedMonth && c.band === "crisis"),
    rng
  );
  const resolution = shuffleWithSeed(
    pool.filter((c) => !c.fixedMonth && c.band === "resolution"),
    rng
  );

  const selected: Card[] = [
    fixedStart,
    ...warmups.slice(0, 1),
    ...chaos.slice(0, 5),
    ...crisis.slice(0, 3),
    ...resolution.slice(0, 1),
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

  return selected.slice(0, TOTAL_MONTHS);
}

export function createRun(seed: number, mode: GameMode, pool: Card[] = GAME_CARDS): GameState {
  return {
    seed,
    mode,
    month: 1,
    pot: STARTING_POT,
    peace: STARTING_PEACE,
    trust: STARTING_TRUST,
    deck: buildDeck(seed, pool),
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

  // Clean fallback based on survival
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
    return { bestScore: 0, playedAuto: false, runsCompleted: 0 };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestScore: 0, playedAuto: false, runsCompleted: 0 };
    const parsed = JSON.parse(raw);
    return {
      bestScore: typeof parsed?.bestScore === "number" ? parsed.bestScore : 0,
      playedAuto: Boolean(parsed?.playedAuto),
      runsCompleted: typeof parsed?.runsCompleted === "number" ? parsed.runsCompleted : 0,
    };
  } catch {
    return { bestScore: 0, playedAuto: false, runsCompleted: 0 };
  }
}

export function saveBestStats(next: Partial<BestStats>): BestStats {
  const current = readBestStats();
  const merged: BestStats = {
    bestScore: Math.max(current.bestScore, next.bestScore ?? 0),
    playedAuto: current.playedAuto || Boolean(next.playedAuto),
    runsCompleted: next.runsCompleted ?? current.runsCompleted,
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
