"use client";

import { useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import type { GameMode, Outcome } from "@/data/ajoGameCards";

interface OutcomeBeatProps {
  outcome: Outcome;
  mode: GameMode;
  isEnd?: boolean;
  nextMonth?: number;
  onSkip: () => void;
}

export function OutcomeBeat({
  outcome,
  mode,
  isEnd = false,
  nextMonth,
  onSkip,
}: OutcomeBeatProps) {
  const reduced = useReducedMotion();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") {
        e.preventDefault();
        onSkip();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSkip]);

  const pills: Array<{ label: string; positive: boolean }> = [];
  if (outcome.pot !== 0) {
    const abs = Math.abs(outcome.pot).toLocaleString("en-NG");
    pills.push({
      label: outcome.pot > 0 ? `+₦${abs}` : `-₦${abs}`,
      positive: outcome.pot > 0,
    });
  }
  if (outcome.peace !== 0) {
    pills.push({
      label: `Peace ${outcome.peace > 0 ? `+${outcome.peace}` : outcome.peace}`,
      positive: outcome.peace > 0,
    });
  }
  if (outcome.trust !== 0) {
    pills.push({
      label: `Trust ${outcome.trust > 0 ? `+${outcome.trust}` : outcome.trust}`,
      positive: outcome.trust > 0,
    });
  }

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -8 }}
      transition={{ duration: 0.22 }}
      className="w-full text-left bg-[#F3EEE3] text-[#0B3022] rounded-[24px] p-2.5 border border-[#D4A843]/70 shadow-[0_24px_60px_rgba(7,36,26,0.5)]"
    >
      <div className="border border-[#D4A843]/45 rounded-[18px] p-5 sm:p-6 min-h-[248px] flex flex-col justify-between gap-5">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {mode === "auto" && outcome.chip && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0B3022] text-[#D4A843] text-[10px] font-mono font-bold tracking-wide">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>Àjọṣe handled it: {outcome.chip}</span>
              </span>
            )}
            {mode === "manual" && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#E8E1CF] text-[#0B3022]/75 text-[10px] font-mono font-bold tracking-wide">
                What happened
              </span>
            )}
          </div>

          <p className="font-editorial text-[26px] sm:text-[28px] leading-[1.2] text-[#0B3022]">
            {outcome.line}
          </p>

          <div className="flex flex-wrap gap-1.5">
            {pills.length === 0 ? (
              <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-[#E8E1CF] text-[#0B3022]/75">
                Steady month
              </span>
            ) : (
              pills.map((pill) => (
                <span
                  key={pill.label}
                  className={`text-[11px] font-mono font-bold px-2.5 py-1 rounded-full ${
                    pill.positive
                      ? "bg-[#D4A843]/25 text-[#0B3022]"
                      : "bg-[#C8553D]/15 text-[#9B3B28]"
                  }`}
                >
                  {pill.label}
                </span>
              ))
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="w-full min-h-[52px] rounded-full bg-[#0B3022] hover:bg-[#124A35] text-[#D4A843] font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#D4A843]"
        >
          <span>
            {isEnd
              ? "See what happened"
              : nextMonth
              ? `Next: Month ${nextMonth}`
              : "Next month"}
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </motion.div>
  );
}
