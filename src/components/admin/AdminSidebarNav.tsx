"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  ArrowRightLeft,
  ShieldAlert,
  UserCheck,
  Menu,
  X,
  ShieldCheck,
  Activity,
  HeartHandshake,
  PartyPopper,
  MessageSquareWarning,
  FileClock,
  Search,
  BookOpen,
  Lock,
} from "lucide-react";
import { AdminLogoutButton } from "@/components/admin/AdminLogoutButton";
import { useAdminWorkspace } from "@/components/admin/AdminWorkspaceContext";

interface NavItem {
  href: string;
  label: string;
  icon: any;
  exact?: boolean;
  badgeKey?: "activeGroups" | "monoAlerts" | "pendingPayouts" | "openReports";
  badgeTone?: "gold" | "red" | "amber";
  tourClass?: string;
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Overview",
    items: [
      { href: "/admin", label: "Command Center", icon: LayoutDashboard, exact: true, tourClass: "admin-tour-overview" },
    ],
  },
  {
    label: "Money & Circles",
    items: [
      { href: "/admin/groups", label: "Circles Monitor", icon: Users, badgeKey: "activeGroups", badgeTone: "gold" },
      { href: "/admin/mono", label: "Mono & Sweep Health", icon: Activity, badgeKey: "monoAlerts", badgeTone: "red", tourClass: "admin-tour-mono" },
      { href: "/admin/transactions", label: "Transactions & Payouts", icon: ArrowRightLeft, badgeKey: "pendingPayouts", badgeTone: "amber", tourClass: "admin-tour-transactions" },
      { href: "/admin/defaults", label: "Risk & 15% Fines", icon: ShieldAlert },
      { href: "/admin/solo-pots", label: "Solo Pots (Vault)", icon: Lock },
      { href: "/admin/table-funds", label: "Table Funds & Events", icon: PartyPopper, tourClass: "admin-tour-table-funds" },
    ],
  },
  {
    label: "Trust & Community",
    items: [
      { href: "/admin/users", label: "User KYC & @Aliases", icon: UserCheck, tourClass: "admin-tour-users" },
      { href: "/admin/moderation", label: "Chat Moderation", icon: MessageSquareWarning, badgeKey: "openReports", badgeTone: "red" },
      { href: "/admin/blog", label: "Blog & Newsletter", icon: BookOpen },
      { href: "/admin/feedback", label: "Feedback & Support", icon: HeartHandshake },
    ],
  },
  {
    label: "Governance",
    items: [
      { href: "/admin/team", label: "Admin Team & RBAC", icon: ShieldCheck },
      { href: "/admin/audit", label: "Immutable Audit Log", icon: FileClock, tourClass: "admin-tour-audit" },
    ],
  },
];

export function AdminSidebarNav({
  adminEmail,
  adminName,
  adminRole,
}: {
  adminEmail: string;
  adminName: string;
  adminRole?: string;
  isSuperAdmin?: boolean;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { badges, openOmnisearch } = useAdminWorkspace();

  const isEventPartner = adminRole === "Event Partner";

  const visibleGroups = isEventPartner
    ? [
        {
          label: "Partner Event Desk",
          items: [{ href: "/admin/table-funds", label: "Table Funds & Events", icon: PartyPopper, tourClass: "admin-tour-table-funds" }],
        },
      ]
    : NAV_GROUPS;

  const renderBadge = (item: NavItem) => {
    if (!item.badgeKey) return null;
    const val = badges[item.badgeKey] || 0;
    if (val <= 0) return null;
    const toneCls =
      item.badgeTone === "red"
        ? "bg-rose-500/20 text-rose-200 border border-rose-400/40"
        : item.badgeTone === "amber"
        ? "bg-amber-500/20 text-amber-200 border border-amber-400/40"
        : "bg-[#D4A843] text-[#0B3022]";

    return (
      <span className={`ml-auto text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-full shrink-0 ${toneCls}`}>
        {val > 99 ? "99+" : val}
      </span>
    );
  };

  const renderNavLinks = () => (
    <div className="space-y-4">
      {visibleGroups.map((group) => (
        <div key={group.label} className="space-y-1">
          <div className="px-3 pb-1 text-[10px] font-mono uppercase tracking-[0.15em] text-[#D4A843]/80 font-bold">
            {group.label}
          </div>
          {group.items.map((item) => {
            const isActive = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                onClick={() => setMobileOpen(false)}
                className={`${item.tourClass || ""} flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] transition-all duration-150 ${
                  isActive
                    ? "bg-[#D4A843]/16 text-[#F3EEE3] border border-[#D4A843]/40 font-bold shadow-xs"
                    : "text-[#F3EEE3]/75 hover:text-[#F3EEE3] hover:bg-[#F3EEE3]/[0.07] font-medium border border-transparent"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-[#D4A843]" : "text-[#F3EEE3]/55"}`} />
                <span className="truncate">{item.label}</span>
                {renderBadge(item)}
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <>
      {/* Mobile Top Header */}
      <header className="lg:hidden min-h-16 pt-[env(safe-area-inset-top)] bg-[#0B3022] border-b border-[#F3EEE3]/10 px-4 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-2.5">
          <Image
            src="/ajose-brand-pot.png"
            alt="Àjọṣe Logo"
            width={26}
            height={26}
            className="object-contain w-auto h-6"
          />
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#F3EEE3] font-serif tracking-tight text-base">
              Àjọ<span className="text-[#D4A843]">ṣe</span>
            </span>
            <span className="text-[10px] font-mono uppercase bg-[#D4A843]/20 text-[#D4A843] px-2 py-0.5 rounded border border-[#D4A843]/40 font-bold">
              OPS v2
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isEventPartner && (
            <button
              type="button"
              onClick={openOmnisearch}
              className="p-2 text-[#F3EEE3]/80 hover:text-[#F3EEE3] rounded-xl bg-[#F3EEE3]/10 border border-[#F3EEE3]/15"
              aria-label="Global admin search"
            >
              <Search className="h-4 w-4 text-[#D4A843]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2 text-[#F3EEE3]/80 hover:text-[#F3EEE3] rounded-xl bg-[#F3EEE3]/10 border border-[#F3EEE3]/15"
            aria-label="Toggle admin menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/70 backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="absolute top-0 right-0 w-[84%] max-w-xs h-full bg-[#0B3022] border-l border-[#F3EEE3]/15 p-5 flex flex-col justify-between overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col min-h-0 flex-1">
              <div className="flex items-center justify-between pb-4 border-b border-[#F3EEE3]/10 mb-4 shrink-0">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#D4A843]" />
                  <span className="font-bold text-[#F3EEE3] text-sm">Àjọṣe Ops v2</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="p-1 text-[#F3EEE3]/60 hover:text-[#F3EEE3]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="overflow-y-auto flex-1 pr-1">{renderNavLinks()}</div>
            </div>

            <div className="pt-4 border-t border-[#F3EEE3]/10 shrink-0">
              <AdminLogoutButton />
            </div>
          </div>
        </div>
      )}

      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex w-[272px] bg-gradient-to-b from-[#09271C] to-[#0B3022] border-r border-[#D4A843]/15 flex-col justify-between p-4 shrink-0 h-screen max-h-screen overflow-hidden sticky top-0 select-none">
        <div className="flex flex-col min-h-0 flex-1 gap-4">
          {/* Logo & Ops v2 Badge */}
          <div className="flex items-center gap-3 px-2 py-1.5 border-b border-[#F3EEE3]/10 pb-4 shrink-0">
            <Image
              src="/ajose-brand-pot.png"
              alt="Àjọṣe Logo"
              width={30}
              height={30}
              className="object-contain w-auto h-7 drop-shadow-md"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-xl text-[#F3EEE3] font-serif tracking-tight">
                  Àjọ<span className="text-[#D4A843]">ṣe</span>
                </span>
                <span className="text-[10px] font-mono uppercase bg-[#D4A843]/20 text-[#D4A843] px-2 py-0.5 rounded border border-[#D4A843]/40 font-bold">
                  OPS v2
                </span>
              </div>
              <p className="text-[11px] text-[#F3EEE3]/60 font-mono">
                {isEventPartner ? "NBC / Event Partner Desk" : "Fintech Control Plane"}
              </p>
            </div>
          </div>

          {/* Scrollable Grouped Nav */}
          <div className="overflow-y-auto flex-1 pr-1 no-scrollbar">{renderNavLinks()}</div>
        </div>

        {/* Admin User Card & Logout */}
        <div className="space-y-3 pt-3 border-t border-[#F3EEE3]/10 shrink-0">
          <div className="flex items-center gap-2.5 px-1.5">
            <div className="w-9 h-9 rounded-xl bg-[#D4A843]/20 border border-[#D4A843]/40 flex items-center justify-center text-[#D4A843] font-bold text-sm uppercase shrink-0">
              {adminName.charAt(0) || "A"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#F3EEE3] truncate">{adminName}</p>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-[#D4A843] font-mono font-bold uppercase truncate">
                  {adminRole || "Admin"}
                </span>
                <span className="text-[#F3EEE3]/30 text-xs">•</span>
                <p className="text-[11px] text-[#F3EEE3]/65 truncate">{adminEmail}</p>
              </div>
            </div>
          </div>
          <AdminLogoutButton />
        </div>
      </aside>
    </>
  );
}
