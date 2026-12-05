"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { toast } from "sonner";
import {
  Database,
  Download,
  ExternalLink,
  RefreshCw,
  ScrollText,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useAdminWorkspace } from "@/components/admin/AdminWorkspaceContext";

interface AuditLogRow {
  id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string | null;
  target_label: string | null;
  reason?: string | null;
  metadata: Record<string, any> | null;
  created_at: string;
}

const TARGET_FILTERS = [
  { id: "all", label: "All Events" },
  { id: "user", label: "Users" },
  { id: "group", label: "Circles" },
  { id: "transaction", label: "Transactions" },
  { id: "sweep", label: "Sweeps" },
  { id: "moderation", label: "Moderation" },
  { id: "system", label: "System" },
] as const;

export function AdminAuditLogClient() {
  const { openUserInspector } = useAdminWorkspace();
  const [targetType, setTargetType] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [tablesMissing, setTablesMissing] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async (selectedType: string) => {
    setLoading(true);
    try {
      const qs = selectedType === "all" ? "" : `?targetType=${encodeURIComponent(selectedType)}`;
      const res = await fetch(`/api/admin/audit${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load audit logs.");
      setTablesMissing(Boolean(json.tablesMissing));
      setLogs(json.logs || []);
    } catch (err: any) {
      toast.error(err.message || "Unable to fetch audit log.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs(targetType);
  }, [targetType, loadLogs]);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        (l.actor_email || "").toLowerCase().includes(q) ||
        (l.actor_role || "").toLowerCase().includes(q) ||
        (l.action || "").toLowerCase().includes(q) ||
        (l.target_label || "").toLowerCase().includes(q) ||
        (l.target_id || "").toLowerCase().includes(q)
    );
  }, [logs, query]);

  const handleExportCsv = () => {
    if (!filteredLogs.length) {
      toast.info("No audit entries to export.");
      return;
    }
    const headers = [
      "Timestamp",
      "Actor Email",
      "Actor Role",
      "Action",
      "Target Type",
      "Target ID",
      "Target Label",
      "Metadata",
    ];
    const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [
      headers.map(escape).join(","),
      ...filteredLogs.map((l) =>
        [
          l.created_at,
          l.actor_email,
          l.actor_role,
          l.action,
          l.target_type,
          l.target_id || "",
          l.target_label || "",
          JSON.stringify(l.metadata || {}),
        ]
          .map(escape)
          .join(",")
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ajose-admin-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredLogs.length} audit log records.`);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 font-sans text-[#0B3022]">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#0B3022]/10">
        <div>
          <span className="text-[11px] font-mono font-extrabold text-[#D4A843] uppercase tracking-[0.18em]">
            Governance &amp; Compliance
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B3022] tracking-tight mt-1">
            Immutable Admin Audit Log
          </h1>
          <p className="text-xs sm:text-sm text-[#0B3022]/70 mt-1">
            Every sensitive staff action — fee overrides, suspensions, lockout clears, and re-auth alerts — recorded permanently.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadLogs(targetType)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#0B3022]/15 text-xs font-bold text-[#0B3022] hover:border-[#0B3022]/40 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B3022] hover:bg-[#134733] text-[#FAF7F0] text-xs font-bold transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#D4A843]" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Graceful Migration Setup Banner */}
      {tablesMissing && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 flex items-start gap-3.5">
          <Database className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
          <div className="space-y-1.5 text-xs sm:text-sm text-amber-950">
            <p className="font-extrabold">Audit table not migrated yet in Supabase</p>
            <p className="text-amber-900/85 leading-relaxed">
              Run{" "}
              <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-xs font-bold">
                supabase/migrations/20261206_admin_audit_logs.sql
              </code>{" "}
              in your Supabase SQL Editor to activate persistent compliance logging. All other Ops v2 features continue working normally.
            </p>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#0B3022]/10 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {TARGET_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTargetType(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                targetType === f.id
                  ? "bg-[#0B3022] text-[#D4A843]"
                  : "bg-[#FAF7F0] text-[#0B3022]/70 hover:text-[#0B3022]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#0B3022]/45 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search actor, action, target..."
            className="w-full lg:w-64 pl-8 pr-3 py-1.5 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/15 text-base sm:text-xs text-[#0B3022] placeholder:text-[#0B3022]/45 focus:outline-none focus:border-[#0B3022]/45"
          />
        </div>
      </div>

      {/* Audit Table */}
      <div className="bg-white rounded-2xl border border-[#0B3022]/10 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-14 text-center text-xs font-mono text-[#0B3022]/60">
            Loading immutable audit ledger...
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-14 text-center space-y-2">
            <ScrollText className="w-8 h-8 text-[#0B3022]/30 mx-auto" />
            <p className="text-sm font-bold text-[#0B3022]">No audit events recorded yet</p>
            <p className="text-xs text-[#0B3022]/60">
              Actions triggered from the 360° User Inspector or Mono Control Plane will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#FAF7F0] text-[#0B3022]/65 font-mono uppercase text-[11px] border-b border-[#0B3022]/10">
                  <th className="px-5 py-3.5">Timestamp</th>
                  <th className="px-4 py-3.5">Actor</th>
                  <th className="px-4 py-3.5">Action</th>
                  <th className="px-4 py-3.5">Target</th>
                  <th className="px-5 py-3.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B3022]/8">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF7F0]/60 align-top">
                    <td className="px-5 py-3.5 font-mono text-[11px] text-[#0B3022]/65 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString("en-NG")}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-[#0B3022] text-xs">{log.actor_email}</p>
                      <span className="inline-flex items-center gap-1 mt-0.5 text-[10px] font-mono font-bold uppercase text-[#B58927]">
                        <ShieldCheck className="w-3 h-3" />
                        {log.actor_role}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#0B3022]/8 border border-[#0B3022]/15 font-mono text-[11px] font-bold text-[#0B3022]">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-[10px] font-mono uppercase font-bold text-[#0B3022]/55 block">
                        {log.target_type}
                      </span>
                      {log.target_type === "user" && log.target_id ? (
                        <button
                          type="button"
                          onClick={() => openUserInspector(log.target_id!)}
                          className="inline-flex items-center gap-1 font-bold text-emerald-800 hover:text-[#D4A843] text-xs mt-0.5 cursor-pointer"
                        >
                          {log.target_label || log.target_id.slice(0, 8)}
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      ) : (
                        <span className="font-semibold text-xs text-[#0B3022]">
                          {log.target_label || log.target_id || "—"}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#0B3022]/80 max-w-xs space-y-1">
                      {log.reason && <p className="font-medium">{log.reason}</p>}
                      {log.metadata && Object.keys(log.metadata).length > 0 ? (
                        <p className="font-mono text-[11px] text-[#0B3022]/60 break-all">
                          {JSON.stringify(log.metadata)}
                        </p>
                      ) : !log.reason ? (
                        <span>—</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
