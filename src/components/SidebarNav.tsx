"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { 
  LayoutDashboard, 
  Users, 
  MessageCircle,
  ArrowRightLeft, 
  Settings,
  ShieldCheck,
  HelpCircle,
  MessageSquare,
  Gift,
  Sparkles,
  Lock
} from "lucide-react";

export function SidebarNav({
  wrappedYear = null,
  hasSoloPotsAccess = false,
}: {
  wrappedYear?: number | null;
  hasSoloPotsAccess?: boolean;
}) {
  const pathname = usePathname();
  const [chatUnread, setChatUnread] = useState(0);

  const refreshUnread = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/unread");
      if (!res.ok) return;
      const data = await res.json();
      setChatUnread(Number(data?.totalUnread || 0));
    } catch (_) {}
  }, []);

  useEffect(() => {
    refreshUnread();

    const handleUnreadUpdate = () => refreshUnread();
    window.addEventListener("ajose:chat-unread-changed", handleUnreadUpdate);
    return () => {
      window.removeEventListener("ajose:chat-unread-changed", handleUnreadUpdate);
    };
  }, [refreshUnread, pathname]);

  const links = [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/dashboard/groups", label: "My Groups", icon: Users, tourClass: "tour-desktop-create-group" },
    ...(hasSoloPotsAccess
      ? [{ href: "/dashboard/solo-pots", label: "Solo Pots", icon: Lock, pill: "BETA" }]
      : []),
    { href: "/dashboard/chat", label: "Circle Chats", icon: MessageCircle, badge: chatUnread },
    { href: "/dashboard/transactions", label: "Transactions", icon: ArrowRightLeft, tourClass: "tour-desktop-transactions" },
    { href: "/dashboard/referrals", label: "Refer & Earn", icon: Gift },
    { href: "/dashboard/verify", label: "Verify Identity", icon: ShieldCheck, tourClass: "tour-desktop-verify" },
    { href: "/dashboard/settings", label: "Profile & Bank", icon: Settings, tourClass: "tour-desktop-link-bank" },
    { href: "/dashboard/support", label: "Help & Support", icon: HelpCircle },
    { href: "/dashboard/feedback", label: "Feedback", icon: MessageSquare },
  ];

  return (
    <nav className="flex-1 py-6 px-4 space-y-1.5 overflow-y-auto">
      {wrappedYear && (
        <Link
          href="/dashboard/wrapped"
          className="mb-3 flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#D4A843]/25 to-[#D4A843]/10 border border-[#D4A843]/50 text-[#FAF7F0] hover:border-[#D4A843] transition-all text-sm font-extrabold shadow-xs"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="h-4 w-4 text-[#D4A843] shrink-0" />
            <span className="truncate">{wrappedYear} Àjọṣe Wrapped</span>
          </span>
          <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-full bg-[#D4A843] text-[#0B3022] font-black shrink-0">
            LIVE
          </span>
        </Link>
      )}
      {links.map((link) => {
        const isActive = link.href === "/dashboard" 
          ? pathname === "/dashboard"
          : pathname.startsWith(link.href);
          
        const Icon = link.icon;
        const badgeCount = link.badge || 0;

        return (
          <Link 
            key={link.href} 
            href={link.href} 
            className={`${link.tourClass || ""} flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-sm transition-colors ${
              isActive 
                ? "bg-[#D4A843] text-[#0B3022] font-bold shadow-sm" 
                : "text-[#F3EEE3]/65 hover:bg-[#F3EEE3]/[0.06] hover:text-[#F3EEE3] font-medium"
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-[#0B3022]" : "text-[#D4A843]"}`} />
              <span className="truncate">{link.label}</span>
            </span>
            {"pill" in link && link.pill && (
              <span
                className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-full font-black shrink-0 ${
                  isActive
                    ? "bg-[#0B3022] text-[#D4A843]"
                    : "bg-[#D4A843]/20 text-[#D4A843] border border-[#D4A843]/40"
                }`}
              >
                {link.pill}
              </span>
            )}
            {badgeCount > 0 && (
              <span
                className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-mono font-extrabold shrink-0 ${
                  isActive
                    ? "bg-[#0B3022] text-[#D4A843]"
                    : "bg-[#D4A843] text-[#0B3022]"
                }`}
              >
                {badgeCount > 99 ? "99+" : badgeCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
