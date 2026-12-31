"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { X, ArrowRight, Gamepad2, Sparkles } from "lucide-react";
import { trackEvent } from "@/components/Analytics";

// Active Jan 1, 2027 00:00 WAT through Jan 20, 2027 23:59:59 WAT
const NEW_YEAR_START_MS = new Date("2027-01-01T00:00:00+01:00").getTime();
const NEW_YEAR_END_MS = new Date("2027-01-20T23:59:59+01:00").getTime();
const DISMISS_STORAGE_KEY = "ajose_new_year_2027_dismissed_v1";

export function isNewYear2027Active(nowMs = Date.now()): boolean {
  return nowMs >= NEW_YEAR_START_MS && nowMs <= NEW_YEAR_END_MS;
}

const SPARKLES = [
  { left: "10%", top: "14%", size: 6, delay: 0.1 },
  { left: "86%", top: "18%", size: 5, delay: 0.35 },
  { left: "18%", top: "78%", size: 4, delay: 0.25 },
  { left: "82%", top: "74%", size: 6, delay: 0.45 },
  { left: "50%", top: "9%", size: 4, delay: 0.2 },
];

export function NewYear2027Modal() {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isNewYear2027Active()) return;

    try {
      if (window.localStorage.getItem(DISMISS_STORAGE_KEY) === "1") return;
    } catch {
      // Ignore storage access errors
    }

    const timer = window.setTimeout(() => {
      setOpen(true);
      trackEvent("new_year_2027_modal_shown");
    }, 450);

    return () => window.clearTimeout(timer);
  }, []);

  const dismiss = () => {
    setOpen(false);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      // Ignore storage access errors
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-year-2027-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={dismiss}
          className="fixed inset-0 z-[110] bg-[#04140E]/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
        >
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 16 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={
              reduced
                ? { duration: 0.2 }
                : { type: "spring", stiffness: 280, damping: 24 }
            }
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[440px] rounded-[28px] bg-[#0B3022] p-2.5 shadow-[0_28px_80px_rgba(0,0,0,0.55)] border border-[#D4A843]/55 overflow-hidden"
            style={{
              backgroundImage:
                "radial-gradient(circle at 50% 0%, #154E38 0%, #0B3022 55%, #07241A 100%)",
            }}
          >
            {/* Subtle gold ambient dots */}
            {!reduced &&
              SPARKLES.map((s, idx) => (
                <motion.span
                  key={idx}
                  aria-hidden="true"
                  initial={{ opacity: 0, scale: 0.4 }}
                  animate={{ opacity: [0.35, 0.95, 0.35], scale: [0.7, 1.15, 0.7] }}
                  transition={{
                    duration: 2.8,
                    repeat: Infinity,
                    delay: s.delay,
                    ease: "easeInOut",
                  }}
                  style={{
                    left: s.left,
                    top: s.top,
                    width: s.size,
                    height: s.size,
                  }}
                  className="absolute rounded-full bg-[#D4A843] pointer-events-none"
                />
              ))}

            {/* Inner gold hairline frame */}
            <div className="relative rounded-[22px] border border-[#D4A843]/40 px-6 pt-8 pb-7 sm:px-8 text-center text-[#F3EEE3]">
              <button
                type="button"
                onClick={dismiss}
                aria-label="Close New Year message"
                className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.18] text-[#F3EEE3]/80 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Real Àjọṣe emblem with soft glow */}
              <div className="relative w-16 h-16 mx-auto mb-4">
                <div className="absolute inset-0 rounded-full bg-[#D4A843]/30 blur-xl" />
                <Image
                  src="/ajose-brand-pot.png"
                  alt="Àjọṣe emblem"
                  width={64}
                  height={64}
                  className="relative w-16 h-16 object-contain drop-shadow-md"
                />
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4A843]/15 border border-[#D4A843]/40 text-[#D4A843] text-[10px] font-mono font-bold uppercase tracking-[0.16em] mb-4">
                <Sparkles className="w-3 h-3" />
                <span>Welcome to 2027</span>
              </div>

              <h2
                id="new-year-2027-title"
                className="font-editorial text-[42px] sm:text-[48px] leading-[1.02] text-[#F3EEE3] mb-1"
              >
                Happy New Year
              </h2>
              <p className="font-editorial italic text-[28px] sm:text-[32px] text-[#D4A843] leading-tight mb-4">
                2027
              </p>

              <p className="text-sm sm:text-[15px] leading-relaxed text-[#F3EEE3]/80 max-w-sm mx-auto mb-5">
                Thank you for standing with us. Wishing you and your circle steady progress, shared wins, and zero chasing all year long.
              </p>

              <div className="w-16 h-px bg-[#D4A843]/50 mx-auto mb-4" />

              <p className="font-editorial italic text-lg text-[#F3EEE3] mb-6">
                Turn by turn, no wahala.
              </p>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <Link
                  href="/signup"
                  onClick={() => {
                    trackEvent("new_year_2027_cta_click", { cta: "start_circle" });
                    dismiss();
                  }}
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-full bg-[#D4A843] hover:bg-[#e0b654] text-[#07241A] font-bold text-sm transition inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <span>Start a 2027 Circle</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>

                <Link
                  href="/play"
                  onClick={() => {
                    trackEvent("new_year_2027_cta_click", { cta: "play_game" });
                    dismiss();
                  }}
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-[#D4A843]/35 text-[#F3EEE3] font-semibold text-sm transition inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Gamepad2 className="w-4 h-4 text-[#D4A843] shrink-0" />
                  <span>Play Ajo Game</span>
                </Link>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
