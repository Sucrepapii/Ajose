import crypto from "crypto";
import {
  CATEGORY_META,
  FLEXSPLIT_AGREEMENT_TEXT,
  FLEXSPLIT_AGREEMENT_VERSION,
  FLEXSPLIT_DEFAULT_CUSTOM_FEE_PCT,
  FLEXSPLIT_GRACE_DAYS,
  FLEXSPLIT_MAX_FEE_PCT,
  FLEXSPLIT_MIN_FEE_PCT,
  FlexSplitCategory,
  FlexSplitFrequency,
  FlexSplitItemType,
  FlexSplitMode,
  calculateFlexSplitTotals,
  clampFeePct,
  formatNaira,
} from "@/utils/flexsplitShared";

export {
  CATEGORY_META,
  FLEXSPLIT_AGREEMENT_TEXT,
  FLEXSPLIT_AGREEMENT_VERSION,
  FLEXSPLIT_DEFAULT_CUSTOM_FEE_PCT,
  FLEXSPLIT_GRACE_DAYS,
  FLEXSPLIT_MAX_FEE_PCT,
  FLEXSPLIT_MIN_FEE_PCT,
  calculateFlexSplitTotals,
  clampFeePct,
  formatNaira,
};
export type { FlexSplitCategory, FlexSplitFrequency, FlexSplitItemType, FlexSplitMode };

export function getAgreementTextHash(): string {
  return crypto.createHash("sha256").update(FLEXSPLIT_AGREEMENT_TEXT).digest("hex");
}

export function generatePlanCode(prefix = "FX"): string {
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `AJ-${prefix}-${rand}`;
}

export function generateVoucherCredentials(): {
  voucherCode: string;
  voucherPin: string;
  voucherPinHash: string;
} {
  const codeRand = crypto.randomBytes(4).toString("hex").toUpperCase();
  const voucherCode = `AJOSE-FX-${codeRand}`;
  const voucherPin = String(100000 + crypto.randomInt(0, 900000));
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY || "ajose_flexsplit_voucher_salt";
  const voucherPinHash = crypto
    .createHash("sha256")
    .update(`${voucherCode}:${voucherPin}:${salt}`)
    .digest("hex");

  return { voucherCode, voucherPin, voucherPinHash };
}

export function verifyVoucherPin(voucherCode: string, pin: string, storedHash: string): boolean {
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY || "ajose_flexsplit_voucher_salt";
  const computed = crypto
    .createHash("sha256")
    .update(`${voucherCode}:${pin.trim()}:${salt}`)
    .digest("hex");
  return computed === storedHash;
}

export function slugifyVendorName(name: string): string {
  return String(name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/**
 * Generates scheduled installment rows for a solo plan OR seat slots for a group_split plan.
 */
export function buildInstallmentSchedule(params: {
  mode: FlexSplitMode;
  totalPayableNaira: number;
  count: number;
  frequency: FlexSplitFrequency;
  deadlineAt: Date;
  creatorName?: string;
}): Array<{
  slot_number: number;
  label: string;
  amount_due_naira: number;
  due_date: string;
}> {
  const count = Math.max(1, Math.min(100, Math.round(params.count)));
  const baseShare = Math.floor(params.totalPayableNaira / count);
  const remainder = params.totalPayableNaira - baseShare * count;

  const now = Date.now();
  const deadlineMs = params.deadlineAt.getTime();
  const stepMs =
    params.frequency === "daily"
      ? 24 * 60 * 60 * 1000
      : params.frequency === "weekly"
      ? 7 * 24 * 60 * 60 * 1000
      : params.frequency === "biweekly"
      ? 14 * 24 * 60 * 60 * 1000
      : params.frequency === "monthly"
      ? 30 * 24 * 60 * 60 * 1000
      : Math.max(24 * 60 * 60 * 1000, Math.floor((deadlineMs - now) / Math.max(1, count)));

  const rows: Array<{
    slot_number: number;
    label: string;
    amount_due_naira: number;
    due_date: string;
  }> = [];

  for (let i = 1; i <= count; i++) {
    const amount = i === 1 ? baseShare + remainder : baseShare;
    const computedDue =
      params.mode === "group_split"
        ? deadlineMs
        : Math.min(deadlineMs, now + (i - 1) * stepMs);

    rows.push({
      slot_number: i,
      label:
        params.mode === "group_split"
          ? i === 1 && params.creatorName
            ? `Seat #1 (${params.creatorName})`
            : `Squad Seat #${i}`
          : `Installment ${i} of ${count}`,
      amount_due_naira: amount,
      due_date: new Date(computedDue).toISOString(),
    });
  }

  return rows;
}
