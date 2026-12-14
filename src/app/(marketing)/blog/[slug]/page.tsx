import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, CheckCircle2, Clock, Sparkles, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { loadAllPublishedBlogPosts, loadBlogPostBySlug } from "@/utils/blogStore";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const post = await loadBlogPostBySlug(slug);
  if (!post) {
    return { title: "Article Not Found | Àjọṣe Blog" };
  }
  return {
    title: `${post.title} | Àjọṣe Blog`,
    description: post.excerpt,
    alternates: { canonical: `/blog/${post.slug}` },
  };
}

export default async function BlogArticlePage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const post = await loadBlogPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const allPosts = await loadAllPublishedBlogPosts();
  const related = allPosts.filter((p) => p.slug !== post.slug).slice(0, 3);
  const paragraphs = post.body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const formattedDate = new Date(post.publishedAt).toLocaleDateString("en-NG", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <main className="flex-1 bg-[#F3EEE3] py-24 md:py-32">
      <article className="container mx-auto px-6 max-w-3xl">
        <Link
          href="/blog"
          className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#0B3022]/70 hover:text-[#0B3022] mb-8 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Àjọṣe Blog</span>
        </Link>

        {/* Hero Header */}
        <div className="bg-[#0B3022] rounded-3xl p-8 sm:p-12 text-[#F3EEE3] border border-[#D4A843]/40 shadow-md mb-10 relative overflow-hidden">
          <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-[#D4A843]/15 blur-3xl pointer-events-none" />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4A843] text-[#0B3022] text-[11px] font-mono font-extrabold uppercase tracking-wider mb-5">
              <Sparkles className="w-3 h-3" />
              {post.category}
            </span>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-serif text-white leading-tight tracking-tight mb-6">
              {post.title}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-[#F3EEE3]/70">
              <span>By {post.author}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#D4A843]" /> {formattedDate}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#D4A843]" /> {post.readTime}
              </span>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="bg-white rounded-3xl border border-[#0B3022]/10 p-8 sm:p-12 space-y-6 shadow-xs">
          {paragraphs.map((para, i) => (
            <p key={i} className="text-base sm:text-lg text-[#0B3022]/85 leading-relaxed">
              {para}
            </p>
          ))}

          {post.bulletPoints.length > 0 && (
            <div className="rounded-2xl bg-[#FAF7F0] border-l-4 border-[#D4A843] p-6 space-y-3 my-6">
              <h2 className="text-xs font-mono uppercase tracking-widest font-extrabold text-[#0B3022]">
                Key Takeaways
              </h2>
              <ul className="space-y-2.5">
                {post.bulletPoints.map((bp, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm sm:text-base text-[#0B3022]/85 leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-[#0B3022] shrink-0 mt-1" />
                    <span>{bp}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {post.actionPrompt && (
            <div className="rounded-2xl bg-[#0B3022]/[0.04] border border-dashed border-[#0B3022]/25 p-5">
              <p className="text-sm font-semibold text-[#0B3022] leading-relaxed">
                <span className="font-mono uppercase text-[11px] tracking-wider text-[#9A721E] font-extrabold block mb-1">
                  Today&apos;s Action Step
                </span>
                {post.actionPrompt}
              </p>
            </div>
          )}

          {/* CTA */}
          <div className="pt-6 border-t border-[#0B3022]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="font-bold text-[#0B3022] text-base">Ready to save turn by turn?</p>
              <p className="text-xs text-[#0B3022]/65">
                Create or join a verified Ajo circle on Àjọṣe in under 2 minutes.
              </p>
            </div>
            <Link
              href="/signup"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#0B3022] hover:bg-[#134733] text-[#D4A843] text-xs font-extrabold transition-colors shrink-0"
            >
              <span>Start on Àjọṣe</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* More from Àjọṣe Blog */}
        {related.length > 0 && (
          <div className="mt-14">
            <h2 className="text-lg font-bold font-serif text-[#0B3022] mb-5">More from the Àjọṣe Blog</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {related.map((r) => (
                <Link
                  key={r.slug}
                  href={`/blog/${r.slug}`}
                  className="bg-white rounded-2xl border border-[#0B3022]/10 p-5 hover:border-[#D4A843] transition-all flex flex-col justify-between gap-3"
                >
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase text-[#9A721E]">
                      {r.category}
                    </span>
                    <h3 className="text-sm font-bold text-[#0B3022] mt-1 line-clamp-2">{r.title}</h3>
                  </div>
                  <span className="text-xs font-bold text-[#0B3022]/70 inline-flex items-center gap-1">
                    Read <ArrowRight className="w-3 h-3" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </article>
    </main>
  );
}
