"use client";

import { useEffect, useState, useCallback } from "react";
import { Trophy, RefreshCw } from "lucide-react";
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

  return (
    <section
      id="leaderboard"
      className="bg-[#124A35]/65 rounded-[24px] border border-[#D4A843]/25 p-4 sm:p-5 text-[#F3EEE3]"
    >
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="min-w-0">
          <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#D4A843] truncate">
            Weekly Board {weekKey ? `• ${weekKey}` : ""}
          </div>
          <h3 className="font-editorial text-2xl leading-tight text-[#F3EEE3]">
            Top Circle Organisers
          </h3>
        </div>

        <button
          type="button"
          onClick={() => loadLeaderboard(mode)}
          disabled={loading}
          aria-label="Refresh leaderboard"
          className="min-h-[36px] min-w-[36px] rounded-full border border-[#D4A843]/25 hover:border-[#D4A843] flex items-center justify-center cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#D4A843] ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#07241A] mb-4">
        <button
          type="button"
          onClick={() => setMode("manual")}
          className={`min-h-[36px] rounded-full text-[11px] font-mono font-bold transition cursor-pointer ${
            mode === "manual"
              ? "bg-[#F3EEE3] text-[#07241A]"
              : "text-[#F3EEE3]/65 hover:text-[#F3EEE3]"
          }`}
        >
          WhatsApp
        </button>
        <button
          type="button"
          onClick={() => setMode("auto")}
          className={`min-h-[36px] rounded-full text-[11px] font-mono font-bold transition cursor-pointer ${
            mode === "auto"
              ? "bg-[#D4A843] text-[#07241A]"
              : "text-[#F3EEE3]/65 hover:text-[#F3EEE3]"
          }`}
        >
          Auto Mode
        </button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 rounded-2xl bg-[#07241A]/50 animate-pulse" />
          ))}
        </div>
      ) : tablePending ? (
        <div className="rounded-2xl bg-[#07241A]/45 border border-dashed border-[#D4A843]/25 p-5 text-center">
          <Trophy className="w-6 h-6 text-[#D4A843] mx-auto mb-2" />
          <p className="text-xs text-[#F3EEE3]/75">
            Leaderboard activates as soon as the migration is applied in Supabase.
          </p>
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl bg-[#07241A]/45 border border-dashed border-[#D4A843]/25 p-5 text-center">
          <p className="text-xs text-[#F3EEE3]/75">
            No runs posted yet this week. Claim the #1 spot.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((entry, idx) => (
            <div
              key={entry.id}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border ${
                highlightEntryId === entry.id
                  ? "bg-[#D4A843]/20 border-[#D4A843]"
                  : "bg-[#07241A]/55 border-[#F3EEE3]/10"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-6 h-6 rounded-full bg-[#D4A843]/20 text-[#D4A843] font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#F3EEE3] truncate">
                    @{entry.alias}
                  </div>
                  <div className="text-[10px] text-[#F3EEE3]/55 truncate">
                    {entry.archetype_title} • M{entry.month_reached}/12 • Trust {entry.trust_score}/100
                  </div>
                </div>
              </div>
              <div className="font-bold text-sm text-[#D4A843] tabular-nums shrink-0">
                {entry.score.toLocaleString("en-NG")}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
