"use client";

import { useState } from "react";
import { ShieldAlert, ChevronDown, ChevronUp, CheckCircle2 } from "lucide-react";
import { FLEXSPLIT_AGREEMENT_TEXT, FLEXSPLIT_AGREEMENT_VERSION } from "@/utils/flexsplitShared";

interface FlexSplitLegalConsentBoxProps {
  vendorName?: string | null;
  payoutDestination?: "vendor" | "user_account";
  accepted: boolean;
  onChange: (checked: boolean) => void;
  alreadySigned?: boolean;
}

/**
 * Mandatory Neutral-Channel & Buyer Due-Diligence Agreement (unchecked by default).
 * Ensures every buyer explicitly acknowledges that Àjọṣe is strictly a neutral payment
 * channel and does not know, endorse, or guarantee independent vendors.
 */
export function FlexSplitLegalConsentBox({
  vendorName,
  payoutDestination = "vendor",
  accepted,
  onChange,
  alreadySigned = false,
}: FlexSplitLegalConsentBoxProps) {
  const [expanded, setExpanded] = useState(false);

  if (alreadySigned) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs text-emerald-900 flex items-start gap-2.5">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">
            Neutral Channel &amp; Buyer Due-Diligence Agreement signed ({FLEXSPLIT_AGREEMENT_VERSION})
          </p>
          <p className="text-emerald-800/80 mt-0.5">
            Your immutable acceptance timestamp is recorded on this FlexSplit plan.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-amber-300/90 bg-amber-50/90 p-4 text-[#0B3022] space-y-3">
      <div className="flex items-start gap-2.5">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-900">
              Mandatory Neutral Channel &amp; Due-Diligence Agreement
            </p>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B3022] underline underline-offset-2 hover:text-amber-900"
            >
              {expanded ? "Hide full terms" : "Read full terms"}
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
          <ul className="mt-2 space-y-1.5 text-xs text-[#0B3022]/90 list-disc pl-4">
            <li>
              <strong>Neutral Channel Only:</strong> Àjọṣe is strictly a payment &amp; installment coordination channel — not the seller, reseller, guarantor, or insurer.
            </li>
            {payoutDestination === "vendor" ? (
              <li>
                <strong>No Vendor Guarantee:</strong> Àjọṣe does not know, endorse, or guarantee{" "}
                <strong>{vendorName || "this vendor"}</strong>. I confirm I know this vendor independently and have done my own due diligence before paying.
              </li>
            ) : (
              <li>
                <strong>Custom Plan Payout:</strong> No vendor is attached to this plan; 100% funded balances disburse strictly to my own verified bank account.
              </li>
            )}
            <li>
              <strong>Escrow Release Protection:</strong> Never share your 6-digit Release PIN with a vendor until you have physically inspected and received your item or voucher.
            </li>
          </ul>
        </div>
      </div>

      {expanded && (
        <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed bg-white/90 border border-amber-200 rounded-lg p-3 max-h-48 overflow-y-auto text-[#0B3022]/85">
          {FLEXSPLIT_AGREEMENT_TEXT}
        </pre>
      )}

      <label className="flex items-start gap-3 cursor-pointer select-none rounded-lg bg-white/85 border border-amber-200/90 p-3 hover:bg-white transition">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-5 w-5 rounded border-amber-400 text-[#0B3022] focus:ring-[#0B3022] shrink-0"
        />
        <span className="text-xs leading-snug font-medium text-[#0B3022]">
          I confirm I have read and accept the <strong>Àjọṣe FlexSplit Neutral Channel &amp; Buyer Due-Diligence Agreement ({FLEXSPLIT_AGREEMENT_VERSION})</strong>. I understand Àjọṣe does not guarantee any vendor and I accept sole responsibility for my due diligence.
        </span>
      </label>
    </div>
  );
}
