"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Menu, X, ArrowRight, Home, HelpCircle, Sparkles, Shield, User, Globe, Smartphone, PartyPopper } from "lucide-react";
import { isOwambeExpired } from "@/utils/owambeConfig";


interface MarketingNavClientProps {
  isLoggedIn: boolean;
}

export function MarketingNavClient({ isLoggedIn }: MarketingNavClientProps) {
  const [isOpen, setIsOpen] = useState(false);

  // Close when window resized to desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Prevent background scroll when mobile menu is open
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

  return (
    <>
      {/* Desktop / Landscape Tablet Links (>= 1024px) */}
      <nav className="hidden lg:flex items-center gap-4 xl:gap-7">
        <Link className="text-xs xl:text-sm font-medium hover:text-[#C5A059] transition-colors text-white whitespace-nowrap" href="/#how-it-works">
          How it Works
        </Link>
        <Link className="text-xs xl:text-sm font-medium hover:text-[#C5A059] transition-colors text-white whitespace-nowrap" href="/#features">
          Features
        </Link>
        <Link className="text-xs xl:text-sm font-medium hover:text-[#D4A843] transition-colors text-[#F3EEE3] flex items-center gap-1.5 whitespace-nowrap" href="/#mobile-app">
          <span>Mobile App</span>
        </Link>
        <Link className="text-xs xl:text-sm font-medium hover:text-[#D4A843] transition-colors text-[#F3EEE3] whitespace-nowrap" href="/about">
          About
        </Link>
        <Link
          className="text-xs font-bold text-[#D4A843] hover:text-[#f4d388] transition-colors flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] border border-[#D4A843]/40 hover:bg-white/[0.12] shadow-xs whitespace-nowrap"
          href="/flexsplit"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#D4A843]" />
          <span>FlexSplit</span>
        </Link>
        {!isOwambeExpired() && (
          <Link 
            className="text-xs font-bold text-[#D4A843] hover:text-[#f4d388] transition-colors flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] border border-[#D4A843]/40 hover:bg-white/[0.12] shadow-xs whitespace-nowrap" 
            href="/owambe"
          >
            <PartyPopper className="h-3.5 w-3.5 text-[#D4A843]" />
            <span>Owambe Table Fund</span>
          </Link>
        )}

        {isLoggedIn ? (
          <Link
            className="text-xs xl:text-sm font-bold bg-[#D4A843] text-[#0B3022] px-5 xl:px-6 py-2.5 rounded-full hover:bg-[#e0b654] transition-all shadow-md flex items-center gap-2 whitespace-nowrap"
            href="/dashboard"
          >
            <span>Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        ) : (
          <div className="flex items-center gap-3 xl:gap-4 shrink-0">
            <Link 
              href="/login" 
              className="text-xs xl:text-sm font-medium text-[#F3EEE3]/90 hover:text-[#D4A843] transition-colors whitespace-nowrap"
            >
              Log in
            </Link>
            <Link
              className="text-xs xl:text-sm font-bold bg-[#D4A843] text-[#0B3022] px-4 xl:px-6 py-2.5 rounded-full hover:bg-[#e0b654] transition-all shadow-md whitespace-nowrap"
              href="/signup"
            >
              Create a Group Free
            </Link>
          </div>
        )}
      </nav>

      {/* Mobile & Portrait Tablet Burger Button (< 1024px) */}
      <div className="lg:hidden flex items-center gap-2.5 sm:gap-3">
        {isLoggedIn ? (
          <Link
            href="/dashboard"
            className="text-xs font-bold bg-[#D4A843] text-[#0B3022] px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full shadow-sm"
          >
            Dashboard
          </Link>
        ) : (
          <Link
            href="/signup"
            className="text-xs font-bold bg-[#D4A843] text-[#0B3022] px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full shadow-sm"
          >
            Start Free
          </Link>
        )}

        <button
          onClick={() => setIsOpen(!isOpen)}
          className="p-2 text-white/90 hover:text-white rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-[#C5A059]/50 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
          aria-label={isOpen ? "Close menu" : "Open menu"}
          aria-expanded={isOpen}
        >
          {isOpen ? <X className="h-6 w-6 text-[#C5A059]" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Mobile & Tablet Fullscreen Drawer */}
      {isOpen && (
        <div 
          className="fixed inset-0 z-50 lg:hidden bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setIsOpen(false)}
        >
          <div 
            className="absolute top-0 right-0 w-[85%] max-w-sm h-full bg-[#0B3022] border-l border-white/10 shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 z-50"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="h-20 px-6 border-b border-white/10 flex items-center justify-between bg-[#072418]">
              <span className="font-extrabold text-2xl tracking-tight text-white font-serif">
                Àjọ<span className="text-[#C5A059]">ṣe</span>
              </span>
              <button
                onClick={() => setIsOpen(false)}
                className="p-2 text-white/70 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Links */}
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              <Link
                href="/"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-xl text-white/90 hover:bg-white/10 hover:text-[#C5A059] font-medium transition-colors"
              >
                <Home className="h-5 w-5 text-[#C5A059]" />
                <span>Home</span>
              </Link>
              <Link
                href="/#how-it-works"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-xl text-white/90 hover:bg-white/10 hover:text-[#C5A059] font-medium transition-colors"
              >
                <HelpCircle className="h-5 w-5 text-[#C5A059]" />
                <span>How it Works</span>
              </Link>
              <Link
                href="/#features"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-xl text-white/90 hover:bg-white/10 hover:text-[#C5A059] font-medium transition-colors"
              >
                <Sparkles className="h-5 w-5 text-[#C5A059]" />
                <span>Features</span>
              </Link>
              <Link
                href="/#mobile-app"
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-between px-4 py-3 rounded-xl text-white/90 hover:bg-white/10 hover:text-[#C5A059] font-medium transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Smartphone className="h-5 w-5 text-teal-400" />
                  <span>Mobile App</span>
                </div>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">Soon</span>
              </Link>
              <Link
                href="/about"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-xl text-white/90 hover:bg-white/10 hover:text-[#C5A059] font-medium transition-colors"
              >
                <Shield className="h-5 w-5 text-[#C5A059]" />
                <span>About Àjọṣe</span>
              </Link>
              <Link
                href="/flexsplit"
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-between px-4 py-3 rounded-xl bg-white/[0.08] border border-[#D4A843]/40 text-[#D4A843] font-bold transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Sparkles className="h-5 w-5 text-[#D4A843]" />
                  <span>Àjọṣe FlexSplit</span>
                </div>
                <span className="text-[10px] bg-[#D4A843]/20 text-[#D4A843] px-2 py-0.5 rounded-full font-mono uppercase">New</span>
              </Link>
              {!isOwambeExpired() && (
                <Link
                  href="/owambe"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center justify-between px-4 py-3 rounded-xl bg-white/[0.08] border border-[#D4A843]/40 text-[#D4A843] font-bold transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <PartyPopper className="h-5 w-5 text-[#D4A843]" />
                    <span>Owambe Table Fund</span>
                  </div>
                  <span className="text-[10px] bg-[#D4A843]/20 text-[#D4A843] px-2 py-0.5 rounded-full font-mono uppercase">Dec 20</span>
                </Link>
              )}
              {/* DIASPORA PORTAL (Commented out until international payment rail is connected)
              <Link
                href="/diaspora"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-xl text-white/90 hover:bg-white/10 hover:text-[#C5A059] font-medium transition-colors"
              >
                <Globe className="h-5 w-5 text-[#C5A059]" />
                <span>Diaspora Circles</span>
              </Link>
              */}
            </div>


            {/* Bottom Actions */}
            <div className="p-6 border-t border-white/10 bg-[#072418] space-y-3">
              {isLoggedIn ? (
                <Link
                  href="/dashboard"
                  onClick={() => setIsOpen(false)}
                  className="w-full flex items-center justify-center gap-2 py-3.5 bg-[#C5A059] hover:bg-[#A48243] text-[#0B3022] font-bold rounded-xl shadow-md transition-all text-sm"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <>
                  <Link
                    href="/signup"
                    onClick={() => setIsOpen(false)}
                    className="w-full flex items-center justify-center py-3.5 bg-[#C5A059] hover:bg-[#A48243] text-[#0B3022] font-bold rounded-xl shadow-md transition-all text-sm"
                  >
                    Create a Group Free
                  </Link>
                  <Link
                    href="/login"
                    onClick={() => setIsOpen(false)}
                    className="w-full flex items-center justify-center py-3 bg-white/5 hover:bg-white/10 text-white font-semibold rounded-xl border border-white/10 transition-colors text-sm"
                  >
                    Log In
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
