import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  FLEXSPLIT_AGREEMENT_VERSION,
  getAgreementTextHash,
} from "@/utils/flexsplit";

export const dynamic = "force-dynamic";

/**
 * POST /api/flexsplit/consent
 * Records immutable buyer acceptance of the Àjọṣe Neutral Channel & Due-Diligence Agreement.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const planCode = String(body.planCode || "").trim();
    const accepted = body.accepted === true;
    let payerEmail = String(body.payerEmail || "").trim().toLowerCase();

    if (!planCode || !accepted) {
      return NextResponse.json(
        { error: "You must accept the Neutral Channel & Due-Diligence Agreement before contributing." },
        { status: 400 }
      );
    }

    let userId: string | null = null;
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        userId = user.id;
        payerEmail = payerEmail || (user.email || "").toLowerCase();
      }
    } catch (_) {}

    if (!payerEmail) {
      return NextResponse.json({ error: "Email address is required to record your legal agreement." }, { status: 400 });
    }

    const adminClient = createAdminClient();
    const { data: plan } = await adminClient
      .from("flexsplit_plans")
      .select("id, vendor_id")
      .ilike("plan_code", planCode)
      .maybeSingle();

    if (!plan) {
      return NextResponse.json({ error: "FlexSplit plan not found." }, { status: 404 });
    }

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ua = req.headers.get("user-agent") || "unknown";

    const { data: consent, error } = await adminClient
      .from("flexsplit_legal_consents")
      .insert({
        plan_id: plan.id,
        vendor_id: plan.vendor_id,
        user_id: userId,
        payer_email: payerEmail,
        agreement_version: FLEXSPLIT_AGREEMENT_VERSION,
        consent_text_sha256: getAgreementTextHash(),
        ip_address: ip,
        user_agent: ua,
      })
      .select("id, accepted_at, agreement_version")
      .single();

    if (error) throw new Error(error.message);

    return NextResponse.json({ success: true, consent });
  } catch (err: any) {
    console.error("POST /api/flexsplit/consent error:", err);
    return NextResponse.json({ error: err.message || "Failed to record agreement." }, { status: 500 });
  }
}
