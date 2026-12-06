"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  Flag,
  Landmark,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { useAdminWorkspace } from "@/components/admin/AdminWorkspaceContext";

type DateRangeKey = "today" | "7d" | "30d" | "all";

interface OverviewResponse {
  success: boolean;
  range: string;
  generatedAt: string;
  kpis: {
    actualCashCollected: number;
    activeEscrowPending: number;
    totalDisbursed: number;
    realizedNetRevenue: number;
    realizedFeeEstimate: number;
    realizedPenalties: number;
    sweepSuccessRate: number;
    successfulDebitsCount: number;
    failedDebitsCount: number;
    totalUsers: number;
    activeGroupsCount: number;
    pendingGroupsCount: number;
    completedGroupsCount: number;
    totalGroupsCount: number;
    approvedMandates: number;
  };
  actionInbox: {
    pendingPayoutsCount: number;
    failedDebitsCount: number;
    reauthRequiredCount: number;
    staleAwaitingMandates: number;
    openModerationReports: number;
    pendingKycCount: number;
    pendingContribsCount: number;
  };
  cashflowSeries: Array<{
    key: string;
    label: string;
    collections: number;
    payouts: number;
  }>;
  liveFeed: Array<{
    id: string;
    userId: string | null;
    event: string;
    detail: string;
    bank: string;
    status: string;
    createdAt: string;
  }>;
  ledger: Array<{
    id: string;
    reference: string;
    userId: string | null;
    memberName: string;
    memberAlias: string | null;
    memberEmail: string | null;
    bankName: string;
    groupId: string | null;
    groupName: string;
    cycleTurn: number;
    type: string;
    amount: number;
    status: string;
    createdAt: string;
  }>;
}

function formatNaira(amount: number) {
  return `₦${Math.round(amount || 0).toLocaleString("en-NG")}`;
}

function formatCompactNaira(amount: number) {
  if (amount >= 1_000_000_000) return `₦${(amount / 1_000_000_000).toFixed(2)}B`;
  if (amount >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(2)}M`;
  if (amount >= 1_000) return `₦${(amount / 1_000).toFixed(1)}k`;
  return `₦${Math.round(amount)}`;
}

function relativeTime(iso?: string) {
  if (!iso) return "Just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function buildSparklinePoints(values: number[], width = 120, height = 34) {
  if (!values.length) return "";
  const max = Math.max(...values, 1);
  const step = values.length > 1 ? width / (values.length - 1) : width;
  return values
    .map((v, idx) => {
      const x = Number((idx * step).toFixed(1));
      const y = Number((height - (v / max) * (height - 6) - 3).toFixed(1));
      return `${x},${y}`;
    })
    .join(" ");
}

export function AdminCommandCenterV2() {
  const { openUserInspector, refreshBadges, isSuperAdmin } = useAdminWorkspace();
  const [range, setRange] = useState<DateRangeKey>("30d");
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ledger filters
  const [statusFilter, setStatusFilter] = useState<"all" | "successful" | "pending" | "failed">("all");
  const [ledgerQuery, setLedgerQuery] = useState("");
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  const loadOverview = useCallback(
    async (selectedRange: DateRangeKey, silent = false) => {
      if (!silent) setLoading(true);
      setRefreshing(true);
      setError(null);
      try {
        const res = await fetch(`/api/admin/overview?range=${selectedRange}`, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load overview");
        setData(json);
      } catch (err: any) {
        setError(err.message || "Unable to sync command center.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    loadOverview(range);
  }, [range, loadOverview]);

  const filteredLedger = useMemo(() => {
    if (!data?.ledger) return [];
    const q = ledgerQuery.trim().toLowerCase();
    return data.ledger.filter((row) => {
      if (statusFilter !== "all") {
        const normalized = row.status === "completed" ? "successful" : row.status;
        if (normalized !== statusFilter) return false;
      }
      if (!q) return true;
      return (
        row.memberName.toLowerCase().includes(q) ||
        (row.memberAlias || "").toLowerCase().includes(q) ||
        row.groupName.toLowerCase().includes(q) ||
        row.reference.toLowerCase().includes(q) ||
        row.bankName.toLowerCase().includes(q) ||
        row.type.toLowerCase().includes(q)
      );
    });
  }, [data, statusFilter, ledgerQuery]);

  const handleExportCsv = () => {
    if (!filteredLedger.length) {
      toast.info("No transactions to export for the current filter.");
      return;
    }
    const headers = [
      "Reference",
      "Member Name",
      "Alias",
      "Email",
      "Bank",
      "Circle",
      "Round",
      "Type",
      "Amount (NGN)",
      "Status",
      "Timestamp",
    ];
    const escape = (val: unknown) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const csvRows = [
      headers.map(escape).join(","),
      ...filteredLedger.map((r) =>
        [
          r.reference,
          r.memberName,
          r.memberAlias || "",
          r.memberEmail || "",
          r.bankName,
          r.groupName,
          r.cycleTurn,
          r.type,
          r.amount,
          r.status,
          r.createdAt,
        ]
          .map(escape)
          .join(",")
      ),
    ];
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ajose-ops-ledger-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredLedger.length} verified ledger rows to CSV.`);
  };

  const cashflowSeries = data?.cashflowSeries || [];
  const maxBarValue = Math.max(
    1,
    ...cashflowSeries.flatMap((d) => [d.collections, d.payouts])
  );
  const collectionSpark = buildSparklinePoints(cashflowSeries.map((d) => d.collections));
  const payoutSpark = buildSparklinePoints(cashflowSeries.map((d) => d.payouts));

  const actionItems = data
    ? [
        {
          label: "Pending Payouts",
          count: data.actionInbox.pendingPayoutsCount,
          sub: `${data.actionInbox.pendingContribsCount} in-flight debits`,
          href: "/admin/transactions",
          tone: data.actionInbox.pendingPayoutsCount > 0 ? "amber" : "neutral",
          icon: Clock,
        },
        {
          label: "Failed Mono Debits",
          count: data.actionInbox.failedDebitsCount,
          sub: "Retry or trigger recovery",
          href: "/admin/mono",
          tone: data.actionInbox.failedDebitsCount > 0 ? "red" : "neutral",
          icon: AlertTriangle,
        },
        {
          label: "Re-Auth Mandates",
          count: data.actionInbox.reauthRequiredCount + data.actionInbox.staleAwaitingMandates,
          sub: `${data.actionInbox.reauthRequiredCount} expired • ${data.actionInbox.staleAwaitingMandates} stale`,
          href: "/admin/mono",
          tone:
            data.actionInbox.reauthRequiredCount + data.actionInbox.staleAwaitingMandates > 0
              ? "amber"
              : "neutral",
          icon: Zap,
        },
        {
          label: "Open Chat Reports",
          count: data.actionInbox.openModerationReports,
          sub: `${data.actionInbox.pendingKycCount} unverified KYC profiles`,
          href: "/admin/moderation",
          tone: data.actionInbox.openModerationReports > 0 ? "red" : "neutral",
          icon: Flag,
        },
      ]
    : [];

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-300 font-sans text-[#0B3022]">
      {/* Page Header + Range Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#0B3022]/10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-mono font-extrabold text-[#D4A843] uppercase tracking-[0.18em]">
              Àjọṣe Ops v2 • Command Center
            </span>
            {data?.generatedAt && (
              <>
                <span className="text-[#0B3022]/30">•</span>
                <span className="text-[11px] font-mono text-[#0B3022]/55">
                  Synced {relativeTime(data.generatedAt)}
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B3022] tracking-tight">
            Platform Financial &amp; Risk Control
          </h1>
          <p className="text-xs sm:text-sm text-[#0B3022]/70 mt-1">
            Real cleared Naira cashflows, Mono Direct Debit telemetry, and click-to-inspect 360° member controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#0B3022]/15 shadow-xs">
            {(
              [
                { id: "today", label: "Today" },
                { id: "7d", label: "7D" },
                { id: "30d", label: "30D" },
                { id: "all", label: "All Time" },
              ] as Array<{ id: DateRangeKey; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  range === opt.id
                    ? "bg-[#0B3022] text-[#D4A843] shadow-xs"
                    : "text-[#0B3022]/70 hover:text-[#0B3022] hover:bg-[#FAF7F0]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => {
              loadOverview(range, true);
              refreshBadges();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#0B3022]/15 hover:border-[#0B3022]/40 text-xs font-bold text-[#0B3022] transition disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadOverview(range)}
            className="px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Priority Action Inbox Strip */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-mono font-extrabold uppercase tracking-[0.16em] text-[#0B3022]/65">
            Priority Action Inbox
          </h2>
          <Link
            href="/admin/mono"
            prefetch={false}
            className="text-xs font-bold text-[#0B3022] hover:text-[#D4A843] inline-flex items-center gap-1 transition"
          >
            Open Mono Control Plane <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {loading && !data
            ? Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-22 rounded-2xl bg-white border border-[#0B3022]/10 animate-pulse"
                />
              ))
            : actionItems.map((item) => {
                const Icon = item.icon;
                const badgeTone =
                  item.tone === "red"
                    ? "bg-red-50 border-red-200/80 text-red-800 hover:border-red-300"
                    : item.tone === "amber"
                    ? "bg-amber-50/80 border-amber-200 text-amber-900 hover:border-amber-300"
                    : "bg-white border-[#0B3022]/10 text-[#0B3022] hover:border-[#0B3022]/30";
                const iconTone =
                  item.tone === "red"
                    ? "bg-red-100 text-red-700"
                    : item.tone === "amber"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-[#FAF7F0] text-emerald-800";

                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    prefetch={false}
                    className={`rounded-2xl border p-4 flex items-center justify-between gap-3 transition shadow-xs ${badgeTone}`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wider opacity-80 truncate">
                        {item.label}
                      </p>
                      <p className="text-2xl font-black tracking-tight mt-0.5 leading-none">
                        {item.count.toLocaleString()}
                      </p>
                      <p className="text-[11px] opacity-75 mt-1.5 truncate">{item.sub}</p>
                    </div>
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconTone}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                  </Link>
                );
              })}
        </div>
      </section>

      {/* Real Financial KPI Strip (Matching Approved Ops v2 Visual Mockup) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Hero KPI 1: Actual Cash Collected */}
        <div className="rounded-2xl bg-[#0B3022] text-[#FAF7F0] p-5 border border-[#0B3022] shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#D4A843]">
                Actual Cash Collected
              </p>
              <p className="text-2xl sm:text-3xl font-black tracking-tight mt-1.5 text-white">
                {data ? formatNaira(data.kpis.actualCashCollected) : "—"}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-[#D4A843]/15 border border-[#D4A843]/30 flex items-center justify-center text-[#D4A843] shrink-0">
              <TrendingUp className="w-4.5 h-4.5" />
            </div>
          </div>

          <div className="mt-4 flex items-end justify-between gap-3">
            <div className="text-[11px] text-[#FAF7F0]/75 leading-snug">
              <span className="font-bold text-emerald-300">
                {data?.kpis.successfulDebitsCount ?? 0}
              </span>{" "}
              settled debits •{" "}
              <span className="font-semibold text-[#D4A843]">
                {data ? formatCompactNaira(data.kpis.totalDisbursed) : "₦0"}
              </span>{" "}
              disbursed
            </div>
            {collectionSpark && (
              <svg viewBox="0 0 120 34" className="w-24 h-8 shrink-0 overflow-visible">
                <polyline
                  fill="none"
                  stroke="#D4A843"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={collectionSpark}
                />
              </svg>
            )}
          </div>
        </div>

        {/* KPI 2: Active Escrow / Clearing */}
        <div className="rounded-2xl bg-white p-5 border border-[#0B3022]/10 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0B3022]/60">
                Active Escrow / Clearing
              </p>
              <p className="text-2xl sm:text-3xl font-black tracking-tight mt-1.5 text-[#0B3022]">
                {data ? formatNaira(data.kpis.activeEscrowPending) : "—"}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/10 flex items-center justify-center text-[#0B3022] shrink-0">
              <Landmark className="w-4.5 h-4.5" />
            </div>
          </div>

          <div className="mt-4 flex items-end justify-between gap-2">
            <div className="text-[11px] text-[#0B3022]/65">
              <strong className="text-emerald-800">{data?.kpis.activeGroupsCount ?? 0}</strong> active
              circles •{" "}
              <strong className="text-amber-700">{data?.kpis.pendingGroupsCount ?? 0}</strong>{" "}
              filling
            </div>
            {payoutSpark && (
              <svg viewBox="0 0 120 34" className="w-20 h-7 shrink-0 overflow-visible">
                <polyline
                  fill="none"
                  stroke="#0B3022"
                  strokeOpacity="0.45"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={payoutSpark}
                />
              </svg>
            )}
          </div>
        </div>

        {/* KPI 3: Realized Net Revenue */}
        <div className="rounded-2xl bg-white p-5 border border-[#0B3022]/10 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0B3022]/60">
                Realized Net Revenue
              </p>
              <p className="text-2xl sm:text-3xl font-black tracking-tight mt-1.5 text-[#B58927]">
                {data ? formatNaira(data.kpis.realizedNetRevenue) : "—"}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-[#D4A843]/15 border border-[#D4A843]/30 flex items-center justify-center text-[#B58927] shrink-0">
              <Wallet className="w-4.5 h-4.5" />
            </div>
          </div>

          <div className="mt-4 text-[11px] text-[#0B3022]/70 flex items-center justify-between gap-2">
            <span>
              Fees: <strong>{data ? formatCompactNaira(data.kpis.realizedFeeEstimate) : "₦0"}</strong>
            </span>
            <span className="text-[#0B3022]/30">•</span>
            <span>
              Fines: <strong>{data ? formatCompactNaira(data.kpis.realizedPenalties) : "₦0"}</strong>
            </span>
          </div>
        </div>

        {/* KPI 4: Mono Sweep Health */}
        <div className="rounded-2xl bg-white p-5 border border-[#0B3022]/10 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0B3022]/60">
                Mono Sweep Health
              </p>
              <p className="text-2xl sm:text-3xl font-black tracking-tight mt-1.5 text-emerald-700">
                {data ? `${data.kpis.sweepSuccessRate}%` : "—"}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <Activity className="w-4.5 h-4.5" />
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 text-[11px] text-[#0B3022]/70">
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
              <UserCheck className="w-3.5 h-3.5" />
              {data?.kpis.approvedMandates ?? 0} mandates
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              {data?.kpis.totalUsers ?? 0} users
            </span>
          </div>
        </div>
      </section>

      {/* Main Analytics Row: 12-Day Cashflow Bar Chart + Live Mono & Activity Feed */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Left 2 Columns: 12-Day Collections vs Payouts SVG Chart */}
        <div className="xl:col-span-2 bg-white rounded-2xl border border-[#0B3022]/10 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#0B3022]/10">
            <div>
              <h3 className="text-base font-extrabold text-[#0B3022]">
                12-Day Daily Cashflow (Collections vs Payouts)
              </h3>
              <p className="text-xs text-[#0B3022]/60 mt-0.5">
                Cleared member direct debits compared against disbursed circle payouts.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 text-[#0B3022]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0B3022]" />
                Collections
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#0B3022]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#D4A843]" />
                Payouts
              </span>
            </div>
          </div>

          <div className="pt-5">
            {cashflowSeries.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-[#0B3022]/55">
                Loading 12-day cashflow telemetry...
              </div>
            ) : (
              <div className="space-y-3">
                {/* Active hover tooltip banner */}
                <div className="min-h-7 flex items-center justify-between text-xs px-3 py-1.5 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/10">
                  {hoveredBarIdx !== null && cashflowSeries[hoveredBarIdx] ? (
                    <>
                      <span className="font-mono font-bold text-[#0B3022]">
                        {cashflowSeries[hoveredBarIdx].label}
                      </span>
                      <div className="flex items-center gap-4 font-mono">
                        <span className="text-emerald-800 font-bold">
                          In: {formatNaira(cashflowSeries[hoveredBarIdx].collections)}
                        </span>
                        <span className="text-[#B58927] font-bold">
                          Out: {formatNaira(cashflowSeries[hoveredBarIdx].payouts)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-[#0B3022]/60">
                        Hover or tap a day to inspect exact settled Naira totals
                      </span>
                      <span className="font-mono font-bold text-[#0B3022]">
                        Peak: {formatCompactNaira(maxBarValue)}
                      </span>
                    </>
                  )}
                </div>

                {/* Responsive SVG Grouped Bar Chart */}
                <div className="w-full overflow-x-auto pb-1">
                  <svg
                    viewBox="0 0 600 205"
                    className="w-full min-w-[460px] h-52 select-none"
                    role="img"
                    aria-label="12-Day Collections vs Payouts Chart"
                  >
                    {/* Horizontal gridlines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                      const y = 165 - ratio * 140;
                      return (
                        <g key={idx}>
                          <line
                            x1="46"
                            y1={y}
                            x2="592"
                            y2={y}
                            stroke="#0B3022"
                            strokeOpacity="0.08"
                            strokeDasharray={idx === 0 ? undefined : "3 3"}
                          />
                          <text
                            x="40"
                            y={y + 3}
                            textAnchor="end"
                            fontSize="9"
                            fill="#0B3022"
                            fillOpacity="0.5"
                            fontFamily="monospace"
                          >
                            {formatCompactNaira(maxBarValue * ratio)}
                          </text>
                        </g>
                      );
                    })}

                    {/* Bars */}
                    {cashflowSeries.map((day, idx) => {
                      const slotWidth = 540 / cashflowSeries.length;
                      const xBase = 52 + idx * slotWidth;
                      const barW = Math.min(14, slotWidth * 0.34);
                      const colH = Math.max(day.collections > 0 ? 4 : 1, (day.collections / maxBarValue) * 140);
                      const payH = Math.max(day.payouts > 0 ? 4 : 1, (day.payouts / maxBarValue) * 140);
                      const isHovered = hoveredBarIdx === idx;

                      return (
                        <g
                          key={day.key}
                          onMouseEnter={() => setHoveredBarIdx(idx)}
                          onMouseLeave={() => setHoveredBarIdx(null)}
                          onClick={() => setHoveredBarIdx(idx)}
                          className="cursor-pointer"
                        >
                          {isHovered && (
                            <rect
                              x={xBase - 2}
                              y={20}
                              width={slotWidth - 2}
                              height={148}
                              rx="6"
                              fill="#0B3022"
                              fillOpacity="0.04"
                            />
                          )}
                          <rect
                            x={xBase + 4}
                            y={165 - colH}
                            width={barW}
                            height={colH}
                            rx="3"
                            fill="#0B3022"
                            fillOpacity={isHovered ? 1 : 0.88}
                          />
                          <rect
                            x={xBase + 6 + barW}
                            y={165 - payH}
                            width={barW}
                            height={payH}
                            rx="3"
                            fill="#D4A843"
                            fillOpacity={isHovered ? 1 : 0.9}
                          />
                          <text
                            x={xBase + slotWidth * 0.42}
                            y={184}
                            textAnchor="middle"
                            fontSize="8.5"
                            fill="#0B3022"
                            fillOpacity={isHovered ? 1 : 0.6}
                            fontWeight={isHovered ? "700" : "500"}
                            fontFamily="monospace"
                          >
                            {day.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Live Mono & Activity Feed */}
        <div className="bg-white rounded-2xl border border-[#0B3022]/10 p-5 sm:p-6 shadow-xs flex flex-col">
          <div className="flex items-center justify-between pb-3.5 border-b border-[#0B3022]/10">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <h3 className="text-base font-extrabold text-[#0B3022]">Live Mono Stream</h3>
            </div>
            <Link
              href="/admin/audit"
              prefetch={false}
              className="text-[11px] font-mono font-bold text-[#0B3022]/65 hover:text-[#0B3022]"
            >
              Audit Trail &rarr;
            </Link>
          </div>

          <div className="divide-y divide-[#0B3022]/8 mt-1 flex-1 overflow-y-auto max-h-72">
            {!data?.liveFeed?.length ? (
              <div className="py-12 text-center text-xs text-[#0B3022]/55">
                No recent Mono or ledger events yet.
              </div>
            ) : (
              data.liveFeed.map((ev) => {
                const isFailed = ev.status === "failed";
                const isPending = ev.status === "pending";
                const dotColor = isFailed
                  ? "bg-red-500"
                  : isPending
                  ? "bg-amber-500"
                  : "bg-emerald-500";

                return (
                  <button
                    key={ev.id}
                    type="button"
                    disabled={!ev.userId}
                    onClick={() => ev.userId && openUserInspector(ev.userId)}
                    className="w-full py-3 flex items-start gap-3 text-left hover:bg-[#FAF7F0] px-2 -mx-2 rounded-xl transition disabled:cursor-default cursor-pointer"
                  >
                    <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotColor}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono font-bold text-[#0B3022] truncate">
                          {ev.event}
                        </span>
                        <span className="text-[10px] font-mono text-[#0B3022]/50 shrink-0">
                          {relativeTime(ev.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#0B3022]/75 truncate mt-0.5">{ev.detail}</p>
                      <p className="text-[10px] font-mono text-[#0B3022]/50 mt-0.5">{ev.bank}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Verified Transaction Ledger (Filterable + 1-Click CSV + Click Row to Open 360° Inspector) */}
      <section className="bg-white rounded-2xl border border-[#0B3022]/10 shadow-xs overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#0B3022]/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#FAF7F0]/70">
          <div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4.5 h-4.5 text-emerald-700" />
              <h3 className="text-base font-extrabold text-[#0B3022]">
                Verified Transaction Ledger
              </h3>
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#0B3022]/10 text-[#0B3022]">
                {filteredLedger.length} rows
              </span>
            </div>
            <p className="text-xs text-[#0B3022]/60 mt-0.5">
              Click any member row to open the 360° User Inspector Drawer with Mono mandates and 1-click ops.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-[#0B3022]/45 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ledgerQuery}
                onChange={(e) => setLedgerQuery(e.target.value)}
                placeholder="Filter member, bank, circle..."
                className="w-full sm:w-72 pl-8 pr-3 py-1.5 rounded-xl bg-white border border-[#0B3022]/15 text-base sm:text-xs text-[#0B3022] placeholder:text-[#0B3022]/45 focus:outline-none focus:border-[#0B3022]/45"
              />
            </div>

            <div className="inline-flex items-center p-0.5 rounded-xl bg-white border border-[#0B3022]/15">
              {(["all", "successful", "pending", "failed"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize transition cursor-pointer ${
                    statusFilter === st
                      ? "bg-[#0B3022] text-[#D4A843]"
                      : "text-[#0B3022]/65 hover:text-[#0B3022]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0B3022] hover:bg-[#134733] text-[#FAF7F0] text-xs font-bold transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#D4A843]" />
              Export CSV
            </button>
          </div>
        </div>

        {filteredLedger.length === 0 ? (
          <div className="p-14 text-center text-sm text-[#0B3022]/55">
            No transactions match the selected date range and filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#FAF7F0] text-[#0B3022]/65 font-mono uppercase tracking-wider border-b border-[#0B3022]/10 text-[11px]">
                  <th className="px-5 py-3.5 font-bold">Member &amp; Reference</th>
                  <th className="px-4 py-3.5 font-bold">Circle &amp; Round</th>
                  <th className="px-4 py-3.5 font-bold">Bank</th>
                  <th className="px-4 py-3.5 font-bold">Type</th>
                  <th className="px-4 py-3.5 font-bold">Amount</th>
                  <th className="px-4 py-3.5 font-bold">Status</th>
                  <th className="px-5 py-3.5 font-bold text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B3022]/8">
                {filteredLedger.map((row) => {
                  const isSuccess = row.status === "successful" || row.status === "completed";
                  const isFailed = row.status === "failed";
                  return (
                    <tr
                      key={row.id}
                      onClick={() => row.userId && openUserInspector(row.userId)}
                      className={`transition-colors ${
                        row.userId ? "hover:bg-[#FAF7F0] cursor-pointer" : ""
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#0B3022] truncate max-w-[280px]">
                            {row.memberName}
                          </span>
                          {row.memberAlias && (
                            <span className="text-[11px] font-mono text-[#B58927] font-semibold">
                              {row.memberAlias}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-[#0B3022]/50 mt-0.5">
                          {row.reference}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#0B3022] truncate max-w-[280px]">
                          {row.groupName}
                        </p>
                        <p className="text-[11px] text-[#0B3022]/55">Round {row.cycleTurn}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#0B3022]/75 font-medium">
                        {row.bankName}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="capitalize font-semibold text-xs text-[#0B3022]/85">
                          {row.type}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono font-extrabold text-[#0B3022]">
                        {formatNaira(row.amount)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold uppercase ${
                            isSuccess
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : isFailed
                              ? "bg-red-50 text-red-700 border border-red-200"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right text-[11px] font-mono text-[#0B3022]/60 whitespace-nowrap">
                        {relativeTime(row.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Super Admin Seasonal Control: Your Àjọṣe Wrapped (Auto-Activates Every December Starting 2027) */}
      {isSuperAdmin && (
        <section className="rounded-2xl bg-gradient-to-r from-[#0B3022] via-[#10412E] to-[#0B3022] border border-[#D4A843]/40 p-5 text-[#FAF7F0] flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#D4A843]/20 border border-[#D4A843]/40 flex items-center justify-center text-[#D4A843] shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  Your Àjọṣe Wrapped — Annual December Experience
                </h3>
                <span className="text-[10px] font-mono uppercase font-extrabold px-2 py-0.5 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/40 text-[#D4A843]">
                  Auto-Live Dec 1, 2027 &amp; Yearly
                </span>
              </div>
              <p className="text-xs text-[#FAF7F0]/75 mt-1">
                Hidden from members outside December 2027+. Super Admins can preview both real account data and the sample Odogwu Saver showcase anytime.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/dashboard/wrapped?preview=1&demo=1"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D4A843] hover:bg-[#e1b955] text-[#0B3022] text-xs font-extrabold transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Preview Sample (Odogwu)
            </Link>
            <Link
              href="/dashboard/wrapped?preview=1"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/20 text-[#FAF7F0] text-xs font-bold transition"
            >
              Preview My Data
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
