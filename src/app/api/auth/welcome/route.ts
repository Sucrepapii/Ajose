import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { getAuthUserByEmail } from "@/utils/authHelpers";
import { sendEmail } from "@/utils/resend";
import { getWelcomeEmailTemplate } from "@/utils/emailTemplates";

/**
 * POST /api/auth/welcome
 * Sends welcome email ONLY to a verified existing Àjọṣe account (either authenticated
 * session matching email OR freshly created within the last 10 minutes), preventing
 * unauthenticated email relay spam / Resend quota abuse.
 */
export async function POST(req: Request) {
  try {
    const { email, firstName, lastName, groupName } = await req.json().catch(() => ({}));
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json(
        { error: "Valid email address is required" },
        { status: 400 }
      );
    }

    // Verify caller owns this account OR account was freshly created (< 10 mins ago)
    let authorized = false;
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user && user.email?.toLowerCase() === cleanEmail) {
        authorized = true;
      }
    } catch (_) {}

    if (!authorized) {
      const authUser = await getAuthUserByEmail(cleanEmail);
      const createdAtMs = authUser?.created_at ? new Date(authUser.created_at).getTime() : 0;
      if (createdAtMs > 0 && Date.now() - createdAtMs <= 10 * 60 * 1000) {
        authorized = true;
      }
    }

    if (!authorized) {
      return NextResponse.json(
        { error: "Unauthorized welcome email dispatch." },
        { status: 403 }
      );
    }

    const safeFirst = typeof firstName === "string" ? firstName.trim().slice(0, 60) : "";
    const safeLast = typeof lastName === "string" ? lastName.trim().slice(0, 60) : "";
    const userName = safeFirst ? `${safeFirst}${safeLast ? " " + safeLast : ""}` : "Friend";

    const emailHtml = getWelcomeEmailTemplate({
      userName,
      groupName: typeof groupName === "string" ? groupName.trim().slice(0, 100) : undefined,
    });

    const result = await sendEmail({
      to: cleanEmail,
      subject: "Welcome to Àjọṣe! 👋 (A Note from Our Founder)",
      html: emailHtml,
    });

    if (!result.success) {
      console.warn("Welcome email delivery note:", result.error);
    }

    return NextResponse.json({ success: true, delivered: result.success });
  } catch (error: any) {
    console.error("Welcome email API error:", error);
    return NextResponse.json(
      { error: error?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
