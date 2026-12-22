import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { hasSoloPotAccess } from "@/utils/soloPots";
import { SoloPotsClient } from "@/components/SoloPotsClient";

export const dynamic = "force-dynamic";

export default async function SoloPotsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const adminClient = createAdminClient();
  const { data: profile } = await adminClient
    .from("users")
    .select("is_super_admin")
    .eq("id", user.id)
    .maybeSingle();

  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  if (!hasSoloPotAccess(meta, Boolean(profile?.is_super_admin))) {
    redirect("/dashboard");
  }

  return <SoloPotsClient />;
}
