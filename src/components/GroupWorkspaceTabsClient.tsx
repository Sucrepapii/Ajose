"use client";

import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { Users, MessageSquare } from "lucide-react";
import { CircleChatClient } from "@/components/CircleChatClient";

interface GroupWorkspaceTabsClientProps {
  groupId: string;
  groupName: string;
  currentUserId: string;
  isAdmin: boolean;
  canChat: boolean;
  children: React.ReactNode;
}

/**
 * Responsive segmented workspace switcher for Circle Detail Page:
 *   - Overview & Roster (server-rendered financial ledger & controls)
 *   - Circle Chat (real-time alias-only group chat with live unread badge)
 */
export function GroupWorkspaceTabsClient({
  groupId,
  groupName,
  currentUserId,
  isAdmin,
  canChat,
  children,
}: GroupWorkspaceTabsClientProps) {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "chat" && canChat ? "chat" : "overview";

  const [activeTab, setActiveTab] = useState<"overview" | "chat">(initialTab);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const fetchUnread = useCallback(async () => {
    if (!canChat) return;
    try {
      const res = await fetch("/api/chat/unread");
      if (!res.ok) return;
      const data = await res.json();
      setUnreadCount(Number(data?.byGroup?.[groupId] || 0));
    } catch (_) {}
  }, [canChat, groupId]);

  useEffect(() => {
    if (activeTab === "overview") {
      fetchUnread();
    } else {
      setUnreadCount(0);
    }
  }, [activeTab, fetchUnread]);

  const handleMessagesRead = useCallback(() => {
    setUnreadCount((prev) => (prev === 0 ? prev : 0));
  }, []);

  if (!canChat) {
    return <>{children}</>;
  }

  return (
    <div className="space-y-5 w-full">
      {/* Segmented Tab Switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-white border border-[#0B3022]/12 shadow-2xs max-w-md">
        <button
          type="button"
          onClick={() => setActiveTab("overview")}
          className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer min-h-[42px] ${
            activeTab === "overview"
              ? "bg-[#0B3022] text-[#F3EEE3] shadow-sm"
              : "text-[#0B3022]/70 hover:text-[#0B3022] hover:bg-[#F3EEE3]/60"
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>Overview &amp; Roster</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("chat")}
          className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer min-h-[42px] ${
            activeTab === "chat"
              ? "bg-[#0B3022] text-[#F3EEE3] shadow-sm"
              : "text-[#0B3022]/70 hover:text-[#0B3022] hover:bg-[#F3EEE3]/60"
          }`}
        >
          <MessageSquare className="w-4 h-4 shrink-0 text-[#D4A843]" />
          <span>Circle Chat</span>
          {unreadCount > 0 && activeTab !== "chat" && (
            <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#D4A843] text-[#0B3022] text-[10px] font-mono font-extrabold">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </div>

      {activeTab === "overview" ? (
        <div className="space-y-6">{children}</div>
      ) : (
        <CircleChatClient
          groupId={groupId}
          groupName={groupName}
          currentUserId={currentUserId}
          isAdmin={isAdmin}
          onMessagesRead={handleMessagesRead}
        />
      )}
    </div>
  );
}
