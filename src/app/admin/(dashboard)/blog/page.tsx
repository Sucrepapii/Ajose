import { redirect } from "next/navigation";
import { getSuperAdminSession } from "@/utils/adminAuth";
import {
  getDailyPulseArticles,
  loadCustomBlogPosts,
  loadNewsletterDispatchLogs,
} from "@/utils/blogStore";
import { getDailyNewsletterTip } from "@/data/dailyNewsletterTips";
import { AdminBlogClient } from "@/components/admin/AdminBlogClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "Blog & Daily Newsletter | Àjọṣe Ops v2",
  description:
    "Manage public Àjọṣe Blog articles and monitor automated Daily Pulse newsletter dispatches.",
};

export default async function AdminBlogPage() {
  const session = await getSuperAdminSession();
  if (session.role === "Event Partner") {
    redirect("/admin/table-funds");
  }

  const [customPosts, dispatchLogs] = await Promise.all([
    loadCustomBlogPosts(true),
    loadNewsletterDispatchLogs(60),
  ]);

  const pulseArticles = getDailyPulseArticles();
  const todayTip = getDailyNewsletterTip(new Date());

  return (
    <AdminBlogClient
      initialCustomPosts={customPosts}
      pulseArticles={pulseArticles}
      initialDispatchLogs={dispatchLogs}
      todayTipTitle={todayTip.title}
      todayTipCategory={
        todayTip.isSpecialEdition
          ? todayTip.specialEventName || "Special Edition"
          : todayTip.category
      }
      adminRole={session.role || (session.isSuperAdmin ? "Super Admin" : "Staff")}
      adminEmail={session.user?.email || ""}
    />
  );
}
