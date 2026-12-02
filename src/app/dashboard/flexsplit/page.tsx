import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { DashboardFlexSplitClient } from "@/components/DashboardFlexSplitClient";

export const dynamic = "force-dynamic";

export default async function DashboardFlexSplitPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login?next=/dashboard/flexsplit");
  }

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <DashboardFlexSplitClient />
    </div>
  );
}
