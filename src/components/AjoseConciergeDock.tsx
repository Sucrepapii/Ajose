"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  Circle,
  ChevronRight,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { triggerEzinneTourReplay } from "@/components/OnboardingTour";

export interface EzinneConciergeProps {
  firstName?: string;
  needsAliasSetup: boolean;
  bvnVerified: boolean;
  bankLinked: boolean;
  mandateApproved: boolean;
  hasCircle: boolean;
  initialDismissed?: boolean;
  initialCelebrated100?: boolean;
}

const DOCK_DISMISSED_KEY = "ajose_ezinne_dock_dismissed";
const CELEBRATED_KEY = "ajose_ezinne_celebrated_100";

export function AjoseConciergeDock({
  firstName = "",
  needsAliasSetup,
  bvnVerified,
  bankLinked,
  mandateApproved,
  hasCircle,
  initialDismissed = false,
  initialCelebrated100 = false,
}: EzinneConciergeProps) {
  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(initialDismissed);
  const [showConfetti, setShowConfetti] = useState(false);

  const milestones = useMemo(
    () => [
      {
        id: "alias",
        label: "Choose your @alias",
        subtitle: "Your private display handle in circles",
        done: !needsAliasSetup,
        href: "/dashboard/settings",
      },
      {
        id: "bvn",
        label: "Verify your BVN",
        subtitle: "Unlock Trust Score & instant payouts",
        done: bvnVerified,
        href: "/dashboard/verify",
      },
      {
        id: "bank",
        label: "Link Bank & Mono Mandate",
        subtitle: "Enable hands-free auto-debit sweeps",
        done: bankLinked && mandateApproved,
        href: "/dashboard/settings",
      },
      {
        id: "circle",
        label: "Join or Create a Circle",
        subtitle: "Start stacking turn by turn",
        done: hasCircle,
        href: "/dashboard/groups",
      },
    ],
    [needsAliasSetup, bvnVerified, bankLinked, mandateApproved, hasCircle]
  );

  const completedCount = milestones.filter((m) => m.done).length;
  const totalCount = milestones.length;
  const allComplete = completedCount === totalCount;
  const progressPct = Math.round((completedCount / totalCount) * 100);

  // Sync local dismissal fallback on mount (only hide if allComplete AND dismissed)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (allComplete && localStorage.getItem(DOCK_DISMISSED_KEY) === "true") {
      setDismissed(true);
    }
  }, [allComplete]);

  // One-time 100% Setup Celebration with Ezinne!
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!allComplete) return;
    const localCelebrated = localStorage.getItem(CELEBRATED_KEY) === "true";
    if (initialCelebrated100 || localCelebrated) return;

    localStorage.setItem(CELEBRATED_KEY, "true");
    setShowConfetti(true);
    toast.success(
      `Oshey${firstName ? `, ${firstName}` : ""}! Ezinne says you're 100% set up on Àjọṣe — turn by turn, no wahala!`,
      { duration: 6000 }
    );
    fetch("/api/user/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ celebrated100: true }),
    }).catch(() => {});

    const t = setTimeout(() => setShowConfetti(false), 3800);
    return () => clearTimeout(t);
  }, [allComplete, initialCelebrated100, firstName]);

  const handleDismissDock = () => {
    setExpanded(false);
    setDismissed(true);
    if (typeof window !== "undefined") {
      localStorage.setItem(DOCK_DISMISSED_KEY, "true");
    }
    fetch("/api/user/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dockDismissed: true }),
    }).catch(() => {});
  };

  // Never overlap AliasEnforcementModal
  if (needsAliasSetup) return null;
  // Once 100% complete and explicitly dismissed, stay tucked away cleanly
  if (allComplete && dismissed) return null;

  // SVG progress ring geometry
  const radius = 14;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - progressPct / 100);

  return (
    <div className="fixed right-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:right-6 md:bottom-6 z-40 flex flex-col items-end gap-2.5 pointer-events-none">
      {/* Subtle 100% Gold Confetti Particles */}
      <AnimatePresence>
        {showConfetti && (
          <div className="fixed inset-0 pointer-events-none overflow-hidden z-[90]">
            {Array.from({ length: 24 }).map((_, i) => (
              <motion.span
                key={i}
                initial={{
                  opacity: 1,
                  x: `${15 + ((i * 37) % 70)}vw`,
                  y: "100vh",
                  rotate: 0,
                  scale: 0.9,
                }}
                animate={{
                  opacity: [1, 1, 0],
                  y: `${10 + ((i * 19) % 45)}vh`,
                  rotate: i % 2 === 0 ? 360 : -360,
                  scale: [0.9, 1.2, 0.7],
                }}
                exit={{ opacity: 0 }}
                transition={{
                  duration: 2.2 + (i % 5) * 0.25,
                  ease: "easeOut",
                  delay: (i % 6) * 0.06,
                }}
                className={`absolute w-2.5 h-2.5 rounded-sm ${
                  i % 3 === 0
                    ? "bg-[#D4A843]"
                    : i % 3 === 1
                    ? "bg-[#0B3022]"
                    : "bg-[#F5D27A]"
                }`}
              />
            ))}
          </div>
        )}
      </AnimatePresence>

      {/* Expanded Setup Checklist Card */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
            className="pointer-events-auto w-[310px] sm:w-[332px] rounded-2xl bg-[#FAF7F0] border border-[#0B3022]/15 shadow-[0_20px_50px_rgba(11,48,34,0.28)] overflow-hidden"
          >
            {/* Header with Ezinne */}
            <div className="bg-gradient-to-r from-[#0B3022] to-[#114531] px-4 py-3.5 flex items-center justify-between gap-3 border-b border-[#D4A843]/40">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/guide/ezinne-avatar.webp"
                  alt="Ezinne — Àjọṣe Concierge"
                  className="w-10 h-10 rounded-full object-cover ring-2 ring-[#D4A843] shrink-0 bg-[#F3EEE3]"
                />
                <div className="min-w-0">
                  <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#D4A843]">
                    Ezinne • Àjọṣe Concierge
                  </p>
                  <p className="text-sm font-bold text-white truncate">
                    {allComplete
                      ? "You're 100% Ready!"
                      : `${completedCount} of ${totalCount} Setup Steps Done`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Minimize Concierge"
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#F3EEE3] transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Progress bar */}
            <div className="h-1.5 bg-[#0B3022]/10 w-full">
              <div
                className="h-full bg-gradient-to-r from-[#D4A843] to-[#E5BE63] transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Milestones list */}
            <div className="p-3 space-y-1.5">
              {milestones.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setExpanded(false)}
                  className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border transition-all ${
                    item.done
                      ? "bg-emerald-50/70 border-emerald-200/70 text-[#0B3022]/75"
                      : "bg-white border-[#0B3022]/10 hover:border-[#D4A843] text-[#0B3022] shadow-xs"
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {item.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-[#D4A843] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-bold truncate ${
                          item.done ? "line-through opacity-75" : ""
                        }`}
                      >
                        {item.label}
                      </p>
                      <p className="text-[11px] text-[#0B3022]/60 truncate">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  {!item.done && (
                    <ChevronRight className="w-4 h-4 text-[#D4A843] shrink-0" />
                  )}
                </Link>
              ))}
            </div>

            {/* Footer actions */}
            <div className="px-3 pb-3 pt-1 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  triggerEzinneTourReplay();
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B3022] text-[#D4A843] hover:bg-[#114531] text-xs font-bold transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay 3D Tour</span>
              </button>

              {allComplete && (
                <button
                  type="button"
                  onClick={handleDismissDock}
                  className="px-3 py-2 rounded-xl border border-[#0B3022]/15 text-[#0B3022]/70 hover:text-[#0B3022] hover:bg-[#0B3022]/5 text-xs font-semibold transition-colors"
                >
                  Hide
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Minimized Floating Concierge Pill */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.96 }}
        onClick={() => setExpanded((v) => !v)}
        aria-label="Open Ezinne Àjọṣe Concierge"
        className="pointer-events-auto group flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-full bg-gradient-to-r from-[#0B3022] to-[#124330] border border-[#D4A843]/70 text-[#F3EEE3] shadow-[0_12px_32px_rgba(11,48,34,0.45)] hover:border-[#D4A843] transition-all"
      >
        <div className="relative shrink-0">
          <img
            src="/guide/ezinne-avatar.webp"
            alt="Ezinne"
            className="w-9 h-9 rounded-full object-cover ring-2 ring-[#D4A843] bg-[#F3EEE3]"
          />
          {!allComplete && (
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#D4A843] ring-2 ring-[#0B3022] animate-pulse" />
          )}
        </div>

        <div className="text-left leading-tight pr-0.5">
          <p className="text-xs font-extrabold text-white flex items-center gap-1">
            <span>Ezinne</span>
            {allComplete && <Sparkles className="w-3 h-3 text-[#D4A843]" />}
          </p>
          <p className="text-[10px] font-mono text-[#D4A843] font-semibold">
            {allComplete ? "All Set ✓" : `Setup ${completedCount}/${totalCount}`}
          </p>
        </div>

        {/* Circular Gold Progress Ring */}
        <svg className="w-8 h-8 -rotate-90 shrink-0" viewBox="0 0 36 36">
          <circle
            cx="18"
            cy="18"
            r={radius}
            fill="none"
            stroke="rgba(243,238,227,0.16)"
            strokeWidth="3"
          />
          <circle
            cx="18"
            cy="18"
            r={radius}
            fill="none"
            stroke="#D4A843"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeOffset}
            className="transition-all duration-500"
          />
        </svg>
      </motion.button>
    </div>
  );
}
