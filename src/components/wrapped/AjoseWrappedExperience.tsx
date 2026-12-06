"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Download,
  Eye,
  EyeOff,
  Flame,
  Pause,
  Play,
  Share2,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import type { AjoseWrappedData } from "@/utils/wrappedEngine";
import {
  renderWrappedPosterBlob,
  type ShareCardFormat,
} from "@/components/wrapped/WrappedShareCardCanvas";

function formatNaira(amount: number): string {
  return `₦${Math.round(amount || 0).toLocaleString("en-NG")}`;
}

function AnimatedNairaCounter({ target }: { target: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const duration = 950;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  return <span>{formatNaira(display)}</span>;
}

export function AjoseWrappedExperience({
  initialData,
  isSuperAdminPreview,
  demoMode,
}: {
  initialData: AjoseWrappedData;
  isSuperAdminPreview: boolean;
  demoMode?: boolean;
}) {
  const router = useRouter();
  const [data] = useState<AjoseWrappedData>(initialData);

  // Build ordered slide IDs (8 full slides for active savers; 3 celebratory slides for brand-new 0-activity savers)
  const slideKeys = useMemo(() => {
    if (data.isLowActivity) {
      return ["welcome", "readiness", "share"] as const;
    }
    return [
      "welcome",
      "stacked",
      "payout",
      "discipline",
      "rhythm",
      "tribe",
      "persona",
      "share",
    ] as const;
  }, [data.isLowActivity]);

  const totalSlides = slideKeys.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  // User confirmed: Hide ₦ Amounts defaults to OFF (shows full Naira totals unless toggled)
  const [hideAmounts, setHideAmounts] = useState(false);
  const [exporting, setExporting] = useState<ShareCardFormat | "share" | null>(null);

  const touchStartX = useRef<number | null>(null);
  const currentSlide = slideKeys[index];
  const isFinalSlide = currentSlide === "share";

  const goNext = useCallback(() => {
    setIndex((i) => (i < totalSlides - 1 ? i + 1 : i));
  }, [totalSlides]);

  const goPrev = useCallback(() => {
    setIndex((i) => (i > 0 ? i - 1 : i));
  }, []);

  // Auto-advance every 7.5s except on the final share slide or when paused
  useEffect(() => {
    if (paused || isFinalSlide) return;
    const timer = setTimeout(() => {
      goNext();
    }, 7500);
    return () => clearTimeout(timer);
  }, [index, paused, isFinalSlide, goNext]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") goNext();
      else if (e.key === "ArrowLeft") goPrev();
      else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === "Escape") {
        router.push("/dashboard");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, router]);

  const trackShare = () => {
    fetch("/api/wrapped", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ year: data.year }),
    }).catch(() => {});
  };

  const handleDownload = async (format: ShareCardFormat) => {
    setExporting(format);
    try {
      const blob = await renderWrappedPosterBlob(data, { format, hideAmounts });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ajose-wrapped-${data.year}-${format}.png`;
      a.click();
      URL.revokeObjectURL(url);
      trackShare();
      toast.success(
        format === "story"
          ? "9:16 WhatsApp / IG Story poster downloaded!"
          : "1:1 Square poster downloaded!"
      );
    } catch (err: any) {
      toast.error(err.message || "Could not generate image.");
    } finally {
      setExporting(null);
    }
  };

  const handleNativeShare = async () => {
    setExporting("share");
    try {
      const blob = await renderWrappedPosterBlob(data, { format: "story", hideAmounts });
      const file = new File([blob], `ajose-wrapped-${data.year}.png`, { type: "image/png" });
      const shareText = hideAmounts
        ? `My ${data.year} Àjọṣe Wrapped is here! I earned the "${data.persona.title}" badge with ${data.discipline.onTimeRate}% on-time sweeps. Turn by turn, no wahala. Join my circle: https://ajose.ng/signup?ref=${data.member.referralCode}`
        : `My ${data.year} Àjọṣe Wrapped is here! I stacked ${formatNaira(data.savings.totalSaved)} with ${data.discipline.onTimeRate}% on-time sweeps and unlocked "${data.persona.title}". Turn by turn, no wahala: https://ajose.ng/signup?ref=${data.member.referralCode}`;

      if (typeof navigator !== "undefined" && navigator.share) {
        const shareData: ShareData = {
          title: `My ${data.year} Àjọṣe Wrapped`,
          text: shareText,
          files:
            typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })
              ? [file]
              : undefined,
        };
        await navigator.share(shareData);
        trackShare();
        toast.success("Shared Your Àjọṣe Wrapped!");
      } else {
        // Fallback: download PNG + copy caption to clipboard
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ajose-wrapped-${data.year}-story.png`;
        a.click();
        URL.revokeObjectURL(url);
        await navigator.clipboard?.writeText(shareText).catch(() => {});
        trackShare();
        toast.success("Poster downloaded & share caption copied!");
      }
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        toast.error("Could not share right now — try Download PNG instead.");
      }
    } finally {
      setExporting(null);
    }
  };

  const maxMonthAmt = Math.max(1, ...data.rhythm.monthlySeries.map((m) => m.amount));

  return (
    <div className="fixed inset-0 z-50 bg-[#051811] text-[#FAF7F0] flex flex-col items-center justify-center overflow-hidden select-none">
      {/* Ambient Desktop Background Aura */}
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            "radial-gradient(circle at 50% 28%, rgba(212,168,67,0.18), transparent 52%), radial-gradient(circle at 20% 80%, rgba(16,122,82,0.28), transparent 50%)",
        }}
      />

      {/* Super Admin Preview Ribbon */}
      {isSuperAdminPreview && (
        <div className="relative z-30 w-full bg-[#D4A843] text-[#0B3022] px-3 py-1.5 flex flex-wrap items-center justify-center gap-2 sm:gap-4 text-[11px] font-mono font-extrabold">
          <span>SUPER ADMIN PREVIEW • LIVE FOR MEMBERS IN DEC 2027+</span>
          <div className="flex items-center gap-1.5">
            <Link
              href={`/dashboard/wrapped?preview=1&year=${data.year}`}
              className={`px-2 py-0.5 rounded-full border border-[#0B3022]/30 ${
                !demoMode ? "bg-[#0B3022] text-[#D4A843]" : "bg-white/40 text-[#0B3022]"
              }`}
            >
              My Real Data
            </Link>
            <Link
              href={`/dashboard/wrapped?preview=1&demo=1&year=${data.year}`}
              className={`px-2 py-0.5 rounded-full border border-[#0B3022]/30 ${
                demoMode ? "bg-[#0B3022] text-[#D4A843]" : "bg-white/40 text-[#0B3022]"
              }`}
            >
              Sample Odogwu Preview
            </Link>
            <Link
              href="/admin"
              className="px-2 py-0.5 rounded-full bg-[#0B3022]/15 hover:bg-[#0B3022]/25 text-[#0B3022]"
            >
              Admin Console
            </Link>
          </div>
        </div>
      )}

      {/* Main Story Frame (Full viewport on mobile, sleek 9:16 phone theater on desktop) */}
      <div
        className="relative z-20 w-full flex-1 sm:flex-initial sm:w-[420px] sm:h-[min(820px,calc(100dvh-56px))] sm:rounded-[34px] sm:border sm:border-[#D4A843]/35 bg-gradient-to-b from-[#0B3022] via-[#0E3A2A] to-[#072118] shadow-2xl overflow-hidden flex flex-col"
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
          const diff = endX - touchStartX.current;
          touchStartX.current = null;
          if (diff < -45) goNext();
          else if (diff > 45) goPrev();
        }}
      >
        {/* Subtle Ankara Corner Geometry */}
        <svg
          className="pointer-events-none absolute top-0 right-0 w-44 h-44 opacity-[0.07]"
          viewBox="0 0 160 160"
          fill="none"
        >
          <path d="M160 0L0 160M160 28L28 160M160 56L56 160M160 84L84 160" stroke="#D4A843" strokeWidth="2" />
        </svg>
        <svg
          className="pointer-events-none absolute bottom-0 left-0 w-44 h-44 opacity-[0.07]"
          viewBox="0 0 160 160"
          fill="none"
        >
          <path d="M0 160L160 0M0 132L132 0M0 104L104 0M0 76L76 0" stroke="#D4A843" strokeWidth="2" />
        </svg>

        {/* Top Progress Bars + Controls */}
        <div className="relative z-30 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2 space-y-3">
          <div className="flex items-center gap-1.5">
            {slideKeys.map((k, idx) => (
              <button
                key={k}
                type="button"
                aria-label={`Jump to slide ${idx + 1}`}
                onClick={() => setIndex(idx)}
                className="flex-1 h-1 rounded-full bg-white/20 overflow-hidden cursor-pointer"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    idx < index
                      ? "w-full bg-[#D4A843]"
                      : idx === index
                      ? "w-full bg-gradient-to-r from-[#E8C56C] to-[#D4A843]"
                      : "w-0"
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Image
                src="/ajose-brand-pot.png"
                alt="Àjọṣe"
                width={22}
                height={22}
                className="w-5 h-5 object-contain"
              />
              <span className="font-serif font-bold text-sm tracking-tight text-[#FAF7F0]">
                Àjọ<span className="text-[#D4A843]">ṣe</span>{" "}
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#D4A843]/90 ml-1">
                  {data.year} Wrapped
                </span>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {!isFinalSlide && (
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? "Resume story" : "Pause story"}
                  className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#FAF7F0] transition cursor-pointer"
                >
                  {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
              )}
              <Link
                href="/dashboard"
                aria-label="Close Wrapped"
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#FAF7F0] transition"
              >
                <X className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

        {/* Interactive Left / Right Tap Zones on non-share slides */}
        {!isFinalSlide && (
          <>
            <button
              type="button"
              aria-label="Previous slide"
              onClick={goPrev}
              className="absolute inset-y-24 left-0 w-1/3 z-20 cursor-pointer bg-transparent"
            />
            <button
              type="button"
              aria-label="Next slide"
              onClick={goNext}
              className="absolute inset-y-24 right-0 w-2/3 z-20 cursor-pointer bg-transparent"
            />
          </>
        )}

        {/* Animated Slide Content */}
        <div className="relative z-10 flex-1 flex flex-col justify-center px-6 pb-8 overflow-y-auto no-scrollbar">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentSlide}
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.98 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="w-full"
            >
              {/* SLIDE 1: OPENING SPLASH */}
              {currentSlide === "welcome" && (
                <div className="text-center space-y-6 py-4">
                  <div className="relative mx-auto w-32 h-32 flex items-center justify-center">
                    <div className="absolute inset-0 rounded-full bg-[#D4A843]/25 blur-2xl animate-pulse" />
                    <div className="relative w-28 h-28 rounded-full bg-[#0B3022] border-2 border-[#D4A843]/60 flex items-center justify-center shadow-2xl">
                      <Image
                        src="/ajose-brand-pot.png"
                        alt="Àjọṣe Pot"
                        width={76}
                        height={76}
                        className="w-18 h-18 object-contain drop-shadow-lg"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm sm:text-base text-[#FAF7F0]/85 font-medium">
                      Hey <span className="text-[#D4A843] font-bold">{data.member.alias}</span>,{" "}
                      {data.year} was a movie.
                    </p>
                    <h1 className="text-4xl sm:text-[42px] font-serif font-extrabold leading-[1.08] tracking-tight text-white">
                      Your {data.year}{" "}
                      <span className="text-[#D4A843]">Àjọṣe</span> Wrapped
                    </h1>
                    <p className="text-sm italic font-serif text-[#FAF7F0]/75 pt-1">
                      Turn by turn, no wahala.
                    </p>
                  </div>

                  <div className="pt-4 relative z-30">
                    <button
                      type="button"
                      onClick={goNext}
                      className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-gradient-to-r from-[#E6C265] to-[#C8962E] text-[#0B3022] font-extrabold text-sm shadow-xl hover:brightness-105 transition cursor-pointer"
                    >
                      <span>Tap to unwrap</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* LOW-ACTIVITY SLIDE 2: READINESS */}
              {currentSlide === "readiness" && (
                <div className="text-center space-y-6 py-4">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/40 text-[#D4A843] font-mono text-[11px] font-bold uppercase tracking-widest">
                    <Sparkles className="w-3.5 h-3.5" /> Welcome to the Tribe
                  </span>
                  <h2 className="text-3xl font-serif font-extrabold leading-tight text-white">
                    You joined the movement in {data.member.joinedYear}.
                  </h2>
                  <div className="rounded-3xl bg-white/6 border border-[#D4A843]/30 p-6 space-y-3">
                    <p className="text-xs font-mono uppercase tracking-widest text-[#D4A843]">
                      Trust Score Standing
                    </p>
                    <p className="text-5xl font-black font-mono text-white">
                      {data.member.creditScore}
                      <span className="text-lg text-white/50">/100</span>
                    </p>
                    <p className="text-xs text-[#FAF7F0]/75">
                      {data.member.bvnVerified
                        ? "BVN verified — you are ready to stack heavy in " + (data.year + 1) + "."
                        : "Verify your BVN & bank mandate to unlock automated circles in " + (data.year + 1) + "."}
                    </p>
                  </div>
                </div>
              )}

              {/* SLIDE 2: TOTAL YOU STACKED */}
              {currentSlide === "stacked" && (
                <div className="text-center space-y-5 py-4">
                  <p className="text-sm sm:text-base text-[#FAF7F0]/80 font-medium">
                    You didn&apos;t just talk — you stacked.
                  </p>

                  <div className="text-[44px] sm:text-5xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-[#FFFDF7] via-[#F5DF9B] to-[#D4A843] leading-none py-1">
                    <AnimatedNairaCounter target={data.savings.totalSaved} />
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-gradient-to-r from-[#E6C265] to-[#C8962E] text-[#0B3022] font-extrabold text-xs shadow-md">
                      ★ Top {data.savings.percentileTopPct}% of Àjọṣe Savers
                    </span>

                    {data.savings.yoyGrowthPct !== null && data.savings.yoyGrowthPct > 0 && (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 font-mono font-bold text-xs">
                        <TrendingUp className="w-3.5 h-3.5" />+{data.savings.yoyGrowthPct}% vs{" "}
                        {data.year - 1}
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-[#FAF7F0]/75">
                    {data.savings.contributionCount} automated sweeps • Zero stories
                  </p>

                  {/* Decorative emerald-gold rising bar visual */}
                  <div className="pt-4 flex items-end justify-center gap-2 h-24 px-4">
                    {[28, 42, 36, 58, 48, 66, 60, 78, 72, 92, 100].map((h, i) => (
                      <motion.div
                        key={i}
                        initial={{ height: 6 }}
                        animate={{ height: `${h}%` }}
                        transition={{ delay: 0.1 + i * 0.04, duration: 0.5 }}
                        className={`flex-1 rounded-t-md ${
                          i >= 9
                            ? "bg-gradient-to-t from-[#D4A843]/40 to-[#E8C56C]"
                            : "bg-gradient-to-t from-emerald-500/20 to-emerald-400/80"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* SLIDE 3: YOUR PAYOUT DAY */}
              {currentSlide === "payout" && (
                <div className="text-center space-y-5 py-4">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4A843]/15 border border-[#D4A843]/35 text-[#D4A843] font-mono text-[11px] font-bold uppercase tracking-widest">
                    Payout Spotlight
                  </span>

                  {data.payouts.payoutCount > 0 ? (
                    <>
                      <p className="text-sm text-[#FAF7F0]/80">
                        When your turn came, it landed clean.
                      </p>
                      <div className="text-4xl sm:text-5xl font-black text-white tracking-tight">
                        <AnimatedNairaCounter target={data.payouts.totalPayouts} />
                      </div>
                      <p className="text-xs font-mono uppercase tracking-wider text-[#D4A843]">
                        Total Payouts Received ({data.payouts.payoutCount}{" "}
                        {data.payouts.payoutCount === 1 ? "Pot" : "Pots"})
                      </p>

                      <div className="rounded-3xl bg-white/6 border border-[#D4A843]/35 p-5 text-left space-y-2 mt-2">
                        <p className="text-[11px] font-mono uppercase tracking-wider text-[#D4A843] font-bold">
                          Biggest Single Pot
                        </p>
                        <p className="text-2xl font-black text-white">
                          {formatNaira(data.payouts.biggestPayoutAmount)}
                        </p>
                        <p className="text-xs text-[#FAF7F0]/80 font-semibold">
                          {data.payouts.biggestPayoutCircle}
                          {data.payouts.biggestPayoutDate ? ` • ${data.payouts.biggestPayoutDate}` : ""}
                        </p>
                        <p className="text-[11px] text-emerald-300 pt-1">
                          Straight to your {data.member.bankName} account — zero stories.
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <h2 className="text-3xl font-serif font-extrabold text-white">
                        Your pot is loading cleanly.
                      </h2>
                      <div className="rounded-3xl bg-white/6 border border-[#D4A843]/35 p-6 space-y-2">
                        <p className="text-xs text-[#FAF7F0]/80 leading-relaxed">
                          You stayed consistent through every cycle in {data.year}.
                          {data.payouts.nextScheduledCircle
                            ? ` Watch out for your turn in ${data.payouts.nextScheduledCircle}!`
                            : ` Your next payout turn is going straight to ${data.member.bankName}.`}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* SLIDE 4: ZERO-WAHALA DISCIPLINE */}
              {currentSlide === "discipline" && (
                <div className="text-center space-y-5 py-4">
                  <p className="text-sm text-[#FAF7F0]/80 font-medium">Your word is your bond.</p>

                  {/* Circular Gold Ring Gauge */}
                  <div className="relative mx-auto w-44 h-44 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                      <circle
                        cx="60"
                        cy="60"
                        r="50"
                        fill="none"
                        stroke="rgba(255,255,255,0.12)"
                        strokeWidth="10"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="50"
                        fill="none"
                        stroke="#D4A843"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={`${Math.round((data.discipline.onTimeRate / 100) * 314)} 314`}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-4xl font-black font-mono text-white">
                        {data.discipline.onTimeRate}%
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-widest text-[#D4A843] mt-0.5">
                        On-Time Sweeps
                      </span>
                    </div>
                  </div>

                  {data.discipline.isZeroDefaultHero && (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 text-xs font-extrabold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Zero-Default Hero
                    </span>
                  )}

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div className="rounded-2xl bg-white/6 border border-white/10 p-4">
                      <p className="text-[10px] font-mono uppercase text-[#D4A843] font-bold">
                        Best Streak
                      </p>
                      <p className="text-2xl font-black text-white mt-1 flex items-center justify-center gap-1">
                        <Flame className="w-5 h-5 text-[#D4A843]" />
                        {data.discipline.longestStreak}
                      </p>
                      <p className="text-[11px] text-white/60">clean debits in a row</p>
                    </div>
                    <div className="rounded-2xl bg-white/6 border border-white/10 p-4">
                      <p className="text-[10px] font-mono uppercase text-[#D4A843] font-bold">
                        Trust Score
                      </p>
                      <p className="text-2xl font-black text-white mt-1">
                        {data.member.creditScore}
                        <span className="text-xs text-white/50">/100</span>
                      </p>
                      <p className="text-[11px] text-white/60">{data.member.trustTier}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* SLIDE 5: YOUR SAVING RHYTHM */}
              {currentSlide === "rhythm" && (
                <div className="space-y-5 py-4">
                  <div className="text-center space-y-1.5">
                    <p className="text-sm text-[#FAF7F0]/80">Your money moved on your terms.</p>
                    <h2 className="text-3xl font-serif font-extrabold text-white">
                      Peak Month: <span className="text-[#D4A843]">{data.rhythm.peakMonthName}</span>
                    </h2>
                    <p className="text-xs font-mono text-emerald-300 font-bold">
                      {formatNaira(data.rhythm.peakMonthAmount)} stacked • Favorite cadence:{" "}
                      {data.rhythm.favoriteFrequency}
                    </p>
                  </div>

                  {/* 12-Month Jan-Dec Bar Pulse */}
                  <div className="rounded-3xl bg-white/6 border border-[#D4A843]/25 p-5">
                    <div className="flex items-end justify-between gap-1.5 h-36">
                      {data.rhythm.monthlySeries.map((pt) => {
                        const pct = Math.max(pt.amount > 0 ? 12 : 4, Math.round((pt.amount / maxMonthAmt) * 100));
                        const isPeak = pt.monthFull === data.rhythm.peakMonthName && pt.amount > 0;
                        return (
                          <div key={pt.monthShort} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                            <div
                              style={{ height: `${pct}%` }}
                              className={`w-full rounded-t-md transition-all ${
                                isPeak
                                  ? "bg-gradient-to-t from-[#C8962E] to-[#F3D785] shadow-[0_0_12px_rgba(212,168,67,0.65)]"
                                  : pt.amount > 0
                                  ? "bg-emerald-400/75"
                                  : "bg-white/15"
                              }`}
                            />
                            <span
                              className={`text-[9px] font-mono ${
                                isPeak ? "text-[#D4A843] font-extrabold" : "text-white/55"
                              }`}
                            >
                              {pt.monthShort.slice(0, 1)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* SLIDE 6: YOUR CIRCLES & TRIBE */}
              {currentSlide === "tribe" && (
                <div className="text-center space-y-5 py-4">
                  <p className="text-sm text-[#FAF7F0]/80">Wealth travels faster together.</p>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-3xl bg-white/6 border border-[#D4A843]/30 p-5">
                      <Users className="w-5 h-5 text-[#D4A843] mx-auto mb-2" />
                      <p className="text-4xl font-black text-white">{data.tribe.circlesCount}</p>
                      <p className="text-[11px] font-mono uppercase tracking-wider text-white/70 mt-1">
                        {data.tribe.circlesCount === 1 ? "Circle" : "Circles"}
                      </p>
                    </div>
                    <div className="rounded-3xl bg-white/6 border border-[#D4A843]/30 p-5">
                      <Sparkles className="w-5 h-5 text-emerald-300 mx-auto mb-2" />
                      <p className="text-4xl font-black text-white">{data.tribe.coSaversCount}</p>
                      <p className="text-[11px] font-mono uppercase tracking-wider text-white/70 mt-1">
                        Co-Savers Pooled
                      </p>
                    </div>
                  </div>

                  {data.tribe.topCircleName && (
                    <div className="rounded-2xl bg-white/6 border border-white/10 p-4">
                      <p className="text-[10px] font-mono uppercase tracking-widest text-[#D4A843] font-bold">
                        Your MVP Circle
                      </p>
                      <p className="text-lg font-extrabold text-white mt-1 truncate">
                        {data.tribe.topCircleName}
                      </p>
                    </div>
                  )}

                  {data.tribe.isOrganizer && (
                    <div className="rounded-2xl bg-[#D4A843]/15 border border-[#D4A843]/40 p-4">
                      <p className="text-xs font-extrabold text-[#D4A843] flex items-center justify-center gap-1.5">
                        <Crown className="w-4 h-4" />
                        You led {data.tribe.organizedCirclesCount}{" "}
                        {data.tribe.organizedCirclesCount === 1 ? "circle" : "circles"} as Organizer
                      </p>
                      {data.tribe.estimatedOrganizerEarnings > 0 && (
                        <p className="text-xs text-[#FAF7F0]/85 mt-1">
                          Organizer rewards pool: {formatNaira(data.tribe.estimatedOrganizerEarnings)}
                        </p>
                      )}
                    </div>
                  )}

                  {(data.tribe.chatMessagesCount > 0 || data.tribe.referralsCount > 0) && (
                    <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono">
                      {data.tribe.chatMessagesCount > 0 && (
                        <span className="px-3 py-1 rounded-full bg-white/10 text-[#FAF7F0]/85">
                          💬 {data.tribe.chatMessagesCount} circle chats
                        </span>
                      )}
                      {data.tribe.referralsCount > 0 && (
                        <span className="px-3 py-1 rounded-full bg-white/10 text-[#D4A843]">
                          🎁 {data.tribe.referralsCount} friends invited
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* SLIDE 7: SAVER PERSONA (MATCHES MOCKUP) */}
              {currentSlide === "persona" && (
                <div className="text-center space-y-6 py-4">
                  <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#D4A843] font-bold">
                    If {data.year} gave you a title…
                  </p>

                  {/* Ornate Gold Crest Medallion */}
                  <div className="relative mx-auto w-56 h-56 flex items-center justify-center">
                    <div className="absolute inset-2 rounded-full bg-[#D4A843]/20 blur-xl" />
                    <div className="absolute inset-0 rounded-full border-2 border-[#D4A843]/60 rotate-45" />
                    <div className="absolute inset-2.5 rounded-full border border-[#D4A843]/40" />
                    <div className="relative w-44 h-44 rounded-full bg-gradient-to-b from-[#11422F] to-[#082419] border-2 border-[#E6C265] shadow-2xl flex flex-col items-center justify-center px-4">
                      <span className="text-2xl mb-1">{data.persona.badgeEmoji}</span>
                      <span className="font-serif font-extrabold text-xl leading-tight tracking-wide text-[#FAF7F0]">
                        {data.persona.title}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm sm:text-base text-[#FAF7F0]/85 max-w-xs mx-auto leading-relaxed">
                    {data.persona.tagline}
                  </p>

                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/8 border border-white/15 text-[11px] font-mono text-[#FAF7F0]/85">
                    <span>{data.discipline.onTimeRate}% On-Time</span>
                    <span>•</span>
                    <span>{data.tribe.circlesCount} Circles</span>
                    <span>•</span>
                    <span>Trust {data.member.creditScore}/100</span>
                  </div>
                </div>
              )}

              {/* SLIDE 8: SHAREABLE POSTER CARD (MATCHES MOCKUP) */}
              {currentSlide === "share" && (
                <div className="space-y-4 py-1">
                  {/* Live Poster Preview Card */}
                  <div className="rounded-3xl bg-gradient-to-b from-[#0C3525] to-[#072017] border-2 border-[#D4A843]/70 p-4 sm:p-5 shadow-2xl space-y-3.5 relative overflow-hidden">
                    {/* Card Header */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Image
                          src="/ajose-brand-pot.png"
                          alt="Àjọṣe"
                          width={26}
                          height={26}
                          className="w-6 h-6 object-contain"
                        />
                        <span className="font-serif font-bold text-lg text-[#FAF7F0]">Àjọṣe</span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#E6C265] to-[#C8962E] text-[#0B3022] font-mono text-[10px] font-extrabold tracking-wider">
                        {data.year} WRAPPED
                      </span>
                    </div>

                    {/* Handle + Persona Pill */}
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-white/6 border border-[#D4A843]/25">
                      <span className="text-xs sm:text-sm font-bold text-white truncate">
                        {data.member.alias}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#D4A843] text-[#0B3022] text-[10px] font-extrabold tracking-wide shrink-0">
                        {data.persona.title}
                      </span>
                    </div>

                    {/* 2x2 KPI Grid */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-2xl bg-white/6 border border-[#D4A843]/30 p-3 text-center">
                        <p className="text-[9px] font-mono uppercase tracking-wider text-[#D4A843] font-bold">
                          {hideAmounts ? "Saver Rank" : "Total Stacked"}
                        </p>
                        <p className="text-base sm:text-lg font-black text-white mt-1 truncate">
                          {hideAmounts
                            ? `Top ${data.savings.percentileTopPct}%`
                            : formatNaira(data.savings.totalSaved)}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white/6 border border-[#D4A843]/30 p-3 text-center">
                        <p className="text-[9px] font-mono uppercase tracking-wider text-[#D4A843] font-bold">
                          {hideAmounts ? "Payouts" : "Biggest Payout"}
                        </p>
                        <p className="text-base sm:text-lg font-black text-white mt-1 truncate">
                          {hideAmounts
                            ? `${data.payouts.payoutCount} ${data.payouts.payoutCount === 1 ? "Pot" : "Pots"}`
                            : data.payouts.biggestPayoutAmount > 0
                            ? formatNaira(data.payouts.biggestPayoutAmount)
                            : "On Deck"}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white/6 border border-[#D4A843]/30 p-3 text-center">
                        <p className="text-[9px] font-mono uppercase tracking-wider text-[#D4A843] font-bold">
                          On-Time Sweeps
                        </p>
                        <p className="text-base sm:text-lg font-black text-white mt-1">
                          {data.discipline.onTimeRate}%
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white/6 border border-[#D4A843]/30 p-3 text-center">
                        <p className="text-[9px] font-mono uppercase tracking-wider text-[#D4A843] font-bold">
                          Circles &amp; Tribe
                        </p>
                        <p className="text-base sm:text-lg font-black text-white mt-1">
                          {data.tribe.circlesCount}{" "}
                          {data.tribe.circlesCount === 1 ? "Circle" : "Circles"}
                        </p>
                      </div>
                    </div>

                    <p className="text-center font-serif italic text-sm text-[#FAF7F0]/90 pt-0.5">
                      Turn by turn, no wahala.
                    </p>
                    <div className="pt-2 border-t border-[#D4A843]/25 flex items-center justify-between text-[10px] font-mono text-[#FAF7F0]/70">
                      <span>ajose.ng • Join my circle</span>
                      <span className="text-[#D4A843] font-bold">REF: {data.member.referralCode}</span>
                    </div>
                  </div>

                  {/* Privacy Toggle (Default OFF = full ₦ visible) */}
                  <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-white/8 border border-white/15">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#FAF7F0]">
                      {hideAmounts ? (
                        <EyeOff className="w-4 h-4 text-[#D4A843]" />
                      ) : (
                        <Eye className="w-4 h-4 text-[#D4A843]" />
                      )}
                      <span>Hide ₦ Amounts</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={hideAmounts}
                      onClick={() => setHideAmounts((v) => !v)}
                      className={`w-12 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                        hideAmounts ? "bg-[#D4A843]" : "bg-white/25"
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          hideAmounts ? "translate-x-6" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  {/* Primary Share & Download Controls */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={exporting !== null}
                      onClick={handleNativeShare}
                      className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#E6C265] to-[#C8962E] text-[#0B3022] font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>
                        {exporting === "share" ? "Preparing Poster..." : "Share to WhatsApp / IG"}
                      </span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={exporting !== null}
                        onClick={() => handleDownload("story")}
                        className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-bold text-[#FAF7F0] flex items-center justify-center gap-1.5 transition disabled:opacity-60 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#D4A843]" />
                        <span>{exporting === "story" ? "Saving..." : "Story (9:16)"}</span>
                      </button>

                      <button
                        type="button"
                        disabled={exporting !== null}
                        onClick={() => handleDownload("square")}
                        className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-bold text-[#FAF7F0] flex items-center justify-center gap-1.5 transition disabled:opacity-60 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#D4A843]" />
                        <span>{exporting === "square" ? "Saving..." : "Square (1:1)"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom Navigation Footer */}
        <div className="relative z-30 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 flex items-center justify-between text-xs text-white/65">
          <button
            type="button"
            disabled={index === 0}
            onClick={goPrev}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/8 hover:bg-white/15 disabled:opacity-30 transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <span className="font-mono text-[11px] text-[#D4A843]/90 font-bold">
            {index + 1} / {totalSlides}
          </span>

          {isFinalSlide ? (
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-white font-bold transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Done</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={goNext}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#D4A843]/20 hover:bg-[#D4A843]/30 text-[#D4A843] font-bold transition cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
