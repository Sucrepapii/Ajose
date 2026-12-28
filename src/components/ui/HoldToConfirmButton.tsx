"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Loader2, Check } from "lucide-react";

export type HoldButtonVariant = "danger" | "gold" | "emerald";

export interface HoldToConfirmButtonProps {
  /** Idle label displayed inside the button */
  label: string;
  /** Optional label shown while holding (defaults to "Keep holding...") */
  holdingLabel?: string;
  /** Label shown while async loading is active */
  loadingLabel?: string;
  /** Hold duration in milliseconds (1500 for opt-ins, 2000 for destructive/money) */
  durationMs?: number;
  /** Brand color scheme */
  variant?: HoldButtonVariant;
  /** Callback fired once hold reaches 100% */
  onConfirm: () => void | Promise<void>;
  /** Disables interaction (e.g. when checkbox isn't checked yet) */
  disabled?: boolean;
  /** Shows spinner & locks button while an async action is in flight */
  loading?: boolean;
  /** Optional leading icon rendered inside the button */
  icon?: React.ReactNode;
  /** Additional Tailwind classes (e.g. w-full, flex-1, text-xs) */
  className?: string;
  /** Optional accessible title */
  title?: string;
  /** Show the "Hold 1.5s" / "Hold 2s" micro-badge (default true) */
  showDurationBadge?: boolean;
}

const VARIANT_STYLES: Record<
  HoldButtonVariant,
  {
    base: string;
    fill: string;
    badge: string;
  }
> = {
  danger: {
    base: "bg-red-600/90 hover:bg-red-600 text-white border border-red-500/50 shadow-sm",
    fill: "bg-red-900/90",
    badge: "bg-black/25 text-white/95",
  },
  gold: {
    base: "bg-[#0B3022] hover:bg-[#103E2C] text-[#D4A843] border border-[#D4A843]/45 shadow-sm",
    fill: "bg-[#D4A843]/30",
    badge: "bg-[#D4A843]/20 text-[#D4A843] border border-[#D4A843]/35",
  },
  emerald: {
    base: "bg-emerald-700 hover:bg-emerald-800 text-white border border-emerald-500/40 shadow-sm",
    fill: "bg-emerald-950/60",
    badge: "bg-black/20 text-emerald-100",
  },
};

/**
 * Tactile "Press & Hold to Confirm" button for all double opt-in, double opt-out,
 * financial disbursement, and destructive confirmation actions across Àjọṣe.
 *
 * Features:
 * - Smooth 60fps progress fill bar (requestAnimationFrame)
 * - Release early = safe cancel with gentle hint (prevents accidental clicks)
 * - Touch/mobile-safe: blocks text selection & long-press context menu
 * - Accessible: supports holding Space or Enter key
 * - Mobile haptic feedback on completion (navigator.vibrate)
 */
export function HoldToConfirmButton({
  label,
  holdingLabel = "Keep holding...",
  loadingLabel = "Processing...",
  durationMs = 1500,
  variant = "danger",
  onConfirm,
  disabled = false,
  loading = false,
  icon,
  className = "",
  title,
  showDurationBadge = true,
}: HoldToConfirmButtonProps) {
  const [progress, setProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [justCompleted, setJustCompleted] = useState(false);
  const [earlyHint, setEarlyHint] = useState(false);

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onConfirmRef = useRef(onConfirm);

  useEffect(() => {
    onConfirmRef.current = onConfirm;
  }, [onConfirm]);

  const stopAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    startTimeRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopAnimation();
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    };
  }, [stopAnimation]);

  const triggerEarlyHint = useCallback(() => {
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    setEarlyHint(true);
    hintTimerRef.current = setTimeout(() => setEarlyHint(false), 1400);
  }, []);

  const cancelHold = useCallback(
    (showHint = false) => {
      const wasHolding = startTimeRef.current !== null && !completedRef.current;
      stopAnimation();
      setIsHolding(false);
      setProgress(0);
      if (showHint && wasHolding) {
        triggerEarlyHint();
      }
    },
    [stopAnimation, triggerEarlyHint]
  );

  const startHold = useCallback(() => {
    if (disabled || loading || startTimeRef.current !== null) return;
    completedRef.current = false;
    setJustCompleted(false);
    setEarlyHint(false);
    setIsHolding(true);
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      if (startTimeRef.current === null) return;
      const elapsed = now - startTimeRef.current;
      const pct = Math.min(1, elapsed / durationMs);
      setProgress(pct);

      if (pct >= 1) {
        completedRef.current = true;
        stopAnimation();
        setIsHolding(false);
        setJustCompleted(true);
        try {
          if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
            navigator.vibrate([20, 30, 40]);
          }
        } catch {}
        Promise.resolve(onConfirmRef.current()).finally(() => {
          setTimeout(() => {
            setJustCompleted(false);
            setProgress(0);
          }, 450);
        });
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [disabled, loading, durationMs, stopAnimation]);

  // Cancel safely if browser window loses focus mid-hold
  useEffect(() => {
    if (!isHolding) return;
    const onBlur = () => cancelHold(false);
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [isHolding, cancelHold]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || loading) return;
    if ((e.key === " " || e.key === "Enter") && !e.repeat) {
      e.preventDefault();
      startHold();
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!completedRef.current) {
        cancelHold(true);
      }
    }
  };

  const style = VARIANT_STYLES[variant];
  const durationLabel = durationMs % 1000 === 0 ? `${durationMs / 1000}s` : `${(durationMs / 1000).toFixed(1)}s`;
  const remainingSec = Math.max(0.1, ((1 - progress) * durationMs) / 1000).toFixed(1);

  return (
    <button
      type="button"
      disabled={disabled || loading}
      title={title || `Press and hold for ${durationLabel} to confirm`}
      aria-label={`${label} (press and hold for ${durationLabel} to confirm)`}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        startHold();
      }}
      onPointerUp={(e) => {
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {}
        if (!completedRef.current) {
          cancelHold(true);
        }
      }}
      onPointerCancel={() => cancelHold(false)}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse" && !completedRef.current && isHolding) {
          cancelHold(false);
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      className={`relative overflow-hidden select-none touch-none inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold leading-tight text-center transition-transform cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
        isHolding ? "scale-[0.985]" : "scale-100"
      } ${style.base} ${className}`}
    >
      {/* 60fps Liquid Hold Progress Fill */}
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 pointer-events-none ${style.fill}`}
        style={{
          width: `${Math.round(progress * 1000) / 10}%`,
          transition: isHolding ? "none" : "width 180ms ease-out",
        }}
      />

      {/* Foreground Content */}
      <span className="relative z-10 inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 min-w-0 max-w-full">
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>{loadingLabel}</span>
          </>
        ) : justCompleted ? (
          <>
            <Check className="w-4 h-4 shrink-0" />
            <span>Confirmed</span>
          </>
        ) : isHolding ? (
          <>
            <span>{holdingLabel}</span>
            <span className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-extrabold shrink-0 whitespace-nowrap ${style.badge}`}>
              {remainingSec}s
            </span>
          </>
        ) : earlyHint ? (
          <span>Hold {durationLabel} to confirm</span>
        ) : (
          <>
            {icon && <span className="shrink-0">{icon}</span>}
            <span>{label}</span>
            {showDurationBadge && (
              <span className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-extrabold shrink-0 whitespace-nowrap ${style.badge}`}>
                Hold {durationLabel}
              </span>
            )}
          </>
        )}
      </span>
    </button>
  );
}
