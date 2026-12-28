"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { X, Users, ArrowRight, Loader2, CheckCircle2, AlertCircle, Search } from "lucide-react";
import { trackEvent } from "@/components/Analytics";

interface PreviewGroup {
  id: string;
  name: string;
  contribution_amount: number;
  max_members: number;
  frequency: string;
  status?: string;
}

interface InviteCodeModalProps {
  open: boolean;
  onClose: () => void;
}

function extractInviteCode(raw: string): string {
  let clean = raw.trim();
  if (clean.includes("/invite/")) {
    const parts = clean.split("/invite/");
    clean = (parts[1] || "").split("?")[0].split("/")[0].trim();
  }
  return clean.replace(/^#/, "").trim();
}

export function InviteCodeModal({ open, onClose }: InviteCodeModalProps) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [group, setGroup] = useState<PreviewGroup | null>(null);
  const [notFound, setNotFound] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    const code = extractInviteCode(input);
    if (!code || code.length < 3) {
      setGroup(null);
      setNotFound(false);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/groups/${encodeURIComponent(code)}/public`);
        if (!res.ok) {
          if (!cancelled) {
            setGroup(null);
            setNotFound(true);
          }
          return;
        }
        const data = await res.json();
        if (!cancelled && data?.group) {
          setGroup(data.group);
          setNotFound(false);
          trackEvent("invite_code_previewed", { group_id: data.group.id });
        } else if (!cancelled) {
          setGroup(null);
          setNotFound(true);
        }
      } catch {
        if (!cancelled) {
          setGroup(null);
          setNotFound(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [input]);

  if (!open) return null;

  const cleanCode = extractInviteCode(input);
  const poolTotal = group
    ? Number(group.contribution_amount || 0) * Number(group.max_members || 1)
    : 0;
  const signupHref = group
    ? `/signup?code=${encodeURIComponent(group.id)}`
    : cleanCode
    ? `/signup?code=${encodeURIComponent(cleanCode)}`
    : "/signup";
  const loginHref = group
    ? `/login?next=${encodeURIComponent(`/invite/${group.id}`)}`
    : "/login";

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-modal-title"
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white border border-[#0B3022]/15 shadow-2xl overflow-hidden text-[#0B3022]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 sm:p-6 bg-[#0B3022] text-[#F3EEE3] flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#D4A843]/20 border border-[#D4A843]/40 flex items-center justify-center text-[#D4A843] shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 id="invite-modal-title" className="text-lg font-bold text-white leading-tight">
                Join Your Ajo Circle
              </h2>
              <p className="text-xs text-[#F3EEE3]/70 mt-0.5">
                Paste your invite code or link to preview the group.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-[#F3EEE3] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[#0B3022]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. a1b2c3d4 or ajose.ng/invite/..."
              className="w-full pl-10 pr-10 py-3 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/20 focus:outline-none focus:ring-2 focus:ring-[#D4A843] text-sm font-medium text-[#0B3022] placeholder-[#0B3022]/45"
            />
            {loading && (
              <Loader2 className="w-4 h-4 animate-spin text-[#D4A843] absolute right-3.5 top-1/2 -translate-y-1/2" />
            )}
          </div>

          {group && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2 animate-in fade-in duration-150">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-800">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Circle Found
                </span>
                <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-900">
                  {group.frequency || "monthly"}
                </span>
              </div>
              <p className="text-base font-bold text-[#0B3022]">{group.name}</p>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-emerald-200/70 text-xs">
                <div>
                  <span className="block text-[10px] uppercase font-mono text-emerald-900/65">
                    Contribution
                  </span>
                  <span className="font-mono font-extrabold text-[#0B3022]">
                    ₦{Number(group.contribution_amount || 0).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-mono text-emerald-900/65">
                    Target Pot ({group.max_members} seats)
                  </span>
                  <span className="font-mono font-extrabold text-[#0B3022]">
                    ₦{poolTotal.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          )}

          {notFound && !loading && cleanCode.length >= 3 && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-950">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p>
                We couldn&apos;t find a circle matching <strong className="font-mono">{cleanCode}</strong>. Double-check the code or continue to sign up and enter it inside your dashboard.
              </p>
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-1">
            <Link
              href={signupHref}
              onClick={() => {
                trackEvent("hero_cta_click", {
                  cta: "invite_modal_signup",
                  found_group: Boolean(group),
                });
                onClose();
              }}
              className="w-full min-h-[48px] rounded-full bg-[#D4A843] hover:bg-[#e0b654] text-[#0B3022] font-bold text-sm inline-flex items-center justify-center gap-2 transition shadow-sm"
            >
              <span>{group ? "Join This Circle" : "Continue to Sign Up"}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Link>

            <Link
              href={loginHref}
              onClick={onClose}
              className="w-full min-h-[42px] rounded-full text-xs font-semibold text-[#0B3022]/70 hover:text-[#0B3022] inline-flex items-center justify-center transition"
            >
              Already have an Àjọṣe account? <span className="underline ml-1 font-bold">Log in</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
