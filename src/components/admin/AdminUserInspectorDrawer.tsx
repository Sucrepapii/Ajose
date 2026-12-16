"use client";

import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import {
  X,
  ShieldCheck,
  AlertTriangle,
  Zap,
  Bell,
  Percent,
  Unlock,
  Ban,
  CheckCircle2,
  Loader2,
  FileClock,
  Landmark,
} from "lucide-react";
import { HoldToConfirmButton } from "@/components/ui/HoldToConfirmButton";

export function AdminUserInspectorDrawer({
  userId,
  canMutate,
  onClose,
  onUpdated,
}: {
  userId: string;
  canMutate: boolean;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feeInput, setFeeInput] = useState("");
  const [reasonInput, setReasonInput] = useState("");

  const load360 = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/360`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setData(json);
        setFeeInput(
          json.user?.mono?.customFeePct !== null && json.user?.mono?.customFeePct !== undefined
            ? String(json.user.mono.customFeePct)
            : ""
        );
      } else {
        toast.error(json.error || "Failed to load user profile.");
      }
    } catch {
      toast.error("Network error loading 360° profile.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    load360();
  }, [load360]);

  const runAction = async (action: string, extra: Record<string, any> = {}) => {
    setBusyAction(action);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/360`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reason: reasonInput.trim() || undefined,
          ...extra,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Action failed.");
      } else {
        toast.success(json.message || "Action logged and applied.");
        setReasonInput("");
        await Promise.all([load360(), onUpdated()]);
      }
    } catch {
      toast.error("Network error executing action.");
    } finally {
      setBusyAction(null);
    }
  };

  const triggerCircleSweep = async (groupId: string, groupName: string) => {
    setBusyAction(`sweep:${groupId}`);
    const tid = toast.loading(`Running Mono sweep for ${groupName}...`);
    try {
      const res = await fetch(`/api/cron/sweep?groupId=${encodeURIComponent(groupId)}`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(`Sweep completed for ${groupName}.`, { id: tid });
        await Promise.all([load360(), onUpdated()]);
      } else {
        toast.error(json.error || "Sweep failed.", { id: tid });
      }
    } catch {
      toast.error("Network error triggering sweep.", { id: tid });
    } finally {
      setBusyAction(null);
    }
  };

  const user = data?.user;
  const initials = user?.fullName
    ? user.fullName
        .split(/\s+/)
        .slice(0, 2)
        .map((p: string) => p[0])
        .join("")
        .toUpperCase()
    : "U";

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B3022]/35 backdrop-blur-xs flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-full bg-[#FAF7F0] border-l-2 border-[#D4A843]/50 shadow-2xl flex flex-col overflow-hidden text-[#0B3022]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0B3022] text-[#F3EEE3] px-5 py-5 flex items-start justify-between gap-3 shrink-0">
          {loading || !user ? (
            <div className="flex items-center gap-3">
              <Loader2 className="w-5 h-5 animate-spin text-[#D4A843]" />
              <span className="text-sm font-bold">Loading 360° Member Profile...</span>
            </div>
          ) : (
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#D4A843]/20 border border-[#D4A843]/50 text-[#D4A843] font-extrabold text-base flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold truncate">{user.fullName}</h2>
                  {user.bvnVerified ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      <ShieldCheck className="w-3 h-3" /> BVN VERIFIED
                    </span>
                  ) : user.bvnSecurity?.locked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/30 border border-rose-400/50 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                      <AlertTriangle className="w-3 h-3" /> BVN LOCKED
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                      KYC PENDING
                    </span>
                  )}
                  {user.status === "suspended" && (
                    <span className="rounded-full bg-rose-500/30 border border-rose-400/50 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                      SUSPENDED
                    </span>
                  )}
                </div>
                <p className="text-xs font-bold text-[#D4A843] truncate mt-0.5">
                  {user.alias || "No @alias"} • {user.email}
                </p>
                <p className="text-[11px] text-[#F3EEE3]/70 mt-0.5">
                  {user.phone || "No phone"} • Trust Score:{" "}
                  <strong className="text-emerald-300">{user.creditScore}/100</strong>
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10 text-[#F3EEE3]/80 shrink-0"
            aria-label="Close inspector"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-28 rounded-2xl bg-white/80 animate-pulse" />
              ))}
            </div>
          ) : !user ? (
            <div className="rounded-2xl bg-white p-6 text-center text-sm text-[#0B3022]/70">
              Could not find this user.
            </div>
          ) : (
            <>
              {/* BVN Security Lockout Alert Banner */}
              {!user.bvnVerified && (user.bvnSecurity?.locked || user.bvnSecurity?.failedAttempts > 0) && (
                <div
                  className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    user.bvnSecurity?.locked
                      ? "bg-rose-50 border-rose-300 text-rose-950"
                      : "bg-amber-50 border-amber-200 text-amber-950"
                  }`}
                >
                  <div className="flex items-start gap-2.5 text-xs">
                    <AlertTriangle
                      className={`w-4.5 h-4.5 shrink-0 mt-0.5 ${
                        user.bvnSecurity?.locked ? "text-rose-600" : "text-amber-600"
                      }`}
                    />
                    <div className="space-y-0.5">
                      <p className="font-extrabold">
                        {user.bvnSecurity?.locked
                          ? "BVN Verification Locked (2/2 Failed Strikes)"
                          : `BVN Security Warning (${user.bvnSecurity?.failedAttempts}/2 Failed Strikes)`}
                      </p>
                      <p className="opacity-80">
                        {user.bvnSecurity?.lastFailedReason
                          ? `Last failure: ${user.bvnSecurity.lastFailedReason.replace(/_/g, " ")}`
                          : "Member triggered BVN anti-snooping limit."}
                        {user.bvnSecurity?.lockedAt
                          ? ` • Locked ${new Date(user.bvnSecurity.lockedAt).toLocaleString("en-NG")}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  {canMutate && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runAction("unlock_bvn_lockout")}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] px-3.5 py-2 text-xs font-extrabold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      {busyAction === "unlock_bvn_lockout" ? "Unlocking..." : "Unlock BVN"}
                    </button>
                  )}
                </div>
              )}

              {/* Mono Direct Debit Mandate Card */}
              <div className="rounded-2xl bg-white border border-[#0B3022]/12 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0B3022]/60 flex items-center gap-1.5">
                    <Landmark className="w-3.5 h-3.5 text-[#D4A843]" /> Mono Direct Debit &amp; Bank
                  </span>
                  <span
                    className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                      user.mono.mandateStatus === "approved"
                        ? "bg-emerald-100 text-emerald-800"
                        : user.mono.reauthRequired
                        ? "bg-amber-100 text-amber-800"
                        : "bg-stone-100 text-stone-700"
                    }`}
                  >
                    {user.mono.mandateStatus}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-[#0B3022]/55 text-[11px]">Bank &amp; NUBAN</p>
                    <p className="font-bold">
                      {user.bankName || "Not linked"}{" "}
                      {user.accountNumber ? `• ${user.accountNumber}` : ""}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#0B3022]/55 text-[11px]">Mandate ID</p>
                    <p className="font-mono font-bold truncate">
                      {user.mono.mandateId || "Not authorized"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#0B3022]/55 text-[11px]">Custom Fee Override</p>
                    <p className="font-bold">
                      {user.mono.customFeePct !== null ? `${user.mono.customFeePct}%` : "Standard Tier"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#0B3022]/55 text-[11px]">Sync Health</p>
                    <p
                      className={`font-bold ${
                        user.mono.reauthRequired ? "text-amber-700" : "text-emerald-700"
                      }`}
                    >
                      {user.mono.reauthRequired ? "Re-Auth Required" : user.mono.syncStatus}
                    </p>
                  </div>
                </div>
              </div>

              {/* Active Circles */}
              <div className="rounded-2xl bg-white border border-[#0B3022]/12 p-4 space-y-2.5">
                <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0B3022]/60">
                  Circles ({data.circles?.length || 0})
                </p>
                {!data.circles?.length ? (
                  <p className="text-xs text-[#0B3022]/60">Not enrolled in any circle yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.circles.map((c: any) => (
                      <div
                        key={c.membershipId}
                        className="rounded-xl bg-[#FAF7F0] border border-[#0B3022]/10 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold truncate">{c.groupName}</p>
                          <p className="text-[11px] text-[#0B3022]/65">
                            ₦{c.contributionAmount.toLocaleString()}/{c.frequency} •{" "}
                            {c.payoutTurn ? `Turn #${c.payoutTurn}` : "Trustee Admin"} •{" "}
                            <span className="capitalize">{c.groupStatus}</span>
                          </p>
                        </div>
                        {canMutate && c.groupStatus === "active" && c.groupId && (
                          <button
                            type="button"
                            disabled={busyAction === `sweep:${c.groupId}`}
                            onClick={() => triggerCircleSweep(c.groupId, c.groupName)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0B3022] text-[#D4A843] px-2.5 py-1.5 text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            <Zap className="w-3 h-3" /> Sweep
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Audited 1-Click Operations */}
              {canMutate && (
                <div className="rounded-2xl bg-white border border-[#0B3022]/12 p-4 space-y-3">
                  <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0B3022]/60">
                    1-Click Operations (Logged to Audit Trail)
                  </p>

                  <input
                    type="text"
                    value={reasonInput}
                    onChange={(e) => setReasonInput(e.target.value)}
                    placeholder="Optional audit reason note (recommended for compliance)..."
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0] px-3 py-2 text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runAction("send_reauth_alert")}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0] hover:bg-[#F3EEE3] px-3 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Bell className="w-3.5 h-3.5 text-amber-600" /> Send Re-Auth Alert
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runAction("clear_lockout")}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0] hover:bg-[#F3EEE3] px-3 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Unlock className="w-3.5 h-3.5 text-emerald-700" /> Clear Login Lockout
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runAction("unlock_bvn_lockout")}
                      className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4A843]/60 bg-[#FAF7F0] hover:bg-[#F3EEE3] px-3 py-2.5 text-xs font-bold text-[#0B3022] cursor-pointer disabled:opacity-50"
                    >
                      <Unlock className="w-3.5 h-3.5 text-[#B58927]" /> Reset / Unlock BVN Lockout (2-Strike Guard)
                    </button>
                  </div>

                  {/* Custom Fee Override */}
                  <div className="flex items-center gap-2 pt-1">
                    <div className="relative flex-1">
                      <Percent className="w-3.5 h-3.5 text-[#0B3022]/50 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        step="0.25"
                        min={0}
                        max={5}
                        value={feeInput}
                        onChange={(e) => setFeeInput(e.target.value)}
                        placeholder="Custom Fee % (0 - 5, blank = default)"
                        className="w-full rounded-xl border border-[#0B3022]/20 pl-8 pr-3 py-2 text-base sm:text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        runAction("update_custom_fee", {
                          feePct: feeInput.trim() === "" ? null : Number(feeInput),
                        })
                      }
                      className="rounded-xl bg-[#0B3022] text-[#F3EEE3] font-bold px-3.5 py-2 text-xs shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      Save Fee
                    </button>
                  </div>

                  {/* Suspend / Reinstate */}
                  <HoldToConfirmButton
                    label={user.status === "suspended" ? "Reinstate Account" : "Suspend Account"}
                    holdingLabel={user.status === "suspended" ? "Reinstating..." : "Suspending..."}
                    loadingLabel="Updating..."
                    durationMs={1500}
                    variant={user.status === "suspended" ? "emerald" : "danger"}
                    icon={
                      user.status === "suspended" ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Ban className="w-4 h-4" />
                      )
                    }
                    onConfirm={() =>
                      runAction("toggle_status", {
                        status: user.status === "suspended" ? "active" : "suspended",
                      })
                    }
                    disabled={busyAction !== null && busyAction !== "toggle_status"}
                    loading={busyAction === "toggle_status"}
                    className="w-full py-2.5 text-xs"
                  />
                </div>
              )}

              {/* Recent Transactions */}
              <div className="rounded-2xl bg-white border border-[#0B3022]/12 p-4 space-y-2">
                <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0B3022]/60">
                  Recent Transactions ({data.transactions?.length || 0})
                </p>
                {!data.transactions?.length ? (
                  <p className="text-xs text-[#0B3022]/60">No transactions recorded yet.</p>
                ) : (
                  <div className="divide-y divide-[#0B3022]/10 text-xs">
                    {data.transactions.slice(0, 6).map((t: any) => (
                      <div key={t.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-bold">{t.reference}</span>{" "}
                          <span className="text-[#0B3022]/65 capitalize">
                            • {t.type} (Turn #{t.cycleTurn})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold">₦{t.amount.toLocaleString()}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${
                              t.status === "successful"
                                ? "bg-emerald-100 text-emerald-800"
                                : t.status === "failed"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {t.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Immutable Audit Trail */}
              <div className="rounded-2xl bg-white border border-[#0B3022]/12 p-4 space-y-2">
                <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0B3022]/60 flex items-center gap-1.5">
                  <FileClock className="w-3.5 h-3.5 text-[#D4A843]" /> Admin Audit Trail
                </p>
                {!data.auditLogs?.length ? (
                  <p className="text-xs text-[#0B3022]/55">No admin actions logged on this user yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {data.auditLogs.map((l: any) => (
                      <div key={l.id} className="rounded-xl bg-[#FAF7F0] p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[11px]">{l.action}</span>
                          <span className="text-[10px] text-[#0B3022]/55">
                            {new Date(l.created_at).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#0B3022]/75 mt-0.5">
                          By {l.actor_email} ({l.actor_role}){l.reason ? ` — "${l.reason}"` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
