"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, MessageCircle, ShieldCheck, Sparkles } from "lucide-react";
import { trackEvent } from "@/components/Analytics";

const AMOUNTS = [20000, 50000, 100000, 250000];
const SIZES = [4, 6, 10, 12];

export function PotPreviewCalculator() {
  const [amount, setAmount] = useState(50000);
  const [members, setMembers] = useState(10);
  const [frequency, setFrequency] = useState<"monthly" | "weekly">("monthly");

  const potTotal = amount * members;
  const durationLabel =
    frequency === "monthly" ? `${members} months` : `${members} weeks`;
  const feeText =
    frequency === "monthly"
      ? `2% max (₦${Math.min(10000, Math.round(amount * 0.02)).toLocaleString()}/debit)`
      : "Flat ₦300/debit";

  const whatsappMessage = encodeURIComponent(
    `Guys, let's run our Ajo on Àjọṣe so nobody has to chase anyone!\n\n` +
      `• ₦${amount.toLocaleString()} ${frequency} × ${members} friends\n` +
      `• Each person collects ₦${potTotal.toLocaleString()} on their turn (0% payout fee)\n` +
      `• Automated Mono direct debit + BVN verification\n\n` +
      `Check it out: https://ajose.ng/?utm_source=whatsapp_share`
  );

  const prefillHref = `/signup?amount=${amount}&members=${members}&freq=${frequency}`;

  const persistPrefill = () => {
    try {
      localStorage.setItem(
        "ajose_prefill_circle",
        JSON.stringify({ amount, members, frequency })
      );
    } catch {
      // Ignore storage errors
    }
    trackEvent("pot_preview_cta_click", {
      amount,
      members,
      frequency,
      pot_total: potTotal,
    });
  };

  return (
    <section className="w-full py-14 sm:py-20 bg-[#FAF7F0] border-b border-[#0B3022]/10 relative z-10">
      <div className="container mx-auto px-5 sm:px-6 lg:px-12 max-w-6xl">
        <div className="rounded-3xl bg-white border border-[#0B3022]/12 shadow-[0_18px_50px_rgba(11,48,34,0.07)] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left: 2-Tap Controls */}
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 space-y-6">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B3022]/[0.06] border border-[#0B3022]/10 text-[11px] font-mono font-bold uppercase tracking-wider text-[#0B3022] mb-3">
                <Sparkles className="w-3.5 h-3.5 text-[#D4A843]" />
                <span>2-Tap Payout Preview</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0B3022] tracking-tight leading-snug">
                See what you collect on{" "}
                <span className="font-editorial italic font-normal underline decoration-[#D4A843] decoration-2 underline-offset-4">
                  your turn.
                </span>
              </h2>
            </div>

            {/* Frequency Toggle */}
            <div className="inline-flex p-1 rounded-full bg-[#F3EEE3] border border-[#0B3022]/10">
              {(["monthly", "weekly"] as const).map((freq) => (
                <button
                  key={freq}
                  type="button"
                  onClick={() => {
                    setFrequency(freq);
                    trackEvent("pot_preview_interacted", { field: "frequency", value: freq });
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold capitalize transition cursor-pointer ${
                    frequency === freq
                      ? "bg-[#0B3022] text-[#D4A843] shadow-xs"
                      : "text-[#0B3022]/70 hover:text-[#0B3022]"
                  }`}
                >
                  {freq} Circle
                </button>
              ))}
            </div>

            {/* Contribution Picker */}
            <div className="space-y-2">
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]/60">
                1. Contribution per person
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AMOUNTS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setAmount(val);
                      trackEvent("pot_preview_interacted", { field: "amount", value: val });
                    }}
                    className={`min-h-[44px] rounded-xl font-mono text-xs sm:text-sm font-extrabold border transition cursor-pointer ${
                      amount === val
                        ? "bg-[#0B3022] text-[#D4A843] border-[#0B3022] shadow-xs"
                        : "bg-[#FAF7F0] text-[#0B3022] border-[#0B3022]/15 hover:border-[#D4A843]"
                    }`}
                  >
                    ₦{val.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            {/* Group Size Picker */}
            <div className="space-y-2">
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]/60">
                2. Friends in your circle
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SIZES.map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => {
                      setMembers(count);
                      trackEvent("pot_preview_interacted", { field: "members", value: count });
                    }}
                    className={`min-h-[44px] rounded-xl font-mono text-xs sm:text-sm font-extrabold border transition cursor-pointer ${
                      members === count
                        ? "bg-[#0B3022] text-[#D4A843] border-[#0B3022] shadow-xs"
                        : "bg-[#FAF7F0] text-[#0B3022] border-[#0B3022]/15 hover:border-[#D4A843]"
                    }`}
                  >
                    {count} people
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Live Outcome Card */}
          <div className="lg:col-span-5 bg-[#0B3022] text-[#F3EEE3] p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#D4A843]">
                Your Guaranteed Turn Pot
              </span>
              <div>
                <p className="text-4xl sm:text-5xl font-extrabold font-mono text-white tracking-tight">
                  ₦{potTotal.toLocaleString()}
                </p>
                <p className="text-xs sm:text-sm text-[#F3EEE3]/75 mt-2">
                  Paid straight to your verified bank over {durationLabel} with{" "}
                  <strong className="text-[#D4A843]">₦0 deducted at payout.</strong>
                </p>
              </div>

              <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#F3EEE3]/65">Per-turn debit</span>
                  <span className="font-mono font-bold text-white">
                    ₦{amount.toLocaleString()} / {frequency === "monthly" ? "mo" : "wk"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#F3EEE3]/65">Automation fee</span>
                  <span className="font-mono font-bold text-[#D4A843]">{feeText}</span>
                </div>
                <div className="flex justify-between gap-2 pt-2 border-t border-white/10">
                  <span className="text-[#F3EEE3]/75 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Payout fee
                  </span>
                  <span className="font-mono font-bold text-emerald-400">0% (Free)</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <Link
                href={prefillHref}
                onClick={persistPrefill}
                className="w-full min-h-[48px] rounded-full bg-[#D4A843] hover:bg-[#e0b654] text-[#0B3022] font-bold text-sm inline-flex items-center justify-center gap-2 transition shadow-md whitespace-nowrap"
              >
                <span>Create This Circle</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>

              <a
                href={`https://wa.me/?text=${whatsappMessage}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackEvent("whatsapp_share_clicked", {
                    source: "pot_preview",
                    amount,
                    members,
                  })
                }
                className="w-full min-h-[44px] rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-[#F3EEE3] font-semibold text-xs inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Send this to your Ajo group on WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
