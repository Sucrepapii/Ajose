"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ShieldCheck,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  EyeOff,
  Loader2,
} from "lucide-react";
import { generateNeutralAlias, cleanAliasInput } from "@/utils/alias";

interface AliasEnforcementModalProps {
  currentAlias?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}

/**
 * Mandatory one-time Public Alias setup modal for existing users whose alias
 * has not been explicitly chosen (or was auto-generated during migration).
 * Ensures no member enters a circle or chat with their real name exposed to peers.
 */
export function AliasEnforcementModal({
  currentAlias,
  firstName,
  lastName,
}: AliasEnforcementModalProps) {
  const router = useRouter();
  const [alias, setAlias] = useState("");
  const [status, setStatus] = useState<"idle" | "checking" | "available" | "error">("idle");
  const [feedback, setFeedback] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);

  // Live debounced validation & uniqueness check
  useEffect(() => {
    const cleaned = cleanAliasInput(alias);
    if (!cleaned) {
      setStatus("idle");
      setFeedback("");
      return;
    }

    const timer = setTimeout(async () => {
      setStatus("checking");
      try {
        const params = new URLSearchParams({ alias: cleaned });
        if (firstName) params.set("firstName", firstName);
        if (lastName) params.set("lastName", lastName);

        const res = await fetch(`/api/user/alias/check?${params.toString()}`);
        const data = await res.json();

        if (data.available) {
          setStatus("available");
          setFeedback(`@${data.cleaned} is available!`);
        } else {
          setStatus("error");
          setFeedback(data.error || "Alias is not available.");
        }
      } catch (_) {
        setStatus("idle");
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [alias, firstName, lastName]);

  const handleSuggest = () => {
    setAlias(generateNeutralAlias());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanAliasInput(alias);
    if (!cleaned) {
      toast.error("Please choose a public alias to continue.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/user/alias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alias: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("error");
        setFeedback(data.error || "Could not save alias.");
        toast.error(data.error || "Could not save alias.");
        return;
      }

      toast.success(`Public alias locked in as @${data.alias}!`);
      setIsCompleted(true);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || "Network error. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  if (isCompleted) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#061B13]/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#FAF7F0] border border-[#D4A843]/40 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl text-left">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-2xl bg-[#0B3022] flex items-center justify-center text-[#D4A843] shrink-0">
            <EyeOff className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-mono uppercase tracking-widest font-bold text-[#D4A843] bg-[#0B3022] px-2.5 py-0.5 rounded-full inline-block mb-1">
              Privacy Upgrade
            </span>
            <h2 className="text-xl font-bold text-[#0B3022] leading-tight">
              Choose Your Public @Alias
            </h2>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-[#0B3022]/75 leading-relaxed mb-5">
          Àjọṣe now protects every member&apos;s identity in circles and in-app chat.
          Other circle members will <strong>only see your @alias</strong> — never your real name.
          Your Circle Organizer and Àjọṣe compliance still retain verified BVN records for trust.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="mandatory-alias-input"
                className="text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]"
              >
                Your Public Handle *
              </label>
              <button
                type="button"
                onClick={handleSuggest}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B3022] hover:text-[#D4A843] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Suggest one</span>
              </button>
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono font-bold text-[#0B3022]/50 text-base sm:text-sm">
                @
              </span>
              <input
                id="mandatory-alias-input"
                type="text"
                value={alias}
                onChange={(e) => setAlias(e.target.value.replace(/[^a-zA-Z0-9_]/g, ""))}
                maxLength={20}
                placeholder="e.g. GoldenSaver_24"
                autoFocus
                className="w-full pl-8 pr-10 py-3 rounded-xl border border-[#0B3022]/20 bg-white text-[#0B3022] text-base sm:text-sm font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-[#D4A843]"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                {status === "checking" && <Loader2 className="w-4 h-4 text-[#0B3022]/40 animate-spin" />}
                {status === "available" && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                {status === "error" && <AlertCircle className="w-4 h-4 text-rose-500" />}
              </div>
            </div>

            {feedback ? (
              <p
                className={`text-xs mt-1.5 font-medium ${
                  status === "available" ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                {feedback}
              </p>
            ) : (
              <p className="text-[11px] text-[#0B3022]/55 mt-1.5">
                3–20 characters (letters, numbers, underscores). Cannot include your real name.
                {currentAlias ? ` Current temporary handle: @${currentAlias}` : ""}
              </p>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-[#0B3022]/[0.05] border border-[#0B3022]/10 text-[11px] text-[#0B3022]/75 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#D4A843] shrink-0 mt-0.5" />
            <span>
              You can update your alias once every <strong>30 days</strong> in Profile Settings to keep circle chats clear and trustworthy.
            </span>
          </div>

          <button
            type="submit"
            disabled={isSaving || status === "checking" || status === "error" || cleanAliasInput(alias).length < 3}
            className="w-full py-3.5 px-6 rounded-full bg-[#0B3022] hover:bg-[#124532] text-[#F3EEE3] font-bold text-sm transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 min-h-[46px]"
          >
            <Sparkles className="w-4 h-4 text-[#D4A843]" />
            <span>{isSaving ? "Saving Public Alias..." : "Lock In My Public @Alias"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
