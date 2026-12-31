"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  RotateCcw,
  Volume2,
  VolumeX,
  Trophy,
  Sparkles,
  Loader2,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import {
  TOTAL_MONTHS,
  type ChoiceSide,
  type GameMode,
  type Outcome,
} from "@/data/ajoGameCards";
import {
  applyChoice,
  createRun,
  monthsSurvived,
  pickArchetype,
  readBestStats,
  saveBestStats,
  score as computeScore,
  type GameState,
} from "@/lib/ajoGameEngine";
import { generateNeutralAlias } from "@/utils/alias";
import { trackEvent } from "@/components/Analytics";
import { Meters, type MeterDeltas } from "@/components/game/Meters";
import { CardStack } from "@/components/game/CardStack";
import { OutcomeBeat } from "@/components/game/OutcomeBeat";
import { ModeSwitch } from "@/components/game/ModeSwitch";
import { Confetti } from "@/components/game/Confetti";
import { ShareCard } from "@/components/game/ShareCard";
import { GameLeaderboard } from "@/components/game/GameLeaderboard";
import { useSound } from "@/components/game/useSound";

type StagePhase = "intro" | "playing" | "modeSwitch" | "result";

interface AjoGameProps {
  defaultAlias?: string | null;
  referralCode?: string | null;
}

function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000_000) || 42;
}

export function AjoGame({
  defaultAlias = null,
  referralCode = null,
}: AjoGameProps) {
  const reduced = useReducedMotion();
  const sound = useSound();

  const [phase, setPhase] = useState<StagePhase>("intro");
  const [gameState, setGameState] = useState<GameState>(() =>
    createRun(42, "manual")
  );
  const [activeBeat, setActiveBeat] = useState<{
    outcome: Outcome;
    nextState: GameState;
  } | null>(null);
  const [deltas, setDeltas] = useState<MeterDeltas | null>(null);
  const [playedAuto, setPlayedAuto] = useState(false);
  const [bestScore, setBestScore] = useState(0);
  const [recentCardIds, setRecentCardIds] = useState<string[]>([]);
  const [preservedRef, setPreservedRef] = useState<string | null>(null);

  // Weekly leaderboard state (collapsed gracefully below stage so game stays focused)
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [aliasInput, setAliasInput] = useState(
    defaultAlias || generateNeutralAlias()
  );
  const [savingScore, setSavingScore] = useState(false);
  const [savedRank, setSavedRank] = useState<number | null>(null);
  const [savedEntryId, setSavedEntryId] = useState<string | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const beatTimerRef = useRef<number | null>(null);
  const deltaIdRef = useRef(0);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const stats = readBestStats();
      setBestScore(stats.bestScore);
      setPlayedAuto(stats.playedAuto);
      setRecentCardIds(stats.recentCardIds);
      try {
        const params = new URLSearchParams(window.location.search);
        const ref = params.get("ref");
        if (ref) setPreservedRef(ref.trim());
        const seedParam = Number(params.get("seed"));
        if (Number.isFinite(seedParam) && seedParam > 0) {
          setGameState(createRun(seedParam, "manual"));
        }
      } catch {
        // Ignore URL parsing issues
      }
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    return () => {
      if (beatTimerRef.current) window.clearTimeout(beatTimerRef.current);
    };
  }, []);

  const clearBeatTimer = () => {
    if (beatTimerRef.current) {
      window.clearTimeout(beatTimerRef.current);
      beatTimerRef.current = null;
    }
  };

  const startRun = (mode: GameMode, reuseSeed?: number) => {
    clearBeatTimer();
    const seed = reuseSeed ?? randomSeed();
    // Pass recentCardIds only on fresh runs so Auto Mode replay keeps the exact same cards & names
    const nextRun = createRun(
      seed,
      mode,
      undefined,
      reuseSeed !== undefined ? [] : recentCardIds
    );
    setGameState(nextRun);
    if (reuseSeed === undefined) {
      const seenNow = nextRun.deck
        .filter((c) => !c.fixedMonth)
        .map((c) => c.id);
      const saved = saveBestStats({ recentCardIds: seenNow });
      setRecentCardIds(saved.recentCardIds);
    }
    setActiveBeat(null);
    setDeltas(null);
    setSavedRank(null);
    setSavedEntryId(null);
    setPhase("playing");
    if (mode === "auto") {
      setPlayedAuto(true);
      saveBestStats({ playedAuto: true });
    }
    sound.play("flip");
    trackEvent("game_started", { mode });
  };

  const toggleModeLive = (nextMode: GameMode) => {
    if (nextMode === gameState.mode) return;
    trackEvent("game_mode_toggled", { mode: nextMode });
    if (phase === "playing") {
      startRun(nextMode, gameState.seed);
    } else {
      setGameState((prev) => ({ ...prev, mode: nextMode }));
    }
  };

  const commitNextState = useCallback(
    (nextState: GameState) => {
      clearBeatTimer();
      setActiveBeat(null);
      setGameState(nextState);

      if (nextState.status === "won" || nextState.status === "failed") {
        const finalPts = computeScore(nextState);
        const endArchetype = pickArchetype(nextState.history, nextState);
        const saved = saveBestStats({
          bestScore: finalPts,
          playedAuto: nextState.mode === "auto",
          runsCompleted: 1,
        });
        setBestScore(saved.bestScore);
        if (nextState.mode === "auto") setPlayedAuto(true);

        trackEvent("game_completed", {
          result: nextState.status,
          month_reached: monthsSurvived(nextState),
          archetype: endArchetype.id,
          mode: nextState.mode,
        });

        if (nextState.status === "won") {
          sound.play("chord");
        } else {
          sound.play("thud");
        }

        // Key moment: after manual run, offer the full-screen mode switch interlude
        if (nextState.mode === "manual") {
          setPhase("modeSwitch");
        } else {
          setPhase("result");
        }
      } else {
        sound.play("flip");
      }
    },
    [sound]
  );

  const handleChoose = useCallback(
    (side: ChoiceSide) => {
      if (phase !== "playing" || activeBeat) return;
      const currentCard = gameState.deck[gameState.month - 1];
      if (!currentCard) return;

      const { nextState, outcome } = applyChoice(gameState, currentCard, side);
      sound.vibrate();

      const bad = outcome.pot < 0 || outcome.peace < -6 || outcome.trust < -4;
      sound.play(bad ? "thud" : "coin");

      deltaIdRef.current += 1;
      setDeltas({
        id: deltaIdRef.current,
        pot: outcome.pot,
        peace: outcome.peace,
        trust: outcome.trust,
      });

      // Immediately reflect meter values so digits roll cleanly during the 600ms beat
      setGameState((prev) => ({
        ...prev,
        pot: nextState.pot,
        peace: nextState.peace,
        trust: nextState.trust,
      }));

      setActiveBeat({ outcome, nextState });

      trackEvent("game_card_answered", {
        month: gameState.month,
        choice: side,
        mode: gameState.mode,
      });

      // Keep the outcome beat visible until the player taps or presses Enter/Space to advance.
    },
    [phase, activeBeat, gameState, sound]
  );

  const activeCard = gameState.deck[gameState.month - 1];
  const finalScore = computeScore(gameState);
  const reachedMonths = monthsSurvived(gameState);
  const archetype = pickArchetype(gameState.history, gameState);
  const isAuto = gameState.mode === "auto";
  const failed = gameState.status === "failed";

  const signupHref =
    referralCode || preservedRef
      ? `/signup?ref=${encodeURIComponent(referralCode || preservedRef || "")}`
      : "/signup";

  const handleSaveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingScore || savedEntryId) return;
    setSavingScore(true);
    try {
      const res = await fetch("/api/game/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alias: aliasInput,
          mode: gameState.mode,
          monthReached: reachedMonths,
          potBalance: gameState.pot,
          peaceScore: gameState.peace,
          trustScore: gameState.trust,
          survived: gameState.status === "won",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not post your score.");
        return;
      }
      setSavedRank(json.rank || null);
      setSavedEntryId(json.entry?.id || null);
      setRefreshSignal((prev) => prev + 1);
      setShowLeaderboard(true);
      toast.success(
        json.rank ? `Ranked #${json.rank} this week.` : "Score posted."
      );
    } catch {
      toast.error("Could not reach the leaderboard.");
    } finally {
      setSavingScore(false);
    }
  };

  return (
    <div
      className={`min-h-[calc(100vh-80px)] w-full bg-[#0B3022] text-[#F3EEE3] relative transition-all ${
        isAuto ? "ring-inset ring-2 ring-[#D4A843]/55" : ""
      }`}
      style={{
        backgroundImage:
          "radial-gradient(circle at 50% 0%, #124A35 0%, #0B3022 46%, #07241A 100%)",
      }}
    >
      <Confetti active={phase === "result" && gameState.status === "won"} />

      {/* Centered 420px Mobile-First Studio Column */}
      <div
        className={`w-full max-w-[420px] mx-auto px-4 pt-5 pb-12 sm:pt-7 sm:pb-16 transition-[filter] duration-500 ${
          phase === "result" && failed ? "saturate-[0.72]" : ""
        }`}
      >
        {/* Persistent Top Utility Bar */}
        <div className="flex items-center justify-between gap-2 mb-5">
          <div className="inline-flex items-center p-1 rounded-full bg-[#07241A]/80 border border-[#D4A843]/25">
            <button
              type="button"
              onClick={() => toggleModeLive("manual")}
              className={`min-h-[30px] px-3 rounded-full text-[11px] font-mono font-bold transition cursor-pointer ${
                !isAuto
                  ? "bg-[#F3EEE3] text-[#07241A]"
                  : "text-[#F3EEE3]/65 hover:text-[#F3EEE3]"
              }`}
            >
              WhatsApp
            </button>
            <button
              type="button"
              onClick={() => toggleModeLive("auto")}
              className={`min-h-[30px] px-3 rounded-full text-[11px] font-mono font-bold transition cursor-pointer ${
                isAuto
                  ? "bg-[#D4A843] text-[#07241A]"
                  : "text-[#F3EEE3]/65 hover:text-[#F3EEE3]"
              }`}
            >
              Auto
            </button>
          </div>

          <button
            type="button"
            onClick={sound.toggle}
            aria-label={sound.enabled ? "Turn sound off" : "Turn sound on"}
            className="min-h-[36px] min-w-[36px] px-2.5 rounded-full bg-[#07241A]/80 border border-[#D4A843]/25 text-[#F3EEE3]/80 hover:border-[#D4A843] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {sound.enabled ? (
              <Volume2 className="w-4 h-4 text-[#D4A843]" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
            <span className="text-[10px] font-mono uppercase hidden sm:inline">
              {sound.enabled ? "On" : "Off"}
            </span>
          </button>
        </div>

        <AnimatePresence mode="wait">
          {/* ================= INTRO ================= */}
          {phase === "intro" && (
            <motion.section
              key="intro"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.28 }}
              className="rounded-[28px] bg-[#F3EEE3] text-[#0B3022] p-2.5 shadow-[0_28px_70px_rgba(7,36,26,0.65)] border border-[#D4A843]/45"
            >
              <div className="rounded-[20px] border border-[#D4A843]/45 p-6 sm:p-7 text-center">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B3022] text-[#D4A843] text-[10px] font-mono font-bold uppercase tracking-[0.14em] mb-5">
                  <Sparkles className="w-3 h-3" />
                  <span>No Wahala</span>
                </span>

                <h1 className="font-editorial text-[42px] sm:text-[46px] leading-[1.04] tracking-[-0.01em] text-[#0B3022] mb-3">
                  Run the{" "}
                  <span className="italic underline decoration-[#D4A843] decoration-2 underline-offset-4">
                    Circle.
                  </span>
                </h1>

                <p className="text-[16px] leading-relaxed text-[#0B3022]/75 mb-6">
                  10 people. ₦100,000 each. A ₦1,000,000 pot. Survive 12 months of Naira Ajo without the group chat exploding.
                </p>

                <div className="grid grid-cols-3 gap-2 mb-7">
                  <div className="rounded-2xl bg-[#E8E1CF] py-3 px-2">
                    <div className="text-[10px] font-mono uppercase text-[#0B3022]/55">
                      Pot
                    </div>
                    <div className="font-bold text-sm text-[#0B3022] mt-0.5">
                      ₦1M
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#E8E1CF] py-3 px-2">
                    <div className="text-[10px] font-mono uppercase text-[#0B3022]/55">
                      Peace
                    </div>
                    <div className="font-bold text-sm text-[#0B3022] mt-0.5">
                      70%
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#E8E1CF] py-3 px-2">
                    <div className="text-[10px] font-mono uppercase text-[#0B3022]/55">
                      Trust
                    </div>
                    <div className="font-bold text-sm text-[#0B3022] mt-0.5">
                      60/100
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => startRun(gameState.mode)}
                  className="w-full min-h-[56px] rounded-full bg-[#0B3022] hover:bg-[#124A35] text-[#D4A843] font-bold text-[15px] transition flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_24px_rgba(11,48,34,0.28)]"
                >
                  <span>
                    Start {isAuto ? "Auto Mode" : "WhatsApp Ajo"}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                {bestScore > 0 && (
                  <p className="text-[11px] font-mono text-[#0B3022]/55 mt-4">
                    Best score on this device: {bestScore.toLocaleString("en-NG")}
                  </p>
                )}

                <p className="text-[11px] text-[#0B3022]/50 mt-5 leading-snug">
                  Free simulation. Not a real Ajo.
                </p>
              </div>
            </motion.section>
          )}

          {/* ================= PLAYING ================= */}
          {phase === "playing" && activeCard && (
            <motion.section
              key="playing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-4"
            >
              {/* 12 Gold Beads Progress Row */}
              <div className="text-center">
                <div
                  className="flex items-center justify-center gap-1.5 mb-2"
                  aria-label={`Month ${gameState.month} of ${TOTAL_MONTHS}`}
                >
                  {Array.from({ length: TOTAL_MONTHS }).map((_, idx) => {
                    const filled = idx < gameState.month;
                    const current = idx === gameState.month - 1;
                    return (
                      <motion.span
                        key={idx}
                        animate={{
                          scale: current && !reduced ? 1.28 : 1,
                        }}
                        transition={{ duration: 0.35 }}
                        className={`rounded-full transition-colors duration-300 ${
                          current
                            ? "w-2.5 h-2.5 bg-[#D4A843] shadow-[0_0_10px_rgba(212,168,67,0.75)]"
                            : filled
                            ? "w-2 h-2 bg-[#D4A843]"
                            : "w-2 h-2 bg-[#F3EEE3]/20"
                        }`}
                      />
                    );
                  })}
                </div>
                <motion.div
                  key={`month-label-${gameState.month}`}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: -5 }}
                  animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                  className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#F3EEE3]/70"
                >
                  Month {gameState.month} of {TOTAL_MONTHS}
                  {isAuto ? " • Auto Mode" : ""}
                </motion.div>
              </div>

              {/* Single Rounded Forest-700 Meters Pill */}
              <Meters
                pot={gameState.pot}
                peace={gameState.peace}
                trust={gameState.trust}
                deltas={deltas}
              />

              {/* Active Card OR 600ms Outcome Beat */}
              <AnimatePresence mode="wait">
                {activeBeat ? (
                  <OutcomeBeat
                    key={`beat-${gameState.month}`}
                    outcome={activeBeat.outcome}
                    mode={gameState.mode}
                    isEnd={
                      activeBeat.nextState.status === "won" ||
                      activeBeat.nextState.status === "failed"
                    }
                    nextMonth={activeBeat.nextState.month}
                    onSkip={() => commitNextState(activeBeat.nextState)}
                  />
                ) : (
                  <CardStack
                    key={`card-${gameState.mode}-${activeCard.id}`}
                    card={activeCard}
                    mode={gameState.mode}
                    onChoose={handleChoose}
                  />
                )}
              </AnimatePresence>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => setPhase("intro")}
                  className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#F3EEE3]/45 hover:text-[#D4A843] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset run</span>
                </button>
              </div>
            </motion.section>
          )}

          {/* ================= RESULT ================= */}
          {phase === "result" && (
            <motion.section
              key="result"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-5"
            >
              {/* Cream Result Ticket */}
              <div className="rounded-[28px] bg-[#F3EEE3] text-[#0B3022] p-2.5 shadow-[0_28px_70px_rgba(7,36,26,0.6)] border border-[#D4A843]/50">
                <div className="rounded-[20px] border border-[#D4A843]/45 p-6 text-center">
                  <span
                    className={`inline-block px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-[0.14em] mb-4 ${
                      failed
                        ? "bg-[#C8553D]/15 text-[#9B3B28]"
                        : "bg-[#0B3022] text-[#D4A843]"
                    }`}
                  >
                    {failed
                      ? `Ended in Month ${reachedMonths}`
                      : "Survived all 12 months"}
                  </span>

                  <h2 className="font-editorial text-[38px] leading-[1.06] text-[#0B3022] mb-2">
                    {archetype.title}
                  </h2>

                  <p className="text-[15px] leading-relaxed text-[#0B3022]/72 mb-5">
                    {archetype.tagline}
                  </p>

                  {failed && (
                    <p className="text-[12px] font-mono text-[#9B3B28] mb-4">
                      {gameState.peace <= 0
                        ? "Group peace left the chat."
                        : gameState.pot <= 0
                        ? "The pot went on holiday."
                        : "Trust hit zero. Nobody sent a kobo."}
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2 pt-4 border-t border-dashed border-[#0B3022]/15">
                    <div className="rounded-2xl bg-[#E8E1CF] py-3 px-2">
                      <div className="text-[10px] font-mono uppercase text-[#0B3022]/55">
                        Month
                      </div>
                      <div className="font-bold text-lg text-[#0B3022] tabular-nums">
                        {reachedMonths}/12
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#E8E1CF] py-3 px-2">
                      <div className="text-[10px] font-mono uppercase text-[#0B3022]/55">
                        Trust
                      </div>
                      <div className="font-bold text-lg text-[#0B3022] tabular-nums">
                        {gameState.trust}/100
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#E8E1CF] py-3 px-2">
                      <div className="text-[10px] font-mono uppercase text-[#0B3022]/55">
                        Score
                      </div>
                      <div className="font-bold text-lg text-[#0B3022] tabular-nums">
                        {finalScore.toLocaleString("en-NG")}
                      </div>
                    </div>
                  </div>

                  <p className="font-editorial italic text-[19px] text-[#0B3022] mt-5">
                    Turn by turn, no wahala.
                  </p>
                </div>
              </div>

              {/* Dual-Size Share Actions */}
              <ShareCard
                archetype={archetype}
                mode={gameState.mode}
                score={finalScore}
                monthReached={reachedMonths}
                trust={gameState.trust}
                survived={gameState.status === "won"}
                lastCharacter={gameState.lastCharacter}
                referralCode={referralCode}
                preservedRef={preservedRef}
              />

              {/* Replay / Try Auto Mode */}
              <div className="grid grid-cols-1 gap-2.5">
                {!playedAuto && (
                  <button
                    type="button"
                    onClick={() => startRun("auto", gameState.seed)}
                    className="w-full min-h-[48px] rounded-full border border-[#D4A843]/55 text-[#D4A843] hover:bg-[#D4A843]/10 font-bold text-sm transition cursor-pointer"
                  >
                    Try Àjọṣe Auto Mode
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => startRun(gameState.mode)}
                  className="w-full min-h-[46px] rounded-full border border-[#F3EEE3]/20 text-[#F3EEE3]/85 hover:bg-[#124A35] font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Play again</span>
                </button>
              </div>

              {/* Optional Weekly Leaderboard Submit */}
              <form
                onSubmit={handleSaveScore}
                className="rounded-2xl bg-[#124A35]/70 border border-[#D4A843]/25 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold uppercase tracking-[0.12em] text-[#D4A843] flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5" />
                    Weekly Board
                  </span>
                  {savedRank && (
                    <span className="text-[11px] font-mono font-bold text-[#F3EEE3]">
                      Rank #{savedRank}
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aliasInput}
                    onChange={(e) => setAliasInput(e.target.value)}
                    disabled={Boolean(savedEntryId)}
                    maxLength={20}
                    placeholder="Nickname"
                    aria-label="Leaderboard nickname"
                    className="flex-1 min-w-0 min-h-[44px] rounded-full bg-[#07241A] border border-[#D4A843]/25 px-4 text-sm text-[#F3EEE3] placeholder-[#F3EEE3]/35 focus:outline-none focus:ring-2 focus:ring-[#D4A843]"
                  />
                  <button
                    type="submit"
                    disabled={savingScore || Boolean(savedEntryId)}
                    className="min-h-[44px] px-5 rounded-full bg-[#D4A843] text-[#07241A] font-bold text-xs cursor-pointer disabled:opacity-60 whitespace-nowrap inline-flex items-center gap-1.5"
                  >
                    {savingScore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{savedEntryId ? "Saved" : "Post"}</span>
                  </button>
                </div>
              </form>

              {/* Secondary Pilot CTA */}
              <div className="text-center pt-2 space-y-2">
                <Link
                  href={signupHref}
                  onClick={() =>
                    trackEvent("game_cta_signup", {
                      mode: gameState.mode,
                      result: gameState.status,
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#D4A843] hover:text-[#f0cd7a] underline underline-offset-4"
                >
                  <span>Join the pilot at ajose.ng</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <p className="text-[11px] text-[#F3EEE3]/50 leading-snug">
                  Free simulation. Not a real Ajo.
                </p>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Discreet Weekly Leaderboard Drawer */}
        <div className="mt-8">
          <button
            type="button"
            onClick={() => setShowLeaderboard((prev) => !prev)}
            className="w-full min-h-[44px] rounded-full bg-[#07241A]/70 border border-[#D4A843]/20 hover:border-[#D4A843]/45 text-xs font-mono font-bold uppercase tracking-[0.12em] text-[#F3EEE3]/75 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 text-[#D4A843]" />
            <span>{showLeaderboard ? "Hide Weekly Leaderboard" : "Weekly Leaderboard"}</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${
                showLeaderboard ? "rotate-180" : ""
              }`}
            />
          </button>

          <AnimatePresence>
            {showLeaderboard && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden mt-4"
              >
                <GameLeaderboard
                  initialMode={gameState.mode}
                  refreshSignal={refreshSignal}
                  highlightEntryId={savedEntryId}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Quiet About-the-game line */}
        <p className="text-center text-[11px] text-[#F3EEE3]/40 mt-7 leading-relaxed">
          Àjọṣe means &ldquo;let&apos;s do it together&rdquo; in Yoruba.
        </p>
      </div>

      {/* Full-Screen Mode Switch Interlude */}
      <AnimatePresence>
        {phase === "modeSwitch" && (
          <ModeSwitch
            monthReached={reachedMonths}
            lastCharacter={gameState.lastCharacter}
            failed={failed}
            onReplayAuto={() => startRun("auto", gameState.seed)}
            onViewResult={() => setPhase("result")}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
