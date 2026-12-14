import { redirect } from "next/navigation";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { createClient } from "@/utils/supabase/server";
import { AdminSidebarNav } from "@/components/admin/AdminSidebarNav";
import { AdminAutoLogout } from "@/components/admin/AdminAutoLogout";
import { AdminWorkspaceProvider } from "@/components/admin/AdminWorkspaceContext";
import { AdminTopbar } from "@/components/admin/AdminTopbar";
import { AdminEzinneWalkthrough } from "@/components/admin/AdminEzinneWalkthrough";
import { AdminEzinneDock } from "@/components/admin/AdminEzinneDock";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import Link from "next/link";

export const metadata = {
  title: "Àjọṣe Ops v2 | Platform Command Center",
  description:
    "Executive operations control plane for monitoring Ajo circles, Mono sweeps, disbursements, KYC, and governance.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isAuthenticated, isSuperAdmin, user, profile, role } = await getSuperAdminSession();

  if (!isAuthenticated || !user) {
    redirect("/login?next=/admin");
  }

  if (!isSuperAdmin && !role) {
    return (
      <div className="min-h-screen bg-[#0B3022] flex flex-col items-center justify-center p-6 text-center text-[#F3EEE3] font-sans">
        <div className="w-16 h-16 rounded-2xl bg-[#D4A843]/15 border border-[#D4A843]/30 flex items-center justify-center mb-6">
          <ShieldAlert className="w-8 h-8 text-[#D4A843]" />
        </div>
        <h1 className="text-3xl font-bold mb-2 tracking-tight">Restricted Access</h1>
        <p className="text-[#F3EEE3]/75 text-sm max-w-md mb-8 leading-relaxed">
          Your account (<strong className="text-[#F3EEE3]">{user.email}</strong>) does not have platform administrative privileges.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#D4A843] hover:bg-[#dfba59] text-[#0B3022] font-bold text-xs uppercase tracking-wider transition-colors shadow-md"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Sign In
        </Link>
      </div>
    );
  }

  const adminName = profile?.first_name || user.email?.split("@")[0] || "Operations Admin";
  const displayRole = role || (isSuperAdmin ? "Super Admin" : "Staff");

  // Load cross-device Ezinne admin orientation state from Supabase Auth user_metadata
  let adminTourCompleted = false;
  let adminDockDismissed = false;
  try {
    const supabase = await createClient();
    const { data: authData } = await supabase.auth.getUser();
    const meta = authData?.user?.user_metadata || {};
    adminTourCompleted = Boolean(meta.admin_onboarding_tour_v1_completed);
    adminDockDismissed = Boolean(meta.admin_concierge_dock_dismissed);
  } catch {}

  return (
    <AdminWorkspaceProvider adminRole={displayRole} isSuperAdmin={isSuperAdmin}>
      <div className="min-h-screen w-full lg:h-screen lg:overflow-hidden bg-[#F4F0E8] flex flex-col lg:flex-row font-sans text-[#0B3022]">
        <AdminAutoLogout />
        <AdminEzinneWalkthrough
          adminName={adminName}
          adminRole={displayRole}
          initialCompleted={adminTourCompleted}
        />
        <AdminEzinneDock
          adminRole={displayRole}
          initialDismissed={adminDockDismissed}
        />
        <AdminSidebarNav
          adminEmail={user.email || ""}
          adminName={adminName}
          adminRole={displayRole}
          isSuperAdmin={isSuperAdmin}
        />

        {/* Main Backoffice Canvas */}
        <div className="flex-1 flex flex-col min-w-0 w-full lg:h-screen overflow-y-auto bg-[#F4F0E8]">
          <AdminTopbar displayRole={displayRole} />
          <main className="flex-1 w-full p-4 sm:p-6 lg:p-8 space-y-6">
            {children}
          </main>
        </div>
      </div>
    </AdminWorkspaceProvider>
  );
}
