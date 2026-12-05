import { redirect } from "next/navigation";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { AdminMonoHealthClient } from "@/components/admin/AdminMonoHealthClient";

export const dynamic = "force-dynamic";

export default async function AdminMonoHealthPage() {
  const session = await getSuperAdminSession();
  if (!session.isAuthenticated) {
    redirect("/admin/login");
  }
  if (session.role === "Event Partner") {
    redirect("/admin/table-funds");
  }

  return <AdminMonoHealthClient />;
}
