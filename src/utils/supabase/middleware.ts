import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function buildSafeRedirectUrl(request: NextRequest, targetPathname: string): URL {
  const isProd = process.env.NODE_ENV === "production";
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = request.headers.get("host")?.split(",")[0]?.trim();
  const candidateHost = forwardedHost || hostHeader || "";
  const isLocalHost = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$/i.test(candidateHost);

  if (isProd && (!candidateHost || isLocalHost)) {
    const fallbackOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://ajose.ng").replace(/\/+$/, "");
    return new URL(targetPathname, fallbackOrigin);
  }

  if (candidateHost && !isLocalHost) {
    const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
    return new URL(targetPathname, `${proto}://${candidateHost}`);
  }

  const url = request.nextUrl.clone();
  url.pathname = targetPathname;
  return url;
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // 1. API routes handle their own authentication internally; bypass middleware auth network call
  if (pathname.startsWith("/api")) {
    return NextResponse.next({ request });
  }

  // 1b. Public marketing & feedback pages never need a blocking remote Supabase Auth round-trip
  const requiresAuthCheck =
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/admin") ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname.startsWith("/invite") ||
    pathname.startsWith("/auth");

  if (!requiresAuthCheck) {
    return NextResponse.next({ request });
  }

  const allCookies = request.cookies.getAll();
  const hasAuthCookie = allCookies.some(
    (c) => c.name.startsWith("sb-") || c.name.includes("auth-token")
  );

  // 2. Fast path: if no Supabase auth cookie exists, skip remote Supabase network call
  if (!hasAuthCookie) {
    if (pathname.startsWith("/dashboard")) {
      return NextResponse.redirect(buildSafeRedirectUrl(request, "/login"));
    }
    // Public routes or login/signup proceed immediately
    return NextResponse.next({ request });
  }

  // 3. Auth cookie exists: verify user and refresh session tokens
  let supabaseResponse = NextResponse.next({
    request,
  });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://npvwtzmlhpagsdohkuvm.supabase.co";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "dummy-anon-key";

  const supabase = createServerClient(
    url,
    anonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // If the user session is invalid and they are trying to access dashboard
  if (!user && pathname.startsWith("/dashboard")) {
    return NextResponse.redirect(buildSafeRedirectUrl(request, "/login"));
  }

  // If user is already logged in, redirect them away from login/signup
  if (user && (pathname === "/signup" || pathname === "/login")) {
    return NextResponse.redirect(buildSafeRedirectUrl(request, "/dashboard"));
  }

  return supabaseResponse;
}
