import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";

export const dynamic = "force-dynamic";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const STRICT_EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const SAFE_HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
};

/**
 * One-Click Unsubscribe Handler for Àjọṣe Daily Newsletter
 * Strictly validates email & HTML-escapes all output to prevent Reflected XSS.
 */
export async function GET(req: NextRequest) {
  const email = req.nextUrl.searchParams.get("email")?.trim().toLowerCase() || "";

  if (!email || email.length > 254 || !STRICT_EMAIL_RE.test(email)) {
    return new NextResponse(
      renderHtml("Invalid request", "The unsubscribe link appears invalid or expired."),
      { headers: SAFE_HTML_HEADERS, status: 400 }
    );
  }

  try {
    const supabase = createAdminClient();

    await supabase
      .from("waitlist")
      .update({ status: "unsubscribed" })
      .eq("email", email);

    try {
      const { data: userProfile } = await supabase
        .from("users")
        .select("id")
        .eq("email", email)
        .maybeSingle();

      if (userProfile) {
        const { data: authData } = await supabase.auth.admin.getUserById(userProfile.id);
        await supabase.auth.admin.updateUserById(userProfile.id, {
          user_metadata: {
            ...(authData?.user?.user_metadata || {}),
            newsletter_unsubscribed: true,
          },
        });
      }
    } catch (_) {}

    const safeEmail = escapeHtml(email);
    return new NextResponse(
      renderHtml(
        "You Have Been Unsubscribed",
        `We have removed <strong>${safeEmail}</strong> from the Àjọṣe Daily Financial Tips &amp; Newsletter. You can resubscribe anytime from the website footer.`
      ),
      { headers: SAFE_HTML_HEADERS }
    );
  } catch {
    return new NextResponse(
      renderHtml(
        "Error Processing Request",
        "We encountered an issue processing your request. Please contact support@ajose.ng."
      ),
      { headers: SAFE_HTML_HEADERS, status: 500 }
    );
  }
}

function renderHtml(title: string, safeMessageHtml: string): string {
  const safeTitle = escapeHtml(title);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle} | Àjọṣe</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #FAF7F0; color: #0B3022; margin: 0; padding: 40px 20px; display: flex; justify-content: center; align-items: center; min-height: 80vh; }
    .card { background: white; border: 1px solid rgba(11, 48, 34, 0.12); border-radius: 24px; padding: 40px; max-width: 480px; text-align: center; box-shadow: 0 10px 30px rgba(11, 48, 34, 0.05); }
    .icon { width: 56px; height: 56px; border-radius: 16px; background: rgba(212, 168, 67, 0.15); display: flex; align-items: center; justify-content: center; margin: 0 auto 20px; font-size: 24px; }
    h1 { font-size: 22px; font-weight: 800; color: #0B3022; margin-bottom: 12px; }
    p { font-size: 14px; line-height: 1.6; color: rgba(11, 48, 34, 0.75); margin-bottom: 24px; }
    a { display: inline-block; background: #0B3022; color: #D4A843; font-weight: 700; font-size: 13px; text-decoration: none; padding: 12px 28px; border-radius: 50px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">✉️</div>
    <h1>${safeTitle}</h1>
    <p>${safeMessageHtml}</p>
    <a href="https://ajose.ng">Return to Àjọṣe</a>
  </div>
</body>
</html>`;
}
