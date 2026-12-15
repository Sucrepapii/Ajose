import { createClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse, after } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { sendEmail } from "@/utils/resend";
import { getClientIp } from "@/utils/rateLimit";
import { consumeQuota, createQuotaExceededResponse } from "@/utils/quotaManager";
import { verifyCaptchaToken, createCaptchaErrorResponse } from "@/utils/captcha";
import { assertSuperAdminAccess } from "@/utils/security/idorGuard";

export const dynamic = "force-dynamic";

const INTERNAL_FEEDBACK_CATEGORIES =
  '("owambe_table","Newsletter Dispatch Log","Newsletter Subscription","blog_post","mono_guard_config","mono_guard_usage","bvn_hash_registry")';

function escapeHtml(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function mapFeedbackRow(f: any) {
  return {
    id: f.id,
    name: f.name || "Anonymous",
    email: f.email || "",
    category: f.category || "General",
    message: f.message || "",
    rating: f.rating || 5,
    sourceUrl: f.source_url || "Unknown",
    isFeaturedInCommunity: Boolean(f.is_featured),
    is_featured: Boolean(f.is_featured),
    featuredQuote: f.featured_quote || undefined,
    featuredAuthor: f.featured_author || undefined,
    featuredRole: f.featured_role || undefined,
    countryCode: f.country_code || undefined,
    location: f.location || undefined,
    createdAt: f.created_at || new Date().toISOString(),
  };
}

export async function GET(req: NextRequest) {
  try {
    const isFeaturedOnly = req.nextUrl.searchParams.get("featured") === "true";
    const supabase = createAdminClient();

    if (isFeaturedOnly) {
      const { data: items, error } = await supabase
        .from("feedback")
        .select(
          "id, name, category, message, rating, is_featured, featured_quote, featured_author, featured_role, country_code, location, created_at"
        )
        .eq("is_featured", true)
        .not("category", "in", INTERNAL_FEEDBACK_CATEGORIES)
        .order("created_at", { ascending: false })
        .limit(24);

      if (error) throw error;

      return NextResponse.json(
        {
          success: true,
          testimonials: items || [],
        },
        {
          headers: {
            "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
          },
        }
      );
    }

    // Full feedback feed is admin-only & excludes internal table/newsletter logs
    const adminAuth = await assertSuperAdminAccess();
    if (!adminAuth.allowed) {
      return adminAuth.errorResponse!;
    }

    const { data: items, error } = await supabase
      .from("feedback")
      .select(
        "id, name, email, category, message, rating, source_url, is_featured, featured_quote, featured_author, featured_role, country_code, location, created_at"
      )
      .not("category", "in", INTERNAL_FEEDBACK_CATEGORIES)
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) throw error;

    return NextResponse.json({
      success: true,
      feedback: (items || []).map(mapFeedbackRow),
    });
  } catch (err: unknown) {
    console.error("GET /api/feedback error:", err);
    return NextResponse.json({ error: "Failed to load feedback" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const body = await req.json().catch(() => ({}));
    const {
      category = "General Feedback",
      message,
      rating = 5,
      name = "Anonymous Contributor",
      email = "",
      location = "",
      countryCode = "",
      url = "Footer Widget",
      captchaToken,
    } = body;

    if (!message || typeof message !== "string" || message.trim().length === 0) {
      return NextResponse.json(
        { error: "Please enter your feedback message." },
        { status: 400 }
      );
    }

    const token = captchaToken || req.headers.get("x-captcha-token");

    // 1. Fast 0ms local HMAC CAPTCHA check FIRST (avoids slow Supabase Auth round-trip on public forms!)
    const captchaCheck = token ? verifyCaptchaToken(token, clientIp) : { valid: false, reason: "Missing security verification token." };

    if (!captchaCheck.valid) {
      // Only fall back to remote Supabase session check if no valid CAPTCHA token was supplied
      let isAuthedUser = false;
      try {
        const supabaseUser = await createClient();
        const {
          data: { user },
        } = await supabaseUser.auth.getUser();
        if (user) isAuthedUser = true;
      } catch (_) {}

      if (!isAuthedUser) {
        return createCaptchaErrorResponse(captchaCheck.reason);
      }
    }

    // 2. Usage Quota Check (Max 5 / day)
    const quota = consumeQuota("PUBLIC_LEAD_SUBMISSION", clientIp);
    if (!quota.allowed) {
      return createQuotaExceededResponse(quota);
    }

    const safeCategory = String(category || "General Feedback").trim().slice(0, 80);
    const safeMessage = message.trim().slice(0, 2000);
    const safeName = String(name || "Anonymous Contributor").trim().slice(0, 120);
    const safeEmail = String(email || "").trim().slice(0, 160);
    const safeLocation = String(location || "").trim().slice(0, 120);
    const safeCountryCode = String(countryCode || "").trim().slice(0, 8).toUpperCase();
    const safeUrl = String(url || "Footer Widget").trim().slice(0, 120);
    const numericRating = Math.max(1, Math.min(5, Number(rating) || 5));

    const supabase = createAdminClient();
    const insertPayload: Record<string, unknown> = {
      category: safeCategory,
      message: safeMessage,
      rating: numericRating,
      name: safeName,
      email: safeEmail,
      source_url: safeUrl,
      is_featured: false,
    };
    if (safeLocation) insertPayload.location = safeLocation;
    if (safeCountryCode) insertPayload.country_code = safeCountryCode;

    let { data: savedItem, error: dbErr } = await supabase
      .from("feedback")
      .insert(insertPayload)
      .select("id, name, email, category, message, rating, source_url, is_featured, location, country_code, created_at")
      .single();

    // Schema fallback if location/country_code columns differ in an older environment
    if (dbErr && dbErr.code === "42703") {
      delete insertPayload.location;
      delete insertPayload.country_code;
      const retry = await supabase
        .from("feedback")
        .insert(insertPayload)
        .select("id, name, email, category, message, rating, source_url, is_featured, created_at")
        .single();
      savedItem = retry.data as any;
      dbErr = retry.error;
    }

    if (dbErr) {
      console.warn("Supabase feedback insert error:", dbErr);
      throw dbErr;
    }

    const formattedDate = new Date().toLocaleString("en-NG", {
      timeZone: "Africa/Lagos",
      dateStyle: "medium",
      timeStyle: "short",
    });

    const emailSubject = `💬 Àjọṣe Feedback [${safeCategory}] from ${safeName || "User"}`;
    const starsHtml = "★".repeat(numericRating) + "☆".repeat(5 - numericRating);

    const emailHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #FDFBF7; padding: 32px 20px; color: #0B3022;">
        <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 16px rgba(0,0,0,0.05);">
          <div style="background: #0B3022; padding: 24px; text-align: center; border-bottom: 2px solid #C5A059;">
            <h2 style="color: #FFFFFF; margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px;">Àjọṣe Feedback Received</h2>
            <p style="color: #C5A059; margin: 6px 0 0 0; font-size: 13px; font-weight: 600;">Turn by turn, no wahala.</p>
          </div>
          <div style="padding: 24px;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 16px; border-bottom: 1px solid #F3F4F6; padding-bottom: 12px;">
              <span style="font-size: 12px; font-weight: 700; color: #6B7280; text-transform: uppercase;">Category:</span>
              <span style="font-size: 13px; font-weight: 700; color: #0B3022; background: #E8EFEA; padding: 2px 8px; border-radius: 6px;">${escapeHtml(safeCategory)}</span>
            </div>
            <div style="margin-bottom: 16px; border-bottom: 1px solid #F3F4F6; padding-bottom: 12px;">
              <span style="font-size: 12px; font-weight: 700; color: #6B7280; text-transform: uppercase;">Rating:</span>
              <span style="font-size: 16px; color: #D4AF37; font-weight: bold; margin-left: 8px;">${starsHtml} (${numericRating}/5)</span>
            </div>
            <div style="margin-bottom: 20px;">
              <span style="font-size: 12px; font-weight: 700; color: #6B7280; text-transform: uppercase; display: block; margin-bottom: 6px;">Message:</span>
              <div style="background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px; padding: 14px; font-size: 14px; line-height: 1.5; color: #1F2937; white-space: pre-wrap;">${escapeHtml(safeMessage)}</div>
            </div>
            <div style="background: #F4F1EA; border-radius: 8px; padding: 12px; font-size: 12px; color: #4B5563; margin-bottom: 20px;">
              <p style="margin: 0 0 4px 0;"><strong>Sender Name:</strong> ${escapeHtml(safeName)}</p>
              <p style="margin: 0 0 4px 0;"><strong>Email:</strong> ${escapeHtml(safeEmail || "Not provided")}</p>
              ${safeLocation ? `<p style="margin: 0 0 4px 0;"><strong>Location:</strong> ${escapeHtml(safeLocation)}</p>` : ""}
              <p style="margin: 0;"><strong>Submitted:</strong> ${escapeHtml(formattedDate)} via ${escapeHtml(safeUrl)}</p>
            </div>
            <div style="text-align: center;">
              <a href="https://ajose.ng/admin/feedback" style="display: inline-block; background-color: #0B3022; color: #E2C285; font-size: 13px; font-weight: bold; padding: 10px 20px; border-radius: 8px; text-decoration: none;">
                Moderate Feedback &rarr;
              </a>
            </div>
          </div>
          <div style="background: #FAF8F5; padding: 14px; text-align: center; border-top: 1px solid #E5E7EB; font-size: 11px; color: #9CA3AF;">
            Àjọṣe Technologies &bull; Direct Platform Feedback System
          </div>
        </div>
      </div>
    `;

    // Dispatch admin notification email asynchronously AFTER responding so the user gets an instant response!
    after(async () => {
      try {
        await sendEmail({
          to: process.env.ADMIN_NOTIFICATION_EMAIL || "ajoseapp@gmail.com",
          subject: emailSubject,
          html: emailHtml,
        });
      } catch (emailErr) {
        console.warn("[Feedback] Non-blocking admin email notice:", emailErr);
      }
    });

    return NextResponse.json({
      success: true,
      feedback: savedItem ? mapFeedbackRow(savedItem) : null,
      message: "E se gan! Thank you for helping us make Àjọṣe better.",
    });
  } catch (error: unknown) {
    console.error("Feedback submission error:", error);
    const msg = error instanceof Error ? error.message : "Failed to submit feedback. Please try again.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * PATCH /api/feedback
 * Protected by IDOR Guard: Requires Super Administrator privileges
 */
export async function PATCH(req: NextRequest) {
  try {
    const adminAuth = await assertSuperAdminAccess();
    if (!adminAuth.allowed) {
      return adminAuth.errorResponse!;
    }

    const body = await req.json();
    const {
      id,
      isFeaturedInCommunity,
      featuredQuote,
      featuredAuthor,
      featuredRole,
      countryCode,
      location,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "Feedback id is required" }, { status: 400 });
    }

    const updateData: Record<string, unknown> = {
      is_featured: Boolean(isFeaturedInCommunity),
    };
    if (typeof featuredQuote === "string") updateData.featured_quote = featuredQuote;
    if (typeof featuredAuthor === "string") updateData.featured_author = featuredAuthor;
    if (typeof featuredRole === "string") updateData.featured_role = featuredRole;
    if (typeof countryCode === "string") updateData.country_code = countryCode;
    if (typeof location === "string") updateData.location = location;

    const supabase = createAdminClient();
    let { data: updated, error } = await supabase
      .from("feedback")
      .update(updateData)
      .eq("id", id)
      .select("id, name, email, category, message, rating, source_url, is_featured, featured_quote, featured_author, featured_role, country_code, location, created_at")
      .single();

    if (error && error.code === "42703") {
      const retry = await supabase
        .from("feedback")
        .update({ is_featured: Boolean(isFeaturedInCommunity) })
        .eq("id", id)
        .select("*")
        .single();
      updated = retry.data;
      error = retry.error;
    }

    if (error || !updated) {
      return NextResponse.json({ error: "Feedback item not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      item: mapFeedbackRow(updated),
      message: updated.is_featured
        ? "Added to 'Loved by Communities' section!"
        : "Removed from 'Loved by Communities' section.",
    });
  } catch (err: unknown) {
    console.error("PATCH /api/feedback error:", err);
    return NextResponse.json(
      { error: "Failed to update community feature status" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/feedback
 * Protected by IDOR Guard: Requires Super Administrator privileges
 */
export async function DELETE(req: NextRequest) {
  try {
    const adminAuth = await assertSuperAdminAccess();
    if (!adminAuth.allowed) {
      return adminAuth.errorResponse!;
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Feedback id is required" }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { error } = await supabase.from("feedback").delete().eq("id", id);

    if (error) {
      return NextResponse.json({ error: "Feedback item not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: "Feedback deleted successfully.",
    });
  } catch (err: unknown) {
    console.error("DELETE /api/feedback error:", err);
    return NextResponse.json({ error: "Failed to delete feedback" }, { status: 500 });
  }
}
