"use client";

import { useEffect, useState, useCallback } from "react";
import { Trophy, RefreshCw, ShieldCheck, MessageSquareWarning } from "lucide-react";
import type { GameMode, LeaderboardEntry } from "@/data/ajoGameCards";

interface GameLeaderboardProps {
  initialMode?: GameMode;
  refreshSignal?: number;
  highlightEntryId?: string | null;
}

export function GameLeaderboard({
  initialMode = "manual",
  refreshSignal = 0,
  highlightEntryId = null,
}: GameLeaderboardProps) {
  const [manualTabOverride, setManualTabOverride] = useState<{
    baseMode: GameMode;
    selectedMode: GameMode;
  } | null>(null);
  const mode: GameMode =
    manualTabOverride && manualTabOverride.baseMode === initialMode
      ? manualTabOverride.selectedMode
      : initialMode;
  const setMode = (next: GameMode) => {
    setManualTabOverride({ baseMode: initialMode, selectedMode: next });
  };

  const [weekKey, setWeekKey] = useState<string>("");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [tablePending, setTablePending] = useState<boolean>(false);

  const loadLeaderboard = useCallback(async (selectedMode: GameMode) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/game/leaderboard?mode=${selectedMode}`, {
        cache: "no-store",
      });
      const json = await res.json();
      setWeekKey(json.weekKey || "");
      setEntries(Array.isArray(json.entries) ? json.entries : []);
      setTablePending(Boolean(json.tablePending));
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/game/leaderboard?mode=${mode}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        setWeekKey(json.weekKey || "");
        setEntries(Array.isArray(json.entries) ? json.entries : []);
        setTablePending(Boolean(json.tablePending));
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setEntries([]);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, refreshSignal]);

  const rankBadge = (index: number) => {
    if (index === 0) return "bg-[#D4A843] text-[#0B3022]";
    if (index === 1) return "bg-slate-200 text-slate-900";
    if (index === 2) return "bg-amber-700/20 text-amber-900";
    return "bg-[#F3EEE3] text-[#0B3022]/75";
  };

  return (
    <section
      id="leaderboard"
      className="bg-white rounded-3xl border border-[#0B3022]/10 p-5 sm:p-8 shadow-[0_12px_32px_rgba(11,48,34,0.04)]"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0B3022]/[0.06] border border-[#0B3022]/10 text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-[#0B3022] mb-2">
            <Trophy className="w-3.5 h-3.5 text-[#D4A843]" />
            <span>Weekly Leaderboard {weekKey ? `• ${weekKey}` : ""}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0B3022] tracking-tight">
            Top Circle Organizers
          </h2>
          <p className="text-xs sm:text-sm text-[#0B3022]/65 mt-1">
            Resets every Monday at 12:00 AM WAT. Public @aliases only, zero cash wagering.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadLeaderboard(mode)}
          disabled={loading}
          className="self-start sm:self-auto min-h-[40px] px-4 py-2 rounded-full border border-[#0B3022]/15 hover:border-[#D4A843] text-xs font-bold text-[#0B3022] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Mode Switch Tabs */}
      <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#F3EEE3] mb-6">
        <button
          type="button"
          onClick={() => setMode("manual")}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
            mode === "manual"
              ? "bg-[#0B3022] text-[#D4A843] shadow-sm"
              : "text-[#0B3022]/70 hover:text-[#0B3022]"
          }`}
        >
          <MessageSquareWarning className="w-4 h-4 shrink-0" />
          <span className="truncate">WhatsApp Manual</span>
        </button>
        <button
          type="button"
          onClick={() => setMode("auto")}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
            mode === "auto"
              ? "bg-[#0B3022] text-[#D4A843] shadow-sm"
              : "text-[#0B3022]/70 hover:text-[#0B3022]"
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span className="truncate">Àjọṣe Auto Mode</span>
        </button>
      </div>

      {loading ? (
        <div className="space-y-3 py-4">
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-14 rounded-2xl bg-[#F3EEE3]/70 animate-pulse"
            />
          ))}
        </div>
      ) : tablePending ? (
        <div className="rounded-2xl bg-[#F3EEE3]/60 border border-dashed border-[#0B3022]/20 p-8 text-center">
          <Trophy className="w-8 h-8 text-[#D4A843] mx-auto mb-2" />
          <p className="font-bold text-sm text-[#0B3022]">
            Leaderboard is warming up!
          </p>
          <p className="text-xs text-[#0B3022]/65 mt-1 max-w-md mx-auto">
            Play now and download/share your score card. Once the weekly leaderboard table is enabled in Supabase, scores appear here live.
          </p>
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl bg-[#F3EEE3]/60 border border-dashed border-[#0B3022]/20 p-8 text-center">
          <Trophy className="w-8 h-8 text-[#D4A843] mx-auto mb-2" />
          <p className="font-bold text-sm text-[#0B3022]">
            No scores on the board yet this week!
          </p>
          <p className="text-xs text-[#0B3022]/65 mt-1">
            Finish a 12-month run above to claim the #1 spot.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry, idx) => {
            const isHighlighted = highlightEntryId === entry.id;
            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-3 p-3.5 sm:px-4 rounded-2xl border transition ${
                  isHighlighted
                    ? "bg-[#D4A843]/15 border-[#D4A843]"
                    : "bg-[#FAF7F0] border-[#0B3022]/10"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-full font-mono text-xs font-black flex items-center justify-center shrink-0 ${rankBadge(
                      idx
                    )}`}
                  >
                    {idx + 1}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-[#0B3022] truncate">
                        @{entry.alias}
                      </span>
                      <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-[#0B3022]/10 text-[#0B3022] whitespace-nowrap">
                        {entry.archetype_title}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#0B3022]/60 mt-0.5">
                      Month {entry.month_reached}/12 &bull; Trust {entry.trust_score} &bull;{" "}
                      ₦{Math.round(Number(entry.pot_balance) || 0).toLocaleString("en-NG")}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-black text-base sm:text-lg text-[#0B3022] tabular-nums">
                    {entry.score.toLocaleString("en-NG")}
                  </div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#0B3022]/50">
                    pts
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
