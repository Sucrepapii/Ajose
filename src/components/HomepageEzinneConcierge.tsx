"use client";

import { useState, useEffect, useCallback, useRef } from "react";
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
  Send,
  Loader2,
  MessageCircle,
  Lock,
} from "lucide-react";
import type { EzinnePose } from "@/utils/ezinneKnowledge";

type PanelMode = "home" | "chat" | "tour";

interface ChatMessage {
  id: string;
  role: "user" | "ezinne";
  text: string;
  bullets?: string[];
  pose?: EzinnePose;
  inScope?: boolean;
  cta?: { label: string; href: string };
  followUps?: string[];
}

interface TourSlide {
  step: number;
  badge: string;
  title: string;
  copy: string;
  image: string;
  highlight: string;
}

const POPULAR_QUESTIONS = [
  { label: "How does Àjọṣe stop defaulters?", icon: "bank" as const },
  { label: "Is my BVN & real name private?", icon: "shield" as const },
  { label: "What are the platform fees?", icon: "fee" as const },
  { label: "How do Owambe Table Funds work?", icon: "party" as const },
];

const POSE_IMAGES: Record<EzinnePose, string> = {
  welcome: "/guide/ezinne-welcome.webp",
  bvn: "/guide/ezinne-bvn.webp",
  bank: "/guide/ezinne-bank.webp",
  celebrate: "/guide/ezinne-celebrate.webp",
};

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
    copy: "Connect your bank and authorize a Direct Debit mandate through Mono. On contribution day, Àjọṣe collects automatically with zero stories and zero late transfers.",
    image: "/guide/ezinne-bank.webp",
    highlight: "Works with GTBank, Zenith, Access, UBA, Kuda & more",
  },
  {
    step: 4,
    badge: "Step 4 of 4 • Payout Day",
    title: "Collect Your Full Pot, Turn by Turn",
    copy: "When your turn arrives, your full circle pot lands straight in your linked Nigerian bank account. Ready to start or join a circle?",
    image: "/guide/ezinne-celebrate.webp",
    highlight: "0% payout fee • Instant ledger receipts",
  },
];

const NUDGE_DISMISSED_KEY = "ajose_homepage_ezinne_nudge_dismissed_v1";

export function HomepageEzinneConcierge() {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<PanelMode>("home");
  const [tourIndex, setTourIndex] = useState(0);
  const [showNudge, setShowNudge] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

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

  useEffect(() => {
    if (mode === "chat") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isAsking, mode]);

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

  const openConcierge = useCallback(
    (focusChat = false) => {
      dismissNudge();
      setMode(focusChat && messages.length > 0 ? "chat" : "home");
      setIsOpen(true);
      if (focusChat) {
        setTimeout(() => inputRef.current?.focus(), 120);
      }
    },
    [dismissNudge, messages.length]
  );

  // Listen for tour/concierge triggers anywhere on marketing pages
  useEffect(() => {
    const onOpenTour = () => openTour();
    const onOpenHome = () => openConcierge(true);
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

  const askEzinne = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isAsking) return;

    if (question.toLowerCase().includes("30-second tour") || question.toLowerCase() === "take the 30-second tour") {
      openTour();
      return;
    }

    dismissNudge();
    setMode("chat");
    setInput("");
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: question,
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsAsking(true);

    try {
      const res = await fetch("/api/ezinne/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Please try asking again.");
      }

      const replyMsg: ChatMessage = {
        id: `e-${Date.now()}`,
        role: "ezinne",
        text: data.answer,
        bullets: Array.isArray(data.bullets) ? data.bullets : undefined,
        pose: data.pose || "welcome",
        inScope: data.inScope !== false,
        cta: data.cta,
        followUps: Array.isArray(data.followUps) ? data.followUps : undefined,
      };
      setMessages((prev) => [...prev, replyMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "ezinne",
          text: err?.message || "I couldn't process that right now. Please try asking about Àjọṣe again!",
          pose: "welcome",
          inScope: true,
        },
      ]);
    } finally {
      setIsAsking(false);
    }
  };

  const renderTopicIcon = (icon: "shield" | "bank" | "fee" | "party") => {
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
          aria-label="Ask Ezinne, Àjọṣe App Guide"
          className="pointer-events-auto w-[min(93vw,410px)] max-h-[82dvh] flex flex-col rounded-3xl bg-[#FAF7F0] border-2 border-[#D4A843]/55 shadow-[0_24px_60px_rgba(6,27,19,0.38)] overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200 text-[#0B3022]"
        >
          {/* Header */}
          <div className="bg-[#0B3022] text-[#F3EEE3] px-4 py-3.5 flex items-center justify-between gap-2 shrink-0 border-b border-[#D4A843]/25">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-9 h-9 rounded-full overflow-hidden border-2 border-[#D4A843] bg-[#072117] shrink-0">
                <Image
                  src="/guide/ezinne-avatar.webp"
                  alt="Ezinne, Àjọṣe Guide"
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
                    Àjọṣe Only
                  </span>
                </div>
                <p className="text-[11px] text-[#F3EEE3]/70 truncate">
                  {mode === "tour"
                    ? "30-Second Visual Walkthrough"
                    : "Ask any question about the Àjọṣe app"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {mode !== "home" && (
                <button
                  type="button"
                  onClick={() => setMode("home")}
                  className="px-2 py-1 rounded-lg text-[10px] font-mono font-bold text-[#D4A843] hover:bg-white/10 transition cursor-pointer"
                >
                  Menu
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close Ezinne guide"
                className="p-1.5 rounded-full hover:bg-white/10 text-[#F3EEE3]/80 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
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
                      Hi! Type any question about Àjọṣe below, tap a topic, or
                      take a quick 30-second tour.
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
                    Popular Àjọṣe Questions
                  </p>
                  {POPULAR_QUESTIONS.map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => askEzinne(q.label)}
                      className="w-full p-3 rounded-2xl bg-white border border-[#0B3022]/12 hover:border-[#D4A843] hover:shadow-xs transition text-left flex items-center justify-between gap-2.5 cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-[#0B3022] flex items-center justify-center shrink-0">
                          {renderTopicIcon(q.icon)}
                        </div>
                        <span className="text-xs font-bold text-[#0B3022] leading-snug">
                          {q.label}
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#0B3022]/40 group-hover:text-[#0B3022] shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  ))}
                </div>

                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMode("chat")}
                    className="w-full py-2 px-3 rounded-xl bg-[#0B3022]/5 hover:bg-[#0B3022]/10 text-xs font-bold text-[#0B3022] inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#B58927]" />
                    Resume your conversation ({messages.length} messages)
                  </button>
                )}
              </>
            )}

            {/* MODE 2: STRICTLY-SCOPED ÀJỌṢE Q&A CHAT */}
            {mode === "chat" && (
              <div className="space-y-3.5 animate-in fade-in duration-150">
                {messages.map((msg) =>
                  msg.role === "user" ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[84%] rounded-2xl rounded-br-md bg-[#0B3022] text-[#FAF7F0] px-3.5 py-2.5 text-xs font-semibold leading-relaxed shadow-xs">
                        {msg.text}
                      </div>
                    </div>
                  ) : (
                    <div key={msg.id} className="flex items-start gap-2.5">
                      <div className="relative w-8 h-8 rounded-full overflow-hidden border border-[#D4A843] bg-[#0B3022] shrink-0 mt-0.5">
                        <Image
                          src={POSE_IMAGES[msg.pose || "welcome"]}
                          alt="Ezinne"
                          fill
                          sizes="32px"
                          className="object-cover object-top"
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-2">
                        <div
                          className={`rounded-2xl rounded-tl-md p-3.5 text-xs leading-relaxed border shadow-xs space-y-2 ${
                            msg.inScope === false
                              ? "bg-amber-50/90 border-amber-300 text-[#0B3022]"
                              : "bg-white border-[#0B3022]/12 text-[#0B3022]"
                          }`}
                        >
                          {msg.inScope === false && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-200/70 text-[10px] font-mono font-extrabold uppercase text-amber-950">
                              <Lock className="w-2.5 h-2.5" />
                              Àjọṣe App Questions Only
                            </div>
                          )}
                          <p className="font-medium text-[#0B3022]/90">
                            {msg.text}
                          </p>
                          {msg.bullets && msg.bullets.length > 0 && (
                            <ul className="space-y-1 pt-1 border-t border-[#0B3022]/8">
                              {msg.bullets.map((b, i) => (
                                <li
                                  key={i}
                                  className="flex items-start gap-1.5 text-[11px] text-[#0B3022]/85"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                                  <span>{b}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {msg.cta && (
                            <div className="pt-1.5">
                              <Link
                                href={msg.cta.href}
                                onClick={() => setIsOpen(false)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] text-[11px] font-extrabold transition"
                              >
                                <span>{msg.cta.label}</span>
                                <ArrowRight className="w-3 h-3" />
                              </Link>
                            </div>
                          )}
                        </div>

                        {msg.followUps && msg.followUps.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {msg.followUps.map((fu) => (
                              <button
                                key={fu}
                                type="button"
                                disabled={isAsking}
                                onClick={() => askEzinne(fu)}
                                className="px-2.5 py-1 rounded-full bg-[#F3EEE3] hover:bg-[#D4A843]/25 border border-[#0B3022]/15 text-[11px] font-bold text-[#0B3022] transition cursor-pointer disabled:opacity-50"
                              >
                                {fu}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                )}

                {isAsking && (
                  <div className="flex items-center gap-2 text-xs text-[#0B3022]/65 pl-10">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B58927]" />
                    <span>Ezinne is checking Àjọṣe docs...</span>
                  </div>
                )}

                <div ref={chatEndRef} />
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
                    onClick={() => openConcierge(true)}
                    className="text-[11px] font-bold text-[#0B3022]/65 hover:text-[#0B3022] cursor-pointer"
                  >
                    Ask a question
                  </button>
                </div>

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

          {/* Sticky Strictly-Scoped Ask Ezinne Input Bar (Home & Chat modes) */}
          {mode !== "tour" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void askEzinne(input);
              }}
              className="p-3 bg-white border-t border-[#0B3022]/10 shrink-0 space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  maxLength={320}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={isAsking}
                  placeholder="Ask Ezinne anything about Àjọṣe..."
                  aria-label="Ask Ezinne a question about Àjọṣe"
                  className="flex-1 rounded-full bg-[#FAF7F0] border border-[#0B3022]/20 focus:border-[#D4A843] focus:outline-none focus:ring-2 focus:ring-[#D4A843]/40 px-3.5 py-2 text-base sm:text-xs text-[#0B3022] placeholder-[#0B3022]/45"
                />
                <button
                  type="submit"
                  disabled={isAsking || !input.trim()}
                  aria-label="Send question to Ezinne"
                  className="w-9 h-9 rounded-full bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] flex items-center justify-center shrink-0 transition disabled:opacity-40 cursor-pointer"
                >
                  {isAsking ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </div>
              <p className="text-[10px] text-[#0B3022]/50 text-center font-mono">
                Ezinne answers Àjọṣe app questions only • Zero data shared
              </p>
            </form>
          )}
        </div>
      )}

      {/* Subtle First-Visit Non-Blocking Speech Bubble */}
      {!isOpen && showNudge && (
        <div className="pointer-events-auto max-w-[245px] sm:max-w-[270px] rounded-2xl bg-[#0B3022] text-[#F3EEE3] border border-[#D4A843]/50 shadow-xl px-3.5 py-2.5 text-xs flex items-start gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <button
            type="button"
            onClick={() => openConcierge(true)}
            className="text-left leading-snug cursor-pointer flex-1"
          >
            <span className="font-bold text-[#D4A843]">Hi, I&apos;m Ezinne!</span>{" "}
            Ask me anything about Àjọṣe or tap for a 30-sec tour.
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
            openConcierge(true);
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
            Àjọṣe Q&amp;A &amp; Tour
          </span>
        </div>
      </button>
    </div>
  );
}
