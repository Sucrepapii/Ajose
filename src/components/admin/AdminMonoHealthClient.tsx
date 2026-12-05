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
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
  Zap,
} from "lucide-react";
import { useAdminWorkspace } from "@/components/admin/AdminWorkspaceContext";

interface MonoHealthData {
  success: boolean;
  envStatus: {
    paymentsKeySet: boolean;
    lookupKeySet: boolean;
    connectKeySet: boolean;
    webhookSecretSet: boolean;
  };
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

type QueueTab = "failed" | "reauth" | "awaiting" | "pending";

export function AdminMonoHealthClient() {
  const { openUserInspector, refreshBadges, adminRole } = useAdminWorkspace();
  const canMutate = adminRole !== "Support Auditor";

  const [data, setData] = useState<MonoHealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<QueueTab>("failed");
  const [runningGlobalSweep, setRunningGlobalSweep] = useState(false);
  const [lastSweepSummary, setLastSweepSummary] = useState<any | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/mono-health", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load Mono health");
      setData(json);
    } catch (err: any) {
      toast.error(err.message || "Failed to fetch Mono health status.");
    } finally {
      setLoading(false);
    }
  }, []);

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
