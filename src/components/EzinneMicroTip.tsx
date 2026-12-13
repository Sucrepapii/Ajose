"use client";

import { useState, useEffect } from "react";
import { Sparkles, X, RotateCcw } from "lucide-react";
import { triggerEzinneTourReplay } from "@/components/OnboardingTour";

export function EzinneMicroTip({
  tipId,
  title,
  message,
  pose = "/guide/ezinne-welcome.webp",
}: {
  tipId: string;
  title: string;
  message: string;
  pose?: string;
}) {
  const storageKey = `ajose_ezinne_tip_${tipId}`;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (localStorage.getItem(storageKey) !== "true") {
      setVisible(true);
    }
  }, [storageKey]);

  const dismiss = () => {
    setVisible(false);
    if (typeof window !== "undefined") {
      localStorage.setItem(storageKey, "true");
    }
    fetch("/api/user/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seenTip: tipId }),
    }).catch(() => {});
  };

  if (!visible) return null;

  return (
    <div className="relative rounded-2xl bg-gradient-to-r from-[#0B3022] via-[#103E2C] to-[#0B3022] border border-[#D4A843]/45 p-4 pr-10 text-[#F3EEE3] shadow-md flex items-center gap-3.5">
      <div className="w-14 h-14 rounded-xl bg-[#D4A843]/15 border border-[#D4A843]/35 flex items-end justify-center overflow-hidden shrink-0">
        <img
          src={pose}
          alt="Ezinne tip"
          className="h-14 w-auto object-contain"
        />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-mono uppercase tracking-wider font-bold text-[#D4A843] flex items-center gap-1">
          <Sparkles className="w-3 h-3" />
          <span>Ezinne&apos;s Quick Tip</span>
        </p>
        <p className="text-sm font-bold text-white mt-0.5">{title}</p>
        <p className="text-xs text-[#F3EEE3]/80 mt-0.5 leading-relaxed">{message}</p>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss tip"
        className="absolute top-3 right-3 w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#F3EEE3]/75 hover:text-white transition-colors"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function ReplayEzinneTourButton() {
  return (
    <button
      type="button"
      onClick={() => triggerEzinneTourReplay()}
      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B3022] text-[#D4A843] border border-[#D4A843]/40 hover:bg-[#114531] text-xs font-extrabold shadow-xs transition-all active:scale-95"
    >
      <img
        src="/guide/ezinne-avatar.webp"
        alt="Ezinne"
        className="w-5 h-5 rounded-full object-cover ring-1 ring-[#D4A843]"
      />
      <RotateCcw className="w-3.5 h-3.5" />
      <span>Replay Ezinne&apos;s 3D Walkthrough</span>
    </button>
  );
}
