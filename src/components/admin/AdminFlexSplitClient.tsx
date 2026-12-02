"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Store,
  ShieldCheck,
  Wallet,
  CheckCircle2,
  Ban,
  RefreshCw,
  AlertTriangle,
  FileCheck2,
  ExternalLink,
  SlidersHorizontal,
} from "lucide-react";
import { CATEGORY_META, FlexSplitCategory, formatNaira } from "@/utils/flexsplitShared";

export function AdminFlexSplitClient() {
  const [loading, setLoading] = useState(true);
  const [tablesMissing, setTablesMissing] = useState(false);
  const [vendors, setVendors] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [consents, setConsents] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [tab, setTab] = useState<"vendors" | "plans" | "consents">("vendors");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feeEdits, setFeeEdits] = useState<Record<string, { feePct: string; feePayer: string; tier: string }>>({});

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/flexsplit", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to load FlexSplit admin console.");
        return;
      }
      setTablesMissing(Boolean(data.tablesMissing));
      setVendors(data.vendors || []);
      setPlans(data.plans || []);
      setConsents(data.consents || []);
      setStats(data.stats || null);

      const nextEdits: Record<string, { feePct: string; feePayer: string; tier: string }> = {};
      for (const v of data.vendors || []) {
        nextEdits[v.id] = {
          feePct: String(v.fee_pct ?? 1.5),
          feePayer: v.fee_payer || "customer",
          tier: v.tier || "independent",
        };
      }
      setFeeEdits(nextEdits);
    } catch {
      toast.error("Network error loading admin FlexSplit data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleVendorAction = async (
    vendorId: string,
    action: "approve_vendor" | "suspend_vendor" | "update_vendor_fee"
  ) => {
    setBusyId(vendorId);
    const edit = feeEdits[vendorId];
    try {
      const res = await fetch("/api/admin/flexsplit", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          vendorId,
          feePct: edit ? Number(edit.feePct) : undefined,
          feePayer: edit?.feePayer,
          tier: edit?.tier,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Vendor update failed.");
      } else {
        toast.success(
          action === "approve_vendor"
            ? "Vendor storefront approved!"
            : action === "suspend_vendor"
            ? "Vendor storefront suspended."
            : "Vendor fee & tier updated (0.5% – 2.0%)."
        );
        await loadData();
      }
    } catch {
      toast.error("Network error updating vendor.");
    } finally {
      setBusyId(null);
    }
  };

  const handlePlanAction = async (planId: string, action: "mark_settled" | "mark_refunded") => {
    setBusyId(planId);
    try {
      const res = await fetch("/api/admin/flexsplit", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, planId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Plan status update failed.");
      } else {
        toast.success(action === "mark_settled" ? "Plan marked as settled!" : "Plan marked as refunded.");
        await loadData();
      }
    } catch {
      toast.error("Network error updating plan.");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return <div className="h-64 rounded-2xl bg-white/70 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-mono font-bold uppercase tracking-widest text-[#D4A843]">
            Àjọṣe FlexSplit Operations
          </span>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#0B3022]">
            Vendors, Escrow Plans &amp; Legal Consent Audit
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/flexsplit"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-xs font-bold text-[#0B3022]"
          >
            Marketplace <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B3022] text-[#F3EEE3] px-3.5 py-2.5 text-xs font-bold"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#D4A843]" /> Refresh
          </button>
        </div>
      </div>

      {tablesMissing && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <p>
            FlexSplit database tables are not created yet. Run{" "}
            <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">
              supabase/migrations/20261204_ajose_flexsplit.sql
            </code>{" "}
            in Supabase SQL Editor to activate FlexSplit Ops.
          </p>
        </div>
      )}

      {/* KPI Strip */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-4">
            <p className="text-[11px] font-semibold text-[#0B3022]/60">Pending Vendors</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">{stats.pendingVendors}</p>
          </div>
          <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-4">
            <p className="text-[11px] font-semibold text-[#0B3022]/60">Approved Vendors</p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">{stats.approvedVendors}</p>
          </div>
          <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-4">
            <p className="text-[11px] font-semibold text-[#0B3022]/60">Active Escrow Held</p>
            <p className="text-xl font-extrabold text-[#0B3022] mt-1">
              {formatNaira(stats.totalEscrowHeldNaira)}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-4">
            <p className="text-[11px] font-semibold text-[#0B3022]/60">Ready to Settle</p>
            <p className="text-2xl font-extrabold text-blue-700 mt-1">{stats.readyToSettleCount}</p>
          </div>
          <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-4">
            <p className="text-[11px] font-semibold text-[#0B3022]/60">Legal Consents Signed</p>
            <p className="text-2xl font-extrabold text-[#0B3022] mt-1">{stats.totalConsentsLogged}</p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { key: "vendors", label: `Vendors & Fees (${vendors.length})`, icon: Store },
          { key: "plans", label: `Escrow Plans (${plans.length})`, icon: Wallet },
          { key: "consents", label: `Legal Consent Proof (${consents.length})`, icon: FileCheck2 },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as any)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 min-h-[42px] text-xs font-bold transition ${
                active
                  ? "bg-[#0B3022] text-[#F3EEE3]"
                  : "bg-white text-[#0B3022] border border-[#0B3022]/15 hover:bg-[#FAF7F0]"
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? "text-[#D4A843]" : "text-[#0B3022]/60"}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: VENDORS & 0.5-2% FEE CONTROL */}
      {tab === "vendors" && (
        <div className="space-y-3">
          {vendors.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-8 text-center text-sm text-[#0B3022]/70">
              No registered vendors yet.
            </div>
          ) : (
            vendors.map((v) => {
              const edit = feeEdits[v.id] || {
                feePct: String(v.fee_pct),
                feePayer: v.fee_payer,
                tier: v.tier,
              };
              const isBusy = busyId === v.id;

              return (
                <div
                  key={v.id}
                  className="rounded-2xl bg-white border border-[#0B3022]/12 p-5 space-y-4 shadow-xs"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-base text-[#0B3022]">{v.business_name}</h3>
                        <span
                          className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                            v.status === "approved"
                              ? "bg-emerald-100 text-emerald-800"
                              : v.status === "pending"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {v.status}
                        </span>
                        <span className="text-[11px] bg-[#F3EEE3] px-2.5 py-0.5 rounded-full font-semibold text-[#0B3022]">
                          {CATEGORY_META[v.category as FlexSplitCategory]?.label || v.category}
                        </span>
                      </div>
                      <p className="text-xs text-[#0B3022]/70">
                        Slug: <span className="font-mono">/store/{v.slug}</span> • Contact: {v.contact_email} •{" "}
                        {v.contact_phone}
                      </p>
                      <p className="text-xs text-[#0B3022]/70">
                        Settlement: {v.bank_name || "N/A"} • {v.account_number || "N/A"} ({v.account_name || "N/A"})
                        {v.cac_number ? ` • CAC: ${v.cac_number}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      {v.status !== "approved" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleVendorAction(v.id, "approve_vendor")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 text-white font-bold px-3.5 py-2 text-xs hover:bg-emerald-800 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </button>
                      )}
                      {v.status !== "suspended" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleVendorAction(v.id, "suspend_vendor")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold px-3.5 py-2 text-xs hover:bg-rose-100 disabled:opacity-50"
                        >
                          <Ban className="w-3.5 h-3.5" /> Suspend
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Fee (0.5% - 2.0%), Fee Payer & Tier Controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-[#0B3022]/10 items-end">
                    <div>
                      <label className="block text-[11px] font-bold text-[#0B3022]/70 mb-1">
                        Escrow Fee % (0.5 – 2.0)
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min={0.5}
                        max={2.0}
                        value={edit.feePct}
                        onChange={(e) =>
                          setFeeEdits((prev) => ({
                            ...prev,
                            [v.id]: { ...edit, feePct: e.target.value },
                          }))
                        }
                        className="w-full rounded-xl border border-[#0B3022]/20 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#0B3022]/70 mb-1">Fee Payer</label>
                      <select
                        value={edit.feePayer}
                        onChange={(e) =>
                          setFeeEdits((prev) => ({
                            ...prev,
                            [v.id]: { ...edit, feePayer: e.target.value },
                          }))
                        }
                        className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3 py-2 text-xs"
                      >
                        <option value="customer">Customer Pays</option>
                        <option value="vendor">Vendor Absorbs</option>
                        <option value="split">50/50 Split</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#0B3022]/70 mb-1">Vendor Tier</label>
                      <select
                        value={edit.tier}
                        onChange={(e) =>
                          setFeeEdits((prev) => ({
                            ...prev,
                            [v.id]: { ...edit, tier: e.target.value },
                          }))
                        }
                        className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3 py-2 text-xs"
                      >
                        <option value="independent">Independent Vendor</option>
                        <option value="enterprise">Enterprise Partner (e.g. Ebeano)</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleVendorAction(v.id, "update_vendor_fee")}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B3022] text-[#F3EEE3] font-bold px-3.5 py-2 min-h-[36px] text-xs hover:bg-[#134733] disabled:opacity-50"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#D4A843]" /> Save Fee/Tier
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: ESCROW PLANS & SETTLEMENTS */}
      {tab === "plans" && (
        <div className="rounded-2xl bg-white border border-[#0B3022]/12 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF7F0] text-[#0B3022]/70 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Plan / Code</th>
                  <th className="px-4 py-3">Destination</th>
                  <th className="px-4 py-3">Paid / Target</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ops Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B3022]/10">
                {plans.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#0B3022]/65">
                      No FlexSplit plans recorded yet.
                    </td>
                  </tr>
                ) : (
                  plans.map((p) => (
                    <tr key={p.id} className="hover:bg-[#FAF7F0]/60">
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#0B3022]">{p.title}</p>
                        <p className="font-mono text-[11px] text-[#0B3022]/65">
                          {p.plan_code} • {p.buyer_name} ({p.buyer_email})
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {p.payout_destination === "vendor" ? (
                          <div>
                            <p className="font-semibold text-[#0B3022]">
                              {p.flexsplit_vendors?.business_name || "Vendor"}
                            </p>
                            <p className="text-[11px] text-[#0B3022]/60">
                              {p.flexsplit_vendors?.bank_name} {p.flexsplit_vendors?.account_number}
                            </p>
                          </div>
                        ) : (
                          <span className="inline-block rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            User&apos;s Own Bank
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#0B3022]">
                          {formatNaira(p.amount_paid_naira)} / {formatNaira(p.total_payable_naira)}
                        </p>
                        <p className="text-[11px] text-[#0B3022]/60">Fee: {p.fee_pct}%</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block rounded-full bg-[#F3EEE3] px-2.5 py-0.5 font-bold capitalize">
                          {p.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        {["redeemed", "fully_funded"].includes(p.status) && (
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => handlePlanAction(p.id, "mark_settled")}
                            className="rounded-lg bg-emerald-700 text-white font-bold px-3 py-1.5 text-[11px] hover:bg-emerald-800"
                          >
                            Mark Settled
                          </button>
                        )}
                        {!["settled", "refunded"].includes(p.status) && (
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => handlePlanAction(p.id, "mark_refunded")}
                            className="rounded-lg border border-stone-300 text-stone-700 font-bold px-3 py-1.5 text-[11px] hover:bg-stone-100"
                          >
                            Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: IMMUTABLE LEGAL CONSENT AUDIT LOG */}
      {tab === "consents" && (
        <div className="rounded-2xl bg-white border border-[#0B3022]/12 overflow-hidden">
          <div className="p-4 bg-amber-50 border-b border-amber-200 text-xs text-amber-950 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Immutable Legal Audit Trail:</strong> Every buyer&apos;s Neutral Channel &amp; Due-Diligence Agreement acceptance is logged with UTC timestamp, IP address, version, and SHA-256 hash of the exact agreement text.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF7F0] text-[#0B3022]/70 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Accepted (UTC)</th>
                  <th className="px-4 py-3">Payer Email</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Version &amp; SHA-256</th>
                  <th className="px-4 py-3">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B3022]/10">
                {consents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#0B3022]/65">
                      No FlexSplit legal consents logged yet.
                    </td>
                  </tr>
                ) : (
                  consents.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-mono text-[11px]">
                        {new Date(c.accepted_at).toISOString()}
                      </td>
                      <td className="px-4 py-3 font-semibold">{c.payer_email}</td>
                      <td className="px-4 py-3">
                        <span className="font-mono font-bold">{c.flexsplit_plans?.plan_code || "—"}</span>{" "}
                        <span className="text-[#0B3022]/65">{c.flexsplit_plans?.title || ""}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">
                        <div>{c.agreement_version}</div>
                        <div className="text-[#0B3022]/55 truncate max-w-[160px]" title={c.consent_text_sha256}>
                          {c.consent_text_sha256}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">{c.ip_address || "unknown"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
