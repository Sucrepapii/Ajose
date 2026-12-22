"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { 
  Menu, 
  X, 
  LayoutDashboard, 
  Users, 
  MessageCircle,
  ArrowRightLeft, 
  ShieldCheck, 
  Settings, 
  Home,
  Gift,
  Trash2,
  Sparkles,
  Lock
} from "lucide-react";
import { NotificationBell } from "@/components/NotificationBell";
import { LogoutButton } from "@/components/LogoutButton";

interface MobileDashboardHeaderProps {
  userId: string;
  displayName: string;
  email: string;
  initials: string;
  wrappedYear?: number | null;
  hasSoloPotsAccess?: boolean;
}

export function MobileDashboardHeader({
  userId,
  displayName,
  email,
  initials,
  wrappedYear = null,
  hasSoloPotsAccess = false,
}: MobileDashboardHeaderProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [chatUnread, setChatUnread] = useState(0);
  const pathname = usePathname();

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
    const handleUpdate = () => refreshUnread();
    window.addEventListener("ajose:chat-unread-changed", handleUpdate);
    return () => {
      window.removeEventListener("ajose:chat-unread-changed", handleUpdate);
    };
  }, [refreshUnread, pathname]);

  // Close drawer on route change
  useEffect(() => {
    setIsOpen(prev => (prev ? false : prev));
  }, [pathname]);

  // Prevent background scrolling when mobile menu is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  const navLinks = [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/dashboard/groups", label: "My Groups", icon: Users },
    ...(hasSoloPotsAccess
      ? [{ href: "/dashboard/solo-pots", label: "Solo Pots (Beta)", icon: Lock }]
      : []),
    { href: "/dashboard/chat", label: "Circle Chats", icon: MessageCircle, badge: chatUnread },
    { href: "/dashboard/transactions", label: "Transactions", icon: ArrowRightLeft },
    { href: "/dashboard/referrals", label: "Refer & Earn", icon: Gift },
    { href: "/dashboard/verify", label: "Verify Identity", icon: ShieldCheck },
    { href: "/dashboard/settings", label: "Profile & Bank", icon: Settings },
  ];

  return (
    <>
      <header className="md:hidden min-h-16 pt-[env(safe-area-inset-top)] bg-[#0B3022] border-b border-[#F3EEE3]/10 flex items-center justify-between px-4 sticky top-0 z-40 w-full">
        <Link 
          className="flex items-center gap-2 group hover:opacity-90 transition-opacity py-1" 
          href="/"
          onClick={() => setIsOpen(false)}
        >
          <Image 
            src="/ajose-brand-pot.png" 
            alt="Àjọṣe Logo" 
            width={28} 
            height={28} 
            className="object-contain w-auto h-7 drop-shadow-sm"
          />
          <span className="font-bold text-lg text-[#F3EEE3] font-serif tracking-tight">
            Àjọ<span className="text-[#D4A843]">ṣe</span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/chat"
            className="p-2 rounded-full bg-white text-[#1F2937]/75 hover:text-[#0B3022] border border-gray-200 shadow-sm relative transition-colors"
            aria-label="Open Circle Chats"
            title="Circle Chats"
          >
            <MessageCircle className="h-5 w-5" />
            {chatUnread > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D4A843] text-[#0B3022] text-[10px] font-mono font-extrabold flex items-center justify-center border border-[#0B3022]">
                {chatUnread > 99 ? "99+" : chatUnread}
              </span>
            )}
          </Link>

          <NotificationBell userId={userId} />
          
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="p-2 text-[#F3EEE3]/90 hover:text-[#F3EEE3] rounded-xl bg-[#F3EEE3]/[0.05] border border-[#F3EEE3]/10 hover:bg-[#F3EEE3]/10 transition-colors focus:outline-none focus:ring-2 focus:ring-[#D4A843]/50"
            aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={isOpen}
          >
            {isOpen ? <X className="h-6 w-6 text-[#D4A843]" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 z-50 md:hidden bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setIsOpen(false)}
        >
          <div 
            className="absolute top-0 right-0 w-[82%] max-w-sm h-full bg-[#0B3022] border-l border-[#F3EEE3]/10 shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 z-50 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="h-16 px-5 border-b border-[#F3EEE3]/10 flex items-center justify-between bg-[#0B3022]">
              <div className="flex items-center gap-2.5">
                <Image 
                  src="/ajose-brand-pot.png" 
                  alt="Àjọṣe Logo" 
                  width={24} 
                  height={24} 
                  className="object-contain w-auto h-6"
                />
                <span className="font-bold text-base text-[#F3EEE3] font-serif tracking-tight">
                  Àjọ<span className="text-[#D4A843]">ṣe</span>
                </span>
              </div>
              <button 
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-[#F3EEE3]/70 hover:text-[#F3EEE3] rounded-lg hover:bg-[#F3EEE3]/10 transition-colors"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* User Profile Card */}
            <div className="p-4 border-b border-[#F3EEE3]/10 bg-[#F3EEE3]/[0.04]">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/40 flex items-center justify-center text-[#D4A843] font-bold text-sm font-mono uppercase shrink-0">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#F3EEE3] truncate">{displayName}</p>
                  <p className="text-xs text-[#F3EEE3]/60 truncate">{email}</p>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#D4A843] flex items-center gap-1 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D4A843]"></span>
                    Verified Member
                  </p>
                </div>
              </div>
            </div>

            {/* Navigation Links */}
            <nav className="flex-1 overflow-y-auto p-4 space-y-1.5">
              {wrappedYear && (
                <Link
                  href="/dashboard/wrapped"
                  onClick={() => setIsOpen(false)}
                  className="mb-3 flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#D4A843]/25 to-[#D4A843]/10 border border-[#D4A843]/50 text-[#FAF7F0] text-sm font-extrabold"
                >
                  <span className="flex items-center gap-2.5">
                    <Sparkles className="h-4 w-4 text-[#D4A843]" />
                    <span>{wrappedYear} Àjọṣe Wrapped</span>
                  </span>
                  <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-full bg-[#D4A843] text-[#0B3022] font-black">
                    LIVE
                  </span>
                </Link>
              )}
              <div className="px-3 pb-2 text-[10px] font-mono uppercase tracking-[0.16em] text-[#F3EEE3]/45">
                Dashboard Navigation
              </div>

              {navLinks.map((link) => {
                const isActive = link.href === "/dashboard" 
                  ? pathname === "/dashboard"
                  : pathname.startsWith(link.href);
                const Icon = link.icon;

                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setIsOpen(false)}
                    className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl font-medium text-sm transition-all ${
                      isActive
                        ? "bg-[#D4A843] text-[#0B3022] font-bold shadow-md"
                        : "text-[#F3EEE3]/80 hover:bg-[#F3EEE3]/10 hover:text-[#F3EEE3]"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`h-4 w-4 ${isActive ? "text-[#0B3022]" : "text-[#D4A843]"}`} />
                      <span>{link.label}</span>
                    </span>
                    {Boolean((link as any).badge) && (
                      <span
                        className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-mono font-extrabold ${
                          isActive
                            ? "bg-[#0B3022] text-[#D4A843]"
                            : "bg-[#D4A843] text-[#0B3022]"
                        }`}
                      >
                        {(link as any).badge > 99 ? "99+" : (link as any).badge}
                      </span>
                    )}
                  </Link>
                );
              })}

              <div className="pt-4 border-t border-[#F3EEE3]/10 mt-4">
                <div className="px-3 pb-2 text-[10px] font-mono uppercase tracking-[0.16em] text-[#F3EEE3]/45">
                  External
                </div>
                <Link
                  href="/"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl font-medium text-sm text-[#F3EEE3]/70 hover:bg-[#F3EEE3]/10 hover:text-[#F3EEE3] transition-colors"
                >
                  <Home className="h-4 w-4 text-[#D4A843]" />
                  <span>Return to Homepage</span>
                </Link>
              </div>
            </nav>

            {/* Footer with Delete Account & Logout */}
            <div className="p-4 border-t border-[#F3EEE3]/10 bg-[#0B3022] space-y-1.5">
              <Link
                href="/dashboard/settings#danger-zone"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors w-full"
                title="Account deletion and data privacy (Apple Guideline 5.1.1)"
              >
                <Trash2 className="h-4 w-4 text-rose-400 shrink-0" />
                <span>Delete Account</span>
              </Link>
              <LogoutButton />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
