"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import QRCode from "qrcode";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Download,
  Eye,
  EyeOff,
  Flame,
  Landmark,
  Pause,
  Play,
  Share2,
  ShieldCheck,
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

type SlideKey =
  | "welcome"
  | "readiness"
  | "stacked"
  | "payout"
  | "discipline"
  | "rhythm"
  | "tribe"
  | "persona"
  | "share";

const SLIDE_META: Record<
  SlideKey,
  {
    shortLabel: string;
    bgClass: string;
    orbOne: string;
    orbTwo: string;
    watermark: string;
    confetti?: boolean;
  }
> = {
  welcome: {
    shortLabel: "Intro",
    bgClass: "from-[#061C14] via-[#0B3022] to-[#04140E]",
    orbOne: "rgba(212,168,67,0.34)",
    orbTwo: "rgba(16,185,129,0.22)",
    watermark: "ÀJỌṢE",
    confetti: true,
  },
  readiness: {
    shortLabel: "Tribe",
    bgClass: "from-[#07261C] via-[#0F3F2E] to-[#061B13]",
    orbOne: "rgba(212,168,67,0.28)",
    orbTwo: "rgba(52,211,153,0.24)",
    watermark: "READY",
  },
  stacked: {
    shortLabel: "Stacked",
    bgClass: "from-[#042419] via-[#0B422E] to-[#061A13]",
    orbOne: "rgba(243,215,133,0.36)",
    orbTwo: "rgba(16,185,129,0.32)",
    watermark: "STACKED",
    confetti: true,
  },
  payout: {
    shortLabel: "Payout",
    bgClass: "from-[#0A2926] via-[#0F3C32] to-[#1A2416]",
    orbOne: "rgba(212,168,67,0.32)",
    orbTwo: "rgba(45,212,191,0.22)",
    watermark: "ALERT",
  },
  discipline: {
    shortLabel: "Streak",
    bgClass: "from-[#0D281D] via-[#1B3A24] to-[#1C190B]",
    orbOne: "rgba(245,158,11,0.30)",
    orbTwo: "rgba(212,168,67,0.28)",
    watermark: "100%",
  },
  rhythm: {
    shortLabel: "Rhythm",
    bgClass: "from-[#061E24] via-[#0A342B] to-[#06171A]",
    orbOne: "rgba(52,211,153,0.28)",
    orbTwo: "rgba(212,168,67,0.28)",
    watermark: "PULSE",
  },
  tribe: {
    shortLabel: "Tribe",
    bgClass: "from-[#1A2416] via-[#0F3827] to-[#081E16]",
    orbOne: "rgba(234,179,8,0.28)",
    orbTwo: "rgba(16,185,129,0.26)",
    watermark: "TRIBE",
  },
  persona: {
    shortLabel: "Persona",
    bgClass: "from-[#141106] via-[#0B2E20] to-[#04140D]",
    orbOne: "rgba(232,197,108,0.42)",
    orbTwo: "rgba(212,168,67,0.22)",
    watermark: "TITLE",
    confetti: true,
  },
  share: {
    shortLabel: "Poster",
    bgClass: "from-[#071F16] via-[#0C3324] to-[#04130D]",
    orbOne: "rgba(212,168,67,0.26)",
    orbTwo: "rgba(16,185,129,0.20)",
    watermark: "FLEX",
  },
};

const CONFETTI_PARTICLES = [
  { x: 10, delay: 0.05, size: 7, rot: 45, color: "#E8C56C", dur: 2.6 },
  { x: 22, delay: 0.2, size: 5, rot: 120, color: "#34D399", dur: 3.1 },
  { x: 34, delay: 0.1, size: 8, rot: 20, color: "#FAF7F0", dur: 2.8 },
  { x: 48, delay: 0.3, size: 6, rot: 75, color: "#D4A843", dur: 2.4 },
  { x: 60, delay: 0.12, size: 9, rot: 150, color: "#F5DF9B", dur: 3.0 },
  { x: 72, delay: 0.25, size: 5, rot: 35, color: "#10B981", dur: 2.7 },
  { x: 84, delay: 0.08, size: 7, rot: 95, color: "#D4A843", dur: 2.9 },
  { x: 92, delay: 0.22, size: 6, rot: 10, color: "#FAF7F0", dur: 2.5 },
  { x: 16, delay: 0.45, size: 6, rot: 60, color: "#D4A843", dur: 3.2 },
  { x: 54, delay: 0.38, size: 7, rot: 110, color: "#34D399", dur: 2.8 },
  { x: 78, delay: 0.42, size: 6, rot: 25, color: "#E8C56C", dur: 3.0 },
  { x: 40, delay: 0.5, size: 5, rot: 85, color: "#FAF7F0", dur: 2.6 },
];

function formatNaira(amount: number): string {
  return `₦${Math.round(amount || 0).toLocaleString("en-NG")}`;
}

function formatCompactNaira(amount: number): string {
  if (amount >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `₦${Math.round(amount / 1_000)}k`;
  return `₦${Math.round(amount)}`;
}

function AnimatedNairaCounter({ target }: { target: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const duration = 1100;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 4);
      setDisplay(Math.round(target * eased));
      if (progress < 1) rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  return <span>{formatNaira(display)}</span>;
}

function GoldSparkShower() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
      {CONFETTI_PARTICLES.map((p, i) => (
        <motion.span
          key={i}
          initial={{ y: -24, x: `${p.x}%`, opacity: 0, rotate: 0, scale: 0.6 }}
          animate={{
            y: ["0%", "420%"],
            opacity: [0, 0.95, 0.85, 0],
            rotate: [0, p.rot, p.rot * 2.2],
            scale: [0.6, 1.15, 0.8],
          }}
          transition={{
            duration: p.dur,
            delay: p.delay,
            repeat: Infinity,
            repeatDelay: 2.2,
            ease: "easeOut",
          }}
          style={{
            position: "absolute",
            left: `${p.x}%`,
            top: "8%",
            width: p.size,
            height: p.size * (i % 2 === 0 ? 1 : 1.7),
            borderRadius: i % 3 === 0 ? "999px" : "2px",
            backgroundColor: p.color,
            boxShadow: `0 0 10px ${p.color}`,
          }}
        />
      ))}
    </div>
  );
}

/** Authentic subtle Adire / Ankara geometric woven background texture */
function AnkaraPatternOverlay() {
  return (
    <svg
      className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.065] z-0"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id="ajose-ankara-grid" width="64" height="64" patternUnits="userSpaceOnUse">
          <path
            d="M32 0L64 32L32 64L0 32Z"
            fill="none"
            stroke="#D4A843"
            strokeWidth="1"
          />
          <circle cx="32" cy="32" r="7" fill="none" stroke="#D4A843" strokeWidth="0.9" />
          <path d="M0 0L16 16M64 0L48 16M0 64L16 48M64 64L48 48" stroke="#D4A843" strokeWidth="0.8" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#ajose-ankara-grid)" />
    </svg>
  );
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

  const slideKeys: SlideKey[] = useMemo(() => {
    if (data.isLowActivity) {
      return ["welcome", "readiness", "share"];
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
    ];
  }, [data.isLowActivity]);

  const totalSlides = slideKeys.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  // User confirmed: Hide ₦ Amounts defaults to OFF (shows full Naira totals unless toggled)
  const [hideAmounts, setHideAmounts] = useState(false);
  const [exporting, setExporting] = useState<ShareCardFormat | "share" | null>(null);
  const [qrPreviewUrl, setQrPreviewUrl] = useState<string | null>(null);

  const touchStartX = useRef<number | null>(null);
  const currentSlide = slideKeys[index];
  const slideTheme = SLIDE_META[currentSlide];
  const isFinalSlide = currentSlide === "share";

  // Pre-generate real referral QR code for Slide 8 live preview
  useEffect(() => {
    const refUrl = `https://ajose.ng/signup?ref=${encodeURIComponent(data.member.referralCode)}`;
    QRCode.toDataURL(refUrl, {
      margin: 1,
      width: 140,
      color: { dark: "#0B3022", light: "#FAF7F0" },
    })
      .then((u) => setQrPreviewUrl(u))
      .catch(() => {});
  }, [data.member.referralCode]);

  const goNext = useCallback(() => {
    setIndex((i) => (i < totalSlides - 1 ? i + 1 : i));
  }, [totalSlides]);

  const goPrev = useCallback(() => {
    setIndex((i) => (i > 0 ? i - 1 : i));
  }, []);

  // Auto-advance every 7.5s except on final share card or when paused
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
          ? "9:16 WhatsApp / IG Story poster saved!"
          : "1:1 Square poster saved!"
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
        ? `My ${data.year} Àjọṣe Wrapped is here! I unlocked "${data.persona.title}" with ${data.discipline.onTimeRate}% on-time sweeps. Turn by turn, no wahala. Join my circle: https://ajose.ng/signup?ref=${data.member.referralCode}`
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
        toast.error("Could not share right now — try Story (9:16) or Square (1:1) download.");
      }
    } finally {
      setExporting(null);
    }
  };

  const maxMonthAmt = Math.max(1, ...data.rhythm.monthlySeries.map((m) => m.amount));

  return (
    <div className="fixed inset-0 z-50 bg-[#03100B] text-[#FAF7F0] flex flex-col items-center justify-center overflow-hidden select-none">
      {/* Dynamic Cinematic Ambient Backdrop (morphs with each slide) */}
      <motion.div
        key={`backdrop-${currentSlide}`}
        initial={{ opacity: 0.4 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.7 }}
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 28% 24%, ${slideTheme.orbOne}, transparent 48%), radial-gradient(circle at 75% 78%, ${slideTheme.orbTwo}, transparent 52%)`,
        }}
      />

      {/* Super Admin Preview Ribbon */}
      {isSuperAdminPreview && (
        <div className="relative z-40 w-full bg-gradient-to-r from-[#C8962E] via-[#E8C56C] to-[#C8962E] text-[#0B3022] px-3 py-1.5 flex flex-wrap items-center justify-center gap-2 sm:gap-4 text-[11px] font-mono font-extrabold shadow-md">
          <span>SUPER ADMIN PREVIEW • LIVE FOR MEMBERS IN DEC 2027+</span>
          <div className="flex items-center gap-1.5">
            <Link
              href={`/dashboard/wrapped?preview=1&year=${data.year}`}
              className={`px-2.5 py-0.5 rounded-full border border-[#0B3022]/30 transition ${
                !demoMode ? "bg-[#0B3022] text-[#D4A843]" : "bg-white/50 text-[#0B3022]"
              }`}
            >
              My Real Data
            </Link>
            <Link
              href={`/dashboard/wrapped?preview=1&demo=1&year=${data.year}`}
              className={`px-2.5 py-0.5 rounded-full border border-[#0B3022]/30 transition ${
                demoMode ? "bg-[#0B3022] text-[#D4A843]" : "bg-white/50 text-[#0B3022]"
              }`}
            >
              Sample Odogwu Preview
            </Link>
            <Link
              href="/admin"
              className="px-2.5 py-0.5 rounded-full bg-[#0B3022]/15 hover:bg-[#0B3022]/25 text-[#0B3022]"
            >
              Admin Console
            </Link>
          </div>
        </div>
      )}

      {/* Theater Stage (Desktop Side Chevrons + 9:16 Luxury Mobile Frame) */}
      <div className="relative z-20 flex-1 w-full flex items-center justify-center gap-6 sm:px-6 sm:py-4 min-h-0">
        {/* Desktop Left Navigation Orb */}
        <button
          type="button"
          onClick={goPrev}
          disabled={index === 0}
          aria-label="Previous slide"
          className="hidden lg:flex w-12 h-12 rounded-full bg-white/8 hover:bg-white/15 border border-[#D4A843]/30 items-center justify-center text-[#FAF7F0] disabled:opacity-20 transition cursor-pointer backdrop-blur-md"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        {/* Main 9:16 Luxury Story Frame */}
        <div
          className={`relative w-full h-full sm:w-[430px] sm:h-[min(835px,calc(100dvh-76px))] sm:rounded-[38px] sm:border-2 sm:border-[#D4A843]/45 bg-gradient-to-b ${slideTheme.bgClass} shadow-[0_32px_90px_rgba(0,0,0,0.75)] overflow-hidden flex flex-col transition-colors duration-700`}
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
            const diff = endX - touchStartX.current;
            touchStartX.current = null;
            if (diff < -42) goNext();
            else if (diff > 42) goPrev();
          }}
        >
          {/* Woven Adire / Ankara Geometric Texture */}
          <AnkaraPatternOverlay />

          {/* Drifting Kinetic Glowing Orbs Inside Card */}
          <motion.div
            animate={{ x: [0, 26, -18, 0], y: [0, -20, 14, 0], scale: [1, 1.12, 0.95, 1] }}
            transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full blur-3xl z-0"
            style={{ background: slideTheme.orbOne }}
          />
          <motion.div
            animate={{ x: [0, -24, 20, 0], y: [0, 22, -16, 0], scale: [1, 0.92, 1.1, 1] }}
            transition={{ duration: 11, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full blur-3xl z-0"
            style={{ background: slideTheme.orbTwo }}
          />

          {/* Giant Editorial Ghost Watermark Behind Content */}
          <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center overflow-hidden z-0">
            <span className="font-serif font-black text-[128px] tracking-tighter text-white/[0.03] leading-none whitespace-nowrap">
              {slideTheme.watermark}
            </span>
          </div>

          {/* Confetti / Gold Sparks on Milestone Slides */}
          {slideTheme.confetti && <GoldSparkShower />}

          {/* Top Real-Time Ticking Progress Bars + Brand Bar */}
          <div className="relative z-30 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2 space-y-3">
            <div className="flex items-center gap-1.5">
              {slideKeys.map((k, idx) => (
                <button
                  key={k}
                  type="button"
                  aria-label={`Jump to ${SLIDE_META[k].shortLabel}`}
                  onClick={() => setIndex(idx)}
                  className="flex-1 h-[4px] rounded-full bg-white/20 overflow-hidden cursor-pointer"
                >
                  {idx < index ? (
                    <div className="h-full w-full bg-[#D4A843]" />
                  ) : idx === index ? (
                    <motion.div
                      key={`bar-${index}-${paused}-${isFinalSlide}`}
                      initial={{ scaleX: isFinalSlide ? 1 : 0 }}
                      animate={{ scaleX: paused || isFinalSlide ? 1 : 1 }}
                      transition={{
                        duration: isFinalSlide || paused ? 0.25 : 7.5,
                        ease: "linear",
                      }}
                      style={{ transformOrigin: "left" }}
                      className="h-full w-full bg-gradient-to-r from-[#FFF0B5] via-[#E8C56C] to-[#D4A843] shadow-[0_0_8px_#D4A843]"
                    />
                  ) : null}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-black/25 border border-[#D4A843]/25 backdrop-blur-md">
                <Image
                  src="/ajose-brand-pot.png"
                  alt="Àjọṣe"
                  width={20}
                  height={20}
                  className="w-4.5 h-4.5 object-contain"
                />
                <span className="font-serif font-bold text-xs tracking-tight text-[#FAF7F0]">
                  Àjọ<span className="text-[#D4A843]">ṣe</span>
                </span>
                <span className="text-white/25">•</span>
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#E8C56C] font-bold">
                  {data.year} Wrapped
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {!isFinalSlide && (
                  <button
                    type="button"
                    onClick={() => setPaused((p) => !p)}
                    aria-label={paused ? "Resume story" : "Pause story"}
                    className="p-2 rounded-full bg-black/25 hover:bg-black/45 border border-white/15 text-[#FAF7F0] transition cursor-pointer backdrop-blur-md"
                  >
                    {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  </button>
                )}
                <Link
                  href="/dashboard"
                  aria-label="Close Wrapped"
                  className="p-2 rounded-full bg-black/25 hover:bg-black/45 border border-white/15 text-[#FAF7F0] transition backdrop-blur-md"
                >
                  <X className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>

          {/* Tap Left / Right Invisible Zones on Story Slides */}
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

          {/* Animated Staggered Slide Content */}
          <div className="relative z-10 flex-1 flex flex-col justify-center px-6 pb-6 overflow-y-auto no-scrollbar">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentSlide}
                initial={{ opacity: 0, y: 26, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -22, scale: 0.96 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                className="w-full"
              >
                {/* =========================================================
                    SLIDE 1: CINEMATIC OPENING SPLASH
                ========================================================= */}
                {currentSlide === "welcome" && (
                  <div className="text-center space-y-6 py-2">
                    {/* Radiant Orbiting Pot Emblem */}
                    <div className="relative mx-auto w-44 h-44 flex items-center justify-center">
                      <motion.div
                        animate={{ scale: [1, 1.18, 1], opacity: [0.3, 0.6, 0.3] }}
                        transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                        className="absolute inset-0 rounded-full bg-[#D4A843]/30 blur-2xl"
                      />
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 24, repeat: Infinity, ease: "linear" }}
                        className="absolute inset-1 rounded-full border border-dashed border-[#D4A843]/50"
                      />
                      <motion.div
                        animate={{ rotate: -360 }}
                        transition={{ duration: 32, repeat: Infinity, ease: "linear" }}
                        className="absolute inset-4 rounded-full border border-[#E8C56C]/35"
                      />
                      <motion.div
                        initial={{ scale: 0.65, rotate: -10 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: "spring", stiffness: 180, damping: 14 }}
                        className="relative w-32 h-32 rounded-full bg-gradient-to-b from-[#134D37] to-[#072218] border-2 border-[#E8C56C] flex items-center justify-center shadow-[0_0_45px_rgba(212,168,67,0.45)]"
                      >
                        <Image
                          src="/ajose-brand-pot.png"
                          alt="Àjọṣe Pot"
                          width={84}
                          height={84}
                          className="w-20 h-20 object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
                        />
                      </motion.div>
                    </div>

                    <div className="space-y-3">
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.15 }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#D4A843]/15 border border-[#D4A843]/40 text-xs text-[#FAF7F0]/90 font-semibold"
                      >
                        <span>Hey</span>
                        <span className="text-[#E8C56C] font-extrabold">{data.member.alias}</span>
                        <span>— {data.year} was a movie 🎬</span>
                      </motion.div>

                      <motion.h1
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.28 }}
                        className="text-[42px] sm:text-[46px] font-serif font-extrabold leading-[1.03] tracking-tight text-white drop-shadow-sm"
                      >
                        Your {data.year}{" "}
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FFF0B5] via-[#E8C56C] to-[#C8962E]">
                          Àjọṣe
                        </span>{" "}
                        Wrapped
                      </motion.h1>

                      <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.42 }}
                        className="text-base italic font-serif text-[#FAF7F0]/80"
                      >
                        Turn by turn, no wahala.
                      </motion.p>
                    </div>

                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.55 }}
                      className="pt-4 relative z-30"
                    >
                      <button
                        type="button"
                        onClick={goNext}
                        className="group relative inline-flex items-center gap-2.5 px-8 py-4 rounded-full bg-gradient-to-r from-[#F3D785] via-[#D4A843] to-[#C4922B] text-[#0B3022] font-extrabold text-sm shadow-[0_12px_36px_rgba(212,168,67,0.45)] hover:scale-[1.03] active:scale-[0.98] transition cursor-pointer"
                      >
                        <span>Tap to unwrap</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                      </button>
                    </motion.div>
                  </div>
                )}

                {/* =========================================================
                    LOW-ACTIVITY SLIDE 2: WELCOME TO THE TRIBE
                ========================================================= */}
                {currentSlide === "readiness" && (
                  <div className="text-center space-y-6 py-4">
                    <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/45 text-[#E8C56C] font-mono text-[11px] font-extrabold uppercase tracking-widest">
                      <Sparkles className="w-3.5 h-3.5" /> Welcome to the Tribe
                    </span>
                    <h2 className="text-3xl sm:text-4xl font-serif font-extrabold leading-tight text-white">
                      You joined the movement in{" "}
                      <span className="text-[#E8C56C]">{data.member.joinedYear}</span>.
                    </h2>
                    <div className="rounded-3xl bg-white/[0.07] border border-[#D4A843]/40 p-6 space-y-3 backdrop-blur-md shadow-xl">
                      <p className="text-[11px] font-mono uppercase tracking-widest text-[#D4A843] font-bold">
                        Your Starting Trust Score
                      </p>
                      <p className="text-6xl font-black font-mono text-white">
                        {data.member.creditScore}
                        <span className="text-xl text-white/45">/100</span>
                      </p>
                      <p className="text-xs sm:text-sm text-[#FAF7F0]/80 leading-relaxed">
                        {data.member.bvnVerified
                          ? `BVN verified — you're locked in to stack heavy with zero stories in ${data.year + 1}.`
                          : `Verify your BVN & bank mandate to jump into automated circles in ${data.year + 1}.`}
                      </p>
                    </div>
                  </div>
                )}

                {/* =========================================================
                    SLIDE 2: TOTAL YOU STACKED (MONEY MOMENT)
                ========================================================= */}
                {currentSlide === "stacked" && (
                  <div className="text-center space-y-5 py-2">
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/35 text-emerald-200 font-mono text-[10px] font-extrabold uppercase tracking-[0.2em]"
                    >
                      <TrendingUp className="w-3.5 h-3.5" /> Your {data.year} Bag
                    </motion.div>

                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.12 }}
                      className="text-base sm:text-lg text-[#FAF7F0]/90 font-medium"
                    >
                      You didn&apos;t just talk — <span className="text-[#E8C56C] font-bold">you stacked.</span>
                    </motion.p>

                    {/* Giant Metallic Hero Number with Ambient Halo */}
                    <motion.div
                      initial={{ scale: 0.82, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.2, type: "spring", stiffness: 160 }}
                      className="relative py-2"
                    >
                      <div className="pointer-events-none absolute inset-0 bg-[#D4A843]/20 blur-2xl rounded-full" />
                      <div className="relative text-[48px] sm:text-[54px] font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-[#FFFFFF] via-[#FFF0B5] to-[#D4A843] leading-none drop-shadow-[0_6px_22px_rgba(212,168,67,0.35)]">
                        <AnimatedNairaCounter target={data.savings.totalSaved} />
                      </div>
                    </motion.div>

                    {/* Highlight Badges */}
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.42 }}
                      className="flex flex-wrap items-center justify-center gap-2"
                    >
                      <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-[#F3D785] to-[#C8962E] text-[#0B3022] font-extrabold text-xs shadow-[0_8px_24px_rgba(212,168,67,0.4)]">
                        ★ Top {data.savings.percentileTopPct}% of Àjọṣe Savers
                      </span>

                      {data.savings.yoyGrowthPct !== null && data.savings.yoyGrowthPct > 0 && (
                        <span className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-emerald-400/20 border border-emerald-300/45 text-emerald-100 font-mono font-extrabold text-xs">
                          ↑ +{data.savings.yoyGrowthPct}% vs {data.year - 1}
                        </span>
                      )}
                    </motion.div>

                    <p className="text-xs sm:text-sm text-[#FAF7F0]/75 font-medium">
                      {data.savings.contributionCount} automated sweeps • Zero stories
                    </p>

                    {/* Glowing Emerald-Gold Equalizer Wealth Bars */}
                    <div className="pt-5 flex items-end justify-center gap-2 h-28 px-2">
                      {[24, 40, 32, 54, 46, 68, 58, 76, 70, 88, 96, 100].map((h, i) => (
                        <motion.div
                          key={i}
                          initial={{ height: 6, opacity: 0.4 }}
                          animate={{ height: `${h}%`, opacity: 1 }}
                          transition={{ delay: 0.25 + i * 0.045, duration: 0.65, ease: "easeOut" }}
                          className={`flex-1 rounded-t-full ${
                            i >= 10
                              ? "bg-gradient-to-t from-[#C8962E]/35 via-[#D4A843] to-[#FFF0B5] shadow-[0_0_16px_rgba(232,197,108,0.65)]"
                              : "bg-gradient-to-t from-emerald-600/20 via-emerald-400/70 to-emerald-200"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* =========================================================
                    SLIDE 3: VIP PAYOUT CREDIT ALERT TICKET
                ========================================================= */}
                {currentSlide === "payout" && (
                  <div className="space-y-5 py-2">
                    <div className="text-center space-y-2">
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#D4A843]/15 border border-[#D4A843]/40 text-[#E8C56C] font-mono text-[10px] font-extrabold uppercase tracking-[0.2em]">
                        <Landmark className="w-3.5 h-3.5" /> Credit Alert Spotlight
                      </span>

                      {data.payouts.payoutCount > 0 ? (
                        <>
                          <p className="text-sm sm:text-base text-[#FAF7F0]/85">
                            When your turn came, <span className="text-[#E8C56C] font-bold">it landed clean.</span>
                          </p>
                          <div className="text-4xl sm:text-5xl font-black text-white tracking-tight">
                            <AnimatedNairaCounter target={data.payouts.totalPayouts} />
                          </div>
                          <p className="text-[11px] font-mono uppercase tracking-widest text-emerald-300 font-bold">
                            Total Disbursed • {data.payouts.payoutCount}{" "}
                            {data.payouts.payoutCount === 1 ? "Pot Cleared" : "Pots Cleared"}
                          </p>
                        </>
                      ) : (
                        <h2 className="text-3xl font-serif font-extrabold text-white">
                          Your pot is loading cleanly.
                        </h2>
                      )}
                    </div>

                    {/* Luxury Perforated VIP Bank Alert Ticket */}
                    <motion.div
                      initial={{ y: 18, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ delay: 0.25 }}
                      className="relative rounded-3xl bg-gradient-to-br from-white/[0.11] to-white/[0.04] border border-[#D4A843]/50 p-5 backdrop-blur-md shadow-[0_20px_50px_rgba(0,0,0,0.4)] overflow-hidden"
                    >
                      {/* Ticket side notches */}
                      <span className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#0C2D27] border-r border-[#D4A843]/40" />
                      <span className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#0C2D27] border-l border-[#D4A843]/40" />

                      {data.payouts.payoutCount > 0 ? (
                        <div className="space-y-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-mono uppercase tracking-widest text-[#E8C56C] font-extrabold">
                              ★ Biggest Single Pot
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 font-mono text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" /> SETTLED
                            </span>
                          </div>

                          <p className="text-3xl sm:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white to-[#F3D785]">
                            {formatNaira(data.payouts.biggestPayoutAmount)}
                          </p>

                          <div className="border-t border-dashed border-[#D4A843]/35 pt-3 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <p className="font-extrabold text-white truncate">
                                {data.payouts.biggestPayoutCircle}
                              </p>
                              <p className="text-[#FAF7F0]/65 font-mono text-[11px] mt-0.5">
                                {data.payouts.biggestPayoutDate || `December ${data.year}`}
                              </p>
                            </div>
                            <span className="px-2.5 py-1 rounded-xl bg-black/30 border border-white/15 font-mono text-[11px] text-[#E8C56C] font-bold shrink-0">
                              {data.member.bankName}
                            </span>
                          </div>

                          <p className="text-[11px] text-emerald-200/90 font-medium pt-0.5">
                            Straight to your {data.member.bankName} account — zero stories.
                          </p>
                        </div>
                      ) : (
                        <p className="text-sm text-[#FAF7F0]/85 leading-relaxed text-center py-2">
                          You stayed consistent through every cycle in {data.year}.{" "}
                          {data.payouts.nextScheduledCircle
                            ? `Watch out for your upcoming pot in ${data.payouts.nextScheduledCircle}!`
                            : `Your next payout turn goes straight to ${data.member.bankName}.`}
                        </p>
                      )}
                    </motion.div>
                  </div>
                )}

                {/* =========================================================
                    SLIDE 4: ZERO-WAHALA DISCIPLINE (ANIMATED SVG RING)
                ========================================================= */}
                {currentSlide === "discipline" && (
                  <div className="text-center space-y-5 py-2">
                    <div className="space-y-1">
                      <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#E8C56C] font-bold">
                        Reliability Report
                      </p>
                      <h2 className="text-2xl sm:text-3xl font-serif font-extrabold text-white">
                        Your word is your bond.
                      </h2>
                    </div>

                    {/* Stroke-Drawing Gold Crown Ring Gauge */}
                    <div className="relative mx-auto w-48 h-48 flex items-center justify-center">
                      <div className="pointer-events-none absolute inset-4 rounded-full bg-[#D4A843]/20 blur-2xl" />
                      <svg className="w-full h-full -rotate-90" viewBox="0 0 140 140">
                        <defs>
                          <linearGradient id="wrapped-gold-ring" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#FFF0B5" />
                            <stop offset="55%" stopColor="#D4A843" />
                            <stop offset="100%" stopColor="#10B981" />
                          </linearGradient>
                        </defs>
                        <circle
                          cx="70"
                          cy="70"
                          r="56"
                          fill="none"
                          stroke="rgba(255,255,255,0.1)"
                          strokeWidth="12"
                        />
                        <motion.circle
                          cx="70"
                          cy="70"
                          r="56"
                          fill="none"
                          stroke="url(#wrapped-gold-ring)"
                          strokeWidth="12"
                          strokeLinecap="round"
                          strokeDasharray={352}
                          initial={{ strokeDashoffset: 352 }}
                          animate={{
                            strokeDashoffset: 352 - (data.discipline.onTimeRate / 100) * 352,
                          }}
                          transition={{ duration: 1.15, ease: "easeOut" }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-5xl font-black font-mono text-white tracking-tight">
                          {data.discipline.onTimeRate}%
                        </span>
                        <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#E8C56C] font-bold mt-1">
                          On-Time Sweeps
                        </span>
                      </div>
                    </div>

                    {data.discipline.isZeroDefaultHero && (
                      <motion.div
                        initial={{ scale: 0.85, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ delay: 0.45 }}
                      >
                        <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-gradient-to-r from-emerald-500/25 to-[#D4A843]/25 border border-[#E8C56C]/50 text-[#FFF0B5] text-xs font-extrabold shadow-lg">
                          <ShieldCheck className="w-4 h-4 text-[#E8C56C]" />
                          Zero-Default Hero • 0 Missed Turns
                        </span>
                      </motion.div>
                    )}

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="rounded-2xl bg-white/[0.07] border border-[#D4A843]/30 p-4 backdrop-blur-md">
                        <p className="text-[10px] font-mono uppercase text-[#E8C56C] font-bold">
                          Best Streak
                        </p>
                        <p className="text-3xl font-black text-white mt-1 flex items-center justify-center gap-1.5">
                          <Flame className="w-6 h-6 text-[#F59E0B]" />
                          {data.discipline.longestStreak}
                        </p>
                        <p className="text-[11px] text-white/65 mt-0.5">clean sweeps in a row</p>
                      </div>
                      <div className="rounded-2xl bg-white/[0.07] border border-[#D4A843]/30 p-4 backdrop-blur-md">
                        <p className="text-[10px] font-mono uppercase text-[#E8C56C] font-bold">
                          Trust Score
                        </p>
                        <p className="text-3xl font-black text-white mt-1">
                          {data.member.creditScore}
                          <span className="text-xs text-white/45">/100</span>
                        </p>
                        <p className="text-[11px] text-emerald-300 font-semibold mt-0.5">
                          {data.member.trustTier}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* =========================================================
                    SLIDE 5: SAVING RHYTHM (12-MONTH SKYLINE WITH BEACON)
                ========================================================= */}
                {currentSlide === "rhythm" && (
                  <div className="space-y-6 py-2">
                    <div className="text-center space-y-2">
                      <p className="text-xs font-mono uppercase tracking-[0.2em] text-emerald-300 font-bold">
                        Your {data.year} Cadence
                      </p>
                      <h2 className="text-3xl sm:text-4xl font-serif font-extrabold text-white leading-tight">
                        Peak Month:{" "}
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FFF0B5] to-[#D4A843]">
                          {data.rhythm.peakMonthName}
                        </span>
                      </h2>
                      <p className="text-xs sm:text-sm text-[#FAF7F0]/80">
                        You dropped{" "}
                        <strong className="text-[#E8C56C]">
                          {formatNaira(data.rhythm.peakMonthAmount)}
                        </strong>{" "}
                        in {data.rhythm.peakMonthName} alone • Favorite rhythm:{" "}
                        <strong className="text-white">{data.rhythm.favoriteFrequency}</strong>
                      </p>
                    </div>

                    {/* 12-Month Glowing Skyline Card */}
                    <div className="rounded-3xl bg-black/25 border border-[#D4A843]/35 p-5 pt-9 backdrop-blur-md shadow-xl relative">
                      <div className="flex items-end justify-between gap-1.5 h-44">
                        {data.rhythm.monthlySeries.map((pt, i) => {
                          const pct = Math.max(
                            pt.amount > 0 ? 14 : 5,
                            Math.round((pt.amount / maxMonthAmt) * 100)
                          );
                          const isPeak = pt.monthFull === data.rhythm.peakMonthName && pt.amount > 0;
                          return (
                            <div
                              key={pt.monthShort}
                              className="flex-1 flex flex-col items-center gap-2 h-full justify-end relative"
                            >
                              {isPeak && (
                                <motion.span
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  transition={{ delay: 0.55 }}
                                  className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-[#D4A843] text-[#0B3022] font-mono text-[9px] font-black shadow-md"
                                >
                                  {formatCompactNaira(pt.amount)}
                                </motion.span>
                              )}
                              <motion.div
                                initial={{ height: 4 }}
                                animate={{ height: `${pct}%` }}
                                transition={{ delay: 0.12 + i * 0.04, duration: 0.55, ease: "easeOut" }}
                                className={`w-full rounded-t-full ${
                                  isPeak
                                    ? "bg-gradient-to-t from-[#C8962E] via-[#E8C56C] to-[#FFF6D1] shadow-[0_0_18px_rgba(232,197,108,0.85)]"
                                    : pt.amount > 0
                                    ? "bg-gradient-to-t from-emerald-700/40 to-emerald-400"
                                    : "bg-white/12"
                                }`}
                              />
                              <span
                                className={`text-[10px] font-mono ${
                                  isPeak ? "text-[#E8C56C] font-black" : "text-white/55"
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

                {/* =========================================================
                    SLIDE 6: CIRCLES & TRIBE (ORBITAL CONSTELLATION)
                ========================================================= */}
                {currentSlide === "tribe" && (
                  <div className="text-center space-y-5 py-2">
                    <div className="space-y-1">
                      <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#E8C56C] font-bold">
                        Community Power
                      </p>
                      <h2 className="text-3xl font-serif font-extrabold text-white leading-tight">
                        Wealth travels faster together.
                      </h2>
                    </div>

                    {/* Visual Orbital Tribe Hub */}
                    <div className="relative mx-auto w-44 h-44 flex items-center justify-center my-1">
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 28, repeat: Infinity, ease: "linear" }}
                        className="absolute inset-1 rounded-full border border-dashed border-[#D4A843]/45"
                      >
                        <span className="absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[#D4A843] shadow-[0_0_12px_#D4A843]" />
                        <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34D399]" />
                        <span className="absolute top-1/2 -left-2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#FAF7F0] shadow-[0_0_10px_#FAF7F0]" />
                        <span className="absolute top-1/2 -right-2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#E8C56C] shadow-[0_0_12px_#E8C56C]" />
                      </motion.div>

                      <div className="relative w-28 h-28 rounded-full bg-gradient-to-b from-[#134D37] to-[#082218] border-2 border-[#E8C56C] flex flex-col items-center justify-center shadow-2xl px-2">
                        <Users className="w-5 h-5 text-[#E8C56C] mb-0.5" />
                        <span className="text-2xl font-black text-white leading-none">
                          {data.tribe.coSaversCount}
                        </span>
                        <span className="text-[9px] font-mono uppercase tracking-wider text-emerald-200 mt-0.5">
                          Co-Savers
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-white/[0.07] border border-[#D4A843]/30 p-3.5">
                        <p className="text-[10px] font-mono uppercase text-[#E8C56C] font-bold">
                          Circles Joined
                        </p>
                        <p className="text-2xl font-black text-white mt-0.5">
                          {data.tribe.circlesCount}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-white/[0.07] border border-[#D4A843]/30 p-3.5">
                        <p className="text-[10px] font-mono uppercase text-[#E8C56C] font-bold">
                          Completed
                        </p>
                        <p className="text-2xl font-black text-emerald-300 mt-0.5">
                          {data.tribe.completedCirclesCount}
                        </p>
                      </div>
                    </div>

                    {data.tribe.topCircleName && (
                      <div className="rounded-2xl bg-black/25 border border-white/15 px-4 py-3">
                        <p className="text-[10px] font-mono uppercase tracking-widest text-[#E8C56C] font-bold">
                          ★ Your MVP Circle
                        </p>
                        <p className="text-base font-extrabold text-white mt-0.5 truncate">
                          {data.tribe.topCircleName}
                        </p>
                      </div>
                    )}

                    {data.tribe.isOrganizer && (
                      <div className="rounded-2xl bg-gradient-to-r from-[#D4A843]/25 to-[#D4A843]/10 border border-[#E8C56C]/50 px-4 py-3">
                        <p className="text-xs font-extrabold text-[#FFF0B5] flex items-center justify-center gap-1.5">
                          <Crown className="w-4 h-4 text-[#E8C56C]" />
                          Led {data.tribe.organizedCirclesCount}{" "}
                          {data.tribe.organizedCirclesCount === 1 ? "circle" : "circles"} as Organizer
                          {data.tribe.estimatedOrganizerEarnings > 0
                            ? ` • ${formatNaira(data.tribe.estimatedOrganizerEarnings)} pool`
                            : ""}
                        </p>
                      </div>
                    )}

                    {(data.tribe.chatMessagesCount > 0 || data.tribe.referralsCount > 0) && (
                      <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono">
                        {data.tribe.chatMessagesCount > 0 && (
                          <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#FAF7F0]">
                            💬 {data.tribe.chatMessagesCount} circle chats
                          </span>
                        )}
                        {data.tribe.referralsCount > 0 && (
                          <span className="px-3 py-1 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/40 text-[#FFF0B5]">
                            🎁 {data.tribe.referralsCount} friends invited
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* =========================================================
                    SLIDE 7: 24K METALLIC SAVER PERSONA REVEAL
                ========================================================= */}
                {currentSlide === "persona" && (
                  <div className="text-center space-y-6 py-2">
                    <motion.p
                      initial={{ opacity: 0, letterSpacing: "0.08em" }}
                      animate={{ opacity: 1, letterSpacing: "0.22em" }}
                      className="text-xs font-mono uppercase text-[#E8C56C] font-extrabold"
                    >
                      If {data.year} gave you a title…
                    </motion.p>

                    {/* Ornate Rotating Filigree Gold Crest Medallion */}
                    <motion.div
                      initial={{ scale: 0.65, rotate: -14, opacity: 0 }}
                      animate={{ scale: 1, rotate: 0, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 150, damping: 14 }}
                      className="relative mx-auto w-60 h-60 flex items-center justify-center"
                    >
                      <div className="pointer-events-none absolute inset-0 rounded-full bg-[#D4A843]/30 blur-2xl" />

                      {/* Rotating Geometric Starburst SVG Filigree */}
                      <motion.svg
                        animate={{ rotate: 360 }}
                        transition={{ duration: 40, repeat: Infinity, ease: "linear" }}
                        viewBox="0 0 220 220"
                        className="absolute inset-0 w-full h-full"
                      >
                        <polygon
                          points="110,6 138,34 178,24 186,64 214,92 194,126 206,164 168,176 146,210 110,194 74,210 52,176 14,164 26,126 6,92 34,64 42,24 82,34"
                          fill="none"
                          stroke="#D4A843"
                          strokeOpacity="0.65"
                          strokeWidth="1.8"
                        />
                        <circle
                          cx="110"
                          cy="110"
                          r="92"
                          fill="none"
                          stroke="#E8C56C"
                          strokeOpacity="0.4"
                          strokeDasharray="6 6"
                          strokeWidth="1.5"
                        />
                      </motion.svg>

                      {/* Center Medallion with Diagonal Shimmer */}
                      <div className="relative w-44 h-44 rounded-full bg-gradient-to-b from-[#154F38] via-[#0B3022] to-[#061C14] border-[3px] border-[#F3D785] shadow-[0_0_50px_rgba(212,168,67,0.5)] flex flex-col items-center justify-center px-4 overflow-hidden">
                        <motion.div
                          animate={{ x: ["-130%", "220%"] }}
                          transition={{ duration: 2.8, repeat: Infinity, repeatDelay: 1.8, ease: "easeInOut" }}
                          className="pointer-events-none absolute inset-y-0 w-14 -skew-x-25 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                        />
                        <Award className="w-7 h-7 text-[#F3D785] mb-1.5 drop-shadow" />
                        <span className="font-serif font-black text-xl leading-[1.1] tracking-wide text-transparent bg-clip-text bg-gradient-to-b from-[#FFFFFF] via-[#FFF0B5] to-[#D4A843]">
                          {data.persona.title}
                        </span>
                      </div>
                    </motion.div>

                    <motion.p
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.3 }}
                      className="text-sm sm:text-base text-[#FAF7F0]/90 max-w-xs mx-auto leading-relaxed font-medium"
                    >
                      {data.persona.tagline}
                    </motion.p>

                    <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-black/30 border border-[#D4A843]/35 text-[11px] font-mono text-[#FFF0B5] font-bold">
                      <span>{data.discipline.onTimeRate}% On-Time</span>
                      <span className="text-[#D4A843]">•</span>
                      <span>{data.tribe.circlesCount} Circles</span>
                      <span className="text-[#D4A843]">•</span>
                      <span>Trust {data.member.creditScore}/100</span>
                    </div>
                  </div>
                )}

                {/* =========================================================
                    SLIDE 8: MAGAZINE-GRADE SHAREABLE POSTER CARD
                ========================================================= */}
                {currentSlide === "share" && (
                  <div className="space-y-3.5 py-1">
                    {/* Live Luxury Poster Preview with Shimmer & Real QR */}
                    <div className="relative rounded-[26px] bg-gradient-to-b from-[#0E3C2A] via-[#0A2C1F] to-[#051912] border-2 border-[#E8C56C]/80 p-4 shadow-[0_18px_48px_rgba(0,0,0,0.6)] space-y-3 overflow-hidden">
                      {/* Diagonal luxury foil gleam */}
                      <motion.div
                        animate={{ x: ["-140%", "240%"] }}
                        transition={{ duration: 4.2, repeat: Infinity, repeatDelay: 2.5, ease: "easeInOut" }}
                        className="pointer-events-none absolute inset-y-0 w-24 -skew-x-20 bg-gradient-to-r from-transparent via-[#FFF0B5]/10 to-transparent"
                      />

                      {/* Inner thin gold frame */}
                      <div className="pointer-events-none absolute inset-2 rounded-[20px] border border-[#D4A843]/25" />

                      {/* Poster Header */}
                      <div className="relative flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Image
                            src="/ajose-brand-pot.png"
                            alt="Àjọṣe"
                            width={28}
                            height={28}
                            className="w-7 h-7 object-contain"
                          />
                          <span className="font-serif font-extrabold text-xl text-[#FAF7F0] tracking-tight">
                            Àjọṣe
                          </span>
                        </div>
                        <span className="px-3 py-1 rounded-full bg-gradient-to-r from-[#F3D785] to-[#C8962E] text-[#0B3022] font-mono text-[10px] font-black tracking-wider shadow">
                          {data.year} WRAPPED
                        </span>
                      </div>

                      {/* Member Handle + Persona Crest Pill */}
                      <div className="relative flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-white/[0.07] border border-[#D4A843]/35">
                        <span className="text-xs sm:text-sm font-bold text-white truncate">
                          {data.member.alias}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#F3D785] to-[#D4A843] text-[#0B3022] text-[10px] font-black tracking-wide shrink-0">
                          {data.persona.title}
                        </span>
                      </div>

                      {/* 2x2 Frosted Emerald KPI Grid */}
                      <div className="relative grid grid-cols-2 gap-2.5">
                        <div className="rounded-2xl bg-gradient-to-b from-white/[0.09] to-black/20 border border-[#D4A843]/40 p-3 text-center">
                          <p className="text-[9px] font-mono uppercase tracking-wider text-[#E8C56C] font-bold">
                            {hideAmounts ? "Saver Rank" : "Total Stacked"}
                          </p>
                          <p className="text-base sm:text-lg font-black text-white mt-0.5 truncate">
                            {hideAmounts
                              ? `Top ${data.savings.percentileTopPct}%`
                              : formatNaira(data.savings.totalSaved)}
                          </p>
                        </div>

                        <div className="rounded-2xl bg-gradient-to-b from-white/[0.09] to-black/20 border border-[#D4A843]/40 p-3 text-center">
                          <p className="text-[9px] font-mono uppercase tracking-wider text-[#E8C56C] font-bold">
                            {hideAmounts ? "Payouts" : "Biggest Payout"}
                          </p>
                          <p className="text-base sm:text-lg font-black text-white mt-0.5 truncate">
                            {hideAmounts
                              ? `${data.payouts.payoutCount} ${data.payouts.payoutCount === 1 ? "Pot" : "Pots"}`
                              : data.payouts.biggestPayoutAmount > 0
                              ? formatNaira(data.payouts.biggestPayoutAmount)
                              : "On Deck"}
                          </p>
                        </div>

                        <div className="rounded-2xl bg-gradient-to-b from-white/[0.09] to-black/20 border border-[#D4A843]/40 p-3 text-center">
                          <p className="text-[9px] font-mono uppercase tracking-wider text-[#E8C56C] font-bold">
                            On-Time Sweeps
                          </p>
                          <p className="text-base sm:text-lg font-black text-white mt-0.5">
                            {data.discipline.onTimeRate}%
                          </p>
                        </div>

                        <div className="rounded-2xl bg-gradient-to-b from-white/[0.09] to-black/20 border border-[#D4A843]/40 p-3 text-center">
                          <p className="text-[9px] font-mono uppercase tracking-wider text-[#E8C56C] font-bold">
                            Circles &amp; Tribe
                          </p>
                          <p className="text-base sm:text-lg font-black text-white mt-0.5">
                            {data.tribe.circlesCount}{" "}
                            {data.tribe.circlesCount === 1 ? "Circle" : "Circles"}
                          </p>
                        </div>
                      </div>

                      <p className="relative text-center font-serif italic text-[15px] text-[#FAF7F0] pt-0.5">
                        Turn by turn, no wahala.
                      </p>

                      {/* Poster Footer with Live QR Code */}
                      <div className="relative pt-2.5 border-t border-[#D4A843]/30 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-bold text-[#FAF7F0]">
                            ajose.ng • Join my circle
                          </p>
                          <p className="text-[10px] font-mono text-[#E8C56C] font-bold">
                            REF: {data.member.referralCode}
                          </p>
                        </div>
                        {qrPreviewUrl && (
                          <div className="p-1 rounded-lg bg-[#FAF7F0] shadow-sm shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={qrPreviewUrl}
                              alt="Referral QR"
                              className="w-10 h-10 object-contain block"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Privacy Switch (Default OFF = full ₦ visible) */}
                    <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-black/30 border border-white/15 backdrop-blur-md">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#FAF7F0]">
                        {hideAmounts ? (
                          <EyeOff className="w-4 h-4 text-[#E8C56C]" />
                        ) : (
                          <Eye className="w-4 h-4 text-[#E8C56C]" />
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

                    {/* Share & Download Buttons */}
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={exporting !== null}
                        onClick={handleNativeShare}
                        className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#F3D785] via-[#D4A843] to-[#C4922B] text-[#0B3022] font-extrabold text-sm shadow-[0_10px_28px_rgba(212,168,67,0.38)] flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60 cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>
                          {exporting === "share" ? "Rendering Poster..." : "Share to WhatsApp / IG"}
                        </span>
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={exporting !== null}
                          onClick={() => handleDownload("story")}
                          className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-[#D4A843]/30 text-xs font-bold text-[#FAF7F0] flex items-center justify-center gap-1.5 transition disabled:opacity-60 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#E8C56C]" />
                          <span>{exporting === "story" ? "Saving..." : "Story (9:16)"}</span>
                        </button>

                        <button
                          type="button"
                          disabled={exporting !== null}
                          onClick={() => handleDownload("square")}
                          className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-[#D4A843]/30 text-xs font-bold text-[#FAF7F0] flex items-center justify-center gap-1.5 transition disabled:opacity-60 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#E8C56C]" />
                          <span>{exporting === "square" ? "Saving..." : "Square (1:1)"}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Bottom Controls Footer */}
          <div className="relative z-30 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 flex items-center justify-between text-xs text-white/70">
            <button
              type="button"
              disabled={index === 0}
              onClick={goPrev}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-black/25 hover:bg-black/45 border border-white/10 disabled:opacity-25 transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            <span className="font-mono text-[10px] uppercase tracking-widest text-[#E8C56C] font-extrabold">
              {String(index + 1).padStart(2, "0")} / {String(totalSlides).padStart(2, "0")} •{" "}
              {slideTheme.shortLabel}
            </span>

            {isFinalSlide ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Done</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={goNext}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#D4A843]/25 hover:bg-[#D4A843]/35 border border-[#D4A843]/45 text-[#FFF0B5] font-bold transition cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Desktop Right Navigation Orb */}
        <button
          type="button"
          onClick={goNext}
          disabled={isFinalSlide}
          aria-label="Next slide"
          className="hidden lg:flex w-12 h-12 rounded-full bg-white/8 hover:bg-white/15 border border-[#D4A843]/30 items-center justify-center text-[#FAF7F0] disabled:opacity-20 transition cursor-pointer backdrop-blur-md"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>

      {/* Desktop Chapter Jump Dots */}
      <div className="hidden lg:flex relative z-30 items-center gap-2 pb-4">
        {slideKeys.map((k, idx) => (
          <button
            key={k}
            type="button"
            onClick={() => setIndex(idx)}
            className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase tracking-wider font-bold transition cursor-pointer ${
              idx === index
                ? "bg-[#D4A843] text-[#0B3022] shadow-md"
                : "bg-white/8 text-white/60 hover:bg-white/15 hover:text-white"
            }`}
          >
            {String(idx + 1).padStart(2, "0")} {SLIDE_META[k].shortLabel}
          </button>
        ))}
      </div>
    </div>
  );
}
