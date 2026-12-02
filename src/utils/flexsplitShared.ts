export type FlexSplitCategory =
  | "gadgets"
  | "household"
  | "groceries"
  | "events"
  | "services"
  | "custom";

export type FlexSplitItemType = "product" | "voucher" | "event" | "service" | "custom";
export type FlexSplitMode = "solo" | "group_split";
export type FlexSplitFrequency = "daily" | "weekly" | "biweekly" | "monthly" | "flexible";

export const FLEXSPLIT_MIN_FEE_PCT = 0.5;
export const FLEXSPLIT_MAX_FEE_PCT = 2.0;
export const FLEXSPLIT_DEFAULT_CUSTOM_FEE_PCT = 1.0;
export const FLEXSPLIT_GRACE_DAYS = 7;

export const FLEXSPLIT_AGREEMENT_VERSION = "v1.0-2026-12";

/**
 * Mandatory Neutral-Channel & Buyer Due-Diligence Agreement.
 * Must be explicitly accepted before any first payment on any FlexSplit plan.
 */
export const FLEXSPLIT_AGREEMENT_TEXT = `ÀJỌṢẸ FLEXSPLIT NEUTRAL PAYMENT CHANNEL & BUYER DUE-DILIGENCE AGREEMENT (${FLEXSPLIT_AGREEMENT_VERSION})

1. NEUTRAL PAYMENT CHANNEL ONLY: Àjọṣe acts strictly as an independent payment facilitation, installment tracking, and escrow coordination channel. Àjọṣe is NOT the seller, reseller, manufacturer, distributor, guarantor, or insurer of any gadget, household item, grocery bundle, voucher, event, or service.

2. NO VENDOR GUARANTEE OR ENDORSEMENT: Àjọṣe does not know, endorse, inspect, or guarantee any independent vendor, nor does Àjọṣe warrant product authenticity, quality, availability, pricing stability, or fulfillment performance.

3. BUYER INDEPENDENT DUE DILIGENCE: By proceeding, I expressly confirm that I know this vendor independently (or selected this plan voluntarily), have conducted my own thorough due diligence, and accept sole responsibility for vendor selection and inspecting goods/services before releasing my Redemption Code/PIN.

4. FEES, 7-DAY GRACE & REFUND POLICY: I acknowledge the applicable Àjọṣe escrow/processing fee (0.5% – 2.0%). For gadgets, household items, groceries, and services, an optional 7-day grace extension is available past the target deadline before cancellation/refund. For hard-dated events, incomplete funds are refunded automatically after the event deadline minus non-refundable payment gateway processing fees. For Custom Plans with no vendor attached, 100% funded balances disburse strictly to my own verified bank account.`;

export function clampFeePct(
  rawFee?: number | null,
  fallback = FLEXSPLIT_DEFAULT_CUSTOM_FEE_PCT
): number {
  const num = Number(rawFee);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(
    FLEXSPLIT_MAX_FEE_PCT,
    Math.max(FLEXSPLIT_MIN_FEE_PCT, Math.round(num * 100) / 100)
  );
}

export function calculateFlexSplitTotals(
  targetAmountNaira: number,
  feePct: number,
  feePayer: "customer" | "vendor" | "split" = "customer"
) {
  const cleanTarget = Math.round(Number(targetAmountNaira));
  const cleanFeePct = clampFeePct(feePct);
  const fullFee = Math.round((cleanTarget * cleanFeePct) / 100);

  let customerFee = fullFee;
  if (feePayer === "vendor") customerFee = 0;
  else if (feePayer === "split") customerFee = Math.round(fullFee / 2);

  return {
    targetAmountNaira: cleanTarget,
    feePct: cleanFeePct,
    feeAmountNaira: customerFee,
    totalPayableNaira: cleanTarget + customerFee,
  };
}

export const CATEGORY_META: Record<
  FlexSplitCategory,
  { label: string; shortLabel: string; description: string; badge: string }
> = {
  gadgets: {
    label: "Gadgets & Tech",
    shortLabel: "Gadgets",
    description: "Phones, laptops, consoles & accessories with price lock",
    badge: "Gadgets",
  },
  household: {
    label: "Household & Power",
    shortLabel: "Household",
    description: "Solar inverters, smart TVs, appliances & furniture",
    badge: "Household",
  },
  groceries: {
    label: "Supermarkets & Groceries",
    shortLabel: "Groceries",
    description: "Monthly shopping vouchers (e.g. Ebeano) & bulk food hampers",
    badge: "Groceries",
  },
  events: {
    label: "Events & VIP Tables",
    shortLabel: "Events",
    description: "Concerts, Detty December VIP tables, cruises & group outings",
    badge: "Events",
  },
  services: {
    label: "Services & Bills",
    shortLabel: "Services",
    description: "Rent, school fees, travel tickets, weddings & auto care",
    badge: "Services",
  },
  custom: {
    label: "Custom Goal",
    shortLabel: "Custom",
    description: "Personal target or squad split — pays directly to your bank",
    badge: "Custom",
  },
};

export function formatNaira(amount: number | string | null | undefined): string {
  const n = Number(amount || 0);
  return `₦${Math.round(Number.isFinite(n) ? n : 0).toLocaleString("en-NG")}`;
}
