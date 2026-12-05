import { redirect } from "next/navigation";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { AdminCommandCenterV2 } from "@/components/admin/AdminCommandCenterV2";

export const dynamic = "force-dynamic";

export default async function AdminCommandCenterPage() {
  const session = await getSuperAdminSession();
  if (!session.isAuthenticated) {
    redirect("/admin/login");
  }
  if (session.role === "Event Partner") {
    redirect("/admin/table-funds");
  }

  return <AdminCommandCenterV2 />;
}
