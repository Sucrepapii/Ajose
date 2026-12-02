"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Search,
  Sparkles,
  Store,
  Users,
  User,
  ShieldCheck,
  Clock,
  ArrowRight,
  Plus,
  X,
  CheckCircle2,
  Building2,
  MapPin,
  Tag,
  AlertTriangle,
  Wallet,
  Calendar,
} from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import {
  CATEGORY_META,
  FLEXSPLIT_DEFAULT_CUSTOM_FEE_PCT,
  FlexSplitCategory,
  FlexSplitFrequency,
  FlexSplitMode,
  calculateFlexSplitTotals,
  formatNaira,
} from "@/utils/flexsplitShared";
import { FlexSplitLegalConsentBox } from "@/components/FlexSplitLegalConsentBox";

interface PublicVendor {
  id: string;
  business_name: string;
  slug: string;
  category: FlexSplitCategory;
  tier: "independent" | "enterprise";
  tagline?: string | null;
  description?: string | null;
  address?: string | null;
  branches?: string[] | null;
  fee_pct: number;
  fee_payer: "customer" | "vendor" | "split";
}

interface CatalogItem {
  id: string;
  vendor_id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  category: FlexSplitCategory;
  item_type: "product" | "voucher" | "event" | "service";
  image_url?: string | null;
  price_naira: number;
  min_deposit_pct: number;
  max_installments: number;
  price_lock_days: number;
  hard_deadline_at?: string | null;
  allow_solo: boolean;
  allow_group_split: boolean;
  max_group_size: number;
  is_featured: boolean;
  vendor: PublicVendor | null;
}

const CATEGORY_TABS: Array<{ key: "all" | FlexSplitCategory; label: string }> = [
  { key: "all", label: "All Categories" },
  { key: "gadgets", label: "Gadgets" },
  { key: "household", label: "Household" },
  { key: "groceries", label: "Groceries & Ebeano" },
  { key: "events", label: "Events" },
  { key: "services", label: "Services" },
];

export function FlexSplitMarketplaceClient({
  vendorSlug,
  initialCategory = "all",
}: {
  vendorSlug?: string;
  initialCategory?: "all" | FlexSplitCategory;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [category, setCategory] = useState<"all" | FlexSplitCategory>(initialCategory);
  const [search, setSearch] = useState("");
  const [vendors, setVendors] = useState<PublicVendor[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tablesMissing, setTablesMissing] = useState(false);

  // Auth user state (for prefill & solo login rule)
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);

  // Create Plan Modal state (either selected catalog item OR custom plan)
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);
  const [mode, setMode] = useState<FlexSplitMode>("solo");
  const [customTitle, setCustomTitle] = useState("");
  const [customCategory, setCustomCategory] = useState<FlexSplitCategory>("custom");
  const [customTarget, setCustomTarget] = useState("250000");
  const [installmentCount, setInstallmentCount] = useState(4);
  const [groupSlots, setGroupSlots] = useState(5);
  const [frequency, setFrequency] = useState<FlexSplitFrequency>("weekly");
  const [deadlineDays, setDeadlineDays] = useState(30);
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUser({ id: data.user.id, email: data.user.email });
        setBuyerEmail(data.user.email || "");
      }
    });
  }, [supabase]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (vendorSlug) params.set("vendorSlug", vendorSlug);
    else if (category !== "all") params.set("category", category);
    if (search.trim()) params.set("q", search.trim());

    fetch(`/api/flexsplit/catalog?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setTablesMissing(Boolean(data.tablesMissing));
        setVendors(data.vendors || []);
        setItems(data.items || []);
      })
      .catch(() => {
        if (active) toast.error("Could not load FlexSplit catalog right now.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [category, vendorSlug, search]);

  const activeStoreVendor = vendorSlug ? vendors[0] || null : null;

  const openCatalogPlanModal = (item: CatalogItem) => {
    setSelectedItem(item);
    setMode(item.allow_solo ? "solo" : "group_split");
    setInstallmentCount(Math.min(4, item.max_installments || 4));
    setGroupSlots(Math.min(5, item.max_group_size || 5));
    setDeadlineDays(Math.min(45, item.price_lock_days || 45));
    setCustomTitle("");
    setConsentAccepted(false);
    setModalOpen(true);
  };

  const openCustomPlanModal = () => {
    setSelectedItem(null);
    setMode(user ? "solo" : "group_split");
    setCustomTitle("");
    setCustomCategory("custom");
    setCustomTarget("250000");
    setInstallmentCount(4);
    setGroupSlots(5);
    setDeadlineDays(30);
    setConsentAccepted(false);
    setModalOpen(true);
  };

  // Live preview of server-calculated totals
  const previewTotals = useMemo(() => {
    if (selectedItem) {
      return calculateFlexSplitTotals(
        Number(selectedItem.price_naira),
        Number(selectedItem.vendor?.fee_pct ?? 1.5),
        selectedItem.vendor?.fee_payer || "customer"
      );
    }
    return calculateFlexSplitTotals(
      Math.max(0, Number(customTarget || 0)),
      FLEXSPLIT_DEFAULT_CUSTOM_FEE_PCT,
      "customer"
    );
  }, [selectedItem, customTarget]);

  const divisor = mode === "group_split" ? Math.max(2, groupSlots) : Math.max(1, installmentCount);
  const perInstallmentPreview = Math.ceil(previewTotals.totalPayableNaira / divisor);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === "solo" && !user) {
      toast.error("Please log in to start a Solo FlexSplit plan, or switch to Group Split-Pay.");
      router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }

    if (!consentAccepted) {
      toast.error("Please read and accept the Neutral Channel & Buyer Due-Diligence Agreement first.");
      return;
    }

    setSubmitting(true);
    try {
      const deadlineAt = selectedItem?.hard_deadline_at
        ? selectedItem.hard_deadline_at
        : new Date(Date.now() + deadlineDays * 24 * 60 * 60 * 1000).toISOString();

      const res = await fetch("/api/flexsplit/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          catalogItemId: selectedItem?.id || null,
          title: selectedItem ? customTitle.trim() : customTitle.trim(),
          category: selectedItem ? selectedItem.category : customCategory,
          targetAmountNaira: selectedItem ? Number(selectedItem.price_naira) : Number(customTarget),
          installmentCount,
          groupSlots,
          frequency,
          deadlineAt,
          buyerName: buyerName.trim(),
          buyerEmail: buyerEmail.trim(),
          buyerPhone: buyerPhone.trim(),
          consentAccepted: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not create FlexSplit plan.");
        setSubmitting(false);
        return;
      }

      toast.success("Your Àjọṣe FlexSplit plan is live! Redirecting to tracker...");
      setModalOpen(false);
      router.push(`/flexsplit/${data.planCode}`);
    } catch {
      toast.error("Network error while creating your plan.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex-1">
      {/* HERO BANNER */}
      <section className="relative overflow-hidden bg-[#0B3022] text-[#F3EEE3] px-4 sm:px-6 lg:px-8 pt-12 pb-14 sm:pt-16 sm:pb-20">
        <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(circle_at_top_right,#D4A843,transparent_55%)]" />
        <div className="max-w-7xl mx-auto relative z-10">
          {vendorSlug && activeStoreVendor ? (
            <div className="space-y-4">
              <Link
                href="/flexsplit"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4A843] hover:underline"
              >
                ← Back to Àjọṣe FlexSplit Marketplace
              </Link>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="space-y-2.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/40 px-3 py-1 text-xs font-semibold text-[#D4A843]">
                      <Store className="w-3.5 h-3.5" />
                      {activeStoreVendor.tier === "enterprise"
                        ? "Enterprise Retail Partner"
                        : "Independent Vendor — Buyer Due Diligence Applies"}
                    </span>
                    <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium">
                      {CATEGORY_META[activeStoreVendor.category]?.label || activeStoreVendor.category}
                    </span>
                  </div>
                  <h1 className="text-3xl sm:text-5xl font-serif font-bold tracking-tight">
                    {activeStoreVendor.business_name}
                  </h1>
                  {activeStoreVendor.tagline && (
                    <p className="text-base sm:text-lg text-[#F3EEE3]/85">
                      {activeStoreVendor.tagline}
                    </p>
                  )}
                  {activeStoreVendor.address && (
                    <p className="text-xs sm:text-sm text-[#F3EEE3]/70 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#D4A843] shrink-0" />
                      {activeStoreVendor.address}
                    </p>
                  )}
                </div>
                <div className="rounded-2xl bg-white/10 border border-white/15 p-4 text-xs space-y-1.5 max-w-sm">
                  <p className="font-bold text-[#D4A843] uppercase tracking-wider">
                    Neutral Channel Notice
                  </p>
                  <p className="text-[#F3EEE3]/85 leading-relaxed">
                    Àjọṣe facilitates installment tracking and escrow release for this storefront. Inspect your item or voucher before sharing your 6-digit Release PIN.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-8 space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/40 px-3.5 py-1.5 text-xs font-semibold text-[#D4A843]">
                  <Sparkles className="w-3.5 h-3.5" />
                  Àjọṣe FlexSplit • Zero-Debt Save-Now-Buy-Later &amp; Squad Split
                </div>
                <h1 className="text-3xl sm:text-5xl font-serif font-bold leading-tight tracking-tight">
                  Pay small-small for gadgets, groceries &amp; home essentials —{" "}
                  <span className="text-[#D4A843]">solo or with your squad.</span>
                </h1>
                <p className="text-sm sm:text-base text-[#F3EEE3]/85 max-w-2xl leading-relaxed">
                  Lock prices on phones, laptops, solar inverters, monthly supermarket vouchers (like Ebeano), VIP events, or create your own custom savings target that pays directly to your bank account. Zero loans, zero interest.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={openCustomPlanModal}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4A843] text-[#0B3022] font-bold px-5 py-3 min-h-[44px] text-sm hover:bg-[#e1b853] transition shadow-lg"
                  >
                    <Plus className="w-4 h-4" />
                    Create Custom FlexSplit Plan
                  </button>
                  <Link
                    href="/vendors/signup"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 border border-white/25 text-[#F3EEE3] font-semibold px-5 py-3 min-h-[44px] text-sm hover:bg-white/20 transition"
                  >
                    <Store className="w-4 h-4 text-[#D4A843]" />
                    Become a Vendor
                  </Link>
                  {user && (
                    <Link
                      href="/dashboard/flexsplit"
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4A843]/40 text-[#D4A843] font-semibold px-4 py-3 min-h-[44px] text-sm hover:bg-[#D4A843]/10 transition"
                    >
                      My FlexSplit Hub
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                </div>
              </div>

              <div className="lg:col-span-4 rounded-2xl bg-white/10 border border-white/15 p-5 space-y-3 text-xs">
                <p className="font-bold text-[#D4A843] uppercase tracking-wider text-[11px]">
                  How Àjọṣe FlexSplit Protects You
                </p>
                <div className="space-y-2.5 text-[#F3EEE3]/90">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#D4A843] shrink-0 mt-0.5" />
                    <p>
                      <strong>0.5% – 2% Escrow Fee:</strong> Transparent processing fee, zero hidden loan interest.
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-[#D4A843] shrink-0 mt-0.5" />
                    <p>
                      <strong>Optional 7-Day Grace:</strong> Need extra days on gadgets, household items, or groceries? Extend once by 7 days.
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Wallet className="w-4 h-4 text-[#D4A843] shrink-0 mt-0.5" />
                    <p>
                      <strong>Custom Plans → Your Bank:</strong> Plans without a vendor disburse 100% directly to your own verified bank account.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* MAIN CONTENT */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        {tablesMissing && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">FlexSplit database setup pending</p>
              <p className="text-xs mt-1 text-amber-900">
                Run <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">supabase/migrations/20261204_ajose_flexsplit.sql</code> in Supabase SQL Editor to seed sample vendors, grocery vouchers, and activate live FlexSplit plans.
              </p>
            </div>
          </div>
        )}

        {/* FILTER BAR & SEARCH */}
        {!vendorSlug && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {CATEGORY_TABS.map((tab) => {
                const active = category === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setCategory(tab.key)}
                    className={`whitespace-nowrap rounded-full px-4 py-2 min-h-[40px] text-xs sm:text-sm font-semibold transition ${
                      active
                        ? "bg-[#0B3022] text-[#F3EEE3] shadow-sm"
                        : "bg-white text-[#0B3022] border border-[#0B3022]/15 hover:border-[#0B3022]/40"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full md:w-72 shrink-0">
              <Search className="w-4 h-4 text-[#0B3022]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search gadgets, Ebeano, solar..."
                className="w-full rounded-xl border border-[#0B3022]/20 bg-white pl-10 pr-4 py-2.5 text-base sm:text-sm text-[#0B3022] placeholder:text-[#0B3022]/45 focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
              />
            </div>
          </div>
        )}

        {/* REGISTERED VENDORS DIRECTORY STRIP */}
        {!vendorSlug && vendors.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-serif font-bold text-[#0B3022]">
                Active FlexSplit Storefronts
              </h2>
              <Link
                href="/vendors/signup"
                className="text-xs font-bold text-[#0B3022] underline underline-offset-4 hover:text-[#D4A843]"
              >
                List your store →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {vendors.map((v) => (
                <Link
                  key={v.id}
                  href={`/store/${v.slug}`}
                  className="group rounded-2xl border border-[#0B3022]/12 bg-[#FAF7F0] p-4 hover:border-[#0B3022]/40 hover:shadow-md transition flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#0B3022]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0B3022]">
                        <Building2 className="w-3 h-3" />
                        {CATEGORY_META[v.category]?.shortLabel || v.category}
                      </span>
                      <span className="text-[11px] font-semibold text-[#0B3022]/65">
                        {v.fee_pct}% escrow fee
                      </span>
                    </div>
                    <h3 className="font-bold text-base text-[#0B3022] group-hover:text-[#0B3022]/80">
                      {v.business_name}
                    </h3>
                    {v.tagline && (
                      <p className="text-xs text-[#0B3022]/75 line-clamp-2">{v.tagline}</p>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-[#0B3022]/10">
                    <span className="text-[11px] text-[#0B3022]/65">
                      {v.tier === "enterprise" ? "Enterprise Partner" : "Independent Vendor"}
                    </span>
                    <span className="font-bold text-[#0B3022] inline-flex items-center gap-1">
                      Visit Store <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* CATALOG GRID */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg sm:text-xl font-serif font-bold text-[#0B3022]">
              {vendorSlug
                ? "Available Installment Products & Vouchers"
                : "Featured Products, Grocery Vouchers & Bundles"}
            </h2>
            <span className="text-xs text-[#0B3022]/65">
              {items.length} active {items.length === 1 ? "offer" : "offers"}
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-72 rounded-2xl bg-white/70 border border-[#0B3022]/10 animate-pulse"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#0B3022]/25 bg-white/70 p-8 sm:p-12 text-center space-y-4">
              <p className="text-base font-bold text-[#0B3022]">
                No matching catalog items yet.
              </p>
              <p className="text-xs sm:text-sm text-[#0B3022]/70 max-w-md mx-auto">
                Want to pay installmentally for something specific or split a bill with friends? Start a Custom FlexSplit Plan and withdraw directly to your own bank account when 100% funded!
              </p>
              <button
                type="button"
                onClick={openCustomPlanModal}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B3022] text-[#F3EEE3] font-bold px-5 py-3 min-h-[44px] text-sm hover:bg-[#134733] transition"
              >
                <Plus className="w-4 h-4 text-[#D4A843]" />
                Create Custom FlexSplit Plan
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {items.map((item) => {
                const installmentSample = Math.ceil(
                  Number(item.price_naira) / Math.min(4, item.max_installments || 4)
                );
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[#0B3022]/12 bg-white shadow-sm hover:shadow-md transition flex flex-col justify-between overflow-hidden"
                  >
                    <div className="p-5 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EEE3] px-2.5 py-1 text-[11px] font-bold text-[#0B3022]">
                          <Tag className="w-3 h-3 text-[#D4A843]" />
                          {item.item_type === "voucher"
                            ? "Shopping Voucher"
                            : CATEGORY_META[item.category]?.shortLabel || item.category}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                          {item.price_lock_days}-Day Lock
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base sm:text-lg font-bold text-[#0B3022] leading-snug">
                          {item.title}
                        </h3>
                        {item.subtitle && (
                          <p className="text-xs text-[#0B3022]/70 mt-1">{item.subtitle}</p>
                        )}
                      </div>

                      {item.vendor && !vendorSlug && (
                        <Link
                          href={`/store/${item.vendor.slug}`}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B3022]/80 hover:text-[#0B3022] underline underline-offset-2"
                        >
                          <Store className="w-3.5 h-3.5 text-[#D4A843]" />
                          {item.vendor.business_name}
                        </Link>
                      )}

                      <div className="rounded-xl bg-[#FAF7F0] border border-[#0B3022]/10 p-3.5 space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs text-[#0B3022]/65">Full Price</span>
                          <span className="text-lg font-extrabold text-[#0B3022]">
                            {formatNaira(item.price_naira)}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="text-[#0B3022]/65">Pay small-small from</span>
                          <span className="font-bold text-emerald-800">
                            {formatNaira(installmentSample)} × {Math.min(4, item.max_installments || 4)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {item.allow_solo && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#0B3022]/5 px-2 py-1 font-medium text-[#0B3022]">
                            <User className="w-3 h-3" /> Solo Installments
                          </span>
                        )}
                        {item.allow_group_split && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#D4A843]/15 px-2 py-1 font-medium text-[#0B3022]">
                            <Users className="w-3 h-3" /> Split up to {item.max_group_size}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-2">
                      <button
                        type="button"
                        onClick={() => openCatalogPlanModal(item)}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B3022] text-[#F3EEE3] font-bold px-4 py-3 min-h-[44px] text-sm hover:bg-[#134733] transition"
                      >
                        Start FlexSplit Plan
                        <ArrowRight className="w-4 h-4 text-[#D4A843]" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* VENDOR CTA BANNER */}
        {!vendorSlug && (
          <div className="rounded-3xl bg-[#0B3022] text-[#F3EEE3] p-6 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-[#D4A843]">
                For Gadget Stores, Supermarkets (e.g. Ebeano), Solar &amp; Appliance Vendors
              </p>
              <h3 className="text-2xl sm:text-3xl font-serif font-bold">
                Close more big-ticket sales with zero credit risk.
              </h3>
              <p className="text-xs sm:text-sm text-[#F3EEE3]/80 leading-relaxed">
                Let buyers save installmentally or split payments with friends via your own Àjọṣe FlexSplit storefront link. Set up walk-in or WhatsApp buyers in 30 seconds and get paid once 100% funded &amp; redeemed.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/vendors/signup"
                className="inline-flex items-center gap-2 rounded-xl bg-[#D4A843] text-[#0B3022] font-bold px-6 py-3.5 min-h-[44px] text-sm hover:bg-[#e1b853] transition"
              >
                Register Your Store
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/dashboard/vendor"
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/20 text-[#F3EEE3] font-semibold px-5 py-3.5 min-h-[44px] text-sm hover:bg-white/20 transition"
              >
                Vendor Portal
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* CREATE FLEXSPLIT PLAN MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FAF7F0] text-[#0B3022] shadow-2xl border border-[#0B3022]/15">
            <div className="sticky top-0 z-10 bg-[#0B3022] text-[#F3EEE3] px-5 py-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#D4A843]">
                  {selectedItem ? "Vendor Catalog FlexSplit" : "Custom FlexSplit Plan"}
                </p>
                <h3 className="text-base sm:text-lg font-bold truncate">
                  {selectedItem ? selectedItem.title : "Pay Small-Small or Split with Squad"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-2 hover:bg-white/10 transition shrink-0"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePlan} className="p-5 space-y-4">
              {/* Custom plan payout disclosure */}
              {!selectedItem && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-950 flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <p>
                    <strong>No Vendor Attached:</strong> When 100% funded, your custom FlexSplit balance disburses strictly to <strong>your own verified Àjọṣe bank account</strong>.
                  </p>
                </div>
              )}

              {/* Mode toggle */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={selectedItem ? !selectedItem.allow_solo : false}
                  onClick={() => setMode("solo")}
                  className={`rounded-xl p-3 text-left border transition min-h-[44px] ${
                    mode === "solo"
                      ? "bg-[#0B3022] text-[#F3EEE3] border-[#0B3022]"
                      : "bg-white text-[#0B3022] border-[#0B3022]/20 hover:border-[#0B3022]/50"
                  } disabled:opacity-40`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm">
                    <User className="w-4 h-4 text-[#D4A843]" /> Solo Installments
                  </div>
                  <p className={`text-[11px] mt-0.5 ${mode === "solo" ? "text-[#F3EEE3]/75" : "text-[#0B3022]/65"}`}>
                    Pay weekly/monthly yourself (login required)
                  </p>
                </button>

                <button
                  type="button"
                  disabled={selectedItem ? !selectedItem.allow_group_split : false}
                  onClick={() => setMode("group_split")}
                  className={`rounded-xl p-3 text-left border transition min-h-[44px] ${
                    mode === "group_split"
                      ? "bg-[#0B3022] text-[#F3EEE3] border-[#0B3022]"
                      : "bg-white text-[#0B3022] border-[#0B3022]/20 hover:border-[#0B3022]/50"
                  } disabled:opacity-40`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm">
                    <Users className="w-4 h-4 text-[#D4A843]" /> Group Split-Pay
                  </div>
                  <p className={`text-[11px] mt-0.5 ${mode === "group_split" ? "text-[#F3EEE3]/75" : "text-[#0B3022]/65"}`}>
                    Share link &amp; split evenly with friends
                  </p>
                </button>
              </div>

              {mode === "solo" && !user && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs text-amber-950">
                  Solo installment plans require an Àjọṣe account so we can track your schedule and send reminders.{" "}
                  <Link href="/login?next=/flexsplit" className="font-bold underline">
                    Log in or sign up →
                  </Link>
                </div>
              )}

              {/* Custom fields when no catalog item */}
              {!selectedItem ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold mb-1">What are you paying for?</label>
                    <input
                      type="text"
                      required
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="e.g., iPhone 16 Pro, Monthly Ebeano Groceries, Solar Inverter..."
                      className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">Target Amount (₦)</label>
                    <input
                      type="number"
                      required
                      min={5000}
                      max={50000000}
                      step={500}
                      value={customTarget}
                      onChange={(e) => setCustomTarget(e.target.value)}
                      className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">Category</label>
                    <select
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value as FlexSplitCategory)}
                      className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                    >
                      <option value="custom">Custom Personal Goal</option>
                      <option value="gadgets">Gadgets &amp; Tech</option>
                      <option value="household">Household &amp; Appliances</option>
                      <option value="groceries">Groceries &amp; Foodstuff</option>
                      <option value="services">Services / Rent / School Fees</option>
                      <option value="events">Event / VIP Table (Hard Deadline)</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Optional Note / Squad Name (e.g., &ldquo;Tunde&apos;s Birthday Gift&rdquo;)
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="Optional label for your plan"
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
              )}

              {/* Schedule Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {mode === "solo" ? (
                  <>
                    <div>
                      <label className="block text-xs font-bold mb-1">Installments</label>
                      <input
                        type="number"
                        min={1}
                        max={selectedItem?.max_installments || 24}
                        value={installmentCount}
                        onChange={(e) => setInstallmentCount(Math.max(1, Number(e.target.value || 1)))}
                        className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Frequency</label>
                      <select
                        value={frequency}
                        onChange={(e) => setFrequency(e.target.value as FlexSplitFrequency)}
                        className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                      >
                        <option value="weekly">Weekly</option>
                        <option value="biweekly">Bi-Weekly</option>
                        <option value="monthly">Monthly</option>
                        <option value="daily">Daily</option>
                        <option value="flexible">Flexible</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold mb-1">Number of Squad Seats / Contributors</label>
                    <input
                      type="number"
                      min={2}
                      max={selectedItem?.max_group_size || 50}
                      value={groupSlots}
                      onChange={(e) => setGroupSlots(Math.max(2, Number(e.target.value || 2)))}
                      className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold mb-1">Target Window (Days)</label>
                  <input
                    type="number"
                    min={3}
                    max={selectedItem?.price_lock_days || 180}
                    value={deadlineDays}
                    onChange={(e) => setDeadlineDays(Math.max(3, Number(e.target.value || 30)))}
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
              </div>

              {/* Contact info (needed for guest group splits or prefilled for logged-in users) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Your Full Name</label>
                  <input
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="e.g., Adaobi Okafor"
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Email (for Voucher &amp; PIN)</label>
                  <input
                    type="email"
                    required
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>
              </div>

              {/* Live Cost Breakdown */}
              <div className="rounded-2xl bg-[#0B3022] text-[#F3EEE3] p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#F3EEE3]/75">Target Principal</span>
                  <span className="font-semibold">{formatNaira(previewTotals.targetAmountNaira)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#F3EEE3]/75">
                    Àjọṣe Escrow / Processing Fee ({previewTotals.feePct}%)
                  </span>
                  <span className="font-semibold">{formatNaira(previewTotals.feeAmountNaira)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-white/15 text-sm font-bold text-[#D4A843]">
                  <span>Total Payable</span>
                  <span>{formatNaira(previewTotals.totalPayableNaira)}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#F3EEE3]/80 pt-1">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#D4A843]" />
                    {mode === "group_split" ? `Est. per seat (${divisor} seats)` : `Est. per ${frequency} installment`}
                  </span>
                  <span className="font-bold text-white">{formatNaira(perInstallmentPreview)}</span>
                </div>
              </div>

              {/* Mandatory Neutral Channel & Buyer Due-Diligence Agreement */}
              <FlexSplitLegalConsentBox
                vendorName={selectedItem?.vendor?.business_name}
                payoutDestination={selectedItem ? "vendor" : "user_account"}
                accepted={consentAccepted}
                onChange={setConsentAccepted}
              />

              <button
                type="submit"
                disabled={submitting || !consentAccepted}
                className="w-full rounded-xl bg-[#D4A843] text-[#0B3022] font-extrabold py-3.5 min-h-[48px] text-sm hover:bg-[#e1b853] disabled:opacity-50 transition shadow-md"
              >
                {submitting ? "Creating FlexSplit Plan..." : "Create Plan & Open Tracker →"}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
