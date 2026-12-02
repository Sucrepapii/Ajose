import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { FLEXSPLIT_GRACE_DAYS } from "@/utils/flexsplit";

export const dynamic = "force-dynamic";

/**
 * POST /api/flexsplit/plans/[planCode]/grace
 * Activates the optional 7-day grace period extension for gadgets, household, groceries, and services.
 * Hard-dated events are ineligible (automatic refund minus gateway fee applies).
 */
export async function POST(
  req: NextRequest,
  props: { params: Promise<{ planCode: string }> }
) {
  try {
    const { planCode } = await props.params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    const adminClient = createAdminClient();
    const { data: plan } = await adminClient
      .from("flexsplit_plans")
      .select("*")
      .ilike("plan_code", planCode)
      .maybeSingle();

    if (!plan) {
      return NextResponse.json({ error: "Plan not found." }, { status: 404 });
    }

    if (plan.creator_user_id && (!user || user.id !== plan.creator_user_id)) {
      return NextResponse.json({ error: "Only the plan owner can activate the 7-day grace extension." }, { status: 403 });
    }

    if (plan.is_hard_deadline || plan.category === "events") {
      return NextResponse.json(
        { error: "Hard-dated events do not support grace extensions. Incomplete event plans are automatically refunded minus gateway fees." },
        { status: 400 }
      );
    }

    if (plan.grace_used) {
      return NextResponse.json({ error: "The 7-day grace extension has already been activated for this plan." }, { status: 400 });
    }

    if (!["active", "grace_period"].includes(plan.status)) {
      return NextResponse.json({ error: "Grace extension is only available on active plans." }, { status: 400 });
    }

    const baseTime = Math.max(Date.now(), new Date(plan.deadline_at).getTime());
    const extendedDeadline = new Date(baseTime + FLEXSPLIT_GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString();

    const { data: updated, error } = await adminClient
      .from("flexsplit_plans")
      .update({
        grace_used: true,
        grace_deadline_at: extendedDeadline,
        status: "grace_period",
        updated_at: new Date().toISOString(),
      })
      .eq("id", plan.id)
      .select("*")
      .single();

    if (error) throw new Error(error.message);

    return NextResponse.json({
      success: true,
      plan: updated,
      message: `7-day grace period activated! New deadline: ${new Date(extendedDeadline).toLocaleDateString()}.`,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to activate grace period." }, { status: 500 });
  }
}
