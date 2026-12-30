"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { STARTING_POT } from "@/data/ajoGameCards";

export interface MeterDeltas {
  id: number;
  pot: number;
  peace: number;
  trust: number;
}

interface MetersProps {
  pot: number;
  peace: number;
  trust: number;
  deltas: MeterDeltas | null;
}

function useAnimatedNumber(target: number, duration = 380): number {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(target);

  useEffect(() => {
    const startVal = prevRef.current;
    if (startVal === target) return;

    if (reduced) {
      prevRef.current = target;
      const raf = requestAnimationFrame(() => setDisplay(target));
      return () => cancelAnimationFrame(raf);
    }

    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(startVal + (target - startVal) * eased);
      setDisplay(value);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = target;
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, reduced]);

  return reduced ? target : display;
}

function peaceMood(peace: number): string {
  if (peace >= 65) return "🙂";
  if (peace >= 42) return "😐";
  if (peace >= 22) return "😬";
  return "😡";
}

function formatPotDelta(pot: number): string {
  const abs = Math.abs(Math.round(pot)).toLocaleString("en-NG");
  return pot > 0 ? `+₦${abs}` : `-₦${abs}`;
}

export function Meters({ pot, peace, trust, deltas }: MetersProps) {
  const animatedPot = useAnimatedNumber(pot);
  const animatedTrust = useAnimatedNumber(trust);
  const dialRadius = 15;
  const dialCirc = 2 * Math.PI * dialRadius;
  const dialOffset = dialCirc * (1 - Math.max(0, Math.min(100, trust)) / 100);

  const announcement = deltas
    ? `Pot ${pot.toLocaleString("en-NG")} Naira, Peace ${peace} out of 100, Trust ${trust} out of 100.`
    : "";

  return (
    <div className="relative">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Single rounded forest-700 pill containing all 3 meters */}
      <div className="bg-[#124A35] border border-[#D4A843]/25 rounded-full px-3.5 py-2.5 sm:px-4 sm:py-3 grid grid-cols-[1.35fr_1fr_auto] items-center gap-2.5 sm:gap-3 shadow-[0_8px_24px_rgba(7,36,26,0.45)]">
        {/* POT */}
        <div className="relative min-w-0">
          <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#D4A843]/90 leading-none mb-1">
            Pot
          </div>
          <div
            className={`text-[13px] sm:text-[15px] font-bold tabular-nums leading-none truncate ${
              pot <= STARTING_POT * 0.25 ? "text-[#F29A87]" : "text-[#F3EEE3]"
            }`}
          >
            ₦{animatedPot.toLocaleString("en-NG")}
          </div>

          <AnimatePresence>
            {deltas && deltas.pot !== 0 && (
              <motion.span
                key={`pot-${deltas.id}`}
                initial={{ opacity: 0, y: 4, scale: 0.9 }}
                animate={{ opacity: 1, y: -22, scale: 1 }}
                exit={{ opacity: 0, y: -32 }}
                transition={{ duration: 0.55 }}
                className={`absolute -top-2 left-0 pointer-events-none whitespace-nowrap text-[11px] font-mono font-bold px-1.5 py-0.5 rounded-full shadow-sm ${
                  deltas.pot > 0
                    ? "bg-[#D4A843] text-[#07241A]"
                    : "bg-[#C8553D] text-[#F3EEE3]"
                }`}
              >
                {formatPotDelta(deltas.pot)}
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        {/* PEACE */}
        <div className="relative min-w-0 border-l border-[#F3EEE3]/15 pl-2.5 sm:pl-3">
          <div className="flex items-center justify-between gap-1 leading-none mb-1.5">
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#D4A843]/90">
              Peace
            </span>
            <span className="text-sm leading-none" aria-label={`Peace mood ${peace}%`}>
              {peaceMood(peace)}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#07241A]/75 overflow-hidden">
            <motion.div
              animate={{ width: `${Math.max(0, Math.min(100, peace))}%` }}
              transition={{ duration: 0.35 }}
              className={`h-full rounded-full ${
                peace <= 25 ? "bg-[#C8553D]" : "bg-[#D4A843]"
              }`}
            />
          </div>

          <AnimatePresence>
            {deltas && deltas.peace !== 0 && (
              <motion.span
                key={`peace-${deltas.id}`}
                initial={{ opacity: 0, y: 4, scale: 0.9 }}
                animate={{ opacity: 1, y: -22, scale: 1 }}
                exit={{ opacity: 0, y: -32 }}
                transition={{ duration: 0.55 }}
                className={`absolute -top-2 left-2 pointer-events-none whitespace-nowrap text-[11px] font-mono font-bold px-1.5 py-0.5 rounded-full shadow-sm ${
                  deltas.peace > 0
                    ? "bg-[#D4A843] text-[#07241A]"
                    : "bg-[#C8553D] text-[#F3EEE3]"
                }`}
              >
                {deltas.peace > 0 ? `+${deltas.peace}` : deltas.peace}
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        {/* TRUST DIAL (0..100) */}
        <div className="relative flex items-center gap-1.5 border-l border-[#F3EEE3]/15 pl-2.5 sm:pl-3 shrink-0">
          <div className="relative w-9 h-9 flex items-center justify-center">
            <svg width="36" height="36" viewBox="0 0 36 36" className="-rotate-90">
              <circle
                cx="18"
                cy="18"
                r={dialRadius}
                fill="none"
                stroke="#07241A"
                strokeWidth="3"
              />
              <motion.circle
                cx="18"
                cy="18"
                r={dialRadius}
                fill="none"
                stroke={trust <= 25 ? "#C8553D" : "#D4A843"}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={dialCirc}
                animate={{ strokeDashoffset: dialOffset }}
                transition={{ duration: 0.35 }}
              />
            </svg>
            <span className="absolute text-[10px] font-bold tabular-nums text-[#F3EEE3]">
              {animatedTrust}
            </span>
          </div>
          <span className="sr-only">Trust Score {trust} out of 100</span>

          <AnimatePresence>
            {deltas && deltas.trust !== 0 && (
              <motion.span
                key={`trust-${deltas.id}`}
                initial={{ opacity: 0, y: 4, scale: 0.9 }}
                animate={{ opacity: 1, y: -22, scale: 1 }}
                exit={{ opacity: 0, y: -32 }}
                transition={{ duration: 0.55 }}
                className={`absolute -top-2 right-0 pointer-events-none whitespace-nowrap text-[11px] font-mono font-bold px-1.5 py-0.5 rounded-full shadow-sm ${
                  deltas.trust > 0
                    ? "bg-[#D4A843] text-[#07241A]"
                    : "bg-[#C8553D] text-[#F3EEE3]"
                }`}
              >
                {deltas.trust > 0 ? `+${deltas.trust}` : deltas.trust}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
