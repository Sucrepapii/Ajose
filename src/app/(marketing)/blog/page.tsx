import Link from "next/link";
import { ArrowRight, Calendar, Sparkles, Clock } from "lucide-react";
import type { Metadata } from "next";
import { loadAllPublishedBlogPosts } from "@/utils/blogStore";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Blog & Daily Pulse | Àjọṣe",
  description:
    "Daily financial wisdom, Ajo strategies, Mono open-banking guides, and community stories from Àjọṣe.",
  alternates: {
    canonical: "/blog",
  },
};

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("en-NG", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "Recent";
  }
}

export default async function BlogPage() {
  const posts = await loadAllPublishedBlogPosts();
  const featuredPost = posts.find((p) => p.isFeatured) || posts[0];
  const remainingPosts = posts.filter((p) => p.slug !== featuredPost?.slug);

  return (
    <main className="flex-1 flex flex-col items-center relative overflow-hidden bg-[#F3EEE3] py-24 md:py-32">
      <div className="container mx-auto px-6 lg:px-12 max-w-6xl relative z-10">
        {/* Header */}
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0B3022]/[0.06] border border-[#0B3022]/15 text-[#0B3022] text-[11px] font-mono font-bold uppercase tracking-[0.16em] mb-6">
            <span className="w-2 h-2 rounded-full bg-[#D4A843]" />
            Àjọṣe Blog &amp; Daily Pulse
          </div>
          <h1 className="text-4xl md:text-6xl lg:text-7xl font-bold tracking-[-0.03em] text-[#0B3022] mb-6 leading-[1.06]">
            The Àjọṣe{" "}
            <span className="font-editorial italic font-normal text-[#0B3022] underline decoration-[#D4A843] decoration-2 underline-offset-8">
              Blog.
            </span>
          </h1>
          <p className="text-lg md:text-xl text-[#0B3022]/75 leading-relaxed max-w-2xl mx-auto">
            Daily thrift playbooks, cooperative finance insights, and product stories — turn by turn, no wahala.
          </p>
        </div>

        {/* Featured Post */}
        {featuredPost && (
          <div className="mb-14">
            <Link
              href={`/blog/${featuredPost.slug}`}
              className="group flex flex-col lg:flex-row bg-white rounded-3xl border border-[#0B3022]/10 shadow-sm overflow-hidden hover:border-[#D4A843]/60 transition-all"
            >
              <div className="lg:w-1/2 bg-[#0B3022] p-10 sm:p-12 flex flex-col justify-center relative overflow-hidden">
                <div className="absolute -right-20 -bottom-20 w-72 h-72 rounded-full bg-[#D4A843]/15 blur-3xl pointer-events-none" />
                <div className="relative z-10">
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[11px] font-mono font-bold bg-[#D4A843] text-[#0B3022] uppercase tracking-wider mb-6">
                    <Sparkles className="w-3 h-3" />
                    {featuredPost.category}
                  </span>
                  <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#F3EEE3] mb-4 leading-tight group-hover:text-[#D4A843] transition-colors tracking-tight">
                    {featuredPost.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-4 text-[#F3EEE3]/65 text-xs font-mono">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[#D4A843]" /> {formatDate(featuredPost.publishedAt)}
                    </div>
                    <span>•</span>
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#D4A843]" /> {featuredPost.readTime}
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:w-1/2 p-10 sm:p-12 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-widest text-[#0B3022]/50 font-bold mb-3">
                    Featured Edition
                  </p>
                  <p className="text-[#0B3022]/80 text-base sm:text-lg leading-relaxed">
                    {featuredPost.excerpt}
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#0B3022] group-hover:text-[#9A721E] transition-colors">
                  <span>Read Full Article</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </Link>
          </div>
        )}

        {/* All Posts Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {remainingPosts.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="group bg-white rounded-3xl border border-[#0B3022]/10 p-7 flex flex-col justify-between gap-6 hover:border-[#D4A843]/60 hover:shadow-md transition-all"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <span className="inline-block px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-[#0B3022]/[0.07] text-[#0B3022]">
                    {post.category}
                  </span>
                  <span className="text-[11px] font-mono text-[#0B3022]/50">{post.readTime}</span>
                </div>

                <h3 className="text-xl font-bold text-[#0B3022] group-hover:text-[#165940] transition-colors leading-snug mb-3">
                  {post.title}
                </h3>

                <p className="text-sm text-[#0B3022]/70 leading-relaxed line-clamp-3">
                  {post.excerpt}
                </p>
              </div>

              <div className="pt-4 border-t border-[#0B3022]/10 flex items-center justify-between text-xs">
                <span className="font-mono text-[#0B3022]/55">{formatDate(post.publishedAt)}</span>
                <span className="inline-flex items-center gap-1.5 font-extrabold text-[#0B3022] group-hover:text-[#9A721E]">
                  Read <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
