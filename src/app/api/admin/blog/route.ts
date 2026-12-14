import { NextRequest, NextResponse } from "next/server";
import { getSuperAdminSession } from "@/utils/adminAuth";
import { createAdminClient } from "@/utils/supabase/admin";
import { logAdminAction } from "@/utils/adminAudit";
import {
  estimateReadTime,
  loadCustomBlogPosts,
  loadNewsletterDispatchLogs,
  slugifyTitle,
} from "@/utils/blogStore";

export const dynamic = "force-dynamic";

async function requireBlogAdmin() {
  const session = await getSuperAdminSession();
  if (!session.isAuthenticated) {
    return { ok: false as const, res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (session.role === "Event Partner") {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Forbidden for Event Partner role." }, { status: 403 }),
    };
  }
  return { ok: true as const, session };
}

export async function GET() {
  try {
    const auth = await requireBlogAdmin();
    if (!auth.ok) return auth.res;

    const [customPosts, dispatchLogs] = await Promise.all([
      loadCustomBlogPosts(true),
      loadNewsletterDispatchLogs(60),
    ]);

    return NextResponse.json({
      success: true,
      posts: customPosts,
      dispatchLogs,
    });
  } catch (err: unknown) {
    console.error("GET /api/admin/blog error:", err);
    return NextResponse.json({ error: "Failed to load blog & newsletter data." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireBlogAdmin();
    if (!auth.ok) return auth.res;
    if (auth.session.role === "Support Auditor") {
      return NextResponse.json({ error: "Read-only role cannot publish blog posts." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const title = String(body.title || "").trim();
    const category = String(body.category || "Ajo Strategy").trim().slice(0, 60);
    const excerpt = String(body.excerpt || "").trim();
    const content = String(body.body || "").trim();
    const actionPrompt = String(body.actionPrompt || "").trim();
    const status = body.status === "draft" ? "draft" : "published";
    const isFeatured = Boolean(body.isFeatured);
    const bulletPoints = Array.isArray(body.bulletPoints)
      ? body.bulletPoints.map((b: unknown) => String(b).trim()).filter(Boolean).slice(0, 10)
      : [];

    if (!title || (!excerpt && !content)) {
      return NextResponse.json(
        { error: "Title and article summary/body are required." },
        { status: 400 }
      );
    }

    const slugBase = slugifyTitle(String(body.slug || title));
    const slug = slugBase || `post-${Date.now()}`;
    const author =
      String(body.author || "").trim() ||
      auth.session.profile?.first_name ||
      "Àjọṣe Editorial Desk";
    const readTime = estimateReadTime([excerpt, content, ...bulletPoints].join(" "));
    const publishedAt = new Date().toISOString();

    const payload = {
      slug,
      title,
      category,
      excerpt: excerpt || content.slice(0, 180),
      body: content || excerpt,
      bulletPoints,
      actionPrompt: actionPrompt || undefined,
      author,
      readTime,
      publishedAt,
      status,
      isFeatured,
    };

    const supabase = createAdminClient();
    const { data: inserted, error } = await supabase
      .from("feedback")
      .insert({
        category: "blog_post",
        name: title.slice(0, 120),
        email: auth.session.user?.email || "editorial@ajose.ng",
        location: slug,
        source_url: `/blog/${slug}`,
        message: JSON.stringify(payload),
        is_featured: isFeatured,
        rating: 5,
      })
      .select("id, created_at")
      .single();

    if (error || !inserted) {
      throw new Error(error?.message || "Failed to save blog post.");
    }

    await logAdminAction({
      session: auth.session,
      action: "blog.post_created",
      targetType: "system",
      targetId: inserted.id,
      targetLabel: title,
      reason: `Created ${status} blog post (${slug})`,
      metadata: { slug, category, status },
    });

    return NextResponse.json({
      success: true,
      post: {
        id: inserted.id,
        ...payload,
        source: "custom",
      },
    });
  } catch (err: unknown) {
    console.error("POST /api/admin/blog error:", err);
    const msg = err instanceof Error ? err.message : "Failed to publish blog post.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireBlogAdmin();
    if (!auth.ok) return auth.res;
    if (auth.session.role === "Support Auditor") {
      return NextResponse.json({ error: "Read-only role cannot edit blog posts." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Post id is required." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data: existing, error: fetchErr } = await supabase
      .from("feedback")
      .select("id, message, location, is_featured")
      .eq("id", id)
      .eq("category", "blog_post")
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: "Blog post not found." }, { status: 404 });
    }

    const prev = JSON.parse(existing.message || "{}");
    const updatedPayload = {
      ...prev,
      ...(typeof body.title === "string" && body.title.trim() ? { title: body.title.trim() } : {}),
      ...(typeof body.category === "string" && body.category.trim()
        ? { category: body.category.trim().slice(0, 60) }
        : {}),
      ...(typeof body.excerpt === "string" ? { excerpt: body.excerpt.trim() } : {}),
      ...(typeof body.body === "string" ? { body: body.body.trim() } : {}),
      ...(Array.isArray(body.bulletPoints)
        ? { bulletPoints: body.bulletPoints.map((b: unknown) => String(b).trim()).filter(Boolean) }
        : {}),
      ...(typeof body.actionPrompt === "string" ? { actionPrompt: body.actionPrompt.trim() } : {}),
      ...(body.status === "draft" || body.status === "published" ? { status: body.status } : {}),
      ...(typeof body.isFeatured === "boolean" ? { isFeatured: body.isFeatured } : {}),
    };

    const { error: updErr } = await supabase
      .from("feedback")
      .update({
        name: String(updatedPayload.title || "Untitled").slice(0, 120),
        message: JSON.stringify(updatedPayload),
        is_featured: Boolean(updatedPayload.isFeatured),
      })
      .eq("id", id);

    if (updErr) throw new Error(updErr.message);

    await logAdminAction({
      session: auth.session,
      action: "blog.post_updated",
      targetType: "system",
      targetId: id,
      targetLabel: updatedPayload.title || id,
      reason: `Updated blog post status=${updatedPayload.status}`,
    });

    return NextResponse.json({
      success: true,
      post: { id, ...updatedPayload, source: "custom" },
    });
  } catch (err: unknown) {
    console.error("PATCH /api/admin/blog error:", err);
    return NextResponse.json({ error: "Failed to update blog post." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireBlogAdmin();
    if (!auth.ok) return auth.res;
    if (auth.session.role === "Support Auditor") {
      return NextResponse.json({ error: "Read-only role cannot delete entries." }, { status: 403 });
    }

    const id = req.nextUrl.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ error: "Item id is required." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { error } = await supabase
      .from("feedback")
      .delete()
      .eq("id", id)
      .in("category", ["blog_post", "Newsletter Dispatch Log"]);

    if (error) throw new Error(error.message);

    await logAdminAction({
      session: auth.session,
      action: "blog.entry_deleted",
      targetType: "system",
      targetId: id,
      targetLabel: id,
      reason: "Deleted blog post or newsletter dispatch log",
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("DELETE /api/admin/blog error:", err);
    return NextResponse.json({ error: "Failed to delete item." }, { status: 500 });
  }
}
