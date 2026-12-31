import assert from "node:assert/strict";
import {
  GAME_CARDS,
  STARTING_PEACE,
  STARTING_POT,
  STARTING_TRUST,
  TOTAL_MONTHS,
} from "../../data/ajoGameCards";
import {
  applyChoice,
  createRun,
  isGameOver,
  pickArchetype,
  score,
} from "../ajoGameEngine";

// 1. Deck integrity: 60 unique cards total, fixed month 1 & 12, deterministic seed
assert.equal(GAME_CARDS.length, 60, "Pool must have exactly 60 cards");
assert.equal(
  new Set(GAME_CARDS.map((c) => c.id)).size,
  60,
  "All 60 card IDs must be unique"
);
const runA = createRun(12345, "manual");
const runB = createRun(12345, "manual");
const runC = createRun(98765, "manual");
assert.equal(runA.deck.length, TOTAL_MONTHS, "Deck must have 12 cards");
assert.deepEqual(
  runA.deck.map((c) => `${c.id}:${c.character}:${c.setup}`),
  runB.deck.map((c) => `${c.id}:${c.character}:${c.setup}`),
  "Same seed must produce identical deck order and randomized names/amounts"
);
assert.notDeepEqual(
  runA.deck.map((c) => c.id),
  runC.deck.map((c) => c.id),
  "Different seeds should draw different card decks"
);
assert.equal(runA.deck[0].fixedMonth, 1, "Month 1 must be fixed Brother Tunde");
assert.equal(runA.deck[0].character, "Brother Tunde");
assert.equal(runA.deck[11].fixedMonth, 12, "Month 12 must be fixed Rival Circle");
assert.equal(runA.deck[11].character, "The rival circle");
assert.equal(runA.pot, STARTING_POT);
assert.equal(runA.peace, STARTING_PEACE);
assert.equal(runA.trust, STARTING_TRUST);

// Recent card avoidance prioritizes unseen cards
const recentIds = runA.deck.filter((c) => !c.fixedMonth).map((c) => c.id);
const runFresh = createRun(55555, "manual", GAME_CARDS, recentIds);
const overlapCount = runFresh.deck
  .filter((c) => !c.fixedMonth && recentIds.includes(c.id)).length;
assert.equal(overlapCount, 0, "With 60 cards, next fresh run must have zero repeats");

// 2. End conditions
assert.equal(isGameOver({ pot: 1000, peace: 10, trust: 10 }), false);
assert.equal(isGameOver({ pot: 0, peace: 10, trust: 10 }), true);
assert.equal(isGameOver({ pot: 1000, peace: 0, trust: 10 }), true);
assert.equal(isGameOver({ pot: 1000, peace: 10, trust: 0 }), true);

// 3. Deltas differ cleanly between manual and auto modes
const manualRun = createRun(99, "manual");
const autoRun = createRun(99, "auto");
const chidi = GAME_CARDS.find((c) => c.id === "chidi_blurry_screenshot");
assert.ok(chidi, "Chidi card must exist");
const manualRes = applyChoice(manualRun, chidi, "A");
const autoRes = applyChoice(autoRun, chidi, "A");
assert.equal(manualRes.outcome.pot, -100_000, "Manual Chidi A should cost ₦100k");
assert.equal(autoRes.outcome.pot, 0, "Auto Chidi A should protect pot");

// 4. Score math: months * 100 + trust * 5 + peace * 2
assert.equal(
  score({
    history: Array.from({ length: 12 }).map((_, i) => ({
      month: i + 1,
      cardId: `c${i}`,
      character: "X",
      choice: "B",
      style: "verify",
      outcome: { pot: 0, peace: 0, trust: 0, line: "" },
    })),
    status: "won",
    trust: 80,
    peace: 70,
  }),
  12 * 100 + 80 * 5 + 70 * 2
);

// 5. Archetype selection rules
const baseEntry = {
  month: 1,
  cardId: "x",
  character: "Tunde",
  choice: "A" as const,
  style: "neutral" as const,
  outcome: { pot: 0, peace: 0, trust: 0, line: "" },
};

assert.equal(
  pickArchetype(
    Array.from({ length: 12 }, () => baseEntry),
    { status: "won", trust: 85, peace: 70 }
  ).id,
  "chief_no_wahala"
);
assert.equal(
  pickArchetype(
    [
      { ...baseEntry, style: "cover_pocket" },
      { ...baseEntry, style: "cover_pocket" },
      ...Array.from({ length: 10 }, () => baseEntry),
    ],
    { status: "won", trust: 65, peace: 60 }
  ).id,
  "soft_heart_treasurer"
);
assert.equal(
  pickArchetype(
    Array.from({ length: 12 }, () => baseEntry),
    { status: "won", trust: 35, peace: 50 }
  ).id,
  "turn_one_survivor"
);
assert.equal(
  pickArchetype(
    [
      ...Array.from({ length: 4 }, () => ({ ...baseEntry, style: "verify" as const })),
      ...Array.from({ length: 8 }, () => baseEntry),
    ],
    { status: "won", trust: 70, peace: 60 }
  ).id,
  "receipt_inspector"
);
assert.equal(
  pickArchetype(
    [
      ...Array.from({ length: 4 }, () => ({ ...baseEntry, style: "diplomat" as const })),
      ...Array.from({ length: 8 }, () => baseEntry),
    ],
    { status: "won", trust: 70, peace: 60 }
  ).id,
  "voice_note_diplomat"
);
assert.equal(
  pickArchetype(
    Array.from({ length: 5 }, () => baseEntry),
    { status: "failed", trust: 40, peace: 20 }
  ).id,
  "chairman_late_excuses"
);

console.log("ALL ajoGameEngine unit tests passed!");
