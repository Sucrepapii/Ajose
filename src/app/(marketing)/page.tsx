"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, Variants } from "framer-motion";
import {
  ShieldCheck,
  Lock,
  ArrowRight,
  Users,
  CreditCard,
  Landmark,
  Check,
  CheckCircle2,
  MessageCircle,
  UserCheck,
  BadgePercent,
} from "lucide-react";
import { MobileAppShowcase } from "@/components/MobileAppShowcase";
import { FAQSection } from "@/components/FAQSection";
import { InviteCodeModal } from "@/components/InviteCodeModal";
import { PotPreviewCalculator } from "@/components/PotPreviewCalculator";
import { LandingRetentionBar } from "@/components/LandingRetentionBar";
import { NewYear2027Modal } from "@/components/NewYear2027Modal";
import { trackEvent } from "@/components/Analytics";

const fadeIn: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: "easeOut" } },
};

const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08 },
  },
};

const WHATSAPP_SHARE_URL = `https://wa.me/?text=${encodeURIComponent(
  "Guys, let's run our Ajo on Àjọṣe! It's just like our regular Ajo, except bank debits, tracking, and payouts happen automatically. Zero WhatsApp chasing: https://ajose.ng/?utm_source=whatsapp_share"
)}`;

export default function Home() {
  const [inviteModalOpen, setInviteModalOpen] = useState(false);

  return (
    <main className="flex-1 flex flex-col items-center justify-center relative overflow-hidden bg-[#F3EEE3] text-[#111613]">
      {/* ================================================================
          BAND 1: HERO — Instant Clarity, Single-Line CTAs, Trust & Share
          ================================================================ */}
      <section className="w-full bg-[#0B3022] pt-14 pb-16 md:pt-20 md:pb-24 relative z-10 overflow-hidden border-b border-white/10">
        <div className="absolute top-[-15%] right-[-5%] w-[520px] h-[520px] bg-[#D4A843]/10 blur-[130px] rounded-full pointer-events-none" />

        <div className="container mx-auto px-5 sm:px-6 lg:px-12 max-w-7xl relative z-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left: Promise + Actions */}
            <motion.div
              variants={staggerContainer}
              initial="hidden"
              animate="visible"
              className="lg:col-span-7 z-20"
            >
              <motion.div
                variants={fadeIn}
                className="inline-flex flex-wrap items-center gap-2 px-3 sm:px-4 py-1.5 rounded-2xl sm:rounded-full bg-white/[0.08] border border-white/20 mb-7"
              >
                <span className="px-2.5 py-0.5 rounded-full bg-[#D4A843] text-[#0B3022] text-[10px] sm:text-xs font-black uppercase tracking-wider whitespace-nowrap">
                  Turn by turn, no wahala
                </span>
                <span className="text-xs sm:text-sm font-semibold text-[#F3EEE3]">
                  Automated Naira Ajo
                </span>
              </motion.div>

              <motion.h1
                variants={fadeIn}
                className="text-4xl sm:text-6xl lg:text-[4.25rem] font-bold tracking-[-0.03em] text-[#F3EEE3] mb-5 leading-[1.06]"
              >
                Run your Ajo{" "}
                <span className="block mt-1">
                  without{" "}
                  <span className="relative inline-block font-editorial italic font-normal text-white pr-1">
                    the chasing.
                    <svg
                      className="absolute -bottom-2 left-0 w-full h-3 text-[#D4A843]"
                      viewBox="0 0 240 14"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M3 10.5C62 3.5 154 2.5 237 8.5"
                        stroke="currentColor"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </span>
              </motion.h1>

              <motion.p
                variants={fadeIn}
                className="text-base sm:text-lg md:text-xl text-[#F3EEE3]/85 mb-8 leading-relaxed max-w-xl"
              >
                It&rsquo;s just like the Ajo you already do with friends, except bank debits, tracking, and payouts happen automatically.
              </motion.p>

              {/* Single-Line Pill CTAs */}
              <motion.div
                variants={fadeIn}
                className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3"
              >
                <Link
                  href="/signup"
                  onClick={() => trackEvent("hero_cta_click", { cta: "start_circle" })}
                  className="inline-flex w-full sm:w-auto h-12 sm:h-13 items-center justify-center rounded-full bg-[#D4A843] px-6 sm:px-7 text-sm sm:text-[15px] font-bold text-[#0B3022] shadow-[0_8px_30px_rgba(212,168,67,0.3)] hover:bg-[#e0b654] hover:scale-[1.02] active:scale-95 transition-all gap-2 whitespace-nowrap shrink-0"
                >
                  <span>Start an Ajo Circle</span>
                  <ArrowRight className="w-4 h-4 text-[#0B3022] shrink-0" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    trackEvent("hero_cta_click", { cta: "join_invite_code" });
                    setInviteModalOpen(true);
                  }}
                  className="inline-flex w-full sm:w-auto h-12 sm:h-13 items-center justify-center rounded-full border border-[#F3EEE3]/25 bg-white/[0.05] hover:bg-white/[0.1] px-5 sm:px-6 text-sm font-semibold text-[#F3EEE3] transition-all gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Join with Invite Code</span>
                  <ArrowRight className="w-4 h-4 text-[#D4A843] shrink-0" />
                </button>
              </motion.div>

              {/* Simple Above-the-Fold Trust Line */}
              <motion.div
                variants={fadeIn}
                className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-[#F3EEE3]/85 font-medium"
              >
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#D4A843] shrink-0" />
                  CAC Registered (BN: 9965199)
                </span>
                <span className="flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-[#D4A843] shrink-0" />
                  BVN Verified Members
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#D4A843] shrink-0" />
                  0% Payout Fee
                </span>
              </motion.div>

              {/* WhatsApp Share */}
              <motion.div variants={fadeIn} className="mt-4">
                <a
                  href={WHATSAPP_SHARE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEvent("whatsapp_share_clicked", { source: "hero" })}
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#D4A843] hover:text-[#f1cd70] underline underline-offset-4 decoration-[#D4A843]/50 transition"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Share with your Ajo group on WhatsApp →</span>
                </a>
              </motion.div>
            </motion.div>

            {/* Right: One Clean, Familiar Example Circle Card */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.15 }}
              className="lg:col-span-5"
            >
              <div className="rounded-3xl bg-[#071F16] border border-[#D4A843]/35 p-6 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.4)] text-[#F3EEE3]">
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-white/10">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-wider text-[#D4A843] font-bold">
                      Example Circle
                    </p>
                    <h2 className="text-lg font-bold text-white">Office Friends Ajo</h2>
                  </div>
                  <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                    Monthly • 5 Friends
                  </span>
                </div>

                <div className="flex items-baseline justify-between mb-5">
                  <div>
                    <span className="text-xs text-[#F3EEE3]/65 block">Each turn payout</span>
                    <span className="text-3xl font-extrabold font-mono text-white">₦500,000</span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-[#F3EEE3]/65 block">Per person</span>
                    <span className="text-base font-bold font-mono text-[#D4A843]">₦100,000/mo</span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {[
                    { name: "@Ada_S", turn: "Turn 1", status: "Paid Out", done: true },
                    { name: "@Tunde_K", turn: "Turn 2", status: "Up Next", done: false },
                    { name: "@Bisi_M", turn: "Turn 3", status: "Auto-Debit On", done: true },
                    { name: "@Chidi_O", turn: "Turn 4", status: "Auto-Debit On", done: true },
                  ].map((m) => (
                    <div
                      key={m.name}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-[#D4A843] font-bold">{m.turn}</span>
                        <span className="font-semibold text-white">{m.name}</span>
                      </div>
                      <span
                        className={`font-semibold ${
                          m.done ? "text-emerald-300" : "text-[#D4A843]"
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                  ))}
                </div>

                <p className="text-[11px] text-[#F3EEE3]/60 mt-4 text-center">
                  Members only see @aliases in chat &bull; Real names stay private
                </p>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ================================================================
          BAND 2: 2-TAP PAYOUT PREVIEW (Instant Personal Win)
          ================================================================ */}
      <PotPreviewCalculator />

      {/* ================================================================
          BAND 3: HOW IT WORKS + 3 PLAIN TRUST PILLARS
          ================================================================ */}
      <section
        id="how-it-works"
        className="w-full py-16 md:py-24 bg-[#F3EEE3] border-b border-[#0B3022]/10"
      >
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.1 }}
          variants={staggerContainer}
          className="container mx-auto px-5 sm:px-6 lg:px-12 max-w-6xl"
        >
          <motion.div variants={fadeIn} className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-mono font-bold uppercase tracking-widest text-[#0B3022]/70 block mb-2">
              How It Works
            </span>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.025em] text-[#111613] mb-3">
              Four simple steps.{" "}
              <span className="font-editorial italic font-normal text-[#0B3022]">
                No wahala.
              </span>
            </h2>
            <p className="text-sm sm:text-base text-[#111613]/75">
              Agree on the rules once. Àjọṣe handles collecting, tracking, and paying out every turn.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
            {[
              {
                num: "01",
                icon: Users,
                title: "Start a Circle",
                desc: "Pick the amount, how often you pay, and invite people you trust with one link.",
              },
              {
                num: "02",
                icon: UserCheck,
                title: "Verify & Link Bank",
                desc: "Everyone verifies their BVN and links their bank safely through Mono.",
              },
              {
                num: "03",
                icon: CreditCard,
                title: "Automatic Collection",
                desc: "On contribution day, each person's bank is debited automatically. No reminders needed.",
              },
              {
                num: "04",
                icon: Landmark,
                title: "Straight to Your Bank",
                desc: "The full pot goes directly to whose turn it is, and both sides confirm.",
              },
            ].map((step) => (
              <motion.div
                key={step.num}
                variants={fadeIn}
                className="bg-white rounded-3xl border border-[#0B3022]/10 p-6 shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <span className="text-xs font-mono font-bold text-[#0B3022]/55">
                      STEP {step.num}
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-[#0B3022] flex items-center justify-center text-[#D4A843]">
                      <step.icon className="w-4 h-4" />
                    </div>
                  </div>
                  <h3 className="text-lg font-bold text-[#0B3022] mb-1.5">{step.title}</h3>
                  <p className="text-sm text-[#0B3022]/70 leading-relaxed">{step.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* 3 Quiet Trust Cards */}
          <div id="features" className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                icon: ShieldCheck,
                title: "We Never See Your Bank PIN",
                desc: "Bank links run through licensed partner Mono. We never store your PIN or password.",
              },
              {
                icon: Users,
                title: "Everyone Sees Who Has Paid",
                desc: "A shared live tracker shows paid and unpaid turns clearly so there's zero confusion.",
              },
              {
                icon: Lock,
                title: "Private & Invite-Only",
                desc: "Strangers cannot join your group. Members use @aliases so real names stay protected.",
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-2xl bg-[#EAE3D2]/70 border border-[#0B3022]/10 p-5 flex items-start gap-3.5"
              >
                <div className="w-9 h-9 rounded-xl bg-[#0B3022]/10 flex items-center justify-center text-[#0B3022] shrink-0">
                  <card.icon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0B3022]">{card.title}</h3>
                  <p className="text-xs sm:text-sm text-[#0B3022]/70 mt-1 leading-relaxed">
                    {card.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="text-center mt-8 flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm font-bold">
            <Link
              href="/features"
              className="text-[#0B3022] hover:text-[#17553d] underline decoration-[#D4A843] underline-offset-4"
            >
              See all features →
            </Link>
            <span className="text-[#0B3022]/30">&bull;</span>
            <Link
              href="/security"
              className="text-[#0B3022] hover:text-[#17553d] underline decoration-[#D4A843] underline-offset-4"
            >
              How we keep your data safe →
            </Link>
          </div>
        </motion.div>
      </section>

      {/* ================================================================
          BAND 4: SIMPLE, HONEST FEES & RULES (One Single Source of Truth)
          ================================================================ */}
      <section className="w-full py-16 md:py-24 bg-white border-b border-[#0B3022]/10">
        <div className="container mx-auto px-5 sm:px-6 lg:px-12 max-w-6xl">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-mono font-bold uppercase tracking-widest text-[#0B3022]/70 block mb-2">
              Simple Pricing
            </span>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.025em] text-[#111613] mb-3">
              Clear fees.{" "}
              <span className="font-editorial italic font-normal text-[#0B3022]">
                No surprises.
              </span>
            </h2>
            <p className="text-sm sm:text-base text-[#111613]/75">
              Free to sign up. No monthly subscription. <strong>Àjọṣe charges 0% when you collect your pot.</strong>
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            {[
              {
                name: "Daily Ajo",
                price: "₦100",
                sub: "flat per debit",
                note: "Built for traders & daily savers. 0% payout fee.",
              },
              {
                name: "Weekly Ajo",
                price: "₦300",
                sub: "flat per debit",
                note: "Great for friends & weekly teams. 0% payout fee.",
              },
              {
                name: "Monthly Ajo",
                price: "2%",
                sub: "capped at ₦10,000 max",
                note: "Paid at debit so you receive your full pot. Drops to 0.5% with referrals.",
                highlight: true,
              },
            ].map((plan) => (
              <div
                key={plan.name}
                className={`rounded-3xl p-6 border flex flex-col justify-between ${
                  plan.highlight
                    ? "bg-[#0B3022] text-[#F3EEE3] border-[#D4A843]/50 shadow-md"
                    : "bg-[#FAF7F0] text-[#0B3022] border-[#0B3022]/12"
                }`}
              >
                <div>
                  <span
                    className={`text-xs font-mono font-bold uppercase tracking-wider ${
                      plan.highlight ? "text-[#D4A843]" : "text-[#0B3022]/65"
                    }`}
                  >
                    {plan.name}
                  </span>
                  <div className="flex items-baseline gap-2 mt-2 mb-3">
                    <span className="text-4xl font-black font-mono">{plan.price}</span>
                    <span
                      className={`text-xs font-mono font-semibold ${
                        plan.highlight ? "text-[#F3EEE3]/75" : "text-[#0B3022]/65"
                      }`}
                    >
                      {plan.sub}
                    </span>
                  </div>
                  <p
                    className={`text-sm leading-relaxed ${
                      plan.highlight ? "text-[#F3EEE3]/80" : "text-[#0B3022]/75"
                    }`}
                  >
                    {plan.note}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Honest Plain-English Rules Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-3xl bg-[#FAF7F0] border border-[#0B3022]/10 p-6 text-xs sm:text-sm text-[#0B3022]/80">
            <div className="space-y-2.5">
              <p className="font-bold text-[#0B3022] flex items-center gap-2">
                <BadgePercent className="w-4 h-4 text-[#D4A843] shrink-0" />
                How Fee Discounts Work
              </p>
              <div className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Automatic Referral Discount:</strong> Refer friends to drop your monthly fee from <strong>2.0% down to 0.5%</strong> automatically.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Running 6+ Circles?</strong> Request a lower custom Organizer rate (1.5% for 6 to 10 circles, 1.0% for 11+) via Support.
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="font-bold text-[#0B3022] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#D4A843] shrink-0" />
                Fair Protection Rules
              </p>
              <div className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Optional Organizer Fee:</strong> Circle admins may set <strong>0% to 10% max</strong> for running the group (always shown before you join).
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Leaving Early:</strong> Once active, leaving mid-cycle carries a <strong>15% exit fee</strong> (10% platform, 5% organizer).
                </span>
              </div>
            </div>
          </div>

          {/* Compact Who Uses Àjọṣe Strip */}
          <div className="mt-10 text-center">
            <p className="text-xs font-mono font-bold uppercase tracking-widest text-[#0B3022]/55 mb-3">
              Built for every kind of circle
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {["Friends & Squads", "Office & Salary", "Family Groups", "Traders & Co-ops"].map(
                (label) => (
                  <span
                    key={label}
                    className="px-4 py-2 rounded-full bg-[#F3EEE3] border border-[#0B3022]/10 text-xs font-bold text-[#0B3022]"
                  >
                    {label}
                  </span>
                )
              )}
              <Link
                href="/play"
                className="px-4 py-2 rounded-full bg-[#0B3022] text-[#D4A843] text-xs font-bold hover:bg-[#134733] transition"
              >
                Play the Ajo Game →
              </Link>
              <Link
                href="/pricing"
                className="px-4 py-2 rounded-full border border-[#0B3022]/20 text-xs font-bold text-[#0B3022] hover:bg-[#F3EEE3] transition"
              >
                Organizer Profit Calculator →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          BAND 5: MOBILE APP + TOP 5 FAQ + FINAL CTA
          ================================================================ */}
      <MobileAppShowcase />
      <FAQSection />

      <section className="w-full py-16 md:py-24 bg-[#0B3022] relative z-10 overflow-hidden">
        <div className="container mx-auto px-5 sm:px-6 lg:px-12 max-w-4xl text-center">
          <h2 className="text-3xl sm:text-5xl font-bold text-[#F3EEE3] tracking-[-0.025em] mb-4">
            Ready to start your{" "}
            <span className="font-editorial italic font-normal text-[#D4A843]">
              first circle?
            </span>
          </h2>
          <p className="text-base sm:text-lg text-[#F3EEE3]/75 mb-8 max-w-xl mx-auto">
            Set up your group in 2 minutes. Turn by turn, no wahala.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <Link
              href="/signup"
              onClick={() => trackEvent("hero_cta_click", { cta: "footer_start_circle" })}
              className="inline-flex w-full sm:w-auto min-h-[52px] items-center justify-center rounded-full bg-[#D4A843] px-8 py-3 text-base font-bold text-[#0B3022] shadow-[0_8px_30px_rgba(212,168,67,0.3)] hover:bg-[#e0b654] transition gap-2 whitespace-nowrap"
            >
              <span>Start an Ajo Circle</span>
              <ArrowRight className="w-5 h-5 shrink-0" />
            </Link>
            <a
              href={WHATSAPP_SHARE_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent("whatsapp_share_clicked", { source: "footer_cta" })}
              className="inline-flex w-full sm:w-auto min-h-[52px] items-center justify-center rounded-full border border-[#F3EEE3]/25 bg-white/[0.06] hover:bg-white/[0.12] px-6 py-3 text-sm font-semibold text-[#F3EEE3] transition gap-2 whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Share on WhatsApp</span>
            </a>
          </div>
        </div>
      </section>

      <InviteCodeModal open={inviteModalOpen} onClose={() => setInviteModalOpen(false)} />
      <LandingRetentionBar onOpenInvite={() => setInviteModalOpen(true)} />
      <NewYear2027Modal />
    </main>
  );
}
