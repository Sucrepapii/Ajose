import { redirect } from "next/navigation";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { AdminFlexSplitClient } from "@/components/admin/AdminFlexSplitClient";

export const dynamic = "force-dynamic";

export default async function AdminFlexSplitPage() {
  const session = await getSuperAdminSession();
  if (!session.isAuthenticated) {
    redirect("/admin/login");
  }
  if (session.role === "Event Partner") {
    redirect("/admin/table-funds");
  }

  return (
    <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <AdminFlexSplitClient />
    </div>
  );
}
