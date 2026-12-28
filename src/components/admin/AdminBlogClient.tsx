"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  ExternalLink,
  Loader2,
  Mail,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
  CheckCircle2,
  FileText,
  Eye,
  EyeOff,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import type { BlogPost, NewsletterDispatchEntry } from "@/utils/blogStore";
import { HoldToConfirmButton } from "@/components/ui/HoldToConfirmButton";

const BLOG_CATEGORIES = [
  "Ajo Strategy",
  "Wealth Building",
  "Credit & Trust",
  "Cashflow",
  "Inflation Hedging",
  "Community & Events",
  "Product Updates",
];

export function AdminBlogClient({
  initialCustomPosts,
  pulseArticles,
  initialDispatchLogs,
  todayTipTitle,
  todayTipCategory,
  adminRole,
  adminEmail,
}: {
  initialCustomPosts: BlogPost[];
  pulseArticles: BlogPost[];
  initialDispatchLogs: NewsletterDispatchEntry[];
  todayTipTitle: string;
  todayTipCategory: string;
  adminRole: string;
  adminEmail: string;
}) {
  const [customPosts, setCustomPosts] = useState<BlogPost[]>(initialCustomPosts);
  const [dispatchLogs, setDispatchLogs] = useState<NewsletterDispatchEntry[]>(initialDispatchLogs);
  const [activeTab, setActiveTab] = useState<"logs" | "custom" | "library">("logs");

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(BLOG_CATEGORIES[0]);
  const [excerpt, setExcerpt] = useState("");
  const [body, setBody] = useState("");
  const [bulletsText, setBulletsText] = useState("");
  const [actionPrompt, setActionPrompt] = useState("");
  const [status, setStatus] = useState<"published" | "draft">("published");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sendingTest, setSendingTest] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    kind: "post" | "log";
    title: string;
  } | null>(null);

  const isReadOnly = adminRole === "Support Auditor";
  const latestRecipients = dispatchLogs[0]?.recipientsCount || 0;
  const totalPublished =
    customPosts.filter((p) => p.status === "published").length + pulseArticles.length;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || (!excerpt.trim() && !body.trim())) {
      toast.error("Please add a title and article content.");
      return;
    }

    setIsSubmitting(true);
    try {
      const bulletPoints = bulletsText
        .split("\n")
        .map((line) => line.replace(/^[-•*]\s*/, "").trim())
        .filter(Boolean);

      const res = await fetch("/api/admin/blog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          excerpt: excerpt.trim(),
          body: body.trim(),
          bulletPoints,
          actionPrompt: actionPrompt.trim(),
          status,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.post) {
        throw new Error(data.error || "Failed to save blog post.");
      }

      setCustomPosts((prev) => [data.post, ...prev]);
      toast.success(
        status === "published"
          ? "Article published live to ajose.ng/blog!"
          : "Draft saved."
      );
      setIsComposerOpen(false);
      setTitle("");
      setExcerpt("");
      setBody("");
      setBulletsText("");
      setActionPrompt("");
      setActiveTab("custom");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save blog post.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (post: BlogPost) => {
    setBusyId(post.id);
    const nextStatus = post.status === "published" ? "draft" : "published";
    try {
      const res = await fetch("/api/admin/blog", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: post.id, status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to update post.");
      setCustomPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, status: nextStatus } : p))
      );
      toast.success(nextStatus === "published" ? "Post published to /blog." : "Moved to draft.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const { id, kind } = pendingDelete;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/blog?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete entry.");
      if (kind === "post") {
        setCustomPosts((prev) => prev.filter((p) => p.id !== id));
      } else {
        setDispatchLogs((prev) => prev.filter((l) => l.id !== id));
      }
      setPendingDelete(null);
      toast.success(kind === "post" ? "Blog article deleted." : "Dispatch log deleted.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSendTestNewsletter = async () => {
    if (!adminEmail) return;
    setSendingTest(true);
    const tid = toast.loading(`Sending today's Daily Pulse preview to ${adminEmail}...`);
    try {
      const res = await fetch(
        `/api/cron/newsletter?testEmail=${encodeURIComponent(adminEmail)}`,
        { method: "POST" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send test newsletter.");
      toast.success(`Test Daily Pulse sent to ${adminEmail}!`, { id: tid });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Test send failed.", { id: tid });
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#0B3022]/10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono font-bold text-[#D4A843] uppercase tracking-widest">
              Editorial &amp; Daily Pulse
            </span>
            <span className="text-[#0B3022]/30">•</span>
            <span className="text-xs text-[#0B3022]/60">Àjọṣe Blog Hub</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-serif text-[#0B3022] tracking-tight">
            Blog &amp; Daily Newsletter
          </h1>
          <p className="text-xs sm:text-sm text-[#0B3022]/70 mt-1">
            Publish articles to the public Àjọṣe Blog and monitor automated Daily Pulse newsletter dispatches separately from user feedback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/blog"
            target="_blank"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F3EEE3] text-[#0B3022] border border-[#0B3022]/15 text-xs font-semibold transition-colors shadow-xs"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#D4A843]" />
            <span>View Live /blog</span>
          </Link>

          {!isReadOnly && (
            <>
              <button
                type="button"
                disabled={sendingTest}
                onClick={handleSendTestNewsletter}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B3022] hover:bg-[#134733] text-[#F3EEE3] text-xs font-bold transition-colors shadow-xs cursor-pointer disabled:opacity-50"
              >
                {sendingTest ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4A843]" />
                ) : (
                  <Send className="w-3.5 h-3.5 text-[#D4A843]" />
                )}
                <span>Send Me Today&apos;s Pulse</span>
              </button>

              <button
                type="button"
                onClick={() => setIsComposerOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D4A843] hover:bg-[#dfba59] text-[#0B3022] text-xs font-extrabold transition-colors shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New Blog Post</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#0B3022]/10 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/65 mb-2">
            <span className="text-xs font-mono font-bold uppercase tracking-wider">Live Blog Articles</span>
            <BookOpen className="w-4 h-4 text-[#0B3022]" />
          </div>
          <div className="text-3xl font-black text-[#0B3022]">{totalPublished}</div>
          <p className="text-xs text-[#0B3022]/60 mt-1">
            {customPosts.filter((p) => p.status === "published").length} custom + {pulseArticles.length} Daily Pulse
          </p>
        </div>

        <div className="bg-white border border-[#0B3022]/10 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/65 mb-2">
            <span className="text-xs font-mono font-bold uppercase tracking-wider">Newsletter Dispatches</span>
            <Mail className="w-4 h-4 text-[#D4A843]" />
          </div>
          <div className="text-3xl font-black text-[#0B3022]">{dispatchLogs.length}</div>
          <p className="text-xs text-[#0B3022]/60 mt-1">Automated 09:00 AM WAT sends</p>
        </div>

        <div className="bg-white border border-[#0B3022]/10 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/65 mb-2">
            <span className="text-xs font-mono font-bold uppercase tracking-wider">Latest Audience</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-3xl font-black text-emerald-700">{latestRecipients}</div>
          <p className="text-xs text-[#0B3022]/60 mt-1">Recipients on most recent send</p>
        </div>

        <div className="bg-[#0B3022] border border-[#D4A843]/40 rounded-2xl p-5 text-[#F3EEE3] shadow-xs">
          <div className="flex items-center justify-between text-[#D4A843] mb-1.5">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider">Today&apos;s Scheduled Pulse</span>
            <Sparkles className="w-4 h-4" />
          </div>
          <p className="text-sm font-bold text-white line-clamp-2 leading-snug">{todayTipTitle}</p>
          <p className="text-[11px] font-mono text-[#D4A843]/90 mt-1.5">{todayTipCategory}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "logs", label: `Daily Newsletter Logs (${dispatchLogs.length})` },
          { id: "custom", label: `Custom Blog Posts (${customPosts.length})` },
          { id: "library", label: `Daily Pulse Library (${pulseArticles.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === tab.id
                ? "bg-[#0B3022] text-[#F3EEE3] shadow-xs"
                : "bg-white text-[#0B3022]/70 hover:text-[#0B3022] border border-[#0B3022]/10"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Daily Newsletter Dispatch Logs */}
      {activeTab === "logs" && (
        <div className="space-y-3">
          {dispatchLogs.length === 0 ? (
            <div className="bg-white border border-[#0B3022]/10 rounded-2xl p-12 text-center text-[#0B3022]/60">
              <Mail className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="font-bold text-[#0B3022]">No newsletter dispatch logs yet</p>
              <p className="text-xs mt-1">Automated 09:00 AM WAT sends will appear here automatically.</p>
            </div>
          ) : (
            dispatchLogs.map((log) => (
              <div
                key={log.id}
                className="bg-white border border-[#0B3022]/10 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#0B3022] text-[#D4A843]">
                      <Calendar className="w-3 h-3" />
                      {log.dateLabel || new Date(log.createdAt).toLocaleDateString()}
                    </span>
                    <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">
                      {log.recipientsCount} recipients delivered
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-[#0B3022]">{log.title}</h3>
                  <p className="text-xs text-[#0B3022]/60 truncate">{log.rawMessage}</p>
                </div>

                {!isReadOnly && (
                  <button
                    type="button"
                    disabled={busyId === log.id}
                    onClick={() =>
                      setPendingDelete({
                        id: log.id,
                        kind: "log",
                        title: log.title || "Newsletter Dispatch Log",
                      })
                    }
                    className="self-start sm:self-center p-2 rounded-xl text-[#0B3022]/40 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                    title="Delete log entry"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Custom Admin Blog Posts */}
      {activeTab === "custom" && (
        <div className="space-y-3">
          {customPosts.length === 0 ? (
            <div className="bg-white border border-[#0B3022]/10 rounded-2xl p-12 text-center text-[#0B3022]/60">
              <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="font-bold text-[#0B3022]">No custom blog articles yet</p>
              <p className="text-xs mt-1 mb-4">
                Your Daily Pulse library is already live on /blog. Click &quot;New Blog Post&quot; to publish announcements, product updates, or event stories.
              </p>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D4A843] text-[#0B3022] text-xs font-extrabold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Write First Blog Post
                </button>
              )}
            </div>
          ) : (
            customPosts.map((post) => (
              <div
                key={post.id}
                className="bg-white border border-[#0B3022]/10 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#F3EEE3] text-[#0B3022]">
                      {post.category}
                    </span>
                    <span
                      className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full ${
                        post.status === "published"
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {post.status === "published" ? "Published" : "Draft"}
                    </span>
                    <span className="text-[11px] font-mono text-[#0B3022]/50">
                      {post.readTime}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#0B3022]">{post.title}</h3>
                  <p className="text-xs text-[#0B3022]/70 line-clamp-2">{post.excerpt}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {post.status === "published" && (
                    <Link
                      href={`/blog/${post.slug}`}
                      target="_blank"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3EEE3] hover:bg-[#e9e1d0] text-[#0B3022] text-xs font-bold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      View
                    </Link>
                  )}
                  {!isReadOnly && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === post.id}
                        onClick={() => handleToggleStatus(post)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#0B3022]/15 text-[#0B3022] hover:bg-[#F3EEE3] text-xs font-bold cursor-pointer"
                      >
                        {post.status === "published" ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" /> Unpublish
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" /> Publish
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === post.id}
                        onClick={() =>
                          setPendingDelete({
                            id: post.id,
                            kind: "post",
                            title: post.title || "Blog Article",
                          })
                        }
                        className="p-2 rounded-xl text-[#0B3022]/40 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete post"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Built-in Daily Pulse Library */}
      {activeTab === "library" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {pulseArticles.map((art) => (
            <div
              key={art.id}
              className="bg-white border border-[#0B3022]/10 rounded-2xl p-5 flex flex-col justify-between gap-3 shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#D4A843]/20 text-[#0B3022]">
                    {art.category}
                  </span>
                  <span className="text-[11px] font-mono text-[#0B3022]/50">{art.readTime}</span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-[#0B3022]">{art.title}</h3>
                <p className="text-xs text-[#0B3022]/70 mt-1.5 line-clamp-2">{art.excerpt}</p>
              </div>
              <div className="pt-2 border-t border-[#0B3022]/10 flex items-center justify-between">
                <span className="text-[11px] font-mono text-[#0B3022]/50">Auto-published on /blog</span>
                <Link
                  href={`/blog/${art.slug}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0B3022] hover:text-[#D4A843]"
                >
                  Read Article <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Composer Modal */}
      {isComposerOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="bg-[#0B3022] border border-[#D4A843]/40 rounded-3xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto p-6 sm:p-8 text-[#F3EEE3] relative shadow-2xl">
            <button
              type="button"
              onClick={() => setIsComposerOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-full bg-white/10 hover:bg-white/20 text-[#F3EEE3]"
            >
              <X className="w-4 h-4" />
            </button>

            <h2 className="text-xl font-bold font-serif text-white mb-1">Publish Blog Article</h2>
            <p className="text-xs text-[#F3EEE3]/70 mb-6">
              Articles published here appear immediately on ajose.ng/blog with their own shareable URL.
            </p>

            <form onSubmit={handlePublish} className="space-y-4">
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-[#D4A843] font-bold mb-1.5">
                  Headline *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., How to Split an Owambe VIP Table Without Chasing Friends"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/20 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#D4A843]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-[#D4A843] font-bold mb-1.5">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E3A2A] border border-white/20 text-sm text-white focus:outline-none focus:border-[#D4A843]"
                  >
                    {BLOG_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-[#D4A843] font-bold mb-1.5">
                    Visibility
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as "published" | "draft")}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E3A2A] border border-white/20 text-sm text-white focus:outline-none focus:border-[#D4A843]"
                  >
                    <option value="published">Publish Live to /blog</option>
                    <option value="draft">Save as Draft</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-[#D4A843] font-bold mb-1.5">
                  Short Summary / Excerpt *
                </label>
                <textarea
                  rows={2}
                  required
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="1–2 sentences summarizing the post for the /blog card..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/20 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#D4A843]"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-[#D4A843] font-bold mb-1.5">
                  Full Article Body *
                </label>
                <textarea
                  rows={5}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write your article paragraphs here (blank lines create new paragraphs)..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/20 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#D4A843]"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-[#D4A843] font-bold mb-1.5">
                  Key Takeaways (Optional, one per line)
                </label>
                <textarea
                  rows={3}
                  value={bulletsText}
                  onChange={(e) => setBulletsText(e.target.value)}
                  placeholder="Automate contributions via Mono Direct Debit&#10;Earn +5 Trust Score every on-time turn"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/20 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#D4A843]"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-[#D4A843] font-bold mb-1.5">
                  Action Prompt (Optional)
                </label>
                <input
                  type="text"
                  value={actionPrompt}
                  onChange={(e) => setActionPrompt(e.target.value)}
                  placeholder="e.g., Start your next circle on ajose.ng/dashboard"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/20 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#D4A843]"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(false)}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2 text-xs font-bold text-[#F3EEE3]/70 hover:text-white cursor-pointer rounded-xl border border-white/15 sm:border-transparent"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#D4A843] hover:bg-[#e1b853] text-[#0B3022] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>{status === "published" ? "Publish to Blog" : "Save Draft"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Hold-to-Confirm Delete Modal */}
      {pendingDelete && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border border-rose-200 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-6 bg-rose-50 border-b border-rose-200 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-rose-950">
                  Delete {pendingDelete.kind === "post" ? "Blog Article" : "Dispatch Log"}?
                </h3>
                <p className="text-xs text-rose-800/80 mt-0.5">
                  This action permanently removes the entry and cannot be undone.
                </p>
              </div>
              <button
                type="button"
                disabled={busyId === pendingDelete.id}
                onClick={() => setPendingDelete(null)}
                className="p-1.5 rounded-lg text-rose-900/50 hover:text-rose-900 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/10">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#0B3022]/55 font-bold mb-1">
                  {pendingDelete.kind === "post" ? "Article Headline" : "Dispatch Entry"}
                </p>
                <p className="text-sm font-bold text-[#0B3022] break-words">
                  {pendingDelete.title}
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={busyId === pendingDelete.id}
                  onClick={() => setPendingDelete(null)}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-[#0B3022]/15 hover:bg-[#FAF7F0] text-xs font-bold text-[#0B3022] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <HoldToConfirmButton
                  label={
                    pendingDelete.kind === "post"
                      ? "Delete Article"
                      : "Delete Dispatch Log"
                  }
                  holdingLabel="Deleting..."
                  loadingLabel="Deleting..."
                  durationMs={pendingDelete.kind === "post" ? 2000 : 1500}
                  variant="danger"
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  onConfirm={handleConfirmDelete}
                  loading={busyId === pendingDelete.id}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
