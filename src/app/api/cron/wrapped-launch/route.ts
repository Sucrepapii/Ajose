import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { verifyCronAuth } from "@/utils/cronAuth";
import { sendEmail } from "@/utils/resend";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { getWrappedAvailability } from "@/utils/wrappedWindow";
import { logAdminAction } from "@/utils/adminAudit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function buildWrappedLaunchEmailHtml(firstName: string, year: number, wrappedUrl: string) {
  const safeName = firstName ? firstName.replace(/[<>&"]/g, "") : "Saver";
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background-color:#F4F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0B3022;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F4F0E8;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#0B3022;border-radius:24px;overflow:hidden;border:2px solid #D4A843;">
          <tr>
            <td style="padding:36px 32px 28px;text-align:center;">
              <div style="display:inline-block;padding:6px 14px;border-radius:999px;background-color:rgba(212,168,67,0.18);border:1px solid rgba(212,168,67,0.45);color:#D4A843;font-size:11px;font-weight:800;letter-spacing:2px;text-transform:uppercase;margin-bottom:18px;">
                ${year} EDITION • LIVE IN DECEMBER
              </div>
              <h1 style="margin:0 0 12px;font-size:30px;line-height:1.15;color:#FAF7F0;font-weight:800;">
                Your ${year} <span style="color:#D4A843;">Àjọṣe</span> Wrapped is here!
              </h1>
              <p style="margin:0 auto 24px;max-width:420px;font-size:15px;line-height:1.6;color:rgba(250,247,240,0.82);">
                Hey ${safeName}, ${year} was a movie. Unwrap your total Naira stacked, your biggest payout moment, your on-time sweep streak, and your official ${year} Saver Persona.
              </p>
              <a href="${wrappedUrl}" style="display:inline-block;padding:14px 28px;border-radius:999px;background-color:#D4A843;color:#0B3022;font-weight:800;font-size:14px;text-decoration:none;letter-spacing:0.3px;">
                Unwrap My ${year} Year &rarr;
              </a>
              <p style="margin:24px 0 0;font-size:12px;color:rgba(250,247,240,0.55);font-style:italic;">
                Turn by turn, no wahala.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:rgba(0,0,0,0.22);text-align:center;font-size:11px;color:rgba(250,247,240,0.55);">
              Àjọṣe • Available throughout December ${year} on your dashboard.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Automated & Admin-Triggerable December 1st Launch Blast for "Your Àjọṣe Wrapped".
 *
 * - Runs automatically every December 1st starting 2027 (2027, 2028, 2029, ...).
 * - Strictly idempotent per year via `public.wrapped_campaigns`.
 * - Super Admins can also send a single test preview email anytime via `?testEmail=you@domain.com`.
 */
async function handleWrappedLaunch(req: NextRequest) {
  try {
    const isCronAuth = verifyCronAuth(req);
    let adminSession: Awaited<ReturnType<typeof getSuperAdminSession>> | null = null;

    if (!isCronAuth) {
      adminSession = await getSuperAdminSession().catch(() => null);
      if (!adminSession?.isAuthenticated || !adminSession.isSuperAdmin) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const availability = getWrappedAvailability();
    const testEmail = req.nextUrl.searchParams.get("testEmail")?.trim();
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://ajose.ng").replace(/\/$/, "");
    const wrappedUrl = `${baseUrl}/dashboard/wrapped`;

    // 1. Safe single-recipient test blast for Super Admin QA anytime before Dec 2027
    if (testEmail) {
      if (!adminSession?.isSuperAdmin) {
        return NextResponse.json({ error: "Super Admin required for test email." }, { status: 403 });
      }
      const year = availability.editionYear;
      const html = buildWrappedLaunchEmailHtml("Super Admin", year, `${wrappedUrl}?preview=1`);
      const result = await sendEmail({
        to: testEmail,
        subject: `✨ [Preview] Your ${year} Àjọṣe Wrapped is here!`,
        html,
      });
      return NextResponse.json({
        success: true,
        mode: "test_email",
        year,
        recipient: testEmail,
        result,
      });
    }

    // 2. Live production blast strictly gated to December starting 2027+
    if (!availability.isLiveWindow) {
      return NextResponse.json({
        skipped: true,
        reason: `Outside live Wrapped launch window. Next live launch: ${availability.nextLaunchLabel}.`,
        availability,
      });
    }

    const year = availability.editionYear;
    const supabase = createAdminClient();

    // 3. Yearly idempotency guard — never send twice for the same December year
    const { data: existingCampaign, error: campErr } = await supabase
      .from("wrapped_campaigns")
      .select("year, dispatched_at, emails_sent")
      .eq("year", year)
      .maybeSingle();

    const tablesMissing =
      campErr &&
      (campErr.code === "42P01" ||
        campErr.code === "PGRST205" ||
        String(campErr.message || "").toLowerCase().includes("schema cache"));

    if (existingCampaign) {
      return NextResponse.json({
        skipped: true,
        reason: `Your ${year} Àjọṣe Wrapped launch blast was already dispatched on ${existingCampaign.dispatched_at}.`,
        emailsSent: existingCampaign.emails_sent,
      });
    }

    // 4. Fetch all active members
    const { data: members } = await supabase
      .from("users")
      .select("id, email, first_name")
      .not("email", "is", null)
      .limit(2000);

    const recipients = (members || []).filter((m: any) => Boolean(m.email));
    let notificationsSent = 0;
    let emailsSent = 0;

    // Batch insert in-app notifications
    if (recipients.length > 0) {
      const notifRows = recipients.map((m: any) => ({
        user_id: m.id,
        title: `✨ Your ${year} Àjọṣe Wrapped is live!`,
        message: `Unwrap your ${year} savings milestones, payout moments, and Saver Persona — available all December.`,
        type: "success",
      }));

      const { error: notifErr } = await supabase.from("notifications").insert(notifRows);
      if (!notifErr) {
        notificationsSent = notifRows.length;
      }
    }

    // Send emails in throttled chunks of 8 to respect Resend limits & stay under 45s budget
    const startMs = Date.now();
    const CHUNK = 8;
    for (let i = 0; i < recipients.length; i += CHUNK) {
      if (Date.now() - startMs > 45_000) break;
      const slice = recipients.slice(i, i + CHUNK);
      const results = await Promise.allSettled(
        slice.map((m: any) =>
          sendEmail({
            to: m.email,
            subject: `✨ Your ${year} Àjọṣe Wrapped is ready!`,
            html: buildWrappedLaunchEmailHtml(m.first_name || "Saver", year, wrappedUrl),
          })
        )
      );
      emailsSent += results.filter((r) => r.status === "fulfilled").length;
    }

    // 5. Record campaign dispatch (if migration applied)
    if (!tablesMissing) {
      await supabase.from("wrapped_campaigns").upsert(
        {
          year,
          dispatched_by: adminSession?.user?.email || "cron",
          emails_sent: emailsSent,
          notifications_sent: notificationsSent,
          dispatched_at: new Date().toISOString(),
        },
        { onConflict: "year" }
      );
    }

    if (adminSession) {
      await logAdminAction({
        session: adminSession,
        action: "wrapped.launch_blast",
        targetType: "system",
        targetId: String(year),
        targetLabel: `Your ${year} Àjọṣe Wrapped`,
        reason: `Dispatched December ${year} Wrapped launch notifications & emails`,
        metadata: { emailsSent, notificationsSent },
      });
    }

    return NextResponse.json({
      success: true,
      year,
      totalRecipients: recipients.length,
      notificationsSent,
      emailsSent,
    });
  } catch (err: any) {
    console.error("Wrapped launch blast error:", err);
    return NextResponse.json({ error: err.message || "Launch blast failed." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return handleWrappedLaunch(req);
}

export async function POST(req: NextRequest) {
  return handleWrappedLaunch(req);
}
