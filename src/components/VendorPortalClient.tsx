"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import QRCode from "qrcode";
import {
  Store,
  UserPlus,
  Package,
  QrCode,
  Copy,
  Check,
  Share2,
  ExternalLink,
  CheckCircle2,
  Clock,
  Plus,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import { CATEGORY_META, FlexSplitCategory, formatNaira } from "@/utils/flexsplitShared";

interface VendorProfile {
  id: string;
  business_name: string;
  slug: string;
  category: FlexSplitCategory;
  tier: "independent" | "enterprise";
  status: "pending" | "approved" | "suspended";
  fee_pct: number;
  fee_payer: "customer" | "vendor" | "split";
  bank_name?: string | null;
  account_number?: string | null;
  account_name?: string | null;
}

interface VendorCatalogItem {
  id: string;
  title: string;
  subtitle?: string | null;
  item_type: string;
  price_naira: number;
  max_installments: number;
  price_lock_days: number;
  allow_solo: boolean;
  allow_group_split: boolean;
  is_active: boolean;
}

interface VendorPlanRow {
  id: string;
  plan_code: string;
  initiated_by: "customer" | "vendor";
  mode: "solo" | "group_split";
  title: string;
  buyer_name: string;
  buyer_phone?: string | null;
  target_amount_naira: number;
  total_payable_naira: number;
  amount_paid_naira: number;
  status: string;
  deadline_at: string;
  created_at: string;
}

export function VendorPortalClient() {
  const [loading, setLoading] = useState(true);
  const [tablesMissing, setTablesMissing] = useState(false);
  const [vendor, setVendor] = useState<VendorProfile | null>(null);
  const [catalog, setCatalog] = useState<VendorCatalogItem[]>([]);
  const [plans, setPlans] = useState<VendorPlanRow[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"setup_buyer" | "catalog" | "redeem" | "orders">("setup_buyer");

  // Set Up a Buyer form state
  const [selectedCatalogId, setSelectedCatalogId] = useState("");
  const [buyerPlanTitle, setBuyerPlanTitle] = useState("");
  const [buyerPlanAmount, setBuyerPlanAmount] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerMode, setBuyerMode] = useState<"solo" | "group_split">("solo");
  const [buyerInstallments, setBuyerInstallments] = useState(4);
  const [buyerFrequency, setBuyerFrequency] = useState("weekly");
  const [buyerDeadlineDays, setBuyerDeadlineDays] = useState(45);
  const [creatingBuyerPlan, setCreatingBuyerPlan] = useState(false);
  const [generatedLink, setGeneratedLink] = useState<{ code: string; url: string; qr: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Add Catalog Item form state
  const [itemTitle, setItemTitle] = useState("");
  const [itemSubtitle, setItemSubtitle] = useState("");
  const [itemType, setItemType] = useState("product");
  const [itemPrice, setItemPrice] = useState("");
  const [itemMaxInst, setItemMaxInst] = useState(8);
  const [itemPriceLock, setItemPriceLock] = useState(60);
  const [addingItem, setAddingItem] = useState(false);

  // Redeem Voucher form state
  const [voucherCode, setVoucherCode] = useState("");
  const [voucherPin, setVoucherPin] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const [lastRedemption, setLastRedemption] = useState<any>(null);

  const loadVendorData = useCallback(async () => {
    try {
      const res = await fetch("/api/flexsplit/vendor", { cache: "no-store" });
      const data = await res.json();
      setTablesMissing(Boolean(data.tablesMissing));
      setVendor(data.vendor || null);
      setCatalog(data.catalog || []);
      setPlans(data.plans || []);
      setStats(data.stats || null);
    } catch {
      toast.error("Could not load Vendor Portal.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVendorData();
  }, [loadVendorData]);

  const handleCreateBuyerPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingBuyerPlan(true);
    try {
      const deadlineAt = new Date(Date.now() + buyerDeadlineDays * 24 * 60 * 60 * 1000).toISOString();
      const res = await fetch("/api/flexsplit/vendor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_buyer_plan",
          catalogItemId: selectedCatalogId || null,
          title: buyerPlanTitle.trim(),
          targetAmountNaira: selectedCatalogId ? undefined : Number(buyerPlanAmount),
          buyerName: buyerName.trim(),
          buyerEmail: buyerEmail.trim(),
          buyerPhone: buyerPhone.trim(),
          mode: buyerMode,
          installmentCount: buyerInstallments,
          groupSlots: buyerInstallments,
          frequency: buyerFrequency,
          deadlineAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not create buyer plan.");
      } else {
        const url = `${window.location.origin}/flexsplit/${data.planCode}`;
        const qr = await QRCode.toDataURL(url, { width: 220, margin: 2 });
        setGeneratedLink({ code: data.planCode, url, qr });
        toast.success(`Buyer plan ${data.planCode} created! Share link or QR with customer.`);
        setBuyerName("");
        setBuyerEmail("");
        setBuyerPhone("");
        setBuyerPlanTitle("");
        setBuyerPlanAmount("");
        await loadVendorData();
      }
    } catch {
      toast.error("Network error creating buyer plan.");
    } finally {
      setCreatingBuyerPlan(false);
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingItem(true);
    try {
      const res = await fetch("/api/flexsplit/vendor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_item",
          title: itemTitle.trim(),
          subtitle: itemSubtitle.trim(),
          itemType,
          priceNaira: Number(itemPrice),
          maxInstallments: itemMaxInst,
          priceLockDays: itemPriceLock,
          allowSolo: true,
          allowGroupSplit: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not publish catalog item.");
      } else {
        toast.success("Product/Voucher published to your FlexSplit storefront!");
        setItemTitle("");
        setItemSubtitle("");
        setItemPrice("");
        await loadVendorData();
      }
    } catch {
      toast.error("Network error adding item.");
    } finally {
      setAddingItem(false);
    }
  };

  const handleToggleItem = async (itemId: string, nextActive: boolean) => {
    try {
      const res = await fetch("/api/flexsplit/vendor", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_item", itemId, isActive: nextActive }),
      });
      if (res.ok) {
        toast.success(nextActive ? "Item activated" : "Item paused");
        await loadVendorData();
      }
    } catch {
      toast.error("Failed to update item.");
    }
  };

  const handleRedeemVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setRedeeming(true);
    setLastRedemption(null);
    try {
      const res = await fetch("/api/flexsplit/vendor/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voucherCode: voucherCode.trim(),
          pin: voucherPin.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Voucher verification failed.");
      } else {
        toast.success(data.message || "Voucher redeemed!");
        setLastRedemption(data.redemption);
        setVoucherCode("");
        setVoucherPin("");
        await loadVendorData();
      }
    } catch {
      toast.error("Network error verifying voucher.");
    } finally {
      setRedeeming(false);
    }
  };

  if (loading) {
    return <div className="h-64 rounded-3xl bg-white/70 animate-pulse" />;
  }

  if (tablesMissing) {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-950 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">FlexSplit database migration required</p>
          <p className="text-xs mt-1">
            Run <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">supabase/migrations/20261204_ajose_flexsplit.sql</code> in Supabase to enable the Vendor Portal.
          </p>
        </div>
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="rounded-3xl bg-white border border-[#0B3022]/15 p-8 sm:p-12 text-center space-y-4">
        <Store className="w-12 h-12 text-[#D4A843] mx-auto" />
        <h1 className="text-2xl font-serif font-bold text-[#0B3022]">
          Launch Your Àjọṣe FlexSplit Vendor Storefront
        </h1>
        <p className="text-sm text-[#0B3022]/75 max-w-lg mx-auto">
          Accept zero-risk installment &amp; group split payments for gadgets, household appliances, grocery vouchers (like Ebeano), events, or services.
        </p>
        <Link
          href="/signup?type=vendor"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0B3022] text-[#F3EEE3] font-bold px-6 py-3 min-h-[44px] text-sm"
        >
          Register Your Store (CAC) →
        </Link>
      </div>
    );
  }

  const isApproved = vendor.status === "approved";

  return (
    <div className="space-y-6">
      {/* Vendor Header */}
      <div className="rounded-3xl bg-[#0B3022] text-[#F3EEE3] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full uppercase ${
                isApproved
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                  : "bg-amber-400/20 text-amber-200 border border-amber-300/30"
              }`}
            >
              {vendor.status}
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full bg-white/10">
              {CATEGORY_META[vendor.category]?.label || vendor.category}
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full bg-[#D4A843]/20 text-[#D4A843] font-semibold">
              Escrow Fee: {vendor.fee_pct}% ({vendor.fee_payer} pays)
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold">{vendor.business_name}</h1>
          <p className="text-xs text-[#F3EEE3]/75">
            Settlement Account: {vendor.bank_name} • {vendor.account_number} ({vendor.account_name})
          </p>
        </div>

        {isApproved && (
          <Link
            href={`/store/${vendor.slug}`}
            target="_blank"
            className="inline-flex items-center gap-2 rounded-xl bg-[#D4A843] text-[#0B3022] font-bold px-4 py-3 min-h-[44px] text-xs sm:text-sm shrink-0"
          >
            Public Storefront <ExternalLink className="w-4 h-4" />
          </Link>
        )}
      </div>

      {!isApproved && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 text-xs sm:text-sm text-amber-950 flex items-start gap-2.5">
          <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <p>
            Your vendor account is currently <strong>{vendor.status}</strong>. Once approved by Àjọṣe Admin, you will be able to publish catalog items, set up buyers directly, and redeem vouchers.
          </p>
        </div>
      )}

      {/* KPI Cards */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-4">
            <p className="text-xs text-[#0B3022]/60 font-semibold">Active Buyer Plans</p>
            <p className="text-2xl font-extrabold text-[#0B3022] mt-1">{stats.activePlansCount}</p>
          </div>
          <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-4">
            <p className="text-xs text-[#0B3022]/60 font-semibold">Escrow Accruing</p>
            <p className="text-2xl font-extrabold text-[#0B3022] mt-1">
              {formatNaira(stats.activeEscrowNaira)}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-4">
            <p className="text-xs text-[#0B3022]/60 font-semibold">Ready to Redeem</p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">
              {stats.readyToRedeemCount}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#0B3022]/10 p-4">
            <p className="text-xs text-[#0B3022]/60 font-semibold">Total Settled</p>
            <p className="text-2xl font-extrabold text-[#0B3022] mt-1">
              {formatNaira(stats.settledNaira)}
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { key: "setup_buyer", label: "Set Up a Buyer", icon: UserPlus },
          { key: "redeem", label: "Redeem Voucher", icon: QrCode },
          { key: "catalog", label: `My Catalog (${catalog.length})`, icon: Package },
          { key: "orders", label: `Buyer Plans (${plans.length})`, icon: Store },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as any)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold transition ${
                active
                  ? "bg-[#0B3022] text-[#F3EEE3] shadow-sm"
                  : "bg-white text-[#0B3022] border border-[#0B3022]/15 hover:bg-[#FAF7F0]"
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? "text-[#D4A843]" : "text-[#0B3022]/60"}`} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SET UP A BUYER */}
      {activeTab === "setup_buyer" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateBuyerPlan}
            className="lg:col-span-7 rounded-3xl bg-white border border-[#0B3022]/12 p-5 sm:p-6 space-y-4 shadow-sm"
          >
            <div>
              <h2 className="text-lg font-serif font-bold text-[#0B3022]">
                Set Up a Walk-In or WhatsApp Buyer
              </h2>
              <p className="text-xs text-[#0B3022]/65">
                Generate a personal installment or squad split link in seconds. The buyer signs Àjọṣe&apos;s Neutral Channel Agreement before their first payment.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Select Catalog Item (Optional)</label>
              <select
                value={selectedCatalogId}
                onChange={(e) => setSelectedCatalogId(e.target.value)}
                className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3.5 py-2.5 text-base sm:text-sm"
              >
                <option value="">— Custom Invoice / Off-Catalog Item —</option>
                {catalog
                  .filter((c) => c.is_active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({formatNaira(c.price_naira)})
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={selectedCatalogId ? "sm:col-span-2" : ""}>
                <label className="block text-xs font-bold mb-1">
                  {selectedCatalogId ? "Optional Order Note" : "Item / Voucher Title *"}
                </label>
                <input
                  type="text"
                  required={!selectedCatalogId}
                  value={buyerPlanTitle}
                  onChange={(e) => setBuyerPlanTitle(e.target.value)}
                  placeholder={selectedCatalogId ? "e.g., Black Titanium 256GB" : "e.g., PlayStation 5 Slim Bundle"}
                  className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              {!selectedCatalogId && (
                <div>
                  <label className="block text-xs font-bold mb-1">Agreed Item Price (₦) *</label>
                  <input
                    type="number"
                    required
                    min={5000}
                    value={buyerPlanAmount}
                    onChange={(e) => setBuyerPlanAmount(e.target.value)}
                    placeholder="450000"
                    className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Buyer Full Name *</label>
                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Chinedu Eze"
                  className="w-full rounded-xl border border-[#0B3022]/20 px-3 py-2.5 text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Buyer Email *</label>
                <input
                  type="email"
                  required
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="buyer@email.com"
                  className="w-full rounded-xl border border-[#0B3022]/20 px-3 py-2.5 text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Buyer WhatsApp</label>
                <input
                  type="tel"
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="0801 234 5678"
                  className="w-full rounded-xl border border-[#0B3022]/20 px-3 py-2.5 text-base sm:text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Plan Type</label>
                <select
                  value={buyerMode}
                  onChange={(e) => setBuyerMode(e.target.value as any)}
                  className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3 py-2.5 text-base sm:text-sm"
                >
                  <option value="solo">Solo Installment</option>
                  <option value="group_split">Group Split</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {buyerMode === "group_split" ? "Seats" : "Installments"}
                </label>
                <input
                  type="number"
                  min={buyerMode === "group_split" ? 2 : 1}
                  max={24}
                  value={buyerInstallments}
                  onChange={(e) => setBuyerInstallments(Number(e.target.value || 4))}
                  className="w-full rounded-xl border border-[#0B3022]/20 px-3 py-2.5 text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Frequency</label>
                <select
                  value={buyerFrequency}
                  onChange={(e) => setBuyerFrequency(e.target.value)}
                  className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3 py-2.5 text-base sm:text-sm"
                >
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Bi-Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="flexible">Flexible</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Days Window</label>
                <input
                  type="number"
                  min={3}
                  max={180}
                  value={buyerDeadlineDays}
                  onChange={(e) => setBuyerDeadlineDays(Number(e.target.value || 45))}
                  className="w-full rounded-xl border border-[#0B3022]/20 px-3 py-2.5 text-base sm:text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!isApproved || creatingBuyerPlan}
              className="w-full rounded-xl bg-[#0B3022] text-[#F3EEE3] font-extrabold py-3.5 min-h-[48px] text-sm hover:bg-[#134733] disabled:opacity-40 transition"
            >
              {creatingBuyerPlan ? "Generating Buyer Plan..." : "Generate Instant Buyer Link & QR →"}
            </button>
          </form>

          {/* Generated Link & QR Panel */}
          <div className="lg:col-span-5 rounded-3xl bg-[#FAF7F0] border border-[#0B3022]/15 p-5 sm:p-6 flex flex-col justify-center items-center text-center space-y-4">
            {generatedLink ? (
              <>
                <span className="font-mono text-xs font-bold px-3 py-1 rounded-full bg-[#0B3022] text-[#D4A843]">
                  {generatedLink.code}
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={generatedLink.qr}
                  alt="Buyer FlexSplit QR"
                  className="w-48 h-48 rounded-2xl border border-[#0B3022]/15 bg-white p-2"
                />
                <p className="text-xs text-[#0B3022]/75 max-w-xs">
                  Let your customer scan this QR code in-store or send them the payment link on WhatsApp!
                </p>
                <div className="flex flex-wrap justify-center gap-2 w-full">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(generatedLink.url);
                      setCopiedLink(true);
                      toast.success("Buyer link copied!");
                      setTimeout(() => setCopiedLink(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#0B3022]/20 px-4 py-2.5 min-h-[42px] text-xs font-bold text-[#0B3022]"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    Copy Link
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const msg = `Hi! Here is your Àjọṣe FlexSplit installment link from ${vendor.business_name}. Tap to review terms and start paying small-small: ${generatedLink.url}`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B3022] text-[#F3EEE3] px-4 py-2.5 min-h-[42px] text-xs font-bold"
                  >
                    <Share2 className="w-4 h-4 text-[#D4A843]" />
                    Send via WhatsApp
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-3 py-8">
                <QrCode className="w-12 h-12 text-[#0B3022]/30 mx-auto" />
                <p className="font-bold text-sm text-[#0B3022]">Instant Buyer Link &amp; QR Preview</p>
                <p className="text-xs text-[#0B3022]/65 max-w-xs">
                  Fill out the form to create a FlexSplit link for a walk-in or WhatsApp customer. They&apos;ll see your brand, price lock, and installment schedule immediately.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: REDEEM VOUCHER DESK */}
      {activeTab === "redeem" && (
        <div className="max-w-xl rounded-3xl bg-white border border-[#0B3022]/12 p-5 sm:p-8 space-y-5 shadow-sm">
          <div className="space-y-1">
            <h2 className="text-xl font-serif font-bold text-[#0B3022]">
              In-Store / Delivery Voucher Redemption Desk
            </h2>
            <p className="text-xs sm:text-sm text-[#0B3022]/70">
              Enter the buyer&apos;s 100%-funded <code className="font-mono font-bold">AJOSE-FX-...</code> Voucher Code and their one-time 6-digit Release PIN to confirm handover and queue your settlement payout.
            </p>
          </div>

          <form onSubmit={handleRedeemVoucher} className="space-y-4">
            <div>
              <label className="block text-xs font-bold mb-1">Voucher Code *</label>
              <input
                type="text"
                required
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                placeholder="AJOSE-FX-A1B2C3D4"
                className="w-full rounded-xl border border-[#0B3022]/20 px-4 py-3 text-base sm:text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Buyer&apos;s 6-Digit Release PIN *</label>
              <input
                type="text"
                required
                maxLength={6}
                value={voucherPin}
                onChange={(e) => setVoucherPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                className="w-full rounded-xl border border-[#0B3022]/20 px-4 py-3 text-base sm:text-sm font-mono tracking-widest"
              />
            </div>

            <button
              type="submit"
              disabled={!isApproved || redeeming}
              className="w-full rounded-xl bg-[#D4A843] text-[#0B3022] font-extrabold py-3.5 min-h-[48px] text-sm hover:bg-[#e1b853] disabled:opacity-40 transition"
            >
              {redeeming ? "Verifying Voucher & PIN..." : "Verify & Release Escrow Settlement"}
            </button>
          </form>

          {lastRedemption && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-1.5 text-xs text-emerald-950">
              <div className="flex items-center gap-2 font-bold text-sm text-emerald-800">
                <CheckCircle2 className="w-5 h-5" /> Voucher Verified &amp; Redeemed!
              </div>
              <p>
                <strong>Order:</strong> {lastRedemption.title} ({lastRedemption.planCode})
              </p>
              <p>
                <strong>Buyer:</strong> {lastRedemption.buyerName}
              </p>
              <p>
                <strong>Net Payout Queued:</strong>{" "}
                <span className="font-extrabold text-emerald-800">
                  {formatNaira(lastRedemption.netSettlementNaira)}
                </span>
              </p>
            </div>
          )}

          <div className="rounded-xl bg-[#FAF7F0] p-3.5 text-xs text-[#0B3022]/75 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0B3022] shrink-0 mt-0.5" />
            <p>
              Only ask for the buyer&apos;s 6-digit PIN when you are ready to hand over the verified item, appliance, or supermarket shopping voucher.
            </p>
          </div>
        </div>
      )}

      {/* TAB 3: CATALOG MANAGEMENT */}
      {activeTab === "catalog" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddItem}
            className="lg:col-span-5 rounded-3xl bg-white border border-[#0B3022]/12 p-5 sm:p-6 space-y-3.5 shadow-sm h-fit"
          >
            <h2 className="text-lg font-serif font-bold text-[#0B3022] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#D4A843]" /> Add Product or Voucher
            </h2>
            <div>
              <label className="block text-xs font-bold mb-1">Title *</label>
              <input
                type="text"
                required
                value={itemTitle}
                onChange={(e) => setItemTitle(e.target.value)}
                placeholder="e.g., ₦150,000 Monthly Grocery Voucher"
                className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Subtitle</label>
              <input
                type="text"
                value={itemSubtitle}
                onChange={(e) => setItemSubtitle(e.target.value)}
                placeholder="e.g., 60-Day Price Lock • Redeem at any Lagos branch"
                className="w-full rounded-xl border border-[#0B3022]/20 px-3.5 py-2.5 text-base sm:text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Price (₦) *</label>
                <input
                  type="number"
                  required
                  min={5000}
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  placeholder="150000"
                  className="w-full rounded-xl border border-[#0B3022]/20 px-3 py-2.5 text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Offer Type</label>
                <select
                  value={itemType}
                  onChange={(e) => setItemType(e.target.value)}
                  className="w-full rounded-xl border border-[#0B3022]/20 bg-white px-3 py-2.5 text-base sm:text-sm"
                >
                  <option value="product">Physical Product</option>
                  <option value="voucher">Shopping Voucher</option>
                  <option value="service">Service Package</option>
                  <option value="event">Event / VIP Table</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Max Installments</label>
                <input
                  type="number"
                  min={1}
                  max={52}
                  value={itemMaxInst}
                  onChange={(e) => setItemMaxInst(Number(e.target.value || 8))}
                  className="w-full rounded-xl border border-[#0B3022]/20 px-3 py-2.5 text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Price Lock (Days)</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={itemPriceLock}
                  onChange={(e) => setItemPriceLock(Number(e.target.value || 60))}
                  className="w-full rounded-xl border border-[#0B3022]/20 px-3 py-2.5 text-base sm:text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={!isApproved || addingItem}
              className="w-full rounded-xl bg-[#0B3022] text-[#F3EEE3] font-bold py-3 min-h-[44px] text-sm disabled:opacity-40"
            >
              {addingItem ? "Publishing..." : "Publish to Storefront"}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {catalog.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#0B3022]/20 bg-white/70 p-8 text-center text-sm text-[#0B3022]/70">
                No catalog items published yet. Add your first product or shopping voucher!
              </div>
            ) : (
              catalog.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white border border-[#0B3022]/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#0B3022] truncate">{item.title}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          item.is_active ? "bg-emerald-100 text-emerald-800" : "bg-stone-200 text-stone-700"
                        }`}
                      >
                        {item.is_active ? "Active" : "Paused"}
                      </span>
                    </div>
                    <p className="text-xs text-[#0B3022]/65 mt-0.5">
                      {formatNaira(item.price_naira)} • Up to {item.max_installments} installments •{" "}
                      {item.price_lock_days}-day lock
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleItem(item.id, !item.is_active)}
                    className="rounded-xl border border-[#0B3022]/20 px-3.5 py-2 min-h-[40px] text-xs font-bold text-[#0B3022] hover:bg-[#FAF7F0] shrink-0"
                  >
                    {item.is_active ? "Pause Listing" : "Reactivate"}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: BUYER PLANS LEDGER */}
      {activeTab === "orders" && (
        <div className="rounded-3xl bg-white border border-[#0B3022]/12 overflow-hidden shadow-sm">
          {plans.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#0B3022]/70">
              No buyer plans started on your storefront yet. Use &ldquo;Set Up a Buyer&rdquo; to launch your first one!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F0] text-[#0B3022]/70 uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="px-4 py-3">Plan / Item</th>
                    <th className="px-4 py-3">Buyer</th>
                    <th className="px-4 py-3">Escrow Progress</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B3022]/10">
                  {plans.map((p) => {
                    const pct =
                      Number(p.total_payable_naira) > 0
                        ? Math.min(100, Math.round((Number(p.amount_paid_naira) / Number(p.total_payable_naira)) * 100))
                        : 0;
                    return (
                      <tr key={p.id} className="hover:bg-[#FAF7F0]/50">
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#0B3022]">{p.title}</p>
                          <p className="font-mono text-[11px] text-[#0B3022]/60">{p.plan_code}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0B3022]">{p.buyer_name}</p>
                          {p.buyer_phone && <p className="text-[11px] text-[#0B3022]/60">{p.buyer_phone}</p>}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#0B3022]">
                            {formatNaira(p.amount_paid_naira)} / {formatNaira(p.total_payable_naira)}
                          </p>
                          <p className="text-[11px] text-emerald-700 font-semibold">{pct}% funded</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-block rounded-full bg-[#F3EEE3] px-2.5 py-0.5 font-bold capitalize text-[#0B3022]">
                            {p.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/flexsplit/${p.plan_code}`}
                            target="_blank"
                            className="font-bold text-[#0B3022] underline hover:text-[#D4A843]"
                          >
                            Open →
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
