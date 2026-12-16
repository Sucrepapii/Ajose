"use client";

import Image from "next/image";
import Link from "next/link";
import { Compass, ShieldCheck, CheckCircle2, Sparkles, ArrowRight, MessageCircle } from "lucide-react";

export function MeetEzinneShowcase() {
  const triggerPreviewTour = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ajose:open-ezinne-preview"));
    }
  };

  const triggerAskEzinne = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ajose:open-ezinne-concierge"));
    }
  };

  return (
    <section className="w-full py-16 md:py-24 bg-[#FAF7F0] relative z-10 border-b border-[#0B3022]/10">
      <div className="container mx-auto px-6 lg:px-12 max-w-6xl">
        <div className="rounded-3xl bg-[#0B3022] text-[#F3EEE3] border border-[#D4A843]/35 overflow-hidden shadow-[0_24px_60px_rgba(11,48,34,0.16)] relative">
          {/* Subtle Ambient Gold Glow */}
          <div className="absolute -top-24 -right-24 w-80 h-80 bg-[#D4A843]/15 blur-[100px] rounded-full pointer-events-none" />

          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 p-6 sm:p-10 lg:p-12 relative z-10">
            {/* Left: Ezinne 3D Visual Card */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="relative w-full max-w-[300px] sm:max-w-[330px] aspect-[4/4.3] rounded-3xl bg-gradient-to-b from-[#134733] to-[#071F16] border border-[#D4A843]/40 p-4 flex items-center justify-center overflow-hidden shadow-2xl">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(212,168,67,0.28),transparent_68%)]" />
                <div className="relative w-full h-full">
                  <Image
                    src="/guide/ezinne-welcome.webp"
                    alt="Ezinne — Your Àjọṣe In-App Guide in Emerald & Gold Traditional Attire"
                    fill
                    sizes="(max-width: 1024px) 300px, 340px"
                    className="object-contain object-top drop-shadow-2xl"
                  />
                </div>
                <div className="absolute bottom-3 left-3 right-3 rounded-2xl bg-[#061B13]/85 backdrop-blur-md border border-[#D4A843]/35 px-3.5 py-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-[#F3EEE3]">Ezinne</p>
                    <p className="text-[10px] font-mono text-[#D4A843]">
                      In-App Concierge &amp; Guide
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-[10px] font-mono font-bold text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Always On
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Copy, Trust Callouts & Tour Trigger */}
            <div className="lg:col-span-7 space-y-5 text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D4A843]/15 border border-[#D4A843]/35 text-[#D4A843] text-[11px] font-mono font-bold uppercase tracking-widest">
                <Sparkles className="w-3.5 h-3.5" />
                Meet Your Personal Àjọṣe Guide
              </div>

              <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-[1.1] text-[#F3EEE3]">
                Never figure out Ajo{" "}
                <span className="font-editorial italic font-normal text-[#D4A843]">
                  alone.
                </span>
              </h2>

              <p className="text-sm sm:text-base text-[#F3EEE3]/80 leading-relaxed max-w-xl">
                Whether it&apos;s your very first savings circle or you&apos;re
                running a 12-member group, <strong>Ezinne</strong> walks you
                through your @alias setup, Mono BVN OTP check, and Direct Debit
                mandate step by step inside the app.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-1">
                  <Compass className="w-4 h-4 text-[#D4A843]" />
                  <p className="text-xs font-extrabold text-[#F3EEE3]">
                    Guided Walkthrough
                  </p>
                  <p className="text-[11px] text-[#F3EEE3]/65 leading-snug">
                    Clear, visual onboarding from signup to your first payout.
                  </p>
                </div>

                <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-1">
                  <CheckCircle2 className="w-4 h-4 text-[#D4A843]" />
                  <p className="text-xs font-extrabold text-[#F3EEE3]">
                    Live Setup Checklist
                  </p>
                  <p className="text-[11px] text-[#F3EEE3]/65 leading-snug">
                    Tracks BVN, bank link, mandate &amp; circle progress in real time.
                  </p>
                </div>

                <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-1">
                  <ShieldCheck className="w-4 h-4 text-[#D4A843]" />
                  <p className="text-xs font-extrabold text-[#F3EEE3]">
                    Privacy-First Tips
                  </p>
                  <p className="text-[11px] text-[#F3EEE3]/65 leading-snug">
                    Explains your @alias privacy &amp; 15% defaulter reserve clearly.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={triggerAskEzinne}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#D4A843] hover:bg-[#e0b654] text-[#0B3022] font-extrabold text-sm transition shadow-[0_10px_28px_rgba(212,168,67,0.28)] cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  Ask Ezinne Anything
                </button>
                <button
                  type="button"
                  onClick={triggerPreviewTour}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-[#F3EEE3] font-bold text-sm transition cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-[#D4A843]" />
                  30-Second Tour
                </button>
                <Link
                  href="/signup"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-3.5 rounded-full text-[#D4A843] hover:underline font-bold text-sm transition"
                >
                  <span>Start Free</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
