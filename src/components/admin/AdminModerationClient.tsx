"use client";

import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import {
  ShieldAlert,
  ShieldCheck,
  Trash2,
  VolumeX,
  Volume2,
  Plus,
  Search,
  FlaskConical,
  CheckCircle2,
  XCircle,
  Flag,
  Loader2,
  RefreshCw,
  AlertTriangle,
  History,
  Sliders,
} from "lucide-react";

interface ReportItem {
  id: string;
  message_id: string;
  group_id: string;
  group_name: string;
  reason: string;
  status: string;
  created_at: string;
  message: {
    id: string;
    body: string;
    is_deleted: boolean;
    sender_alias: string;
    created_at: string;
  } | null;
  offender: {
    id: string;
    alias: string;
    fullName: string;
    email: string;
    chat_muted_until: string | null;
  } | null;
  reporter: {
    id: string;
    alias: string;
    fullName: string;
  } | null;
}

interface BlockedWord {
  id: string;
  phrase: string;
  phrase_normalized: string;
  category: "profanity" | "scam" | "harassment" | "pii" | "custom";
  action: "block" | "mask" | "flag";
  is_active: boolean;
  created_at: string;
}

interface ModerationSettings {
  block_phone_numbers: boolean;
  block_external_links: boolean;
  block_bank_or_bvn_numbers: boolean;
  auto_mute_after_violations: number;
  auto_mute_hours: number;
}

interface MutedUser {
  id: string;
  fullName: string;
  alias: string;
  email: string;
  chat_muted_until: string;
  chat_mute_reason: string;
}

interface ModerationLog {
  id: string;
  action: string;
  matched_rule: string | null;
  sample_text: string | null;
  reason: string | null;
  targetName: string | null;
  targetAlias: string | null;
  created_at: string;
}

export function AdminModerationClient() {
  const [activeTab, setActiveTab] = useState<"reports" | "words" | "muted">("reports");
  const [isLoading, setIsLoading] = useState(true);
  const [tablesMissing, setTablesMissing] = useState(false);

  // Reports & Stats
  const [reportFilter, setReportFilter] = useState<"open" | "reviewed" | "dismissed" | "all">("open");
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [logs, setLogs] = useState<ModerationLog[]>([]);
  const [stats, setStats] = useState({
    openReports: 0,
    activeWords: 0,
    autoBlocked24h: 0,
    mutedUsers: 0,
  });

  // Blocked Words & Settings
  const [words, setWords] = useState<BlockedWord[]>([]);
  const [wordSearch, setWordSearch] = useState("");
  const [newPhrase, setNewPhrase] = useState("");
  const [newCategory, setNewCategory] = useState<BlockedWord["category"]>("scam");
  const [newAction, setNewAction] = useState<BlockedWord["action"]>("block");
  const [isAddingWord, setIsAddingWord] = useState(false);

  const [settings, setSettings] = useState<ModerationSettings>({
    block_phone_numbers: true,
    block_external_links: true,
    block_bank_or_bvn_numbers: true,
    auto_mute_after_violations: 5,
    auto_mute_hours: 24,
  });
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Live Filter Tester
  const [testInput, setTestInput] = useState("");
  const [testResult, setTestResult] = useState<{
    decision: string;
    sanitizedBody: string;
    matchedRule: string | null;
    userMessage: string | null;
    allMatches: Array<{ rule: string; category: string; action: string }>;
  } | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  // Muted Users
  const [mutedUsers, setMutedUsers] = useState<MutedUser[]>([]);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [reportsRes, wordsRes, settingsRes, usersRes] = await Promise.all([
        fetch(`/api/admin/moderation/reports?status=${reportFilter}`),
        fetch("/api/admin/moderation/words"),
        fetch("/api/admin/moderation/settings"),
        fetch("/api/admin/moderation/users"),
      ]);

      const [rData, wData, sData, uData] = await Promise.all([
        reportsRes.json().catch(() => ({})),
        wordsRes.json().catch(() => ({})),
        settingsRes.json().catch(() => ({})),
        usersRes.json().catch(() => ({})),
      ]);

      if (rData.tablesMissing || wData.tablesMissing || sData.tablesMissing) {
        setTablesMissing(true);
      } else {
        setTablesMissing(false);
      }

      if (rData.success) {
        setReports(rData.reports || []);
        setLogs(rData.logs || []);
        if (rData.stats) setStats(rData.stats);
      }
      if (wData.success) setWords(wData.words || []);
      if (sData.success && sData.settings) setSettings(sData.settings);
      if (uData.success) setMutedUsers(uData.mutedUsers || []);
    } catch (_) {
      toast.error("Failed to load moderation data.");
    } finally {
      setIsLoading(false);
    }
  }, [reportFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleReportAction = async (
    reportId: string,
    action: "delete_message" | "delete_and_mute" | "dismiss",
    muteHours = 24
  ) => {
    try {
      const res = await fetch("/api/admin/moderation/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportId, action, muteHours }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Action failed.");
        return;
      }
      toast.success(data.message || "Updated.");
      loadAll();
    } catch (_) {
      toast.error("Network error.");
    }
  };

  const handleAddWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhrase.trim()) return;
    setIsAddingWord(true);
    try {
      const res = await fetch("/api/admin/moderation/words", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phrase: newPhrase.trim(),
          category: newCategory,
          action: newAction,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not add word.");
        return;
      }
      setWords((prev) => [data.word, ...prev]);
      setStats((s) => ({ ...s, activeWords: s.activeWords + 1 }));
      setNewPhrase("");
      toast.success(`Added "${data.word.phrase}" (${data.word.action}).`);
    } catch (_) {
      toast.error("Network error.");
    } finally {
      setIsAddingWord(false);
    }
  };

  const handleUpdateWord = async (id: string, patch: Partial<BlockedWord>) => {
    try {
      const res = await fetch("/api/admin/moderation/words", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to update rule.");
        return;
      }
      setWords((prev) => prev.map((w) => (w.id === id ? data.word : w)));
      toast.success("Rule updated live.");
    } catch (_) {
      toast.error("Network error.");
    }
  };

  const handleDeleteWord = async (id: string, phrase: string) => {
    try {
      const res = await fetch(`/api/admin/moderation/words?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error("Failed to remove word.");
        return;
      }
      setWords((prev) => prev.filter((w) => w.id !== id));
      toast.success(`Removed "${phrase}".`);
    } catch (_) {
      toast.error("Network error.");
    }
  };

  const handleSaveSettings = async (nextSettings: ModerationSettings) => {
    setSettings(nextSettings);
    setIsSavingSettings(true);
    try {
      const res = await fetch("/api/admin/moderation/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextSettings),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save settings.");
        return;
      }
      toast.success(data.message || "Safety settings saved.");
    } catch (_) {
      toast.error("Network error saving settings.");
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testInput.trim()) return;
    setIsTesting(true);
    try {
      const res = await fetch("/api/admin/moderation/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sample: testInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Test failed.");
        return;
      }
      setTestResult(data);
    } catch (_) {
      toast.error("Network error testing filter.");
    } finally {
      setIsTesting(false);
    }
  };

  const handleUnmuteUser = async (userId: string, alias: string) => {
    try {
      const res = await fetch("/api/admin/moderation/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, hours: 0 }),
      });
      if (!res.ok) {
        toast.error("Could not unmute user.");
        return;
      }
      toast.success(`${alias} unmuted.`);
      loadAll();
    } catch (_) {
      toast.error("Network error.");
    }
  };

  const filteredWords = words.filter(
    (w) =>
      w.phrase.toLowerCase().includes(wordSearch.trim().toLowerCase()) ||
      w.category.toLowerCase().includes(wordSearch.trim().toLowerCase())
  );

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest font-bold text-[#D4A843] bg-[#0B3022] px-3 py-1 rounded-full inline-block mb-2">
            Trust &amp; Safety Console
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3022] tracking-tight">
            Circle Chat Moderation &amp; Word Filters
          </h1>
          <p className="text-xs sm:text-sm text-[#0B3022]/65 mt-1">
            Review reported messages, enforce blocked words live, block off-platform scams/PII, and manage muted accounts.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAll}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white border border-[#0B3022]/15 text-[#0B3022] hover:border-[#D4A843] text-xs font-bold shadow-2xs cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#D4A843] ${isLoading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Migration Notice if SQL not yet run */}
      {tablesMissing && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs sm:text-sm flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong className="block">Moderation SQL Migration Required</strong>
            Run{" "}
            <code className="bg-amber-100 px-1.5 py-0.5 rounded font-mono text-xs">
              supabase/migrations/20261203_chat_moderation.sql
            </code>{" "}
            in your Supabase SQL Editor to activate persistent blocked words, settings toggles, and user chat muting.
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: "Open Reports", value: stats.openReports, icon: Flag, accent: "text-rose-600 bg-rose-50" },
          { label: "Auto-Blocked (24h)", value: stats.autoBlocked24h, icon: ShieldAlert, accent: "text-amber-700 bg-amber-50" },
          { label: "Active Blocked Rules", value: stats.activeWords, icon: Sliders, accent: "text-[#0B3022] bg-[#F3EEE3]" },
          { label: "Muted Users", value: stats.mutedUsers, icon: VolumeX, accent: "text-purple-700 bg-purple-50" },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-[#0B3022]/10 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3 shadow-2xs"
          >
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#0B3022]/55 font-bold">
                {kpi.label}
              </p>
              <p className="text-2xl sm:text-3xl font-bold font-mono text-[#0B3022] mt-1">
                {kpi.value}
              </p>
            </div>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${kpi.accent}`}>
              <kpi.icon className="w-5 h-5" />
            </div>
          </div>
        ))}
      </div>

      {/* Tab Navigation */}
      <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-white border border-[#0B3022]/12 max-w-2xl">
        {[
          { id: "reports" as const, label: "Reported Queue", short: "Reports", icon: Flag, count: stats.openReports },
          { id: "words" as const, label: "Blocked Words & Rules", short: "Words", icon: ShieldCheck, count: stats.activeWords },
          { id: "muted" as const, label: "Muted & Audit Log", short: "Muted", icon: History, count: stats.mutedUsers },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`py-2.5 px-2.5 sm:px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px] ${
              activeTab === tab.id
                ? "bg-[#0B3022] text-[#F3EEE3] shadow-sm"
                : "text-[#0B3022]/70 hover:bg-[#F3EEE3]/70"
            }`}
          >
            <tab.icon className="w-4 h-4 shrink-0 text-[#D4A843]" />
            <span className="hidden sm:inline truncate">{tab.label}</span>
            <span className="sm:hidden truncate">{tab.short}</span>
            {tab.count > 0 && (
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full font-extrabold ${
                  activeTab === tab.id
                    ? "bg-[#D4A843] text-[#0B3022]"
                    : "bg-[#0B3022]/10 text-[#0B3022]"
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: REPORTED & FLAGGED QUEUE */}
      {activeTab === "reports" && (
        <div className="bg-white border border-[#0B3022]/10 rounded-3xl overflow-hidden shadow-xs">
          <div className="p-4 sm:p-6 border-b border-[#0B3022]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FAF7F0]">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#0B3022]">
                Reported &amp; Auto-Flagged Messages
              </h2>
              <p className="text-xs text-[#0B3022]/60">
                Includes user-submitted reports and messages auto-flagged by safety rules. Legal identities visible to Compliance only.
              </p>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {(["open", "reviewed", "dismissed", "all"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setReportFilter(st)}
                  className={`px-3 py-1.5 rounded-full text-xs font-mono font-bold uppercase cursor-pointer transition-colors ${
                    reportFilter === st
                      ? "bg-[#0B3022] text-[#D4A843]"
                      : "bg-white border border-[#0B3022]/15 text-[#0B3022]/70 hover:text-[#0B3022]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="p-12 flex items-center justify-center gap-2 text-xs text-[#0B3022]/55">
              <Loader2 className="w-5 h-5 animate-spin text-[#D4A843]" />
              <span>Loading moderation queue...</span>
            </div>
          ) : reports.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <p className="font-bold text-[#0B3022]">Queue Clear</p>
              <p className="text-xs text-[#0B3022]/60">
                No {reportFilter === "all" ? "" : reportFilter} chat reports right now.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#0B3022]/10">
              {reports.map((rep) => (
                <div key={rep.id} className="p-4 sm:p-6 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold bg-[#0B3022] text-[#D4A843] px-2.5 py-0.5 rounded-full">
                        {rep.group_name}
                      </span>
                      <span
                        className={`text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded-full ${
                          rep.status === "open"
                            ? "bg-rose-100 text-rose-700"
                            : rep.status === "reviewed"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {rep.status}
                      </span>
                      <span className="text-[11px] font-mono text-[#0B3022]/50">
                        {new Date(rep.created_at).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Offender & Reporter Compliance Identity */}
                  <div className="grid sm:grid-cols-2 gap-3 text-xs bg-[#FAF7F0] p-3.5 rounded-2xl border border-[#0B3022]/10">
                    <div>
                      <span className="text-[10px] font-mono uppercase font-bold text-[#0B3022]/55 block">
                        Sender (Offender)
                      </span>
                      <p className="font-bold text-[#0B3022]">
                        {rep.offender?.fullName || "Unknown"}{" "}
                        <span className="font-mono text-[#D4A843] bg-[#0B3022] px-1.5 py-0.5 rounded text-[10px] ml-1">
                          {rep.offender?.alias || rep.message?.sender_alias}
                        </span>
                      </p>
                      {rep.offender?.email && (
                        <p className="text-[11px] text-[#0B3022]/60">{rep.offender.email}</p>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] font-mono uppercase font-bold text-[#0B3022]/55 block">
                        Reported Reason
                      </span>
                      <p className="text-[#0B3022] font-medium">{rep.reason}</p>
                      {rep.reporter && (
                        <p className="text-[10px] text-[#0B3022]/55 mt-0.5">
                          Reported by {rep.reporter.fullName} ({rep.reporter.alias})
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Quoted Message */}
                  <div className="p-3.5 rounded-2xl bg-white border border-rose-200/80 text-sm text-[#0B3022]">
                    {rep.message?.is_deleted ? (
                      <span className="italic text-gray-400">[Message already deleted]</span>
                    ) : (
                      <p className="whitespace-pre-wrap break-words">&ldquo;{rep.message?.body || "Message unavailable"}&rdquo;</p>
                    )}
                  </div>

                  {/* Action Buttons */}
                  {rep.status === "open" && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleReportAction(rep.id, "delete_message")}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Message</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReportAction(rep.id, "delete_and_mute", 24)}
                        className="px-3.5 py-2 rounded-xl bg-[#0B3022] hover:bg-[#124532] text-[#D4A843] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <VolumeX className="w-3.5 h-3.5" />
                        <span>Delete &amp; Mute 24h</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReportAction(rep.id, "delete_and_mute", 168)}
                        className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <VolumeX className="w-3.5 h-3.5" />
                        <span>Delete &amp; Mute 7d</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReportAction(rep.id, "dismiss")}
                        className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer ml-auto"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Dismiss</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BLOCKED WORDS & FINTECH AUTO-FILTERS */}
      {activeTab === "words" && (
        <div className="space-y-6">
          {/* Global Fintech Anti-Scam & Privacy Toggles */}
          <div className="bg-white border border-[#0B3022]/10 rounded-3xl p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#0B3022]">
                  Automated Fintech &amp; Privacy Guards
                </h2>
                <p className="text-xs text-[#0B3022]/60">
                  Changes take effect immediately across every active Circle Chat without redeploying.
                </p>
              </div>
              {isSavingSettings && (
                <span className="text-xs font-mono text-[#0B3022]/60 flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...
                </span>
              )}
            </div>

            <div className="grid md:grid-cols-3 gap-3.5">
              {[
                {
                  key: "block_phone_numbers" as const,
                  title: "Block Phone Numbers",
                  desc: "Blocks 080/081/090/070 & +234 numbers to protect @alias anonymity.",
                },
                {
                  key: "block_external_links" as const,
                  title: "Block WhatsApp & External Links",
                  desc: "Blocks wa.me, chat.whatsapp.com, t.me & external URLs (allows ajose.ng).",
                },
                {
                  key: "block_bank_or_bvn_numbers" as const,
                  title: "Block 10–11 Digit Bank / BVN",
                  desc: "Stops off-platform account numbers & accidental BVN leaks in chat.",
                },
              ].map((toggle) => {
                const enabled = settings[toggle.key];
                return (
                  <div
                    key={toggle.key}
                    className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                      enabled
                        ? "bg-[#FAF7F0] border-[#D4A843]/50"
                        : "bg-gray-50 border-gray-200"
                    }`}
                  >
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-[#0B3022]">{toggle.title}</p>
                      <p className="text-[11px] text-[#0B3022]/65 mt-1 leading-snug">{toggle.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleSaveSettings({ ...settings, [toggle.key]: !enabled })
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        enabled ? "bg-[#0B3022]" : "bg-gray-300"
                      }`}
                      aria-pressed={enabled}
                    >
                      <span
                        className={`inline-block h-5 w-5 rounded-full bg-[#D4A843] shadow transform transition-transform ${
                          enabled ? "translate-x-5" : "translate-x-0 bg-white"
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Auto-Mute Threshold */}
            <div className="pt-4 border-t border-[#0B3022]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs sm:text-sm font-bold text-[#0B3022]">
                  Automatic Repeat-Offender Mute
                </p>
                <p className="text-[11px] text-[#0B3022]/65">
                  Automatically mute a user if they hit this many blocked violations within 24 hours (set 0 to disable).
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={settings.auto_mute_after_violations}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      auto_mute_after_violations: Number(e.target.value),
                    }))
                  }
                  className="w-16 px-2.5 py-2 rounded-xl border border-[#0B3022]/20 font-mono font-bold text-center text-[#0B3022]"
                />
                <span className="text-[#0B3022]/65">strikes → mute</span>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={settings.auto_mute_hours}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      auto_mute_hours: Number(e.target.value),
                    }))
                  }
                  className="w-16 px-2.5 py-2 rounded-xl border border-[#0B3022]/20 font-mono font-bold text-center text-[#0B3022]"
                />
                <span className="text-[#0B3022]/65">hrs</span>
                <button
                  type="button"
                  onClick={() => handleSaveSettings(settings)}
                  className="px-3.5 py-2 rounded-xl bg-[#0B3022] text-[#D4A843] font-bold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>

          {/* Live Dry-Run Filter Tester */}
          <div className="bg-[#0B3022] text-[#F3EEE3] rounded-3xl p-5 sm:p-6 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#D4A843]" />
              <h3 className="text-sm font-bold text-white">Live Moderation Filter Tester</h3>
            </div>
            <form onSubmit={handleRunTest} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={testInput}
                onChange={(e) => setTestInput(e.target.value)}
                placeholder='Test any phrase e.g. "DM me on 08031234567" or "f*ck this"'
                className="flex-1 px-4 py-2.5 rounded-xl bg-white/10 border border-white/15 text-white placeholder-[#F3EEE3]/50 text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-[#D4A843]"
              />
              <button
                type="submit"
                disabled={isTesting || !testInput.trim()}
                className="px-5 py-2.5 rounded-xl bg-[#D4A843] hover:bg-[#e0b654] text-[#0B3022] font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {isTesting ? "Testing..." : "Test Message"}
              </button>
            </form>
            {testResult && (
              <div className="p-3.5 rounded-2xl bg-white/[0.07] border border-white/15 text-xs space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono uppercase font-bold text-[11px]">Verdict:</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-mono font-bold uppercase text-[10px] ${
                      testResult.decision === "allow"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : testResult.decision === "block"
                        ? "bg-rose-500/25 text-rose-200"
                        : "bg-amber-500/25 text-amber-200"
                    }`}
                  >
                    {testResult.decision}
                  </span>
                  {testResult.matchedRule && (
                    <span className="text-[#D4A843] font-mono">
                      Matched: {testResult.matchedRule}
                    </span>
                  )}
                </div>
                {testResult.decision === "mask" && (
                  <p className="text-[#F3EEE3]/85">
                    Delivered as: <strong className="text-white">&ldquo;{testResult.sanitizedBody}&rdquo;</strong>
                  </p>
                )}
                {testResult.userMessage && (
                  <p className="text-rose-200">{testResult.userMessage}</p>
                )}
              </div>
            )}
          </div>

          {/* Blocked Words CRUD Table */}
          <div className="bg-white border border-[#0B3022]/10 rounded-3xl overflow-hidden shadow-xs">
            <div className="p-5 sm:p-6 border-b border-[#0B3022]/10 space-y-4 bg-[#FAF7F0]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#0B3022]">
                    Blocked Words &amp; Phrases ({words.length})
                  </h2>
                  <p className="text-xs text-[#0B3022]/60">
                    Choose per-word action: <strong>Block</strong> (reject message), <strong>Mask</strong> (replace with ***), or <strong>Flag</strong> (alert Admin queue).
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#0B3022]/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={wordSearch}
                    onChange={(e) => setWordSearch(e.target.value)}
                    placeholder="Filter words..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#0B3022]/15 bg-white text-xs text-[#0B3022] focus:outline-none focus:ring-2 focus:ring-[#D4A843]"
                  />
                </div>
              </div>

              {/* Add Word Form */}
              <form onSubmit={handleAddWord} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  required
                  value={newPhrase}
                  onChange={(e) => setNewPhrase(e.target.value)}
                  placeholder="Enter word or phrase to restrict..."
                  className="sm:col-span-5 px-3.5 py-2.5 rounded-xl border border-[#0B3022]/20 bg-white text-base sm:text-xs text-[#0B3022] focus:outline-none focus:ring-2 focus:ring-[#D4A843]"
                />
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as BlockedWord["category"])}
                  className="sm:col-span-3 px-3 py-2.5 rounded-xl border border-[#0B3022]/20 bg-white text-xs font-medium text-[#0B3022]"
                >
                  <option value="scam">Scam / Solicitation</option>
                  <option value="profanity">Profanity</option>
                  <option value="harassment">Harassment</option>
                  <option value="pii">PII / Banking</option>
                  <option value="custom">Custom</option>
                </select>
                <select
                  value={newAction}
                  onChange={(e) => setNewAction(e.target.value as BlockedWord["action"])}
                  className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-[#0B3022]/20 bg-white text-xs font-bold text-[#0B3022]"
                >
                  <option value="block">Block</option>
                  <option value="mask">Mask (***)</option>
                  <option value="flag">Auto-Flag</option>
                </select>
                <button
                  type="submit"
                  disabled={isAddingWord || !newPhrase.trim()}
                  className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-[#0B3022] hover:bg-[#124532] text-[#D4A843] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Rule</span>
                </button>
              </form>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F3EEE3]/70 text-[#0B3022]/60 font-mono uppercase text-[10px] border-b border-[#0B3022]/10">
                    <th className="px-5 py-3">Word / Phrase</th>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Action</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B3022]/8">
                  {filteredWords.map((w) => (
                    <tr key={w.id} className={!w.is_active ? "opacity-55 bg-gray-50" : "hover:bg-[#FAF7F0]"}>
                      <td className="px-5 py-3 font-mono font-bold text-[#0B3022]">{w.phrase}</td>
                      <td className="px-5 py-3">
                        <span className="px-2 py-0.5 rounded-full bg-[#F3EEE3] text-[#0B3022] font-mono text-[10px] uppercase font-bold">
                          {w.category}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <select
                          value={w.action}
                          onChange={(e) =>
                            handleUpdateWord(w.id, { action: e.target.value as BlockedWord["action"] })
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            w.action === "block"
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : w.action === "mask"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-blue-50 text-blue-700 border-blue-200"
                          }`}
                        >
                          <option value="block">Block</option>
                          <option value="mask">Mask (***)</option>
                          <option value="flag">Auto-Flag</option>
                        </select>
                      </td>
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          onClick={() => handleUpdateWord(w.id, { is_active: !w.is_active })}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase cursor-pointer ${
                            w.is_active
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-gray-200 text-gray-600"
                          }`}
                        >
                          {w.is_active ? "Active" : "Paused"}
                        </button>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteWord(w.id, w.phrase)}
                          className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="Delete rule"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredWords.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-[#0B3022]/50">
                        No blocked words found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MUTED USERS & AUDIT LOG */}
      {activeTab === "muted" && (
        <div className="space-y-6">
          {/* Currently Muted Users */}
          <div className="bg-white border border-[#0B3022]/10 rounded-3xl overflow-hidden shadow-xs">
            <div className="p-5 sm:p-6 border-b border-[#0B3022]/10 bg-[#FAF7F0]">
              <h2 className="text-base sm:text-lg font-bold text-[#0B3022]">
                Currently Muted Accounts ({mutedUsers.length})
              </h2>
              <p className="text-xs text-[#0B3022]/60">
                Users currently restricted from posting in Circle Chats platform-wide.
              </p>
            </div>
            {mutedUsers.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#0B3022]/55">
                No accounts are currently chat-muted.
              </div>
            ) : (
              <div className="divide-y divide-[#0B3022]/10">
                {mutedUsers.map((u) => (
                  <div
                    key={u.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-bold text-sm text-[#0B3022]">
                        {u.fullName}{" "}
                        <span className="font-mono text-xs text-[#D4A843] bg-[#0B3022] px-2 py-0.5 rounded-full ml-1">
                          {u.alias}
                        </span>
                      </p>
                      <p className="text-xs text-[#0B3022]/60 mt-0.5">{u.email}</p>
                      <p className="text-xs text-amber-800 mt-1">
                        Muted until <strong>{new Date(u.chat_muted_until).toLocaleString()}</strong> — {u.chat_mute_reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUnmuteUser(u.id, u.alias)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Unmute User</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Moderation Audit Log */}
          <div className="bg-white border border-[#0B3022]/10 rounded-3xl overflow-hidden shadow-xs">
            <div className="p-5 sm:p-6 border-b border-[#0B3022]/10 bg-[#FAF7F0]">
              <h2 className="text-base sm:text-lg font-bold text-[#0B3022]">
                Recent Moderation Audit Trail
              </h2>
              <p className="text-xs text-[#0B3022]/60">
                Automatic blocks, censored messages, Organizer circle mutes, and Admin actions.
              </p>
            </div>
            {logs.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#0B3022]/55">
                No moderation events recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-[#0B3022]/8">
                {logs.map((log) => (
                  <div key={log.id} className="p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono uppercase font-bold text-[10px] px-2 py-0.5 rounded-full bg-[#0B3022]/10 text-[#0B3022]">
                          {log.action.replace(/_/g, " ")}
                        </span>
                        {log.matched_rule && (
                          <span className="font-mono text-[11px] text-rose-700 font-bold">
                            Rule: {log.matched_rule}
                          </span>
                        )}
                        {log.targetName && (
                          <span className="text-[#0B3022] font-semibold">
                            User: {log.targetName} {log.targetAlias ? `(${log.targetAlias})` : ""}
                          </span>
                        )}
                      </div>
                      {log.sample_text && (
                        <p className="text-[#0B3022]/70 truncate max-w-2xl">
                          &ldquo;{log.sample_text}&rdquo;
                        </p>
                      )}
                      {log.reason && <p className="text-[#0B3022]/55">{log.reason}</p>}
                    </div>
                    <span className="text-[10px] font-mono text-[#0B3022]/45 shrink-0">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
