"use client";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  X,
} from "lucide-react";

interface AdminTourStep {
  id: string;
  badge: string;
  title: string;
  content: string;
  pose: string;
  poseAlt: string;
  selector?: string;
  ctaLabel?: string;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const ADMIN_TOUR_STORAGE_KEY = "ajose_admin_ezinne_tour_v1";

export interface AdminEzinneWalkthroughProps {
  adminName: string;
  adminRole: string;
  initialCompleted?: boolean;
}

export function triggerAdminEzinneTourReplay() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ajose:replay-admin-ezinne-tour"));
  }
}

export function AdminEzinneWalkthrough({
  adminName,
  adminRole,
  initialCompleted = false,
}: AdminEzinneWalkthroughProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [isCompact, setIsCompact] = useState(false);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const hasAutoOpenedRef = useRef(false);

  const isEventPartner = adminRole === "Event Partner";
  const isSupportAuditor = adminRole === "Support Auditor";

  const steps: AdminTourStep[] = useMemo(() => {
    const greeting = adminName ? `, ${adminName}` : "";

    if (isEventPartner) {
      return [
        {
          id: "partner-welcome",
          badge: "STEP 1 OF 3 • EZINNE • EVENT PARTNER DESK",
          title: `Welcome to Àjọṣe Ops${greeting}!`,
          content:
            "Hi, I'm Ezinne — your Operations guide. You're signed in as an Event Partner with focused access to live Owambe & event squad table funds. Let's do a quick 20-second orientation.",
          pose: "/guide/ezinne-welcome.webp",
          poseAlt: "Ezinne welcoming you to the Àjọṣe Event Partner Desk",
          ctaLabel: "Show Me Around",
        },
        {
          id: "partner-tables",
          badge: "STEP 2 OF 3 • EZINNE • EVENT PARTNER DESK",
          title: "Monitor Squad Tables & Seats",
          content:
            "Use Table Funds & Events to track every Silver and Gold VIP squad table in real time — verify paid seats, inspect squad leader details, and confirm Flutterwave/Paylode payment clearances.",
          pose: "/guide/ezinne-bank.webp",
          poseAlt: "Ezinne pointing to the Table Funds and Events console",
          selector: ".admin-tour-table-funds",
        },
        {
          id: "partner-ready",
          badge: "STEP 3 OF 3 • EZINNE • EVENT PARTNER DESK",
          title: "You're All Set for Event Day!",
          content:
            "Need a refresher anytime? Click the Ezinne Ops Guide pill in the bottom-right corner or the Ezinne Guide button in the top bar to replay this walkthrough.",
          pose: "/guide/ezinne-celebrate.webp",
          poseAlt: "Ezinne celebrating with the glowing Àjọṣe pot",
          ctaLabel: "Start Managing",
        },
      ];
    }

    const coreSteps: AdminTourStep[] = [
      {
        id: "admin-welcome",
        badge: "STEP 1 OF 7 • EZINNE • OPS v2 ORIENTATION",
        title: `Welcome to Ops v2${greeting}!`,
        content: `Hi, I'm Ezinne — your Àjọṣe Operations guide. You're signed in as ${adminRole}. Let me walk you through the control plane in 45 seconds so you know where every financial and compliance tool lives.`,
        pose: "/guide/ezinne-welcome.webp",
        poseAlt: "Ezinne welcoming a newly added Àjọṣe admin",
        ctaLabel: "Start Orientation",
      },
      {
        id: "admin-omnisearch",
        badge: "STEP 2 OF 7 • EZINNE • INSTANT 360° LOOKUP",
        title: "Press Ctrl + K From Anywhere",
        content:
          "Jump straight to any member, @alias, phone number, NUBAN, or Ajo circle without leaving your screen. Clicking any user opens their full 360° Inspector Drawer (KYC, mandates, circles, and ledger).",
        pose: "/guide/ezinne-welcome.webp",
        poseAlt: "Ezinne highlighting Global Admin Omnisearch",
        selector: ".admin-tour-omnisearch",
      },
      {
        id: "admin-overview",
        badge: "STEP 3 OF 7 • EZINNE • COMMAND CENTER",
        title: "Command Center & Live Badges",
        content:
          "Start your shift here. Track actual cash collected, active escrow balances, 12-day cashflow trends, and the Action Inbox — red and amber badges on the sidebar flag anything needing urgent attention.",
        pose: "/guide/ezinne-bvn.webp",
        poseAlt: "Ezinne highlighting the Command Center",
        selector: ".admin-tour-overview",
      },
      {
        id: "admin-mono",
        badge: "STEP 4 OF 7 • EZINNE • DIRECT DEBIT ENGINE",
        title: "Mono & Sweep Health",
        content: isSupportAuditor
          ? "Monitor live Mono mandate approvals, bank re-authorization alerts, and automated 6:00 AM / 6:00 PM WAT sweep success rates. As Support Auditor, you have read visibility while Operations & Super Admins trigger sweeps."
          : "Monitor Mono mandate health, bank re-authorization alerts, and automated 6:00 AM / 6:00 PM WAT sweeps. Use the Run Sweep button in the top bar only when you intentionally need an off-schedule retry.",
        pose: "/guide/ezinne-bank.webp",
        poseAlt: "Ezinne highlighting Mono and Sweep Health",
        selector: ".admin-tour-mono",
      },
      {
        id: "admin-transactions",
        badge: "STEP 5 OF 7 • EZINNE • LEDGER & SETTLEMENT",
        title: "Transactions, Payouts & 48h Rule",
        content:
          "Audit every contribution, penalty, and disbursement here. Remember: automated Mono payouts enforce a 48-hour NIBSS interbank settlement window after the final turn debit so pooled funds are 100% cleared.",
        pose: "/guide/ezinne-bank.webp",
        poseAlt: "Ezinne highlighting Transactions and Payouts",
        selector: ".admin-tour-transactions",
      },
      {
        id: "admin-users",
        badge: "STEP 6 OF 7 • EZINNE • TRUST & PRIVACY",
        title: "User KYC, @Aliases & Moderation",
        content:
          "Verify member BVN status, manage custom VIP fee tiers, and review Chat Moderation reports. Remember our privacy rule: members only see each other's @alias in circles, while verified legal names stay admin-only.",
        pose: "/guide/ezinne-bvn.webp",
        poseAlt: "Ezinne highlighting User KYC and Aliases",
        selector: ".admin-tour-users",
      },
      {
        id: "admin-audit",
        badge: "STEP 7 OF 7 • EZINNE • GOVERNANCE",
        title: "Every Action Is Audit-Logged",
        content:
          "For CBN-grade accountability, every sensitive action (role edits, fee overrides, manual sweeps, moderation) is permanently recorded in the Immutable Audit Log. I'll stay in the bottom-right corner whenever you need a quick playbook!",
        pose: "/guide/ezinne-celebrate.webp",
        poseAlt: "Ezinne celebrating with the glowing Àjọṣe pot",
        selector: ".admin-tour-audit",
        ctaLabel: "Finish Orientation",
      },
    ];

    return coreSteps;
  }, [adminName, adminRole, isEventPartner, isSupportAuditor]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncViewport = () => setIsCompact(window.innerWidth < 1024);
    syncViewport();
    window.addEventListener("resize", syncViewport);
    return () => window.removeEventListener("resize", syncViewport);
  }, []);

  // Auto-open once for newly added admins on first login
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (hasAutoOpenedRef.current) return;

    const localSeen = localStorage.getItem(ADMIN_TOUR_STORAGE_KEY) === "true";
    if (!initialCompleted && !localSeen) {
      hasAutoOpenedRef.current = true;
      const t = setTimeout(() => {
        setStepIndex(0);
        setIsOpen(true);
      }, 650);
      return () => clearTimeout(t);
    }
  }, [initialCompleted]);

  // Listen for manual replay triggers from topbar or dock
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onReplay = () => {
      setStepIndex(0);
      setIsOpen(true);
    };
    window.addEventListener("ajose:replay-admin-ezinne-tour", onReplay);
    return () => window.removeEventListener("ajose:replay-admin-ezinne-tour", onReplay);
  }, []);

  const persistCompletion = useCallback(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(ADMIN_TOUR_STORAGE_KEY, "true");
    }
    fetch("/api/user/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminTourCompleted: true }),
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

  const activeStep = steps[stepIndex] || steps[0];

  useEffect(() => {
    if (!isOpen || typeof window === "undefined") {
      setSpotlight(null);
      return;
    }

    if (!activeStep.selector) {
      setSpotlight(null);
      return;
    }

    const measure = () => {
      const candidates = Array.from(
        document.querySelectorAll(activeStep.selector!)
      ) as HTMLElement[];
      // Pick the first visible matching element (desktop sidebar vs hidden mobile drawer)
      const visible = candidates.find((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      if (!visible) {
        setSpotlight(null);
        return;
      }
      const r = visible.getBoundingClientRect();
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
  }, [isOpen, stepIndex, activeStep.selector]);

  const getDesktopCardStyle = (): React.CSSProperties => {
    if (!spotlight || isCompact || typeof window === "undefined") return {};

    const cardWidth = Math.min(404, window.innerWidth - 32);
    const estTotalHeight = 445; // Ezinne pop-out + card body
    const safeMargin = 16;

    // If spotlight is in the topbar (like Ctrl+K omnisearch), anchor cleanly below it without clipping bottom
    if (spotlight.top < 90 && spotlight.left > 240) {
      const idealLeft = Math.max(
        safeMargin,
        Math.min(Math.max(288, spotlight.left + 12), window.innerWidth - cardWidth - safeMargin)
      );
      const idealTop = Math.max(
        safeMargin,
        Math.min(spotlight.top + spotlight.height + 16, window.innerHeight - estTotalHeight - safeMargin)
      );
      return {
        position: "fixed",
        left: `${idealLeft}px`,
        top: `${idealTop}px`,
        width: `${cardWidth}px`,
        maxHeight: `calc(100dvh - ${safeMargin * 2}px)`,
      };
    }

    // Otherwise spotlight is in the left admin sidebar -> anchor cleanly to its right, clamped within viewport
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
    };
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isCompact) return;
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
          aria-label="Ezinne Admin Ops v2 3D Orientation"
        >
          {/* Translucent Emerald Backdrop with Live SVG Spotlight Cutout */}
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
                <mask id="admin-ezinne-spotlight-mask">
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
                fill="rgba(7, 29, 20, 0.74)"
                mask="url(#admin-ezinne-spotlight-mask)"
              />
            </svg>
          </motion.div>

          {/* Animated Gold Spotlight Halo Ring */}
          {spotlight && (
            <motion.div
              key={`admin-halo-${activeStep.id}`}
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

          {/* Floating 3D Ezinne Admin Card */}
          <div
            className={
              !spotlight || isCompact
                ? "fixed inset-0 flex items-center justify-center p-3 sm:p-6 overflow-y-auto pointer-events-none"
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
              className="pointer-events-auto relative w-full max-w-[404px] my-auto overflow-y-auto no-scrollbar"
            >
              {/* Ezinne 3D Pop-Out (sized so Gele + card always fit inside viewport cleanly) */}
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
                <div className="absolute bottom-6 w-32 h-32 rounded-full bg-[#D4A843]/25 blur-2xl" />
                <img
                  src={activeStep.pose}
                  alt={activeStep.poseAlt}
                  className="relative h-32 sm:h-40 w-auto object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)]"
                />
              </motion.div>

              {/* Emerald & Gold Control Plane Card */}
              <div className="relative z-10 rounded-[24px] bg-gradient-to-b from-[#0E3D2B] to-[#082419] border border-[#D4A843]/60 shadow-[0_24px_60px_rgba(0,0,0,0.55)] pt-13 sm:pt-14 px-5 sm:px-6 pb-4 sm:pb-5 text-[#F3EEE3]">
                <button
                  type="button"
                  onClick={closeTour}
                  aria-label="Close admin orientation"
                  className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-[#F3EEE3]/10 hover:bg-[#F3EEE3]/20 flex items-center justify-center text-[#F3EEE3]/70 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4A843]/15 border border-[#D4A843]/40 text-[#D4A843] text-[10px] font-mono font-bold tracking-wider uppercase mb-3">
                  <Sparkles className="w-3 h-3" />
                  <span>{activeStep.badge}</span>
                </div>

                <h2 className="text-xl sm:text-2xl font-bold font-serif text-white tracking-tight leading-snug">
                  {activeStep.title}
                </h2>
                <p className="mt-2 text-sm text-[#F3EEE3]/85 leading-relaxed">
                  {activeStep.content}
                </p>

                {/* Progress dots */}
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

                {/* Navigation */}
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
                          (stepIndex === steps.length - 1 ? "Finish" : "Next Step")}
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
