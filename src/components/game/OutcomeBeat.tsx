"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Sparkles } from "lucide-react";
import type { GameMode, Outcome } from "@/data/ajoGameCards";

interface OutcomeBeatProps {
  outcome: Outcome;
  mode: GameMode;
  onSkip: () => void;
}

export function OutcomeBeat({ outcome, mode, onSkip }: OutcomeBeatProps) {
  const reduced = useReducedMotion();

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
    <motion.button
      type="button"
      onClick={onSkip}
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -8 }}
      transition={{ duration: 0.22 }}
      className="w-full text-left bg-[#F3EEE3] text-[#0B3022] rounded-[24px] p-6 border border-[#D4A843]/70 shadow-[0_24px_60px_rgba(7,36,26,0.5)] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#D4A843]"
    >
      <div className="border border-[#D4A843]/35 rounded-[18px] p-5 min-h-[210px] flex flex-col justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {mode === "auto" && outcome.chip && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0B3022] text-[#D4A843] text-[10px] font-mono font-bold tracking-wide">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Àjọṣe handled it: {outcome.chip}</span>
            </span>
          )}
          {mode === "manual" && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#E8E1CF] text-[#0B3022]/75 text-[10px] font-mono font-bold tracking-wide">
              Month outcome
            </span>
          )}
        </div>

        <p className="font-editorial text-[26px] sm:text-[28px] leading-[1.2] text-[#0B3022]">
          {outcome.line}
        </p>

        <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-[#0B3022]/10">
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
          <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#0B3022]/45">
            Tap to continue
          </span>
        </div>
      </div>
    </motion.button>
  );
}
