"use client";

import { useEffect, useRef, useState, useCallback } from "react";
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

interface FireworkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FizzBubble {
  x: number;
  y: number;
  r: number;
  vy: number;
  wobble: number;
  phase: number;
  alpha: number;
}

const BURST_COLORS = ["#D4A843", "#F6D984", "#F3EEE3", "#E8B949", "#55B689"];

export function NewYear2027Modal() {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [popCount, setPopCount] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const triggerBurstRef = useRef<((cx?: number, cy?: number) => void) | null>(null);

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
    }, 400);

    return () => window.clearTimeout(timer);
  }, []);

  const dismiss = useCallback(() => {
    setOpen(false);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, dismiss]);

  // Live champagne fizz + golden fireworks canvas backdrop
  useEffect(() => {
    if (!open || reduced) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const particles: FireworkParticle[] = [];
    const bubbles: FizzBubble[] = Array.from({ length: 42 }).map(() => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1.5 + Math.random() * 4.2,
      vy: 0.45 + Math.random() * 1.15,
      wobble: 0.4 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.14 + Math.random() * 0.34,
    }));

    const spawnBurst = (cx?: number, cy?: number) => {
      const originX = cx ?? canvas.width * (0.18 + Math.random() * 0.64);
      const originY = cy ?? canvas.height * (0.14 + Math.random() * 0.42);
      const count = 34;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.18;
        const speed = 2.0 + Math.random() * 4.8;
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 48 + Math.random() * 28,
          size: 2.2 + Math.random() * 3.2,
          color: BURST_COLORS[Math.floor(Math.random() * BURST_COLORS.length)],
        });
      }
    };

    triggerBurstRef.current = spawnBurst;

    // Opening trio of celebratory bursts
    const t1 = window.setTimeout(() => spawnBurst(canvas.width * 0.25, canvas.height * 0.22), 120);
    const t2 = window.setTimeout(() => spawnBurst(canvas.width * 0.76, canvas.height * 0.24), 420);
    const t3 = window.setTimeout(() => spawnBurst(canvas.width * 0.5, canvas.height * 0.15), 760);

    // Gentle recurring firework pops
    const interval = window.setInterval(() => spawnBurst(), 2400);

    let raf = 0;
    let frame = 0;
    const render = () => {
      frame += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Rising champagne fizz bubbles
      for (const b of bubbles) {
        b.y -= b.vy;
        b.x += Math.sin(frame * 0.025 + b.phase) * b.wobble * 0.45;
        if (b.y < -12) {
          b.y = canvas.height + 12;
          b.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.globalAlpha = b.alpha;
        ctx.fillStyle = "#F6D984";
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 250, 232, 0.5)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
      }

      // Firework spark trails
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += 1;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.075; // gentle gravity
        p.vx *= 0.985;
        const progress = p.life / p.maxLife;
        if (progress >= 1) {
          particles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - progress * progress);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - progress * 0.45), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearInterval(interval);
      window.removeEventListener("resize", resize);
      triggerBurstRef.current = null;
    };
  }, [open, reduced]);

  const handlePopMore = () => {
    setPopCount((c) => c + 1);
    if (triggerBurstRef.current && typeof window !== "undefined") {
      triggerBurstRef.current(
        window.innerWidth * (0.28 + Math.random() * 0.44),
        window.innerHeight * (0.18 + Math.random() * 0.32)
      );
    }
    trackEvent("new_year_2027_pop_confetti");
  };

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
          className="fixed inset-0 z-[110] bg-[#04140E]/82 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-hidden"
        >
          {/* Full-screen Fireworks & Champagne Fizz Layer */}
          {!reduced && (
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
            />
          )}

          {/* Luxury Modal Card */}
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: 24 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
            transition={
              reduced
                ? { duration: 0.2 }
                : { type: "spring", stiffness: 260, damping: 20 }
            }
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[450px] rounded-[30px] p-[2px] shadow-[0_32px_90px_rgba(0,0,0,0.65),0_0_55px_rgba(212,168,67,0.22)] overflow-hidden"
            style={{
              background:
                "linear-gradient(135deg, #F6D984 0%, #D4A843 32%, #0B3022 50%, #D4A843 72%, #F6D984 100%)",
            }}
          >
            {/* Inner Emerald Card Surface */}
            <div
              className="relative rounded-[28px] bg-[#0B3022] px-6 pt-8 pb-7 sm:px-8 text-center text-[#F3EEE3] overflow-hidden"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 50% -10%, #1C6447 0%, #0B3022 52%, #061D14 100%)",
              }}
            >
              {/* Soft rotating golden light sheen across card */}
              {!reduced && (
                <motion.div
                  aria-hidden="true"
                  initial={{ x: "-120%", opacity: 0 }}
                  animate={{ x: ["-120%", "140%"], opacity: [0, 0.22, 0] }}
                  transition={{
                    duration: 3.4,
                    repeat: Infinity,
                    repeatDelay: 2.2,
                    ease: "easeInOut",
                  }}
                  className="pointer-events-none absolute inset-y-0 w-36 bg-gradient-to-r from-transparent via-[#F6D984] to-transparent -skew-x-12"
                />
              )}

              {/* Sweeping luxury corner gold ribbons (SVG hairlines) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 200 120"
                className="pointer-events-none absolute -top-2 -left-4 w-36 opacity-45"
              >
                <path
                  d="M0,95 C55,60 95,30 190,12"
                  fill="none"
                  stroke="#D4A843"
                  strokeWidth="1.6"
                />
                <path
                  d="M0,110 C60,72 105,40 195,26"
                  fill="none"
                  stroke="#F6D984"
                  strokeWidth="0.9"
                />
              </svg>
              <svg
                aria-hidden="true"
                viewBox="0 0 200 120"
                className="pointer-events-none absolute -bottom-2 -right-4 w-40 opacity-50 rotate-180"
              >
                <path
                  d="M0,95 C55,60 95,30 190,12"
                  fill="none"
                  stroke="#D4A843"
                  strokeWidth="1.8"
                />
                <path
                  d="M0,112 C62,72 108,42 195,26"
                  fill="none"
                  stroke="#F6D984"
                  strokeWidth="1"
                />
              </svg>

              {/* Close button */}
              <button
                type="button"
                onClick={dismiss}
                aria-label="Close New Year message"
                className="absolute top-3.5 right-3.5 z-20 w-9 h-9 rounded-full bg-white/[0.09] hover:bg-white/[0.2] text-[#F3EEE3]/85 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Tap-to-Pop Festive Emblem */}
              <motion.button
                type="button"
                onClick={handlePopMore}
                whileTap={{ scale: 0.9 }}
                animate={
                  popCount > 0 && !reduced
                    ? { rotate: [0, -8, 8, 0], scale: [1, 1.12, 1] }
                    : reduced
                    ? undefined
                    : { y: [0, -4, 0] }
                }
                transition={
                  popCount > 0
                    ? { duration: 0.45 }
                    : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }
                }
                title="Tap for more fireworks!"
                className="relative w-20 h-20 mx-auto mb-3 block cursor-pointer focus:outline-none"
              >
                <span className="absolute inset-0 rounded-full bg-[#D4A843]/40 blur-2xl animate-pulse" />
                <Image
                  src="/ajose-brand-pot.png"
                  alt="Àjọṣe emblem"
                  width={80}
                  height={80}
                  className="relative w-20 h-20 object-contain drop-shadow-[0_10px_24px_rgba(212,168,67,0.45)]"
                />
              </motion.button>

              {/* Badge row + Tap Pop pill */}
              <div className="flex items-center justify-center gap-2 mb-4">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4A843]/15 border border-[#D4A843]/45 text-[#F6D984] text-[10px] font-mono font-bold uppercase tracking-[0.16em]">
                  <Sparkles className="w-3 h-3" />
                  <span>Welcome to 2027</span>
                </span>
                {!reduced && (
                  <button
                    type="button"
                    onClick={handlePopMore}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.08] hover:bg-[#D4A843]/25 border border-[#D4A843]/30 text-[10px] font-mono font-bold text-[#F3EEE3]/90 transition cursor-pointer"
                  >
                    <span>Pop</span>
                    <Sparkles className="w-2.5 h-2.5 text-[#F6D984]" />
                  </button>
                )}
              </div>

              <h2
                id="new-year-2027-title"
                className="font-editorial text-[44px] sm:text-[50px] leading-[1.02] text-[#F3EEE3] drop-shadow-sm mb-1"
              >
                Happy New Year
              </h2>

              {/* Shimmering Gold Foil 2027 */}
              <motion.p
                initial={reduced ? undefined : { backgroundPosition: "0% 50%" }}
                animate={
                  reduced
                    ? undefined
                    : { backgroundPosition: ["0% 50%", "200% 50%"] }
                }
                transition={{ duration: 4.2, repeat: Infinity, ease: "linear" }}
                className="font-editorial italic text-[40px] sm:text-[48px] leading-[1.05] font-normal bg-clip-text text-transparent mb-4"
                style={{
                  backgroundImage:
                    "linear-gradient(90deg, #D4A843 0%, #FFF3C4 35%, #D4A843 55%, #F6D984 80%, #D4A843 100%)",
                  backgroundSize: "200% auto",
                }}
              >
                2027
              </motion.p>

              <p className="text-sm sm:text-[15px] leading-relaxed text-[#F3EEE3]/85 max-w-sm mx-auto mb-5">
                Thank you for standing with us. Wishing you and your circle steady progress, shared wins, and zero chasing all year long.
              </p>

              <div className="flex items-center justify-center gap-3 mb-4">
                <span className="w-12 h-px bg-gradient-to-r from-transparent to-[#D4A843]/70" />
                <Sparkles className="w-3.5 h-3.5 text-[#F6D984]" />
                <span className="w-12 h-px bg-gradient-to-l from-transparent to-[#D4A843]/70" />
              </div>

              <p className="font-editorial italic text-xl text-[#F6D984] mb-6">
                Turn by turn, no wahala.
              </p>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <Link
                  href="/signup"
                  onClick={() => {
                    trackEvent("new_year_2027_cta_click", { cta: "start_circle" });
                    dismiss();
                  }}
                  className="flex-1 min-h-[50px] px-5 py-3 rounded-full bg-gradient-to-r from-[#D4A843] via-[#F2CF72] to-[#D4A843] hover:brightness-105 text-[#07241A] font-extrabold text-sm transition inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-[0_10px_28px_rgba(212,168,67,0.38)]"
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
                  className="flex-1 min-h-[50px] px-5 py-3 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-[#D4A843]/40 text-[#F3EEE3] font-semibold text-sm transition inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Gamepad2 className="w-4 h-4 text-[#F6D984] shrink-0" />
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
