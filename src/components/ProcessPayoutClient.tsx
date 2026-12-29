"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { toast } from "sonner";
import { 
  Landmark, 
  ArrowRight, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldCheck, 
  Zap, 
  CalendarCheck, 
  Sparkles,
  Clock
} from "lucide-react";
import { HoldToConfirmButton } from "@/components/ui/HoldToConfirmButton";

type Member = any;
type Group = any;

export function ProcessPayoutClient({ 
  group, 
  receivingMember, 
  isAdmin,
  currentTurn: passedTurn,
  adminGroupCount = 1,
  customPlatformFeePct = null,
  isSettlementCleared = true,
  settlementRemainingHours = 0,
  clearanceTime = null,
}: { 
  group: Group; 
  receivingMember: Member | null; 
  isAdmin: boolean;
  currentTurn?: number;
  adminGroupCount?: number;
  customPlatformFeePct?: number | null;
  isSettlementCleared?: boolean;
  settlementRemainingHours?: number;
  clearanceTime?: string | null;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [isOpen, setIsOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSimulatingFailure, setIsSimulatingFailure] = useState(false);
  const [isConnectingSource, setIsConnectingSource] = useState(false);
  const [sourceAccount, setSourceAccount] = useState<any>(null);
  const [loadingSource, setLoadingSource] = useState(false);
  const [pendingSettlementBypass, setPendingSettlementBypass] = useState(false);

  useEffect(() => {
    if (isOpen) {
      let active = true;
      fetch("/api/admin/mono/disburse-source")
        .then((r) => r.json())
        .then((d) => {
          if (active && d.accounts && d.accounts.length > 0) {
            setSourceAccount(d.accounts[0]);
          }
        })
        .catch(() => {})
        .finally(() => { if (active) setLoadingSource(false); });
      return () => { active = false; };
    }
  }, [isOpen]);

  if (!isAdmin || !receivingMember) return null;

  const currentTurn = passedTurn || receivingMember?.payout_turn || group.current_turn || 1;
  const receivingUser = receivingMember.users;

  const getDisplayName = () => {
    const alias = receivingUser?.nickname ? `@${receivingUser.nickname}` : null;
    const legal = `${receivingUser?.first_name || ''} ${receivingUser?.last_name || ''}`.trim();
    if (legal && alias) return `${legal} (${alias})`;
    if (legal) return legal;
    if (alias) return alias;
    return `Saver #${receivingMember.payout_turn || receivingMember.user_id.substring(0, 4)}`;
  };

  const isWeekly = group.frequency === "weekly";
  const isDaily = group.frequency === "daily";
  const totalPool = group.contribution_amount * (group.max_members || 1);
  const adminCommissionPct = group.admin_commission_pct || 0;
  const adminFee = (adminCommissionPct / 100) * totalPool;

  // Volume Tier & SuperAdmin VIP Platform Fee Calculation:
  // - Weekly / Daily: 0% payout fee (automation convenience fee collected per transaction)
  // - Monthly:
  //    * SuperAdmin VIP Custom Rate: customPlatformFeePct (e.g. 1.0%, 1.5%, etc.)
  //    * > 10 Circles: 1.0% volume discount
  //    * 6 - 10 Circles: 1.5% volume discount
  //    * <= 5 Circles: 2.0% standard fee (capped at ₦10,000 max)
  // Monthly fee rate is resolved automatically at debit via Referral Tiers (2.0% down to 0.5%),
  // or via a Super Admin custom VIP rate (e.g. for organizers managing 6+ circles).
  const circleCount = adminGroupCount || 1;
  let effectiveFeePct = 2.0;
  let volumeTierLabel = "Standard Rate (2.0%, max ₦10k)";

  if (!isWeekly && !isDaily) {
    if (typeof customPlatformFeePct === "number" && customPlatformFeePct >= 0) {
      effectiveFeePct = customPlatformFeePct;
      volumeTierLabel = `VIP Custom Rate: ${customPlatformFeePct.toFixed(1)}% (max ₦10k)`;
    } else if (circleCount > 10) {
      volumeTierLabel = "Eligible for Power Rate: 1.0% (via Support)";
    } else if (circleCount >= 6) {
      volumeTierLabel = "Eligible for Pro Rate: 1.5% (via Support)";
    }
  }

  // Platform fee is ₦0 across all frequencies at payout time because platform charges 
  // are collected incrementally during auto-debit (Daily: ₦100, Weekly: ₦300, Monthly: 2% / custom rate),
  // ensuring the turn collector receives 100% of their rotational pot complete!
  const platformFee = 0;
  const payoutAmount = Math.max(0, totalPool - adminFee);

  // 1-Click Connect Mono Disburse Source Mandate for Hands-Free Autonomous Payouts
  const handleConnectDisburseSource = async () => {
    setIsConnectingSource(true);
    const toastId = toast.loading("Generating Mono Disburse Mandate activation link...");
    try {
      const res = await fetch("/api/admin/mono/disburse-source", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountNumber: "0453548568",
          bankCode: "035" // Wema Bank
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate mandate link");
      }
      if (data.activationUrl) {
        toast.success("Opening Mono authorization widget! Complete the ₦50 test transfer to activate zero-click payouts.", { id: toastId, duration: 6000 });
        window.open(data.activationUrl, "_blank");
      } else {
        toast.error("Could not retrieve mandate activation URL.", { id: toastId });
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to connect disburse source.", { id: toastId });
    } finally {
      setIsConnectingSource(false);
    }
  };

  // Execute Payout (either automated via Mono or manual direct bank transfer by admin)
  const handleProcessPayout = async (method: "mono" | "manual_bank_transfer" = "mono", forceBypass: boolean = false) => {
    if (method === "mono" && !isSettlementCleared && !forceBypass) {
      setPendingSettlementBypass(true);
      return;
    }

    setIsProcessing(true);
    setPendingSettlementBypass(false);

    try {
      const res = await fetch("/api/groups/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId: group.id,
          currentTurn,
          method,
          forceBypassSettlement: forceBypass,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to process payout.");
      }

      toast.success(data.message || `Turn ${currentTurn} payout of ₦${payoutAmount.toLocaleString()} completed!`);
      setIsOpen(false);
      router.refresh();
      
    } catch (err: any) {
      toast.error(err.message || "Failed to process payout.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Simulate Failed Admin Auto-Debit for transparency validation
  const handleSimulateFailedAdminDebit = async () => {
    setIsSimulatingFailure(true);

    try {
      await new Promise(resolve => setTimeout(resolve, 1200));

      const { error: txError } = await supabase
        .from('transactions')
        .insert({
          membership_id: receivingMember.id,
          amount: payoutAmount,
          type: 'payout',
          status: 'failed',
          cycle_turn: currentTurn
        });

      if (txError) console.warn("Notice logging failed transaction:", txError);

      const { data: allMembers } = await supabase
        .from('memberships')
        .select('user_id')
        .eq('group_id', group.id);

      if (allMembers && allMembers.length > 0) {
        const notifs = allMembers.map(m => ({
          user_id: m.user_id,
          title: "⚠️ ADMIN AUTO-DEBIT FAILED",
          message: `The automated payout debit from Admin's settlement account failed for Turn ${currentTurn}. Insufficient funds. Admin must fund account to retry.`,
          type: 'error'
        }));
        await supabase.from('notifications').insert(notifs);
      }

      toast.error("Admin auto-debit failed! High-priority disruption alert published to all group members.");
      setIsOpen(false);
      router.refresh();

    } catch (err: any) {
      toast.error(err.message || "Failed to simulate failure.");
    } finally {
      setIsSimulatingFailure(false);
    }
  };

  return (
    <>
      <button 
        onClick={() => setIsOpen(true)}
        className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all shadow-sm flex items-center gap-1.5 cursor-pointer ${
          isDaily 
            ? "bg-[#C5A059] hover:bg-[#b08d47] text-[#0B3022]" 
            : "bg-[#0B3022] hover:bg-[#0B3022]/90 text-[#C5A059]"
        }`}
      >
        {isDaily ? (
          <>
            <CalendarCheck className="h-3.5 w-3.5 text-[#0B3022]" />
            Disburse Turn {currentTurn}
          </>
        ) : (
          <>
            <Zap className="h-3.5 w-3.5 text-[#C5A059]" />
            Auto-Payout (Turn {currentTurn})
          </>
        )}
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white border border-gray-200 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="p-6 border-b border-gray-100 text-center bg-[#FDFBF7] relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-[#C5A059]"></div>
              <div className="mx-auto w-12 h-12 bg-[#0B3022]/5 border border-[#0B3022]/10 rounded-2xl flex items-center justify-center mb-3">
                {isDaily ? (
                  <CalendarCheck className="h-6 w-6 text-[#0B3022]" />
                ) : (
                  <Landmark className="h-6 w-6 text-[#0B3022]" />
                )}
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#C5A059]/15 border border-[#C5A059]/30 text-[#0B3022] text-[10px] font-bold uppercase tracking-wider mb-2">
                {isDaily ? "Daily Ajo • Admin-Directed Payout" : isWeekly ? "Weekly Ajo • Instant Payout" : "Monthly Ajo • Standard Payout"}
              </div>
              <h2 className="text-xl font-bold text-[#0B3022]">
                {isDaily ? "Admin Payout Disbursement" : "Automated Payout Engine"}
              </h2>
              <p className="text-xs text-[#1F2937]/70 font-medium mt-1">
                Turn {currentTurn} Recipient: <strong className="text-[#0B3022]">{getDisplayName()}</strong>
              </p>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              
              {/* Daily Ajo Distinct Logic Explanation */}
              {isDaily ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex gap-3 text-amber-900">
                  <CalendarCheck className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-1 leading-relaxed">
                    <p className="font-bold text-amber-950">
                      Admin-Directed Transfer Schedule:
                    </p>
                    <p className="text-[11px] text-amber-800">
                      In Daily Ajo, members are auto-debited daily (₦100 convenience fee). Payouts are not forced into immediate daily automated credit. As Group Admin, <strong>you transfer the pot to the collector on a day of your choosing</strong> (via your bank app or Mono), then record it here.
                    </p>
                  </div>
                </div>
              ) : (
                /* Pass-Through Architecture Notice */
                <div className="bg-[#0B3022]/5 border border-[#0B3022]/10 rounded-xl p-3.5 flex gap-3 text-[#0B3022]">
                  <ShieldCheck className="h-5 w-5 text-[#C5A059] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong>Direct Pass-Through Architecture:</strong> Because Àjọṣe cannot hold funds as we are not a bank, executing this payout initiates an <strong>Automated Direct Debit</strong> from your tendered settlement bank account directly into the beneficiary's bank account.
                  </p>
                </div>
              )}

              {/* NIBSS 48-Hour Interbank Settlement Window Status */}
              {!isDaily && (
                !isSettlementCleared ? (
                  <div className="bg-amber-50/90 border border-amber-300 rounded-xl p-3.5 space-y-1.5 text-amber-950">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-amber-700 animate-pulse shrink-0" />
                      <span className="font-bold text-xs uppercase tracking-wide text-amber-900">
                        NIBSS Interbank Clearing In Progress (~{settlementRemainingHours}h remaining)
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-800 leading-relaxed">
                      All circle members have contributed! In accordance with Nigerian banking rules, direct debits settle via NIBSS within 48 hours. <strong>Automated payouts trigger once funds physically clear</strong>. If you wish to disburse immediately from your personal funds, you can transfer directly via your bank app and mark it transferred.
                    </p>
                  </div>
                ) : (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center gap-2.5 text-emerald-900">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                    <p className="text-[11px] leading-tight">
                      <strong>48-Hour Settlement Cleared:</strong> Pooled member contributions are fully cleared through NIBSS and available for payout disbursement.
                    </p>
                  </div>
                )
              )}

              {/* Financial Breakdown Card */}
              <div className="bg-[#FDFBF7] border border-gray-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-bold text-[#0B3022] uppercase tracking-wider">Settlement Calculation</h3>
                  {(circleCount >= 6 || typeof customPlatformFeePct === "number") && !isWeekly && !isDaily && (
                    <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full border border-emerald-200 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-emerald-600" /> {volumeTierLabel}
                    </span>
                  )}
                </div>
                
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">Total Group Pool</span>
                  <span className="font-bold text-[#0B3022]">₦{totalPool.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">Your Admin Fee ({adminCommissionPct}%)</span>
                  <span className="font-bold text-green-700">+₦{adminFee.toLocaleString()} (Retained in your account)</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">
                    {isWeekly 
                      ? "Platform Payout Fee (Weekly 0% Schedule)" 
                      : isDaily 
                      ? "Platform Payout Fee (Daily 0% Schedule)" 
                      : `Platform Fee (${effectiveFeePct}% capped at ₦10,000)`}
                  </span>
                  <span className={platformFee > 0 ? "font-bold text-red-600" : "font-bold text-emerald-700"}>
                    {platformFee > 0 ? `-₦${platformFee.toLocaleString()} (${effectiveFeePct}%)` : "₦0 (0% Payout Fee • Collected at Auto-Debit)"}
                  </span>
                </div>
                <div className="flex justify-between text-xs border-t border-gray-200 pt-2 font-bold">
                  <span className="text-[#0B3022]">Net Collector Payout</span>
                  <span className="text-base text-[#0B3022] font-black">₦{payoutAmount.toLocaleString()}</span>
                </div>
              </div>

              {/* Receiver Account Details */}
              <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Recipient Destination Bank</h3>
                  {receivingUser?.account_number ? (
                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3 text-emerald-600" /> Mono Verified
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3 text-amber-600" /> Bank Not Connected
                    </span>
                  )}
                </div>
                
                {receivingUser?.account_number ? (
                  <>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-500">Bank Name</span>
                      <span className="font-bold text-[#0B3022]">{receivingUser?.bank_name || 'Verified Bank'}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-500">Account Number</span>
                      <span className="font-mono font-bold text-[#0B3022] bg-gray-100 px-2 py-0.5 rounded">{receivingUser.account_number}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-500">Account Name</span>
                      <span className="font-bold text-[#0B3022]">{receivingUser?.account_name || getDisplayName()}</span>
                    </div>
                  </>
                ) : (
                  <div className="p-2.5 text-xs text-amber-800 bg-amber-50 rounded-lg border border-amber-200 leading-relaxed">
                    <strong>Action Needed:</strong> {getDisplayName()} has not yet connected a verified settlement bank account. The member must link their account in their settings before payout disbursement can be executed.
                  </div>
                )}
              </div>

              {/* Transparency Notice for Failures */}
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-800 text-[11px] leading-relaxed space-y-1.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Mandate Transparency Rule:</strong> Ensure your tendered account has at least <strong>₦{payoutAmount.toLocaleString()}</strong>. If an auto-debit bounces, all members will be transparently alerted.
                  </div>
                </div>
                <div className="pt-1.5 border-t border-amber-200/80 text-[10.5px] text-amber-900">
                  <strong>Manual Bank Transfer Privacy Disclosure:</strong> While Àjọṣe hides legal names from peer members using @aliases, transferring manually through an external bank app will display the legal bank account holder names on both bank statements. Use automated Mono payouts for maximum privacy.
                </div>
              </div>

            </div>

            {/* Modal Actions */}
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex flex-col gap-2.5">
              {pendingSettlementBypass && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 space-y-3 animate-in fade-in duration-150">
                  <div className="flex items-start gap-2.5">
                    <Clock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                    <div className="text-xs text-amber-950 space-y-1">
                      <p className="font-bold">
                        Interbank Clearing in Progress (~{settlementRemainingHours}h remaining)
                      </p>
                      <p className="text-amber-900/85 leading-relaxed">
                        NIBSS settlement cycles take up to 48 hours to clear into your account. Only bypass if your disbursement account is already pre-funded.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => setPendingSettlementBypass(false)}
                      className="w-full sm:w-auto min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-xs font-bold text-amber-950 transition-colors cursor-pointer"
                    >
                      Wait for Clearance
                    </button>
                    <HoldToConfirmButton
                      label="Bypass & Execute Now"
                      holdingLabel="Authorizing bypass..."
                      loadingLabel="Processing..."
                      durationMs={2000}
                      variant="danger"
                      icon={<Zap className="h-3.5 w-3.5" />}
                      onConfirm={() => handleProcessPayout("mono", true)}
                      loading={isProcessing}
                      className="w-full sm:w-auto px-4 py-2 text-xs"
                    />
                  </div>
                </div>
              )}
              
              {/* Daily Ajo Admin Transfer Options */}
              {isDaily ? (
                <div className="space-y-2">
                  <HoldToConfirmButton
                    label="Mark Transferred via Bank App"
                    holdingLabel="Confirming transfer..."
                    loadingLabel="Processing..."
                    durationMs={2000}
                    variant="gold"
                    icon={<CheckCircle2 className="h-4 w-4 text-[#D4A843]" />}
                    onConfirm={() => handleProcessPayout("manual_bank_transfer")}
                    disabled={isSimulatingFailure}
                    loading={isProcessing}
                    className="w-full py-3 text-xs"
                  />
                  <p className="text-[10px] text-[#1F2937]/65 text-center">
                    🤝 2-Way Handshake: Requires member receipt confirmation
                  </p>

                  <div className="flex gap-2">
                    <HoldToConfirmButton
                      label="Auto-Debit via Mono Instead"
                      holdingLabel="Executing Mono debit..."
                      loadingLabel="Processing..."
                      durationMs={2000}
                      variant="emerald"
                      icon={<Zap className="h-3.5 w-3.5" />}
                      onConfirm={() => handleProcessPayout("mono")}
                      disabled={isSimulatingFailure || !receivingUser?.account_number}
                      loading={isProcessing}
                      className="flex-1 py-2 text-xs"
                    />
                  </div>

                  {/* Autonomous Payout Source Account Status Card */}
                  <div className="pt-2 border-t border-gray-200/80 flex flex-col gap-1.5 bg-emerald-50/70 p-3 rounded-xl border border-emerald-200">
                    {sourceAccount ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-1">
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Disburse Funding Source
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${sourceAccount.ready_to_debit ? "bg-emerald-100 text-emerald-800 border border-emerald-300" : "bg-amber-100 text-amber-800 border border-amber-300"}`}>
                            {sourceAccount.ready_to_debit ? "✓ Ready to Debit" : "Pending ₦50 Mandate"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[#0B3022]">Wema Bank • {sourceAccount.account_number}</span>
                          {!sourceAccount.ready_to_debit && (
                            <a
                              href="https://authorise.mono.co/RD2109336683"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-[11px] transition-colors shadow-xs"
                            >
                              Authorize Mandate →
                            </a>
                          )}
                        </div>
                        <p className="text-[10px] text-emerald-800/80 leading-tight">
                          {sourceAccount.ready_to_debit 
                            ? "Autonomous disbursements active. Outbound transfers pull directly from this account." 
                            : "Click Authorize Mandate above to complete the ₦50 authorization on your Wema app."}
                        </p>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={handleConnectDisburseSource}
                          disabled={isConnectingSource || loadingSource}
                          className="text-xs font-bold text-emerald-900 hover:text-emerald-950 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-emerald-100/80 hover:bg-emerald-200 border border-emerald-300 transition-all cursor-pointer shadow-xs disabled:opacity-50"
                        >
                          <Sparkles className="h-4 w-4 text-emerald-700" />
                          {isConnectingSource ? "Generating Activation Link..." : "⚡ Activate Autonomous Payouts (Wema Bank)"}
                        </button>
                        <p className="text-[10px] text-emerald-800/80 text-center leading-tight">
                          Links your Wema Bank mandate once so Àjọṣe autonomously sweeps &amp; disburses directly to winners without you transferring manually.
                        </p>
                      </>
                    )}

                    <button 
                      onClick={() => setIsOpen(false)}
                      disabled={isProcessing || isSimulatingFailure}
                      className="px-4 py-2 bg-white border border-gray-200 hover:bg-gray-100 text-[#1F2937]/80 font-bold rounded-xl text-xs transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                /* Weekly / Monthly standard options */
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button 
                    onClick={() => setIsOpen(false)}
                    disabled={isProcessing || isSimulatingFailure}
                    className="px-4 py-2.5 bg-white border border-gray-200 hover:bg-gray-100 text-[#1F2937]/80 font-bold rounded-xl text-xs transition-colors"
                  >
                    Cancel
                  </button>

                  <button 
                    onClick={handleSimulateFailedAdminDebit}
                    disabled={isProcessing || isSimulatingFailure}
                    title="Test how members see a failed Admin auto-debit"
                    className="px-3.5 py-2.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5"
                  >
                    {isSimulatingFailure ? "Simulating..." : "Simulate Failed"}
                  </button>

                  <HoldToConfirmButton
                    label={
                      !isSettlementCleared
                        ? `Disburse Auto-Debit (~${settlementRemainingHours}h Clearing)`
                        : "Execute Auto-Debit Payout"
                    }
                    holdingLabel="Authorizing payout..."
                    loadingLabel="Processing..."
                    durationMs={2000}
                    variant="gold"
                    icon={
                      !isSettlementCleared ? (
                        <Clock className="h-3.5 w-3.5 text-[#D4A843]" />
                      ) : (
                        <ArrowRight className="h-4 w-4" />
                      )
                    }
                    onConfirm={() => handleProcessPayout("mono")}
                    disabled={isSimulatingFailure || !receivingUser?.account_number}
                    loading={isProcessing}
                    className="flex-1 py-2.5 text-xs"
                  />
                </div>
              )}

            </div>

          </div>
        </div>
      )}
    </>
  );
}
