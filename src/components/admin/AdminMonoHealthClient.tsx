"use client";

import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCheck,
  XCircle,
  Zap,
} from "lucide-react";
import { useAdminWorkspace } from "@/components/admin/AdminWorkspaceContext";
import type { MonoGuardSnapshot } from "@/utils/monoGuard";

interface MonoHealthData {
  success: boolean;
  envStatus: {
    paymentsKeySet: boolean;
    lookupKeySet: boolean;
    connectKeySet: boolean;
    webhookSecretSet: boolean;
  };
  monoGuard?: MonoGuardSnapshot;
  mandateSummary: {
    approved: number;
    awaiting: number;
    reauthRequired: number;
    unlinked: number;
  };
  reauthList: Array<{
    userId: string;
    name: string;
    alias: string | null;
    email: string;
    bankName: string;
    syncStatus: string;
    flaggedAt: string;
  }>;
  awaitingList: Array<{
    userId: string;
    name: string;
    alias: string | null;
    email: string;
    bankName: string;
    updatedAt: string;
  }>;
  bvnLockedList?: Array<{
    userId: string;
    name: string;
    alias: string | null;
    email: string;
    failedAttempts: number;
    lastReason: string;
    lockedAt: string;
  }>;
  failedDebits: Array<{
    id: string;
    reference: string;
    userId: string | null;
    memberName: string;
    memberAlias: string | null;
    bankName: string;
    groupId: string | null;
    groupName: string;
    cycleTurn: number;
    amount: number;
    type: string;
    createdAt: string;
  }>;
  pendingQueue: Array<{
    id: string;
    reference: string;
    userId: string | null;
    memberName: string;
    memberAlias: string | null;
    bankName: string;
    groupId: string | null;
    groupName: string;
    cycleTurn: number;
    amount: number;
    type: string;
    createdAt: string;
  }>;
}

type QueueTab = "failed" | "bvn_locked" | "reauth" | "awaiting" | "pending";

export function AdminMonoHealthClient() {
  const { openUserInspector, refreshBadges, adminRole } = useAdminWorkspace();
  const canMutate = adminRole !== "Support Auditor";

  const [data, setData] = useState<MonoHealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<QueueTab>("failed");
  const [runningGlobalSweep, setRunningGlobalSweep] = useState(false);
  const [lastSweepSummary, setLastSweepSummary] = useState<any | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [guardSaving, setGuardSaving] = useState(false);
  const [capInput, setCapInput] = useState("40");
  const [alertEmailInput, setAlertEmailInput] = useState("hello@ajose.ng");
  const [showRecentCalls, setShowRecentCalls] = useState(false);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/mono-health", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load Mono health");
      setData(json);
      if (json.monoGuard?.config) {
        setCapInput(String(json.monoGuard.config.dailyCallCap));
        setAlertEmailInput(json.monoGuard.config.alertEmail || "hello@ajose.ng");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to fetch Mono health status.");
    } finally {
      setLoading(false);
    }
  }, []);

  const updateGuard = async (payload: Record<string, any>, loadingMsg: string) => {
    if (!canMutate) return;
    setGuardSaving(true);
    const tid = toast.loading(loadingMsg);
    try {
      const res = await fetch("/api/admin/mono-guard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to update Mono Wallet Guard.");
      if (json.monoGuard) {
        setData((prev) => (prev ? { ...prev, monoGuard: json.monoGuard } : prev));
        setCapInput(String(json.monoGuard.config.dailyCallCap));
        setAlertEmailInput(json.monoGuard.config.alertEmail || "hello@ajose.ng");
      }
      toast.success(json.message || "Mono Wallet Guard updated.", { id: tid });
    } catch (err: any) {
      toast.error(err.message || "Update failed.", { id: tid });
    } finally {
      setGuardSaving(false);
    }
  };

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const handleGlobalSweep = async () => {
    if (!canMutate) return;
    setRunningGlobalSweep(true);
    const tid = toast.loading("Executing Mono Auto-Sweep across all active circles...");
    try {
      const res = await fetch("/api/cron/sweep", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Auto-sweep returned an error.");
      setLastSweepSummary(json);
      toast.success(
        `Sweep finished: ${json.groupsProcessed ?? 0}/${json.groupsTotal ?? 0} circles processed in ${
          json.elapsedMs ? `${(json.elapsedMs / 1000).toFixed(1)}s` : "real time"
        }.`,
        { id: tid, duration: 5000 }
      );
      await Promise.all([loadHealth(), refreshBadges()]);
    } catch (err: any) {
      toast.error(err.message || "Failed to trigger auto-sweep.", { id: tid });
    } finally {
      setRunningGlobalSweep(false);
    }
  };

  const handleRetryGroupSweep = async (groupId: string, groupName: string) => {
    if (!canMutate) return;
    setBusyKey(`retry-${groupId}`);
    const tid = toast.loading(`Retrying Mono debit sweep for ${groupName}...`);
    try {
      const res = await fetch(`/api/cron/sweep?groupId=${encodeURIComponent(groupId)}`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Circle sweep retry failed.");
      setLastSweepSummary(json);
      toast.success(`Circle sweep retry completed for ${groupName}.`, { id: tid });
      await Promise.all([loadHealth(), refreshBadges()]);
    } catch (err: any) {
      toast.error(err.message || "Retry failed.", { id: tid });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSendReauthAlert = async (userId: string, name: string) => {
    if (!canMutate) return;
    setBusyKey(`reauth-${userId}`);
    const tid = toast.loading(`Sending Mono re-authorization alert to ${name}...`);
    try {
      const res = await fetch(`/api/admin/users/${userId}/360`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_reauth_alert" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to send re-auth alert.");
      toast.success(json.message || `Re-authorization alert queued for ${name}.`, { id: tid });
      await loadHealth();
    } catch (err: any) {
      toast.error(err.message || "Failed to send alert.", { id: tid });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnlockBvn = async (userId: string, name: string) => {
    if (!canMutate) return;
    setBusyKey(`unlock-bvn-${userId}`);
    const tid = toast.loading(`Unlocking BVN verification for ${name}...`);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/360`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "unlock_bvn_lockout",
          reason: "Unlocked from Mono & Auto-Sweep Control Plane",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to unlock BVN verification.");
      toast.success(json.message || `BVN verification unlocked for ${name}.`, { id: tid });
      await loadHealth();
    } catch (err: any) {
      toast.error(err.message || "Unlock failed.", { id: tid });
    } finally {
      setBusyKey(null);
    }
  };

  const envItems = data
    ? [
        { label: "Mono Payments Key", ok: data.envStatus.paymentsKeySet },
        { label: "BVN Lookup Key", ok: data.envStatus.lookupKeySet },
        { label: "Mono Connect Key", ok: data.envStatus.connectKeySet },
        { label: "Webhook Secret", ok: data.envStatus.webhookSecretSet },
      ]
    : [];

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-300 font-sans text-[#0B3022]">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#0B3022]/10">
        <div>
          <span className="text-[11px] font-mono font-extrabold text-[#D4A843] uppercase tracking-[0.18em]">
            Banking &amp; Direct Debit Telemetry
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B3022] tracking-tight mt-1">
            Mono &amp; Auto-Sweep Control Plane
          </h1>
          <p className="text-xs sm:text-sm text-[#0B3022]/70 mt-1">
            Monitor mandate authorizations, retry failed NIBSS/Mono direct debits, and trigger audited batch sweeps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadHealth}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#0B3022]/15 hover:border-[#0B3022]/40 text-xs font-bold text-[#0B3022] transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          {canMutate && (
            <button
              type="button"
              onClick={handleGlobalSweep}
              disabled={runningGlobalSweep}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] text-xs font-extrabold transition disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {runningGlobalSweep ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Zap className="w-4 h-4" />
              )}
              {runningGlobalSweep ? "Sweeping Active Circles..." : "Run Global Auto-Sweep"}
            </button>
          )}
        </div>
      </div>

      {/* Live Sweep Execution Result Banner */}
      {lastSweepSummary && (
        <div className="rounded-2xl bg-[#0B3022] text-[#FAF7F0] p-4 sm:p-5 border border-[#D4A843]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#D4A843] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm">
              <p className="font-bold text-white">
                Last Manual Sweep Summary •{" "}
                <span className="text-[#D4A843] font-mono">
                  {lastSweepSummary.groupsProcessed ?? 0}/{lastSweepSummary.groupsTotal ?? 0} circles
                </span>
              </p>
              <p className="text-[#FAF7F0]/75 font-mono text-xs mt-1">
                Elapsed: {lastSweepSummary.elapsedMs ?? 0}ms • Partial Batch:{" "}
                {lastSweepSummary.partial ? "YES (46s safety budget)" : "NO (Complete)"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastSweepSummary(null)}
            className="text-xs font-mono font-bold text-[#D4A843] hover:underline self-end sm:self-center cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mono Wallet Protection: Emergency Kill Switch, Daily Circuit Breaker & Anti-Bot Gate */}
      {data?.monoGuard && (() => {
        const mg = data.monoGuard;
        const pct = Math.min(100, Math.round((mg.usage.totalCalls / Math.max(1, mg.config.dailyCallCap)) * 100));
        return (
          <div
            className={`rounded-2xl border p-4 sm:p-5 shadow-xs space-y-4 ${
              mg.effectivePaused
                ? "bg-red-50/80 border-red-300"
                : mg.breakerTripped
                ? "bg-amber-50/80 border-amber-300"
                : "bg-white border-[#0B3022]/15"
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    mg.effectivePaused
                      ? "bg-red-600 text-white"
                      : mg.breakerTripped
                      ? "bg-amber-600 text-white"
                      : "bg-[#0B3022] text-[#D4A843]"
                  }`}
                >
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm sm:text-base font-extrabold text-[#0B3022]">
                      Mono Wallet Guard &amp; Kill Switch
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-extrabold uppercase ${
                        mg.effectivePaused
                          ? "bg-red-600 text-white"
                          : mg.breakerTripped
                          ? "bg-amber-600 text-white"
                          : "bg-emerald-100 text-emerald-900"
                      }`}
                    >
                      {mg.effectivePaused
                        ? "Frozen (Kill Switch Active)"
                        : mg.breakerTripped
                        ? "Daily Breaker Tripped"
                        : "Protected & Live"}
                    </span>
                  </div>
                  <p className="text-xs text-[#0B3022]/70 mt-0.5">
                    DB-backed global spend breaker, instant API freeze, and verified-email anti-bot shield across all paid Mono endpoints.
                  </p>
                  {mg.envPaused && (
                    <p className="text-[11px] font-mono font-bold text-red-700 mt-1">
                      ENV OVERRIDE ACTIVE: MONO_API_PAUSED=true is set on the server.
                    </p>
                  )}
                </div>
              </div>

              {canMutate && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={guardSaving}
                    onClick={() =>
                      updateGuard(
                        {
                          paused: !mg.config.paused,
                          pauseReason: !mg.config.paused
                            ? "Banking & identity verification is temporarily paused by an administrator for wallet protection."
                            : "",
                        },
                        !mg.config.paused
                          ? "Activating Emergency Mono Kill Switch..."
                          : "Resuming Mono Banking APIs..."
                      )
                    }
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition disabled:opacity-50 cursor-pointer shadow-xs ${
                      mg.config.paused
                        ? "bg-emerald-700 hover:bg-emerald-800 text-white"
                        : "bg-red-600 hover:bg-red-700 text-white"
                    }`}
                  >
                    {mg.config.paused ? (
                      <>
                        <PlayCircle className="w-4 h-4" />
                        Resume Paid Mono APIs
                      </>
                    ) : (
                      <>
                        <PauseCircle className="w-4 h-4" />
                        Freeze Paid Mono APIs
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Daily Circuit Breaker Meter + Settings Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 pt-2 border-t border-[#0B3022]/10">
              {/* Meter */}
              <div className="rounded-xl bg-[#FAF7F0] border border-[#0B3022]/10 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono font-bold uppercase text-[#0B3022]/70">
                  <span>Daily Circuit Breaker ({mg.usage.dateKey})</span>
                  <span className={mg.breakerTripped ? "text-red-700" : "text-[#0B3022]"}>
                    {mg.usage.totalCalls} / {mg.config.dailyCallCap} calls
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#0B3022]/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      pct >= 90 ? "bg-red-600" : pct >= 70 ? "bg-amber-500" : "bg-emerald-600"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#0B3022]/70">
                  <span>
                    Est. spend today:{" "}
                    <strong className="font-mono text-[#0B3022]">
                      ₦{Math.round(mg.usage.estimatedCostNgn).toLocaleString("en-NG")}
                    </strong>
                  </span>
                  {canMutate && mg.usage.totalCalls > 0 && (
                    <button
                      type="button"
                      disabled={guardSaving}
                      onClick={() =>
                        updateGuard(
                          { action: "reset_daily_counter" },
                          "Resetting today's Mono circuit breaker counter..."
                        )
                      }
                      className="font-mono font-bold text-[#0B3022] hover:text-red-700 underline cursor-pointer disabled:opacity-50"
                    >
                      Reset Today
                    </button>
                  )}
                </div>
              </div>

              {/* Anti-Bot Gate Toggle */}
              <div className="rounded-xl bg-[#FAF7F0] border border-[#0B3022]/10 p-3.5 flex flex-col justify-between gap-2">
                <div>
                  <p className="text-[11px] font-mono font-bold uppercase text-[#0B3022]/70">
                    Strict Anti-Bot Gate
                  </p>
                  <p className="text-xs text-[#0B3022]/75 mt-1">
                    Require verified email &amp; block disposable email domains on paid Mono routes.
                  </p>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span
                    className={`text-xs font-extrabold ${
                      mg.config.requireVerifiedEmail ? "text-emerald-700" : "text-amber-700"
                    }`}
                  >
                    {mg.config.requireVerifiedEmail ? "ENABLED" : "DISABLED"}
                  </span>
                  {canMutate && (
                    <button
                      type="button"
                      disabled={guardSaving}
                      onClick={() =>
                        updateGuard(
                          { requireVerifiedEmail: !mg.config.requireVerifiedEmail },
                          "Updating anti-bot verified email gate..."
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#0B3022]/20 hover:border-[#0B3022] text-[11px] font-bold text-[#0B3022] cursor-pointer disabled:opacity-50"
                    >
                      {mg.config.requireVerifiedEmail ? "Turn Off" : "Turn On"}
                    </button>
                  )}
                </div>
              </div>

              {/* Cap & Alert Email Config */}
              <div className="rounded-xl bg-[#FAF7F0] border border-[#0B3022]/10 p-3.5 space-y-2">
                <p className="text-[11px] font-mono font-bold uppercase text-[#0B3022]/70">
                  Cap &amp; Alert Destination
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={5}
                    max={500}
                    value={capInput}
                    onChange={(e) => setCapInput(e.target.value)}
                    disabled={!canMutate || guardSaving}
                    aria-label="Daily Mono API Call Cap"
                    className="col-span-1 rounded-lg bg-white border border-[#0B3022]/20 px-2.5 py-1.5 text-xs font-mono font-bold text-[#0B3022]"
                  />
                  <input
                    type="email"
                    value={alertEmailInput}
                    onChange={(e) => setAlertEmailInput(e.target.value)}
                    disabled={!canMutate || guardSaving}
                    placeholder="Alert email"
                    aria-label="Circuit Breaker Alert Email"
                    className="col-span-2 rounded-lg bg-white border border-[#0B3022]/20 px-2.5 py-1.5 text-xs text-[#0B3022]"
                  />
                </div>
                {canMutate && (
                  <button
                    type="button"
                    disabled={guardSaving}
                    onClick={() =>
                      updateGuard(
                        {
                          dailyCallCap: Number(capInput),
                          alertEmail: alertEmailInput.trim(),
                        },
                        "Saving daily cap & alert email..."
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Cap &amp; Alert Email
                  </button>
                )}
              </div>
            </div>

            {/* Forensic Recent Paid Calls Feed */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowRecentCalls((v) => !v)}
                className="text-xs font-mono font-bold text-[#0B3022]/80 hover:text-[#0B3022] underline cursor-pointer"
              >
                {showRecentCalls
                  ? "Hide Today's Paid Mono API Log"
                  : `View Today's Paid Mono API Log (${mg.usage.recentEvents.length} recent calls)`}
              </button>

              {showRecentCalls && (
                <div className="mt-2.5 overflow-x-auto rounded-xl border border-[#0B3022]/10 bg-white">
                  {mg.usage.recentEvents.length === 0 ? (
                    <p className="p-4 text-xs text-[#0B3022]/60 text-center">
                      Zero billable Mono API calls recorded today ({mg.usage.dateKey}).
                    </p>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#FAF7F0] text-[#0B3022]/65 font-mono uppercase text-[10px] border-b border-[#0B3022]/10">
                          <th className="px-3.5 py-2">Time</th>
                          <th className="px-3.5 py-2">Endpoint</th>
                          <th className="px-3.5 py-2">Actor</th>
                          <th className="px-3.5 py-2">IP</th>
                          <th className="px-3.5 py-2 text-right">Est. Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0B3022]/8">
                        {mg.usage.recentEvents.map((ev, idx) => (
                          <tr key={`${ev.at}-${idx}`}>
                            <td className="px-3.5 py-2 font-mono text-[11px] text-[#0B3022]/70">
                              {new Date(ev.at).toLocaleTimeString("en-NG")}
                            </td>
                            <td className="px-3.5 py-2 font-mono font-bold text-[#0B3022]">
                              {ev.endpoint}
                            </td>
                            <td className="px-3.5 py-2 text-[#0B3022]/85">{ev.actor}</td>
                            <td className="px-3.5 py-2 font-mono text-[11px] text-[#0B3022]/70">
                              {ev.ip}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono font-bold text-[#0B3022]">
                              ₦{ev.costNgn.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Mono Key Readiness Strip (Booleans Only — Never Exposes Secrets) */}
      <div className="bg-white rounded-2xl border border-[#0B3022]/10 p-4 sm:p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <KeyRound className="w-4 h-4 text-[#D4A843]" />
          <h2 className="text-xs font-mono font-extrabold uppercase tracking-wider text-[#0B3022]/75">
            Gateway Credential Readiness
          </h2>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {envItems.map((item) => (
            <div
              key={item.label}
              className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 text-xs font-bold ${
                item.ok
                  ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                  : "bg-red-50 border-red-200 text-red-900"
              }`}
            >
              <span className="truncate">{item.label}</span>
              {item.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Mandate Health Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#0B3022]/10 p-5 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/60">
            <span className="text-[11px] font-mono font-bold uppercase">Approved Mandates</span>
            <UserCheck className="w-4.5 h-4.5 text-emerald-700" />
          </div>
          <p className="text-3xl font-black text-emerald-700 mt-2">
            {data?.mandateSummary.approved ?? 0}
          </p>
          <p className="text-[11px] text-[#0B3022]/60 mt-1">Ready for zero-touch debits</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#0B3022]/10 p-5 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/60">
            <span className="text-[11px] font-mono font-bold uppercase">Awaiting Bank Auth</span>
            <Clock className="w-4.5 h-4.5 text-amber-600" />
          </div>
          <p className="text-3xl font-black text-amber-700 mt-2">
            {data?.mandateSummary.awaiting ?? 0}
          </p>
          <p className="text-[11px] text-[#0B3022]/60 mt-1">Pending ₦50 verification transfer</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#0B3022]/10 p-5 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/60">
            <span className="text-[11px] font-mono font-bold uppercase">Re-Auth Required</span>
            <ShieldAlert className="w-4.5 h-4.5 text-red-600" />
          </div>
          <p className="text-3xl font-black text-red-700 mt-2">
            {data?.mandateSummary.reauthRequired ?? 0}
          </p>
          <p className="text-[11px] text-[#0B3022]/60 mt-1">Needs member reconnect</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#0B3022]/10 p-5 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/60">
            <span className="text-[11px] font-mono font-bold uppercase">Unlinked Profiles</span>
            <Activity className="w-4.5 h-4.5 text-[#0B3022]/50" />
          </div>
          <p className="text-3xl font-black text-[#0B3022] mt-2">
            {data?.mandateSummary.unlinked ?? 0}
          </p>
          <p className="text-[11px] text-[#0B3022]/60 mt-1">No active mandate linked yet</p>
        </div>
      </div>

      {/* Tabbed Operational Recovery Queues */}
      <div className="bg-white rounded-2xl border border-[#0B3022]/10 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#0B3022]/10 bg-[#FAF7F0]/70 flex flex-wrap items-center gap-2">
          {(
            [
              {
                id: "failed",
                label: "Failed Debits",
                count: data?.failedDebits.length ?? 0,
                badgeTone: "bg-red-100 text-red-800",
              },
              {
                id: "bvn_locked",
                label: "BVN Locked",
                count: data?.bvnLockedList?.length ?? 0,
                badgeTone: "bg-rose-100 text-rose-900",
              },
              {
                id: "reauth",
                label: "Re-Auth Required",
                count: data?.reauthList.length ?? 0,
                badgeTone: "bg-amber-100 text-amber-900",
              },
              {
                id: "awaiting",
                label: "Awaiting Authorization",
                count: data?.awaitingList.length ?? 0,
                badgeTone: "bg-[#0B3022]/10 text-[#0B3022]",
              },
              {
                id: "pending",
                label: "Pending / In-Flight",
                count: data?.pendingQueue.length ?? 0,
                badgeTone: "bg-blue-100 text-blue-900",
              },
            ] as Array<{ id: QueueTab; label: string; count: number; badgeTone: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === tab.id
                  ? "bg-[#0B3022] text-[#FAF7F0] shadow-xs"
                  : "bg-white border border-[#0B3022]/10 text-[#0B3022]/75 hover:border-[#0B3022]/30"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-extrabold ${
                  activeTab === tab.id ? "bg-[#D4A843] text-[#0B3022]" : tab.badgeTone
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Tab 1: Failed Debits */}
        {activeTab === "failed" && (
          <div className="overflow-x-auto">
            {!data?.failedDebits.length ? (
              <div className="p-14 text-center text-sm text-[#0B3022]/60 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                <p className="font-bold text-[#0B3022]">Zero failed Mono debits in queue.</p>
                <p className="text-xs">All automated direct debits cleared cleanly.</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#FAF7F0] text-[#0B3022]/65 font-mono uppercase text-[11px] border-b border-[#0B3022]/10">
                    <th className="px-5 py-3">Member &amp; Ref</th>
                    <th className="px-4 py-3">Circle / Turn</th>
                    <th className="px-4 py-3">Bank</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-5 py-3 text-right">Recovery Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B3022]/8">
                  {data.failedDebits.map((row) => (
                    <tr key={row.id} className="hover:bg-[#FAF7F0]/60">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#0B3022]">
                          {row.memberName}{" "}
                          {row.memberAlias && (
                            <span className="text-[#B58927] font-mono text-xs">{row.memberAlias}</span>
                          )}
                        </p>
                        <p className="text-[11px] font-mono text-[#0B3022]/55">{row.reference}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#0B3022]">{row.groupName}</p>
                        <p className="text-[11px] text-[#0B3022]/55">Round {row.cycleTurn}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">{row.bankName}</td>
                      <td className="px-4 py-3.5 font-mono font-extrabold text-red-700">
                        ₦{row.amount.toLocaleString("en-NG")}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          {row.userId && (
                            <button
                              type="button"
                              onClick={() => openUserInspector(row.userId!)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F0] border border-[#0B3022]/15 hover:border-[#0B3022]/40 text-xs font-bold text-[#0B3022] cursor-pointer"
                            >
                              Inspect 360°
                            </button>
                          )}
                          {canMutate && row.groupId && (
                            <button
                              type="button"
                              disabled={busyKey === `retry-${row.groupId}`}
                              onClick={() => handleRetryGroupSweep(row.groupId!, row.groupName)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Retry Sweep
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Tab 1.5: BVN Locked Accounts */}
        {activeTab === "bvn_locked" && (
          <div className="overflow-x-auto">
            {!data?.bvnLockedList?.length ? (
              <div className="p-14 text-center text-sm text-[#0B3022]/60 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                <p className="font-bold text-[#0B3022]">No BVN-locked accounts right now.</p>
                <p className="text-xs">Members who hit 2 failed BVN attempts appear here for manual unlock.</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#FAF7F0] text-[#0B3022]/65 font-mono uppercase text-[11px] border-b border-[#0B3022]/10">
                    <th className="px-5 py-3">Member</th>
                    <th className="px-4 py-3">Strikes &amp; Reason</th>
                    <th className="px-4 py-3">Locked At</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B3022]/8">
                  {data.bvnLockedList.map((u) => (
                    <tr key={u.userId} className="hover:bg-[#FAF7F0]/60">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#0B3022]">
                          {u.name}{" "}
                          {u.alias && (
                            <span className="text-[#B58927] font-mono text-xs">{u.alias}</span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#0B3022]/55">{u.email}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-900 font-mono text-[11px] font-bold">
                          <Lock className="w-3 h-3" />
                          {u.failedAttempts}/2 • {u.lastReason.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-mono text-[#0B3022]/65">
                        {u.lockedAt ? new Date(u.lockedAt).toLocaleString("en-NG") : "—"}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openUserInspector(u.userId)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F0] border border-[#0B3022]/15 text-xs font-bold text-[#0B3022] cursor-pointer"
                          >
                            Inspect 360°
                          </button>
                          {canMutate && (
                            <button
                              type="button"
                              disabled={busyKey === `unlock-bvn-${u.userId}`}
                              onClick={() => handleUnlockBvn(u.userId, u.name)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              {busyKey === `unlock-bvn-${u.userId}` ? "Unlocking..." : "Unlock BVN"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Tab 2: Re-Auth Required */}
        {activeTab === "reauth" && (
          <div className="overflow-x-auto">
            {!data?.reauthList.length ? (
              <div className="p-14 text-center text-sm text-[#0B3022]/60 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                <p className="font-bold text-[#0B3022]">No mandates requiring re-authorization.</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#FAF7F0] text-[#0B3022]/65 font-mono uppercase text-[11px] border-b border-[#0B3022]/10">
                    <th className="px-5 py-3">Member</th>
                    <th className="px-4 py-3">Bank</th>
                    <th className="px-4 py-3">Sync Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B3022]/8">
                  {data.reauthList.map((u) => (
                    <tr key={u.userId} className="hover:bg-[#FAF7F0]/60">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#0B3022]">
                          {u.name}{" "}
                          {u.alias && (
                            <span className="text-[#B58927] font-mono text-xs">{u.alias}</span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#0B3022]/55">{u.email}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">{u.bankName}</td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-mono text-[11px] font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          {u.syncStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openUserInspector(u.userId)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F0] border border-[#0B3022]/15 text-xs font-bold text-[#0B3022] cursor-pointer"
                          >
                            Inspect 360°
                          </button>
                          {canMutate && (
                            <button
                              type="button"
                              disabled={busyKey === `reauth-${u.userId}`}
                              onClick={() => handleSendReauthAlert(u.userId, u.name)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B3022] text-[#D4A843] text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              <Bell className="w-3.5 h-3.5" />
                              Send Re-Auth Alert
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Tab 3: Awaiting Authorization */}
        {activeTab === "awaiting" && (
          <div className="overflow-x-auto">
            {!data?.awaitingList.length ? (
              <div className="p-14 text-center text-sm text-[#0B3022]/60">
                No members currently stuck in awaiting mandate authorization.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#FAF7F0] text-[#0B3022]/65 font-mono uppercase text-[11px] border-b border-[#0B3022]/10">
                    <th className="px-5 py-3">Member</th>
                    <th className="px-4 py-3">Bank</th>
                    <th className="px-4 py-3">Updated</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B3022]/8">
                  {data.awaitingList.map((u) => (
                    <tr key={u.userId} className="hover:bg-[#FAF7F0]/60">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#0B3022]">
                          {u.name}{" "}
                          {u.alias && (
                            <span className="text-[#B58927] font-mono text-xs">{u.alias}</span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#0B3022]/55">{u.email}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">{u.bankName}</td>
                      <td className="px-4 py-3.5 text-xs font-mono text-[#0B3022]/65">
                        {u.updatedAt ? new Date(u.updatedAt).toLocaleString("en-NG") : "—"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openUserInspector(u.userId)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F0] border border-[#0B3022]/15 text-xs font-bold text-[#0B3022] cursor-pointer"
                        >
                          Inspect 360°
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Tab 4: Pending / In-Flight */}
        {activeTab === "pending" && (
          <div className="overflow-x-auto">
            {!data?.pendingQueue.length ? (
              <div className="p-14 text-center text-sm text-[#0B3022]/60">
                No pending or in-flight transactions right now.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#FAF7F0] text-[#0B3022]/65 font-mono uppercase text-[11px] border-b border-[#0B3022]/10">
                    <th className="px-5 py-3">Member &amp; Ref</th>
                    <th className="px-4 py-3">Circle</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-5 py-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B3022]/8">
                  {data.pendingQueue.map((row) => (
                    <tr key={row.id} className="hover:bg-[#FAF7F0]/60">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#0B3022]">{row.memberName}</p>
                        <p className="text-[11px] font-mono text-[#0B3022]/55">{row.reference}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#0B3022]">{row.groupName}</p>
                        <p className="text-[11px] text-[#0B3022]/55">Round {row.cycleTurn}</p>
                      </td>
                      <td className="px-4 py-3.5 capitalize text-xs font-semibold">{row.type}</td>
                      <td className="px-4 py-3.5 font-mono font-bold text-amber-800">
                        ₦{row.amount.toLocaleString("en-NG")}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {row.userId && (
                          <button
                            type="button"
                            onClick={() => openUserInspector(row.userId!)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F0] border border-[#0B3022]/15 text-xs font-bold text-[#0B3022] cursor-pointer"
                          >
                            Inspect 360°
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
