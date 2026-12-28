"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Search, Zap, RefreshCw, X, AlertTriangle } from "lucide-react";
import { useAdminWorkspace } from "@/components/admin/AdminWorkspaceContext";
import { triggerAdminEzinneTourReplay } from "@/components/admin/AdminEzinneWalkthrough";
import { HoldToConfirmButton } from "@/components/ui/HoldToConfirmButton";

export function AdminTopbar({ displayRole }: { displayRole: string }) {
  const { openOmnisearch, sweepSuccessRate, refreshBadges } = useAdminWorkspace();
  const [runningSweep, setRunningSweep] = useState(false);
  const [confirmSweepOpen, setConfirmSweepOpen] = useState(false);
  const isEventPartner = displayRole === "Event Partner";

  const handleQuickSweep = async () => {
    setConfirmSweepOpen(false);
    setRunningSweep(true);
    const tid = toast.loading("Running Mono Auto-Sweep across active circles...");
    try {
      const res = await fetch("/api/cron/sweep", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(
          `Sweep complete: ${data.groupsProcessed ?? 0}/${data.groupsTotal ?? 0} circles processed in ${
            data.elapsedMs ? `${(data.elapsedMs / 1000).toFixed(1)}s` : "real time"
          }.`,
          { id: tid, duration: 5000 }
        );
        await refreshBadges();
      } else {
        toast.error(data.error || "Sweep returned an error.", { id: tid });
      }
    } catch {
      toast.error("Network error triggering sweep.", { id: tid });
    } finally {
      setRunningSweep(false);
    }
  };

  return (
    <div className="w-full min-h-16 border-b border-[#0B3022]/10 px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 bg-white/95 backdrop-blur-md sticky top-0 z-30 shrink-0">
      {isEventPartner ? (
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse" />
          <span className="text-xs sm:text-sm font-mono font-medium text-[#0B3022]">
            NBC &amp; The Owambe Party Backoffice • Event Desk Active
          </span>
        </div>
      ) : (
        <button
          type="button"
          onClick={openOmnisearch}
          className="admin-tour-omnisearch flex-1 max-w-3xl flex items-center justify-between gap-3 h-10 px-3.5 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/15 hover:border-[#0B3022]/40 text-xs sm:text-sm text-[#0B3022]/55 transition text-left cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-4 h-4 text-[#0B3022]/55 shrink-0" />
            <span className="truncate">Search user, @alias, phone, NUBAN, circle, or amount...</span>
          </span>
          <kbd className="hidden sm:inline-block font-mono text-[10px] font-extrabold px-2 py-0.5 rounded bg-white border border-[#0B3022]/20 text-[#0B3022] shrink-0">
            Ctrl K
          </kbd>
        </button>
      )}

      <div className="flex items-center gap-2 sm:gap-3">
        {!isEventPartner && (
          <>
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>
                Mono Engine{sweepSuccessRate !== null ? ` • ${sweepSuccessRate}% Sweep` : " • Healthy"}
              </span>
            </div>

            {displayRole !== "Support Auditor" && (
              <button
                type="button"
                disabled={runningSweep}
                onClick={() => setConfirmSweepOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] text-xs font-extrabold transition disabled:opacity-50 cursor-pointer"
              >
                {runningSweep ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Zap className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">{runningSweep ? "Sweeping..." : "Run Sweep"}</span>
              </button>
            )}
          </>
        )}

        <button
          type="button"
          onClick={triggerAdminEzinneTourReplay}
          title="Replay Ezinne's 3D Admin Orientation"
          className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-[#FAF7F0] hover:bg-[#F3EEE3] border border-[#0B3022]/15 hover:border-[#D4A843] text-[#0B3022] text-xs font-bold transition cursor-pointer"
        >
          <img
            src="/guide/ezinne-avatar.webp"
            alt="Ezinne"
            className="w-6 h-6 rounded-full object-cover ring-1 ring-[#D4A843]"
          />
          <span className="hidden sm:inline">Ezinne Guide</span>
        </button>

        <span className="text-[10px] sm:text-xs font-mono text-[#0B3022] bg-[#D4A843]/20 border border-[#D4A843]/40 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
          {displayRole === "Event Partner" ? "Event Partner" : displayRole}
        </span>
      </div>

      {confirmSweepOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border border-[#D4A843]/50 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-6 bg-[#0B3022] text-[#F3EEE3] flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#D4A843]/20 border border-[#D4A843]/40 flex items-center justify-center text-[#D4A843] shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-white">Trigger Live Mono Auto-Sweep?</h3>
                <p className="text-xs text-[#F3EEE3]/75 mt-0.5">
                  This immediately executes scheduled direct debits across all due active circles.
                </p>
              </div>
              <button
                type="button"
                disabled={runningSweep}
                onClick={() => setConfirmSweepOpen(false)}
                className="p-1.5 rounded-lg text-[#F3EEE3]/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
              <button
                type="button"
                disabled={runningSweep}
                onClick={() => setConfirmSweepOpen(false)}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-[#0B3022]/15 hover:bg-[#FAF7F0] text-xs font-bold text-[#0B3022] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <HoldToConfirmButton
                label="Run Global Auto-Sweep"
                holdingLabel="Authorizing sweep..."
                loadingLabel="Sweeping..."
                durationMs={2000}
                variant="gold"
                icon={<Zap className="w-3.5 h-3.5" />}
                onConfirm={handleQuickSweep}
                loading={runningSweep}
                className="w-full sm:w-auto px-4 py-2.5 text-xs"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
