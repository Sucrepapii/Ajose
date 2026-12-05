"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, X, User, Users, ArrowRightLeft, Loader2, ShieldCheck } from "lucide-react";

export function AdminOmnisearchModal({
  onClose,
  onSelectUser,
}: {
  onClose: () => void;
  onSelectUser: (userId: string) => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<{
    users: any[];
    groups: any[];
    transactions: any[];
  }>({ users: [], groups: [], transactions: [] });

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults({ users: [], groups: [], transactions: [] });
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(q)}`);
        const data = await res.json();
        if (active && res.ok) {
          setResults({
            users: data.users || [],
            groups: data.groups || [],
            transactions: data.transactions || [],
          });
        }
      } catch (_) {
      } finally {
        if (active) setLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const hasAny =
    results.users.length > 0 || results.groups.length > 0 || results.transactions.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start justify-center pt-[10vh] px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white border border-[#0B3022]/15 shadow-2xl overflow-hidden text-[#0B3022]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#0B3022]/10 bg-[#FAF7F0]">
          <Search className="w-5 h-5 text-[#0B3022]/55 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by @alias, full name, email, phone, NUBAN, circle name, or amount..."
            className="flex-1 bg-transparent text-base sm:text-sm text-[#0B3022] placeholder:text-[#0B3022]/45 focus:outline-none"
          />
          {loading && <Loader2 className="w-4 h-4 animate-spin text-[#0B3022]/60 shrink-0" />}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#0B3022]/10 text-[#0B3022]/60"
            aria-label="Close omnisearch"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[65vh] overflow-y-auto p-3 space-y-4">
          {query.trim().length < 2 ? (
            <div className="py-10 text-center text-xs text-[#0B3022]/55 space-y-1.5">
              <p className="font-bold text-[#0B3022]/80">Global Fintech Omnisearch</p>
              <p>Type at least 2 characters to inspect any user 360°, circle, or transaction.</p>
            </div>
          ) : !loading && !hasAny ? (
            <div className="py-10 text-center text-xs text-[#0B3022]/60">
              No matching users, circles, or transactions found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <>
              {results.users.length > 0 && (
                <div className="space-y-1">
                  <p className="px-2 text-[10px] font-mono font-bold uppercase tracking-widest text-[#0B3022]/55">
                    Members (Click for 360° Inspector)
                  </p>
                  {results.users.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => onSelectUser(u.id)}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[#FAF7F0] text-left transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#0B3022] text-[#D4A843] flex items-center justify-center shrink-0">
                          <User className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm truncate">{u.name}</span>
                            {u.alias && (
                              <span className="text-xs font-bold text-emerald-700">{u.alias}</span>
                            )}
                            {u.bvnVerified && (
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-[#0B3022]/60 truncate">
                            {u.email} {u.phone ? `• ${u.phone}` : ""} {u.bankName ? `• ${u.bankName}` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#0B3022] shrink-0">Inspect 360° →</span>
                    </button>
                  ))}
                </div>
              )}

              {results.groups.length > 0 && (
                <div className="space-y-1">
                  <p className="px-2 text-[10px] font-mono font-bold uppercase tracking-widest text-[#0B3022]/55">
                    Ajo Circles
                  </p>
                  {results.groups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        router.push("/admin/groups");
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[#FAF7F0] text-left transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#D4A843]/20 text-[#0B3022] flex items-center justify-center shrink-0">
                          <Users className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-sm truncate">{g.name}</p>
                          <p className="text-xs text-[#0B3022]/60">
                            ₦{g.contributionAmount.toLocaleString()} / {g.frequency} • {g.maxMembers} seats •{" "}
                            <span className="capitalize font-semibold">{g.status}</span>
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#0B3022] shrink-0">Open Circles →</span>
                    </button>
                  ))}
                </div>
              )}

              {results.transactions.length > 0 && (
                <div className="space-y-1">
                  <p className="px-2 text-[10px] font-mono font-bold uppercase tracking-widest text-[#0B3022]/55">
                    Transactions
                  </p>
                  {results.transactions.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        if (t.userId) onSelectUser(t.userId);
                        else {
                          onClose();
                          router.push("/admin/transactions");
                        }
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[#FAF7F0] text-left transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
                          <ArrowRightLeft className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-sm">
                            ₦{t.amount.toLocaleString()}{" "}
                            <span className="font-mono text-xs text-[#0B3022]/60">({t.reference})</span>
                          </p>
                          <p className="text-xs text-[#0B3022]/60 truncate">
                            {t.memberLabel} • {t.groupName} • Turn #{t.cycleTurn}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold capitalize px-2 py-0.5 rounded-full bg-[#F3EEE3]">
                        {t.status}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
