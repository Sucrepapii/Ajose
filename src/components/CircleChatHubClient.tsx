"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";
import {
  Search,
  MessageSquare,
  Users,
  Plus,
  EyeOff,
  Loader2,
  ShieldCheck,
  Archive,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { CircleChatClient } from "@/components/CircleChatClient";
import type { ChatRoomSummary } from "@/app/api/chat/rooms/route";

interface CircleChatHubClientProps {
  currentUserId: string;
}

function formatShortTime(iso?: string): string {
  if (!iso) return "";
  try {
    const date = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return "now";
    if (diffMin < 60) return `${diffMin}m`;
    if (date.toDateString() === now.toDateString()) {
      return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export function CircleChatHubClient({ currentUserId }: CircleChatHubClientProps) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlGroupId = searchParams.get("group");

  const [rooms, setRooms] = useState<ChatRoomSummary[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(urlGroupId);
  const [searchQuery, setSearchQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);
  const selectedGroupIdRef = useRef<string | null>(urlGroupId);

  useEffect(() => {
    selectedGroupIdRef.current = selectedGroupId;
  }, [selectedGroupId]);

  // Keep selected group in sync with ?group= query param
  useEffect(() => {
    if (urlGroupId) {
      setSelectedGroupId(urlGroupId);
    }
  }, [urlGroupId]);

  const fetchRooms = useCallback(async (showSpinner = false) => {
    if (showSpinner) setIsLoading(true);
    try {
      const res = await fetch("/api/chat/rooms");
      if (!res.ok) return;
      const data = await res.json();
      setTableMissing(Boolean(data.tableMissing));
      const fetchedRooms: ChatRoomSummary[] = data.rooms || [];
      setRooms(fetchedRooms);

      // Auto-select first active room on landscape tablet/desktop (lg+) if none selected yet
      if (
        !selectedGroupIdRef.current &&
        fetchedRooms.length > 0 &&
        typeof window !== "undefined" &&
        window.innerWidth >= 1024
      ) {
        const firstActive = fetchedRooms.find((r) => !r.isArchived);
        setSelectedGroupId((firstActive || fetchedRooms[0]).id);
      }

      // If deep-linked to an archived room via ?group=..., auto-expand Archived drawer
      if (selectedGroupIdRef.current) {
        const target = fetchedRooms.find((r) => r.id === selectedGroupIdRef.current);
        if (target?.isArchived) {
          setShowArchived(true);
        }
      }
    } catch (_) {
    } finally {
      if (showSpinner) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRooms(true);
  }, [fetchRooms]);

  // Global Realtime listener for all group_messages the user has RLS access to:
  // Updates last-message preview, moves active circle to top (WhatsApp-style), and updates unread count!
  useEffect(() => {
    if (tableMissing) return;

    const channel = supabase
      .channel(`chat-hub-${currentUserId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "group_messages",
        },
        (payload) => {
          const msg = payload.new as any;
          if (!msg?.group_id) return;

          setRooms((prev) => {
            const exists = prev.some((r) => r.id === msg.group_id);
            if (!exists) return prev;

            const isCurrentlyOpen = selectedGroupIdRef.current === msg.group_id;
            const isFromOther = msg.sender_id !== currentUserId;

            const updated = prev.map((r) => {
              if (r.id !== msg.group_id) return r;
              return {
                ...r,
                unreadCount:
                  isCurrentlyOpen || !isFromOther ? r.unreadCount : r.unreadCount + 1,
                lastMessage: {
                  id: msg.id,
                  sender_alias:
                    msg.sender_role === "system" ? "Àjọṣe" : msg.sender_alias || "@Saver",
                  sender_role: msg.sender_role,
                  message_type: msg.message_type,
                  body: msg.deleted_at ? "This message was deleted." : msg.body,
                  created_at: msg.created_at,
                },
              };
            });

            return updated.sort((a, b) => {
              const tA = new Date(a.lastMessage?.created_at || a.createdAt).getTime();
              const tB = new Date(b.lastMessage?.created_at || b.createdAt).getTime();
              return tB - tA;
            });
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, supabase, tableMissing]);

  const handleSelectRoom = (groupId: string) => {
    setSelectedGroupId(groupId);
    setRooms((prev) =>
      prev.map((r) => (r.id === groupId ? { ...r, unreadCount: 0 } : r))
    );
    router.replace(`/dashboard/chat?group=${groupId}`, { scroll: false });
  };

  const handleBackToList = () => {
    setSelectedGroupId(null);
    router.replace("/dashboard/chat", { scroll: false });
  };

  const handleRoomRead = useCallback((roomId: string) => {
    setRooms((prev) => {
      const target = prev.find((r) => r.id === roomId);
      if (!target || target.unreadCount === 0) return prev;
      return prev.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r));
    });
  }, []);

  const filteredRooms = rooms.filter((r) =>
    r.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );
  const activeRooms = filteredRooms.filter((r) => !r.isArchived);
  const archivedRooms = filteredRooms.filter((r) => r.isArchived);
  const isArchivedExpanded = showArchived || searchQuery.trim().length > 0;

  const selectedRoom = rooms.find((r) => r.id === selectedGroupId) || null;
  const totalUnread = rooms.reduce((sum, r) => sum + (r.isArchived ? 0 : r.unreadCount), 0);

  const renderRoomButton = (room: ChatRoomSummary) => {
    const isSelected = room.id === selectedRoom?.id;
    const previewText = room.lastMessage
      ? room.lastMessage.message_type === "system"
        ? room.lastMessage.body
        : `${room.lastMessage.sender_alias}: ${room.lastMessage.body}`
      : room.isArchived
      ? "Circle completed — archived read-only"
      : "No messages yet — tap to say hello!";

    return (
      <button
        key={room.id}
        type="button"
        onClick={() => handleSelectRoom(room.id)}
        className={`w-full text-left px-4 py-3.5 transition-colors flex items-center gap-3 cursor-pointer ${
          isSelected
            ? "bg-[#0B3022]/10 border-l-4 border-l-[#D4A843]"
            : "hover:bg-[#F3EEE3]/80 border-l-4 border-l-transparent"
        } ${room.isArchived ? "opacity-80" : ""}`}
      >
        {/* Circle Avatar */}
        <div className="relative shrink-0">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center font-mono font-bold text-base uppercase shadow-2xs ${
              room.isArchived
                ? "bg-[#0B3022]/15 text-[#0B3022]/70"
                : isSelected
                ? "bg-[#0B3022] text-[#D4A843]"
                : "bg-[#0B3022]/90 text-[#F3EEE3]"
            }`}
          >
            {room.isArchived ? <Archive className="w-4 h-4" /> : room.name.charAt(0)}
          </div>
          {!room.isArchived && (
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#FAF7F0] ${
                room.status === "active" ? "bg-emerald-500" : "bg-[#D4A843]"
              }`}
              title={`Status: ${room.status}`}
            />
          )}
        </div>

        {/* Name, Timestamp & Last Message Preview */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className="font-bold text-sm text-[#0B3022] truncate">
              {room.name}
            </span>
            <span
              className={`text-[10px] font-mono shrink-0 ${
                room.unreadCount > 0 && !room.isArchived
                  ? "text-[#0B3022] font-bold"
                  : "text-[#0B3022]/50"
              }`}
            >
              {formatShortTime(room.lastMessage?.created_at || room.createdAt)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <p
              className={`text-xs truncate ${
                room.unreadCount > 0 && !room.isArchived
                  ? "text-[#0B3022] font-semibold"
                  : "text-[#0B3022]/60"
              }`}
            >
              {previewText}
            </p>

            {room.unreadCount > 0 && !room.isArchived && (
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#0B3022] text-[#D4A843] text-[10px] font-mono font-extrabold shrink-0">
                {room.unreadCount > 99 ? "99+" : room.unreadCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 mt-1">
            <span className="text-[10px] font-mono text-[#0B3022]/45 uppercase">
              {room.memberCount} members • {room.frequency}
            </span>
            {room.isArchived ? (
              <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.2 rounded bg-[#0B3022]/10 text-[#0B3022]/70">
                Archived
              </span>
            ) : (
              room.isAdmin && (
                <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.2 rounded bg-[#D4A843]/25 text-[#0B3022]">
                  Organizer
                </span>
              )
            )}
          </div>
        </div>
      </button>
    );
  };

  if (isLoading) {
    return (
      <div className="bg-white border border-[#0B3022]/12 rounded-2xl sm:rounded-3xl h-[calc(100dvh-160px-env(safe-area-inset-bottom))] md:h-[calc(100dvh-128px)] lg:h-[calc(100dvh-144px)] min-h-[320px] flex flex-col items-center justify-center gap-3 text-[#0B3022]/60">
        <Loader2 className="w-7 h-7 animate-spin text-[#D4A843]" />
        <p className="text-xs font-mono uppercase tracking-wider">Loading Circle Chats...</p>
      </div>
    );
  }

  if (rooms.length === 0) {
    return (
      <div className="bg-white border border-[#0B3022]/15 border-dashed rounded-3xl p-10 sm:p-14 text-center flex flex-col items-center justify-center max-w-xl mx-auto mt-6">
        <div className="w-16 h-16 bg-[#0B3022] rounded-2xl flex items-center justify-center mb-4 text-[#D4A843] shadow-md">
          <MessageSquare className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-bold text-[#0B3022] mb-2">No Circle Chats Yet</h2>
        <p className="text-sm text-[#0B3022]/65 max-w-sm mb-6 leading-relaxed">
          Every Ajo circle you create or join gets its own private, alias-protected group chat right here — just like WhatsApp, without exposing phone numbers or real names.
        </p>
        <Link
          href="/dashboard/groups/create"
          className="inline-flex items-center gap-2 bg-[#0B3022] hover:bg-[#124532] text-[#F3EEE3] font-bold py-3 px-6 rounded-full transition-colors text-sm"
        >
          <Plus className="w-4 h-4 text-[#D4A843]" />
          <span>Create Your First Circle</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#0B3022]/12 rounded-2xl sm:rounded-3xl overflow-hidden shadow-md flex w-full min-w-0 h-[calc(100dvh-160px-env(safe-area-inset-bottom))] md:h-[calc(100dvh-128px)] lg:h-[calc(100dvh-144px)] min-h-[320px]">
      {/* LEFT PANE: WhatsApp-Style Circle Conversations List */}
      <aside
        className={`${
          selectedRoom ? "hidden lg:flex" : "flex"
        } w-full lg:w-72 xl:w-80 2xl:w-96 border-r border-[#0B3022]/10 flex-col bg-[#FAF7F0] shrink-0 min-w-0 overflow-hidden`}
      >
        {/* List Header */}
        <div className="p-4 bg-[#0B3022] text-[#F3EEE3] border-b border-white/10 shrink-0">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-white">Circle Chats</h1>
              {totalUnread > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#D4A843] text-[#0B3022] text-[10px] font-mono font-extrabold">
                  {totalUnread > 99 ? "99+" : totalUnread}
                </span>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider font-bold text-[#D4A843] bg-white/[0.08] border border-[#D4A843]/35 px-2.5 py-0.5 rounded-full">
              <EyeOff className="w-2.5 h-2.5" /> Alias Only
            </span>
          </div>

          {/* Search Circles Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#F3EEE3]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your circles..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/10 border border-white/10 text-white placeholder-[#F3EEE3]/50 text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-[#D4A843]"
            />
          </div>
        </div>

        {/* Rooms Scrollable List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#0B3022]/8">
          {activeRooms.length === 0 && archivedRooms.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#0B3022]/55">
              No circles match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <>
              {activeRooms.length > 0 ? (
                activeRooms.map((room) => renderRoomButton(room))
              ) : (
                <div className="px-4 py-6 text-center text-xs text-[#0B3022]/55">
                  No active circle chats right now. Completed circles are archived below.
                </div>
              )}

              {/* WhatsApp-Style Collapsible Archived Circles Drawer */}
              {archivedRooms.length > 0 && (
                <div className="bg-[#F3EEE3]/50">
                  <button
                    type="button"
                    onClick={() => setShowArchived((v) => !v)}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-[#0B3022]/75 hover:bg-[#F3EEE3] transition-colors cursor-pointer"
                    aria-expanded={isArchivedExpanded}
                  >
                    <span className="flex items-center gap-2.5">
                      <Archive className="w-4 h-4 text-[#D4A843]" />
                      <span>Archived Circles</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-[11px] font-mono text-[#0B3022]/60">
                      <span className="px-2 py-0.5 rounded-full bg-[#0B3022]/10 font-bold">
                        {archivedRooms.length}
                      </span>
                      {isArchivedExpanded ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </span>
                  </button>

                  {isArchivedExpanded && (
                    <div className="divide-y divide-[#0B3022]/8 border-t border-[#0B3022]/8">
                      {archivedRooms.map((room) => renderRoomButton(room))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Privacy Note */}
        <div className="px-4 py-2.5 bg-[#F3EEE3] border-t border-[#0B3022]/10 text-[10px] text-[#0B3022]/65 flex items-center gap-2 shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-[#D4A843] shrink-0" />
          <span>Circle group chats only — no 1-on-1 DMs.</span>
        </div>
      </aside>

      {/* RIGHT PANE: Active Real-Time Circle Chat Room */}
      <section
        className={`${
          selectedRoom ? "flex" : "hidden lg:flex"
        } flex-1 flex-col min-w-0 overflow-hidden bg-[#FAF7F0]`}
      >
        {selectedRoom ? (
          <CircleChatClient
            key={selectedRoom.id}
            groupId={selectedRoom.id}
            groupName={selectedRoom.name}
            currentUserId={currentUserId}
            isAdmin={selectedRoom.isAdmin}
            isArchived={selectedRoom.isArchived}
            onBack={handleBackToList}
            showCircleLink
            embedded
            onMessagesRead={() => handleRoomRead(selectedRoom.id)}
          />
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center">
            <div className="w-16 h-16 rounded-3xl bg-[#0B3022] text-[#D4A843] flex items-center justify-center mb-4 shadow-md">
              <Users className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-[#0B3022] mb-1.5">
              Select a Circle to Chat
            </h2>
            <p className="text-xs sm:text-sm text-[#0B3022]/65 max-w-sm leading-relaxed">
              Pick any Ajo circle on the left to catch up with your group, read Organizer announcements, and track real-time turn milestones using your public{" "}
              <strong className="font-mono">@alias</strong>.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
