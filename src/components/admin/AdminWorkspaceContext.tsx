"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { AdminOmnisearchModal } from "@/components/admin/AdminOmnisearchModal";
import { AdminUserInspectorDrawer } from "@/components/admin/AdminUserInspectorDrawer";

export interface AdminSidebarBadges {
  activeGroups: number;
  monoAlerts: number;
  pendingPayouts: number;
  openReports: number;
}

interface AdminWorkspaceContextValue {
  badges: AdminSidebarBadges;
  sweepSuccessRate: number | null;
  openOmnisearch: () => void;
  openUserInspector: (userId: string) => void;
  refreshBadges: () => Promise<void>;
  adminRole: string;
  isSuperAdmin: boolean;
}

const AdminWorkspaceContext = createContext<AdminWorkspaceContextValue>({
  badges: { activeGroups: 0, monoAlerts: 0, pendingPayouts: 0, openReports: 0 },
  sweepSuccessRate: null,
  openOmnisearch: () => {},
  openUserInspector: () => {},
  refreshBadges: async () => {},
  adminRole: "Staff",
  isSuperAdmin: false,
});

export function useAdminWorkspace() {
  return useContext(AdminWorkspaceContext);
}

export function AdminWorkspaceProvider({
  children,
  adminRole,
  isSuperAdmin,
}: {
  children: React.ReactNode;
  adminRole: string;
  isSuperAdmin: boolean;
}) {
  const isEventPartner = adminRole === "Event Partner";
  const [searchOpen, setSearchOpen] = useState(false);
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);
  const [sweepSuccessRate, setSweepSuccessRate] = useState<number | null>(null);
  const [badges, setBadges] = useState<AdminSidebarBadges>({
    activeGroups: 0,
    monoAlerts: 0,
    pendingPayouts: 0,
    openReports: 0,
  });

  const refreshBadges = useCallback(async () => {
    if (isEventPartner) return;
    try {
      const res = await fetch("/api/admin/overview?range=30d", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.sidebarBadges) {
        setBadges(data.sidebarBadges);
      }
      if (typeof data?.kpis?.sweepSuccessRate === "number") {
        setSweepSuccessRate(data.kpis.sweepSuccessRate);
      }
    } catch (_) {}
  }, [isEventPartner]);

  useEffect(() => {
    refreshBadges();
  }, [refreshBadges]);

  // Global Ctrl+K / Cmd+K shortcut for Omnisearch
  useEffect(() => {
    if (isEventPartner) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setInspectedUserId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isEventPartner]);

  const openOmnisearch = useCallback(() => {
    if (!isEventPartner) setSearchOpen(true);
  }, [isEventPartner]);

  const openUserInspector = useCallback(
    (userId: string) => {
      if (!isEventPartner && userId) {
        setSearchOpen(false);
        setInspectedUserId(userId);
      }
    },
    [isEventPartner]
  );

  return (
    <AdminWorkspaceContext.Provider
      value={{
        badges,
        sweepSuccessRate,
        openOmnisearch,
        openUserInspector,
        refreshBadges,
        adminRole,
        isSuperAdmin,
      }}
    >
      {children}

      {!isEventPartner && searchOpen && (
        <AdminOmnisearchModal
          onClose={() => setSearchOpen(false)}
          onSelectUser={(uid) => openUserInspector(uid)}
        />
      )}

      {!isEventPartner && inspectedUserId && (
        <AdminUserInspectorDrawer
          userId={inspectedUserId}
          canMutate={adminRole !== "Support Auditor"}
          onClose={() => setInspectedUserId(null)}
          onUpdated={refreshBadges}
        />
      )}
    </AdminWorkspaceContext.Provider>
  );
}
