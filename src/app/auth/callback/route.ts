import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { syncUserDatabaseProfile } from "@/utils/authHelpers";
import { applyReferralCodeToUser } from "@/utils/partnerReferral";

export const dynamic = "force-dynamic";

/**
 * Resolves the public browser origin safely behind reverse proxies (Nginx / Cloudflare).
 * Prevents Next.js Route Handlers running on internal `localhost:3200` from redirecting
 * production OAuth users to `https://localhost:3200/dashboard/verify`.
 */
function resolvePublicOrigin(request: Request): string {
  const configuredOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://ajose.ng").replace(/\/+$/, "");
  const isProd = process.env.NODE_ENV === "production";

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = request.headers.get("host")?.split(",")[0]?.trim();
  const candidateHost = forwardedHost || hostHeader || "";
  const isLocalHost = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$/i.test(candidateHost);

  if (candidateHost && (!isProd || !isLocalHost)) {
    const rawProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const proto = rawProto || (isLocalHost ? "http" : "https");
    return `${proto}://${candidateHost}`;
  }

  if (isProd) {
    return configuredOrigin;
  }

  return new URL(request.url).origin;
}

export async function GET(request: Request) {
  const publicOrigin = resolvePublicOrigin(request);
  try {
    const requestUrl = new URL(request.url);
    const code = requestUrl.searchParams.get("code");
    let next = requestUrl.searchParams.get("next") ?? "/dashboard";
    // Fix H3 + XSS: Strictly allowlist safe relative paths (blocks open redirects & script-string breakouts)
    if (!next.startsWith("/") || next.startsWith("//") || !/^\/[a-zA-Z0-9/_?=&%-]*$/.test(next)) {
      next = "/dashboard";
    }
    const safeNextJson = JSON.stringify(next).replace(/</g, "\\u003c");

    if (code) {
      const supabase = await createClient();
      const { data: authData, error } = await supabase.auth.exchangeCodeForSession(code);

      if (!error && authData.user) {
        // Auto-heal and sync user database profile from OAuth metadata
        try {
          await syncUserDatabaseProfile(authData.user);
        } catch (_) {}

        // Apply persisted partner/member referral cookie (e.g. ajose_ref=OWAMBE from printed banners)
        let shouldClearRefCookie = false;
        try {
          const cookieStore = await cookies();
          const refCookie = cookieStore.get("ajose_ref")?.value?.trim();
          if (refCookie) {
            const adminClient = createAdminClient();
            await applyReferralCodeToUser(adminClient, authData.user.id, refCookie, {
              onlyIfNotAlreadyReferred: true,
            });
            shouldClearRefCookie = true;
          }
        } catch (_) {}

        // Check if user has completed their profile (BVN, phone)
        const { data: profile } = await supabase
          .from("users")
          .select("bvn_verified, phone, status")
          .eq("id", authData.user.id)
          .maybeSingle();

        if (profile?.status === "suspended" || profile?.status === "banned") {
          await supabase.auth.signOut();
          return NextResponse.redirect(new URL("/login?error=account_suspended", publicOrigin));
        }

        // If they haven't verified their BVN or don't have a phone number, send them to verify
        const targetPath = !profile?.bvn_verified || !profile?.phone ? "/dashboard/verify" : next;
        const response = NextResponse.redirect(new URL(targetPath, publicOrigin));
        if (shouldClearRefCookie) {
          response.cookies.set("ajose_ref", "", { path: "/", maxAge: 0, sameSite: "lax" });
        }
        return response;
      }
    }

    // If no code was provided via searchParams, check if tokens exist in client-side URL hash
    // (Common with Apple OAuth fragment response mode and native WebView callbacks)
    const fallbackHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Authenticating...</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
</head>
<body style="background:#0B3022;color:#F3EEE3;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
  <div style="text-align:center;">
    <div style="width:36px;height:36px;border:3px solid #D4A843;border-top-color:transparent;border-radius:50%;animation:spin 1s linear infinite;margin:0 auto 16px;"></div>
    <p style="font-size:14px;letter-spacing:0.05em;">Completing secure sign in...</p>
  </div>
  <style>@keyframes spin{to{transform:rotate(360deg)}}</style>
  <script>
    try {
      const hash = window.location.hash ? window.location.hash.substring(1) : "";
      const search = window.location.search ? window.location.search.substring(1) : "";
      const params = new URLSearchParams(hash || search);
      const accessToken = params.get("access_token");
      const refreshToken = params.get("refresh_token");

      if (accessToken) {
        const projectRef = "npvwtzmlhpagsdohkuvm";
        const storageKey = "sb-" + projectRef + "-auth-token";
        const sessionData = {
          access_token: accessToken,
          refresh_token: refreshToken || "",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          token_type: "bearer"
        };
        try { localStorage.setItem(storageKey, JSON.stringify(sessionData)); } catch(e){}
        document.cookie = storageKey + "=" + encodeURIComponent(JSON.stringify(sessionData)) + "; path=/; max-age=604800; SameSite=Lax";
        window.location.replace(${safeNextJson});
      } else {
        window.location.replace("/login?error=auth_failed");
      }
    } catch(err) {
      window.location.replace("/login?error=auth_failed");
    }
  </script>
</body>
</html>`;

    return new NextResponse(fallbackHtml, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } catch (err: any) {
    console.error("Auth Callback Error:", err);
    // Fix M2: Return generic error message instead of stack trace
    return NextResponse.redirect(new URL("/login?error=server_error", publicOrigin));
  }
}
