"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  X,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  ShieldCheck,
  Landmark,
  Percent,
  PartyPopper,
  Compass,
  CheckCircle2,
  ChevronRight,
} from "lucide-react";

type PanelMode = "home" | "topic" | "tour";

interface QuickTopic {
  id: string;
  question: string;
  shortLabel: string;
  image: string;
  badge: string;
  answer: string;
  bullets: string[];
  ctaLabel: string;
  ctaHref: string;
  icon: "shield" | "bank" | "fee" | "party";
}

interface TourSlide {
  step: number;
  badge: string;
  title: string;
  copy: string;
  image: string;
  highlight: string;
}

const QUICK_TOPICS: QuickTopic[] = [
  {
    id: "defaulters",
    question: "How does Àjọṣe stop defaulters?",
    shortLabel: "Defaulter Protection",
    image: "/guide/ezinne-bank.webp",
    badge: "Zero-Chase Automation",
    answer:
      "Every member authorizes a bank Direct Debit mandate via Mono before payout turns begin. Contributions are collected automatically on schedule — plus early payout slots carry a 15% Defaulter Protection Reserve.",
    bullets: [
      "Automated NIBSS/Mono direct debit sweeps on due dates",
      "15% Defaulter Reserve covers shortfalls automatically",
      "Dynamic Trust Score (0–100) gates early turn positions",
    ],
    ctaLabel: "See How It Works",
    ctaHref: "/how-it-works",
    icon: "bank",
  },
  {
    id: "privacy",
    question: "Is my BVN & real name private?",
    shortLabel: "BVN & Alias Privacy",
    image: "/guide/ezinne-bvn.webp",
    badge: "NDPR Privacy-First",
    answer:
      "Yes! Other circle members and in-app chat ONLY see your chosen @alias — never your legal name. BVN verification runs inside your logged-in dashboard via Mono OTP, and Àjọṣe never stores your raw BVN.",
    bullets: [
      "Public @alias keeps your real name hidden from peers",
      "Mono OTP proof-of-possession blocks anyone checking your BVN",
      "Zero raw BVN storage — irreversible cryptographic hash only",
    ],
    ctaLabel: "Explore Security",
    ctaHref: "/security",
    icon: "shield",
  },
  {
    id: "fees",
    question: "What are the platform fees?",
    shortLabel: "Transparent Pricing",
    image: "/guide/ezinne-celebrate.webp",
    badge: "Fair & Transparent",
    answer:
      "Creating an account and starting circles is 100% free. A small processing fee applies only when a payout is disbursed — and Circle Organizers pay 0% on their own turn!",
    bullets: [
      "2% standard payout fee (drops to 1.5% via referral tier)",
      "0% platform fee for Circle Organizers on their own turn",
      "Zero hidden monthly subscriptions or maintenance charges",
    ],
    ctaLabel: "View Full Pricing",
    ctaHref: "/pricing",
    icon: "fee",
  },
  {
    id: "owambe",
    question: "How do Owambe Table Funds work?",
    shortLabel: "Owambe Squad Tables",
    image: "/guide/ezinne-celebrate.webp",
    badge: "Squad Split & Escrow",
    answer:
      "Going to an event with friends? Create a shared Table Fund (e.g. ₦50k Silver or ₦100k Gold VIP per person), share one squad link, and watch everyone's slot fill live with zero WhatsApp chasing.",
    bullets: [
      "Split group tables fairly with live progress tracking",
      "Every squad member pays their own share directly",
      "Official escrow & group payment partner for events",
    ],
    ctaLabel: "Explore Owambe Tables",
    ctaHref: "/owambe",
    icon: "party",
  },
];

const TOUR_SLIDES: TourSlide[] = [
  {
    step: 1,
    badge: "Step 1 of 4 • Welcome",
    title: "Meet Ezinne, Your Àjọṣe Guide",
    copy: "No more messy spreadsheets or chasing friends on WhatsApp. Àjọṣe turns traditional Nigerian Ajo / Esusu into a calm, automated, turn-by-turn experience.",
    image: "/guide/ezinne-welcome.webp",
    highlight: "Free to join • Set up in under 2 minutes",
  },
  {
    step: 2,
    badge: "Step 2 of 4 • Privacy & Trust",
    title: "Pick Your @Alias & Verify BVN via OTP",
    copy: "Choose a fun public @alias so peers never see your legal name. Once inside your dashboard, confirm your BVN in 30 seconds with a Mono OTP to unlock +30 Trust Score.",
    image: "/guide/ezinne-bvn.webp",
    highlight: "Raw BVN is never stored • NDPR compliant",
  },
  {
    step: 3,
    badge: "Step 3 of 4 • Autopilot",
    title: "Link Your Nigerian Bank Once",
    copy: "Connect your bank and authorize a Direct Debit mandate through Mono. On contribution day, Àjọṣe collects automatically — zero stories, zero late transfers.",
    image: "/guide/ezinne-bank.webp",
    highlight: "Works with GTBank, Zenith, Access, UBA, Kuda & more",
  },
  {
    step: 4,
    badge: "Step 4 of 4 • Payout Day",
    title: "Collect Your Full Pot, Turn by Turn",
    copy: "When your turn arrives, your full circle pot lands straight in your linked Nigerian bank account. Ready to start or join a circle?",
    image: "/guide/ezinne-celebrate.webp",
    highlight: "0% fee for Circle Organizers • Instant receipts",
  },
];

const NUDGE_DISMISSED_KEY = "ajose_homepage_ezinne_nudge_dismissed_v1";

export function HomepageEzinneConcierge() {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<PanelMode>("home");
  const [activeTopic, setActiveTopic] = useState<QuickTopic | null>(null);
  const [tourIndex, setTourIndex] = useState(0);
  const [showNudge, setShowNudge] = useState(false);

  // Subtle, non-blocking speech bubble 4s after landing on first visit
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (sessionStorage.getItem(NUDGE_DISMISSED_KEY) === "1") return;
    } catch {}

    const timer = setTimeout(() => {
      setShowNudge(true);
    }, 4000);
    return () => clearTimeout(timer);
  }, []);

  const dismissNudge = useCallback(() => {
    setShowNudge(false);
    try {
      sessionStorage.setItem(NUDGE_DISMISSED_KEY, "1");
    } catch {}
  }, []);

  const openTour = useCallback(() => {
    dismissNudge();
    setTourIndex(0);
    setMode("tour");
    setIsOpen(true);
  }, [dismissNudge]);

  const openConcierge = useCallback(() => {
    dismissNudge();
    setMode("home");
    setActiveTopic(null);
    setIsOpen(true);
  }, [dismissNudge]);

  // Listen for "Take Ezinne's 30-Second Tour" button clicks anywhere on marketing pages
  useEffect(() => {
    const onOpenTour = () => openTour();
    const onOpenHome = () => openConcierge();
    window.addEventListener("ajose:open-ezinne-preview", onOpenTour);
    window.addEventListener("ajose:open-ezinne-concierge", onOpenHome);
    return () => {
      window.removeEventListener("ajose:open-ezinne-preview", onOpenTour);
      window.removeEventListener("ajose:open-ezinne-concierge", onOpenHome);
    };
  }, [openTour, openConcierge]);

  // Close drawer on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const renderTopicIcon = (icon: QuickTopic["icon"]) => {
    switch (icon) {
      case "bank":
        return <Landmark className="w-4 h-4 text-[#D4A843]" />;
      case "shield":
        return <ShieldCheck className="w-4 h-4 text-[#D4A843]" />;
      case "fee":
        return <Percent className="w-4 h-4 text-[#D4A843]" />;
      case "party":
        return <PartyPopper className="w-4 h-4 text-[#D4A843]" />;
    }
  };

  const currentSlide = TOUR_SLIDES[tourIndex] || TOUR_SLIDES[0];

  return (
    <div className="fixed right-3 sm:right-5 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-end gap-2.5 pointer-events-none">
      {/* Expanded Viewport-Clamped Concierge Card */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Ask Ezinne — Àjọṣe Visitor Guide"
          className="pointer-events-auto w-[min(92vw,390px)] max-h-[82dvh] flex flex-col rounded-3xl bg-[#FAF7F0] border-2 border-[#D4A843]/55 shadow-[0_24px_60px_rgba(6,27,19,0.35)] overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200 text-[#0B3022]"
        >
          {/* Header */}
          <div className="bg-[#0B3022] text-[#F3EEE3] px-4 py-3.5 flex items-center justify-between gap-2 shrink-0 border-b border-[#D4A843]/25">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-9 h-9 rounded-full overflow-hidden border-2 border-[#D4A843] bg-[#072117] shrink-0">
                <Image
                  src="/guide/ezinne-avatar.webp"
                  alt="Ezinne — Àjọṣe Guide"
                  fill
                  sizes="36px"
                  className="object-cover object-top"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-extrabold leading-tight truncate">
                    Ezinne
                  </p>
                  <span className="px-1.5 py-0.5 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/40 text-[9px] font-mono font-bold uppercase text-[#D4A843]">
                    Àjọṣe Guide
                  </span>
                </div>
                <p className="text-[11px] text-[#F3EEE3]/70 truncate">
                  {mode === "tour"
                    ? "30-Second Visual Walkthrough"
                    : mode === "topic" && activeTopic
                    ? activeTopic.shortLabel
                    : "Ask anything about Àjọṣe"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close Ezinne guide"
              className="p-1.5 rounded-full hover:bg-white/10 text-[#F3EEE3]/80 hover:text-white transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3.5">
            {/* MODE 1: HOME MENU */}
            {mode === "home" && (
              <>
                <div className="rounded-2xl bg-gradient-to-br from-[#0B3022] to-[#124532] p-3.5 text-[#F3EEE3] flex items-center gap-3">
                  <div className="relative w-16 h-20 shrink-0 rounded-xl overflow-hidden bg-[#072117]/60 border border-[#D4A843]/30">
                    <Image
                      src="/guide/ezinne-welcome.webp"
                      alt="Ezinne waving welcome"
                      fill
                      sizes="64px"
                      className="object-contain object-top"
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-xs font-bold leading-snug">
                      Welcome to Àjọṣe! Tap a question below or take a quick
                      30-second tour.
                    </p>
                    <button
                      type="button"
                      onClick={openTour}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#D4A843] hover:bg-[#e0b654] text-[#0B3022] text-[11px] font-extrabold transition cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      30-Second Visual Tour
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-[10px] font-mono font-extrabold uppercase tracking-widest text-[#0B3022]/55 px-1">
                    Popular Questions
                  </p>
                  {QUICK_TOPICS.map((topic) => (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => {
                        setActiveTopic(topic);
                        setMode("topic");
                      }}
                      className="w-full p-3 rounded-2xl bg-white border border-[#0B3022]/12 hover:border-[#D4A843] hover:shadow-xs transition text-left flex items-center justify-between gap-2.5 cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-[#0B3022] flex items-center justify-center shrink-0">
                          {renderTopicIcon(topic.icon)}
                        </div>
                        <span className="text-xs font-bold text-[#0B3022] leading-snug">
                          {topic.question}
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#0B3022]/40 group-hover:text-[#0B3022] shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  ))}
                </div>

                <div className="pt-1 flex items-center gap-2">
                  <Link
                    href="/signup"
                    onClick={() => setIsOpen(false)}
                    className="flex-1 py-2.5 px-4 rounded-full bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                  >
                    <span>Start Free Account</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    href="/login"
                    onClick={() => setIsOpen(false)}
                    className="py-2.5 px-3.5 rounded-full bg-white border border-[#0B3022]/15 hover:border-[#0B3022]/40 text-[#0B3022] text-xs font-bold transition"
                  >
                    Log In
                  </Link>
                </div>
              </>
            )}

            {/* MODE 2: TOPIC ANSWER */}
            {mode === "topic" && activeTopic && (
              <div className="space-y-3.5 animate-in fade-in duration-150">
                <button
                  type="button"
                  onClick={() => {
                    setMode("home");
                    setActiveTopic(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0B3022]/70 hover:text-[#0B3022] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  All Questions
                </button>

                <div className="rounded-2xl bg-[#0B3022] p-3 flex items-center justify-center h-36 sm:h-40 relative overflow-hidden">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(212,168,67,0.22),transparent_70%)]" />
                  <div className="relative w-full h-full">
                    <Image
                      src={activeTopic.image}
                      alt={activeTopic.shortLabel}
                      fill
                      sizes="320px"
                      className="object-contain object-top"
                    />
                  </div>
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#D4A843] text-[#0B3022] font-mono text-[10px] font-extrabold uppercase">
                    {activeTopic.badge}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-extrabold text-[#0B3022]">
                    {activeTopic.question}
                  </h3>
                  <p className="text-xs text-[#0B3022]/80 leading-relaxed mt-1.5">
                    {activeTopic.answer}
                  </p>
                </div>

                <ul className="space-y-1.5 bg-white rounded-2xl border border-[#0B3022]/10 p-3">
                  {activeTopic.bullets.map((b, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-xs text-[#0B3022]/85"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex items-center gap-2 pt-0.5">
                  <Link
                    href={activeTopic.ctaHref}
                    onClick={() => setIsOpen(false)}
                    className="flex-1 py-2.5 px-4 rounded-full bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                  >
                    <span>{activeTopic.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    href="/signup"
                    onClick={() => setIsOpen(false)}
                    className="py-2.5 px-3.5 rounded-full bg-[#D4A843] hover:bg-[#e0b654] text-[#0B3022] text-xs font-extrabold transition"
                  >
                    Sign Up
                  </Link>
                </div>
              </div>
            )}

            {/* MODE 3: 4-SLIDE INTERACTIVE PREVIEW TOUR */}
            {mode === "tour" && (
              <div className="space-y-3.5 animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-extrabold uppercase tracking-wider text-[#B58927]">
                    {currentSlide.badge}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMode("home")}
                    className="text-[11px] font-bold text-[#0B3022]/65 hover:text-[#0B3022] cursor-pointer"
                  >
                    Ask a question
                  </button>
                </div>

                {/* Progress dots */}
                <div className="grid grid-cols-4 gap-1.5">
                  {TOUR_SLIDES.map((s, idx) => (
                    <button
                      key={s.step}
                      type="button"
                      onClick={() => setTourIndex(idx)}
                      aria-label={`Go to step ${s.step}`}
                      className={`h-1.5 rounded-full transition-colors cursor-pointer ${
                        idx <= tourIndex ? "bg-[#D4A843]" : "bg-[#0B3022]/15"
                      }`}
                    />
                  ))}
                </div>

                {/* Ezinne 3D Visual Stage (clamped so Gele never clips) */}
                <div className="rounded-2xl bg-gradient-to-b from-[#0B3022] to-[#071F16] p-3 h-40 sm:h-44 relative overflow-hidden border border-[#D4A843]/30">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(212,168,67,0.24),transparent_70%)]" />
                  <div className="relative w-full h-full">
                    <Image
                      src={currentSlide.image}
                      alt={currentSlide.title}
                      fill
                      sizes="340px"
                      className="object-contain object-top"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-base font-extrabold text-[#0B3022] leading-snug">
                    {currentSlide.title}
                  </h3>
                  <p className="text-xs text-[#0B3022]/80 leading-relaxed">
                    {currentSlide.copy}
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                    <Sparkles className="w-3 h-3 text-[#B58927]" />
                    {currentSlide.highlight}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={tourIndex === 0}
                    onClick={() => setTourIndex((i) => Math.max(0, i - 1))}
                    className="px-3.5 py-2.5 rounded-full bg-white border border-[#0B3022]/15 text-xs font-bold text-[#0B3022] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>

                  {tourIndex < TOUR_SLIDES.length - 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setTourIndex((i) =>
                          Math.min(TOUR_SLIDES.length - 1, i + 1)
                        )
                      }
                      className="flex-1 py-2.5 px-4 rounded-full bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <span>Next Step</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <Link
                      href="/signup"
                      onClick={() => setIsOpen(false)}
                      className="flex-1 py-2.5 px-4 rounded-full bg-[#D4A843] hover:bg-[#e0b654] text-[#0B3022] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition shadow-sm"
                    >
                      <span>Create Free Account</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtle First-Visit Non-Blocking Speech Bubble */}
      {!isOpen && showNudge && (
        <div className="pointer-events-auto max-w-[240px] sm:max-w-[265px] rounded-2xl bg-[#0B3022] text-[#F3EEE3] border border-[#D4A843]/50 shadow-xl px-3.5 py-2.5 text-xs flex items-start gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <button
            type="button"
            onClick={openTour}
            className="text-left leading-snug cursor-pointer flex-1"
          >
            <span className="font-bold text-[#D4A843]">Hi, I&apos;m Ezinne!</span>{" "}
            New to Àjọṣe? Tap for a 30-sec tour.
          </button>
          <button
            type="button"
            onClick={dismissNudge}
            aria-label="Dismiss greeting"
            className="text-[#F3EEE3]/60 hover:text-white p-0.5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Always-Visible Floating "Ask Ezinne" Pill */}
      <button
        type="button"
        onClick={() => {
          if (isOpen) {
            setIsOpen(false);
          } else {
            openConcierge();
          }
        }}
        aria-label={isOpen ? "Close Ezinne Guide" : "Ask Ezinne"}
        className="pointer-events-auto group inline-flex items-center gap-2.5 pl-1.5 pr-3.5 sm:pr-4 py-1.5 rounded-full bg-[#0B3022] hover:bg-[#124532] text-[#F3EEE3] border-2 border-[#D4A843]/75 shadow-[0_12px_30px_rgba(6,27,19,0.35)] transition-all hover:scale-[1.03] active:scale-95 cursor-pointer"
      >
        <div className="relative w-10 h-10 rounded-full overflow-hidden border border-[#D4A843] bg-[#072117] shrink-0">
          <Image
            src="/guide/ezinne-avatar.webp"
            alt="Ezinne"
            fill
            sizes="40px"
            className="object-cover object-top"
          />
          <span className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0B3022]" />
        </div>
        <div className="text-left leading-tight">
          <span className="block text-xs font-extrabold text-[#F3EEE3]">
            Ask Ezinne
          </span>
          <span className="hidden sm:block text-[10px] font-mono text-[#D4A843]">
            30-sec tour &amp; FAQ
          </span>
        </div>
      </button>
    </div>
  );
}
