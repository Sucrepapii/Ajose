"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { Bell, CheckCircle2, Info, AlertTriangle, Check, MessageCircle } from "lucide-react";
import { toast } from "sonner";

type Notification = {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
};

export function NotificationBell({ userId }: { userId: string }) {
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    // Initial fetch
    const fetchNotifications = async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(10);
      
      if (!error && data) {
        setNotifications(data);
      }
    };
    
    fetchNotifications();

    // Close on click outside
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    
    // Real-time listener for incoming push / in-app notifications
    const handleIncomingNotif = (e: Event) => {
      const customEvent = e as CustomEvent<Notification>;
      if (customEvent.detail) {
        setNotifications((prev) => {
          if (prev.some(n => n.id === customEvent.detail.id)) return prev;
          return [customEvent.detail, ...prev];
        });
      }
    };

    window.addEventListener("ajose:new-notification", handleIncomingNotif);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("ajose:new-notification", handleIncomingNotif);
    };
  }, [userId, supabase]);

  const unreadCount = notifications.filter(n => !n.is_read).length;

  const handleMarkAsRead = async (id: string) => {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id);

    if (!error) {
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
    }
  };

  const handleMarkAllAsRead = async () => {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (!error) {
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      toast.success("All notifications marked as read");
    }
  };

  const getIcon = (type: string, title?: string) => {
    if (title?.startsWith("💬") || title?.startsWith("📢")) {
      return <MessageCircle className="h-5 w-5 text-[#D4A843]" />;
    }
    switch (type) {
      case 'success': return <CheckCircle2 className="h-5 w-5 text-emerald-500" />;
      case 'warning': return <AlertTriangle className="h-5 w-5 text-amber-500" />;
      default: return <Info className="h-5 w-5 text-blue-500" />;
    }
  };

  const handleNotificationClick = async (n: Notification) => {
    if (!n.is_read) {
      await handleMarkAsRead(n.id);
    }
    if (n.title.startsWith("💬") || n.title.startsWith("📢")) {
      setIsOpen(false);
      router.push("/dashboard/chat");
    }
  };

  return (
    <div className="relative z-50" ref={dropdownRef}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="p-2 rounded-full bg-white text-[#1F2937]/75 hover:text-[#0B3022] border border-gray-200 shadow-sm relative transition-colors cursor-pointer min-w-[38px] min-h-[38px] flex items-center justify-center"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        aria-expanded={isOpen}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-600 text-white text-[10px] font-mono font-extrabold rounded-full border-2 border-white flex items-center justify-center">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fixed inset-x-3 top-[68px] md:absolute md:inset-x-auto md:top-full md:right-0 md:mt-3 md:w-96 bg-white border border-gray-200 rounded-2xl shadow-2xl z-[100] overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
          
          <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-[#FDFBF7]">
            <h3 className="font-bold text-[#0B3022] text-sm sm:text-base">
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ""}
            </h3>
            {unreadCount > 0 && (
              <button 
                onClick={handleMarkAllAsRead}
                className="text-xs text-[#C5A059] hover:text-[#A48243] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Check className="h-3 w-3" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[min(65dvh,380px)] overflow-y-auto overscroll-contain">
            {notifications.length === 0 ? (
              <div className="p-8 text-center">
                <Bell className="h-8 w-8 text-gray-300 mx-auto mb-3" />
                <p className="text-[#1F2937]/50 text-sm">You have no notifications yet.</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {notifications.map((n) => (
                  <div 
                    key={n.id} 
                    className={`p-4 flex gap-3 transition-colors ${!n.is_read ? 'bg-[#FDFBF7]' : 'hover:bg-gray-50'}`}
                    onClick={() => handleNotificationClick(n)}
                  >
                    <div className="shrink-0 mt-0.5">
                      {getIcon(n.type, n.title)}
                    </div>
                    <div className="flex-1 cursor-pointer">
                      <div className="flex justify-between items-start mb-1">
                        <p className={`text-sm font-bold ${!n.is_read ? 'text-[#0B3022]' : 'text-[#1F2937]/70'}`}>
                          {n.title}
                        </p>
                        {!n.is_read && (
                          <span className="w-1.5 h-1.5 bg-[#C5A059] rounded-full mt-1.5 shrink-0"></span>
                        )}
                      </div>
                      <p className="text-xs text-[#1F2937]/60 line-clamp-2 leading-relaxed">
                        {n.message}
                      </p>
                      <p className="text-[10px] text-zinc-500 mt-2 font-medium">
                        {new Date(n.created_at).toLocaleString()}
                      </p>
                    </div>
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
