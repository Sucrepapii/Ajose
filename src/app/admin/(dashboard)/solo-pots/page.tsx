import { redirect } from "next/navigation";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { AdminSoloPotsClient } from "@/components/admin/AdminSoloPotsClient";

export const dynamic = "force-dynamic";

export default async function AdminSoloPotsPage() {
  const session = await getSuperAdminSession();
  if (!session.isAuthenticated || !session.isSuperAdmin) {
    redirect("/admin");
  }

  return <AdminSoloPotsClient />;
}
