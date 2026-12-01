import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { invalidateModerationCache, normalizeForModeration } from "@/utils/chatModeration";

export const dynamic = "force-dynamic";

async function requireModerationAdmin() {
  const session = await getSuperAdminSession();
  if (!session.isAuthenticated || !session.user) {
    return { ok: false as const, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (session.role === "Event Partner") {
    return { ok: false as const, response: NextResponse.json({ error: "Forbidden." }, { status: 403 }) };
  }
  return { ok: true as const, session };
}

export async function GET() {
  try {
    const auth = await requireModerationAdmin();
    if (!auth.ok) return auth.response;

    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from("chat_blocked_words")
      .select("id, phrase, phrase_normalized, category, action, is_active, created_at")
      .order("created_at", { ascending: false });

    if (error && (error.code === "42P01" || error.message?.includes("does not exist"))) {
      return NextResponse.json({ success: true, tablesMissing: true, words: [] });
    }
    if (error) throw new Error(error.message);

    return NextResponse.json({ success: true, tablesMissing: false, words: data || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch blocked words." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireModerationAdmin();
    if (!auth.ok) return auth.response;

    const body = await req.json().catch(() => ({}));
    const rawPhrase = typeof body.phrase === "string" ? body.phrase.trim() : "";
    const category = ["profanity", "scam", "harassment", "pii", "custom"].includes(body.category)
      ? body.category
      : "custom";
    const action = ["block", "mask", "flag"].includes(body.action) ? body.action : "block";

    if (rawPhrase.length < 2 || rawPhrase.length > 100) {
      return NextResponse.json(
        { error: "Word or phrase must be between 2 and 100 characters." },
        { status: 400 }
      );
    }

    const normalized = normalizeForModeration(rawPhrase);
    if (normalized.length < 2) {
      return NextResponse.json(
        { error: "Word or phrase must contain at least 2 alphanumeric characters." },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from("chat_blocked_words")
      .insert({
        phrase: rawPhrase.toLowerCase(),
        phrase_normalized: normalized,
        category,
        action,
        is_active: true,
        created_by: auth.session.user!.id,
      })
      .select("id, phrase, phrase_normalized, category, action, is_active, created_at")
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: `"${rawPhrase}" is already in the blocked words list.` },
          { status: 409 }
        );
      }
      throw new Error(error.message);
    }

    invalidateModerationCache();
    return NextResponse.json({ success: true, word: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to add blocked word." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireModerationAdmin();
    if (!auth.ok) return auth.response;

    const body = await req.json().catch(() => ({}));
    const { id, is_active, action, category } = body;

    if (!id) {
      return NextResponse.json({ error: "Word ID is required." }, { status: 400 });
    }

    const updates: Record<string, any> = {};
    if (typeof is_active === "boolean") updates.is_active = is_active;
    if (["block", "mask", "flag"].includes(action)) updates.action = action;
    if (["profanity", "scam", "harassment", "pii", "custom"].includes(category)) updates.category = category;

    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from("chat_blocked_words")
      .update(updates)
      .eq("id", id)
      .select("id, phrase, phrase_normalized, category, action, is_active, created_at")
      .single();

    if (error) throw new Error(error.message);

    invalidateModerationCache();
    return NextResponse.json({ success: true, word: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to update word." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireModerationAdmin();
    if (!auth.ok) return auth.response;

    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Word ID is required." }, { status: 400 });
    }

    const adminClient = createAdminClient();
    const { error } = await adminClient.from("chat_blocked_words").delete().eq("id", id);
    if (error) throw new Error(error.message);

    invalidateModerationCache();
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to delete word." }, { status: 500 });
  }
}
