"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Sparkles,
  Plus,
  Store,
  ArrowRight,
  Users,
  User,
  Wallet,
  CheckCircle2,
  Clock,
  AlertTriangle,
  QrCode,
} from "lucide-react";
import { CATEGORY_META, FlexSplitCategory, formatNaira } from "@/utils/flexsplitShared";

interface UserFlexSplitPlan {
  id: string;
  plan_code: string;
  initiated_by: "customer" | "vendor";
  payout_destination: "vendor" | "user_account";
  mode: "solo" | "group_split";
  title: string;
  category: FlexSplitCategory;
  target_amount_naira: number;
  fee_pct: number;
  total_payable_naira: number;
  amount_paid_naira: number;
  deadline_at: string;
  grace_deadline_at?: string | null;
  grace_used: boolean;
  status: string;
  voucher_code?: string | null;
  created_at: string;
  flexsplit_vendors?: {
    business_name: string;
    slug: string;
  } | null;
}

export function DashboardFlexSplitClient() {
  const [plans, setPlans] = useState<UserFlexSplitPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [tablesMissing, setTablesMissing] = useState(false);

  useEffect(() => {
    fetch("/api/flexsplit/plans?mine=true")
      .then((r) => r.json())
      .then((data) => {
        setTablesMissing(Boolean(data.tablesMissing));
        setPlans(data.plans || []);
      })
      .catch(() => toast.error("Failed to load your FlexSplit plans."))
      .finally(() => setLoading(false));
  }, []);

  const totalSaved = plans.reduce((s, p) => s + Number(p.amount_paid_naira || 0), 0);
  const activeCount = plans.filter((p) => ["active", "grace_period"].includes(p.status)).length;
  const readyVouchers = plans.filter((p) => p.status === "fully_funded").length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-[#0B3022] text-[#F3EEE3] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/40 px-3 py-1 text-xs font-semibold text-[#D4A843]">
            <Sparkles className="w-3.5 h-3.5" /> Àjọṣe FlexSplit Hub
          </div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold">
            My Installment &amp; Split-Pay Plans
          </h1>
          <p className="text-xs sm:text-sm text-[#F3EEE3]/80 max-w-xl">
            Track your solo installments for gadgets, household appliances, Ebeano grocery vouchers, events, or custom bank goals — and share squad split links.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <Link
            href="/flexsplit"
            className="inline-flex items-center gap-2 rounded-xl bg-[#D4A843] text-[#0B3022] font-bold px-4 py-3 min-h-[44px] text-xs sm:text-sm hover:bg-[#e1b853] transition"
          >
            <Plus className="w-4 h-4" />
            New FlexSplit Plan
          </Link>
          <Link
            href="/dashboard/vendor"
            className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/20 text-[#F3EEE3] font-semibold px-4 py-3 min-h-[44px] text-xs sm:text-sm hover:bg-white/20 transition"
          >
            <Store className="w-4 h-4 text-[#D4A843]" />
            Vendor Portal
          </Link>
        </div>
      </div>

      {tablesMissing && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p>
            FlexSplit database tables aren&apos;t created yet. Run{" "}
            <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">
              supabase/migrations/20261204_ajose_flexsplit.sql
            </code>{" "}
            in Supabase when ready to test.
          </p>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-4">
          <p className="text-xs font-semibold text-[#0B3022]/60">Total Contributed in FlexSplit</p>
          <p className="text-2xl font-extrabold text-[#0B3022] mt-1">{formatNaira(totalSaved)}</p>
        </div>
        <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-4">
          <p className="text-xs font-semibold text-[#0B3022]/60">Active Installment Plans</p>
          <p className="text-2xl font-extrabold text-[#0B3022] mt-1">{activeCount}</p>
        </div>
        <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-4">
          <p className="text-xs font-semibold text-[#0B3022]/60">100% Funded Vouchers Ready</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">{readyVouchers}</p>
        </div>
      </div>

      {/* Plans List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 rounded-2xl bg-white/70 animate-pulse" />
          ))}
        </div>
      ) : plans.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#0B3022]/25 bg-white/80 p-8 sm:p-12 text-center space-y-4">
          <Sparkles className="w-10 h-10 text-[#D4A843] mx-auto" />
          <h2 className="text-lg font-bold text-[#0B3022]">No FlexSplit plans yet</h2>
          <p className="text-xs sm:text-sm text-[#0B3022]/70 max-w-md mx-auto">
            Browse verified gadget, solar, and supermarket voucher vendors — or create a Custom Goal that pays directly to your bank account once 100% funded.
          </p>
          <Link
            href="/flexsplit"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B3022] text-[#F3EEE3] font-bold px-5 py-3 min-h-[44px] text-sm"
          >
            Open FlexSplit Marketplace <ArrowRight className="w-4 h-4 text-[#D4A843]" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {plans.map((p) => {
            const total = Number(p.total_payable_naira || 0);
            const paid = Number(p.amount_paid_naira || 0);
            const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;

            return (
              <Link
                key={p.id}
                href={`/flexsplit/${p.plan_code}`}
                className="group rounded-2xl bg-white border border-[#0B3022]/12 p-5 hover:border-[#0B3022]/40 hover:shadow-md transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-[#0B3022] bg-[#F3EEE3] px-2.5 py-0.5 rounded-full">
                      {p.plan_code}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full capitalize ${
                        p.status === "fully_funded"
                          ? "bg-emerald-100 text-emerald-900"
                          : p.status === "grace_period"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-[#0B3022]/10 text-[#0B3022]"
                      }`}
                    >
                      {p.status.replace("_", " ")}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-bold text-base text-[#0B3022] group-hover:underline">
                      {p.title}
                    </h3>
                    <p className="text-xs text-[#0B3022]/65 mt-0.5 flex flex-wrap items-center gap-2">
                      {p.flexsplit_vendors ? (
                        <span className="inline-flex items-center gap-1">
                          <Store className="w-3 h-3 text-[#D4A843]" />
                          {p.flexsplit_vendors.business_name}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <Wallet className="w-3 h-3" /> Payout to My Bank
                        </span>
                      )}
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        {p.mode === "group_split" ? <Users className="w-3 h-3" /> : <User className="w-3 h-3" />}
                        {p.mode === "group_split" ? "Group Split" : "Solo"}
                      </span>
                      <span>•</span>
                      <span>{CATEGORY_META[p.category]?.shortLabel || p.category}</span>
                    </p>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-[#0B3022]">{formatNaira(paid)}</span>
                      <span className="text-[#0B3022]/65">
                        {pct}% of {formatNaira(total)}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#F3EEE3] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0B3022]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#0B3022]/10 text-xs">
                  <span className="text-[#0B3022]/65 inline-flex items-center gap-1">
                    {p.voucher_code ? (
                      <>
                        <QrCode className="w-3.5 h-3.5 text-emerald-700" />
                        <span className="font-mono font-bold text-emerald-800">{p.voucher_code}</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        Due{" "}
                        {new Date(p.grace_used && p.grace_deadline_at ? p.grace_deadline_at : p.deadline_at).toLocaleDateString("en-NG", {
                          day: "numeric",
                          month: "short",
                        })}
                      </>
                    )}
                  </span>
                  <span className="font-bold text-[#0B3022] inline-flex items-center gap-1">
                    Open Tracker <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
