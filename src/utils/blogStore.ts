import { createAdminClient } from "@/utils/supabase/admin";
import { DAILY_TIPS, SPECIAL_CALENDAR_EDITIONS, DailyTip } from "@/data/dailyNewsletterTips";

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  body: string;
  bulletPoints: string[];
  actionPrompt?: string;
  author: string;
  readTime: string;
  publishedAt: string;
  source: "custom" | "daily_pulse";
  status: "published" | "draft";
  isFeatured?: boolean;
}

export interface NewsletterDispatchEntry {
  id: string;
  dateLabel: string;
  title: string;
  recipientsCount: number;
  rawMessage: string;
  createdAt: string;
}

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function estimateReadTime(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(2, Math.ceil(words / 180));
  return `${mins} min read`;
}

function tipToBlogPost(tip: DailyTip, index: number): BlogPost {
  const fullText = [tip.summary, ...tip.bulletPoints, tip.actionPrompt].join(" ");
  const slug = slugifyTitle(tip.title);
  // Deterministic readable publish date spread cleanly across recent weeks
  const baseDate = new Date("2026-11-28T09:00:00Z");
  baseDate.setDate(baseDate.getDate() - index * 2);

  return {
    id: `pulse-${tip.id}`,
    slug,
    title: tip.title,
    category: tip.isSpecialEdition ? (tip.specialEventName || "Special Edition") : tip.category,
    excerpt: tip.summary,
    body: tip.summary,
    bulletPoints: tip.bulletPoints,
    actionPrompt: tip.actionPrompt,
    author: "Àjọṣe Editorial Desk",
    readTime: estimateReadTime(fullText),
    publishedAt: baseDate.toISOString(),
    source: "daily_pulse",
    status: "published",
    isFeatured: index === 0,
  };
}

export function getDailyPulseArticles(): BlogPost[] {
  const tips: DailyTip[] = [
    ...DAILY_TIPS,
    ...SPECIAL_CALENDAR_EDITIONS.map((e) => e.tip),
  ];
  return tips.map((t, idx) => tipToBlogPost(t, idx));
}

export async function loadCustomBlogPosts(includeDrafts = false): Promise<BlogPost[]> {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("feedback")
      .select("id, name, category, message, location, source_url, is_featured, created_at")
      .eq("category", "blog_post")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error || !data) return [];

    const posts: BlogPost[] = [];
    for (const row of data) {
      try {
        const parsed = JSON.parse(row.message || "{}");
        const status: "published" | "draft" = parsed.status === "draft" ? "draft" : "published";
        if (!includeDrafts && status !== "published") continue;

        const title = String(parsed.title || row.name || "Untitled Article");
        const body = String(parsed.body || "");
        const bulletPoints = Array.isArray(parsed.bulletPoints)
          ? parsed.bulletPoints.map((b: unknown) => String(b)).filter(Boolean)
          : [];
        const excerpt = String(parsed.excerpt || body.slice(0, 180));

        posts.push({
          id: row.id,
          slug: String(parsed.slug || row.location || slugifyTitle(title)),
          title,
          category: String(parsed.category || "Guides"),
          excerpt,
          body,
          bulletPoints,
          actionPrompt: parsed.actionPrompt ? String(parsed.actionPrompt) : undefined,
          author: String(parsed.author || row.name || "Àjọṣe Editorial Desk"),
          readTime: String(parsed.readTime || estimateReadTime([excerpt, body, ...bulletPoints].join(" "))),
          publishedAt: String(parsed.publishedAt || row.created_at || new Date().toISOString()),
          source: "custom",
          status,
          isFeatured: Boolean(row.is_featured || parsed.isFeatured),
        });
      } catch {}
    }

    return posts;
  } catch (err) {
    console.warn("[BlogStore] Could not load custom blog posts:", err);
    return [];
  }
}

export async function loadAllPublishedBlogPosts(): Promise<BlogPost[]> {
  const [customPosts] = await Promise.all([loadCustomBlogPosts(false)]);
  const pulsePosts = getDailyPulseArticles();

  const seenSlugs = new Set<string>();
  const merged: BlogPost[] = [];

  for (const p of [...customPosts, ...pulsePosts]) {
    if (seenSlugs.has(p.slug)) continue;
    seenSlugs.add(p.slug);
    merged.push(p);
  }

  return merged;
}

export async function loadBlogPostBySlug(slug: string): Promise<BlogPost | null> {
  const all = await loadAllPublishedBlogPosts();
  const clean = slug.trim().toLowerCase();
  return all.find((p) => p.slug.toLowerCase() === clean) || null;
}

export async function loadNewsletterDispatchLogs(limit = 60): Promise<NewsletterDispatchEntry[]> {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("feedback")
      .select("id, message, created_at")
      .eq("category", "Newsletter Dispatch Log")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error || !data) return [];

    return data.map((row) => {
      const msg = String(row.message || "");
      const dateMatch = msg.match(/\[(\d{4}-\d{2}-\d{2})\]/);
      const titleMatch = msg.match(/"([^"]+)"/);
      const countMatch = msg.match(/dispatched to (\d+) recipients/i);

      return {
        id: row.id,
        dateLabel: dateMatch?.[1] || (row.created_at ? String(row.created_at).slice(0, 10) : ""),
        title: titleMatch?.[1] || "Daily Àjọṣe Pulse",
        recipientsCount: countMatch ? Number(countMatch[1]) : 0,
        rawMessage: msg,
        createdAt: row.created_at || new Date().toISOString(),
      };
    });
  } catch (err) {
    console.warn("[BlogStore] Could not load newsletter dispatch logs:", err);
    return [];
  }
}
