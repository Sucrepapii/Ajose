"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MessageSquare } from "lucide-react";

/**
 * Compact Circle Chat pill button for /dashboard/groups cards with live unread indicator.
 */
export function CircleChatLinkBadge({ groupId }: { groupId: string }) {
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/chat/unread")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.byGroup?.[groupId]) {
          setUnread(Number(d.byGroup[groupId]));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [groupId]);

  return (
    <Link
      href={`/dashboard/groups/${groupId}?tab=chat`}
      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F3EEE3] hover:bg-[#D4A843]/25 border border-[#0B3022]/15 text-[#0B3022] text-xs font-bold transition-colors min-h-[40px]"
    >
      <MessageSquare className="w-3.5 h-3.5 text-[#D4A843]" />
      <span>Chat</span>
      {unread > 0 && (
        <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#0B3022] text-[#D4A843] text-[10px] font-mono font-bold">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
