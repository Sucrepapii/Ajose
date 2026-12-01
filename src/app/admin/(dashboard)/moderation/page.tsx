import { redirect } from "next/navigation";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { AdminModerationClient } from "@/components/admin/AdminModerationClient";

export const dynamic = "force-dynamic";

export default async function AdminModerationPage() {
  const session = await getSuperAdminSession();

  if (!session.isAuthenticated) {
    redirect("/admin/login");
  }

  if (session.role === "Event Partner") {
    redirect("/admin/table-funds");
  }

  return <AdminModerationClient />;
}
