"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { createClient } from "@/utils/supabase/client";
import { toast } from "sonner";
import {
  Send,
  Pin,
  PinOff,
  Reply,
  Trash2,
  Flag,
  Megaphone,
  ShieldCheck,
  EyeOff,
  X,
  Loader2,
  MessageSquare,
  ChevronUp,
  ArrowDown,
  ArrowLeft,
  ExternalLink,
  Archive,
  VolumeX,
  Volume2,
  AlertTriangle,
} from "lucide-react";
import Link from "next/link";
import { getAliasAvatar } from "@/utils/alias";

export interface ChatMessage {
  id: string;
  group_id: string;
  sender_id: string | null;
  sender_alias: string;
  sender_role: "member" | "admin" | "system";
  sender_turn?: number | null;
  message_type: "text" | "announcement" | "system";
  body: string;
  reply_to_id: string | null;
  is_pinned: boolean;
  is_deleted?: boolean;
  created_at: string;
}

interface ChatMemberDirectoryEntry {
  userId: string;
  alias: string;
  role: string;
  payoutTurn: number | null;
  circleMutedUntil?: string | null;
}

interface MuteInfo {
  isMuted: boolean;
  scope: "platform" | "circle" | null;
  mutedUntil: string | null;
  reason: string | null;
}

interface CircleChatClientProps {
  groupId: string;
  groupName: string;
  currentUserId: string;
  isAdmin: boolean;
  isArchived?: boolean;
  onMessagesRead?: () => void;
  onBack?: () => void;
  showCircleLink?: boolean;
  embedded?: boolean;
}

export function CircleChatClient({
  groupId,
  groupName,
  currentUserId,
  isAdmin,
  isArchived: initialArchived = false,
  onMessagesRead,
  onBack,
  showCircleLink = false,
  embedded = false,
}: CircleChatClientProps) {
  const supabase = useMemo(() => createClient(), []);
  const onMessagesReadRef = useRef(onMessagesRead);
  useEffect(() => {
    onMessagesReadRef.current = onMessagesRead;
  }, [onMessagesRead]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pinnedMessage, setPinnedMessage] = useState<ChatMessage | null>(null);
  const [members, setMembers] = useState<ChatMemberDirectoryEntry[]>([]);
  const [currentUserAlias, setCurrentUserAlias] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [isArchived, setIsArchived] = useState(initialArchived);
  const [muteInfo, setMuteInfo] = useState<MuteInfo>({
    isMuted: false,
    scope: null,
    mutedUntil: null,
    reason: null,
  });

  // Composer state
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isAnnouncement, setIsAnnouncement] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);

  // Moderation report modal state
  const [reportingMessage, setReportingMessage] = useState<ChatMessage | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [isReporting, setIsReporting] = useState(false);

  // Scroll helpers
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);

  const memberMapRef = useRef<Map<string, ChatMemberDirectoryEntry>>(new Map());

  const scrollToBottom = useCallback((smooth = true) => {
    bottomAnchorRef.current?.scrollIntoView({
      behavior: smooth ? "smooth" : "auto",
      block: "end",
    });
  }, []);

  const markAsRead = useCallback(async () => {
    try {
      await fetch(`/api/groups/${groupId}/messages/read`, { method: "POST" });
      onMessagesReadRef.current?.();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("ajose:chat-unread-changed"));
      }
    } catch (_) {}
  }, [groupId]);

  // 1. Initial Fetch
  useEffect(() => {
    let active = true;

    const loadChat = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/groups/${groupId}/messages?limit=50`);
        const data = await res.json();
        if (!active) return;

        if (!res.ok) {
          toast.error(data.error || "Could not load circle chat.");
          return;
        }

        if (data.tableMissing) {
          setTableMissing(true);
          return;
        }

        const dir = new Map<string, ChatMemberDirectoryEntry>();
        for (const m of data.members || []) {
          dir.set(m.userId, m);
        }
        memberMapRef.current = dir;

        setMembers(data.members || []);
        setMessages(data.messages || []);
        setPinnedMessage(data.pinnedMessage || null);
        setHasMore(Boolean(data.hasMore));
        setCurrentUserAlias(data.currentUserAlias || "");
        if (typeof data.isArchived === "boolean") {
          setIsArchived(data.isArchived);
        }
        if (data.muteInfo) {
          setMuteInfo(data.muteInfo);
        }

        if (!data.isArchived) {
          markAsRead();
        }
        setTimeout(() => scrollToBottom(false), 60);
      } catch (_) {
        if (active) toast.error("Network error while loading chat.");
      } finally {
        if (active) setIsLoading(false);
      }
    };

    loadChat();
    return () => {
      active = false;
    };
  }, [groupId, markAsRead, scrollToBottom]);

  // 2. Supabase Realtime Subscription on group_messages (skip for archived read-only circles)
  useEffect(() => {
    if (tableMissing || isArchived) return;

    const channel = supabase
      .channel(`circle-chat-${groupId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "group_messages",
          filter: `group_id=eq.${groupId}`,
        },
        (payload) => {
          const row = payload.new as any;
          if (!row?.id) return;

          const senderMeta = row.sender_id ? memberMapRef.current.get(row.sender_id) : null;
          const incoming: ChatMessage = {
            id: row.id,
            group_id: row.group_id,
            sender_id: row.sender_id,
            sender_alias:
              row.sender_role === "system"
                ? "Àjọṣe"
                : senderMeta?.alias || row.sender_alias || "@Saver",
            sender_role: row.sender_role,
            sender_turn: senderMeta?.payoutTurn ?? null,
            message_type: row.message_type,
            body: row.deleted_at ? "This message was deleted." : row.body,
            reply_to_id: row.reply_to_id,
            is_pinned: Boolean(row.is_pinned && !row.deleted_at),
            is_deleted: Boolean(row.deleted_at),
            created_at: row.created_at,
          };

          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming];
          });

          if (incoming.sender_id !== currentUserId) {
            markAsRead();
          }

          // Auto-scroll if already near bottom
          const el = scrollContainerRef.current;
          if (el) {
            const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
            if (distFromBottom < 140 || incoming.sender_id === currentUserId) {
              setTimeout(() => scrollToBottom(true), 40);
            } else {
              setShowScrollDown(true);
            }
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "group_messages",
          filter: `group_id=eq.${groupId}`,
        },
        (payload) => {
          const row = payload.new as any;
          if (!row?.id) return;

          setMessages((prev) =>
            prev.map((m) =>
              m.id === row.id
                ? {
                    ...m,
                    body: row.deleted_at ? "This message was deleted." : row.body,
                    is_deleted: Boolean(row.deleted_at),
                    is_pinned: Boolean(row.is_pinned && !row.deleted_at),
                  }
                : m
            )
          );

          if (row.is_pinned && !row.deleted_at) {
            setPinnedMessage({
              id: row.id,
              group_id: row.group_id,
              sender_id: row.sender_id,
              sender_alias: row.sender_alias,
              sender_role: row.sender_role,
              message_type: row.message_type,
              body: row.body,
              reply_to_id: row.reply_to_id,
              is_pinned: true,
              created_at: row.created_at,
            });
          } else {
            setPinnedMessage((curr) => (curr && curr.id === row.id ? null : curr));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, currentUserId, supabase, tableMissing, isArchived, markAsRead, scrollToBottom]);

  // Load older messages
  const handleLoadOlder = async () => {
    if (isLoadingMore || messages.length === 0) return;
    setIsLoadingMore(true);
    try {
      const oldest = messages[0].created_at;
      const res = await fetch(
        `/api/groups/${groupId}/messages?before=${encodeURIComponent(oldest)}&limit=50`
      );
      const data = await res.json();
      if (res.ok && data.messages) {
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const uniqueOlder = (data.messages as ChatMessage[]).filter(
            (m) => !existingIds.has(m.id)
          );
          return [...uniqueOlder, ...prev];
        });
        setHasMore(Boolean(data.hasMore));
      }
    } catch (_) {
      toast.error("Could not load earlier messages.");
    } finally {
      setIsLoadingMore(false);
    }
  };

  // Handle typing & @mention detection
  const handleDraftChange = (value: string) => {
    setDraft(value);
    const match = value.match(/(?:^|\s)@([a-zA-Z0-9_]*)$/);
    if (match) {
      setMentionQuery(match[1].toLowerCase());
    } else {
      setMentionQuery(null);
    }
  };

  const insertMention = (aliasTag: string) => {
    const clean = aliasTag.startsWith("@") ? aliasTag : `@${aliasTag}`;
    const updated = draft.replace(/(?:^|\s)@[a-zA-Z0-9_]*$/, (m) => {
      const leadingSpace = m.startsWith(" ") ? " " : "";
      return `${leadingSpace}${clean} `;
    });
    setDraft(updated);
    setMentionQuery(null);
    inputRef.current?.focus();
  };

  const filteredMentionMembers =
    mentionQuery !== null
      ? members
          .filter(
            (m) =>
              m.userId !== currentUserId &&
              m.alias.replace(/^@/, "").toLowerCase().includes(mentionQuery)
          )
          .slice(0, 6)
      : [];

  // Send message
  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);
    try {
      const res = await fetch(`/api/groups/${groupId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: trimmed,
          message_type: isAdmin && isAnnouncement ? "announcement" : "text",
          reply_to_id: replyingTo?.id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.muted || data.autoMuted) {
          setMuteInfo({
            isMuted: true,
            scope: data.autoMuted ? "platform" : "circle",
            mutedUntil: data.mutedUntil || null,
            reason: data.error || "Your chat access is temporarily muted.",
          });
        }
        toast.error(data.error || "Could not send message.", { duration: 6000 });
        return;
      }

      if (data.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
        );
      }

      setDraft("");
      setReplyingTo(null);
      setIsAnnouncement(false);
      setMentionQuery(null);
      setTimeout(() => scrollToBottom(true), 40);
    } catch (_) {
      toast.error("Network error sending message.");
    } finally {
      setIsSending(false);
    }
  };

  // Delete or Pin/Unpin message
  const handleMessageAction = async (messageId: string, action: "delete" | "pin" | "unpin") => {
    try {
      const res = await fetch(`/api/groups/${groupId}/messages/${messageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Action failed.");
        return;
      }

      if (action === "delete") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? { ...m, body: "This message was deleted.", is_deleted: true, is_pinned: false }
              : m
          )
        );
        setPinnedMessage((curr) => (curr?.id === messageId ? null : curr));
        toast.success("Message deleted.");
      } else if (action === "pin") {
        const target = messages.find((m) => m.id === messageId) || null;
        setMessages((prev) =>
          prev.map((m) => ({ ...m, is_pinned: m.id === messageId }))
        );
        if (target) setPinnedMessage({ ...target, is_pinned: true });
        toast.success("Pinned to top of circle chat.");
      } else {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, is_pinned: false } : m))
        );
        setPinnedMessage(null);
        toast.success("Message unpinned.");
      }
    } catch (_) {
      toast.error("Network error updating message.");
    }
  };

  // Circle Organizer: Mute (24h) or Unmute a disruptive member inside this circle
  const handleToggleCircleMute = async (targetUserId: string, alias: string) => {
    const entry = members.find((m) => m.userId === targetUserId);
    const currentlyMuted = Boolean(
      entry?.circleMutedUntil && new Date(entry.circleMutedUntil).getTime() > Date.now()
    );
    const hours = currentlyMuted ? 0 : 24;

    try {
      const res = await fetch(`/api/groups/${groupId}/members/${targetUserId}/mute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hours }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update member mute status.");
        return;
      }

      setMembers((prev) =>
        prev.map((m) =>
          m.userId === targetUserId
            ? { ...m, circleMutedUntil: data.mutedUntil || null }
            : m
        )
      );
      toast.success(
        currentlyMuted
          ? `${alias} has been unmuted in this circle.`
          : `${alias} has been muted in this circle for 24 hours.`
      );
    } catch (_) {
      toast.error("Network error updating mute status.");
    }
  };

  // Report message
  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingMessage || !reportReason.trim()) return;
    setIsReporting(true);
    try {
      const res = await fetch(
        `/api/groups/${groupId}/messages/${reportingMessage.id}/report`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reportReason.trim() }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not submit report.");
        return;
      }
      toast.success(data.message || "Message reported to Trust & Safety.");
      setReportingMessage(null);
      setReportReason("");
    } catch (_) {
      toast.error("Network error submitting report.");
    } finally {
      setIsReporting(false);
    }
  };

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(dist > 220);
  };

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  };

  const formatDateDivider = (iso: string) => {
    try {
      const d = new Date(iso);
      const today = new Date();
      if (d.toDateString() === today.toDateString()) return "Today";
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
      return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
    } catch {
      return "";
    }
  };

  // Highlight @alias mentions cleanly
  const renderMessageBody = (text: string, isMine: boolean) => {
    const parts = text.split(/(@[a-zA-Z0-9_]{3,20})/g);
    return parts.map((part, idx) =>
      part.startsWith("@") ? (
        <span
          key={idx}
          className={`font-mono font-bold ${
            isMine ? "text-[#D4A843]" : "text-[#0B3022] bg-[#D4A843]/20 px-1 rounded"
          }`}
        >
          {part}
        </span>
      ) : (
        <span key={idx}>{part}</span>
      )
    );
  };

  if (tableMissing) {
    return (
      <div className="bg-white border border-[#0B3022]/15 rounded-3xl p-8 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-[#0B3022] text-[#D4A843] mx-auto flex items-center justify-center">
          <MessageSquare className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-[#0B3022]">Circle Chat Setup Pending</h3>
        <p className="text-xs sm:text-sm text-[#0B3022]/70 max-w-md mx-auto">
          Run the database migration{" "}
          <code className="bg-[#F3EEE3] px-1.5 py-0.5 rounded font-mono text-xs">
            supabase/migrations/20261202_enforce_aliases_and_chat.sql
          </code>{" "}
          in your Supabase SQL Editor to activate live Circle Chat.
        </p>
      </div>
    );
  }

  return (
    <div
      className={
        embedded
          ? "bg-white flex flex-col h-full min-h-0 overflow-hidden"
          : "bg-white border border-[#0B3022]/12 rounded-3xl overflow-hidden shadow-sm flex flex-col h-[calc(100dvh-230px)] min-h-[460px] max-h-[760px]"
      }
    >
      {/* Chat Header */}
      <div className="bg-[#0B3022] text-[#F3EEE3] px-3.5 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="lg:hidden p-2 -ml-1 rounded-xl text-[#F3EEE3]/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 min-w-[38px] min-h-[38px] flex items-center justify-center"
              aria-label="Back to circle chats"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-[#D4A843]/20 border border-[#D4A843]/40 flex items-center justify-center text-[#D4A843] shrink-0">
            <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                {groupName}
              </h2>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider font-bold bg-[#D4A843]/20 border border-[#D4A843]/40 text-[#D4A843] px-2 py-0.5 rounded-full shrink-0">
                <EyeOff className="w-2.5 h-2.5" /> Alias Only
              </span>
            </div>
            <p className="text-[11px] text-[#F3EEE3]/70 truncate">
              {members.length} members • You:{" "}
              <strong className="text-[#D4A843] font-mono">{currentUserAlias || "@Saver"}</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {showCircleLink && (
            <Link
              href={`/dashboard/groups/${groupId}`}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0B3022] bg-[#D4A843] hover:bg-[#e0b654] px-3 py-1.5 rounded-full transition-colors whitespace-nowrap"
            >
              <span className="hidden sm:inline">View Circle</span>
              <span className="sm:hidden">Roster</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}
          {isArchived ? (
            <div className="hidden lg:flex items-center gap-1.5 text-[11px] font-mono text-[#D4A843] bg-[#D4A843]/15 px-3 py-1.5 rounded-full border border-[#D4A843]/35">
              <Archive className="w-3.5 h-3.5" />
              <span>Archived</span>
            </div>
          ) : (
            <div className="hidden lg:flex items-center gap-1.5 text-[11px] font-mono text-[#F3EEE3]/70 bg-white/[0.06] px-3 py-1.5 rounded-full border border-white/10">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Live</span>
            </div>
          )}
        </div>
      </div>

      {/* Privacy & Safety Strip */}
      <div className="bg-[#F3EEE3]/85 border-b border-[#0B3022]/10 px-4 sm:px-6 py-2 flex items-center gap-2 text-[11px] text-[#0B3022]/75 shrink-0">
        <ShieldCheck className="w-3.5 h-3.5 text-[#D4A843] shrink-0" />
        <span className="leading-snug">
          Real names &amp; phone numbers are hidden here. Group chat only — never share your BVN, PIN, or OTPs.
        </span>
      </div>

      {/* Pinned Announcement Bar */}
      {pinnedMessage && (
        <div className="bg-[#D4A843]/15 border-b border-[#D4A843]/35 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2 min-w-0">
            <Pin className="w-3.5 h-3.5 text-[#0B3022] shrink-0 mt-0.5" />
            <div className="min-w-0 text-xs text-[#0B3022]">
              <span className="font-mono font-bold text-[10px] uppercase tracking-wider text-[#0B3022]/70 block">
                Pinned by {pinnedMessage.sender_alias}
              </span>
              <p className="truncate font-medium">{pinnedMessage.body}</p>
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => handleMessageAction(pinnedMessage.id, "unpin")}
              className="p-1.5 rounded-lg hover:bg-[#0B3022]/10 text-[#0B3022]/70 cursor-pointer shrink-0"
              title="Unpin message"
            >
              <PinOff className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Messages Feed */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 sm:px-5 py-3.5 space-y-3 bg-[#FAF7F0] relative overscroll-contain"
      >
        {isLoading ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-[#0B3022]/50">
            <Loader2 className="w-6 h-6 animate-spin text-[#D4A843]" />
            <span className="text-xs font-mono">Loading encrypted circle chat...</span>
          </div>
        ) : (
          <>
            {hasMore && (
              <div className="flex justify-center pb-2">
                <button
                  type="button"
                  onClick={handleLoadOlder}
                  disabled={isLoadingMore}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-[#0B3022]/15 text-xs font-bold text-[#0B3022] hover:border-[#D4A843] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isLoadingMore ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" />
                  )}
                  <span>Load earlier messages</span>
                </button>
              </div>
            )}

            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10">
                <div className="w-14 h-14 rounded-2xl bg-[#0B3022]/8 flex items-center justify-center text-[#0B3022] mb-3">
                  <MessageSquare className="w-6 h-6 text-[#D4A843]" />
                </div>
                <h3 className="text-base font-bold text-[#0B3022]">
                  Welcome to {groupName} Chat
                </h3>
                <p className="text-xs text-[#0B3022]/65 max-w-sm mt-1 leading-relaxed">
                  Say hello to your circle! Everyone chats using their public{" "}
                  <strong className="font-mono">@alias</strong> so real names stay private. Type{" "}
                  <code className="bg-white px-1.5 py-0.5 rounded border border-[#0B3022]/10 font-mono">@</code>{" "}
                  to mention a circle member.
                </p>
              </div>
            ) : (
              messages.map((msg, index) => {
                const prevMsg = index > 0 ? messages[index - 1] : null;
                const currentDay = new Date(msg.created_at).toDateString();
                const prevDay = prevMsg ? new Date(prevMsg.created_at).toDateString() : null;
                const showDateHeader = currentDay !== prevDay;

                const isMine = msg.sender_id === currentUserId;
                const isSystem = msg.message_type === "system" || msg.sender_role === "system";
                const isAnnounce = msg.message_type === "announcement";
                const repliedMsg = msg.reply_to_id
                  ? messages.find((m) => m.id === msg.reply_to_id)
                  : null;
                const avatar = getAliasAvatar(msg.sender_alias);

                return (
                  <div key={msg.id} className="space-y-2.5">
                    {showDateHeader && (
                      <div className="flex items-center justify-center my-2">
                        <span className="px-3 py-0.5 rounded-full bg-[#0B3022]/[0.07] text-[#0B3022]/65 text-[10px] font-mono font-bold uppercase tracking-wider">
                          {formatDateDivider(msg.created_at)}
                        </span>
                      </div>
                    )}

                    {isSystem ? (
                      <div className="flex justify-center">
                        <div className="max-w-md px-3.5 py-1.5 rounded-full bg-[#0B3022]/[0.06] border border-[#0B3022]/10 text-[11px] text-[#0B3022]/80 text-center font-medium">
                          {renderMessageBody(msg.body, false)}
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`group flex items-end gap-2 ${
                          isMine ? "justify-end" : "justify-start"
                        }`}
                      >
                        {!isMine && (
                          <div
                            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-[11px] font-mono font-bold shrink-0 mb-0.5 ${avatar.colorClass}`}
                            title={msg.sender_alias}
                          >
                            {avatar.initial}
                          </div>
                        )}

                        <div
                          className={`max-w-[86%] sm:max-w-[78%] lg:max-w-[72%] min-w-0 flex flex-col ${
                            isMine ? "items-end" : "items-start"
                          }`}
                        >
                          {/* Sender Alias & Role Pill */}
                          <div
                            className={`flex items-center gap-1.5 mb-1 px-1 flex-wrap ${
                              isMine ? "justify-end" : "justify-start"
                            }`}
                          >
                            <span className="text-[11px] font-mono font-bold text-[#0B3022]">
                              {isMine ? `${msg.sender_alias} (You)` : msg.sender_alias}
                            </span>
                            {msg.sender_role === "admin" && (
                              <span className="text-[9px] font-mono uppercase tracking-wider font-bold bg-[#0B3022] text-[#D4A843] px-1.5 py-0.5 rounded-full">
                                Organizer
                              </span>
                            )}
                            {msg.sender_turn && msg.sender_role !== "admin" && (
                              <span className="text-[9px] font-mono uppercase tracking-wider font-bold bg-[#0B3022]/10 text-[#0B3022]/75 px-1.5 py-0.5 rounded-full">
                                Turn #{msg.sender_turn}
                              </span>
                            )}
                            <span className="text-[10px] font-mono text-[#0B3022]/45">
                              {formatTime(msg.created_at)}
                            </span>
                          </div>

                          {/* Bubble */}
                          <div
                            className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words shadow-2xs relative ${
                              msg.is_deleted
                                ? "bg-gray-100 text-gray-400 italic border border-gray-200"
                                : isAnnounce
                                ? "bg-[#0B3022] text-[#F3EEE3] border-2 border-[#D4A843] shadow-md"
                                : isMine
                                ? "bg-[#0B3022] text-[#F3EEE3] rounded-br-sm"
                                : "bg-white text-[#0B3022] border border-[#0B3022]/12 rounded-bl-sm"
                            }`}
                          >
                            {isAnnounce && !msg.is_deleted && (
                              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider font-bold text-[#D4A843] mb-1 pb-1 border-b border-white/15">
                                <Megaphone className="w-3 h-3" />
                                <span>Organizer Announcement</span>
                              </div>
                            )}

                            {repliedMsg && !msg.is_deleted && (
                              <div
                                className={`mb-2 px-2.5 py-1.5 rounded-xl text-[11px] border-l-2 ${
                                  isMine || isAnnounce
                                    ? "bg-white/10 border-[#D4A843] text-[#F3EEE3]/85"
                                    : "bg-[#F3EEE3] border-[#0B3022] text-[#0B3022]/75"
                                }`}
                              >
                                <span className="font-mono font-bold block text-[10px]">
                                  {repliedMsg.sender_alias}
                                </span>
                                <span className="line-clamp-1">{repliedMsg.body}</span>
                              </div>
                            )}

                            <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                              {msg.is_deleted
                                ? msg.body
                                : renderMessageBody(msg.body, isMine || isAnnounce)}
                            </p>
                          </div>

                          {/* Quick Action Controls */}
                          {!msg.is_deleted && !isArchived && (
                            <div
                              className={`flex items-center gap-1 mt-1 px-1 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity ${
                                isMine ? "justify-end" : "justify-start"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingTo(msg);
                                  inputRef.current?.focus();
                                }}
                                className="p-1 text-[#0B3022]/55 hover:text-[#0B3022] rounded-md hover:bg-[#0B3022]/5 cursor-pointer"
                                title="Reply"
                              >
                                <Reply className="w-3.5 h-3.5" />
                              </button>

                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleMessageAction(
                                      msg.id,
                                      msg.is_pinned ? "unpin" : "pin"
                                    )
                                  }
                                  className="p-1 text-[#0B3022]/55 hover:text-[#D4A843] rounded-md hover:bg-[#0B3022]/5 cursor-pointer"
                                  title={msg.is_pinned ? "Unpin" : "Pin message"}
                                >
                                  {msg.is_pinned ? (
                                    <PinOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Pin className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}

                              {(isMine || isAdmin) && (
                                <button
                                  type="button"
                                  onClick={() => handleMessageAction(msg.id, "delete")}
                                  className="p-1 text-[#0B3022]/55 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer"
                                  title="Delete message"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {isAdmin && !isMine && msg.sender_id && msg.sender_role !== "admin" && (() => {
                                const memberObj = members.find((m) => m.userId === msg.sender_id);
                                const isMemberMuted = Boolean(
                                  memberObj?.circleMutedUntil &&
                                  new Date(memberObj.circleMutedUntil).getTime() > Date.now()
                                );
                                return (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleCircleMute(msg.sender_id!, msg.sender_alias)}
                                    className={`p-1 rounded-md cursor-pointer ${
                                      isMemberMuted
                                        ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                                        : "text-[#0B3022]/55 hover:text-amber-700 hover:bg-amber-50"
                                    }`}
                                    title={isMemberMuted ? `Unmute ${msg.sender_alias}` : `Mute ${msg.sender_alias} in this circle (24h)`}
                                  >
                                    {isMemberMuted ? (
                                      <Volume2 className="w-3.5 h-3.5" />
                                    ) : (
                                      <VolumeX className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                );
                              })()}

                              {!isMine && (
                                <button
                                  type="button"
                                  onClick={() => setReportingMessage(msg)}
                                  className="p-1 text-[#0B3022]/55 hover:text-amber-600 rounded-md hover:bg-amber-50 cursor-pointer"
                                  title="Report message"
                                >
                                  <Flag className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={bottomAnchorRef} />
          </>
        )}

        {/* Jump to Latest Floating Button */}
        {showScrollDown && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="sticky bottom-2 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-[#0B3022] text-[#D4A843] text-xs font-bold shadow-lg border border-[#D4A843]/40 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>New messages</span>
          </button>
        )}
      </div>

      {/* Composer Footer (Archived / Muted / Active Input) */}
      {isArchived ? (
        <div className="bg-[#F3EEE3] border-t border-[#0B3022]/12 px-4 py-3.5 shrink-0 flex items-center justify-center gap-2.5 text-center">
          <Archive className="w-4 h-4 text-[#0B3022]/70 shrink-0" />
          <p className="text-xs text-[#0B3022]/80 font-medium leading-snug">
            <strong>Circle Completed &amp; Archived.</strong> Chat history is preserved read-only so your active chats stay clutter-free.
          </p>
        </div>
      ) : muteInfo.isMuted ? (
        <div className="bg-amber-50 border-t border-amber-200 px-4 py-3.5 shrink-0 flex items-center justify-center gap-2.5 text-center">
          <VolumeX className="w-4 h-4 text-amber-700 shrink-0" />
          <p className="text-xs text-amber-900 font-medium leading-snug">
            <strong>Chat Temporarily Muted</strong>
            {muteInfo.mutedUntil ? ` until ${new Date(muteInfo.mutedUntil).toLocaleString()}` : ""}.{" "}
            {muteInfo.reason || "You can still read circle messages."}
          </p>
        </div>
      ) : (
      <div className="bg-white border-t border-[#0B3022]/10 p-3 sm:p-4 shrink-0 relative">
        {/* @Mention Autocomplete Dropdown (strictly @aliases) */}
        {filteredMentionMembers.length > 0 && (
          <div className="absolute bottom-full left-3 right-3 sm:left-4 sm:right-auto sm:w-72 mb-2 bg-white border border-[#0B3022]/15 rounded-2xl shadow-xl overflow-hidden z-30">
            <div className="px-3 py-1.5 bg-[#F3EEE3] text-[10px] font-mono uppercase tracking-wider font-bold text-[#0B3022]/70">
              Mention Circle Member
            </div>
            <div className="divide-y divide-gray-100 max-h-44 overflow-y-auto">
              {filteredMentionMembers.map((m) => (
                <button
                  key={m.userId}
                  type="button"
                  onClick={() => insertMention(m.alias)}
                  className="w-full px-3 py-2 text-left hover:bg-[#F3EEE3]/70 flex items-center justify-between text-xs cursor-pointer"
                >
                  <span className="font-mono font-bold text-[#0B3022]">{m.alias}</span>
                  <span className="text-[10px] font-mono text-[#0B3022]/55">
                    {m.role === "admin" ? "Organizer" : m.payoutTurn ? `Turn #${m.payoutTurn}` : "Member"}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Reply Preview Strip */}
        {replyingTo && (
          <div className="mb-2.5 px-3 py-2 rounded-xl bg-[#F3EEE3] border-l-2 border-[#D4A843] flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <span className="font-mono font-bold text-[#0B3022] text-[11px] block">
                Replying to {replyingTo.sender_alias}
              </span>
              <p className="text-[#0B3022]/70 truncate">{replyingTo.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              className="p-1 text-[#0B3022]/50 hover:text-[#0B3022] rounded-lg cursor-pointer shrink-0"
              aria-label="Cancel reply"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Admin Announcement Toggle */}
        {isAdmin && (
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setIsAnnouncement((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                isAnnouncement
                  ? "bg-[#0B3022] text-[#D4A843] shadow-xs"
                  : "bg-[#F3EEE3] text-[#0B3022]/70 hover:text-[#0B3022]"
              }`}
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>{isAnnouncement ? "Announcement Mode ON (Alerts all members)" : "Post as Announcement"}</span>
            </button>

            {draft.length > 800 && (
              <span className="text-[11px] font-mono text-amber-700 font-bold">
                {draft.length}/1000
              </span>
            )}
          </div>
        )}

        <form onSubmit={handleSend} className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            rows={1}
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            maxLength={1000}
            placeholder={
              isAnnouncement
                ? "Write an announcement for the whole circle..."
                : "Message circle as your @alias... (type @ to mention)"
            }
            className="flex-1 resize-none px-4 py-2.5 rounded-2xl border border-[#0B3022]/15 bg-[#FAF7F0] text-[#0B3022] placeholder-[#0B3022]/45 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#D4A843] max-h-28 min-h-[44px]"
          />
          <button
            type="submit"
            disabled={isSending || !draft.trim()}
            className="h-[44px] w-[44px] sm:w-auto sm:px-5 rounded-2xl bg-[#0B3022] hover:bg-[#124532] text-[#D4A843] font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-40"
            aria-label="Send message"
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </>
            )}
          </button>
        </form>
      </div>
      )}

      {/* Report Message Modal */}
      {reportingMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 text-left shadow-2xl border border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-amber-700 font-bold">
                <AlertTriangle className="w-5 h-5" />
                <span>Report Message</span>
              </div>
              <button
                type="button"
                onClick={() => setReportingMessage(null)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#0B3022]/75 mb-3">
              Reporting message by <strong className="font-mono">{reportingMessage.sender_alias}</strong> to Àjọṣe Trust &amp; Safety.
            </p>
            <div className="p-3 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/10 text-xs text-[#0B3022]/80 mb-4 line-clamp-3">
              &ldquo;{reportingMessage.body}&rdquo;
            </div>
            <form onSubmit={handleSubmitReport} className="space-y-3">
              <textarea
                rows={3}
                required
                maxLength={500}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Reason (e.g. harassment, spam, scam attempt, sharing private info)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B3022]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportingMessage(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReporting || !reportReason.trim()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isReporting ? "Submitting..." : "Submit Report"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
