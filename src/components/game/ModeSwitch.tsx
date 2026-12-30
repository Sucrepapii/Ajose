"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ShieldCheck } from "lucide-react";

interface ModeSwitchProps {
  monthReached: number;
  lastCharacter: string | null;
  failed: boolean;
  onReplayAuto: () => void;
  onViewResult: () => void;
}

export function ModeSwitch({
  monthReached,
  lastCharacter,
  failed,
  onReplayAuto,
  onViewResult,
}: ModeSwitchProps) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 18 }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      className="fixed inset-0 z-50 bg-[#07241A]/97 flex items-center justify-center p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mode-switch-title"
    >
      <div className="w-full max-w-[390px] rounded-[28px] bg-[#0B3022] border border-[#D4A843]/40 p-7 sm:p-8 text-center shadow-[0_30px_90px_rgba(7,36,26,0.75)]">
        <div className="w-12 h-12 mx-auto rounded-full bg-[#D4A843]/15 border border-[#D4A843]/45 flex items-center justify-center text-[#D4A843] mb-5">
          <ShieldCheck className="w-6 h-6" />
        </div>

        {failed ? (
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-[#C8553D] mb-2">
            Collapsed in Month {monthReached}
            {lastCharacter ? ` • ${lastCharacter}` : ""}
          </p>
        ) : (
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-[#D4A843] mb-2">
            All 12 months complete
          </p>
        )}

        <h2
          id="mode-switch-title"
          className="font-editorial text-[34px] sm:text-[38px] leading-[1.08] text-[#F3EEE3] mb-3"
        >
          Same circle. Same people.
          <span className="block italic text-[#D4A843] mt-1">
            Let Àjọṣe run it.
          </span>
        </h2>

        <p className="text-[15px] leading-relaxed text-[#F3EEE3]/72 mb-7">
          Replay the exact same 12 months with BVN verification, auto-debits, locked turn order, and a visible ledger. Feel the calm in 30 seconds.
        </p>

        <div className="space-y-3">
          <button
            type="button"
            onClick={onReplayAuto}
            className="w-full min-h-[56px] rounded-full bg-[#D4A843] hover:bg-[#e0b654] text-[#07241A] font-bold text-[15px] transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Replay in Auto Mode</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>

          <button
            type="button"
            onClick={onViewResult}
            className="w-full min-h-[48px] rounded-full border border-[#F3EEE3]/20 hover:bg-[#124A35] text-[#F3EEE3]/85 font-medium text-sm transition cursor-pointer"
          >
            See my result card first
          </button>
        </div>
      </div>
    </motion.div>
  );
}
