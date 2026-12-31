"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, Sparkles, X, CheckCircle2 } from "lucide-react";

interface TourStep {
  id: string;
  badge: string;
  title: string;
  content: string;
  pose: string;
  poseAlt: string;
  desktopSelector?: string;
  mobileSelector?: string;
  ctaLabel?: string;
  href?: string;
  hrefLabel?: string;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const TOUR_STORAGE_KEY = "ajose_onboarding_tour_v2";

export interface OnboardingTourProps {
  firstName?: string;
  needsAliasSetup?: boolean;
  initialCompleted?: boolean;
}

export function triggerEzinneTourReplay() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ajose:replay-ezinne-tour"));
  }
}

export function OnboardingTour({
  firstName = "",
  needsAliasSetup = false,
  initialCompleted = false,
}: OnboardingTourProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const hasAutoOpenedRef = useRef(false);

  const greetingName = firstName ? `, ${firstName}` : "";

  const steps: TourStep[] = [
    {
      id: "welcome",
      badge: "STEP 1 OF 5 • EZINNE • ÀJỌṢẸ CONCIERGE",
      title: `Welcome to Àjọṣe${greetingName}!`,
      content:
        "Hi, I'm Ezinne, your Àjọṣe guide. Turn by turn, no wahala. Let me walk you through getting set up for automated savings and payouts in 30 seconds.",
      pose: "/guide/ezinne-welcome.webp",
      poseAlt: "Ezinne welcoming you while holding the Àjọṣe pot",
      ctaLabel: "Let's Go",
    },
    {
      id: "verify",
      badge: "STEP 2 OF 5 • EZINNE • ÀJỌṢẸ CONCIERGE",
      title: "Verify Your BVN Once",
      content:
        "Quick, encrypted identity verification via Mono Open Banking. Go to Verify Identity to unlock your Trust Score badge and automated payouts.",
      pose: "/guide/ezinne-bvn.webp",
      poseAlt: "Ezinne giving a confident thumbs-up beside the BVN verification shield",
      desktopSelector: ".tour-desktop-verify",
      mobileSelector: ".tour-mobile-verify",
      href: "/dashboard/verify",
      hrefLabel: "Open Verify Identity",
    },
    {
      id: "bank",
      badge: "STEP 3 OF 5 • EZINNE • ÀJỌṢẸ CONCIERGE",
      title: "Link Your Bank & Auto-Debit",
      content:
        "Also inside Verify Identity: connect your Nigerian bank account and approve your Direct Debit mandate once so contributions run on autopilot.",
      pose: "/guide/ezinne-bank.webp",
      poseAlt: "Ezinne gesturing toward the bank link and auto-debit card",
      desktopSelector: ".tour-desktop-link-bank",
      mobileSelector: ".tour-mobile-link-bank",
      href: "/dashboard/verify",
      hrefLabel: "Link Bank Now",
    },
    {
      id: "groups",
      badge: "STEP 4 OF 5 • EZINNE • ÀJỌṢẸ CONCIERGE",
      title: "Create or Join a Circle",
      content:
        "Start a Daily, Weekly, or Monthly Ajo circle with your trusted squad, or paste an invite link to pick your turn slot and start rotating together.",
      pose: "/guide/ezinne-welcome.webp",
      poseAlt: "Ezinne cradling the Àjọṣe pot ready to launch your circle",
      desktopSelector: ".tour-desktop-create-group",
      mobileSelector: ".tour-mobile-create-group",
      href: "/dashboard/groups",
      hrefLabel: "Go to My Groups",
    },
    {
      id: "transactions",
      badge: "STEP 5 OF 5 • EZINNE • ÀJỌṢẸ CONCIERGE",
      title: "Track Every Sweep & Payout",
      content:
        "Watch every automated contribution and rotational payout live in your ledger. I'll stay tucked in the bottom corner whenever you need a direct link!",
      pose: "/guide/ezinne-celebrate.webp",
      poseAlt: "Ezinne celebrating with the glowing Àjọṣe pot and golden confetti",
      desktopSelector: ".tour-desktop-transactions",
      mobileSelector: ".tour-mobile-transactions",
      href: "/dashboard/transactions",
      hrefLabel: "View Transactions",
      ctaLabel: "Finish Tour",
    },
  ];

  // Track viewport breakpoint
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncViewport = () => setIsMobile(window.innerWidth < 768);
    syncViewport();
    window.addEventListener("resize", syncViewport);
    return () => window.removeEventListener("resize", syncViewport);
  }, []);

  // Auto-open ONLY once for new users, and NEVER collide with AliasEnforcementModal
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (needsAliasSetup) return;
    if (hasAutoOpenedRef.current) return;

    const localSeen =
      localStorage.getItem(TOUR_STORAGE_KEY) === "true" ||
      localStorage.getItem("ajose_onboarding_tour") === "true";

    if (!initialCompleted && !localSeen) {
      hasAutoOpenedRef.current = true;
      const timer = setTimeout(() => {
        setStepIndex(0);
        setIsOpen(true);
      }, 650);
      return () => clearTimeout(timer);
    }
  }, [initialCompleted, needsAliasSetup]);

  // Listen for manual Replay triggers from Concierge Dock or Settings
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onReplay = () => {
      setStepIndex(0);
      setIsOpen(true);
    };
    window.addEventListener("ajose:replay-ezinne-tour", onReplay);
    return () => window.removeEventListener("ajose:replay-ezinne-tour", onReplay);
  }, []);

  const persistCompletion = useCallback(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(TOUR_STORAGE_KEY, "true");
      localStorage.setItem("ajose_onboarding_tour", "true");
    }
    fetch("/api/user/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tourCompleted: true }),
    }).catch(() => {});
  }, []);

  const closeTour = useCallback(() => {
    setIsOpen(false);
    setSpotlight(null);
    persistCompletion();
  }, [persistCompletion]);

  const handleNext = useCallback(() => {
    if (stepIndex < steps.length - 1) {
      setStepIndex((i) => i + 1);
    } else {
      closeTour();
    }
  }, [stepIndex, steps.length, closeTour]);

  const handleBack = useCallback(() => {
    if (stepIndex > 0) {
      setStepIndex((i) => i - 1);
    }
  }, [stepIndex]);

  // Keyboard navigation while tour is open
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeTour();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, closeTour, handleNext, handleBack]);

  // Measure active spotlight target element cleanly
  const activeStep = steps[stepIndex] || steps[0];
  useEffect(() => {
    if (!isOpen || typeof window === "undefined") {
      setSpotlight(null);
      return;
    }

    const selector = isMobile ? activeStep.mobileSelector : activeStep.desktopSelector;
    if (!selector) {
      setSpotlight(null);
      return;
    }

    const measure = () => {
      const el = document.querySelector(selector) as HTMLElement | null;
      if (!el) {
        setSpotlight(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setSpotlight(null);
        return;
      }
      const pad = 6;
      setSpotlight({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: r.width + pad * 2,
        height: r.height + pad * 2,
      });
    };

    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [isOpen, stepIndex, isMobile, activeStep.desktopSelector, activeStep.mobileSelector]);

  // Compute smart viewport-clamped card placement on desktop so Ezinne's Gele & buttons NEVER clip
  const getDesktopCardStyle = (): React.CSSProperties => {
    if (!spotlight || isMobile || typeof window === "undefined") {
      return {};
    }
    const cardWidth = Math.min(390, window.innerWidth - 32);
    const estTotalHeight = 435; // Ezinne pop-out + card body
    const safeMargin = 16;

    const idealLeft = Math.max(
      safeMargin,
      Math.min(spotlight.left + spotlight.width + 24, window.innerWidth - cardWidth - safeMargin)
    );
    const idealTop = Math.max(
      safeMargin,
      Math.min(spotlight.top - 96, window.innerHeight - estTotalHeight - safeMargin)
    );

    return {
      position: "fixed",
      left: `${idealLeft}px`,
      top: `${idealTop}px`,
      width: `${cardWidth}px`,
      maxHeight: `calc(100dvh - ${safeMargin * 2}px)`,
      transform: "none",
    };
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isMobile) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 6, ry: x * 7 });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[120] pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Ezinne Àjọṣe 3D Walkthrough"
        >
          {/* Dimmed Emerald Backdrop with Real SVG Spotlight Cutout */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={closeTour}
            className="fixed inset-0"
          >
            <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <mask id="ezinne-spotlight-mask">
                  <rect width="100%" height="100%" fill="white" />
                  {spotlight && (
                    <rect
                      x={spotlight.left}
                      y={spotlight.top}
                      width={spotlight.width}
                      height={spotlight.height}
                      rx="14"
                      ry="14"
                      fill="black"
                    />
                  )}
                </mask>
              </defs>
              <rect
                width="100%"
                height="100%"
                fill="rgba(7, 29, 20, 0.72)"
                mask="url(#ezinne-spotlight-mask)"
              />
            </svg>
          </motion.div>

          {/* Animated Gold Spotlight Halo Ring around Target */}
          {spotlight && (
            <motion.div
              key={`halo-${activeStep.id}`}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", stiffness: 280, damping: 24 }}
              style={{
                position: "fixed",
                top: spotlight.top,
                left: spotlight.left,
                width: spotlight.width,
                height: spotlight.height,
              }}
              className="pointer-events-none rounded-[14px] ring-2 ring-[#D4A843] shadow-[0_0_28px_rgba(212,168,67,0.65)]"
            />
          )}

          {/* Floating 3D Ezinne Walkthrough Card */}
          <div
            className={
              !spotlight || isMobile
                ? "fixed inset-0 flex items-center justify-center p-3 sm:p-6 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-6 overflow-y-auto pointer-events-none"
                : "pointer-events-none"
            }
          >
            <motion.div
              key={activeStep.id}
              initial={{ opacity: 0, y: 20, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 320, damping: 26 }}
              style={{
                ...getDesktopCardStyle(),
                perspective: 900,
              }}
              onPointerMove={handleCardPointerMove}
              onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
              className="pointer-events-auto relative w-full max-w-[390px] my-auto overflow-y-auto no-scrollbar"
            >
              {/* Ezinne 3D Character Pop-Out (sized to always fit within short laptop & mobile viewports) */}
              <motion.div
                animate={{
                  y: [0, -5, 0],
                  rotateX: tilt.rx,
                  rotateY: tilt.ry,
                }}
                transition={{
                  y: { duration: 3.4, repeat: Infinity, ease: "easeInOut" },
                  rotateX: { type: "spring", stiffness: 200, damping: 20 },
                  rotateY: { type: "spring", stiffness: 200, damping: 20 },
                }}
                className="relative z-20 flex justify-center -mb-11 sm:-mb-12 pt-1 pointer-events-none select-none"
              >
                {/* Soft golden back-glow behind Ezinne */}
                <div className="absolute bottom-6 w-32 h-32 rounded-full bg-[#D4A843]/25 blur-2xl" />
                <img
                  src={activeStep.pose}
                  alt={activeStep.poseAlt}
                  className="relative h-32 sm:h-40 w-auto object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)]"
                />
              </motion.div>

              {/* Luxury Emerald & Gold Glass Card */}
              <div className="relative z-10 rounded-[24px] bg-gradient-to-b from-[#0E3D2B] to-[#082419] border border-[#D4A843]/60 shadow-[0_24px_60px_rgba(0,0,0,0.55)] pt-13 sm:pt-14 px-5 sm:px-6 pb-4 sm:pb-5 text-[#F3EEE3]">
                {/* Close button */}
                <button
                  type="button"
                  onClick={closeTour}
                  aria-label="Close walkthrough"
                  className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-[#F3EEE3]/10 hover:bg-[#F3EEE3]/20 flex items-center justify-center text-[#F3EEE3]/70 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>

                {/* Step badge */}
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4A843]/15 border border-[#D4A843]/40 text-[#D4A843] text-[10px] font-mono font-bold tracking-wider uppercase mb-3">
                  <Sparkles className="w-3 h-3" />
                  <span>{activeStep.badge}</span>
                </div>

                {/* Title & Copy */}
                <h2 className="text-xl sm:text-2xl font-bold font-serif text-white tracking-tight leading-snug">
                  {activeStep.title}
                </h2>
                <p className="mt-2 text-sm text-[#F3EEE3]/85 leading-relaxed">
                  {activeStep.content}
                </p>

                {activeStep.href && activeStep.hrefLabel && (
                  <div className="mt-3">
                    <Link
                      href={activeStep.href}
                      onClick={closeTour}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F3EEE3]/10 hover:bg-[#F3EEE3]/20 border border-[#D4A843]/40 text-xs font-bold text-[#D4A843] transition-colors"
                    >
                      <span>{activeStep.hrefLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}

                {/* Step progress dots */}
                <div className="flex items-center gap-1.5 mt-4">
                  {steps.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setStepIndex(idx)}
                      aria-label={`Go to step ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        idx === stepIndex
                          ? "w-7 bg-[#D4A843]"
                          : idx < stepIndex
                          ? "w-2.5 bg-[#D4A843]/60"
                          : "w-2 bg-[#F3EEE3]/20"
                      }`}
                    />
                  ))}
                </div>

                {/* Controls */}
                <div className="mt-5 pt-4 border-t border-[#F3EEE3]/10 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={closeTour}
                    className="text-xs font-semibold text-[#F3EEE3]/55 hover:text-[#F3EEE3] transition-colors px-2 py-1.5"
                  >
                    Skip
                  </button>

                  <div className="flex items-center gap-2">
                    {stepIndex > 0 && (
                      <button
                        type="button"
                        onClick={handleBack}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#F3EEE3]/20 text-xs font-bold text-[#F3EEE3] hover:bg-[#F3EEE3]/10 transition-colors"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleNext}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4A843] to-[#E5BE63] text-[#0B3022] text-xs font-extrabold shadow-[0_6px_18px_rgba(212,168,67,0.35)] hover:brightness-105 active:scale-95 transition-all"
                    >
                      <span>
                        {activeStep.ctaLabel ||
                          (stepIndex === steps.length - 1 ? "Finish Tour" : "Next Step")}
                      </span>
                      {stepIndex === steps.length - 1 ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}
