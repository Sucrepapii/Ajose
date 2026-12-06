"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Sparkles, X } from "lucide-react";

export function WrappedDecemberBanner({ year }: { year: number }) {
  const storageKey = `ajose_wrapped_banner_dismissed_${year}`;
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(storageKey) === "1") {
        setDismissed(true);
      }
    } catch {}
  }, [storageKey]);

  if (dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(storageKey, "1");
    } catch {}
  };

  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0B3022] via-[#10422F] to-[#0B3022] border-2 border-[#D4A843]/60 p-5 sm:p-6 text-[#FAF7F0] shadow-lg">
      {/* Subtle Gold Glow */}
      <div
        className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full opacity-25 blur-3xl"
        style={{ background: "#D4A843" }}
      />

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss Wrapped banner"
        className="absolute top-3.5 right-3.5 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#FAF7F0]/75 hover:text-white transition cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pr-6">
        <div className="flex items-center gap-4">
          <div className="w-13 h-13 rounded-2xl bg-[#D4A843]/20 border border-[#D4A843]/50 flex items-center justify-center shrink-0">
            <Image
              src="/ajose-brand-pot.png"
              alt="Àjọṣe"
              width={36}
              height={36}
              className="w-8 h-8 object-contain"
            />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/40 text-[#D4A843] font-mono text-[10px] font-extrabold uppercase tracking-widest mb-1">
              <Sparkles className="w-3 h-3" />
              December {year} Exclusive
            </div>
            <h3 className="text-lg sm:text-xl font-serif font-extrabold text-white tracking-tight">
              Your {year} <span className="text-[#D4A843]">Àjọṣe</span> Wrapped is live!
            </h3>
            <p className="text-xs sm:text-sm text-[#FAF7F0]/75 mt-0.5">
              Unwrap your total Naira stacked, payout moments, sweep streak, and shareable Saver Persona.
            </p>
          </div>
        </div>

        <Link
          href="/dashboard/wrapped"
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-gradient-to-r from-[#E6C265] to-[#C8962E] text-[#0B3022] font-extrabold text-xs sm:text-sm shadow-md hover:brightness-105 transition shrink-0"
        >
          <span>Unwrap Now</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
