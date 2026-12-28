"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { trackEvent } from "@/components/Analytics";

interface LandingRetentionBarProps {
  onOpenInvite: () => void;
}

/**
 * Mobile sticky conversion bar + lightweight scroll-depth funnel analytics (25/50/75/100%).
 * Keeps a 1-tap "Start Free Circle" and "Join" action accessible while scrolling on mobile
 * without hiding content or colliding with the footer.
 */
export function LandingRetentionBar({ onOpenInvite }: LandingRetentionBarProps) {
  const [visible, setVisible] = useState(false);
  const firedRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const onScroll = () => {
      const scrollY = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const nearBottom = docHeight > 0 && scrollY > docHeight - 360;
      setVisible(scrollY > 520 && !nearBottom);

      if (docHeight > 200) {
        const pct = Math.round((scrollY / docHeight) * 100);
        for (const mark of [25, 50, 75, 100]) {
          if (pct >= mark && !firedRef.current.has(mark)) {
            firedRef.current.add(mark);
            trackEvent("scroll_depth", { page: "home", percent: mark });
          }
        }
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-40 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 bg-gradient-to-t from-[#071F16]/95 via-[#071F16]/85 to-transparent pointer-events-none animate-in fade-in slide-in-from-bottom-4 duration-200">
      <div className="pointer-events-auto flex items-center gap-2 p-1.5 pr-20 rounded-full bg-[#0B3022] border border-[#D4A843]/40 shadow-[0_12px_30px_rgba(0,0,0,0.45)]">
        <Link
          href="/signup"
          onClick={() => trackEvent("hero_cta_click", { cta: "sticky_mobile_start" })}
          className="flex-1 min-h-[42px] rounded-full bg-[#D4A843] text-[#0B3022] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 px-3 whitespace-nowrap"
        >
          <span>Start Free Circle</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </Link>
        <button
          type="button"
          onClick={() => {
            trackEvent("hero_cta_click", { cta: "sticky_mobile_join" });
            onOpenInvite();
          }}
          className="min-h-[42px] rounded-full bg-white/10 border border-white/20 text-[#F3EEE3] text-xs font-bold px-3.5 whitespace-nowrap cursor-pointer"
        >
          Join
        </button>
      </div>
    </div>
  );
}
