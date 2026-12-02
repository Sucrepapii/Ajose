import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { VendorPortalClient } from "@/components/VendorPortalClient";

export const dynamic = "force-dynamic";

export default async function DashboardVendorPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login?next=/dashboard/vendor");
  }

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <VendorPortalClient />
    </div>
  );
}
