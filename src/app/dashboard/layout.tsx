import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { extractUserProfileFromAuthUser } from "@/utils/authHelpers";
import { LogoutButton } from "@/components/LogoutButton";
import { SidebarNav } from "@/components/SidebarNav";
import { NotificationBell } from "@/components/NotificationBell";
import { MobileDashboardHeader } from "@/components/MobileDashboardHeader";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { AutoLogout } from "@/components/AutoLogout";
import { OnboardingTour } from "@/components/OnboardingTour";
import { AjoseConciergeDock } from "@/components/AjoseConciergeDock";
import { PushNotificationManager } from "@/components/PushNotificationManager";
import { AliasEnforcementModal } from "@/components/AliasEnforcementModal";
import { MandatoryBvnModal } from "@/components/MandatoryBvnModal";
import { validateAlias } from "@/utils/alias";
import { getWrappedAvailability } from "@/utils/wrappedWindow";
import { hasSoloPotAccess } from "@/utils/soloPots";
import Image from "next/image";
import { Trash2 } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Get user profile details & membership count in parallel for Workspace + Ezinne Concierge
  const [{ data: profile }, { count: membershipsCount }] = await Promise.all([
    supabase
      .from('users')
      .select('first_name, last_name, nickname, phone, alias_set_at, alias_auto_generated, bvn_verified, account_number, is_super_admin')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('memberships')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id),
  ]);

  const authProfile = extractUserProfileFromAuthUser(user);
  const email = user.email || authProfile.email || "";
  const firstName = profile?.first_name || authProfile.firstName || "";
  const lastName = profile?.last_name || authProfile.lastName || "";
  const currentAlias = profile?.nickname || authProfile.nickname || "";
  const aliasCheck = validateAlias(currentAlias, { firstName, lastName });
  const needsAliasSetup =
    !aliasCheck.valid ||
    Boolean(profile?.alias_auto_generated) ||
    (!profile?.alias_set_at && !user.user_metadata?.alias_set_at && /^Saver_[A-F0-9]{4,}$/i.test(currentAlias));

  const userMeta = user.user_metadata || {};
  const bvnVerified = Boolean(profile?.bvn_verified || userMeta.bvn_verified);
  const bvnFailedAttempts = Number(userMeta.bvn_failed_attempts || 0);
  const bvnLocked = Boolean(userMeta.bvn_locked_at || bvnFailedAttempts >= 2);
  const bankLinked = Boolean(profile?.account_number || userMeta.account_number);
  const mandateApproved = Boolean(
    userMeta.mono_mandate_approved === true || userMeta.mono_mandate_status === "approved"
  );
  const hasCircle = Number(membershipsCount || 0) > 0;
  const tourCompleted = Boolean(userMeta.onboarding_tour_v2_completed);
  const dockDismissed = Boolean(userMeta.concierge_dock_dismissed);
  const celebrated100 = Boolean(userMeta.concierge_celebrated_100);
  
  const displayName = (firstName || lastName) ? `${firstName} ${lastName}`.trim() : (email || "Member");
  const initials = (firstName && lastName) 
    ? `${firstName[0]}${lastName[0]}`.toUpperCase() 
    : (email ? email.substring(0, 2).toUpperCase() : "ME");

  const wrappedAvailability = getWrappedAvailability();
  const activeWrappedYear = wrappedAvailability.isLiveWindow ? wrappedAvailability.editionYear : null;
  const showSoloPots = hasSoloPotAccess(userMeta, Boolean(profile?.is_super_admin));

  return (
    <div className="h-[100dvh] overflow-hidden bg-[#F3EEE3] flex flex-col md:flex-row font-sans text-[#0B3022] relative">
      <AutoLogout />
      <OnboardingTour
        firstName={firstName}
        needsAliasSetup={needsAliasSetup || !bvnVerified}
        initialCompleted={tourCompleted}
      />
      <AjoseConciergeDock
        firstName={firstName}
        needsAliasSetup={needsAliasSetup || !bvnVerified}
        bvnVerified={bvnVerified}
        bankLinked={bankLinked}
        mandateApproved={mandateApproved}
        hasCircle={hasCircle}
        initialDismissed={dockDismissed}
        initialCelebrated100={celebrated100}
      />
      <PushNotificationManager userId={user.id} />
      {needsAliasSetup && (
        <AliasEnforcementModal
          currentAlias={currentAlias}
          firstName={firstName}
          lastName={lastName}
        />
      )}
      {!needsAliasSetup && !bvnVerified && (
        <MandatoryBvnModal
          firstName={firstName}
          lastName={lastName}
          initialPhone={profile?.phone || userMeta.phone || ""}
          initialLocked={bvnLocked}
          failedAttempts={bvnFailedAttempts}
        />
      )}
      {/* Sidebar for Desktop */}
      <aside className="w-64 bg-[#0B3022] border-r border-[#F3EEE3]/10 hidden md:flex flex-col z-50 relative">
        <div className="h-20 flex items-center px-6 border-b border-[#F3EEE3]/10">
          <div className="relative">
            <Link className="flex items-center gap-3 group relative hover:opacity-90 transition-opacity py-1" href="/">
              <Image 
                src="/ajose-brand-pot.png" 
                alt="Àjọṣe Logo" 
                width={32} 
                height={32} 
                className="object-contain w-auto h-8 drop-shadow-sm group-hover:scale-105 transition-transform duration-300"
              />
              <span className="font-bold text-xl text-[#F3EEE3] font-serif tracking-tight">Àjọ<span className="text-[#D4A843]">ṣe</span></span>

              {/* Pop-out motto on hover */}
              <div className="absolute left-full ml-4 top-1/2 -translate-y-1/2 pointer-events-none opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 ease-out z-50 whitespace-nowrap">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0B3022] border border-[#D4A843]/50 shadow-2xl text-[11px] font-mono uppercase tracking-wider text-[#F3EEE3]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D4A843] animate-pulse"></span>
                  Turn by turn, no wahala.
                </div>
              </div>
            </Link>
          </div>
        </div>
        
        <SidebarNav wrappedYear={activeWrappedYear} hasSoloPotsAccess={showSoloPots} />

        <div className="p-4 border-t border-[#F3EEE3]/10 space-y-1.5">
          <Link
            href="/dashboard/settings#danger-zone"
            className="flex items-center gap-2.5 px-4 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors w-full"
            title="Account deletion and data privacy (Apple Guideline 5.1.1)"
          >
            <Trash2 className="h-3.5 w-3.5 text-rose-400 shrink-0" />
            <span>Delete Account</span>
          </Link>
          <LogoutButton />
        </div>
      </aside>

      {/* Interactive Mobile Header with Working Burger Drawer */}
      <MobileDashboardHeader 
        userId={user.id} 
        displayName={displayName} 
        email={email} 
        initials={initials} 
        wrappedYear={activeWrappedYear}
        hasSoloPotsAccess={showSoloPots}
      />

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 flex flex-col h-[calc(100dvh-64px)] md:h-[100dvh] overflow-hidden bg-[#F3EEE3]">
        {/* Topbar */}
        <div className="h-20 bg-[#F3EEE3]/85 backdrop-blur-md border-b border-[#0B3022]/10 flex items-center px-8 hidden md:flex shrink-0 relative z-40">
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-[#0B3022] tracking-tight">Member</h1>
              <span className="font-editorial italic font-normal text-2xl text-[#0B3022] underline decoration-[#D4A843] decoration-2 underline-offset-4">
                Workspace.
              </span>
            </div>
            <div className="flex items-center gap-4">
              <NotificationBell userId={user.id} />
              <div className="flex items-center gap-3 pl-4 border-l border-[#0B3022]/12">
                <div className="w-10 h-10 rounded-full bg-[#0B3022] flex items-center justify-center text-[#D4A843] font-bold border border-[#0B3022] text-xs font-mono uppercase">
                  {initials}
                </div>
                <div className="hidden lg:block">
                  <p className="text-sm font-bold text-[#0B3022] truncate max-w-[150px]">{displayName}</p>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#0B3022]/65 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D4A843]"></span> Verified Member
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
        
        {/* Page Content with Mobile Bottom Nav Clearance */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 md:p-6 lg:p-8 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-6 lg:pb-8 overscroll-contain">
          <div className="max-w-7xl mx-auto w-full min-w-0">
            {children}
          </div>
        </div>
      </main>

      {/* Native-style Mobile Bottom Navigation Tab Bar */}
      <MobileBottomNav />
    </div>
  );
}
