"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  ArrowRightLeft,
  ChevronRight,
  FileClock,
  PartyPopper,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { triggerAdminEzinneTourReplay } from "@/components/admin/AdminEzinneWalkthrough";
import { useAdminWorkspace } from "@/components/admin/AdminWorkspaceContext";

const ADMIN_DOCK_DISMISSED_KEY = "ajose_admin_ezinne_dock_dismissed";

const ROLE_SUMMARIES: Record<string, string> = {
  "Super Admin":
    "Full control across circles, Mono sweeps, fee overrides, RBAC team roles, and audit governance.",
  "Operations Lead":
    "Manage daily circle operations, Mono debit sweeps, payouts, and member escalations.",
  "Risk & Compliance":
    "Verify KYC/BVN status, monitor 15% default fines, chat reports, and audit trails.",
  "Support Auditor":
    "Read-only visibility across users, circles, transactions, and support tickets (sweeps restricted).",
  "Event Partner":
    "Scoped access to live Owambe & event squad table funds, seat progress, and payment verification.",
};

export interface AdminEzinneDockProps {
  adminRole: string;
  initialDismissed?: boolean;
}

export function AdminEzinneDock({
  adminRole,
  initialDismissed = false,
}: AdminEzinneDockProps) {
  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(initialDismissed);
  const { openOmnisearch } = useAdminWorkspace();

  const isEventPartner = adminRole === "Event Partner";

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (localStorage.getItem(ADMIN_DOCK_DISMISSED_KEY) === "true") {
      setDismissed(true);
    }
  }, []);

  const handleHideDock = () => {
    setExpanded(false);
    setDismissed(true);
    if (typeof window !== "undefined") {
      localStorage.setItem(ADMIN_DOCK_DISMISSED_KEY, "true");
    }
    fetch("/api/user/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminDockDismissed: true }),
    }).catch(() => {});
  };

  if (dismissed) return null;

  const roleSummary =
    ROLE_SUMMARIES[adminRole] ||
    "Staff access to Àjọṣe Ops v2 control plane. Every sensitive action is logged in the Audit Log.";

  const quickPlaybook = isEventPartner
    ? [
        {
          id: "tables",
          label: "Table Funds & Events",
          desc: "Check Silver/Gold squad seats & verified payments",
          href: "/admin/table-funds",
          icon: PartyPopper,
        },
      ]
    : [
        {
          id: "mono",
          label: "Mono & Sweep Health",
          desc: "Check 6 AM / 6 PM WAT sweeps & re-auth alerts",
          href: "/admin/mono",
          icon: Activity,
        },
        {
          id: "txs",
          label: "Transactions & Payouts",
          desc: "48h NIBSS clearing window & pending transfers",
          href: "/admin/transactions",
          icon: ArrowRightLeft,
        },
        {
          id: "users",
          label: "User KYC & @Aliases",
          desc: "Verify BVN, inspect 360° profiles & custom fees",
          href: "/admin/users",
          icon: UserCheck,
        },
        {
          id: "audit",
          label: "Immutable Audit Log",
          desc: "Review permanent record of all admin actions",
          href: "/admin/audit",
          icon: FileClock,
        },
      ];

  return (
    <div className="fixed right-4 bottom-4 lg:right-6 lg:bottom-6 z-40 flex flex-col items-end gap-2.5 pointer-events-none">
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
            className="pointer-events-auto w-[320px] sm:w-[348px] rounded-2xl bg-[#FAF7F0] border border-[#0B3022]/15 shadow-[0_20px_50px_rgba(11,48,34,0.28)] overflow-hidden"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-[#0B3022] to-[#114531] px-4 py-3.5 flex items-center justify-between gap-3 border-b border-[#D4A843]/40">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/guide/ezinne-avatar.webp"
                  alt="Ezinne — Ops Guide"
                  className="w-10 h-10 rounded-full object-cover ring-2 ring-[#D4A843] shrink-0 bg-[#F3EEE3]"
                />
                <div className="min-w-0">
                  <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#D4A843]">
                    Ezinne • Admin Ops Guide
                  </p>
                  <p className="text-sm font-bold text-white truncate">
                    Quick Playbook &amp; Orientation
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Minimize Admin Ops Guide"
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#F3EEE3] transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Role scope banner */}
            <div className="px-3.5 pt-3 pb-1">
              <div className="rounded-xl bg-[#0B3022]/[0.05] border border-[#0B3022]/10 p-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0B3022]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D4A843] shrink-0" />
                  <span>Your Role: {adminRole}</span>
                </div>
                <p className="text-[11px] text-[#0B3022]/70 mt-1 leading-relaxed">
                  {roleSummary}
                </p>
              </div>
            </div>

            {/* Quick shortcuts */}
            <div className="p-3 space-y-1.5">
              {!isEventPartner && (
                <button
                  type="button"
                  onClick={() => {
                    setExpanded(false);
                    openOmnisearch();
                  }}
                  className="w-full flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white border border-[#0B3022]/10 hover:border-[#D4A843] text-left transition-all shadow-xs cursor-pointer"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Search className="w-4 h-4 text-[#D4A843] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0B3022]">
                        Global Omnisearch (Ctrl + K)
                      </p>
                      <p className="text-[11px] text-[#0B3022]/60 truncate">
                        Instant 360° lookup by name, @alias, or NUBAN
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#D4A843] shrink-0" />
                </button>
              )}

              {quickPlaybook.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setExpanded(false)}
                    className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white border border-[#0B3022]/10 hover:border-[#D4A843] text-[#0B3022] shadow-xs transition-all"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-[#0B3022] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{item.label}</p>
                        <p className="text-[11px] text-[#0B3022]/60 truncate">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#D4A843] shrink-0" />
                  </Link>
                );
              })}
            </div>

            {/* Footer actions */}
            <div className="px-3 pb-3 pt-1 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  triggerAdminEzinneTourReplay();
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B3022] text-[#D4A843] hover:bg-[#114531] text-xs font-bold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay Admin 3D Tour</span>
              </button>

              <button
                type="button"
                onClick={handleHideDock}
                className="px-3 py-2 rounded-xl border border-[#0B3022]/15 text-[#0B3022]/70 hover:text-[#0B3022] hover:bg-[#0B3022]/5 text-xs font-semibold transition-colors cursor-pointer"
              >
                Hide
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Minimized Floating Pill */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.96 }}
        onClick={() => setExpanded((v) => !v)}
        aria-label="Open Ezinne Admin Ops Guide"
        className="pointer-events-auto flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#0B3022] to-[#124330] border border-[#D4A843]/70 text-[#F3EEE3] shadow-[0_12px_32px_rgba(11,48,34,0.45)] hover:border-[#D4A843] transition-all cursor-pointer"
      >
        <img
          src="/guide/ezinne-avatar.webp"
          alt="Ezinne"
          className="w-9 h-9 rounded-full object-cover ring-2 ring-[#D4A843] bg-[#F3EEE3] shrink-0"
        />
        <div className="text-left leading-tight">
          <p className="text-xs font-extrabold text-white flex items-center gap-1">
            <span>Ezinne</span>
            <Sparkles className="w-3 h-3 text-[#D4A843]" />
          </p>
          <p className="text-[10px] font-mono text-[#D4A843] font-semibold">
            Ops Guide
          </p>
        </div>
      </motion.button>
    </div>
  );
}
