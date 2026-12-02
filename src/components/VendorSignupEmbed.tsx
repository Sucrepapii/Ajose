"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Building2,
  ShieldCheck,
  CreditCard,
  Eye,
  EyeOff,
  CheckCircle2,
  Clock,
  ArrowRight,
  ArrowLeft,
  Loader2,
  FileBadge2,
} from "lucide-react";
import { createClient } from "@/utils/supabase/client";

interface ExistingVendor {
  id: string;
  business_name: string;
  slug: string;
  status: "pending" | "approved" | "suspended";
  cac_number?: string | null;
}

/**
 * Unified FlexSplit Vendor Sign-Up Form embedded directly inside /signup?type=vendor.
 * Uses CAC Registration Number (RC / BN / IT) instead of BVN.
 */
export function VendorSignupEmbed() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [existingVendor, setExistingVendor] = useState<ExistingVendor | null>(null);

  const [vendorStep, setVendorStep] = useState<1 | 2>(1);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Step 1: Account & Store Identity
  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState("gadgets");
  const [tagline, setTagline] = useState("");
  const [ownerFullName, setOwnerFullName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [password, setPassword] = useState("");

  // Step 2: CAC Verification (instead of BVN) & Corporate Settlement Bank
  const [cacNumber, setCacNumber] = useState("");
  const [address, setAddress] = useState("");
  const [branches, setBranches] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");

  useEffect(() => {
    fetch("/api/flexsplit/vendors/signup")
      .then((r) => r.json())
      .then((data) => {
        setAuthenticated(Boolean(data.authenticated));
        if (data.email) setContactEmail(data.email);
        setExistingVendor(data.vendor || null);
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (businessName.trim().length < 2) {
      toast.error("Please enter your business or store name.");
      return;
    }
    if (!authenticated && ownerFullName.trim().length < 2) {
      toast.error("Please enter the owner or manager's full name.");
      return;
    }
    if (!contactEmail.trim().includes("@")) {
      toast.error("Please enter a valid business email address.");
      return;
    }
    if (contactPhone.trim().length < 7) {
      toast.error("Please enter a valid phone / WhatsApp number.");
      return;
    }
    if (!authenticated && password.length < 8) {
      toast.error("Please choose a password of at least 8 characters.");
      return;
    }
    setVendorStep(2);
  };

  const handleVendorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCac = cacNumber.trim().toUpperCase();
    if (cleanCac.length < 5 || !/[0-9]{4,}/.test(cleanCac)) {
      toast.error("Please enter a valid CAC Registration Number (e.g., RC-123456 or BN-1234567).");
      return;
    }
    if (!bankName.trim() || accountNumber.length !== 10 || !accountName.trim()) {
      toast.error("Please provide your bank name, 10-digit account number, and account name.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/flexsplit/vendors/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: businessName.trim(),
          category,
          tagline: tagline.trim(),
          ownerFullName: ownerFullName.trim(),
          contactEmail: contactEmail.trim(),
          contactPhone: contactPhone.trim(),
          password: authenticated ? undefined : password,
          cacNumber: cleanCac,
          address: address.trim(),
          branches: branches.trim(),
          bankName: bankName.trim(),
          accountNumber,
          accountName: accountName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not complete vendor signup.");
        if (data.vendor) setExistingVendor(data.vendor);
        setSubmitting(false);
        return;
      }

      // Auto-sign in newly created vendor accounts so they land directly inside /dashboard/vendor
      if (data.accountCreated && !authenticated) {
        await supabase.auth.signInWithPassword({
          email: contactEmail.trim().toLowerCase(),
          password,
        });
      }

      toast.success("Vendor storefront registered with CAC! Welcome to Àjọṣe FlexSplit.");
      router.push("/dashboard/vendor");
      router.refresh();
    } catch {
      toast.error("Network error submitting vendor registration.");
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <div className="py-12 flex flex-col items-center justify-center gap-3 text-[#0B3022]/70">
        <Loader2 className="w-6 h-6 animate-spin text-[#0B3022]" />
        <p className="text-xs font-medium">Checking vendor registration status...</p>
      </div>
    );
  }

  if (existingVendor) {
    return (
      <div className="space-y-5 py-4">
        <div className="rounded-2xl bg-[#FAF7F0] border border-[#0B3022]/15 p-5 flex items-start gap-3">
          {existingVendor.status === "approved" ? (
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <Clock className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#D4A843]">
              Storefront Status: {existingVendor.status}
            </p>
            <h3 className="text-lg font-bold text-[#0B3022]">{existingVendor.business_name}</h3>
            {existingVendor.cac_number && (
              <p className="text-xs font-mono text-[#0B3022]/75">CAC: {existingVendor.cac_number}</p>
            )}
            <p className="text-xs text-[#0B3022]/70 pt-1">
              {existingVendor.status === "approved"
                ? "Your FlexSplit store is live! Manage products, set up buyers, and redeem vouchers in your Vendor Portal."
                : "Your CAC vendor application is under review. You can preview your Vendor Portal while we complete approval."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/dashboard/vendor"
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#0B3022] text-[#F3EEE3] font-bold px-5 py-3.5 text-sm hover:bg-[#134733]"
          >
            Open Vendor Portal <ArrowRight className="w-4 h-4 text-[#D4A843]" />
          </Link>
          <Link
            href="/flexsplit"
            className="inline-flex items-center justify-center rounded-full border border-[#0B3022]/20 px-5 py-3.5 text-sm font-bold text-[#0B3022]"
          >
            Browse FlexSplit
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Step pill */}
      <div className="flex justify-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#F3EEE3] border border-[#0B3022]/15">
          <span className="w-2 h-2 rounded-full bg-[#D4A843]" />
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0B3022]">
            Vendor Step {vendorStep} of 2:{" "}
            {vendorStep === 1 ? "Store & Account Info" : "CAC Verification & Bank"}
          </span>
        </div>
      </div>

      <div className="text-center space-y-1">
        <h2 className="text-2xl sm:text-3xl font-bold text-[#0B3022] tracking-tight">
          Register your{" "}
          <span className="font-editorial italic font-normal text-[#0B3022] underline decoration-[#D4A843] decoration-2 underline-offset-4">
            storefront.
          </span>
        </h2>
        <p className="text-xs text-[#0B3022]/70">
          Verified via <strong>CAC Registration Number</strong> — no personal BVN required.
        </p>
      </div>

      {authenticated && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Signed in as <strong>{contactEmail}</strong> — your store will link to this account.
          </span>
        </div>
      )}

      {vendorStep === 1 ? (
        <form onSubmit={handleNextStep} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#0B3022] mb-1">
                Business / Brand Name *
              </label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g., Lagos Tech Hub, Ebeano Supermarket, HomePower"
                className="w-full rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0]/50 px-3.5 py-2.5 text-base sm:text-sm text-[#0B3022] focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0B3022] mb-1">
                Store Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#0B3022] focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
              >
                <option value="gadgets">Phones, Laptops &amp; Gadgets</option>
                <option value="household">Home Appliances, Solar &amp; TVs</option>
                <option value="groceries">Supermarket &amp; Groceries (e.g. Ebeano)</option>
                <option value="events">Events &amp; VIP Tables</option>
                <option value="services">Services, Travel &amp; Auto</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0B3022] mb-1">
                Phone / WhatsApp *
              </label>
              <input
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="0801 234 5678"
                className="w-full rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0]/50 px-3.5 py-2.5 text-base sm:text-sm text-[#0B3022] focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
              />
            </div>

            {!authenticated && (
              <div>
                <label className="block text-xs font-bold text-[#0B3022] mb-1">
                  Owner / Contact Name *
                </label>
                <input
                  type="text"
                  required
                  value={ownerFullName}
                  onChange={(e) => setOwnerFullName(e.target.value)}
                  placeholder="e.g., Chukwuemeka Obi"
                  className="w-full rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0]/50 px-3.5 py-2.5 text-base sm:text-sm text-[#0B3022] focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                />
              </div>
            )}

            <div className={authenticated ? "sm:col-span-2" : ""}>
              <label className="block text-xs font-bold text-[#0B3022] mb-1">
                Business Email *
              </label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="orders@yourstore.com"
                className="w-full rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0]/50 px-3.5 py-2.5 text-base sm:text-sm text-[#0B3022] focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
              />
            </div>

            {!authenticated && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#0B3022] mb-1">
                  Create Vendor Portal Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0]/50 px-3.5 py-2.5 pr-11 text-base sm:text-sm text-[#0B3022] focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#0B3022]/60 hover:text-[#0B3022]"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#0B3022] mb-1">
                Short Store Tagline (Optional)
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g., Authentic iPhones & Appliances — Pay Small-Small with 60-Day Lock"
                className="w-full rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0]/50 px-3.5 py-2.5 text-base sm:text-sm text-[#0B3022] focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3.5 px-6 rounded-full bg-[#0B3022] hover:bg-[#134733] text-[#F3EEE3] font-bold text-sm transition flex items-center justify-center gap-2 min-h-[48px] shadow-md"
          >
            <span>Continue to CAC Verification</span>
            <ArrowRight className="w-4 h-4 text-[#D4A843]" />
          </button>
        </form>
      ) : (
        <form onSubmit={handleVendorSubmit} className="space-y-4">
          {/* CAC replaces BVN banner */}
          <div className="rounded-2xl bg-[#0B3022] text-[#F3EEE3] p-4 flex items-start gap-3">
            <FileBadge2 className="w-5 h-5 text-[#D4A843] shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold text-[#D4A843] uppercase tracking-wider">
                CAC Business Verification (No BVN Required)
              </p>
              <p className="text-[#F3EEE3]/85 leading-relaxed">
                Instead of personal BVN, Àjọṣe verifies FlexSplit merchants using your Corporate Affairs Commission (<strong>RC / BN / IT</strong>) Registration Number.
              </p>
            </div>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-[#0B3022] mb-1">
                CAC Registration Number (RC / BN / IT) *
              </label>
              <input
                type="text"
                required
                value={cacNumber}
                onChange={(e) => setCacNumber(e.target.value.toUpperCase())}
                placeholder="e.g., RC-1234567 or BN-3456789"
                className="w-full rounded-xl border-2 border-[#0B3022]/30 bg-[#FAF7F0] px-3.5 py-3 text-base sm:text-sm font-mono font-bold uppercase text-[#0B3022] focus:outline-none focus:ring-2 focus:ring-[#D4A843]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#0B3022] mb-1">
                  Primary Store Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="14 Admiralty Way, Lekki, Lagos"
                  className="w-full rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0]/50 px-3.5 py-2.5 text-base sm:text-sm text-[#0B3022]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0B3022] mb-1">
                  Branches (Optional, comma-separated)
                </label>
                <input
                  type="text"
                  value={branches}
                  onChange={(e) => setBranches(e.target.value)}
                  placeholder="Lekki, Ikeja GRA, VI"
                  className="w-full rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0]/50 px-3.5 py-2.5 text-base sm:text-sm text-[#0B3022]"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#0B3022]/10 space-y-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0B3022]/70">
                <CreditCard className="w-3.5 h-3.5 text-[#D4A843]" /> Corporate Settlement Bank Account
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0B3022] mb-1">Bank Name *</label>
                  <input
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="GTBank / Zenith"
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0]/50 px-3 py-2.5 text-base sm:text-sm text-[#0B3022]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0B3022] mb-1">10-Digit NUBAN *</label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="0123456789"
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0]/50 px-3 py-2.5 text-base sm:text-sm font-mono text-[#0B3022]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0B3022] mb-1">Account Name *</label>
                  <input
                    type="text"
                    required
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Business Ltd"
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0]/50 px-3 py-2.5 text-base sm:text-sm text-[#0B3022]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#FAF7F0] border border-[#0B3022]/10 p-3 text-[11px] text-[#0B3022]/80 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0B3022] shrink-0 mt-0.5" />
            <p>
              Àjọṣe acts strictly as a neutral installment &amp; escrow channel. Escrow fee is configurable between 0.5% – 2.0%.
            </p>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setVendorStep(1)}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#0B3022]/20 px-4 py-3.5 text-xs font-bold text-[#0B3022] hover:bg-[#FAF7F0] min-h-[48px]"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-3.5 px-6 rounded-full bg-[#D4A843] hover:bg-[#e1b853] text-[#0B3022] font-extrabold text-sm transition flex items-center justify-center gap-2 min-h-[48px] shadow-md disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Creating Vendor Storefront...
                </>
              ) : (
                <>
                  <Building2 className="w-4 h-4" /> Register Store with CAC →
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {!authenticated && (
        <p className="text-center text-xs text-[#0B3022]/65 pt-2">
          Already have a vendor account?{" "}
          <Link href="/login?next=/dashboard/vendor" className="font-bold text-[#0B3022] underline">
            Log in to Vendor Portal
          </Link>
        </p>
      )}
    </div>
  );
}
