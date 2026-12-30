import { createClient } from "@/utils/supabase/server";
import { AjoGameEngine } from "@/components/game/AjoGameEngine";
import { cleanAliasInput } from "@/utils/alias";

export const dynamic = "force-dynamic";

export default async function PlayPage() {
  let defaultAlias: string | null = null;
  let referralCode: string | null = null;

  try {
    const supabase = await createClient();
    const { data: authData } = await supabase.auth.getUser();
    const userId = authData?.user?.id;
    if (userId) {
      const { data: profile } = await supabase
        .from("users")
        .select("nickname, referral_code")
        .eq("id", userId)
        .maybeSingle();

      if (profile?.nickname) {
        defaultAlias = cleanAliasInput(profile.nickname);
      }
      if (profile?.referral_code) {
        referralCode = String(profile.referral_code);
      }
    }
  } catch {
    // Public visitors play without logging in
  }

  return (
    <main className="flex-1 bg-[#F3EEE3] text-[#0B3022] py-10 sm:py-14 md:py-16 px-4 sm:px-6 lg:px-10">
      <AjoGameEngine defaultAlias={defaultAlias} referralCode={referralCode} />
    </main>
  );
}
