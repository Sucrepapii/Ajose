"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Lock,
  Unlock,
  Plus,
  Sparkles,
  Calendar,
  ShieldCheck,
  Zap,
  CheckCircle2,
  Clock,
  PauseCircle,
  PlayCircle,
  Loader2,
  X,
  ArrowUpRight,
  Landmark,
  AlertTriangle,
  Wallet,
} from "lucide-react";
import { HoldToConfirmButton } from "@/components/ui/HoldToConfirmButton";
import {
  ALLOWED_LOCK_MONTHS,
  SOLO_POT_CATEGORIES,
  SOLO_POT_FLAT_FEE_NGN,
  SOLO_POT_MAX_CONTRIBUTION_NGN,
  SOLO_POT_MIN_CONTRIBUTION_NGN,
  type AllowedLockMonths,
  type SoloPotRecord,
  type SoloPotTransactionRecord,
} from "@/utils/soloPots";

interface BankProfile {
  bankName: string;
  accountNumber: string;
  accountName: string;
  bvnVerified: boolean;
}

const QUICK_ADD_PRESETS = [5000, 10000, 25000, 50000, 100000];

function formatNaira(n: number) {
  return `₦${Math.round(Number(n || 0)).toLocaleString()}`;
}

function getCategoryMeta(catId: string) {
  return SOLO_POT_CATEGORIES.find((c) => c.id === catId) || SOLO_POT_CATEGORIES[SOLO_POT_CATEGORIES.length - 1];
}

function daysUntil(iso: string): number {
  const diff = Date.parse(iso) - Date.now();
  if (Number.isNaN(diff) || diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export function SoloPotsClient() {
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [pots, setPots] = useState<SoloPotRecord[]>([]);
  const [transactions, setTransactions] = useState<SoloPotTransactionRecord[]>([]);
  const [soloMandateApproved, setSoloMandateApproved] = useState(false);
  const [monoSoloConfigured, setMonoSoloConfigured] = useState(false);
  const [bankProfile, setBankProfile] = useState<BankProfile>({
    bankName: "",
    accountNumber: "",
    accountName: "",
    bvnVerified: false,
  });

  // Create Pot modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [potName, setPotName] = useState("");
  const [potCategory, setPotCategory] = useState<string>("rent");
  const [lockMonths, setLockMonths] = useState<AllowedLockMonths>(6);
  const [fundingMode, setFundingMode] = useState<"mono_auto" | "manual_only">("mono_auto");
  const [autoDebitAmount, setAutoDebitAmount] = useState("50000");
  const [debitDay, setDebitDay] = useState("25");
  const [targetAmount, setTargetAmount] = useState("");
  const [hardLockAgreed, setHardLockAgreed] = useState(false);
  const [creating, setCreating] = useState(false);

  // Quick Add (Flutterwave) modal state
  const [topupPot, setTopupPot] = useState<SoloPotRecord | null>(null);
  const [topupAmount, setTopupAmount] = useState("25000");
  const [launchingTopup, setLaunchingTopup] = useState(false);

  // Action busy states
  const [connectingMandate, setConnectingMandate] = useState(false);
  const [verifyingMandate, setVerifyingMandate] = useState(false);
  const [busyPotId, setBusyPotId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/solo-pots", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Could not load Solo Pots.");
        return;
      }
      setPots(data.pots || []);
      setTransactions(data.transactions || []);
      setMigrationPending(Boolean(data.migrationPending));
      setSoloMandateApproved(Boolean(data.soloMandateApproved));
      setMonoSoloConfigured(Boolean(data.monoSoloConfigured));
      if (data.bankProfile) setBankProfile(data.bankProfile);
    } catch {
      toast.error("Network error loading Solo Pots.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load + handle Flutterwave topup redirect or Mono mandate redirect
  useEffect(() => {
    const run = async () => {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const topupMode = params.get("topup");
        const potId = params.get("potId");
        const txRef = params.get("tx_ref");
        const transactionId = params.get("transaction_id");
        const mandateParam = params.get("mandate");

        if (topupMode === "verify" && potId && txRef) {
          const tid = toast.loading("Verifying your Flutterwave Quick Add...");
          try {
            const verifyRes = await fetch(
              `/api/solo-pots/${encodeURIComponent(potId)}/verify-topup?tx_ref=${encodeURIComponent(
                txRef
              )}${transactionId ? `&transaction_id=${encodeURIComponent(transactionId)}` : ""}`
            );
            const vData = await verifyRes.json().catch(() => ({}));
            if (verifyRes.ok && vData.verified) {
              toast.success(
                `Added ${formatNaira(vData.deposited || 0)} to your Solo Pot!`,
                { id: tid, duration: 5000 }
              );
            } else {
              toast.message(
                vData.message || "Payment is processing. Your balance will update automatically.",
                { id: tid }
              );
            }
          } catch {
            toast.error("Could not verify payment right now.", { id: tid });
          }
          window.history.replaceState({}, "", "/dashboard/solo-pots");
        }

        if (mandateParam === "success") {
          const tid = toast.loading("Confirming your Solo Vault Auto-Save mandate...");
          try {
            const stRes = await fetch("/api/solo-pots/mandate/status");
            const stData = await stRes.json().catch(() => ({}));
            if (stRes.ok && stData.approved) {
              toast.success("Solo Vault Auto-Save mandate approved!", { id: tid });
            } else {
              toast.message("Mandate initiated. Bank approval may take a minute.", { id: tid });
            }
          } catch {
            toast.dismiss(tid);
          }
          window.history.replaceState({}, "", "/dashboard/solo-pots");
        }
      }

      await loadData();
    };
    void run();
  }, [loadData]);

  const handleInitiateSoloMandate = async () => {
    setConnectingMandate(true);
    const tid = toast.loading("Preparing your Solo Vault Mono Auto-Save mandate...");
    try {
      const res = await fetch("/api/solo-pots/mandate/initiate", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Could not start Solo Vault mandate.", { id: tid });
        return;
      }
      if (data.alreadyApproved) {
        setSoloMandateApproved(true);
        toast.success("Your Solo Vault Auto-Save mandate is already active!", { id: tid });
        return;
      }
      if (data.monoUrl) {
        toast.success("Redirecting to Mono to authorize your Solo Vault mandate...", { id: tid });
        window.location.href = data.monoUrl;
      }
    } catch {
      toast.error("Network error initiating Solo Vault mandate.", { id: tid });
    } finally {
      setConnectingMandate(false);
    }
  };

  const handleRefreshMandateStatus = async () => {
    setVerifyingMandate(true);
    try {
      const res = await fetch("/api/solo-pots/mandate/status");
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.approved) {
        setSoloMandateApproved(true);
        toast.success("Solo Vault mandate verified and active!");
      } else {
        toast.message(`Current mandate status: ${data.status || "pending"}.`);
      }
    } catch {
      toast.error("Could not check mandate status.");
    } finally {
      setVerifyingMandate(false);
    }
  };

  const handleCreatePot = async () => {
    if (!potName.trim()) {
      toast.error("Give your Solo Pot a name first.");
      return;
    }
    if (!hardLockAgreed) {
      toast.error("Please accept the strict hard-lock terms first.");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/solo-pots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: potName.trim(),
          category: potCategory,
          lockMonths,
          fundingMode,
          autoDebitAmount: fundingMode === "mono_auto" ? Number(autoDebitAmount) : 0,
          debitDay: Number(debitDay),
          targetAmount: targetAmount ? Number(targetAmount) : 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to create Solo Pot.");
        return;
      }
      toast.success(data.message || "Solo Pot locked!");
      setCreateOpen(false);
      setPotName("");
      setTargetAmount("");
      setHardLockAgreed(false);
      await loadData();
    } catch {
      toast.error("Network error creating Solo Pot.");
    } finally {
      setCreating(false);
    }
  };

  const handleLaunchTopup = async () => {
    if (!topupPot) return;
    const amt = Math.round(Number(topupAmount || 0));
    if (amt < SOLO_POT_MIN_CONTRIBUTION_NGN || amt > SOLO_POT_MAX_CONTRIBUTION_NGN) {
      toast.error(
        `Quick Add amount must be between ₦${SOLO_POT_MIN_CONTRIBUTION_NGN.toLocaleString()} and ₦${SOLO_POT_MAX_CONTRIBUTION_NGN.toLocaleString()}.`
      );
      return;
    }

    setLaunchingTopup(true);
    const tid = toast.loading("Opening secure Flutterwave checkout...");
    try {
      const res = await fetch(`/api/solo-pots/${encodeURIComponent(topupPot.id)}/topup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amt }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.checkoutUrl) {
        toast.error(data.error || "Could not launch Flutterwave checkout.", { id: tid });
        return;
      }
      toast.success("Redirecting to Flutterwave...", { id: tid });
      window.location.href = data.checkoutUrl;
    } catch {
      toast.error("Network error launching top-up.", { id: tid });
    } finally {
      setLaunchingTopup(false);
    }
  };

  const handleToggleAutoDebit = async (pot: SoloPotRecord) => {
    setBusyPotId(pot.id);
    try {
      const nextEnabled = !pot.auto_debit_enabled;
      const res = await fetch("/api/solo-pots", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ potId: pot.id, autoDebitEnabled: nextEnabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Could not update auto-save.");
        return;
      }
      toast.success(nextEnabled ? "Monthly auto-save resumed." : "Monthly auto-save paused.");
      await loadData();
    } catch {
      toast.error("Network error updating pot.");
    } finally {
      setBusyPotId(null);
    }
  };

  const handlePayoutAction = async (
    potId: string,
    action: "request_payout" | "confirm_receipt"
  ) => {
    setBusyPotId(potId);
    try {
      const res = await fetch(`/api/solo-pots/${encodeURIComponent(potId)}/payout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Action failed.");
        return;
      }
      toast.success(data.message || "Updated!");
      await loadData();
    } catch {
      toast.error("Network error.");
    } finally {
      setBusyPotId(null);
    }
  };

  const totalLockedBalance = pots
    .filter((p) => p.status !== "withdrawn")
    .reduce((sum, p) => sum + Number(p.current_balance || 0), 0);

  const activeCount = pots.filter((p) => p.status === "active").length;
  const maturedReadyCount = pots.filter(
    (p) => p.status === "matured" || p.status === "payout_sent"
  ).length;

  const previewUnlockDate = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() + lockMonths);
    return d.toLocaleDateString("en-NG", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  })();

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-[#0B3022]/60">
        <Loader2 className="w-8 h-8 animate-spin text-[#D4A843] mb-3" />
        <p className="text-sm font-medium">Opening your private Solo Vault...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0B3022] text-[#D4A843] text-[10px] font-mono font-bold uppercase tracking-widest mb-2">
            <Lock className="w-3 h-3" />
            <span>Private Invite-Only Beta • Hard-Locked Vaults</span>
          </div>
          <h1 className="text-3xl font-bold text-[#0B3022] tracking-tight">
            Solo{" "}
            <span className="font-editorial italic font-normal underline decoration-[#D4A843] decoration-2 underline-offset-4">
              Pots.
            </span>
          </h1>
          <p className="text-sm text-[#0B3022]/65 mt-1">
            Lock personal savings for 3, 6, 9, or 12 months. Flat ₦{SOLO_POT_FLAT_FEE_NGN} per contribution, 0% withdrawal fee at maturity.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          disabled={migrationPending}
          className="w-full sm:w-auto min-h-[44px] bg-[#0B3022] hover:bg-[#124532] text-[#D4A843] font-bold py-3 px-6 rounded-full transition-all flex items-center justify-center gap-2 text-sm shadow-sm cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>Create Locked Pot</span>
        </button>
      </div>

      {migrationPending && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex items-start gap-3 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Database Migration Pending</p>
            <p className="mt-0.5 text-amber-900/80">
              Run <code className="font-mono font-bold">supabase/migrations/20261222_solo_pots.sql</code> in Supabase SQL Editor to activate Solo Pots storage.
            </p>
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-3xl bg-gradient-to-br from-[#0B3022] to-[#11422F] text-[#F3EEE3] p-6 border border-[#D4A843]/35 shadow-md">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#D4A843] font-bold">
              Total Locked Balance
            </span>
            <Wallet className="w-4 h-4 text-[#D4A843]" />
          </div>
          <p className="text-3xl font-extrabold font-mono tracking-tight text-white">
            {formatNaira(totalLockedBalance)}
          </p>
          <p className="text-[11px] text-[#F3EEE3]/65 mt-1.5">
            Held in ring-fenced Moniepoint Vault • 0% withdrawal fee
          </p>
        </div>

        <div className="rounded-3xl bg-white p-6 border border-[#0B3022]/10 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#0B3022]/55 font-bold">
              Active Locked Pots
            </span>
            <Lock className="w-4 h-4 text-[#D4A843]" />
          </div>
          <p className="text-3xl font-extrabold font-mono text-[#0B3022]">{activeCount}</p>
          <p className="text-[11px] text-[#0B3022]/60 mt-1.5">
            {maturedReadyCount > 0
              ? `${maturedReadyCount} pot ready for maturity action`
              : "Strict hard lock with zero early breaks"}
          </p>
        </div>

        <div className="rounded-3xl bg-white p-6 border border-[#0B3022]/10 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#0B3022]/55 font-bold">
                Monthly Auto-Save Mandate
              </span>
              <ShieldCheck
                className={`w-4 h-4 ${soloMandateApproved ? "text-emerald-600" : "text-amber-500"}`}
              />
            </div>
            {soloMandateApproved ? (
              <p className="text-sm font-bold text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Active &amp; Ready
              </p>
            ) : (
              <p className="text-sm font-bold text-[#0B3022]">
                {monoSoloConfigured ? "Not Linked Yet" : "Quick Add Mode Active"}
              </p>
            )}
          </div>
          <div className="mt-3">
            {soloMandateApproved ? (
              <p className="text-[11px] text-[#0B3022]/60">
                Separate Solo Vault eMandate (Moniepoint settlement).
              </p>
            ) : monoSoloConfigured ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleInitiateSoloMandate}
                  disabled={connectingMandate}
                  className="px-3.5 py-2 rounded-xl bg-[#D4A843] hover:bg-[#e1b853] text-[#0B3022] text-xs font-extrabold transition cursor-pointer disabled:opacity-50"
                >
                  {connectingMandate ? "Opening Mono..." : "Link Auto-Save Mandate"}
                </button>
                <button
                  type="button"
                  onClick={handleRefreshMandateStatus}
                  disabled={verifyingMandate}
                  className="px-2.5 py-2 rounded-xl border border-[#0B3022]/15 text-[#0B3022]/70 hover:text-[#0B3022] text-[11px] font-bold cursor-pointer"
                >
                  {verifyingMandate ? "..." : "Refresh"}
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-[#0B3022]/60">
                Use Flutterwave <strong>Quick Add</strong> anytime; Mono auto-save activates once Solo Vault keys are added.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Payout Bank Banner if missing */}
      {!bankProfile.accountNumber && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <Landmark className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p>
              <strong>Add your payout bank account:</strong> Maturity payouts are only sent to your BVN-verified bank account on file.
            </p>
          </div>
          <Link
            href="/dashboard/settings"
            className="px-3.5 py-2 rounded-xl bg-[#0B3022] text-[#D4A843] font-bold text-xs shrink-0 text-center"
          >
            Link Bank in Settings →
          </Link>
        </div>
      )}

      {/* Pots Grid */}
      {pots.length === 0 ? (
        <div className="bg-white border border-dashed border-[#0B3022]/20 rounded-3xl p-12 text-center flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-[#F3EEE3] border border-[#D4A843]/40 flex items-center justify-center mb-4 text-[#0B3022]">
            <Lock className="w-7 h-7 text-[#D4A843]" />
          </div>
          <h2 className="text-xl font-bold text-[#0B3022] mb-2">
            Start Your First Locked Solo Pot
          </h2>
          <p className="text-sm text-[#0B3022]/65 max-w-md mb-6">
            Pick 3, 6, 9, or 12 months. Auto-save monthly via Mono or drop cash anytime with Flutterwave Quick Add. Strictly locked until your maturity date so you never dip into it.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            disabled={migrationPending}
            className="px-6 py-3 rounded-full bg-[#D4A843] hover:bg-[#dfba59] text-[#0B3022] font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Create My First Solo Pot
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {pots.map((pot) => {
            const cat = getCategoryMeta(pot.category);
            const remainingDays = daysUntil(pot.unlock_at);
            const target = Number(pot.target_amount || 0);
            const bal = Number(pot.current_balance || 0);
            const pct = target > 0 ? Math.min(100, Math.round((bal / target) * 100)) : 0;
            const isBusy = busyPotId === pot.id;

            return (
              <div
                key={pot.id}
                className="bg-white border border-[#0B3022]/10 rounded-3xl p-6 shadow-xs flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] border border-[#0B3022]/10 flex items-center justify-center text-2xl shrink-0">
                        {cat.emoji}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-lg font-bold text-[#0B3022] truncate">{pot.name}</h3>
                        <p className="text-xs text-[#0B3022]/60 flex items-center gap-1.5">
                          <span>{pot.lock_months}-Month Hard Lock</span>
                          <span>•</span>
                          <span>
                            Unlocks{" "}
                            {new Date(pot.unlock_at).toLocaleDateString("en-NG", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </p>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-extrabold uppercase tracking-wider shrink-0 ${
                        pot.status === "active"
                          ? "bg-[#0B3022] text-[#D4A843]"
                          : pot.status === "matured"
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                          : pot.status === "payout_requested"
                          ? "bg-amber-100 text-amber-900 border border-amber-300"
                          : pot.status === "payout_sent"
                          ? "bg-blue-100 text-blue-900 border border-blue-300"
                          : "bg-emerald-600 text-white"
                      }`}
                    >
                      {pot.status === "active"
                        ? `${remainingDays}d Left`
                        : pot.status === "matured"
                        ? "Unlocked"
                        : pot.status === "payout_requested"
                        ? "Payout Queued"
                        : pot.status === "payout_sent"
                        ? "Transfer Sent"
                        : "Withdrawn"}
                    </span>
                  </div>

                  {/* Balance & Progress */}
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#0B3022]/10 p-4 space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-wider text-[#0B3022]/55 font-bold">
                          Saved Balance
                        </p>
                        <p className="text-2xl font-extrabold font-mono text-[#0B3022]">
                          {formatNaira(bal)}
                        </p>
                      </div>
                      {target > 0 && (
                        <div className="text-right">
                          <p className="text-[10px] font-mono uppercase tracking-wider text-[#0B3022]/55 font-bold">
                            Target ({pct}%)
                          </p>
                          <p className="text-sm font-bold font-mono text-[#0B3022]/75">
                            {formatNaira(target)}
                          </p>
                        </div>
                      )}
                    </div>

                    {target > 0 && (
                      <div className="h-2 rounded-full bg-[#0B3022]/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0B3022] to-[#D4A843] transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#0B3022]/65">
                      {pot.funding_mode === "mono_auto" ? (
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#D4A843]" />
                          Auto-Save:{" "}
                          <strong>{formatNaira(pot.auto_debit_amount)}/mo</strong> (Day{" "}
                          {pot.debit_day}) •{" "}
                          {pot.auto_debit_enabled ? "Active" : "Paused"}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <Zap className="w-3.5 h-3.5 text-[#D4A843]" /> Manual Quick Add Vault
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-[#0B3022]/55">
                        Flat ₦{SOLO_POT_FLAT_FEE_NGN}/deposit
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="pt-2 border-t border-[#0B3022]/10 space-y-2.5">
                  {pot.status === "active" && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTopupPot(pot);
                          setTopupAmount(
                            pot.auto_debit_amount >= SOLO_POT_MIN_CONTRIBUTION_NGN
                              ? String(pot.auto_debit_amount)
                              : "25000"
                          );
                        }}
                        className="w-full sm:flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-[#D4A843] hover:bg-[#e1b853] text-[#0B3022] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Quick Add Money</span>
                      </button>

                      {pot.funding_mode === "mono_auto" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleAutoDebit(pot)}
                          className="w-full sm:w-auto min-h-[44px] py-2.5 px-3.5 rounded-xl border border-[#0B3022]/15 hover:bg-[#FAF7F0] text-[#0B3022] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {pot.auto_debit_enabled ? (
                            <>
                              <PauseCircle className="w-3.5 h-3.5 text-amber-600" /> Pause Auto
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-3.5 h-3.5 text-emerald-600" /> Resume Auto
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  {pot.status === "active" && (
                    <div className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#0B3022]/[0.04] text-[11px] font-semibold text-[#0B3022]/60">
                      <Lock className="w-3.5 h-3.5 text-[#D4A843]" />
                      <span>
                        Hard-Locked until{" "}
                        {new Date(pot.unlock_at).toLocaleDateString("en-NG", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}{" "}
                        (zero early withdrawals)
                      </span>
                    </div>
                  )}

                  {pot.status === "matured" && (
                    <div className="space-y-2">
                      <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-2">
                        <Unlock className="w-4 h-4 shrink-0" />
                        <span>
                          Unlocked! Payout goes to{" "}
                          <strong>
                            {bankProfile.bankName || "your verified bank"}{" "}
                            {bankProfile.accountNumber ? `• ${bankProfile.accountNumber}` : ""}
                          </strong>{" "}
                          (0% withdrawal fee).
                        </span>
                      </p>
                      <HoldToConfirmButton
                        label={`Request ${formatNaira(bal)} Maturity Payout`}
                        holdingLabel="Requesting payout..."
                        loadingLabel="Submitting..."
                        durationMs={2000}
                        variant="gold"
                        icon={<ArrowUpRight className="w-4 h-4" />}
                        onConfirm={() => handlePayoutAction(pot.id, "request_payout")}
                        disabled={bal <= 0 || !bankProfile.accountNumber}
                        loading={isBusy}
                        className="w-full py-2.5 text-xs"
                      />
                    </div>
                  )}

                  {pot.status === "payout_requested" && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>
                        Payout of <strong>{formatNaira(bal)}</strong> is queued for Moniepoint transfer to your verified bank account.
                      </span>
                    </div>
                  )}

                  {pot.status === "payout_sent" && (
                    <div className="space-y-2.5">
                      <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-xs text-blue-950">
                        <p className="font-bold">
                          Moniepoint transfer of {formatNaira(bal)} marked sent!
                        </p>
                        {pot.payout_reference && (
                          <p className="text-[11px] font-mono mt-0.5 text-blue-800">
                            Ref: {pot.payout_reference}
                          </p>
                        )}
                        <p className="text-[11px] mt-1 text-blue-900/80">
                          Check your bank alert, then hold below to complete the 2-way handshake.
                        </p>
                      </div>
                      <HoldToConfirmButton
                        label="Confirm Funds Received in My Bank"
                        holdingLabel="Confirming receipt..."
                        loadingLabel="Finalizing..."
                        durationMs={1500}
                        variant="emerald"
                        icon={<CheckCircle2 className="w-4 h-4" />}
                        onConfirm={() => handlePayoutAction(pot.id, "confirm_receipt")}
                        loading={isBusy}
                        className="w-full py-2.5 text-xs"
                      />
                    </div>
                  )}

                  {pot.status === "withdrawn" && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        Payout Completed &amp; Confirmed
                      </span>
                      {pot.payout_reference && (
                        <span className="font-mono text-[10px] text-emerald-800">
                          {pot.payout_reference}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recent Vault Ledger */}
      {transactions.length > 0 && (
        <div className="bg-white border border-[#0B3022]/10 rounded-3xl p-6 shadow-xs">
          <h2 className="text-base font-bold text-[#0B3022] mb-4">Solo Vault Activity Ledger</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#0B3022]/10 text-[10px] font-mono uppercase tracking-wider text-[#0B3022]/55">
                  <th className="pb-2.5 pr-4">Date</th>
                  <th className="pb-2.5 pr-4">Type</th>
                  <th className="pb-2.5 pr-4">Rail</th>
                  <th className="pb-2.5 pr-4">Saved (Net)</th>
                  <th className="pb-2.5 pr-4">Fee</th>
                  <th className="pb-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B3022]/5">
                {transactions.slice(0, 20).map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 pr-4 font-mono text-[11px] text-[#0B3022]/70 whitespace-nowrap">
                      {new Date(tx.created_at).toLocaleDateString("en-NG", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-[#0B3022] capitalize">
                      {tx.type.replace("_", " ")}
                    </td>
                    <td className="py-3 pr-4 text-[#0B3022]/65 font-mono text-[11px]">
                      {tx.rail === "flutterwave"
                        ? "Flutterwave → Moniepoint"
                        : tx.rail === "mono_solo"
                        ? "Mono → Moniepoint"
                        : "Moniepoint Payout"}
                    </td>
                    <td className="py-3 pr-4 font-mono font-bold text-[#0B3022]">
                      {tx.type === "maturity_payout" ? "-" : "+"}
                      {formatNaira(tx.net_amount)}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[#0B3022]/60">
                      {formatNaira(tx.fee_amount)}
                    </td>
                    <td className="py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                          tx.status === "successful"
                            ? "bg-emerald-100 text-emerald-800"
                            : tx.status === "failed"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Solo Pot Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="bg-white border border-[#0B3022]/15 rounded-3xl w-full max-w-lg max-h-[90dvh] overflow-y-auto shadow-2xl">
            <div className="p-6 bg-[#0B3022] text-[#F3EEE3] flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-widest text-[#D4A843] font-bold">
                  Strict Hard-Lock Vault
                </p>
                <h2 className="text-xl font-bold font-serif text-white">Create a Solo Pot</h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Name */}
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider font-bold text-[#0B3022]/75 mb-1.5">
                  Pot Name *
                </label>
                <input
                  type="text"
                  value={potName}
                  onChange={(e) => setPotName(e.target.value)}
                  placeholder="e.g., Rent 2027, Detty December, Business Capital"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/15 text-sm text-[#0B3022] focus:outline-none focus:border-[#D4A843]"
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider font-bold text-[#0B3022]/75 mb-1.5">
                  Goal Category
                </label>
                <div className="flex flex-wrap gap-2">
                  {SOLO_POT_CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setPotCategory(c.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                        potCategory === c.id
                          ? "bg-[#0B3022] text-[#D4A843] border-[#0B3022]"
                          : "bg-[#FAF7F0] text-[#0B3022]/75 border-[#0B3022]/10 hover:border-[#D4A843]"
                      }`}
                    >
                      {c.emoji} {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Strictly 3, 6, 9, 12 Months */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                  <label className="text-xs font-mono uppercase tracking-wider font-bold text-[#0B3022]/75">
                    Hard-Lock Duration *
                  </label>
                  <span className="text-[11px] font-bold text-[#0B3022]">
                    Unlocks {previewUnlockDate}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ALLOWED_LOCK_MONTHS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setLockMonths(m)}
                      className={`py-2.5 rounded-xl font-mono text-xs font-extrabold border transition cursor-pointer ${
                        lockMonths === m
                          ? "bg-[#0B3022] text-[#D4A843] border-[#0B3022] shadow-xs"
                          : "bg-[#FAF7F0] text-[#0B3022] border-[#0B3022]/15 hover:border-[#D4A843]"
                      }`}
                    >
                      {m} Months
                    </button>
                  ))}
                </div>
              </div>

              {/* Funding Style */}
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider font-bold text-[#0B3022]/75 mb-1.5">
                  Funding Style
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFundingMode("mono_auto")}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      fundingMode === "mono_auto"
                        ? "bg-[#0B3022] text-[#F3EEE3] border-[#0B3022]"
                        : "bg-[#FAF7F0] text-[#0B3022] border-[#0B3022]/15"
                    }`}
                  >
                    <p className="text-xs font-extrabold">Monthly Auto-Save</p>
                    <p className="text-[10px] opacity-75 mt-0.5">
                      Mono auto-debit + Quick Add
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFundingMode("manual_only")}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      fundingMode === "manual_only"
                        ? "bg-[#0B3022] text-[#F3EEE3] border-[#0B3022]"
                        : "bg-[#FAF7F0] text-[#0B3022] border-[#0B3022]/15"
                    }`}
                  >
                    <p className="text-xs font-extrabold">Quick Add Only</p>
                    <p className="text-[10px] opacity-75 mt-0.5">
                      Add anytime via Flutterwave
                    </p>
                  </button>
                </div>
              </div>

              {fundingMode === "mono_auto" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider font-bold text-[#0B3022]/75 mb-1.5">
                      Monthly Amount (₦)
                    </label>
                    <input
                      type="number"
                      min={SOLO_POT_MIN_CONTRIBUTION_NGN}
                      max={SOLO_POT_MAX_CONTRIBUTION_NGN}
                      step={1000}
                      value={autoDebitAmount}
                      onChange={(e) => setAutoDebitAmount(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/15 text-sm font-mono font-bold text-[#0B3022]"
                    />
                    <p className="text-[10px] text-[#0B3022]/60 mt-1">
                      + ₦{SOLO_POT_FLAT_FEE_NGN} flat fee per debit
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider font-bold text-[#0B3022]/75 mb-1.5">
                      Debit Day (1–28)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={28}
                      value={debitDay}
                      onChange={(e) => setDebitDay(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/15 text-sm font-mono font-bold text-[#0B3022]"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider font-bold text-[#0B3022]/75 mb-1.5">
                    Target Goal Amount (Optional ₦)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    placeholder="e.g., 500000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/15 text-sm font-mono font-bold text-[#0B3022]"
                  />
                </div>
              )}

              {/* Strict Hard-Lock Disclosure */}
              <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hardLockAgreed}
                  onChange={(e) => setHardLockAgreed(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400 text-[#0B3022] focus:ring-[#D4A843]"
                />
                <span className="text-[11px] text-amber-950 leading-relaxed">
                  <strong>Strict Hard Lock &amp; 0% Interest Disclosure:</strong> I understand this Solo Pot is{" "}
                  <strong>strictly locked until {previewUnlockDate}</strong> with zero early withdrawal, carries 0% interest, charges a flat{" "}
                  <strong>₦{SOLO_POT_FLAT_FEE_NGN} fee per deposit</strong>, and pays out 100% of my saved balance with 0% fee at maturity.
                </span>
              </label>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl border border-[#0B3022]/15 text-xs font-bold text-[#0B3022] cursor-pointer"
                >
                  Cancel
                </button>
                <HoldToConfirmButton
                  label={`Lock ${lockMonths}-Month Pot`}
                  holdingLabel="Locking vault..."
                  loadingLabel="Creating..."
                  durationMs={1500}
                  variant="gold"
                  icon={<Lock className="w-3.5 h-3.5" />}
                  onConfirm={handleCreatePot}
                  disabled={!potName.trim() || !hardLockAgreed}
                  loading={creating}
                  className="w-full sm:w-auto px-5 py-2.5 text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add (Flutterwave -> Moniepoint) Modal */}
      {topupPot && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="bg-white border border-[#0B3022]/15 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-6 bg-[#0B3022] text-[#F3EEE3] flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-widest text-[#D4A843] font-bold">
                  Flutterwave Quick Add → Moniepoint Vault
                </p>
                <h2 className="text-lg font-bold font-serif text-white truncate">
                  Add to {topupPot.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTopupPot(null)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex flex-wrap gap-2">
                {QUICK_ADD_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTopupAmount(String(preset))}
                    className={`px-3 py-1.5 rounded-full text-xs font-mono font-bold border transition cursor-pointer ${
                      Number(topupAmount) === preset
                        ? "bg-[#0B3022] text-[#D4A843] border-[#0B3022]"
                        : "bg-[#FAF7F0] text-[#0B3022] border-[#0B3022]/15"
                    }`}
                  >
                    {formatNaira(preset)}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-mono uppercase tracking-wider font-bold text-[#0B3022]/75 mb-1.5">
                  Amount to Save (₦)
                </label>
                <input
                  type="number"
                  min={SOLO_POT_MIN_CONTRIBUTION_NGN}
                  max={SOLO_POT_MAX_CONTRIBUTION_NGN}
                  step={500}
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/15 text-lg font-mono font-extrabold text-[#0B3022]"
                />
              </div>

              <div className="rounded-2xl bg-[#FAF7F0] border border-[#0B3022]/10 p-4 space-y-1.5 text-xs">
                <div className="flex justify-between text-[#0B3022]/75">
                  <span>Saved to Solo Pot (100% locked)</span>
                  <span className="font-mono font-bold text-[#0B3022]">
                    {formatNaira(Math.max(0, Number(topupAmount || 0)))}
                  </span>
                </div>
                <div className="flex justify-between text-[#0B3022]/75">
                  <span>Flat Processing Fee</span>
                  <span className="font-mono font-bold text-[#0B3022]">
                    {formatNaira(SOLO_POT_FLAT_FEE_NGN)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#0B3022]/10 text-sm font-extrabold text-[#0B3022]">
                  <span>Total Payable</span>
                  <span className="font-mono">
                    {formatNaira(Math.max(0, Number(topupAmount || 0)) + SOLO_POT_FLAT_FEE_NGN)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setTopupPot(null)}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl border border-[#0B3022]/15 text-xs font-bold text-[#0B3022] cursor-pointer"
                >
                  Cancel
                </button>
                <HoldToConfirmButton
                  label="Pay via Flutterwave"
                  holdingLabel="Opening checkout..."
                  loadingLabel="Launching..."
                  durationMs={1500}
                  variant="gold"
                  icon={<Sparkles className="w-3.5 h-3.5" />}
                  onConfirm={handleLaunchTopup}
                  disabled={
                    Number(topupAmount || 0) < SOLO_POT_MIN_CONTRIBUTION_NGN ||
                    Number(topupAmount || 0) > SOLO_POT_MAX_CONTRIBUTION_NGN
                  }
                  loading={launchingTopup}
                  className="w-full sm:w-auto px-5 py-2.5 text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
