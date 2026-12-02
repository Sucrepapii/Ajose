"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import Script from "next/script";
import { useSearchParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import QRCode from "qrcode";
import {
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Share2,
  ShieldCheck,
  Store,
  Users,
  User,
  Wallet,
  CreditCard,
  AlertTriangle,
  Sparkles,
  QrCode,
  ArrowLeft,
  X,
  CalendarClock,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { CATEGORY_META, FlexSplitCategory, formatNaira } from "@/utils/flexsplitShared";
import { FlexSplitLegalConsentBox } from "@/components/FlexSplitLegalConsentBox";

interface TrackerVendor {
  id: string;
  business_name: string;
  slug: string;
  tier: "independent" | "enterprise";
  category: FlexSplitCategory;
  address?: string | null;
  tagline?: string | null;
}

interface TrackerPlan {
  id: string;
  plan_code: string;
  vendor_id?: string | null;
  initiated_by: "customer" | "vendor";
  payout_destination: "vendor" | "user_account";
  buyer_name: string;
  mode: "solo" | "group_split";
  title: string;
  product_url?: string | null;
  category: FlexSplitCategory;
  item_type: string;
  target_amount_naira: number;
  fee_pct: number;
  fee_amount_naira: number;
  total_payable_naira: number;
  amount_paid_naira: number;
  installment_count: number;
  frequency: string;
  group_slots: number;
  is_hard_deadline: boolean;
  deadline_at: string;
  grace_deadline_at?: string | null;
  grace_used: boolean;
  status: string;
  voucher_code?: string | null;
  redeemed_at?: string | null;
  created_at: string;
  vendor?: TrackerVendor | null;
}

interface TrackerInstallment {
  id: string;
  slot_number: number;
  label: string;
  display_name?: string | null;
  amount_due_naira: number;
  amount_paid_naira: number;
  due_date?: string | null;
  status: "pending" | "partial" | "paid" | "overdue";
  paid_at?: string | null;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  active: { label: "Funding Active", cls: "bg-emerald-100 text-emerald-900 border-emerald-200" },
  grace_period: { label: "7-Day Grace Active", cls: "bg-amber-100 text-amber-900 border-amber-300" },
  fully_funded: { label: "100% Funded — Voucher Ready", cls: "bg-[#D4A843]/25 text-[#0B3022] border-[#D4A843]" },
  redeemed: { label: "Redeemed — Settling", cls: "bg-blue-100 text-blue-900 border-blue-200" },
  settled: { label: "Settled & Completed", cls: "bg-emerald-200 text-emerald-950 border-emerald-300" },
  refunded: { label: "Refunded", cls: "bg-stone-200 text-stone-800 border-stone-300" },
  cancelled: { label: "Cancelled", cls: "bg-red-100 text-red-900 border-red-200" },
};

export function FlexSplitTrackerClient({ planCode }: { planCode: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = useMemo(() => createClient(), []);

  const [plan, setPlan] = useState<TrackerPlan | null>(null);
  const [installments, setInstallments] = useState<TrackerInstallment[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [hasSignedConsent, setHasSignedConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [oneTimePin, setOneTimePin] = useState<string | null>(null);
  const [activatingGrace, setActivatingGrace] = useState(false);

  // Payment modal state
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedInstallment, setSelectedInstallment] = useState<TrackerInstallment | null>(null);
  const [customTopUpAmount, setCustomTopUpAmount] = useState("");
  const [payerName, setPayerName] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [payerPhone, setPayerPhone] = useState("");
  const [gateway, setGateway] = useState<"paylode" | "flutterwave">("paylode");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const loadPlan = useCallback(async () => {
    try {
      const res = await fetch(`/api/flexsplit/plans?code=${encodeURIComponent(planCode)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.plan) {
        setNotFound(true);
        setPlan(null);
      } else {
        setNotFound(false);
        setPlan(data.plan);
        setInstallments(data.installments || []);
        setIsOwner(Boolean(data.isOwner));
        setHasSignedConsent(Boolean(data.hasSignedConsent));
        if (data.hasSignedConsent) setConsentAccepted(true);
      }
    } catch {
      toast.error("Unable to load FlexSplit tracker.");
    } finally {
      setLoading(false);
    }
  }, [planCode]);

  useEffect(() => {
    loadPlan();
  }, [loadPlan]);

  // Prefill payer details if user is logged in
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setPayerEmail((prev) => prev || data.user?.email || "");
        const metaName =
          data.user.user_metadata?.full_name ||
          [data.user.user_metadata?.first_name, data.user.user_metadata?.last_name]
            .filter(Boolean)
            .join(" ");
        if (metaName) setPayerName((prev) => prev || metaName);
      }
    });
  }, [supabase]);

  // Generate QR code when voucher is issued
  useEffect(() => {
    if (plan?.voucher_code) {
      QRCode.toDataURL(plan.voucher_code, {
        width: 220,
        margin: 2,
        color: { dark: "#0B3022", light: "#FFFFFF" },
      })
        .then(setQrDataUrl)
        .catch(() => {});
    }
  }, [plan?.voucher_code]);

  const verifyPayment = useCallback(
    async (reference: string, transactionId?: string | null) => {
      const toastId = toast.loading("Verifying payment on Àjọṣe escrow ledger...");
      try {
        const res = await fetch("/api/flexsplit/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference, transactionId: transactionId || null }),
        });
        const data = await res.json();
        if (res.ok && data.verified) {
          if (data.oneTimeVoucherPin) {
            setOneTimePin(data.oneTimeVoucherPin);
          }
          toast.success(
            data.reachedGoal
              ? "🎉 100% Funded! Your Redemption Voucher & 6-digit PIN have been issued!"
              : `Payment verified (${formatNaira(data.verifiedAmountNaira)})!`,
            { id: toastId, duration: 6000 }
          );
          setPayModalOpen(false);
          await loadPlan();
        } else {
          toast.error(data.error || "Payment verification failed.", { id: toastId, duration: 6000 });
        }
      } catch {
        toast.error("Network error verifying payment.", { id: toastId });
      } finally {
        setIsProcessing(false);
      }
    },
    [loadPlan]
  );

  // Auto-verify Flutterwave redirect callback params
  useEffect(() => {
    const verifyRef = searchParams.get("verify_ref") || searchParams.get("tx_ref");
    const statusParam = searchParams.get("status");
    const txId = searchParams.get("transaction_id");
    if (verifyRef && statusParam !== "cancelled") {
      verifyPayment(verifyRef, txId).then(() => {
        router.replace(`/flexsplit/${planCode}`);
      });
    }
  }, [searchParams, verifyPayment, router, planCode]);

  const openPayModal = (inst: TrackerInstallment | null) => {
    setSelectedInstallment(inst);
    if (!inst && plan) {
      const rem = Math.max(1000, Number(plan.total_payable_naira) - Number(plan.amount_paid_naira));
      setCustomTopUpAmount(String(Math.min(rem, Math.max(5000, Math.ceil(rem / 2)))));
    }
    setPayModalOpen(true);
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan) return;

    if (!hasSignedConsent && !consentAccepted) {
      toast.error("You must accept the Neutral Channel & Buyer Due-Diligence Agreement before paying.");
      return;
    }

    setIsProcessing(true);
    try {
      const res = await fetch("/api/flexsplit/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planCode: plan.plan_code,
          installmentId: selectedInstallment?.id || null,
          customTopUpAmountNaira: !selectedInstallment ? Number(customTopUpAmount) : undefined,
          payerName: payerName.trim(),
          payerEmail: payerEmail.trim(),
          payerPhone: payerPhone.trim(),
          gateway,
          consentAccepted: hasSignedConsent || consentAccepted,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not initialize checkout.");
        setIsProcessing(false);
        return;
      }

      setHasSignedConsent(true);

      // 1. Primary Gateway: Paylode Inline Widget
      if (data.gateway === "paylode") {
        if (typeof window !== "undefined" && window.PaylodeCheckout?.pay) {
          window.PaylodeCheckout.pay({
            key: data.publicKey,
            email: data.email,
            amount: data.amountKobo,
            reference: data.reference,
            currency: "NGN",
            metadata: {
              planCode: plan.plan_code,
              installmentId: selectedInstallment?.id || "flexible",
            },
            onSuccess: (payRes) => {
              verifyPayment(payRes.reference || data.reference);
            },
            onFailed: () => {
              toast.error("Paylode payment did not complete. You can retry or switch to Flutterwave fallback.");
              setIsProcessing(false);
            },
            onClose: () => {
              setIsProcessing(false);
            },
            onError: (err) => {
              toast.error(err?.message || "Paylode widget error. Try Flutterwave fallback.");
              setIsProcessing(false);
            },
          });
          return;
        }
        toast.error("Paylode widget is still loading. Please retry in a second or select Flutterwave fallback.");
        setIsProcessing(false);
        return;
      }

      // 2. Fallback Gateway: Flutterwave Hosted Checkout
      if (data.gateway === "flutterwave" && data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
        return;
      }

      toast.error("No checkout handler available.");
      setIsProcessing(false);
    } catch {
      toast.error("Network error starting checkout.");
      setIsProcessing(false);
    }
  };

  const handleActivateGrace = async () => {
    if (!plan) return;
    setActivatingGrace(true);
    try {
      const res = await fetch(`/api/flexsplit/plans/${encodeURIComponent(plan.plan_code)}/grace`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not activate 7-day grace period.");
      } else {
        toast.success(data.message || "7-day grace period activated!");
        await loadPlan();
      }
    } catch {
      toast.error("Network error activating grace period.");
    } finally {
      setActivatingGrace(false);
    }
  };

  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/flexsplit/${planCode}` : "";

  const copyShareLink = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    toast.success("FlexSplit link copied!");
    setTimeout(() => setCopied(false), 2500);
  };

  const openWhatsAppShare = () => {
    if (!plan || !shareUrl) return;
    const text =
      plan.mode === "group_split"
        ? `Join our Àjọṣe FlexSplit squad for "${plan.title}"! Pick your seat & pay directly here: ${shareUrl}`
        : `Track my Àjọṣe FlexSplit installment plan for "${plan.title}": ${shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  if (loading) {
    return (
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-12 space-y-5">
        <div className="h-44 rounded-3xl bg-white/70 animate-pulse" />
        <div className="h-64 rounded-3xl bg-white/70 animate-pulse" />
      </main>
    );
  }

  if (notFound || !plan) {
    return (
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-16 text-center space-y-4">
        <AlertTriangle className="w-12 h-12 text-amber-600 mx-auto" />
        <h1 className="text-2xl font-serif font-bold text-[#0B3022]">FlexSplit Plan Not Found</h1>
        <p className="text-sm text-[#0B3022]/75">
          We couldn&apos;t find a FlexSplit plan with code <span className="font-mono font-bold">{planCode}</span>.
        </p>
        <Link
          href="/flexsplit"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0B3022] text-[#F3EEE3] font-bold px-5 py-3 text-sm"
        >
          Explore Àjọṣe FlexSplit Marketplace
        </Link>
      </main>
    );
  }

  const totalPayable = Number(plan.total_payable_naira || 0);
  const amountPaid = Number(plan.amount_paid_naira || 0);
  const remainingBalance = Math.max(0, totalPayable - amountPaid);
  const progressPct = totalPayable > 0 ? Math.min(100, Math.round((amountPaid / totalPayable) * 100)) : 0;
  const effectiveDeadline =
    plan.grace_used && plan.grace_deadline_at ? plan.grace_deadline_at : plan.deadline_at;
  const isPastDeadline = Date.now() > new Date(effectiveDeadline).getTime();
  const canActivateGrace =
    !plan.is_hard_deadline &&
    !plan.grace_used &&
    plan.status === "active" &&
    remainingBalance > 0;

  const badgeInfo = STATUS_BADGE[plan.status] || {
    label: plan.status,
    cls: "bg-stone-100 text-stone-800 border-stone-200",
  };

  return (
    <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Paylode Inline Checkout SDK */}
      <Script src="https://api.paylodeservices.com/api/v1/widget.js" strategy="afterInteractive" />

      {/* Top Navigation Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/flexsplit"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#0B3022] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Àjọṣe FlexSplit Marketplace
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyShareLink}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2 min-h-[40px] text-xs font-bold text-[#0B3022] hover:bg-[#FAF7F0] transition"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied" : "Copy Link"}
          </button>
          <button
            type="button"
            onClick={openWhatsAppShare}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B3022] text-[#F3EEE3] px-3.5 py-2 min-h-[40px] text-xs font-bold hover:bg-[#134733] transition"
          >
            <Share2 className="w-3.5 h-3.5 text-[#D4A843]" />
            Share on WhatsApp
          </button>
        </div>
      </div>

      {/* HERO SUMMARY CARD */}
      <section className="rounded-3xl bg-[#0B3022] text-[#F3EEE3] p-5 sm:p-8 shadow-xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-white/10 text-[#D4A843]">
                {plan.plan_code}
              </span>
              <span className={`text-xs font-bold px-3 py-1 rounded-full border ${badgeInfo.cls}`}>
                {badgeInfo.label}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-white/10">
                {plan.mode === "group_split" ? (
                  <>
                    <Users className="w-3.5 h-3.5 text-[#D4A843]" /> Group Split ({plan.group_slots} seats)
                  </>
                ) : (
                  <>
                    <User className="w-3.5 h-3.5 text-[#D4A843]" /> Solo Installments ({plan.frequency})
                  </>
                )}
              </span>
              {plan.initiated_by === "vendor" && (
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#D4A843]/20 text-[#D4A843]">
                  Set Up by Vendor
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-4xl font-serif font-bold leading-tight break-words">
              {plan.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#F3EEE3]/80">
              {plan.vendor ? (
                <Link
                  href={`/store/${plan.vendor.slug}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#D4A843] hover:underline"
                >
                  <Store className="w-3.5 h-3.5" />
                  {plan.vendor.business_name} (
                  {plan.vendor.tier === "enterprise" ? "Enterprise Partner" : "Independent Vendor"})
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                  <Wallet className="w-3.5 h-3.5" />
                  Custom Plan — Disburses strictly to Creator&apos;s Verified Bank Account
                </span>
              )}
              <span>•</span>
              <span>{CATEGORY_META[plan.category]?.label || plan.category}</span>
              {plan.product_url && /^https?:\/\//i.test(plan.product_url) && (
                <>
                  <span>•</span>
                  <a
                    href={plan.product_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#D4A843] underline underline-offset-2 hover:text-[#f4d388]"
                  >
                    View Saved Product Link ↗
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <p className="text-[11px] uppercase tracking-wider text-[#F3EEE3]/65">Escrow Progress</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-[#D4A843]">{progressPct}%</p>
            <p className="text-xs text-[#F3EEE3]/80">
              {formatNaira(amountPaid)} of {formatNaira(totalPayable)}
            </p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="h-3.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D4A843] to-emerald-400 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs">
            <div className="rounded-xl bg-white/8 p-3">
              <p className="text-[#F3EEE3]/65 text-[11px]">Principal Target</p>
              <p className="font-bold text-sm mt-0.5">{formatNaira(plan.target_amount_naira)}</p>
            </div>
            <div className="rounded-xl bg-white/8 p-3">
              <p className="text-[#F3EEE3]/65 text-[11px]">Escrow Fee ({plan.fee_pct}%)</p>
              <p className="font-bold text-sm mt-0.5">{formatNaira(plan.fee_amount_naira)}</p>
            </div>
            <div className="rounded-xl bg-white/8 p-3">
              <p className="text-[#F3EEE3]/65 text-[11px]">Remaining Balance</p>
              <p className="font-bold text-sm mt-0.5 text-[#D4A843]">{formatNaira(remainingBalance)}</p>
            </div>
            <div className="rounded-xl bg-white/8 p-3">
              <p className="text-[#F3EEE3]/65 text-[11px]">
                {plan.grace_used ? "Grace Deadline" : "Target Deadline"}
              </p>
              <p className="font-bold text-sm mt-0.5">
                {new Date(effectiveDeadline).toLocaleDateString("en-NG", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </div>
          </div>
        </div>

        {/* Policy & Grace Controls Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/15 text-xs">
          <div className="flex items-start gap-2 text-[#F3EEE3]/80">
            <Clock className="w-4 h-4 text-[#D4A843] shrink-0 mt-0.5" />
            <p>
              {plan.is_hard_deadline
                ? "Hard Event Deadline: Incomplete pools refund automatically after the deadline minus non-refundable gateway processing fees."
                : plan.grace_used
                ? "7-day grace period is currently active. Complete funding before the grace deadline to lock in your item."
                : "Grace Policy: Eligible for an optional one-time 7-day grace extension past target deadline before refund."}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {canActivateGrace && (
              <button
                type="button"
                disabled={activatingGrace}
                onClick={handleActivateGrace}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/50 text-amber-200 font-bold px-3.5 py-2 min-h-[40px] hover:bg-amber-400/30 transition"
              >
                <CalendarClock className="w-4 h-4" />
                {activatingGrace ? "Extending..." : "Activate 7-Day Grace"}
              </button>
            )}
            {plan.mode === "solo" && remainingBalance > 0 && !isPastDeadline && (
              <button
                type="button"
                onClick={() => openPayModal(null)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4A843] text-[#0B3022] font-extrabold px-4 py-2 min-h-[40px] hover:bg-[#e1b853] transition"
              >
                <CreditCard className="w-4 h-4" />
                Flexible Top-Up
              </button>
            )}
          </div>
        </div>
      </section>

      {/* NEUTRAL CHANNEL LEGAL NOTICE BANNER */}
      <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-[#0B3022] flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Neutral Channel Protection:</strong> Àjọṣe strictly provides installment coordination &amp; escrow tracking. Àjọṣe does not guarantee or endorse independent vendors — always verify the vendor independently and{" "}
          <strong>never release your 6-digit Redemption PIN until you physically inspect and receive your item/voucher</strong>.
        </p>
      </div>

      {/* 100% FUNDED VOUCHER / DISBURSEMENT PASS */}
      {["fully_funded", "redeemed", "settled"].includes(plan.status) && (
        <section className="rounded-3xl border-2 border-[#D4A843] bg-white p-6 shadow-md">
          <div className="flex flex-col md:flex-row items-center gap-6">
            {qrDataUrl && (
              <div className="shrink-0 rounded-2xl border border-[#0B3022]/15 bg-[#FAF7F0] p-3 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrDataUrl} alt="FlexSplit Redemption QR Code" className="w-44 h-44 mx-auto" />
                <p className="text-[11px] font-bold text-[#0B3022]/70 mt-1 flex items-center justify-center gap-1">
                  <QrCode className="w-3.5 h-3.5" /> Scan at Vendor Desk
                </p>
              </div>
            )}

            <div className="flex-1 space-y-3 text-center md:text-left">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-900 px-3 py-1 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                {plan.status === "settled"
                  ? "Plan Settled & Completed"
                  : plan.status === "redeemed"
                  ? "Voucher Redeemed — Vendor Settlement Queued"
                  : "100% Funded — Ready for Redemption!"}
              </div>

              <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#0B3022]">
                {plan.payout_destination === "vendor"
                  ? "Your Tamper-Proof Vendor Redemption Voucher"
                  : "100% Funded — Ready for Bank Account Disbursement"}
              </h2>

              {plan.voucher_code && (
                <div className="inline-flex flex-wrap items-center gap-3 rounded-xl bg-[#0B3022] text-[#F3EEE3] px-4 py-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#D4A843]">Voucher Code</p>
                    <p className="font-mono text-lg sm:text-xl font-extrabold tracking-wide">
                      {plan.voucher_code}
                    </p>
                  </div>
                  {oneTimePin && (
                    <div className="border-l border-white/20 pl-3">
                      <p className="text-[10px] uppercase tracking-wider text-[#D4A843]">
                        One-Time Release PIN
                      </p>
                      <p className="font-mono text-lg sm:text-xl font-extrabold tracking-widest text-emerald-300">
                        {oneTimePin}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <p className="text-xs text-[#0B3022]/75 leading-relaxed">
                {plan.payout_destination === "vendor"
                  ? "Present this QR code and your Voucher Code at the vendor store/checkout. Your private 6-digit Release PIN was also emailed to the plan creator — ONLY give the PIN to the vendor after you inspect and receive your item or grocery voucher."
                  : "Because no vendor is attached to this Custom FlexSplit plan, Àjọṣe Operations will disburse your 100% funded balance directly to your verified bank account."}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* INSTALLMENTS / SQUAD SEATS SCHEDULE */}
      <section className="rounded-3xl bg-white border border-[#0B3022]/12 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-serif font-bold text-[#0B3022]">
              {plan.mode === "group_split" ? "Squad Seats & Split Tracker" : "Installment Schedule"}
            </h2>
            <p className="text-xs text-[#0B3022]/65">
              {plan.mode === "group_split"
                ? "Pick any open seat below to pay your share via Paylode or Flutterwave."
                : "Pay scheduled installments one by one or clear multiple early."}
            </p>
          </div>
          <button
            type="button"
            onClick={loadPlan}
            className="inline-flex items-center gap-1 rounded-lg border border-[#0B3022]/15 px-3 py-1.5 text-xs font-semibold text-[#0B3022] hover:bg-[#FAF7F0]"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        <div className="divide-y divide-[#0B3022]/10">
          {installments.map((inst) => {
            const isPaid = inst.status === "paid";
            const instRemaining = Math.max(0, inst.amount_due_naira - inst.amount_paid_naira);
            const canPay =
              !isPaid &&
              ["active", "grace_period"].includes(plan.status) &&
              !isPastDeadline &&
              remainingBalance > 0;

            return (
              <div
                key={inst.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                      isPaid
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-[#F3EEE3] text-[#0B3022]"
                    }`}
                  >
                    {isPaid ? <CheckCircle2 className="w-5 h-5" /> : `#${inst.slot_number}`}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[#0B3022] truncate">{inst.label}</p>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#0B3022]/65">
                      {inst.display_name && (
                        <span className="font-semibold text-[#0B3022]">{inst.display_name}</span>
                      )}
                      {inst.due_date && (
                        <span>
                          Due{" "}
                          {new Date(inst.due_date).toLocaleDateString("en-NG", {
                            day: "numeric",
                            month: "short",
                          })}
                        </span>
                      )}
                      {inst.status === "partial" && (
                        <span className="text-amber-700 font-semibold">
                          Paid {formatNaira(inst.amount_paid_naira)} of {formatNaira(inst.amount_due_naira)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 pl-12 sm:pl-0">
                  <div className="text-left sm:text-right">
                    <p className="font-extrabold text-sm text-[#0B3022]">
                      {formatNaira(isPaid ? inst.amount_paid_naira : instRemaining)}
                    </p>
                    <p className="text-[11px] text-[#0B3022]/60 capitalize">{inst.status}</p>
                  </div>

                  {isPaid ? (
                    <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Paid
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!canPay}
                      onClick={() => openPayModal(inst)}
                      className="rounded-xl bg-[#0B3022] text-[#F3EEE3] font-bold px-4 py-2.5 min-h-[42px] text-xs hover:bg-[#134733] disabled:opacity-40 transition shrink-0"
                    >
                      {plan.mode === "group_split" ? "Pay This Seat" : "Pay Now"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {isOwner && (
          <div className="pt-3 border-t border-[#0B3022]/10 flex justify-end">
            <Link
              href="/dashboard/flexsplit"
              className="text-xs font-bold text-[#0B3022] underline underline-offset-4 hover:text-[#D4A843]"
            >
              Manage all my FlexSplit plans in Dashboard →
            </Link>
          </div>
        )}
      </section>

      {/* PAYMENT CHECKOUT MODAL */}
      {payModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FAF7F0] text-[#0B3022] shadow-2xl border border-[#0B3022]/15">
            <div className="sticky top-0 z-10 bg-[#0B3022] text-[#F3EEE3] px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#D4A843]">
                  Escrow Payment Checkout
                </p>
                <h3 className="text-base font-bold">
                  {selectedInstallment ? selectedInstallment.label : "Flexible Installment Top-Up"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="p-2 rounded-lg hover:bg-white/10"
                aria-label="Close checkout"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handlePaySubmit} className="p-5 space-y-4">
              {selectedInstallment ? (
                <div className="rounded-xl bg-white border border-[#0B3022]/15 p-3.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0B3022]/75">
                    Server-Verified Amount Due
                  </span>
                  <span className="text-xl font-extrabold text-[#0B3022]">
                    {formatNaira(
                      Math.min(
                        remainingBalance,
                        Math.max(0, selectedInstallment.amount_due_naira - selectedInstallment.amount_paid_naira)
                      )
                    )}
                  </span>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Top-Up Amount (₦1,000 – {formatNaira(remainingBalance)})
                  </label>
                  <input
                    type="number"
                    required
                    min={1000}
                    max={remainingBalance}
                    step={100}
                    value={customTopUpAmount}
                    onChange={(e) => setCustomTopUpAmount(e.target.value)}
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Your Name</label>
                  <input
                    type="text"
                    required
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    placeholder="Full name"
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Email (Receipt)</label>
                  <input
                    type="email"
                    required
                    value={payerEmail}
                    onChange={(e) => setPayerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Phone / WhatsApp (Optional)</label>
                <input
                  type="tel"
                  value={payerPhone}
                  onChange={(e) => setPayerPhone(e.target.value)}
                  placeholder="0801 234 5678"
                  className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                />
              </div>

              {/* Payment Gateway Selector: Paylode Primary + Flutterwave Fallback */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold">Payment Gateway</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setGateway("paylode")}
                    className={`rounded-xl p-3 text-left border min-h-[44px] transition ${
                      gateway === "paylode"
                        ? "bg-[#0B3022] text-[#F3EEE3] border-[#0B3022]"
                        : "bg-white text-[#0B3022] border-[#0B3022]/20"
                    }`}
                  >
                    <p className="text-xs font-bold">Paylode (Primary)</p>
                    <p className={`text-[11px] ${gateway === "paylode" ? "text-[#D4A843]" : "text-[#0B3022]/60"}`}>
                      Instant inline checkout
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGateway("flutterwave")}
                    className={`rounded-xl p-3 text-left border min-h-[44px] transition ${
                      gateway === "flutterwave"
                        ? "bg-[#0B3022] text-[#F3EEE3] border-[#0B3022]"
                        : "bg-white text-[#0B3022] border-[#0B3022]/20"
                    }`}
                  >
                    <p className="text-xs font-bold">Flutterwave (Fallback)</p>
                    <p className={`text-[11px] ${gateway === "flutterwave" ? "text-[#D4A843]" : "text-[#0B3022]/60"}`}>
                      Card, Transfer, USSD, OPay
                    </p>
                  </button>
                </div>
              </div>

              {/* Mandatory Legal Consent Gate */}
              <FlexSplitLegalConsentBox
                vendorName={plan.vendor?.business_name}
                payoutDestination={plan.payout_destination}
                accepted={consentAccepted}
                onChange={setConsentAccepted}
                alreadySigned={hasSignedConsent}
              />

              <button
                type="submit"
                disabled={isProcessing || (!hasSignedConsent && !consentAccepted)}
                className="w-full rounded-xl bg-[#D4A843] text-[#0B3022] font-extrabold py-3.5 min-h-[48px] text-sm hover:bg-[#e1b853] disabled:opacity-50 transition shadow-md"
              >
                {isProcessing
                  ? "Opening Secure Checkout..."
                  : gateway === "paylode"
                  ? "Pay Securely with Paylode →"
                  : "Continue to Flutterwave Checkout →"}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
