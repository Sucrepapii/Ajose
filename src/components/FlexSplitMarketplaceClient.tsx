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
  AlertTriangle,
  Wallet,
  Calendar,
  Smartphone,
  Tv,
  ShoppingBasket,
  Ticket,
  Briefcase,
  Percent,
  Calculator,
  Truck,
  BadgeCheck,
  Link2,
  ArrowLeft,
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
import {
  DirectoryProduct,
  FLEXSPLIT_PRODUCT_DIRECTORY,
} from "@/utils/flexsplitProductDirectory";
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

const CATEGORY_TABS: Array<{ key: "all" | FlexSplitCategory; label: string; icon: any }> = [
  { key: "all", label: "All Products", icon: Sparkles },
  { key: "gadgets", label: "Phones & Gadgets", icon: Smartphone },
  { key: "household", label: "Appliances & Solar", icon: Tv },
  { key: "groceries", label: "Groceries & Ebeano", icon: ShoppingBasket },
  { key: "events", label: "Events & VIP", icon: Ticket },
  { key: "services", label: "Services", icon: Briefcase },
];

const HERO_PRESETS = [
  { label: "iPhone 16 Pro (256GB)", price: 1650000, category: "gadgets" as FlexSplitCategory },
  { label: "₦200,000 Ebeano Grocery Pass", price: 200000, category: "groceries" as FlexSplitCategory },
  { label: "3.5kVA Solar Inverter Bundle", price: 1450000, category: "household" as FlexSplitCategory },
  { label: "Haier Thermocool Fridge (280L)", price: 495000, category: "household" as FlexSplitCategory },
];

function getCategoryVisual(category: FlexSplitCategory) {
  switch (category) {
    case "gadgets":
      return {
        gradient: "from-[#0B3022] via-[#124532] to-[#1a5941]",
        Icon: Smartphone,
        accent: "Phones, Laptops & Tech",
      };
    case "household":
      return {
        gradient: "from-[#1B3A2F] via-[#264D3E] to-[#0B3022]",
        Icon: Tv,
        accent: "Home Appliances & Solar",
      };
    case "groceries":
      return {
        gradient: "from-[#2D4A22] via-[#1E3B1B] to-[#0B3022]",
        Icon: ShoppingBasket,
        accent: "Supermarket Vouchers & Bulk",
      };
    case "events":
      return {
        gradient: "from-[#3A2812] via-[#543A18] to-[#0B3022]",
        Icon: Ticket,
        accent: "Events & VIP Tables",
      };
    default:
      return {
        gradient: "from-[#0B3022] via-[#1c4434] to-[#2c5c46]",
        Icon: Briefcase,
        accent: "Services & Custom Goals",
      };
  }
}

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
  const [sortBy, setSortBy] = useState<"featured" | "price_asc" | "price_desc">("featured");
  const [catalogView, setCatalogView] = useState<"all" | "vendor" | "bank_goal">("all");
  const [vendors, setVendors] = useState<PublicVendor[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tablesMissing, setTablesMissing] = useState(false);

  // CDCare-style Hero Quick Calculator state
  const [calcPresetIdx, setCalcPresetIdx] = useState(0);
  const [calcFreq, setCalcFreq] = useState<"weekly" | "monthly">("weekly");
  const [calcPeriods, setCalcPeriods] = useState(8);

  // Auth user state (for prefill & solo login rule)
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);

  // Modal state: supports 'browse' (pick a product to save toward) -> 'configure' (choose weekly/monthly/squad schedule)
  const [modalOpen, setModalOpen] = useState(false);
  const [modalStage, setModalStage] = useState<"browse" | "configure">("configure");
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerCategory, setPickerCategory] = useState<"all" | FlexSplitCategory>("all");

  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);
  const [selectedDirectoryProduct, setSelectedDirectoryProduct] = useState<DirectoryProduct | null>(null);
  const [mode, setMode] = useState<FlexSplitMode>("solo");
  const [customTitle, setCustomTitle] = useState("");
  const [customProductUrl, setCustomProductUrl] = useState("");
  const [customCategory, setCustomCategory] = useState<FlexSplitCategory>("gadgets");
  const [customTarget, setCustomTarget] = useState("250000");
  const [installmentCount, setInstallmentCount] = useState(8);
  const [groupSlots, setGroupSlots] = useState(5);
  const [frequency, setFrequency] = useState<FlexSplitFrequency>("weekly");
  const [deadlineDays, setDeadlineDays] = useState(60);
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
        const metaName =
          data.user.user_metadata?.full_name ||
          [data.user.user_metadata?.first_name, data.user.user_metadata?.last_name]
            .filter(Boolean)
            .join(" ");
        if (metaName) setBuyerName(metaName);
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

  const sortedVendorItems = useMemo(() => {
    const arr = [...items];
    if (sortBy === "price_asc") arr.sort((a, b) => Number(a.price_naira) - Number(b.price_naira));
    else if (sortBy === "price_desc") arr.sort((a, b) => Number(b.price_naira) - Number(a.price_naira));
    return arr;
  }, [items, sortBy]);

  // Filtered built-in Nigerian Product Directory for Custom Product Goals (save toward any product -> pays to user's bank)
  const filteredDirectoryProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = FLEXSPLIT_PRODUCT_DIRECTORY.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.storeHint.toLowerCase().includes(q)
      );
    });
    if (sortBy === "price_asc") list.sort((a, b) => a.estimatedPriceNaira - b.estimatedPriceNaira);
    else if (sortBy === "price_desc") list.sort((a, b) => b.estimatedPriceNaira - a.estimatedPriceNaira);
    return list;
  }, [category, search, sortBy]);

  // Filtered products inside the "Browse a Product to Save Towards" modal picker
  const modalDirectoryMatches = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return FLEXSPLIT_PRODUCT_DIRECTORY.filter((p) => {
      if (pickerCategory !== "all" && p.category !== pickerCategory) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.storeHint.toLowerCase().includes(q)
      );
    });
  }, [pickerSearch, pickerCategory]);

  const modalVendorMatches = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return items.filter((it) => {
      if (pickerCategory !== "all" && it.category !== pickerCategory) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        (it.vendor?.business_name || "").toLowerCase().includes(q)
      );
    });
  }, [items, pickerSearch, pickerCategory]);

  const activeStoreVendor = vendorSlug ? vendors[0] || null : null;

  // Quick calculator derived values
  const activePreset = HERO_PRESETS[calcPresetIdx] || HERO_PRESETS[0];
  const calcTotals = calculateFlexSplitTotals(activePreset.price, 1.0, "customer");
  const calcPerPayment = Math.ceil(calcTotals.totalPayableNaira / Math.max(1, calcPeriods));

  const openCatalogPlanModal = (item: CatalogItem) => {
    setSelectedItem(item);
    setSelectedDirectoryProduct(null);
    setMode(item.allow_solo ? "solo" : "group_split");
    setFrequency("weekly");
    setInstallmentCount(Math.min(8, item.max_installments || 8));
    setGroupSlots(Math.min(5, item.max_group_size || 5));
    setDeadlineDays(Math.min(60, item.price_lock_days || 60));
    setCustomTitle("");
    setCustomProductUrl("");
    setConsentAccepted(false);
    setModalStage("configure");
    setModalOpen(true);
  };

  const openDirectoryProductModal = (
    product: DirectoryProduct,
    overrides?: { freq?: FlexSplitFrequency; count?: number }
  ) => {
    setSelectedItem(null);
    setSelectedDirectoryProduct(product);
    setMode(user ? "solo" : "group_split");
    setCustomTitle(product.title);
    setCustomProductUrl("");
    setCustomCategory(product.category);
    setCustomTarget(String(product.estimatedPriceNaira));
    const nextFreq = overrides?.freq || "weekly";
    const nextCount = overrides?.count || product.suggestedWeeks || 8;
    setFrequency(nextFreq);
    setInstallmentCount(nextCount);
    setGroupSlots(5);
    setDeadlineDays(
      Math.min(180, Math.max(14, nextFreq === "monthly" ? nextCount * 30 : nextCount * 7))
    );
    setConsentAccepted(false);
    setModalStage("configure");
    setModalOpen(true);
  };

  /**
   * Opens the Custom Product Goal modal directly in the "Browse & Pick a Product" stage
   * so users browse real products to save towards (instead of starting from a blank form).
   */
  const openBrowseProductGoalModal = () => {
    setSelectedItem(null);
    setSelectedDirectoryProduct(null);
    setPickerSearch("");
    setPickerCategory(category);
    setConsentAccepted(false);
    setModalStage("browse");
    setModalOpen(true);
  };

  const enterManualCustomProduct = () => {
    setSelectedItem(null);
    setSelectedDirectoryProduct(null);
    setMode(user ? "solo" : "group_split");
    setCustomTitle(pickerSearch.trim());
    setCustomProductUrl("");
    setCustomCategory(pickerCategory === "all" ? "gadgets" : pickerCategory);
    setCustomTarget("250000");
    setFrequency("weekly");
    setInstallmentCount(8);
    setGroupSlots(5);
    setDeadlineDays(60);
    setConsentAccepted(false);
    setModalStage("configure");
  };

  // CDCare-style quick duration options based on chosen frequency
  const durationOptions = useMemo(() => {
    const maxInst = selectedItem?.max_installments || 24;
    if (frequency === "monthly") {
      return [2, 3, 4, 6].filter((n) => n <= maxInst);
    }
    if (frequency === "biweekly") {
      return [2, 4, 6, 8].filter((n) => n <= maxInst);
    }
    return [4, 8, 12, 16].filter((n) => n <= maxInst);
  }, [frequency, selectedItem]);

  const selectFrequencyAndSyncWindow = (nextFreq: FlexSplitFrequency) => {
    setFrequency(nextFreq);
    const maxInst = selectedItem?.max_installments || 24;
    const maxLock = selectedItem?.price_lock_days || 180;
    const defaultCount =
      nextFreq === "monthly"
        ? Math.min(3, maxInst)
        : nextFreq === "biweekly"
        ? Math.min(4, maxInst)
        : Math.min(8, maxInst);
    setInstallmentCount(defaultCount);
    const daysPerStep =
      nextFreq === "monthly" ? 30 : nextFreq === "biweekly" ? 14 : nextFreq === "daily" ? 1 : 7;
    setDeadlineDays(Math.min(maxLock, Math.max(7, defaultCount * daysPerStep)));
  };

  const selectInstallmentCountAndSyncWindow = (count: number) => {
    setInstallmentCount(count);
    const maxLock = selectedItem?.price_lock_days || 180;
    const daysPerStep =
      frequency === "monthly" ? 30 : frequency === "biweekly" ? 14 : frequency === "daily" ? 1 : 7;
    setDeadlineDays(Math.min(maxLock, Math.max(7, count * daysPerStep)));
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
  const projectedCompletionDate = new Date(Date.now() + deadlineDays * 24 * 60 * 60 * 1000);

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
          title: customTitle.trim(),
          productUrl: customProductUrl.trim() || null,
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

      toast.success("Your Àjọṣe FlexSplit plan is live! Opening your installment tracker...");
      setModalOpen(false);
      router.push(`/flexsplit/${data.planCode}`);
    } catch {
      toast.error("Network error while creating your plan.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex-1 bg-[#F3EEE3]">
      {/* CDCARE-INSPIRED HERO + LIVE INSTALLMENT CALCULATOR */}
      <section className="relative overflow-hidden bg-[#0B3022] text-[#F3EEE3] px-4 sm:px-6 lg:px-8 pt-10 pb-14 sm:pt-14 sm:pb-18">
        <div className="absolute inset-0 opacity-20 pointer-events-none bg-[radial-gradient(circle_at_top_right,#D4A843,transparent_55%)]" />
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
                        : "Independent CAC-Registered Vendor"}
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
                    Àjọṣe coordinates installment tracking and PIN-protected escrow release only. Inspect your item or voucher before sharing your 6-digit Release PIN.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Left Copy */}
              <div className="lg:col-span-7 space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#D4A843]/20 border border-[#D4A843]/40 px-3.5 py-1.5 text-xs font-bold text-[#D4A843]">
                  <Percent className="w-3.5 h-3.5" />
                  0% Loan Interest • Pay Small-Small or Split with Squad
                </div>
                <h1 className="text-3xl sm:text-5xl font-serif font-bold leading-[1.1] tracking-tight">
                  Browse phones, appliances &amp; groceries —{" "}
                  <span className="text-[#D4A843]">pay small-small at zero interest.</span>
                </h1>
                <p className="text-sm sm:text-base text-[#F3EEE3]/85 max-w-xl leading-relaxed">
                  Pick any brand-new phone, laptop, solar inverter, fridge, AC, or monthly supermarket voucher (like Ebeano). Lock a vendor price OR save directly toward your own bank account to buy from any store you trust — solo or split with friends.
                </p>

                <div className="flex flex-wrap gap-3 pt-1">
                  <a
                    href="#catalog"
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#D4A843] text-[#0B3022] font-extrabold px-6 py-3.5 min-h-[46px] text-sm hover:bg-[#e1b853] transition shadow-lg"
                  >
                    Browse Products
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={openBrowseProductGoalModal}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 border border-white/25 text-[#F3EEE3] font-bold px-5 py-3.5 min-h-[46px] text-sm hover:bg-white/20 transition"
                  >
                    <Search className="w-4 h-4 text-[#D4A843]" />
                    Pick a Product to Save Towards
                  </button>
                  <Link
                    href="/signup?type=vendor"
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#D4A843]/45 text-[#D4A843] font-bold px-5 py-3.5 min-h-[46px] text-sm hover:bg-[#D4A843]/10 transition"
                  >
                    <Store className="w-4 h-4" />
                    Become a Vendor
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-[#F3EEE3]/75">
                  <span className="inline-flex items-center gap-1.5">
                    <BadgeCheck className="w-4 h-4 text-[#D4A843]" /> 0% Interest (0.5%–2% Escrow Fee)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#D4A843]" /> Optional 7-Day Grace
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#D4A843]" /> PIN-Protected Escrow Release
                  </span>
                </div>
              </div>

              {/* Right: CDCare-Style Live Installment Calculator Widget */}
              <div className="lg:col-span-5">
                <div className="rounded-3xl bg-[#FAF7F0] text-[#0B3022] p-5 sm:p-6 shadow-2xl border border-[#D4A843]/30 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0B3022]">
                      <Calculator className="w-4 h-4 text-[#D4A843]" /> Pay Small-Small Calculator
                    </span>
                    <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-bold">
                      0% Interest
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {HERO_PRESETS.map((p, idx) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setCalcPresetIdx(idx)}
                        className={`rounded-xl px-3 py-2 text-left border transition text-xs ${
                          calcPresetIdx === idx
                            ? "bg-[#0B3022] text-[#F3EEE3] border-[#0B3022] font-bold"
                            : "bg-white text-[#0B3022] border-[#0B3022]/15 hover:border-[#0B3022]/40 font-semibold"
                        }`}
                      >
                        <div className="truncate">{p.label}</div>
                        <div
                          className={`text-[11px] ${
                            calcPresetIdx === idx ? "text-[#D4A843]" : "text-[#0B3022]/60"
                          }`}
                        >
                          {formatNaira(p.price)}
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F3EEE3] border border-[#0B3022]/10">
                    <button
                      type="button"
                      onClick={() => {
                        setCalcFreq("weekly");
                        setCalcPeriods(8);
                      }}
                      className={`py-2 rounded-lg text-xs font-bold transition ${
                        calcFreq === "weekly" ? "bg-[#0B3022] text-[#F3EEE3]" : "text-[#0B3022]/70"
                      }`}
                    >
                      Pay Weekly
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCalcFreq("monthly");
                        setCalcPeriods(3);
                      }}
                      className={`py-2 rounded-lg text-xs font-bold transition ${
                        calcFreq === "monthly" ? "bg-[#0B3022] text-[#F3EEE3]" : "text-[#0B3022]/70"
                      }`}
                    >
                      Pay Monthly
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold text-[#0B3022]/75">
                      <span>Choose duration</span>
                      <span className="font-bold text-[#0B3022]">
                        {calcPeriods} {calcFreq === "weekly" ? "weeks" : "months"}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {(calcFreq === "weekly" ? [4, 8, 12, 16] : [2, 3, 4, 6]).map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setCalcPeriods(n)}
                          className={`py-2 rounded-xl text-xs font-bold border transition ${
                            calcPeriods === n
                              ? "bg-[#D4A843] text-[#0B3022] border-[#D4A843]"
                              : "bg-white text-[#0B3022] border-[#0B3022]/15"
                          }`}
                        >
                          {n} {calcFreq === "weekly" ? "wks" : "mos"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#0B3022] text-[#F3EEE3] p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-[#F3EEE3]/70">Your {calcFreq} payment</p>
                      <p className="text-2xl font-extrabold text-[#D4A843]">
                        {formatNaira(calcPerPayment)}
                        <span className="text-xs font-semibold text-[#F3EEE3]/75">
                          /{calcFreq === "weekly" ? "wk" : "mo"}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const matched =
                          FLEXSPLIT_PRODUCT_DIRECTORY.find((d) =>
                            d.title.toLowerCase().includes(activePreset.label.split(" ")[0].toLowerCase())
                          ) || {
                            id: "preset",
                            title: activePreset.label,
                            subtitle: "Save small-small and buy from your preferred store",
                            category: activePreset.category,
                            estimatedPriceNaira: activePreset.price,
                            storeHint: "Disburses to Your Verified Bank Account",
                            suggestedWeeks: calcPeriods,
                          };
                        openDirectoryProductModal(
                          {
                            ...matched,
                            title: activePreset.label,
                            estimatedPriceNaira: activePreset.price,
                            category: activePreset.category,
                          },
                          { freq: calcFreq, count: calcPeriods }
                        );
                      }}
                      className="rounded-xl bg-[#D4A843] text-[#0B3022] font-extrabold px-4 py-2.5 text-xs hover:bg-[#e1b853] transition shrink-0"
                    >
                      Save Towards This →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* CDCARE-STYLE 4-STEP HOW IT WORKS STRIP */}
      {!vendorSlug && (
        <section className="bg-white border-b border-[#0B3022]/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  step: "01",
                  title: "Browse & Pick Any Product",
                  desc: "Choose from vendor storefronts or our 20+ product catalog (phones, solar, appliances, Ebeano).",
                },
                {
                  step: "02",
                  title: "Pick Weekly or Monthly",
                  desc: "Spread cost over 4–16 weeks or 2–6 months with 0% loan interest (0.5%–2% escrow fee).",
                },
                {
                  step: "03",
                  title: "Pay Solo or Split with Squad",
                  desc: "Contribute via Paylode or Flutterwave, or share a squad link so friends split the bill.",
                },
                {
                  step: "04",
                  title: "Redeem or Cash Out to Bank",
                  desc: "Vendor items unlock a QR + 6-digit PIN pass; non-vendor product goals pay straight to your bank.",
                },
              ].map((s) => (
                <div key={s.step} className="flex items-start gap-3 p-2">
                  <div className="w-10 h-10 rounded-xl bg-[#0B3022] text-[#D4A843] flex items-center justify-center shrink-0 font-mono text-xs font-extrabold">
                    {s.step}
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-[#0B3022]">{s.title}</h3>
                    <p className="text-[11px] sm:text-xs text-[#0B3022]/70 mt-0.5 leading-relaxed">
                      {s.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* MAIN MARKETPLACE CONTENT */}
      <section id="catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
        {tablesMissing && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs sm:text-sm text-amber-950 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Database migration pending for live saving</p>
              <p className="text-xs mt-0.5 text-amber-900">
                You can browse our full product directory below right now! Run{" "}
                <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">
                  supabase/migrations/20261204_ajose_flexsplit.sql
                </code>{" "}
                in Supabase when ready to save live plans and seed vendor storefronts.
              </p>
            </div>
          </div>
        )}

        {/* CATEGORY PILLS + SEARCH, SOURCE FILTER & SORT */}
        {!vendorSlug && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {CATEGORY_TABS.map((tab) => {
                const active = category === tab.key;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setCategory(tab.key)}
                    className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-bold transition ${
                      active
                        ? "bg-[#0B3022] text-[#F3EEE3] shadow-sm"
                        : "bg-white text-[#0B3022] border border-[#0B3022]/15 hover:border-[#0B3022]/40"
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? "text-[#D4A843]" : "text-[#0B3022]/60"}`} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#0B3022]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search iPhone, fridge, AC, solar, MacBook, Ebeano..."
                  className="w-full rounded-xl border border-[#0B3022]/20 bg-white pl-10 pr-4 py-2.5 text-base sm:text-sm text-[#0B3022] placeholder:text-[#0B3022]/45 focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-1 rounded-xl bg-white border border-[#0B3022]/15 text-xs">
                  {[
                    { key: "all", label: "All Offers" },
                    { key: "vendor", label: "Vendor Stores" },
                    { key: "bank_goal", label: "Save to My Bank" },
                  ].map((v) => (
                    <button
                      key={v.key}
                      type="button"
                      onClick={() => setCatalogView(v.key as any)}
                      className={`px-3 py-1.5 rounded-lg font-bold transition ${
                        catalogView === v.key
                          ? "bg-[#0B3022] text-[#F3EEE3]"
                          : "text-[#0B3022]/70 hover:text-[#0B3022]"
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="rounded-xl border border-[#0B3022]/20 bg-white px-3 py-2 text-xs font-semibold text-[#0B3022]"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price_asc">Price: Low → High</option>
                  <option value="price_desc">Price: High → Low</option>
                </select>
                {user && (
                  <Link
                    href="/dashboard/flexsplit"
                    className="rounded-xl bg-[#0B3022] text-[#F3EEE3] px-3.5 py-2 text-xs font-bold hover:bg-[#134733] whitespace-nowrap"
                  >
                    My Plans →
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SECTION A: REGISTERED VENDOR CATALOG PRODUCTS (Price Lock + Escrow QR Voucher) */}
        {(vendorSlug || catalogView === "all" || catalogView === "vendor") &&
          (loading || sortedVendorItems.length > 0 || vendorSlug) && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#0B3022]">
                    {vendorSlug
                      ? "Storefront Installment Catalog"
                      : "Registered Vendor Offers (Price Lock + QR Voucher)"}
                  </h2>
                  <p className="text-xs text-[#0B3022]/65">
                    Lock exact store pricing with registered vendors and redeem in-store with your 6-digit PIN.
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#0B3022]/65">
                  {sortedVendorItems.length} vendor {sortedVendorItems.length === 1 ? "offer" : "offers"}
                </span>
              </div>

              {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-80 rounded-3xl bg-white/70 border border-[#0B3022]/10 animate-pulse"
                    />
                  ))}
                </div>
              ) : sortedVendorItems.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[#0B3022]/25 bg-white/80 p-8 text-center space-y-3">
                  <p className="text-sm font-bold text-[#0B3022]">
                    No vendor storefront listings match this filter yet.
                  </p>
                  <button
                    type="button"
                    onClick={openBrowseProductGoalModal}
                    className="inline-flex items-center gap-2 rounded-full bg-[#0B3022] text-[#F3EEE3] font-bold px-5 py-2.5 text-xs"
                  >
                    Browse Products to Save to Your Bank →
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {sortedVendorItems.map((item) => {
                    const maxWeeks = Math.min(12, Math.max(4, item.max_installments || 8));
                    const weeklyFrom = Math.ceil(Number(item.price_naira) / maxWeeks);
                    const visual = getCategoryVisual(item.category);
                    const VisualIcon = visual.Icon;

                    return (
                      <div
                        key={item.id}
                        className="group rounded-3xl border border-[#0B3022]/12 bg-white shadow-xs hover:shadow-lg hover:border-[#0B3022]/30 transition flex flex-col justify-between overflow-hidden"
                      >
                        <div>
                          <div
                            className={`relative h-36 bg-gradient-to-br ${visual.gradient} p-4 flex flex-col justify-between text-[#F3EEE3] overflow-hidden`}
                          >
                            {item.image_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.image_url}
                                alt={item.title}
                                className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:scale-105 transition-transform duration-500"
                              />
                            ) : (
                              <VisualIcon className="w-24 h-24 text-white/10 absolute -right-3 -bottom-3 rotate-12 group-hover:scale-110 transition-transform duration-500" />
                            )}

                            <div className="relative z-10 flex items-center justify-between gap-2">
                              <span className="rounded-full bg-[#D4A843] text-[#0B3022] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide">
                                0% Interest
                              </span>
                              <span className="rounded-full bg-black/35 backdrop-blur-xs border border-white/15 px-2.5 py-0.5 text-[10px] font-bold">
                                {item.price_lock_days}-Day Price Lock
                              </span>
                            </div>

                            <div className="relative z-10">
                              <span className="text-[11px] font-semibold text-[#F3EEE3]/85">
                                {item.item_type === "voucher" ? "Prepaid Shopping Pass" : visual.accent}
                              </span>
                            </div>
                          </div>

                          <div className="p-5 space-y-3">
                            <div>
                              <h3 className="text-base font-bold text-[#0B3022] leading-snug line-clamp-2">
                                {item.title}
                              </h3>
                              {item.subtitle && (
                                <p className="text-xs text-[#0B3022]/65 mt-1 line-clamp-1">
                                  {item.subtitle}
                                </p>
                              )}
                            </div>

                            {item.vendor && !vendorSlug && (
                              <Link
                                href={`/store/${item.vendor.slug}`}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B3022]/75 hover:text-[#0B3022] underline underline-offset-2"
                              >
                                <Store className="w-3.5 h-3.5 text-[#D4A843]" />
                                {item.vendor.business_name}
                              </Link>
                            )}

                            <div className="rounded-2xl bg-[#FAF7F0] border border-[#0B3022]/10 p-3.5 space-y-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-[11px] font-semibold text-[#0B3022]/65">
                                  Pay small-small from
                                </span>
                                <span className="text-lg font-extrabold text-emerald-800">
                                  {formatNaira(weeklyFrom)}
                                  <span className="text-[11px] font-bold text-emerald-700">/wk</span>
                                </span>
                              </div>
                              <div className="flex items-baseline justify-between gap-2 text-xs pt-1 border-t border-[#0B3022]/10">
                                <span className="text-[#0B3022]/60">Full vendor price</span>
                                <span className="font-bold text-[#0B3022]">
                                  {formatNaira(item.price_naira)}
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                              {item.allow_solo && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#0B3022]/6 px-2.5 py-1 font-semibold text-[#0B3022]">
                                  <User className="w-3 h-3" /> Solo
                                </span>
                              )}
                              {item.allow_group_split && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#D4A843]/20 px-2.5 py-1 font-semibold text-[#0B3022]">
                                  <Users className="w-3 h-3" /> Split up to {item.max_group_size}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="px-5 pb-5">
                          <button
                            type="button"
                            onClick={() => openCatalogPlanModal(item)}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#0B3022] text-[#F3EEE3] font-bold px-4 py-3 min-h-[44px] text-sm hover:bg-[#134733] transition"
                          >
                            Choose Payment Plan
                            <ArrowRight className="w-4 h-4 text-[#D4A843]" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        {/* SECTION B: BROWSABLE PRODUCT GOALS (Pick Any Product -> Save Small-Small -> Pays to YOUR Bank!) */}
        {!vendorSlug && (catalogView === "all" || catalogView === "bank_goal") && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-900 px-3 py-1 text-[11px] font-bold mb-1.5">
                  <Wallet className="w-3.5 h-3.5" /> Custom Product Goals • Disburses to Your Bank
                </div>
                <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#0B3022]">
                  Browse Products &amp; Save Towards Buying Anywhere
                </h2>
                <p className="text-xs text-[#0B3022]/70 max-w-2xl">
                  Pick any product below, adjust the price to match your preferred store (or paste a product link), and save weekly or monthly. Once 100% funded, funds go straight to your own verified bank account!
                </p>
              </div>
              <button
                type="button"
                onClick={openBrowseProductGoalModal}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0B3022]/25 bg-white px-4 py-2.5 min-h-[42px] text-xs font-bold text-[#0B3022] hover:bg-[#FAF7F0] shrink-0"
              >
                <Plus className="w-4 h-4 text-[#D4A843]" />
                Add Another Product / Link
              </button>
            </div>

            {filteredDirectoryProducts.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#0B3022]/25 bg-white/80 p-8 text-center space-y-3">
                <p className="text-sm font-bold text-[#0B3022]">
                  Didn&apos;t see &ldquo;{search}&rdquo; in our directory?
                </p>
                <p className="text-xs text-[#0B3022]/70">
                  You can still save toward it! Enter the product name, optional store link, and target price.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPickerSearch(search);
                    enterManualCustomProduct();
                    setModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0B3022] text-[#F3EEE3] font-bold px-5 py-2.5 text-xs"
                >
                  Save Towards &ldquo;{search || "Custom Product"}&rdquo; →
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredDirectoryProducts.map((product) => {
                  const weeklyFrom = Math.ceil(
                    product.estimatedPriceNaira / Math.max(4, product.suggestedWeeks)
                  );
                  const visual = getCategoryVisual(product.category);
                  const VisualIcon = visual.Icon;

                  return (
                    <div
                      key={product.id}
                      className="group rounded-3xl border border-[#0B3022]/12 bg-white shadow-xs hover:shadow-lg hover:border-[#0B3022]/30 transition flex flex-col justify-between overflow-hidden"
                    >
                      <div>
                        <div
                          className={`relative h-32 bg-gradient-to-br ${visual.gradient} p-4 flex flex-col justify-between text-[#F3EEE3] overflow-hidden`}
                        >
                          <VisualIcon className="w-20 h-20 text-white/12 absolute -right-2 -bottom-2 rotate-12 group-hover:scale-110 transition-transform duration-500" />
                          <div className="relative z-10 flex items-center justify-between gap-2">
                            <span className="rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-100 px-2.5 py-0.5 text-[10px] font-bold inline-flex items-center gap-1">
                              <Wallet className="w-3 h-3" /> Pays to Your Bank
                            </span>
                            <span className="rounded-full bg-[#D4A843] text-[#0B3022] px-2.5 py-0.5 text-[10px] font-extrabold">
                              0% Interest
                            </span>
                          </div>
                          <span className="relative z-10 text-[11px] font-medium text-[#F3EEE3]/80 truncate">
                            {product.storeHint}
                          </span>
                        </div>

                        <div className="p-5 space-y-3">
                          <div>
                            <h3 className="text-base font-bold text-[#0B3022] leading-snug line-clamp-2">
                              {product.title}
                            </h3>
                            <p className="text-xs text-[#0B3022]/65 mt-1 line-clamp-2">
                              {product.subtitle}
                            </p>
                          </div>

                          <div className="rounded-2xl bg-[#FAF7F0] border border-[#0B3022]/10 p-3.5 space-y-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[#0B3022]/65">
                                Save from ({product.suggestedWeeks} wks)
                              </span>
                              <span className="text-lg font-extrabold text-emerald-800">
                                {formatNaira(weeklyFrom)}
                                <span className="text-[11px] font-bold text-emerald-700">/wk</span>
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between gap-2 text-xs pt-1 border-t border-[#0B3022]/10">
                              <span className="text-[#0B3022]/60">Est. retail price (editable)</span>
                              <span className="font-bold text-[#0B3022]">
                                {formatNaira(product.estimatedPriceNaira)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="px-5 pb-5">
                        <button
                          type="button"
                          onClick={() => openDirectoryProductModal(product)}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#0B3022] text-[#F3EEE3] font-bold px-4 py-3 min-h-[44px] text-sm hover:bg-[#134733] transition"
                        >
                          Save Towards This Product
                          <ArrowRight className="w-4 h-4 text-[#D4A843]" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* REGISTERED VENDORS DIRECTORY STRIP */}
        {!vendorSlug && vendors.length > 0 && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-serif font-bold text-[#0B3022]">
                Registered Storefronts on FlexSplit
              </h2>
              <Link
                href="/signup?type=vendor"
                className="text-xs font-bold text-[#0B3022] underline underline-offset-4 hover:text-[#D4A843]"
              >
                Register your store (CAC) →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {vendors.map((v) => (
                <Link
                  key={v.id}
                  href={`/store/${v.slug}`}
                  className="group rounded-2xl border border-[#0B3022]/12 bg-white p-4 hover:border-[#0B3022]/40 hover:shadow-md transition flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EEE3] px-2.5 py-0.5 text-[11px] font-bold text-[#0B3022]">
                        <Building2 className="w-3 h-3 text-[#D4A843]" />
                        {CATEGORY_META[v.category]?.shortLabel || v.category}
                      </span>
                      <span className="text-[11px] font-semibold text-[#0B3022]/60">
                        {v.fee_pct}% escrow fee
                      </span>
                    </div>
                    <h3 className="font-bold text-base text-[#0B3022] group-hover:underline">
                      {v.business_name}
                    </h3>
                    {v.tagline && (
                      <p className="text-xs text-[#0B3022]/70 line-clamp-2">{v.tagline}</p>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-[#0B3022]/10">
                    <span className="text-[11px] text-[#0B3022]/60">
                      {v.tier === "enterprise" ? "Enterprise Partner" : "CAC Independent Vendor"}
                    </span>
                    <span className="font-bold text-[#0B3022] inline-flex items-center gap-1">
                      Shop Store <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* VENDOR SIGN-UP CTA BANNER -> DIRECT TO /signup?type=vendor (CAC) */}
        {!vendorSlug && (
          <div className="rounded-3xl bg-[#0B3022] text-[#F3EEE3] p-6 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-[#D4A843]">
                For Gadget Stores, Appliance Showrooms &amp; Supermarkets (e.g. Ebeano)
              </p>
              <h3 className="text-2xl sm:text-3xl font-serif font-bold">
                Close more big-ticket sales with zero credit risk.
              </h3>
              <p className="text-xs sm:text-sm text-[#F3EEE3]/80 leading-relaxed">
                Sign up as a FlexSplit merchant using your <strong>CAC Registration Number</strong> (no personal BVN required). Set up walk-in or WhatsApp buyers in 30 seconds and get paid after 100% funding &amp; PIN redemption.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/signup?type=vendor"
                className="inline-flex items-center gap-2 rounded-full bg-[#D4A843] text-[#0B3022] font-extrabold px-6 py-3.5 min-h-[46px] text-sm hover:bg-[#e1b853] transition shadow-md"
              >
                Register Your Store
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/dashboard/vendor"
                className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 text-[#F3EEE3] font-bold px-5 py-3.5 min-h-[46px] text-sm hover:bg-white/20 transition"
              >
                Vendor Portal
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* 2-STAGE PRODUCT BROWSER & PLAN CONFIGURATOR MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FAF7F0] text-[#0B3022] shadow-2xl border border-[#0B3022]/15">
            <div className="sticky top-0 z-10 bg-[#0B3022] text-[#F3EEE3] px-5 py-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#D4A843]">
                  {modalStage === "browse"
                    ? "Step 1 of 2 • Browse & Pick a Product"
                    : selectedItem
                    ? "Vendor Catalog FlexSplit"
                    : "Save Towards Product • Pays to Your Bank"}
                </p>
                <h3 className="text-base sm:text-lg font-bold truncate">
                  {modalStage === "browse"
                    ? "What product are you saving towards?"
                    : selectedItem
                    ? selectedItem.title
                    : customTitle || "Configure Your Product Plan"}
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

            {modalStage === "browse" ? (
              <div className="p-5 space-y-4">
                {/* Search + Category Pills inside picker */}
                <div className="relative">
                  <Search className="w-4 h-4 text-[#0B3022]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Search iPhone, MacBook, fridge, AC, solar, Ebeano, rent..."
                    className="w-full rounded-xl border border-[#0B3022]/20 bg-white pl-10 pr-4 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {CATEGORY_TABS.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setPickerCategory(t.key)}
                      className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition ${
                        pickerCategory === t.key
                          ? "bg-[#0B3022] text-[#F3EEE3]"
                          : "bg-white text-[#0B3022] border border-[#0B3022]/15"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Vendor Items (if any match) */}
                {modalVendorMatches.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B3022]/65">
                      Registered Vendor Products (Price Lock)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {modalVendorMatches.slice(0, 4).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openCatalogPlanModal(item)}
                          className="rounded-2xl bg-white border border-[#0B3022]/15 hover:border-[#0B3022] p-3.5 text-left transition flex flex-col justify-between gap-2"
                        >
                          <div>
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0B3022] bg-[#D4A843]/25 px-2 py-0.5 rounded-full">
                              <Store className="w-3 h-3" /> {item.vendor?.business_name || "Vendor"}
                            </span>
                            <p className="font-bold text-xs sm:text-sm text-[#0B3022] mt-1.5 line-clamp-2">
                              {item.title}
                            </p>
                          </div>
                          <div className="flex items-center justify-between text-xs pt-1 border-t border-[#0B3022]/10">
                            <span className="font-extrabold text-[#0B3022]">
                              {formatNaira(item.price_naira)}
                            </span>
                            <span className="font-bold text-emerald-700">Select →</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Browsable Product Directory (Save to Your Bank) */}
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B3022]/65">
                    Popular Products — Save &amp; Withdraw to Your Bank
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                    {modalDirectoryMatches.map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => openDirectoryProductModal(prod)}
                        className="rounded-2xl bg-white border border-[#0B3022]/15 hover:border-[#0B3022] p-3.5 text-left transition flex flex-col justify-between gap-2"
                      >
                        <div>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                            <Wallet className="w-3 h-3" /> Pays to Your Bank
                          </span>
                          <p className="font-bold text-xs sm:text-sm text-[#0B3022] mt-1.5 line-clamp-2">
                            {prod.title}
                          </p>
                          <p className="text-[11px] text-[#0B3022]/60 mt-0.5 truncate">
                            {prod.storeHint}
                          </p>
                        </div>
                        <div className="flex items-center justify-between text-xs pt-1 border-t border-[#0B3022]/10">
                          <span className="font-extrabold text-[#0B3022]">
                            {formatNaira(prod.estimatedPriceNaira)}
                          </span>
                          <span className="font-bold text-emerald-700">Save Towards →</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Manual / Paste External Store Link option */}
                <div className="rounded-2xl bg-[#0B3022]/5 border border-[#0B3022]/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs">
                    <p className="font-bold text-[#0B3022]">
                      Saving for a different product or saw one online?
                    </p>
                    <p className="text-[#0B3022]/70">
                      Enter the product name, paste the product link, and set your exact price.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={enterManualCustomProduct}
                    className="rounded-full bg-[#0B3022] text-[#F3EEE3] font-bold px-4 py-2.5 text-xs shrink-0 hover:bg-[#134733]"
                  >
                    Enter Custom Product →
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreatePlan} className="p-5 space-y-4">
                {/* Back to product browser strip */}
                {!selectedItem && (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-950">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="truncate">
                        <strong>Pays to Your Bank:</strong> Buy from{" "}
                        {selectedDirectoryProduct?.storeHint || "any store you choose"} at 100%.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModalStage("browse")}
                      className="inline-flex items-center gap-1 font-bold text-[#0B3022] underline shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Change Product
                    </button>
                  </div>
                )}

                {/* Solo vs Group Split */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={selectedItem ? !selectedItem.allow_solo : false}
                    onClick={() => setMode("solo")}
                    className={`rounded-xl p-3 text-left border transition min-h-[44px] ${
                      mode === "solo"
                        ? "bg-[#0B3022] text-[#F3EEE3] border-[#0B3022]"
                        : "bg-white text-[#0B3022] border-[#0B3022]/20"
                    } disabled:opacity-40`}
                  >
                    <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm">
                      <User className="w-4 h-4 text-[#D4A843]" /> Solo Installments
                    </div>
                    <p className={`text-[11px] mt-0.5 ${mode === "solo" ? "text-[#F3EEE3]/75" : "text-[#0B3022]/65"}`}>
                      Pay small-small yourself
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={selectedItem ? !selectedItem.allow_group_split : false}
                    onClick={() => setMode("group_split")}
                    className={`rounded-xl p-3 text-left border transition min-h-[44px] ${
                      mode === "group_split"
                        ? "bg-[#0B3022] text-[#F3EEE3] border-[#0B3022]"
                        : "bg-white text-[#0B3022] border-[#0B3022]/20"
                    } disabled:opacity-40`}
                  >
                    <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm">
                      <Users className="w-4 h-4 text-[#D4A843]" /> Group Split-Pay
                    </div>
                    <p className={`text-[11px] mt-0.5 ${mode === "group_split" ? "text-[#F3EEE3]/75" : "text-[#0B3022]/65"}`}>
                      Split cost with friends/family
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

                {/* Product Details (editable for directory/custom products; locked price for vendor catalog) */}
                {!selectedItem ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold mb-1">Product Name *</label>
                      <input
                        type="text"
                        required
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        placeholder="e.g., iPhone 16 Pro 256GB, Haier Thermocool Fridge..."
                        className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">
                        Target Price (₦) — Adjust to Your Store Quote
                      </label>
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
                        <option value="gadgets">Phones &amp; Gadgets</option>
                        <option value="household">Home Appliances &amp; Solar</option>
                        <option value="groceries">Groceries &amp; Ebeano</option>
                        <option value="services">Services / Rent / School Fees</option>
                        <option value="events">Event / VIP Table (Hard Deadline)</option>
                        <option value="custom">Other Custom Product</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold mb-1 flex items-center gap-1">
                        <Link2 className="w-3.5 h-3.5 text-[#D4A843]" />
                        Product / Store Link (Optional — Jumia, Slot, Instagram, etc.)
                      </label>
                      <input
                        type="url"
                        value={customProductUrl}
                        onChange={(e) => setCustomProductUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Optional Note (e.g., preferred color, branch, or squad name)
                    </label>
                    <input
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="e.g., Natural Titanium • Lekki Branch Pickup"
                      className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
                    />
                  </div>
                )}

                {/* CDCare-Style Frequency & Duration Selector */}
                {mode === "solo" ? (
                  <div className="space-y-3 rounded-2xl bg-white border border-[#0B3022]/12 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#0B3022]">Payment Frequency</span>
                      <span className="text-[11px] font-semibold text-emerald-700">0% Interest</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(["weekly", "biweekly", "monthly"] as FlexSplitFrequency[]).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => selectFrequencyAndSyncWindow(f)}
                          className={`py-2 rounded-xl text-xs font-bold capitalize border transition ${
                            frequency === f
                              ? "bg-[#0B3022] text-[#F3EEE3] border-[#0B3022]"
                              : "bg-[#FAF7F0] text-[#0B3022] border-[#0B3022]/15"
                          }`}
                        >
                          {f === "biweekly" ? "Bi-Weekly" : f}
                        </button>
                      ))}
                    </div>

                    {durationOptions.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-xs font-bold text-[#0B3022]">Select Duration</span>
                        <div className="grid grid-cols-4 gap-2">
                          {durationOptions.map((count) => (
                            <button
                              key={count}
                              type="button"
                              onClick={() => selectInstallmentCountAndSyncWindow(count)}
                              className={`py-2 rounded-xl text-xs font-bold border transition ${
                                installmentCount === count
                                  ? "bg-[#D4A843] text-[#0B3022] border-[#D4A843]"
                                  : "bg-white text-[#0B3022] border-[#0B3022]/15"
                              }`}
                            >
                              {count}{" "}
                              {frequency === "monthly"
                                ? "mos"
                                : frequency === "biweekly"
                                ? "×2w"
                                : "wks"}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold mb-1">Number of Squad Seats</label>
                      <input
                        type="number"
                        min={2}
                        max={selectedItem?.max_group_size || 50}
                        value={groupSlots}
                        onChange={(e) => setGroupSlots(Math.max(2, Number(e.target.value || 2)))}
                        className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Target Window (Days)</label>
                      <input
                        type="number"
                        min={3}
                        max={selectedItem?.price_lock_days || 180}
                        value={deadlineDays}
                        onChange={(e) => setDeadlineDays(Math.max(3, Number(e.target.value || 30)))}
                        className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm"
                      />
                    </div>
                  </div>
                )}

                {/* Buyer Contact */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">Your Full Name</label>
                    <input
                      type="text"
                      required
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="e.g., Adaobi Okafor"
                      className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm"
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
                      className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm"
                    />
                  </div>
                </div>

                {/* CDCare-Style Payment Schedule Breakdown */}
                <div className="rounded-2xl bg-[#0B3022] text-[#F3EEE3] p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-white/15">
                    <div>
                      <p className="text-[11px] text-[#F3EEE3]/70">
                        {mode === "group_split"
                          ? `Per Squad Seat (${divisor} seats)`
                          : `Each ${frequency} installment (${divisor}×)`}
                      </p>
                      <p className="text-xl font-extrabold text-[#D4A843]">
                        {formatNaira(perInstallmentPreview)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-[#F3EEE3]/70">Target Completion</p>
                      <p className="font-bold text-white">
                        {projectedCompletionDate.toLocaleDateString("en-NG", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#F3EEE3]/75">Product Target Price</span>
                    <span className="font-semibold">{formatNaira(previewTotals.targetAmountNaira)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#F3EEE3]/75">Loan Interest Rate</span>
                    <span className="font-bold text-emerald-300">0% (₦0)</span>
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
                  className="w-full rounded-full bg-[#D4A843] text-[#0B3022] font-extrabold py-3.5 min-h-[48px] text-sm hover:bg-[#e1b853] disabled:opacity-50 transition shadow-md"
                >
                  {submitting ? "Creating FlexSplit Plan..." : "Start Saving Towards Product →"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
