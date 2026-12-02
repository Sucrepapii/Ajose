"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Store,
  CheckCircle2,
  ShieldCheck,
  Building2,
  CreditCard,
  ArrowRight,
  Clock,
  Sparkles,
} from "lucide-react";

interface ExistingVendor {
  id: string;
  business_name: string;
  slug: string;
  category: string;
  status: "pending" | "approved" | "suspended";
}

export function VendorSignupClient() {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [existingVendor, setExistingVendor] = useState<ExistingVendor | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState("gadgets");
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [branches, setBranches] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [cacNumber, setCacNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");

  useEffect(() => {
    fetch("/api/flexsplit/vendors/signup")
      .then((r) => r.json())
      .then((data) => {
        setAuthenticated(Boolean(data.authenticated));
        setExistingVendor(data.vendor || null);
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/flexsplit/vendors/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          category,
          tagline,
          description,
          address,
          branches,
          contactEmail,
          contactPhone,
          cacNumber,
          bankName,
          accountNumber,
          accountName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not submit vendor application.");
        if (data.vendor) setExistingVendor(data.vendor);
      } else {
        toast.success("Vendor storefront application submitted!");
        setExistingVendor(data.vendor);
      }
    } catch {
      toast.error("Network error submitting application.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex-1">
      {/* Header */}
      <section className="bg-[#0B3022] text-[#F3EEE3] px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="max-w-4xl mx-auto space-y-4">
          <Link
            href="/flexsplit"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4A843] hover:underline"
          >
            ← Back to Àjọṣe FlexSplit Marketplace
          </Link>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/40 px-3.5 py-1 text-xs font-semibold text-[#D4A843]">
            <Store className="w-3.5 h-3.5" /> Àjọṣe FlexSplit Vendor Onboarding
          </div>
          <h1 className="text-3xl sm:text-5xl font-serif font-bold leading-tight">
            Sell more gadgets, appliances &amp; groceries with{" "}
            <span className="text-[#D4A843]">zero credit risk.</span>
          </h1>
          <p className="text-sm sm:text-base text-[#F3EEE3]/80 max-w-2xl leading-relaxed">
            Whether you run a gadget store, solar/appliance showroom, major supermarket (like Ebeano), event brand, or service business — let customers pay small-small or split with friends. You only release goods after 100% funding and PIN verification.
          </p>
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {checking ? (
          <div className="h-64 rounded-3xl bg-white/70 animate-pulse" />
        ) : existingVendor ? (
          <div className="rounded-3xl bg-white border border-[#0B3022]/15 p-6 sm:p-8 space-y-5 shadow-sm">
            <div className="flex items-start gap-3">
              {existingVendor.status === "approved" ? (
                <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
              ) : (
                <Clock className="w-8 h-8 text-amber-600 shrink-0" />
              )}
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#D4A843]">
                  Vendor Profile Status: {existingVendor.status}
                </span>
                <h2 className="text-2xl font-serif font-bold text-[#0B3022]">
                  {existingVendor.business_name}
                </h2>
                <p className="text-xs sm:text-sm text-[#0B3022]/75">
                  {existingVendor.status === "approved"
                    ? "Your FlexSplit storefront is live! You can publish catalog items, set up buyers directly, and redeem customer vouchers."
                    : existingVendor.status === "pending"
                    ? "Your application is under review by Àjọṣe Operations. Once approved, you'll unlock your catalog, Set Up a Buyer link generator, and Voucher Redemption Desk."
                    : "Your storefront is currently suspended. Contact Àjọṣe Operations for assistance."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/dashboard/vendor"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B3022] text-[#F3EEE3] font-bold px-5 py-3 min-h-[44px] text-sm hover:bg-[#134733]"
              >
                Open Vendor Portal <ArrowRight className="w-4 h-4 text-[#D4A843]" />
              </Link>
              {existingVendor.status === "approved" && (
                <Link
                  href={`/store/${existingVendor.slug}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#0B3022]/20 bg-[#FAF7F0] text-[#0B3022] font-bold px-5 py-3 min-h-[44px] text-sm"
                >
                  View Public Storefront
                </Link>
              )}
            </div>
          </div>
        ) : !authenticated ? (
          <div className="rounded-3xl bg-white border border-[#0B3022]/15 p-8 text-center space-y-4 shadow-sm">
            <Sparkles className="w-10 h-10 text-[#D4A843] mx-auto" />
            <h2 className="text-2xl font-serif font-bold text-[#0B3022]">
              Sign in to Register Your Storefront
            </h2>
            <p className="text-sm text-[#0B3022]/75 max-w-md mx-auto">
              Vendor storefronts are tied directly to your verified Àjọṣe account so only you can manage your catalog, set up buyers, and redeem vouchers.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/login?next=/vendors/signup"
                className="rounded-xl bg-[#0B3022] text-[#F3EEE3] font-bold px-6 py-3 min-h-[44px] text-sm"
              >
                Log In to Continue
              </Link>
              <Link
                href="/signup?next=/vendors/signup"
                className="rounded-xl bg-[#D4A843] text-[#0B3022] font-bold px-6 py-3 min-h-[44px] text-sm"
              >
                Create Free Àjọṣe Account
              </Link>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-3xl bg-white border border-[#0B3022]/12 p-5 sm:p-8 shadow-sm space-y-6"
          >
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#0B3022]">
                Storefront &amp; Settlement Registration
              </h2>
              <p className="text-xs sm:text-sm text-[#0B3022]/70">
                Complete your business details below. Escrow fees are configured per tier between 0.5% – 2.0%.
              </p>
            </div>

            {/* Business Details */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0B3022]/70">
                <Building2 className="w-4 h-4 text-[#D4A843]" /> Business Identity
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">Business / Brand Name *</label>
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g., Lagos Tech Hub, Ebeano Supermarket, HomePower"
                    className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Primary Category *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  >
                    <option value="gadgets">Gadgets &amp; Electronics (Phones, Laptops, Consoles)</option>
                    <option value="household">Household Items, Solar &amp; Appliances</option>
                    <option value="groceries">Supermarket &amp; Grocery Vouchers (e.g. Ebeano)</option>
                    <option value="events">Events, Concerts &amp; VIP Tables</option>
                    <option value="services">Services, Travel, Education &amp; Auto</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold mb-1">Short Tagline</label>
                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="e.g., Authentic Apple & Samsung Gadgets — Pay Small-Small with 60-Day Price Lock"
                    className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold mb-1">Business Description</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Tell buyers what you sell, warranty terms, pickup/delivery options..."
                    className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Primary Store Address</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g., 14 Admiralty Way, Lekki Phase 1, Lagos"
                    className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Branches (comma-separated, optional)</label>
                  <input
                    type="text"
                    value={branches}
                    onChange={(e) => setBranches(e.target.value)}
                    placeholder="Lekki Phase 1, Ikeja GRA, Victoria Island"
                    className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Business Email *</label>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="orders@yourstore.com"
                    className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Business Phone / WhatsApp *</label>
                  <input
                    type="tel"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="0801 234 5678"
                    className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">CAC Registration Number (Optional)</label>
                  <input
                    type="text"
                    value={cacNumber}
                    onChange={(e) => setCacNumber(e.target.value)}
                    placeholder="RC / BN number"
                    className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
              </div>
            </div>

            {/* Bank Settlement */}
            <div className="space-y-4 pt-4 border-t border-[#0B3022]/10">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0B3022]/70">
                <CreditCard className="w-4 h-4 text-[#D4A843]" /> Escrow Settlement Bank Account
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">Bank Name *</label>
                  <input
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g., GTBank, Zenith, Access"
                    className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">10-Digit Account Number *</label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="0123456789"
                    className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Account Name *</label>
                  <input
                    type="text"
                    required
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Business Account Name"
                    className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#FAF7F0] border border-[#0B3022]/15 p-4 text-xs text-[#0B3022]/85 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#0B3022] shrink-0 mt-0.5" />
              <p>
                <strong>Neutral Channel Policy:</strong> Àjọṣe provides installment tracking and escrow coordination only. You remain solely responsible for item authenticity, pricing lock honors, warranty, and fulfillment upon valid Voucher + 6-digit PIN redemption.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#0B3022] text-[#F3EEE3] font-extrabold py-3.5 min-h-[48px] text-sm hover:bg-[#134733] disabled:opacity-50 transition shadow-md"
            >
              {submitting ? "Submitting Application..." : "Submit Vendor Application →"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
