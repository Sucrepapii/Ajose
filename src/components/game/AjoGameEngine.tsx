"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  RotateCcw,
  ShieldCheck,
  MessageSquareWarning,
  Volume2,
  VolumeX,
  Trophy,
  Sparkles,
  Landmark,
  HeartHandshake,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import {
  GAME_SCENARIOS,
  MAX_POT,
  STARTING_PEACE,
  STARTING_POT,
  STARTING_TRUST,
  TOTAL_MONTHS,
  computeGameScore,
  pickArchetype,
  type GameChoice,
  type GameMode,
} from "@/data/ajoGameCards";
import { generateNeutralAlias } from "@/utils/alias";
import { trackEvent } from "@/components/Analytics";
import { GameShareCard } from "@/components/game/GameShareCard";
import { GameLeaderboard } from "@/components/game/GameLeaderboard";

interface AjoGameEngineProps {
  defaultAlias?: string | null;
  referralCode?: string | null;
}

type Phase = "intro" | "playing" | "result";

interface DeltaFlash {
  potDelta: number;
  peaceDelta: number;
  trustDelta: number;
  outcome: string;
  ajoseNote?: string;
}

export function AjoGameEngine({
  defaultAlias = null,
  referralCode = null,
}: AjoGameEngineProps) {
  const [phase, setPhase] = useState<Phase>("intro");
  const [mode, setMode] = useState<GameMode>("manual");
  const [monthIndex, setMonthIndex] = useState(0); // 0..11
  const [pot, setPot] = useState(STARTING_POT);
  const [peace, setPeace] = useState(STARTING_PEACE);
  const [trust, setTrust] = useState(STARTING_TRUST);
  const [survived, setSurvived] = useState(false);
  const [monthReached, setMonthReached] = useState(1);
  const [outcome, setOutcome] = useState<DeltaFlash | null>(null);
  const [soundOn, setSoundOn] = useState(true);

  // Leaderboard submission state
  const [aliasInput, setAliasInput] = useState(
    defaultAlias || generateNeutralAlias()
  );
  const [savingScore, setSavingScore] = useState(false);
  const [savedRank, setSavedRank] = useState<number | null>(null);
  const [savedEntryId, setSavedEntryId] = useState<string | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);

  const playTone = (type: "good" | "bad" | "win" | "fail") => {
    if (!soundOn || typeof window === "undefined") return;
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtor();
      }
      const ctx = audioCtxRef.current;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === "good") {
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.12);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.18);
      } else if (type === "bad") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.18);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.22);
      } else if (type === "win") {
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.1);
        osc.frequency.setValueAtTime(783.99, now + 0.2);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now);
        osc.stop(now + 0.45);
      } else {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.35);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        osc.start(now);
        osc.stop(now + 0.4);
      }
    } catch {
      // Audio is optional enhancement only
    }
  };

  const startGame = (selectedMode: GameMode) => {
    setMode(selectedMode);
    setMonthIndex(0);
    setPot(STARTING_POT);
    setPeace(STARTING_PEACE);
    setTrust(STARTING_TRUST);
    setSurvived(false);
    setMonthReached(1);
    setOutcome(null);
    setSavedRank(null);
    setSavedEntryId(null);
    setPhase("playing");
    trackEvent("game_started", { mode: selectedMode });
  };

  const currentScenario = GAME_SCENARIOS[monthIndex];
  const currentChoices = currentScenario ? currentScenario[mode] : null;

  const choose = (choice: GameChoice) => {
    if (outcome) return;

    const nextPot = Math.max(0, Math.min(MAX_POT, pot + choice.potDelta));
    const nextPeace = Math.max(0, Math.min(100, peace + choice.peaceDelta));
    const nextTrust = Math.max(300, Math.min(1000, trust + choice.trustDelta));

    setPot(nextPot);
    setPeace(nextPeace);
    setTrust(nextTrust);
    setMonthReached(monthIndex + 1);
    setOutcome({
      potDelta: choice.potDelta,
      peaceDelta: choice.peaceDelta,
      trustDelta: choice.trustDelta,
      outcome: choice.outcome,
      ajoseNote: choice.ajoseNote,
    });

    const netPositive =
      choice.potDelta >= 0 && choice.peaceDelta >= -4 && choice.trustDelta >= 0;
    playTone(netPositive ? "good" : "bad");
  };

  const advance = () => {
    const failed = pot <= 0 || peace <= 0;
    const isFinal = monthIndex >= TOTAL_MONTHS - 1;

    if (failed) {
      setSurvived(false);
      setPhase("result");
      playTone("fail");
      trackEvent("game_completed", {
        mode,
        survived: false,
        monthReached: monthIndex + 1,
      });
      return;
    }

    if (isFinal) {
      setSurvived(true);
      setPhase("result");
      playTone("win");
      trackEvent("game_completed", {
        mode,
        survived: true,
        monthReached: TOTAL_MONTHS,
      });
      return;
    }

    setOutcome(null);
    setMonthIndex((prev) => prev + 1);
  };

  const finalScore = computeGameScore({
    survived,
    monthReached,
    potBalance: pot,
    peaceScore: peace,
    trustScore: trust,
    mode,
  });

  const archetype = pickArchetype({
    survived,
    monthReached,
    potBalance: pot,
    peaceScore: peace,
    trustScore: trust,
    mode,
  });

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
          mode,
          monthReached,
          potBalance: pot,
          peaceScore: peace,
          trustScore: trust,
          survived,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not save your score.");
        return;
      }
      setSavedRank(json.rank || null);
      setSavedEntryId(json.entry?.id || null);
      setRefreshSignal((prev) => prev + 1);
      toast.success(
        json.rank
          ? `Saved! You're #${json.rank} on this week's leaderboard.`
          : "Score saved to the weekly leaderboard!"
      );
      trackEvent("game_score_submitted", { mode, score: finalScore, rank: json.rank });
    } catch {
      toast.error("Network error while saving score.");
    } finally {
      setSavingScore(false);
    }
  };

  const formatDelta = (value: number, suffix = "") => {
    if (value === 0) return `0${suffix}`;
    return value > 0 ? `+${value}${suffix}` : `${value}${suffix}`;
  };

  const formatPotDelta = (value: number) => {
    if (value === 0) return "₦0";
    const abs = Math.abs(value).toLocaleString("en-NG");
    return value > 0 ? `+₦${abs}` : `-₦${abs}`;
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-10">
      {/* Top Sound & Mode Strip */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0B3022] text-[#D4A843] text-[11px] font-mono font-bold uppercase tracking-[0.14em]">
          <Sparkles className="w-3.5 h-3.5" />
          <span>No Wahala: Run the Circle</span>
        </div>

        <button
          type="button"
          onClick={() => setSoundOn((prev) => !prev)}
          aria-label={soundOn ? "Mute game sounds" : "Enable game sounds"}
          className="min-h-[40px] px-3.5 py-2 rounded-full bg-white border border-[#0B3022]/15 text-xs font-semibold text-[#0B3022] inline-flex items-center gap-1.5 cursor-pointer hover:border-[#D4A843]"
        >
          {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          <span className="hidden sm:inline">{soundOn ? "Sound On" : "Muted"}</span>
        </button>
      </div>

      <AnimatePresence mode="wait">
        {/* ================= INTRO PHASE ================= */}
        {phase === "intro" && (
          <motion.div
            key="intro"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-[#0B3022] text-[#F3EEE3] rounded-3xl p-6 sm:p-10 md:p-12 border border-[#D4A843]/25 shadow-[0_24px_60px_rgba(11,48,34,0.18)]"
          >
            <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.08] mb-4">
              Can you survive 12 months of{" "}
              <span className="font-editorial italic font-normal text-[#D4A843]">
                Nigerian Ajo?
              </span>
            </h1>
            <p className="text-sm sm:text-base text-[#F3EEE3]/75 max-w-2xl leading-relaxed mb-8">
              You are running a 10-person <strong>₦1,000,000 Naira circle</strong>. Handle fake alerts, Turn #1 requests, Detty December, and WhatsApp drama. Free to play, no signup needed.
            </p>

            {/* Choose Mode */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
              <button
                type="button"
                onClick={() => setMode("manual")}
                className={`text-left p-5 rounded-2xl border-2 transition cursor-pointer ${
                  mode === "manual"
                    ? "bg-[#F3EEE3]/[0.1] border-[#D4A843]"
                    : "bg-[#F3EEE3]/[0.04] border-white/15 hover:border-white/35"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center gap-2 font-bold text-base text-[#F3EEE3]">
                    <MessageSquareWarning className="w-5 h-5 text-amber-400" />
                    Old-School WhatsApp Ajo
                  </span>
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                    Hard
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#F3EEE3]/70 leading-relaxed">
                  Manual transfers, blurry screenshots, awkward reminders, and maximum group-chat chaos. Bonus points if you survive!
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode("auto")}
                className={`text-left p-5 rounded-2xl border-2 transition cursor-pointer ${
                  mode === "auto"
                    ? "bg-[#F3EEE3]/[0.1] border-[#D4A843]"
                    : "bg-[#F3EEE3]/[0.04] border-white/15 hover:border-white/35"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center gap-2 font-bold text-base text-[#F3EEE3]">
                    <ShieldCheck className="w-5 h-5 text-emerald-400" />
                    Àjọṣe Auto Mode
                  </span>
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                    Calm
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#F3EEE3]/70 leading-relaxed">
                  Play the same 12 months with BVN verification, automated Naira debits, locked turns, and a live shared ledger.
                </p>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <button
                type="button"
                onClick={() => startGame(mode)}
                className="w-full sm:w-auto min-h-[54px] px-8 py-3.5 rounded-full bg-[#D4A843] hover:bg-[#e0b654] text-[#0B3022] font-bold text-base transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shadow-[0_10px_28px_rgba(212,168,67,0.28)]"
              >
                <span>
                  Start {mode === "manual" ? "WhatsApp Chaos" : "Àjọṣe Auto"}
                </span>
                <ArrowRight className="w-5 h-5 shrink-0" />
              </button>

              <a
                href="#leaderboard"
                className="w-full sm:w-auto min-h-[54px] px-6 py-3.5 rounded-full border border-white/20 hover:bg-white/10 text-[#F3EEE3] font-semibold text-sm transition flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Trophy className="w-4 h-4 text-[#D4A843]" />
                <span>View Weekly Leaderboard</span>
              </a>
            </div>
          </motion.div>
        )}

        {/* ================= PLAYING PHASE ================= */}
        {phase === "playing" && currentScenario && currentChoices && (
          <motion.div
            key="playing"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="space-y-5"
          >
            {/* 3 Live Meters */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
              <div className="bg-white rounded-2xl border border-[#0B3022]/10 p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-mono font-bold uppercase text-[#0B3022]/60 mb-1">
                  <Landmark className="w-3.5 h-3.5 text-[#D4A843] shrink-0" />
                  <span className="truncate">Pot</span>
                </div>
                <div
                  className={`font-black text-sm sm:text-xl tabular-nums ${
                    pot <= 300_000 ? "text-rose-600" : "text-[#0B3022]"
                  }`}
                >
                  ₦{Math.round(pot / 1000)}k
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#F3EEE3] mt-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      pot <= 300_000 ? "bg-rose-500" : "bg-[#0B3022]"
                    }`}
                    style={{ width: `${Math.min(100, (pot / STARTING_POT) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#0B3022]/10 p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-mono font-bold uppercase text-[#0B3022]/60 mb-1">
                  <HeartHandshake className="w-3.5 h-3.5 text-[#D4A843] shrink-0" />
                  <span className="truncate">Peace</span>
                </div>
                <div
                  className={`font-black text-sm sm:text-xl tabular-nums ${
                    peace <= 25 ? "text-rose-600" : "text-[#0B3022]"
                  }`}
                >
                  {peace}%
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#F3EEE3] mt-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      peace <= 25 ? "bg-rose-500" : "bg-emerald-600"
                    }`}
                    style={{ width: `${peace}%` }}
                  />
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#0B3022]/10 p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-mono font-bold uppercase text-[#0B3022]/60 mb-1">
                  <BadgeCheck className="w-3.5 h-3.5 text-[#D4A843] shrink-0" />
                  <span className="truncate">Trust</span>
                </div>
                <div className="font-black text-sm sm:text-xl tabular-nums text-[#0B3022]">
                  {trust}
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#F3EEE3] mt-2 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#D4A843] transition-all duration-300"
                    style={{
                      width: `${Math.max(0, Math.min(100, ((trust - 300) / 700) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="flex items-center justify-between gap-3 text-xs font-mono font-bold text-[#0B3022]/70">
              <span>
                MONTH {monthIndex + 1} OF {TOTAL_MONTHS}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] uppercase ${
                  mode === "manual"
                    ? "bg-amber-500/15 text-amber-800"
                    : "bg-emerald-600/15 text-emerald-800"
                }`}
              >
                {mode === "manual" ? "WhatsApp Manual" : "Àjọṣe Auto Mode"}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-1">
              {Array.from({ length: TOTAL_MONTHS }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-full transition-colors ${
                    idx < monthIndex
                      ? "bg-[#0B3022]"
                      : idx === monthIndex
                      ? "bg-[#D4A843]"
                      : "bg-[#0B3022]/15"
                  }`}
                />
              ))}
            </div>

            {/* Swipeable Scenario Card */}
            <AnimatePresence mode="wait">
              <motion.div
                key={`${mode}-${currentScenario.id}`}
                initial={{ opacity: 0, x: 24, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -24, scale: 0.98 }}
                transition={{ duration: 0.25 }}
                drag={outcome ? false : "x"}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.45}
                onDragEnd={(_, info) => {
                  if (outcome) return;
                  if (info.offset.x < -85) choose(currentChoices.left);
                  else if (info.offset.x > 85) choose(currentChoices.right);
                }}
                className="bg-[#0B3022] text-[#F3EEE3] rounded-3xl p-6 sm:p-9 border border-[#D4A843]/30 shadow-[0_20px_50px_rgba(11,48,34,0.18)] select-none"
              >
                <div className="flex items-center justify-between gap-3 mb-5">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#F3EEE3]/10 flex items-center justify-center text-2xl shrink-0">
                      {currentScenario.avatarEmoji}
                    </div>
                    <div>
                      <div className="font-bold text-base text-[#F3EEE3]">
                        {currentScenario.speaker}
                      </div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[#D4A843]">
                        {currentScenario.tag}
                      </div>
                    </div>
                  </div>
                  <span className="hidden sm:inline text-[11px] font-mono text-[#F3EEE3]/45">
                    Swipe or tap
                  </span>
                </div>

                <p className="text-lg sm:text-2xl font-semibold leading-snug text-[#F3EEE3] mb-7">
                  {currentScenario.prompt}
                </p>

                {!outcome ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => choose(currentChoices.left)}
                      className="min-h-[60px] p-4 rounded-2xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/20 text-left transition cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div>
                        <span className="text-[10px] font-mono font-bold uppercase text-amber-300 block mb-0.5">
                          {currentChoices.left.shortTag}
                        </span>
                        <span className="text-sm sm:text-base font-bold text-[#F3EEE3]">
                          {currentChoices.left.label}
                        </span>
                      </div>
                      <ChevronLeft className="w-5 h-5 text-[#F3EEE3]/50 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => choose(currentChoices.right)}
                      className="min-h-[60px] p-4 rounded-2xl bg-[#D4A843] hover:bg-[#e0b654] text-left transition cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div>
                        <span className="text-[10px] font-mono font-bold uppercase text-[#0B3022]/75 block mb-0.5">
                          {currentChoices.right.shortTag}
                        </span>
                        <span className="text-sm sm:text-base font-bold text-[#0B3022]">
                          {currentChoices.right.label}
                        </span>
                      </div>
                      <ChevronRight className="w-5 h-5 text-[#0B3022]/60 shrink-0" />
                    </button>
                  </div>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-2xl bg-[#F3EEE3] text-[#0B3022] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-mono font-bold ${
                          outcome.potDelta < 0
                            ? "bg-rose-100 text-rose-800"
                            : outcome.potDelta > 0
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        Pot {formatPotDelta(outcome.potDelta)}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-mono font-bold ${
                          outcome.peaceDelta < 0
                            ? "bg-rose-100 text-rose-800"
                            : outcome.peaceDelta > 0
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        Peace {formatDelta(outcome.peaceDelta, "%")}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-mono font-bold ${
                          outcome.trustDelta < 0
                            ? "bg-rose-100 text-rose-800"
                            : outcome.trustDelta > 0
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        Trust {formatDelta(outcome.trustDelta)}
                      </span>
                    </div>

                    <p className="text-sm sm:text-base font-semibold leading-relaxed">
                      {outcome.outcome}
                    </p>

                    {outcome.ajoseNote && (
                      <div className="text-xs bg-[#0B3022]/[0.06] border border-[#0B3022]/15 rounded-xl px-3.5 py-2.5 text-[#0B3022]/80">
                        <strong className="text-[#0B3022]">Àjọṣe tip:</strong>{" "}
                        {outcome.ajoseNote}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={advance}
                      className="w-full min-h-[48px] rounded-full bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>
                        {pot <= 0 || peace <= 0
                          ? "See What Happened"
                          : monthIndex >= TOTAL_MONTHS - 1
                          ? "See Final Score"
                          : `Continue to Month ${monthIndex + 2}`}
                      </span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  </motion.div>
                )}
              </motion.div>
            </AnimatePresence>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setPhase("intro")}
                className="text-xs font-semibold text-[#0B3022]/60 hover:text-[#0B3022] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart or switch mode</span>
              </button>
            </div>
          </motion.div>
        )}

        {/* ================= RESULT PHASE ================= */}
        {phase === "result" && (
          <motion.div
            key="result"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-6"
          >
            <div className="bg-[#0B3022] text-[#F3EEE3] rounded-3xl p-6 sm:p-10 border border-[#D4A843]/35 shadow-[0_24px_60px_rgba(11,48,34,0.18)] text-center">
              <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/50 text-[#D4A843] text-[11px] font-mono font-bold uppercase tracking-[0.16em] mb-4">
                {survived ? "12 Months Complete" : `Circle Crashed in Month ${monthReached}`}
              </span>

              <h2 className="text-3xl sm:text-5xl font-bold font-editorial text-[#F3EEE3] mb-2">
                {archetype.title}
              </h2>
              <p className="text-sm sm:text-base text-[#F3EEE3]/75 max-w-xl mx-auto mb-7">
                {archetype.tagline}
              </p>

              <div className="inline-flex flex-col items-center justify-center px-10 py-5 rounded-3xl bg-[#F3EEE3] text-[#0B3022] mb-7">
                <span className="text-[11px] font-mono font-bold uppercase tracking-[0.16em] text-[#0B3022]/60">
                  Final Score ({mode === "manual" ? "WhatsApp Manual" : "Àjọṣe Auto"})
                </span>
                <span className="text-5xl sm:text-6xl font-black tracking-tight tabular-nums">
                  {finalScore.toLocaleString("en-NG")}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 max-w-xl mx-auto mb-8">
                <div className="rounded-2xl bg-white/[0.08] p-3 sm:p-4">
                  <div className="text-[10px] font-mono uppercase text-[#D4A843]">Pot Left</div>
                  <div className="font-bold text-sm sm:text-lg mt-1 tabular-nums">
                    ₦{Math.round(pot / 1000)}k
                  </div>
                </div>
                <div className="rounded-2xl bg-white/[0.08] p-3 sm:p-4">
                  <div className="text-[10px] font-mono uppercase text-[#D4A843]">Peace</div>
                  <div className="font-bold text-sm sm:text-lg mt-1 tabular-nums">
                    {peace}%
                  </div>
                </div>
                <div className="rounded-2xl bg-white/[0.08] p-3 sm:p-4">
                  <div className="text-[10px] font-mono uppercase text-[#D4A843]">Trust</div>
                  <div className="font-bold text-sm sm:text-lg mt-1 tabular-nums">
                    {trust}
                  </div>
                </div>
              </div>

              {/* Flip Mode CTA */}
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => startGame(mode === "manual" ? "auto" : "manual")}
                  className="min-h-[52px] px-7 py-3 rounded-full bg-[#D4A843] hover:bg-[#e0b654] text-[#0B3022] font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <span>
                    {mode === "manual"
                      ? "Now Replay in Àjọṣe Auto Mode"
                      : "Try Hard Mode (WhatsApp Manual)"}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => startGame(mode)}
                  className="min-h-[52px] px-6 py-3 rounded-full border border-white/25 hover:bg-white/10 text-[#F3EEE3] font-semibold text-sm transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Play Again</span>
                </button>
              </div>
            </div>

            {/* Save Score to Weekly Leaderboard */}
            <form
              onSubmit={handleSaveScore}
              className="bg-white rounded-3xl border border-[#0B3022]/10 p-5 sm:p-7 shadow-[0_12px_32px_rgba(11,48,34,0.04)] space-y-4"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 font-bold text-[#0B3022]">
                  <Trophy className="w-5 h-5 text-[#D4A843]" />
                  <span>Save to Weekly Leaderboard</span>
                </div>
                {savedRank && (
                  <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-mono font-bold">
                    Ranked #{savedRank} this week
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex-1 flex items-center rounded-full border border-[#0B3022]/20 bg-[#FAF7F0] px-4 focus-within:ring-2 focus-within:ring-[#D4A843]">
                  <span className="text-[#0B3022]/50 font-bold text-sm mr-1">@</span>
                  <input
                    type="text"
                    value={aliasInput}
                    onChange={(e) => setAliasInput(e.target.value)}
                    disabled={Boolean(savedEntryId)}
                    placeholder="Choose a nickname"
                    maxLength={20}
                    className="w-full min-h-[46px] bg-transparent text-sm font-semibold text-[#0B3022] focus:outline-none disabled:opacity-60"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingScore || Boolean(savedEntryId)}
                  className="min-h-[48px] px-7 py-3 rounded-full bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {savingScore ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trophy className="w-4 h-4" />
                  )}
                  <span>{savedEntryId ? "Saved to Board!" : "Submit Score"}</span>
                </button>
              </div>
              <p className="text-[11px] text-[#0B3022]/55">
                Pick a fun handle (letters, numbers, underscore only). Never use your legal name.
              </p>
            </form>

            {/* Share Card & Real Product CTA */}
            <div className="bg-white rounded-3xl border border-[#0B3022]/10 p-5 sm:p-7 space-y-5">
              <div>
                <h3 className="font-bold text-lg text-[#0B3022]">
                  Challenge your WhatsApp group
                </h3>
                <p className="text-xs sm:text-sm text-[#0B3022]/65 mt-0.5">
                  Download your branded score card or drop the link in your squad chat.
                </p>
              </div>

              <GameShareCard
                archetype={archetype}
                mode={mode}
                score={finalScore}
                monthReached={monthReached}
                potBalance={pot}
                peaceScore={peace}
                trustScore={trust}
                survived={survived}
                referralCode={referralCode}
              />

              <div className="pt-5 border-t border-[#0B3022]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-sm sm:text-base text-[#0B3022]">
                    Ready to run a real ₦1M Ajo with zero chasing?
                  </p>
                  <p className="text-xs text-[#0B3022]/65">
                    Naira only. BVN-verified members, automated debits, 0% payout fee.
                  </p>
                </div>
                <Link
                  href="/signup?amount=100000&members=10&freq=monthly"
                  onClick={() =>
                    trackEvent("game_cta_signup", { mode, score: finalScore })
                  }
                  className="min-h-[46px] px-6 py-2.5 rounded-full bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] font-bold text-sm transition inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>Start Real Circle Free</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Always-Visible Weekly Leaderboard */}
      <GameLeaderboard
        initialMode={mode}
        refreshSignal={refreshSignal}
        highlightEntryId={savedEntryId}
      />
    </div>
  );
}
