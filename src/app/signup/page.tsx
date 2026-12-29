"use client";

import { trackEvent } from "@/components/Analytics";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldCheck,
  Lock,
  Users,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { generateNeutralAlias, validateAlias } from "@/utils/alias";
import {
  clearStoredReferralCode,
  getStoredReferralCode,
  isOwambePromoActive,
  persistReferralCode,
} from "@/components/ReferralCapture";

import Image from "next/image";

interface VerifiedGroupInfo {
  name?: string;
  contribution_amount?: number | string;
  frequency?: string;
  [key: string]: unknown;
}

export default function SignupPage() {
  const router = useRouter();
  const supabase = createClient();

  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isAppleLoading, setIsAppleLoading] = useState(false);
  const [isNavigatingLogin, setIsNavigatingLogin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [verifiedGroup, setVerifiedGroup] = useState<VerifiedGroupInfo | null>(
    null,
  );
  const [existingProviderPrompt, setExistingProviderPrompt] = useState<{
    email: string;
    provider: "google" | "apple";
  } | null>(null);
  const [activeReferralCode, setActiveReferralCode] = useState<string | null>(
    null,
  );

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    alias: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    inviteCode: "",
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const refParam = params.get("ref");
      if (refParam && refParam.trim()) {
        const persisted = persistReferralCode(refParam);
        if (persisted) setActiveReferralCode(persisted);
      } else {
        const stored = getStoredReferralCode();
        if (stored) {
          persistReferralCode(stored);
          setActiveReferralCode(stored);
        }
      }
      const directCode = params.get("code") || params.get("invite");
      const prefillAmount = params.get("amount");
      const prefillMembers = params.get("members");
      const prefillFreq = params.get("freq");
      if (prefillAmount || prefillMembers || prefillFreq) {
        try {
          localStorage.setItem(
            "ajose_prefill_circle",
            JSON.stringify({
              amount: prefillAmount ? Number(prefillAmount) : 50000,
              members: prefillMembers ? Number(prefillMembers) : 10,
              frequency: prefillFreq === "weekly" ? "weekly" : "monthly",
            }),
          );
        } catch (_) {}
      }
      const nextParam = params.get("next");
      let initialCode = directCode || "";
      if (!initialCode && nextParam && nextParam.includes("/invite/")) {
        const parts = nextParam.split("/invite/");
        if (parts[1]) {
          initialCode = parts[1].split("?")[0].split("/")[0].trim();
        }
      }
      if (initialCode) {
        setFormData((prev) => ({ ...prev, inviteCode: initialCode }));
      }
    }
  }, []);

  // Validate and display group info when inviteCode is provided
  useEffect(() => {
    const raw = formData.inviteCode.trim();
    if (!raw || raw.length < 3) {
      setVerifiedGroup(null);
      return;
    }

    let active = true;
    let clean = raw;
    if (clean.includes("/invite/")) {
      const parts = clean.split("/invite/");
      clean = parts[1].split("?")[0].split("/")[0].trim();
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/groups/${encodeURIComponent(clean)}/public`,
        );
        if (res.ok) {
          const data = await res.json();
          if (active && data?.group) {
            setVerifiedGroup(data.group);
          }
        } else {
          if (active) setVerifiedGroup(null);
        }
      } catch (err) {
        if (active) setVerifiedGroup(null);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [formData.inviteCode]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleGoogleSignup = async () => {
    setIsGoogleLoading(true);
    try {
      const isNative = Capacitor.isNativePlatform();
      const redirectTo = isNative
        ? "ajose://login-callback"
        : `${window.location.origin}/auth/callback`;

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: isNative,
        },
      });
      if (error) throw error;

      if (isNative && data?.url) {
        await Browser.open({ url: data.url });
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to sign up with Google.");
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleAppleSignup = async () => {
    setIsAppleLoading(true);
    try {
      const isNative = Capacitor.isNativePlatform();
      const redirectTo = isNative
        ? "ajose://login-callback"
        : `${window.location.origin}/auth/callback`;

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "apple",
        options: {
          redirectTo,
          skipBrowserRedirect: isNative,
        },
      });
      if (error) throw error;

      if (isNative && data?.url) {
        await Browser.open({ url: data.url });
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to sign up with Apple.");
    } finally {
      setIsAppleLoading(false);
    }
  };

  const handleNext = async () => {
    if (step === 1) {
      if (
        !formData.email ||
        !formData.phone ||
        !formData.firstName ||
        !formData.lastName ||
        !formData.alias
      ) {
        toast.error("Please fill in all required fields, including your public @alias.");
        return;
      }

      const aliasValidation = validateAlias(formData.alias, {
        firstName: formData.firstName,
        lastName: formData.lastName,
      });
      if (!aliasValidation.valid) {
        toast.error(aliasValidation.error || "Please choose a valid public alias.");
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email)) {
        toast.error("Please enter a valid email address.");
        return;
      }

      const phoneDigits = formData.phone.replace(/\D/g, "");
      if (phoneDigits.length < 10) {
        toast.error("Please enter a valid 10-digit or 11-digit phone number.");
        return;
      }

      setIsSubmitting(true);
      const checkToastId = toast.loading("Verifying profile details & alias availability...");

      try {
        // Check alias uniqueness before proceeding
        const aliasCheckParams = new URLSearchParams({
          alias: aliasValidation.cleaned,
          firstName: formData.firstName,
          lastName: formData.lastName,
        });
        const aliasCheckRes = await fetch(`/api/user/alias/check?${aliasCheckParams.toString()}`);
        const aliasCheckData = await aliasCheckRes.json().catch(() => ({}));
        if (!aliasCheckData.available) {
          toast.error(aliasCheckData.error || "That public alias is unavailable. Please choose another.", {
            id: checkToastId,
          });
          setIsSubmitting(false);
          return;
        }

        const dupRes = await fetch("/api/auth/check-duplicates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: formData.email,
            phone: formData.phone,
          }),
        });

        const dupData = await dupRes.json();
        if (!dupRes.ok || dupData.exists) {
          if (dupData.provider === "google") {
            setExistingProviderPrompt({
              email: formData.email,
              provider: "google",
            });
            toast.error(
              dupData.error || "This email was registered using Google.",
              {
                id: checkToastId,
                description:
                  "You already have an account! Click below to sign in with Google.",
                action: {
                  label: "Sign in with Google",
                  onClick: () => handleGoogleSignup(),
                },
                duration: 12000,
              },
            );
            setIsSubmitting(false);
            return;
          }

          if (dupData.provider === "apple") {
            setExistingProviderPrompt({
              email: formData.email,
              provider: "apple",
            });
            toast.error(
              dupData.error || "This email was registered using Apple.",
              {
                id: checkToastId,
                description:
                  "You already have an account! Click below to sign in with Apple.",
                action: {
                  label: "Sign in with Apple",
                  onClick: () => handleAppleSignup(),
                },
                duration: 12000,
              },
            );
            setIsSubmitting(false);
            return;
          }

          toast.error(
            dupData.error ||
              "An account with this phone number or email already exists.",
            { id: checkToastId },
          );
          setIsSubmitting(false);
          return;
        }

        toast.dismiss(checkToastId);
        setStep(2);
      } catch (err: any) {
        toast.error("Failed to verify details. Please try again.", {
          id: checkToastId,
        });
      } finally {
        setIsSubmitting(false);
      }
    } else if (step === 2) {
      if (!formData.password) {
        toast.error("Please create a password to secure your account.");
        return;
      }

      if (formData.password.length < 8) {
        toast.error("Password must be at least 8 characters.");
        return;
      }

      if (formData.password !== formData.confirmPassword) {
        toast.error("Passwords do not match. Please check and try again.");
        return;
      }

      setIsSubmitting(true);
      const toastId = toast.loading("Creating your Àjọṣe account...");

      try {
        await completeAccountRegistration(
          formData.firstName.trim(),
          formData.lastName.trim(),
          toastId,
        );
      } catch (err: any) {
        toast.error(
          err.message || "Could not create your account. Please try again.",
          { id: toastId },
        );
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const completeAccountRegistration = async (
    verifiedFirst: string,
    verifiedLast: string,
    toastId: string | number,
  ) => {
    const cleanedAlias = formData.alias.trim().replace(/^@+/, "");
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: formData.email,
      password: formData.password,
      options: {
        data: {
          first_name: verifiedFirst,
          last_name: verifiedLast,
          nickname: cleanedAlias,
          phone: formData.phone,
          bvn_verified: false,
        },
      },
    });

    if (authError) throw authError;

    if (authData.user) {
      const resolvedReferralCode =
        activeReferralCode || getStoredReferralCode() || undefined;

      const profilePayload = {
        id: authData.user.id,
        email: formData.email,
        first_name: verifiedFirst,
        last_name: verifiedLast,
        nickname: cleanedAlias,
        phone: formData.phone,
        bvn_verified: false,
        nin_verified: false,
        credit_score: 0,
        auto_sweep_enabled: true,
        ...(resolvedReferralCode ? { referral_code: resolvedReferralCode } : {}),
      };

      // 1. Server-side persistence via service role (bypasses RLS reliably & applies OWAMBE 1.5% VIP perk)
      try {
        await fetch("/api/auth/register-profile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(profilePayload),
        });
      } catch (srvErr) {
        console.warn("Server profile sync notice:", srvErr);
      }

      // 2. Direct client-side upsert fallback
      try {
        await supabase.from("users").upsert({
          id: authData.user.id,
          email: formData.email,
          first_name: verifiedFirst,
          last_name: verifiedLast,
          nickname: cleanedAlias,
          phone: formData.phone,
          bvn_verified: false,
          nin_verified: false,
          credit_score: 0,
          auto_sweep_enabled: true,
        });
      } catch (_) {}

      // Link referral code via authenticated endpoint too (if session active) & clear stored ref
      try {
        if (resolvedReferralCode) {
          fetch("/api/user/referrals", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: resolvedReferralCode }),
          }).catch(() => {});
          clearStoredReferralCode();
        }
      } catch (_) {}

      let targetGroupId = formData.inviteCode.trim();
      let nextUrlParams: URLSearchParams | null = null;
      if (!targetGroupId && typeof window !== "undefined") {
        const searchParams = new URLSearchParams(window.location.search);
        const nextParam = searchParams.get("next");
        if (nextParam && nextParam.includes("/invite/")) {
          const parts = nextParam.split("/invite/");
          if (parts[1]) {
            const subParts = parts[1].split("?");
            targetGroupId = subParts[0];
            if (subParts[1]) {
              nextUrlParams = new URLSearchParams(subParts[1]);
            }
          }
        }
      }

      if (targetGroupId) {
        try {
          const token = authData?.session?.access_token;
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
          };
          if (token) headers["Authorization"] = `Bearer ${token}`;
          await fetch("/api/groups/join", {
            method: "POST",
            headers,
            body: JSON.stringify({
              groupId: targetGroupId,
              userId: authData.user.id,
              groupName: nextUrlParams?.get("name")
                ? decodeURIComponent(nextUrlParams.get("name")!)
                : undefined,
              contributionAmount: nextUrlParams?.get("amount")
                ? parseInt(nextUrlParams.get("amount")!, 10)
                : undefined,
              frequency: nextUrlParams?.get("freq") || undefined,
              maxMembers: nextUrlParams?.get("members")
                ? parseInt(nextUrlParams.get("members")!, 10)
                : undefined,
              minCreditScore: nextUrlParams?.get("score")
                ? parseInt(nextUrlParams.get("score")!, 10)
                : undefined,
            }),
          });
        } catch (joinErr) {
          console.error("Auto group join error on signup:", joinErr);
        }
      }
      // Send welcome email with detailed note from the founder
      try {
        fetch("/api/auth/welcome", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: formData.email,
            firstName: verifiedFirst,
            lastName: verifiedLast,
            groupName: nextUrlParams?.get("name")
              ? decodeURIComponent(nextUrlParams.get("name")!)
              : verifiedGroup?.name || undefined,
          }),
        }).catch((e) => console.warn("Welcome email trigger warning:", e));
      } catch (e) {
        // Non-blocking
      }
    }

    trackEvent("CompleteRegistration", { method: "email_password" });

    // If session is immediately active (e.g. email auto-confirm), enter dashboard directly
    // where the mandatory BVN OTP verification popup will appear immediately.
    if (authData?.session) {
      toast.success("Account created! Entering your dashboard for BVN verification...", {
        id: toastId,
      });
      router.push("/dashboard");
      return;
    }

    setStep(3); // Email confirmation screen
    toast.success(
      "Account created! Please check your email to verify, then complete BVN check inside your dashboard.",
      { id: toastId },
    );
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-clip flex bg-[#F3EEE3] text-[#0B3022] font-sans pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Left Pane - Editorial Branding & Graphic */}
      <div className="hidden lg:flex w-[45%] relative bg-[#0B3022] flex-col justify-between p-12 xl:p-16 overflow-hidden border-r border-[#F3EEE3]/10">
        <Image
          src="/custom-signup-bg.jpg"
          alt="Signup Background"
          fill
          className="object-cover opacity-35 mix-blend-luminosity"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B3022] via-[#0B3022]/80 to-[#0B3022]/65" />

        {/* Top: Brand Logo */}
        <div className="relative z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-3.5 group hover:opacity-90 transition-opacity"
          >
            <Image
              src="/ajose-brand-pot.png"
              alt="Àjọṣe Logo"
              width={52}
              height={52}
              className="object-contain w-auto h-13 drop-shadow-md group-hover:scale-105 transition-transform duration-300"
            />
            <span className="text-[#F3EEE3] font-bold text-3xl font-serif tracking-tight">
              Àjọ<span className="text-[#D4A843]">ṣe</span>
            </span>
          </Link>
        </div>

        {/* Middle: Editorial Headline */}
        <div className="relative z-10 max-w-md my-auto flex flex-col items-start">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F3EEE3]/[0.06] border border-[#F3EEE3]/15 text-[#F3EEE3] text-[11px] font-mono uppercase tracking-[0.16em] mb-6">
            <span className="w-2 h-2 rounded-full bg-[#D4A843]" />
            Verified Contribution Circles
          </div>
          <h1 className="text-4xl md:text-5xl font-bold text-[#F3EEE3] leading-[1.08] tracking-[-0.03em] mb-4">
            Join a trusted Ajo{" "}
            <span className="font-editorial italic font-normal text-[#D4A843]">
              circle today.
            </span>
          </h1>
          <p className="text-[#F3EEE3]/70 text-base leading-relaxed">
            Every member is BVN-verified, every contribution is swept on
            schedule, and every turn payout lands straight in your bank account.
          </p>
        </div>

        {/* Bottom: Trust Strip */}
        <div className="relative z-10 flex items-center gap-6 pt-6 border-t border-[#F3EEE3]/10 text-xs font-mono uppercase tracking-wider text-[#F3EEE3]/55">
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4A843]" />
            BVN-Verified
          </span>
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4A843]" />
            Automated Debits
          </span>
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4A843]" />
            Direct Bank Payouts
          </span>
        </div>
      </div>

      {/* Right Pane - Form */}
      <div className="w-full lg:w-[55%] flex flex-col justify-between pt-6 sm:pt-10 pb-12 px-5 sm:px-12 md:px-16 xl:px-20 overflow-y-auto min-h-screen relative overflow-hidden">
        {/* Subtle Brand Watermark */}
        <div className="absolute -right-24 -bottom-24 w-[480px] h-[480px] lg:w-[560px] lg:h-[560px] pointer-events-none opacity-[0.045] select-none">
          <Image
            src="/ajose-brand-pot.png"
            alt=""
            fill
            className="object-contain"
            priority={false}
          />
        </div>

        {/* Mobile Top Navigation Header */}
        <div className="lg:hidden flex items-center justify-between w-full mb-6 pt-1 relative z-10">
          <Link
            href="/"
            className="flex items-center gap-2.5 group hover:opacity-90 transition-opacity"
          >
            <Image
              src="/ajose-brand-pot.png"
              alt="Àjọṣe Logo"
              width={32}
              height={32}
              className="object-contain w-auto h-8 drop-shadow-sm"
            />
            <span className="text-[#0B3022] font-bold text-xl font-serif tracking-tight">
              Àjọ<span className="text-[#D4A843]">ṣe</span>
            </span>
          </Link>

          <Link
            href="/"
            className="flex items-center gap-1.5 text-xs font-bold text-[#0B3022] bg-white px-3.5 py-1.5 rounded-full border border-[#0B3022]/15 shadow-xs transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </Link>
        </div>

        {/* Desktop Top Navigation Header */}
        <div className="hidden lg:flex items-center justify-between mb-8 pt-2 relative z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-3.5 group hover:opacity-90 transition-opacity"
          >
            <Image
              src="/ajose-brand-pot.png"
              alt="Àjọṣe Logo"
              width={48}
              height={48}
              className="object-contain w-auto h-12 drop-shadow-md group-hover:scale-105 transition-transform duration-300"
            />
            <span className="text-[#0B3022] font-bold text-3xl font-serif tracking-tight">
              Àjọ<span className="text-[#D4A843]">ṣe</span>
            </span>
          </Link>

          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-[#0B3022]/70 hover:text-[#0B3022] transition-colors font-semibold text-xs bg-white hover:bg-white/90 px-4 py-2 rounded-full border border-[#0B3022]/15 shadow-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Home
            </Link>
          </div>
        </div>

        <div className="w-full max-w-2xl mx-auto my-auto relative z-10 bg-white p-7 sm:p-10 rounded-3xl border border-[#0B3022]/10 shadow-[0_16px_40px_rgba(11,48,34,0.06)]">
          {step < 3 && (
            <div className="mb-6 sm:mb-7 flex justify-center">
              <div className="inline-flex items-center gap-2 justify-center px-4 py-1.5 rounded-full bg-[#F3EEE3] border border-[#0B3022]/15">
                <span className="w-2 h-2 rounded-full bg-[#D4A843]" />
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0B3022]">
                  Step {step} of 2:{" "}
                  {step === 1 ? "Profile Setup" : "Account Security"}
                </span>
              </div>
            </div>
          )}

          {activeReferralCode &&
            step < 3 &&
            (activeReferralCode !== "OWAMBE" || isOwambePromoActive()) && (
            <div
              className={`mb-5 rounded-2xl px-4 py-3 border flex items-center gap-3 ${
                activeReferralCode === "OWAMBE"
                  ? "bg-gradient-to-r from-[#0B3022] to-[#124532] border-[#D4A843]/60 text-[#F3EEE3] shadow-sm"
                  : "bg-[#FAF7F0] border-[#D4A843]/40 text-[#0B3022]"
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  activeReferralCode === "OWAMBE"
                    ? "bg-[#D4A843]/20 text-[#D4A843]"
                    : "bg-[#0B3022]/10 text-[#0B3022]"
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                {activeReferralCode === "OWAMBE" ? (
                  <>
                    <p className="text-xs font-extrabold tracking-wide text-[#D4A843] uppercase font-mono">
                      The Owambe Party VIP Perk Active
                    </p>
                    <p className="text-xs text-[#F3EEE3]/90 leading-snug">
                      Enjoy the{" "}
                      <strong className="text-white">1.5% VIP platform fee</strong>{" "}
                      (25% off) for 6 months until{" "}
                      <strong className="text-white">June 20, 2027</strong>, then
                      standard 2.0% applies.
                    </p>
                  </>
                ) : (
                  <p className="text-xs font-semibold">
                    Referral code{" "}
                    <span className="font-mono font-bold text-[#0B3022] bg-[#D4A843]/20 px-1.5 py-0.5 rounded">
                      {activeReferralCode}
                    </span>{" "}
                    will be automatically applied to your account.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {step === 1 && (
              <div className="space-y-6">
                <div className="text-center mb-2">
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#0B3022] tracking-tight">
                    Create your{" "}
                    <span className="font-editorial italic font-normal text-[#0B3022] underline decoration-[#D4A843] decoration-2 underline-offset-4">
                      account.
                    </span>
                  </h2>
                  <p className="text-xs sm:text-sm text-[#0B3022]/70 mt-2">
                    Naira (₦) only. A valid Nigerian BVN and Nigerian bank account are required (even if you live abroad).
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isGoogleLoading || isAppleLoading || isSubmitting}
                  onClick={handleGoogleSignup}
                  className="w-full py-3.5 px-4 bg-[#F3EEE3]/60 border border-[#0B3022]/15 hover:border-[#D4A843] text-[#0B3022] font-semibold text-sm rounded-full transition-colors flex justify-center items-center gap-3 cursor-pointer mb-3 disabled:opacity-70"
                >
                  {isGoogleLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[#0B3022]" />
                  ) : (
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        fill="#4285F4"
                      />
                      <path
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        fill="#34A853"
                      />
                      <path
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                        fill="#FBBC05"
                      />
                      <path
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                        fill="#EA4335"
                      />
                    </svg>
                  )}
                  <span>
                    {isGoogleLoading
                      ? "Connecting to Google..."
                      : "Continue with Google"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isGoogleLoading || isAppleLoading || isSubmitting}
                  onClick={handleAppleSignup}
                  className="w-full py-3.5 px-4 bg-[#0B3022] hover:bg-[#124532] text-[#F3EEE3] font-semibold text-sm rounded-full transition-colors flex justify-center items-center gap-3 cursor-pointer disabled:opacity-70"
                >
                  {isAppleLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[#F3EEE3]" />
                  ) : (
                    <svg
                      className="w-5 h-5"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M17.05 20.28c-.98.95-2.05 1.8-3.08 1.8-.95 0-1.25-.57-2.66-.57-1.4 0-1.76.55-2.66.57-1.07.03-2.28-.95-3.3-1.96-2.05-2.07-3.72-5.91-3.72-9.61 0-4.04 2.6-6.15 5.25-6.15 1.33 0 2.53.86 3.37.86.81 0 2.22-1 3.73-1 1.5 0 2.82.64 3.65 1.7-3.39 2.03-2.82 6.55.6 7.82-.77 2.07-1.93 4.32-3.18 6.54zm-2.92-15.69c.56-1.12.87-2.45.67-3.71-1.12.18-2.66.96-3.47 2.02-.7.91-1.12 2.31-.91 3.63 1.25.1 2.76-.75 3.71-1.94z" />
                    </svg>
                  )}
                  <span>
                    {isAppleLoading
                      ? "Connecting to Apple..."
                      : "Continue with Apple"}
                  </span>
                </button>

                <div className="flex items-center gap-4">
                  <div className="h-px bg-[#0B3022]/10 flex-1" />
                  <span className="text-[11px] font-mono text-[#0B3022]/45 font-bold uppercase tracking-widest">
                    Or register with email
                  </span>
                  <div className="h-px bg-[#0B3022]/10 flex-1" />
                </div>

                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleNext();
                  }}
                >
                  {existingProviderPrompt &&
                    existingProviderPrompt.email.toLowerCase() ===
                      formData.email.trim().toLowerCase() && (
                      <div className="p-4 rounded-2xl bg-[#F3EEE3] border border-[#0B3022]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
                        <div>
                          <p className="text-sm font-bold text-[#0B3022]">
                            Account already exists with{" "}
                            {existingProviderPrompt.provider === "google"
                              ? "Google"
                              : "Apple"}
                          </p>
                          <p className="text-xs text-[#0B3022]/65 mt-0.5">
                            <strong>{formData.email}</strong> is linked to{" "}
                            {existingProviderPrompt.provider === "google"
                              ? "Google"
                              : "Apple"}{" "}
                            Sign-In.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={
                            existingProviderPrompt.provider === "google"
                              ? handleGoogleSignup
                              : handleAppleSignup
                          }
                          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#0B3022] text-[#D4A843] font-bold text-xs rounded-full hover:bg-[#124532] transition-colors shrink-0 cursor-pointer"
                        >
                          Continue with{" "}
                          {existingProviderPrompt.provider === "google"
                            ? "Google"
                            : "Apple"}{" "}
                          &rarr;
                        </button>
                      </div>
                    )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]/75 mb-1.5">
                        First Name <span className="font-normal normal-case text-[#0B3022]/50">(Private KYC)</span>
                      </label>
                      <input
                        name="firstName"
                        value={formData.firstName}
                        onChange={handleChange}
                        type="text"
                        placeholder="John"
                        className="w-full px-4 py-3 bg-[#F3EEE3]/60 border border-[#0B3022]/15 rounded-xl text-[#0B3022] placeholder-[#0B3022]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A843] transition-colors text-base sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]/75 mb-1.5">
                        Last Name <span className="font-normal normal-case text-[#0B3022]/50">(Private KYC)</span>
                      </label>
                      <input
                        name="lastName"
                        value={formData.lastName}
                        onChange={handleChange}
                        type="text"
                        placeholder="Doe"
                        className="w-full px-4 py-3 bg-[#F3EEE3]/60 border border-[#0B3022]/15 rounded-xl text-[#0B3022] placeholder-[#0B3022]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A843] transition-colors text-base sm:text-sm"
                      />
                    </div>
                  </div>

                  {/* Mandatory Public Alias Field */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]">
                        Public Circle @Alias *
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            alias: generateNeutralAlias(),
                          }))
                        }
                        className="text-[11px] font-bold text-[#0B3022] hover:text-[#D4A843] underline decoration-[#D4A843] cursor-pointer"
                      >
                        Suggest Alias
                      </button>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono font-bold text-[#0B3022]/50 text-sm">
                        @
                      </span>
                      <input
                        name="alias"
                        value={formData.alias}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            alias: e.target.value.replace(/[^a-zA-Z0-9_]/g, ""),
                          }))
                        }
                        maxLength={20}
                        type="text"
                        placeholder="e.g. GoldenSaver_24"
                        className="w-full pl-8 pr-4 py-3 bg-[#F3EEE3]/60 border border-[#D4A843]/45 rounded-xl text-[#0B3022] placeholder-[#0B3022]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A843] transition-colors font-mono text-base sm:text-sm"
                      />
                    </div>
                    <p className="text-[11px] text-[#0B3022]/65 mt-1 leading-snug">
                      Other circle members &amp; chat will <strong>only see @{formData.alias || "your_alias"}</strong>, never your real name. Cannot contain your first or last name (30-day change cooldown).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]/75 mb-1.5">
                        Email Address
                      </label>
                      <input
                        name="email"
                        value={formData.email}
                        onChange={handleChange}
                        type="email"
                        placeholder="john@example.com"
                        className="w-full px-4 py-3 bg-[#F3EEE3]/60 border border-[#0B3022]/15 rounded-xl text-[#0B3022] placeholder-[#0B3022]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A843] transition-colors text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]/75 mb-1.5">
                        Phone Number
                      </label>
                      <input
                        name="phone"
                        value={formData.phone}
                        onChange={handleChange}
                        type="tel"
                        placeholder="+234 800 000 0000"
                        className="w-full px-4 py-3 bg-[#F3EEE3]/60 border border-[#0B3022]/15 rounded-xl text-[#0B3022] placeholder-[#0B3022]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A843] transition-colors text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]/75 mb-1.5 flex items-center justify-between">
                      Group Invite Code{" "}
                      <span className="text-[11px] text-[#0B3022]/45 font-normal">
                        Optional
                      </span>
                    </label>
                    <input
                      name="inviteCode"
                      value={formData.inviteCode}
                      onChange={handleChange}
                      type="text"
                      placeholder="e.g. Samuel or paste invite link"
                      className="w-full px-4 py-3 bg-[#F3EEE3]/60 border border-[#0B3022]/15 rounded-xl text-[#0B3022] placeholder-[#0B3022]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A843] transition-colors text-sm"
                    />
                    {verifiedGroup && (
                      <div className="mt-2 flex items-center gap-2 p-2.5 bg-[#D4A843]/15 border border-[#D4A843]/35 rounded-xl text-xs text-[#0B3022] animate-in fade-in duration-200">
                        <Users className="h-4 w-4 text-[#0B3022] shrink-0" />
                        <span>
                          Invited to join:{" "}
                          <strong className="font-bold">
                            {verifiedGroup.name}
                          </strong>
                          {verifiedGroup.contribution_amount &&
                            ` (₦${Number(
                              verifiedGroup.contribution_amount,
                            ).toLocaleString()} / ${
                              verifiedGroup.frequency || "monthly"
                            })`}
                        </span>
                      </div>
                    )}
                  </div>
                </form>

                <div className="pt-2">
                  <button
                    onClick={handleNext}
                    disabled={isSubmitting}
                    className="w-full py-3.5 px-4 bg-[#D4A843] hover:bg-[#dfba59] text-[#0B3022] font-bold text-sm rounded-full transition-colors disabled:opacity-70 flex justify-center items-center gap-2 cursor-pointer shadow-[0_10px_24px_rgba(212,168,67,0.22)]"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#0B3022]" />
                        <span>Verifying details...</span>
                      </>
                    ) : (
                      "Continue to Security"
                    )}
                  </button>
                  <div className="mt-6 pt-5 border-t border-[#0B3022]/10 text-center text-sm text-[#0B3022]/65">
                    Already have an account?{" "}
                    <Link
                      href="/login"
                      className="text-[#0B3022] font-bold underline decoration-[#D4A843] hover:text-[#D4A843]"
                    >
                      Log In here
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="text-center mb-6">
                    <h2 className="text-2xl sm:text-3xl font-bold text-[#0B3022] mb-1.5 tracking-tight">
                      Secure your{" "}
                      <span className="font-editorial italic font-normal">
                        account.
                      </span>
                    </h2>
                    <p className="text-sm text-[#0B3022]/65">
                      Choose a strong password to finish creating your profile.
                    </p>
                  </div>

                  {/* Next-step Mandatory BVN Notice */}
                  <div className="p-4 rounded-2xl bg-[#F3EEE3] border border-[#0B3022]/10 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#0B3022] flex items-center justify-center text-[#D4A843] shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div className="text-left flex-1">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[11px] font-mono font-bold text-[#0B3022] uppercase tracking-wider">
                          Quick BVN Check Next
                        </span>
                        <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-[#D4A843] text-[#0B3022] rounded-full">
                          IN DASHBOARD
                        </span>
                      </div>
                      <p className="text-xs text-[#0B3022]/70 leading-snug">
                        For your privacy, BVN OTP verification runs strictly inside your logged-in dashboard right after you sign in. A valid Nigerian BVN is required for every account (even if you live abroad), unlocking your +30 Trust Score and Naira circles.
                      </p>
                    </div>
                  </div>

                  <form
                    className="space-y-5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleNext();
                    }}
                  >
                    <div>
                      <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]/75 mb-1.5">
                        Create Password (min. 8 characters)
                      </label>
                      <div className="relative">
                        <input
                          name="password"
                          value={formData.password}
                          onChange={handleChange}
                          type={showPassword ? "text" : "password"}
                          placeholder="••••••••"
                          minLength={8}
                          required
                          className="w-full px-4 py-3 bg-[#F3EEE3]/60 border border-[#0B3022]/15 rounded-xl text-[#0B3022] placeholder-[#0B3022]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A843] transition-colors pr-10 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#0B3022]/45 hover:text-[#0B3022] cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]/75 mb-1.5">
                        Confirm Password
                      </label>
                      <input
                        name="confirmPassword"
                        value={formData.confirmPassword}
                        onChange={handleChange}
                        type={showPassword ? "text" : "password"}
                        placeholder="Re-enter your password"
                        minLength={8}
                        required
                        className="w-full px-4 py-3 bg-[#F3EEE3]/60 border border-[#0B3022]/15 rounded-xl text-[#0B3022] placeholder-[#0B3022]/40 focus:outline-none focus:ring-2 focus:ring-[#D4A843] transition-colors text-sm"
                      />
                    </div>

                    <div className="flex gap-3 pt-2">
                      <button
                        type="button"
                        onClick={handleBack}
                        disabled={isSubmitting}
                        className="px-4 py-3.5 border border-[#0B3022]/20 rounded-full bg-[#F3EEE3] text-[#0B3022] hover:bg-[#0B3022]/10 transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="submit"
                        disabled={
                          isSubmitting ||
                          formData.password.length < 8 ||
                          formData.password !== formData.confirmPassword
                        }
                        className="flex-1 py-3.5 px-4 bg-[#D4A843] hover:bg-[#dfba59] text-[#0B3022] font-bold text-sm rounded-full transition-colors disabled:opacity-70 flex justify-center items-center gap-2 cursor-pointer shadow-md"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-[#0B3022]" />
                            <span>Creating Account...</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-4 h-4" />
                            <span>Create Account &amp; Continue</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>

                <p className="mt-4 text-center text-xs text-[#0B3022]/55">
                  By signing up, you agree to our{" "}
                  <Link
                    href="/terms"
                    className="underline decoration-[#D4A843] font-semibold text-[#0B3022]"
                  >
                    Terms of Service
                  </Link>
                  .
                </p>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-6 text-center animate-in zoom-in-95 duration-500 py-8">
                <div className="mx-auto w-20 h-20 bg-[#0B3022] rounded-full flex items-center justify-center mb-6">
                  <CheckCircle2 className="h-10 w-10 text-[#D4A843]" />
                </div>

                <h2 className="text-3xl font-bold text-[#0B3022] tracking-tight mb-2">
                  Check your{" "}
                  <span className="font-editorial italic font-normal">
                    email.
                  </span>
                </h2>
                <p className="text-[#0B3022]/70 text-sm mb-8 max-w-sm mx-auto">
                  We&apos;ve sent a verification link to{" "}
                  <span className="font-bold text-[#0B3022]">
                    {formData.email}
                  </span>
                  . Please verify to access your dashboard.
                </p>

                <button
                  disabled={isNavigatingLogin}
                  onClick={() => {
                    setIsNavigatingLogin(true);
                    const searchParams = new URLSearchParams(
                      window.location.search,
                    );
                    const nextParam =
                      searchParams.get("next") ||
                      (formData.inviteCode
                        ? `/invite/${formData.inviteCode.trim()}`
                        : null);
                    if (nextParam) {
                      router.push(
                        `/login?next=${encodeURIComponent(nextParam)}`,
                      );
                    } else {
                      router.push("/login");
                    }
                  }}
                  className="w-full max-w-sm mx-auto py-3.5 px-4 bg-[#0B3022] hover:bg-[#124532] disabled:opacity-75 text-[#F3EEE3] font-bold text-sm rounded-full transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isNavigatingLogin ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#D4A843]" />
                      <span>Opening Login...</span>
                    </>
                  ) : (
                    <span>Go to Login</span>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer Note */}
        <div className="relative z-10 mt-8 text-center text-xs font-mono text-[#0B3022]/60 tracking-wide">
          <span>
            &copy; {new Date().getFullYear()} Àjọṣe Technologies &bull; NDPR Compliant &bull; Automated Ajo Platform
          </span>
        </div>
      </div>
    </div>
  );
}
