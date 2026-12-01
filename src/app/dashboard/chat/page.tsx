import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { CircleChatHubClient } from "@/components/CircleChatHubClient";

export const dynamic = "force-dynamic";

export default async function DashboardChatPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="w-full pb-20 md:pb-4 animate-in fade-in duration-300">
      <Suspense fallback={null}>
        <CircleChatHubClient currentUserId={user.id} />
      </Suspense>
    </div>
  );
}
