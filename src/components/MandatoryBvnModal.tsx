"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/utils/supabase/client";
import {
  ShieldCheck,
  Lock,
  Phone,
  Mail,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
  Bell,
  LogOut,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";

interface MandatoryBvnModalProps {
  firstName?: string | null;
  lastName?: string | null;
  initialPhone?: string | null;
  initialLocked?: boolean;
  failedAttempts?: number;
}

type BvnFlowStep = "ENTER_BVN" | "SELECT_METHOD" | "VERIFY_OTP";

/**
 * Mandatory, non-dismissible BVN OTP verification modal triggered immediately
 * once an authenticated member enters /dashboard without a verified BVN.
 *
 * Security guarantees:
 * - Enforces Mono iGree OTP proof-of-possession (blocks checking other people's BVNs)
 * - 2-strike lockout + max 2 distinct BVNs/day enforced server-side
 * - Never exposes raw Mono BVN data to the browser
 */
export function MandatoryBvnModal({
  firstName,
  lastName,
  initialPhone = "",
  initialLocked = false,
  failedAttempts = 0,
}: MandatoryBvnModalProps) {
  const router = useRouter();
  const supabase = createClient();

  const [step, setStep] = useState<BvnFlowStep>("ENTER_BVN");
  const [bvn, setBvn] = useState("");
  const [phone, setPhone] = useState(initialPhone || "");
  const [sessionId, setSessionId] = useState("");
  const [methods, setMethods] = useState<{ method: string; hint: string }[]>([]);
  const [selectedMethod, setSelectedMethod] = useState("");
  const [alternatePhone, setAlternatePhone] = useState("");
  const [otp, setOtp] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [requestingMethod, setRequestingMethod] = useState<string | null>(null);
  const [copiedUssd, setCopiedUssd] = useState(false);
  const [isLocked, setIsLocked] = useState(initialLocked);
  const [remainingAttempts, setRemainingAttempts] = useState(
    Math.max(0, 2 - failedAttempts)
  );
  const [isVerified, setIsVerified] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [nudgeNote, setNudgeNote] = useState("");
  const [sendingNudge, setSendingNudge] = useState(false);
  const [nudgeSent, setNudgeSent] = useState(false);

  const handleSendNudge = async () => {
    setSendingNudge(true);
    const tid = toast.loading("Alerting Àjọṣe Admin to unlock your BVN check...");
    try {
      const res = await fetch("/api/mono/bvn/nudge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: nudgeNote.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not send unlock nudge.");
      }
      setNudgeSent(true);
      toast.success(data.message || "Admin alerted! They'll unlock your account shortly.", {
        id: tid,
      });
    } catch (err: any) {
      toast.error(err.message || "Failed to send nudge.", { id: tid });
    } finally {
      setSendingNudge(false);
    }
  };

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const handleCopyUssd = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText("*565*0#").catch(() => {});
      setCopiedUssd(true);
      toast.success("USSD code *565*0# copied!");
      setTimeout(() => setCopiedUssd(false), 2500);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch {
      window.location.href = "/login";
    }
  };

  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanBvn = bvn.replace(/\D/g, "");
    if (cleanBvn.length !== 11) {
      toast.error("Please enter a valid 11-digit BVN.");
      return;
    }

    setIsBusy(true);
    const tid = toast.loading("Connecting securely to Mono BVN verification...");
    try {
      const res = await fetch("/api/mono/bvn/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bvn: cleanBvn }),
      });
      const data = await res.json().catch(() => ({}));

      if (data.locked || res.status === 423) {
        setIsLocked(true);
        setRemainingAttempts(0);
        throw new Error(
          data.error || "BVN verification is locked after 2 failed attempts."
        );
      }

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not initiate BVN verification.");
      }

      if (data.alreadyVerified) {
        toast.success("Your BVN is already verified!", { id: tid });
        setIsVerified(true);
        router.refresh();
        return;
      }

      setSessionId(data.sessionId || "");
      const rawMethods =
        Array.isArray(data.methods) && data.methods.length > 0
          ? data.methods
          : [{ method: "phone", hint: "BVN-registered primary phone" }];
      const deliveryMethods = [...rawMethods];
      if (!deliveryMethods.some((m: any) => m.method === "alternate_phone")) {
        deliveryMethods.push({
          method: "alternate_phone",
          hint: "Bank-registered alternate phone",
        });
      }
      setMethods(deliveryMethods);
      setStep("SELECT_METHOD");
      toast.success("Choose where Mono should send your verification OTP.", {
        id: tid,
      });
    } catch (err: any) {
      toast.error(err.message || "Failed to initiate BVN verification.", {
        id: tid,
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleRequestOtp = async (method: string, customPhone?: string) => {
    setIsBusy(true);
    setRequestingMethod(method);
    const tid = toast.loading(
      `Sending OTP via ${method.replace("_", " ")}...`
    );
    setSelectedMethod(method);

    try {
      const payload: Record<string, any> = { sessionId, method };
      if (method === "alternate_phone") {
        const cleanAlt = (customPhone || alternatePhone || "").trim();
        if (cleanAlt.length < 10) {
          toast.error("Please enter your bank-registered alternate phone.", {
            id: tid,
          });
          setIsBusy(false);
          setRequestingMethod(null);
          return;
        }
        payload.phone_number = cleanAlt;
      }

      const res = await fetch("/api/mono/bvn/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (data.locked || res.status === 423) {
        setIsLocked(true);
        setRemainingAttempts(0);
        throw new Error(data.error || "Account BVN verification is locked.");
      }

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to dispatch OTP.");
      }

      setStep("VERIFY_OTP");
      setCountdown(60);
      toast.success(data.message || "OTP sent! Enter the code below.", {
        id: tid,
      });
    } catch (err: any) {
      toast.error(err.message || "Could not send OTP.", { id: tid });
    } finally {
      setIsBusy(false);
      setRequestingMethod(null);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, "").trim();
    if (cleanOtp.length < 4) {
      toast.error("Please enter the verification code sent to you.");
      return;
    }

    setIsBusy(true);
    const tid = toast.loading("Verifying OTP & unlocking your Àjọṣe dashboard...");
    try {
      const res = await fetch("/api/mono/bvn/details", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          otp: cleanOtp,
          bvn: bvn.replace(/\D/g, ""),
          phone: phone.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (typeof data.remainingAttempts === "number") {
        setRemainingAttempts(data.remainingAttempts);
      }
      if (data.locked || res.status === 423) {
        setIsLocked(true);
        setRemainingAttempts(0);
        throw new Error(
          data.error || "BVN verification locked after 2 failed attempts."
        );
      }

      if (!res.ok || !data.success) {
        throw new Error(data.error || "OTP verification failed.");
      }

      toast.success("BVN verified! +30 Trust Score unlocked.", { id: tid });
      setIsVerified(true);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || "Verification failed.", { id: tid });
    } finally {
      setIsBusy(false);
    }
  };

  if (isVerified) return null;

  const registeredName = `${firstName || ""} ${lastName || ""}`.trim();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mandatory-bvn-title"
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-[#061B13]/90 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div className="bg-[#FAF7F0] border border-[#D4A843]/45 rounded-3xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-7 shadow-2xl text-left">
        {/* Header */}
        <div className="flex items-start gap-3 mb-4">
          <div className="w-11 h-11 rounded-2xl bg-[#0B3022] flex items-center justify-center text-[#D4A843] shrink-0">
            {isLocked ? (
              <Lock className="w-5 h-5 text-red-400" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-mono uppercase tracking-widest font-extrabold text-[#D4A843] bg-[#0B3022] px-2.5 py-0.5 rounded-full inline-block mb-1">
              Mandatory Identity Check
            </span>
            <h2
              id="mandatory-bvn-title"
              className="text-lg sm:text-xl font-extrabold text-[#0B3022] leading-tight"
            >
              Verify Your BVN to Continue
            </h2>
          </div>
        </div>

        {isLocked ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-red-900 space-y-1">
                <p className="font-bold">BVN Verification Temporarily Locked</p>
                <p className="leading-relaxed">
                  For your security and NDPR protection, BVN checks are locked
                  after 2 failed attempts. Tap below to nudge our compliance
                  team for a fast unlock.
                </p>
              </div>
            </div>

            {nudgeSent ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-950 flex items-center gap-2.5">
                <CheckCircle2 className="w-4.5 h-4.5 text-emerald-700 shrink-0" />
                <span>
                  <strong>Unlock nudge sent!</strong> Àjọṣe Operations has been
                  notified by email &amp; push alert. Refresh once unlocked.
                </span>
              </div>
            ) : (
              <div className="space-y-2.5">
                <textarea
                  rows={2}
                  maxLength={240}
                  value={nudgeNote}
                  onChange={(e) => setNudgeNote(e.target.value)}
                  placeholder="Optional note for support (e.g. maiden name on BVN, delayed OTP)..."
                  className="w-full rounded-xl bg-white border border-[#0B3022]/20 px-3.5 py-2.5 text-xs text-[#0B3022] placeholder-[#0B3022]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A843] resize-none"
                />
                <button
                  type="button"
                  disabled={sendingNudge}
                  onClick={handleSendNudge}
                  className="w-full py-3 px-4 rounded-full bg-[#D4A843] hover:bg-[#dfba59] text-[#0B3022] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  {sendingNudge ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Sending Unlock Nudge...
                    </>
                  ) : (
                    <>
                      <Bell className="w-4 h-4" />
                      Nudge Support to Unlock
                    </>
                  )}
                </button>
              </div>
            )}

            <a
              href="mailto:hello@ajose.ng?subject=Unlock%20BVN%20Verification"
              className="w-full py-2.5 px-4 rounded-full bg-[#0B3022] hover:bg-[#134733] text-[#FAF7F0] font-bold text-xs flex items-center justify-center gap-2 transition"
            >
              <Mail className="w-3.5 h-3.5 text-[#D4A843]" />
              Or Email Support (hello@ajose.ng)
            </a>
          </div>
        ) : (
          <>
            <p className="text-xs sm:text-sm text-[#0B3022]/75 leading-relaxed mb-4">
              To keep every Ajo circle fraud-free, all members must confirm
              ownership of their own BVN via a quick{" "}
              <strong>Mono One-Time Password (OTP)</strong> before entering the
              workspace.
              {registeredName && (
                <>
                  {" "}
                  Your BVN must belong to <strong>{registeredName}</strong>.
                </>
              )}
            </p>

            {/* Step Indicator */}
            <div className="grid grid-cols-3 gap-1.5 mb-5">
              {[
                { id: "ENTER_BVN", label: "1. BVN" },
                { id: "SELECT_METHOD", label: "2. OTP Channel" },
                { id: "VERIFY_OTP", label: "3. Confirm" },
              ].map((s, idx) => {
                const currentIdx =
                  step === "ENTER_BVN" ? 0 : step === "SELECT_METHOD" ? 1 : 2;
                const active = idx <= currentIdx;
                return (
                  <div key={s.id} className="space-y-1">
                    <div
                      className={`h-1.5 rounded-full transition-colors ${
                        active ? "bg-[#D4A843]" : "bg-[#0B3022]/15"
                      }`}
                    />
                    <p
                      className={`text-[10px] font-mono font-bold uppercase ${
                        active ? "text-[#0B3022]" : "text-[#0B3022]/40"
                      }`}
                    >
                      {s.label}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* STEP 1: Enter 11-digit BVN */}
            {step === "ENTER_BVN" && (
              <form onSubmit={handleInitiate} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="mandatory-bvn-input"
                      className="text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]"
                    >
                      Your 11-Digit BVN *
                    </label>
                    <span className="text-[11px] font-mono font-bold text-[#0B3022]/60">
                      {bvn.length}/11
                    </span>
                  </div>
                  <input
                    id="mandatory-bvn-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    required
                    maxLength={11}
                    value={bvn}
                    onChange={(e) =>
                      setBvn(e.target.value.replace(/\D/g, "").slice(0, 11))
                    }
                    placeholder="Enter your 11-digit BVN"
                    className="w-full px-4 py-3 bg-white border border-[#0B3022]/20 rounded-xl font-mono text-base tracking-[0.2em] text-[#0B3022] placeholder-[#0B3022]/35 focus:outline-none focus:ring-2 focus:ring-[#D4A843]"
                  />
                </div>

                {!initialPhone && (
                  <div>
                    <label
                      htmlFor="mandatory-phone-input"
                      className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022] mb-1.5"
                    >
                      Phone Number (Optional)
                    </label>
                    <input
                      id="mandatory-phone-input"
                      type="tel"
                      value={phone}
                      onChange={(e) =>
                        setPhone(e.target.value.replace(/[^0-9+]/g, ""))
                      }
                      placeholder="e.g. 08030000000"
                      className="w-full px-4 py-2.5 bg-white border border-[#0B3022]/20 rounded-xl text-sm text-[#0B3022] placeholder-[#0B3022]/35 focus:outline-none focus:ring-2 focus:ring-[#D4A843]"
                    />
                  </div>
                )}

                {/* USSD Helper */}
                <div className="rounded-xl bg-[#F3EEE3] border border-[#D4A843]/40 p-3 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#0B3022]/80">
                    Forgot your BVN? Dial{" "}
                    <strong className="font-mono text-[#0B3022]">*565*0#</strong>{" "}
                    on your bank line.
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUssd}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#0B3022]/15 text-[11px] font-bold text-[#0B3022] shrink-0 cursor-pointer"
                  >
                    {copiedUssd ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-700" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>

                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-950 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>
                    Àjọṣe never stores your raw BVN. Security cap:{" "}
                    <strong>{remainingAttempts}</strong> verification attempt
                    {remainingAttempts === 1 ? "" : "s"} remaining.
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isBusy || bvn.length !== 11}
                  className="w-full py-3.5 px-4 rounded-full bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] font-extrabold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer shadow-md"
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Initiating Verification...
                    </>
                  ) : (
                    <>
                      Continue to OTP Verification
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* STEP 2: Choose OTP Delivery Channel */}
            {step === "SELECT_METHOD" && (
              <div className="space-y-3">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]/65">
                  Where should Mono send your OTP?
                </p>

                {methods.map((m, idx) => {
                  const isAlt = m.method === "alternate_phone";
                  if (isAlt) {
                    return (
                      <div
                        key={idx}
                        className="p-3.5 rounded-2xl bg-white border border-[#0B3022]/15 space-y-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-[#0B3022] text-[#D4A843] flex items-center justify-center shrink-0">
                            <Phone className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-[#0B3022]">
                              Alternate Phone Number
                            </p>
                            <p className="text-[11px] text-[#0B3022]/60">
                              Secondary phone registered on your BVN
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="tel"
                            value={alternatePhone}
                            onChange={(e) =>
                              setAlternatePhone(
                                e.target.value.replace(/[^0-9+]/g, "")
                              )
                            }
                            placeholder="0803..."
                            className="flex-1 px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/15 text-xs text-[#0B3022]"
                          />
                          <button
                            type="button"
                            disabled={isBusy || alternatePhone.length < 10}
                            onClick={() =>
                              handleRequestOtp("alternate_phone", alternatePhone)
                            }
                            className="px-3.5 py-2 rounded-xl bg-[#0B3022] text-[#D4A843] text-xs font-bold disabled:opacity-50 cursor-pointer"
                          >
                            {requestingMethod === "alternate_phone"
                              ? "Sending..."
                              : "Send OTP"}
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRequestOtp(m.method)}
                      className="w-full p-3.5 rounded-2xl bg-white border border-[#0B3022]/15 hover:border-[#D4A843] transition flex items-center justify-between gap-3 text-left disabled:opacity-50 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#0B3022] text-[#D4A843] flex items-center justify-center shrink-0">
                          {m.method.includes("email") ? (
                            <Mail className="w-4 h-4" />
                          ) : (
                            <Phone className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-[#0B3022] capitalize">
                            {m.method.replace("_", " ")}
                          </p>
                          <p className="text-[11px] text-[#0B3022]/60 truncate">
                            {m.hint}
                          </p>
                        </div>
                      </div>
                      {requestingMethod === m.method ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#0B3022] shrink-0" />
                      ) : (
                        <ArrowRight className="w-4 h-4 text-[#0B3022]/50 shrink-0" />
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setStep("ENTER_BVN")}
                  className="w-full py-2 text-xs font-semibold text-[#0B3022]/65 hover:text-[#0B3022] inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Re-enter BVN
                </button>
              </div>
            )}

            {/* STEP 3: Enter 6-Digit OTP */}
            {step === "VERIFY_OTP" && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <label
                    htmlFor="mandatory-otp-input"
                    className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022] mb-1.5"
                  >
                    Enter 6-Digit Mono OTP *
                  </label>
                  <input
                    id="mandatory-otp-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) =>
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="000000"
                    className="w-full px-4 py-3 text-center text-2xl font-mono font-black tracking-[0.45em] bg-white border border-[#0B3022]/20 rounded-xl text-[#0B3022] focus:outline-none focus:ring-2 focus:ring-[#D4A843]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isBusy || otp.length < 4}
                  className="w-full py-3.5 px-4 rounded-full bg-[#D4A843] hover:bg-[#dfba59] text-[#0B3022] font-extrabold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer shadow-md"
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Verifying OTP...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Verify &amp; Unlock Dashboard
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  {countdown > 0 ? (
                    <span className="font-mono text-[#0B3022]/55">
                      Resend in {countdown}s
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy || !selectedMethod}
                      onClick={() => handleRequestOtp(selectedMethod)}
                      className="inline-flex items-center gap-1 font-bold text-[#0B3022] underline decoration-[#D4A843] cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Resend OTP
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setStep("SELECT_METHOD")}
                    className="text-[#0B3022]/65 hover:text-[#0B3022] font-semibold cursor-pointer"
                  >
                    Change channel
                  </button>
                </div>
              </form>
            )}
          </>
        )}

        {/* Footer: Switch account / Sign out */}
        <div className="mt-5 pt-4 border-t border-[#0B3022]/10 flex items-center justify-between text-[11px] text-[#0B3022]/60">
          <span>Protected by Mono NIBSS OTP</span>
          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="inline-flex items-center gap-1 font-bold text-[#0B3022]/75 hover:text-red-700 cursor-pointer"
          >
            <LogOut className="w-3 h-3" />
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </div>
    </div>
  );
}
