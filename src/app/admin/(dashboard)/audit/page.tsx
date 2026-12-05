import { redirect } from "next/navigation";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { AdminAuditLogClient } from "@/components/admin/AdminAuditLogClient";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogPage() {
  const session = await getSuperAdminSession();
  if (!session.isAuthenticated) {
    redirect("/admin/login");
  }
  if (session.role === "Event Partner") {
    redirect("/admin/table-funds");
  }

  return <AdminAuditLogClient />;
}
