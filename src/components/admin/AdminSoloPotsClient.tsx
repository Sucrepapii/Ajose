"use client";

import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import {
  Lock,
  Users,
  Wallet,
  Copy,
  Check,
  Search,
  Send,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Zap,
  UserPlus,
  UserMinus,
  Loader2,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { HoldToConfirmButton } from "@/components/ui/HoldToConfirmButton";
import type { SoloPotRecord, SoloPotTransactionRecord } from "@/utils/soloPots";

interface EnrichedPot extends SoloPotRecord {
  member: {
    id: string;
    fullName: string;
    alias: string;
    email: string;
    phone: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    bvnVerified: boolean;
  };
}

interface MemberDirectoryItem {
  id: string;
  fullName: string;
  alias: string;
  email: string;
  phone: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  bvnVerified: boolean;
  invited: boolean;
  invitedAt: string | null;
  soloMandateApproved: boolean;
}

function formatNaira(n: number) {
  return `₦${Math.round(Number(n || 0)).toLocaleString()}`;
}

export function AdminSoloPotsClient() {
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [monoSoloConfigured, setMonoSoloConfigured] = useState(false);
  const [flwSubaccountConfigured, setFlwSubaccountConfigured] = useState(false);
  const [flwWebhookConfigured, setFlwWebhookConfigured] = useState(false);
  const [pots, setPots] = useState<EnrichedPot[]>([]);
  const [transactions, setTransactions] = useState<SoloPotTransactionRecord[]>([]);
  const [members, setMembers] = useState<MemberDirectoryItem[]>([]);

  const [activeTab, setActiveTab] = useState<"payouts" | "invites" | "all">("invites");
  const [memberSearch, setMemberSearch] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [refInputs, setRefInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [runningCron, setRunningCron] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/solo-pots", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Could not load Solo Pots Vault Desk.");
        return;
      }
      setMigrationPending(Boolean(data.migrationPending));
      setMonoSoloConfigured(Boolean(data.monoSoloConfigured));
      setFlwSubaccountConfigured(Boolean(data.flwSubaccountConfigured));
      setFlwWebhookConfigured(Boolean(data.flwWebhookConfigured));
      setPots(data.pots || []);
      setTransactions(data.transactions || []);
      setMembers(data.members || []);

      // Auto-focus payouts tab if any payouts are awaiting Moniepoint transfer
      const pendingPayoutCount = (data.pots || []).filter(
        (p: EnrichedPot) => p.status === "payout_requested"
      ).length;
      if (pendingPayoutCount > 0) {
        setActiveTab("payouts");
      }
    } catch {
      toast.error("Network error loading Solo Pots Vault Desk.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const copyValue = async (key: string, val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      toast.success(`Copied ${label}`);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  const handleToggleInvite = async (member: MemberDirectoryItem, invite: boolean) => {
    setBusyId(member.id);
    try {
      const res = await fetch("/api/admin/solo-pots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: invite ? "invite_user" : "revoke_invite",
          userId: member.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to update invite.");
        return;
      }
      toast.success(data.message || "Updated!");
      await loadAll();
    } catch {
      toast.error("Network error updating invite.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkTransferred = async (pot: EnrichedPot) => {
    setBusyId(pot.id);
    try {
      const res = await fetch("/api/admin/solo-pots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark_transferred",
          potId: pot.id,
          payoutReference: refInputs[pot.id] || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Could not mark payout sent.");
        return;
      }
      toast.success(data.message || "Marked transferred via Moniepoint!");
      await loadAll();
    } catch {
      toast.error("Network error.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRunCronNow = async () => {
    setRunningCron(true);
    const tid = toast.loading("Running Solo Pots maturity & Mono auto-save sweep...");
    try {
      const res = await fetch("/api/cron/solo-pots", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Cron sweep failed.", { id: tid });
        return;
      }
      toast.success(
        `Sweep done: ${data.maturedCount || 0} matured, ${data.debitedCount || 0} Mono debits, ${data.failedCount || 0} failed.`,
        { id: tid, duration: 5000 }
      );
      await loadAll();
    } catch {
      toast.error("Network error running sweep.", { id: tid });
    } finally {
      setRunningCron(false);
    }
  };

  const totalMoniepointLiability = pots
    .filter((p) => p.status !== "withdrawn")
    .reduce((sum, p) => sum + Number(p.current_balance || 0), 0);

  const readyToPayPots = pots.filter(
    (p) => p.status === "payout_requested" || p.status === "matured"
  );
  const readyToPayAmount = readyToPayPots.reduce(
    (sum, p) => sum + Number(p.current_balance || 0),
    0
  );

  const invitedMembers = members.filter((m) => m.invited);
  const filteredMembers = members.filter((m) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.alias.toLowerCase().includes(q) ||
      m.phone.toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-[#0B3022]/60">
        <Loader2 className="w-8 h-8 animate-spin text-[#D4A843] mb-3" />
        <p className="text-sm font-medium">Loading Solo Pots Moniepoint Vault Desk...</p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#0B3022]/10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono font-bold text-[#D4A843] uppercase tracking-widest">
              Invite-Only Vault Operations
            </span>
            <span className="text-[#0B3022]/30">•</span>
            <span className="text-xs text-[#0B3022]/60">Moniepoint MFB Escrow Desk</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-serif text-[#0B3022] tracking-tight">
            Solo Pots Vault Desk
          </h1>
          <p className="text-xs sm:text-sm text-[#0B3022]/70 mt-1">
            Manage invite-only beta access, reconcile locked Moniepoint balances, and disburse matured 3/6/9/12-month pots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#0B3022]/15 hover:bg-[#FAF7F0] text-xs font-bold text-[#0B3022] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>

          <HoldToConfirmButton
            label="Run Solo Pots Sweep"
            holdingLabel="Triggering sweep..."
            loadingLabel="Sweeping..."
            durationMs={2000}
            variant="gold"
            icon={<Zap className="w-3.5 h-3.5" />}
            onConfirm={handleRunCronNow}
            loading={runningCron}
            className="px-4 py-2.5 text-xs"
          />
        </div>
      </div>

      {/* Config & Migration Readiness Banner */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-bold border ${
            !migrationPending
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          {!migrationPending ? "✓ SQL Tables Ready" : "⚠ Run 20261222_solo_pots.sql"}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-bold border ${
            monoSoloConfigured
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-amber-50 text-amber-900 border-amber-200"
          }`}
        >
          {monoSoloConfigured
            ? "✓ Mono Solo App (Moniepoint) Active"
            : "○ Set MONO_SOLO_PAYMENTS_SECRET_KEY"}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-bold border ${
            flwSubaccountConfigured
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-amber-50 text-amber-900 border-amber-200"
          }`}
        >
          {flwSubaccountConfigured
            ? "✓ FLW Subaccount → Moniepoint"
            : "○ Set FLW_SOLO_POT_SUBACCOUNT_ID"}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-bold border ${
            flwWebhookConfigured
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-amber-50 text-amber-900 border-amber-200"
          }`}
        >
          {flwWebhookConfigured ? "✓ FLW Webhook Signed" : "○ Set FLW_WEBHOOK_HASH"}
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0B3022] text-[#F3EEE3] rounded-2xl p-5 border border-[#D4A843]/40 shadow-sm">
          <div className="flex items-center justify-between text-[#D4A843] mb-1.5">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider">
              Moniepoint Vault Liability
            </span>
            <Wallet className="w-4 h-4" />
          </div>
          <p className="text-2xl font-extrabold font-mono text-white">
            {formatNaira(totalMoniepointLiability)}
          </p>
          <p className="text-[11px] text-[#F3EEE3]/65 mt-1">
            Must remain untouched in Moniepoint
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#0B3022]/10 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/60 mb-1.5">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider">
              Ready to Pay (Moniepoint)
            </span>
            <Send className="w-4 h-4 text-[#D4A843]" />
          </div>
          <p className="text-2xl font-extrabold font-mono text-[#0B3022]">
            {readyToPayPots.length}{" "}
            <span className="text-sm font-bold text-[#0B3022]/60">
              ({formatNaira(readyToPayAmount)})
            </span>
          </p>
          <p className="text-[11px] text-[#0B3022]/60 mt-1">Matured &amp; payout requested</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#0B3022]/10 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/60 mb-1.5">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider">
              Invited Beta Savers
            </span>
            <Users className="w-4 h-4 text-[#D4A843]" />
          </div>
          <p className="text-2xl font-extrabold font-mono text-[#0B3022]">
            {invitedMembers.length}
          </p>
          <p className="text-[11px] text-[#0B3022]/60 mt-1">
            Hidden from all other users
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#0B3022]/10 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/60 mb-1.5">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider">
              Total Pots Created
            </span>
            <Lock className="w-4 h-4 text-[#D4A843]" />
          </div>
          <p className="text-2xl font-extrabold font-mono text-[#0B3022]">{pots.length}</p>
          <p className="text-[11px] text-[#0B3022]/60 mt-1">
            3, 6, 9 &amp; 12-month hard locks
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("invites")}
          className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
            activeTab === "invites"
              ? "bg-[#0B3022] text-[#D4A843]"
              : "bg-white border border-[#0B3022]/15 text-[#0B3022]"
          }`}
        >
          Invite-Only Beta Access ({invitedMembers.length} invited)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("payouts")}
          className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
            activeTab === "payouts"
              ? "bg-[#0B3022] text-[#D4A843]"
              : "bg-white border border-[#0B3022]/15 text-[#0B3022]"
          }`}
        >
          Moniepoint Payout Queue ({readyToPayPots.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("all")}
          className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
            activeTab === "all"
              ? "bg-[#0B3022] text-[#D4A843]"
              : "bg-white border border-[#0B3022]/15 text-[#0B3022]"
          }`}
        >
          All Solo Pots &amp; Ledger ({pots.length})
        </button>
      </div>

      {/* TAB 1: Invite-Only Access Manager */}
      {activeTab === "invites" && (
        <div className="bg-white border border-[#0B3022]/10 rounded-3xl p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0B3022]">
                Grant or Revoke Private Solo Pots Access
              </h2>
              <p className="text-xs text-[#0B3022]/65">
                Only invited members see <strong>Solo Pots</strong> in their dashboard sidebar and can open <code className="font-mono">/dashboard/solo-pots</code>.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#0B3022]/45 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search name, email, @alias..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/15 text-xs text-[#0B3022] focus:outline-none focus:border-[#D4A843]"
              />
            </div>
          </div>

          <div className="divide-y divide-[#0B3022]/10">
            {filteredMembers.slice(0, 40).map((m) => (
              <div
                key={m.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#0B3022]">{m.fullName}</p>
                    {m.alias && (
                      <span className="text-[11px] font-mono text-[#0B3022]/55">
                        @{m.alias}
                      </span>
                    )}
                    {m.invited && (
                      <span className="text-[10px] font-mono font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Invited
                      </span>
                    )}
                    {m.soloMandateApproved && (
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#D4A843]/20 text-[#0B3022]">
                        Solo Mandate ✓
                      </span>
                    )}
                    {!m.bvnVerified && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                        BVN Pending
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#0B3022]/60 truncate">
                    {m.email} {m.bankName ? `• ${m.bankName} (${m.accountNumber})` : ""}
                  </p>
                </div>

                <div className="shrink-0">
                  {m.invited ? (
                    <HoldToConfirmButton
                      label="Revoke Invite"
                      holdingLabel="Revoking..."
                      loadingLabel="Revoking..."
                      durationMs={1500}
                      variant="danger"
                      icon={<UserMinus className="w-3.5 h-3.5" />}
                      onConfirm={() => handleToggleInvite(m, false)}
                      loading={busyId === m.id}
                      className="px-3.5 py-2 text-xs"
                    />
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => handleToggleInvite(m, true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{busyId === m.id ? "Inviting..." : "Invite to Solo Pots"}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: Ready-to-Pay Manual Moniepoint Queue */}
      {activeTab === "payouts" && (
        <div className="space-y-4">
          {readyToPayPots.length === 0 ? (
            <div className="bg-white border border-[#0B3022]/10 rounded-3xl p-12 text-center text-[#0B3022]/60">
              <CheckCircle2 className="w-10 h-10 mx-auto mb-3 text-emerald-600 opacity-50" />
              <p className="font-bold text-[#0B3022]">No Matured Payouts Pending</p>
              <p className="text-xs mt-1">
                When a hard-locked pot hits its 3, 6, 9, or 12-month unlock date and the member requests payout, their BVN-verified bank details will appear here for 1-click Moniepoint transfer.
              </p>
            </div>
          ) : (
            readyToPayPots.map((pot) => {
              const bal = Number(pot.current_balance || 0);
              const narration = `AJOSE-POT-${pot.id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;

              return (
                <div
                  key={pot.id}
                  className="bg-white border border-[#D4A843]/40 rounded-3xl p-6 shadow-sm space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 mb-1">
                        <Clock className="w-3 h-3" />
                        {pot.status === "payout_requested"
                          ? "Member Requested Payout"
                          : "Matured (Awaiting Request)"}
                      </span>
                      <h3 className="text-lg font-bold text-[#0B3022]">
                        {pot.name} — {pot.member.fullName}
                      </h3>
                      <p className="text-xs text-[#0B3022]/60">{pot.member.email}</p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-[10px] font-mono uppercase text-[#0B3022]/55 font-bold">
                        Transfer Exact Amount (0% Fee)
                      </p>
                      <p className="text-2xl font-extrabold font-mono text-[#0B3022]">
                        {formatNaira(bal)}
                      </p>
                    </div>
                  </div>

                  {/* 1-Click Copy Payout Sheet for Moniepoint App */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#FAF7F0] border border-[#0B3022]/10 rounded-2xl p-4">
                    {[
                      { key: `${pot.id}-amt`, label: "Amount (NGN)", value: String(Math.round(bal)) },
                      {
                        key: `${pot.id}-acc`,
                        label: "Account Number",
                        value: pot.member.accountNumber || "Not set",
                      },
                      {
                        key: `${pot.id}-bank`,
                        label: "Bank Name",
                        value: pot.member.bankName || "Not set",
                      },
                      { key: `${pot.id}-nar`, label: "Narration", value: narration },
                    ].map((field) => (
                      <div
                        key={field.key}
                        className="bg-white rounded-xl p-3 border border-[#0B3022]/10 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[10px] font-mono uppercase text-[#0B3022]/50 font-bold">
                            {field.label}
                          </p>
                          <p className="text-xs font-mono font-bold text-[#0B3022] truncate">
                            {field.value}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyValue(field.key, field.value, field.label)}
                          className="p-1.5 rounded-lg hover:bg-[#FAF7F0] text-[#0B3022]/60 hover:text-[#0B3022] cursor-pointer shrink-0"
                          title={`Copy ${field.label}`}
                        >
                          {copiedKey === field.key ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#0B3022]/10">
                    <div className="flex items-center gap-2 text-xs text-[#0B3022]/75">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Account Holder: <strong>{pot.member.accountName || pot.member.fullName}</strong>
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        value={refInputs[pot.id] || ""}
                        onChange={(e) =>
                          setRefInputs((prev) => ({ ...prev, [pot.id]: e.target.value }))
                        }
                        placeholder="Moniepoint Transfer Ref (optional)"
                        className="px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/15 text-xs font-mono text-[#0B3022]"
                      />
                      <HoldToConfirmButton
                        label="Mark Transferred via Moniepoint"
                        holdingLabel="Confirming payout..."
                        loadingLabel="Saving..."
                        durationMs={2000}
                        variant="gold"
                        icon={<Send className="w-3.5 h-3.5" />}
                        onConfirm={() => handleMarkTransferred(pot)}
                        loading={busyId === pot.id}
                        className="px-4 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: All Pots & Ledger */}
      {activeTab === "all" && (
        <div className="space-y-6">
          <div className="bg-white border border-[#0B3022]/10 rounded-3xl p-6 shadow-xs overflow-x-auto">
            <h2 className="text-base font-bold text-[#0B3022] mb-4">All Solo Pots</h2>
            {pots.length === 0 ? (
              <p className="text-xs text-[#0B3022]/60 py-6 text-center">
                No Solo Pots created yet. Invite a member in the Invite tab first!
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#0B3022]/10 text-[10px] font-mono uppercase text-[#0B3022]/55">
                    <th className="pb-2.5 pr-4">Member</th>
                    <th className="pb-2.5 pr-4">Pot</th>
                    <th className="pb-2.5 pr-4">Lock</th>
                    <th className="pb-2.5 pr-4">Unlock Date</th>
                    <th className="pb-2.5 pr-4">Balance</th>
                    <th className="pb-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B3022]/5">
                  {pots.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4">
                        <p className="font-bold text-[#0B3022]">{p.member.fullName}</p>
                        <p className="text-[11px] text-[#0B3022]/55">{p.member.email}</p>
                      </td>
                      <td className="py-3 pr-4 font-semibold text-[#0B3022]">{p.name}</td>
                      <td className="py-3 pr-4 font-mono">{p.lock_months}m</td>
                      <td className="py-3 pr-4 font-mono text-[11px]">
                        {new Date(p.unlock_at).toLocaleDateString("en-NG", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="py-3 pr-4 font-mono font-bold text-[#0B3022]">
                        {formatNaira(p.current_balance)}
                      </td>
                      <td className="py-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-[#FAF7F0] border border-[#0B3022]/15 text-[#0B3022]">
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {transactions.length > 0 && (
            <div className="bg-white border border-[#0B3022]/10 rounded-3xl p-6 shadow-xs overflow-x-auto">
              <h2 className="text-base font-bold text-[#0B3022] mb-4">Recent Solo Vault Ledger</h2>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#0B3022]/10 text-[10px] font-mono uppercase text-[#0B3022]/55">
                    <th className="pb-2.5 pr-4">Date</th>
                    <th className="pb-2.5 pr-4">Ref</th>
                    <th className="pb-2.5 pr-4">Type</th>
                    <th className="pb-2.5 pr-4">Rail</th>
                    <th className="pb-2.5 pr-4">Net</th>
                    <th className="pb-2.5 pr-4">Fee</th>
                    <th className="pb-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B3022]/5">
                  {transactions.slice(0, 30).map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 pr-4 font-mono text-[11px]">
                        {new Date(tx.created_at).toLocaleDateString("en-NG")}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-[10px] text-[#0B3022]/65">
                        {tx.reference}
                      </td>
                      <td className="py-2.5 pr-4 capitalize">{tx.type.replace("_", " ")}</td>
                      <td className="py-2.5 pr-4 font-mono text-[11px]">{tx.rail}</td>
                      <td className="py-2.5 pr-4 font-mono font-bold">
                        {formatNaira(tx.net_amount)}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-[#0B3022]/60">
                        {formatNaira(tx.fee_amount)}
                      </td>
                      <td className="py-2.5">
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
          )}
        </div>
      )}

      {migrationPending && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex items-start gap-3 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Action Needed in Supabase</p>
            <p className="mt-0.5">
              Apply <code className="font-mono font-bold">supabase/migrations/20261222_solo_pots.sql</code> in Supabase SQL Editor to create the <code className="font-mono">solo_pots</code> and <code className="font-mono">solo_pot_transactions</code> tables.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
