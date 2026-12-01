import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { validateAlias } from "@/utils/alias";

export const dynamic = "force-dynamic";

/**
 * GET /api/user/alias/check?alias=GoldenSaver&firstName=...&lastName=...
 * Checks alias format, anti-real-name privacy rules, and case-insensitive uniqueness.
 * Works both during signup (unauthenticated) and when logged in (authenticated).
 */
export async function GET(req: NextRequest) {
  try {
    const rawAlias = req.nextUrl.searchParams.get("alias") || "";
    let firstName = req.nextUrl.searchParams.get("firstName") || "";
    let lastName = req.nextUrl.searchParams.get("lastName") || "";

    let currentUserId: string | null = null;
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        currentUserId = user.id;
        const adminClient = createAdminClient();
        const { data: dbUser } = await adminClient
          .from("users")
          .select("first_name, last_name")
          .eq("id", user.id)
          .maybeSingle();

        firstName = dbUser?.first_name || user.user_metadata?.first_name || firstName;
        lastName = dbUser?.last_name || user.user_metadata?.last_name || lastName;
      }
    } catch (_) {}

    const check = validateAlias(rawAlias, { firstName, lastName });
    if (!check.valid) {
      return NextResponse.json({
        available: false,
        valid: false,
        cleaned: check.cleaned,
        error: check.error,
      });
    }

    const adminClient = createAdminClient();

    // Check case-insensitive uniqueness across alias_normalized and nickname
    const { data: existingByNorm } = await adminClient
      .from("users")
      .select("id")
      .eq("alias_normalized", check.normalized)
      .limit(2);

    const { data: existingByNick } = await adminClient
      .from("users")
      .select("id")
      .ilike("nickname", check.cleaned)
      .limit(2);

    const matches = [...(existingByNorm || []), ...(existingByNick || [])];
    const takenByOther = matches.some((row) => row.id !== currentUserId);

    if (takenByOther) {
      return NextResponse.json({
        available: false,
        valid: true,
        cleaned: check.cleaned,
        error: `@${check.cleaned} is already taken. Try adding a number or choosing another handle.`,
      });
    }

    return NextResponse.json({
      available: true,
      valid: true,
      cleaned: check.cleaned,
    });
  } catch (err: any) {
    console.error("Alias check error:", err);
    return NextResponse.json(
      { available: false, valid: false, error: "Could not verify alias right now." },
      { status: 500 }
    );
  }
}
