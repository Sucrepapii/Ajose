"use client";

import { useState } from "react";
import { 
  HeartHandshake, 
  Sparkles, 
  Star, 
  MessageSquare, 
  CheckCircle2, 
  Trash2, 
  Plus, 
  Edit3, 
  Eye, 
  EyeOff, 
  Search,
  Filter,
  Check,
  X,
  Loader2,
  ExternalLink,
  MessageCircle,
  Lightbulb,
  Bug,
  Briefcase,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { HoldToConfirmButton } from "@/components/ui/HoldToConfirmButton";
export interface FeedbackItem {
  id: string;
  name?: string;
  email?: string;
  category: string;
  message: string;
  rating?: number;
  sourceUrl?: string;
  isFeaturedInCommunity?: boolean;
  featuredQuote?: string;
  featuredAuthor?: string;
  featuredRole?: string;
  countryCode?: string;
  location?: string;
  createdAt: string;
}

import Link from "next/link";
import { CountryFlag } from "@/components/CountryFlag";

const PRESET_COUNTRIES = [
  { code: "NG", name: "Nigeria", label: "Nigeria", defaultLocation: "Lagos, Nigeria" },
  { code: "GB", name: "United Kingdom", label: "UK", defaultLocation: "London, UK" },
  { code: "US", name: "United States", label: "USA", defaultLocation: "Atlanta, USA" },
  { code: "CA", name: "Canada", label: "Canada", defaultLocation: "Toronto, Canada" },
  { code: "GH", name: "Ghana", label: "Ghana", defaultLocation: "Accra, Ghana" },
  { code: "KE", name: "Kenya", label: "Kenya", defaultLocation: "Nairobi, Kenya" },
  { code: "ZA", name: "South Africa", label: "South Africa", defaultLocation: "Johannesburg, South Africa" },
  { code: "JM", name: "Jamaica", label: "Jamaica", defaultLocation: "Kingston, Jamaica" },
  { code: "CM", name: "Cameroon", label: "Cameroon", defaultLocation: "Douala, Cameroon" },
  { code: "TT", name: "Trinidad & Tobago", label: "Trinidad", defaultLocation: "Port of Spain, Trinidad" },
];

export function AdminFeedbackManager({
  initialFeedback = [],
}: {
  initialFeedback: FeedbackItem[];
}) {
  const [feedbackList, setFeedbackList] = useState<FeedbackItem[]>(initialFeedback);
  const [activeTab, setActiveTab] = useState<"all" | "featured" | "ideas" | "general" | "bugs">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<FeedbackItem | null>(null);

  // Modal State for Feature/Edit in "Loved by Communities"
  const [modalItem, setModalItem] = useState<FeedbackItem | null>(null);
  const [editQuote, setEditQuote] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editRole, setEditRole] = useState("Group Admin");
  const [editCountryCode, setEditCountryCode] = useState("NG");
  const [editLocation, setEditLocation] = useState("Lagos, Nigeria");
  const [isSaving, setIsSaving] = useState(false);

  // Modal for Manual New Testimonial creation
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("Group Admin");
  const [newQuote, setNewQuote] = useState("");
  const [newRating, setNewRating] = useState(5);
  const [newCountryCode, setNewCountryCode] = useState("NG");
  const [newLocation, setNewLocation] = useState("Lagos, Nigeria");
  const [isCreating, setIsCreating] = useState(false);

  // Metrics
  const totalCount = feedbackList.length;
  const featuredCount = feedbackList.filter(f => f.isFeaturedInCommunity).length;
  const avgRating = totalCount > 0 
    ? (feedbackList.reduce((acc, f) => acc + (f.rating || 5), 0) / totalCount).toFixed(1) 
    : "5.0";
  const ideasCount = feedbackList.filter(f => f.category?.includes("Idea") || f.category?.includes("Feature")).length;

  // Filter logic
  const filteredItems = feedbackList.filter((item) => {
    // Tab filter
    if (activeTab === "featured" && !item.isFeaturedInCommunity) return false;
    if (activeTab === "ideas" && !item.category?.includes("Idea") && !item.category?.includes("Feature")) return false;
    if (activeTab === "general" && !item.category?.includes("General")) return false;
    if (activeTab === "bugs" && !item.category?.includes("Issue") && !item.category?.includes("Bug")) return false;

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = (item.name || "").toLowerCase().includes(q);
      const matchMsg = (item.message || "").toLowerCase().includes(q);
      const matchQuote = (item.featuredQuote || "").toLowerCase().includes(q);
      const matchAuthor = (item.featuredAuthor || "").toLowerCase().includes(q);
      if (!matchName && !matchMsg && !matchQuote && !matchAuthor) return false;
    }

    return true;
  });

  // Open modal to configure feature in community
  const handleOpenFeatureModal = (item: FeedbackItem) => {
    setModalItem(item);
    setEditQuote(item.featuredQuote || item.message || "");
    setEditAuthor(item.featuredAuthor || item.name || "");
    setEditRole(item.featuredRole || "Group Admin");
    setEditCountryCode(item.countryCode || "NG");
    setEditLocation(item.location || "Nigeria");
  };

  // Submit Feature or Edit to API
  const handleSaveFeature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalItem) return;

    setIsSaving(true);
    try {
      const selectedCountryObj = PRESET_COUNTRIES.find((c) => c.code === editCountryCode);
      const res = await fetch("/api/feedback", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: modalItem.id,
          isFeaturedInCommunity: true,
          featuredQuote: editQuote.trim(),
          featuredAuthor: editAuthor.trim(),
          featuredRole: editRole.trim(),
          countryCode: editCountryCode,
          country: selectedCountryObj?.name || "Nigeria",
          location: editLocation.trim() || "Nigeria",
        }),
      });

      const data = await res.json();
      if (res.ok && data.item) {
        setFeedbackList((prev) =>
          prev.map((f) => (f.id === modalItem.id ? data.item : f))
        );
        toast.success(`Published to 'Loved by Communities'!`);
        setModalItem(null);
      } else {
        throw new Error(data.error || "Failed to update community status");
      }
    } catch (err: any) {
      toast.error(err.message || "An error occurred");
    } finally {
      setIsSaving(false);
    }
  };

  // One-click unfeature
  const handleUnfeature = async (item: FeedbackItem) => {
    setLoadingId(item.id);
    try {
      const res = await fetch("/api/feedback", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          isFeaturedInCommunity: false,
        }),
      });

      const data = await res.json();
      if (res.ok && data.item) {
        setFeedbackList((prev) =>
          prev.map((f) => (f.id === item.id ? data.item : f))
        );
        toast.success(`Removed from 'Loved by Communities'.`);
      } else {
        throw new Error(data.error || "Failed to unfeature");
      }
    } catch (err: any) {
      toast.error(err.message || "An error occurred");
    } finally {
      setLoadingId(null);
    }
  };

  // Delete Feedback item (invoked via Hold-to-Confirm modal)
  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const id = pendingDelete.id;

    setLoadingId(id);
    try {
      const res = await fetch(`/api/feedback?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setFeedbackList((prev) => prev.filter((f) => f.id !== id));
        setPendingDelete(null);
        toast.success("Feedback deleted.");
      } else {
        throw new Error("Failed to delete");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to delete");
    } finally {
      setLoadingId(null);
    }
  };

  // Create Manual Testimonial directly
  const handleCreateManualTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuote.trim() || !newName.trim()) {
      toast.error("Please fill in the name and testimonial quote.");
      return;
    }

    setIsCreating(true);
    try {
      const selectedCountryObj = PRESET_COUNTRIES.find((c) => c.code === newCountryCode);
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          category: "General Feedback",
          message: newQuote.trim(),
          rating: newRating,
          location: newLocation.trim() || "Nigeria",
          countryCode: newCountryCode,
          country: selectedCountryObj?.name || "Nigeria",
          url: "Admin Desk",
        }),
      });

      const data = await res.json();
      if (res.ok && data.feedback) {
        // Immediately feature it
        const patchRes = await fetch("/api/feedback", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: data.feedback.id,
            isFeaturedInCommunity: true,
            featuredQuote: newQuote.trim(),
            featuredAuthor: newName.trim(),
            featuredRole: newRole.trim(),
            countryCode: newCountryCode,
            country: selectedCountryObj?.name || "Nigeria",
            location: newLocation.trim() || "Nigeria",
          }),
        });
        const patchData = await patchRes.json();

        setFeedbackList((prev) => [patchData.item || data.feedback, ...prev]);
        toast.success("New testimonial added directly to 'Loved by Communities'!");
        setIsCreateOpen(false);
        setNewName("");
        setNewQuote("");
      } else {
        throw new Error(data.error || "Failed to create feedback");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to create testimonial");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="w-full space-y-8 animate-in fade-in duration-300">
      
      {/* Top Banner & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#0B3022]/10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono font-bold text-[#D4A843] uppercase tracking-widest">
              Community Governance
            </span>
            <span className="text-[#0B3022]/30">•</span>
            <span className="text-xs text-[#0B3022]/60">Marketing Integration Desk</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-serif text-[#0B3022] tracking-tight">
            Feedback &amp; "Loved by Communities"
          </h1>
          <p className="text-xs sm:text-sm text-[#0B3022]/70 mt-1">
            Review live contributor feedback submitted from the website footer. Curate and publish real quotes to the homepage.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/#testimonials"
            target="_blank"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F3EEE3] text-[#0B3022] border border-[#0B3022]/15 text-xs font-semibold transition-colors shadow-xs"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#D4A843]" />
            <span>View Live Landing Page</span>
          </Link>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D4A843] hover:bg-[#dfba59] text-[#0B3022] text-xs font-bold shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Testimonial</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white border border-[#0B3022]/10 rounded-2xl p-6 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/70 mb-2">
            <span className="text-xs sm:text-sm font-mono font-bold uppercase tracking-wider">Total Feedbacks</span>
            <MessageSquare className="h-5 w-5 text-[#0B3022]" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-[#0B3022]">{totalCount}</div>
          <p className="text-xs text-[#0B3022]/65 mt-1.5">From web footer &amp; in-app</p>
        </div>

        <div className="bg-[#0B3022] border border-[#D4A843]/30 rounded-2xl p-6 shadow-xs relative overflow-hidden text-[#F3EEE3]">
          <div className="absolute top-0 right-0 w-24 h-24 bg-[#D4A843]/15 rounded-full blur-xl pointer-events-none" />
          <div className="flex items-center justify-between text-[#F3EEE3]/80 mb-2">
            <span className="text-xs sm:text-sm font-mono font-bold uppercase tracking-wider text-[#D4A843]">Live in Community</span>
            <Sparkles className="h-5 w-5 text-[#D4A843]" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-[#D4A843]">{featuredCount}</div>
          <p className="text-xs text-[#F3EEE3]/80 mt-1.5">Published on homepage</p>
        </div>

        <div className="bg-white border border-[#0B3022]/10 rounded-2xl p-6 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/70 mb-2">
            <span className="text-xs sm:text-sm font-mono font-bold uppercase tracking-wider">Average Rating</span>
            <Star className="h-5 w-5 text-[#D4A843] fill-[#D4A843]" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-[#0B3022]">{avgRating} <span className="text-sm font-normal text-[#0B3022]/60">/ 5.0</span></div>
          <p className="text-xs text-[#0B3022]/65 mt-1.5">Contributor satisfaction</p>
        </div>

        <div className="bg-white border border-[#0B3022]/10 rounded-2xl p-6 shadow-xs">
          <div className="flex items-center justify-between text-[#0B3022]/70 mb-2">
            <span className="text-xs sm:text-sm font-mono font-bold uppercase tracking-wider">Feature Requests</span>
            <Lightbulb className="h-5 w-5 text-blue-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-blue-600">{ideasCount}</div>
          <p className="text-xs text-[#0B3022]/65 mt-1.5">Product roadmap ideas</p>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2.5">
          {[
            { id: "all", label: `All (${totalCount})` },
            { id: "featured", label: `⭐ Loved by Communities (${featuredCount})` },
            { id: "ideas", label: `💡 Ideas (${ideasCount})` },
            { id: "general", label: `💬 General` },
            { id: "bugs", label: `🐛 Issues` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                activeTab === tab.id
                  ? "bg-[#0B3022] text-[#F3EEE3] shadow-xs"
                  : "bg-white text-[#0B3022]/70 hover:text-[#0B3022] hover:bg-[#F3EEE3] border border-[#0B3022]/10"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:flex-1 sm:max-w-md">
          <Search className="w-4 h-4 text-[#0B3022]/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search feedback or author..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#0B3022]/15 rounded-xl text-sm font-medium text-[#0B3022] placeholder-[#0B3022]/40 focus:outline-none focus:border-[#D4A843] transition-all shadow-xs"
          />
        </div>
      </div>

      {/* Feedback Feed List */}
      <div className="space-y-4">
        {filteredItems.length === 0 ? (
          <div className="bg-white border border-[#0B3022]/10 rounded-2xl p-12 text-center text-[#0B3022]/50 shadow-xs">
            <MessageSquare className="w-10 h-10 mx-auto mb-3 opacity-30 text-[#0B3022]" />
            <h4 className="text-base font-bold text-[#0B3022] mb-1">No feedback found</h4>
            <p className="text-xs max-w-sm mx-auto text-[#0B3022]/60">
              No feedback matching your selected filter. Submissions from the footer form will stream in here automatically.
            </p>
          </div>
        ) : (
          filteredItems.map((item) => {
            const isFeatured = item.isFeaturedInCommunity;
            const isLoading = loadingId === item.id;

            return (
              <div
                key={item.id}
                className={`bg-white rounded-2xl p-6 border transition-all duration-200 shadow-xs ${
                  isFeatured
                    ? "border-2 border-[#D4A843] bg-gradient-to-r from-[#F3EEE3]/30 via-white to-[#F3EEE3]/30"
                    : "border-[#0B3022]/10 hover:border-[#0B3022]/20"
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#0B3022]/10 border border-[#0B3022]/20 flex items-center justify-center text-sm font-bold text-[#0B3022] shrink-0">
                      {item.name ? item.name[0].toUpperCase() : "U"}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <h4 className="font-bold text-[#0B3022] text-sm">{item.name || "Anonymous"}</h4>
                        {item.email && (
                          <span className="text-xs text-[#0B3022]/60">({item.email})</span>
                        )}
                        <span className="text-[11px] font-mono text-[#0B3022]/50">
                          &bull; {new Date(item.createdAt).toLocaleDateString()}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-[#F3EEE3] text-[#0B3022]/80 font-medium border border-[#0B3022]/10">
                          {item.category}
                        </span>
                        {(item.location || item.countryCode) && (
                          <span className="inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded-full bg-[#F3EEE3] text-[#0B3022]/80 font-medium border border-[#0B3022]/10">
                            <CountryFlag code={item.countryCode || "NG"} size="xs" />
                            <span>{item.location || "Nigeria"}</span>
                          </span>
                        )}
                      </div>
                      
                      {/* Star Rating Display */}
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-3.5 h-3.5 ${
                              star <= (item.rating || 5)
                                ? "fill-[#D4A843] text-[#D4A843]"
                                : "text-zinc-300 fill-transparent"
                            }`}
                          />
                        ))}
                        <span className="text-xs font-semibold text-[#0B3022]/60 ml-1.5">
                          {item.rating || 5}/5
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Status Badge */}
                  <div className="flex items-center gap-2 self-start">
                    {isFeatured ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4A843]/15 border border-[#D4A843]/40 text-[#0B3022] text-xs font-bold">
                        <Sparkles className="w-3.5 h-3.5 text-[#D4A843]" />
                        <span>Live in "Loved by Communities"</span>
                      </span>
                    ) : (
                      <span className="text-xs text-[#0B3022]/50 font-medium px-2.5 py-1 rounded-full bg-[#F3EEE3] border border-[#0B3022]/10">
                        Not Featured
                      </span>
                    )}
                  </div>
                </div>

                {/* Original Feedback Message */}
                <div className="bg-[#F3EEE3]/40 border border-[#0B3022]/10 rounded-xl p-4 mb-4 text-xs sm:text-sm text-[#0B3022] leading-relaxed">
                  "{item.message}"
                </div>

                {/* Live Preview if Featured */}
                {isFeatured && (
                  <div className="mb-4 bg-[#0B3022] border border-[#D4A843]/30 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[#F3EEE3]">
                    <div>
                      <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#D4A843] mb-1">
                        Landing Page Display Preview:
                      </div>
                      <p className="text-xs text-[#F3EEE3]/90 italic mb-1.5">
                        "{item.featuredQuote || item.message}"
                      </p>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-white">&mdash; {item.featuredAuthor || item.name}</span>
                        <span className="text-[#F3EEE3]/40">•</span>
                        <span className="text-[#D4A843] font-medium">{item.featuredRole || "Group Admin"}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => handleOpenFeatureModal(item)}
                      className="px-3 py-1.5 text-xs bg-white/10 hover:bg-white/20 text-[#F3EEE3] rounded-lg border border-white/10 transition-colors shrink-0 cursor-pointer"
                    >
                      Customize Quote &amp; Role
                    </button>
                  </div>
                )}

                {/* Card Action Controls */}
                <div className="flex items-center justify-between pt-2 border-t border-[#0B3022]/10 text-xs">
                  <span className="text-[#0B3022]/50 text-[11px]">
                    Source: {item.sourceUrl || "Footer Widget"}
                  </span>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setPendingDelete(item)}
                      disabled={isLoading}
                      className="text-[#0B3022]/40 hover:text-red-600 transition-colors p-1.5 rounded-lg hover:bg-red-500/10 cursor-pointer"
                      title="Delete Feedback"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    {isFeatured ? (
                      <button
                        onClick={() => handleUnfeature(item)}
                        disabled={isLoading}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3EEE3] hover:bg-[#F3EEE3]/80 text-[#0B3022] font-semibold transition-all cursor-pointer border border-[#0B3022]/15"
                      >
                        {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>Remove from Homepage</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => handleOpenFeatureModal(item)}
                        disabled={isLoading}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#D4A843] hover:bg-[#dfba59] text-[#0B3022] font-bold shadow-xs transition-all cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Add to "Loved by Communities"</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal: Configure / Publish to "Loved by Communities" */}
      {modalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#0B3022] border border-[#D4A843]/30 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl p-6 sm:p-8 relative text-[#F3EEE3]">
            <button
              onClick={() => setModalItem(null)}
              className="absolute top-5 right-5 text-[#F3EEE3]/60 hover:text-white p-2 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-[#D4A843]/15 border border-[#D4A843]/30 flex items-center justify-center text-[#D4A843]">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Publish Testimonial</h3>
                <p className="text-xs text-[#F3EEE3]/70">Featured on the "Loved by Communities" homepage section</p>
              </div>
            </div>

            <form onSubmit={handleSaveFeature} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#F3EEE3]/80 mb-1.5">
                  Display Quote (Polished for Landing Page)
                </label>
                <textarea
                  rows={3}
                  value={editQuote}
                  onChange={(e) => setEditQuote(e.target.value)}
                  required
                  className="w-full p-3 bg-white/10 border border-white/20 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4A843] transition-all resize-none"
                  placeholder="The concise quote displayed to site visitors..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#F3EEE3]/80 mb-1.5">
                    Author Display Name
                  </label>
                  <input
                    type="text"
                    value={editAuthor}
                    onChange={(e) => setEditAuthor(e.target.value)}
                    required
                    placeholder="e.g., Bisi A. or Babatunde"
                    className="w-full p-2.5 bg-white/10 border border-white/20 rounded-xl text-xs text-white focus:outline-none focus:border-[#D4A843] transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#F3EEE3]/80 mb-1.5">
                    Member Role / Title
                  </label>
                  <input
                    type="text"
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value)}
                    required
                    placeholder="e.g., Group Admin, Alumni President"
                    className="w-full p-2.5 bg-white/10 border border-white/20 rounded-xl text-xs text-white focus:outline-none focus:border-[#D4A843] transition-all"
                  />
                </div>
              </div>

              {/* Country Selection Pills (1-Click) */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#F3EEE3]/80 mb-1.5 flex items-center justify-between">
                  <span>Country Flag (1-Click Preset)</span>
                  <span className="text-[11px] text-[#D4A843] font-normal">
                    Selected: {PRESET_COUNTRIES.find((c) => c.code === editCountryCode)?.name}
                  </span>
                </label>
                <div className="flex flex-wrap gap-1.5 p-2 bg-white/5 border border-white/10 rounded-xl">
                  {PRESET_COUNTRIES.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setEditCountryCode(c.code);
                        setEditLocation(c.defaultLocation || c.name);
                      }}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        editCountryCode === c.code
                          ? "bg-[#D4A843] text-[#0B3022] font-bold shadow-xs scale-105"
                          : "bg-white/10 text-[#F3EEE3] hover:text-white hover:bg-white/20"
                      }`}
                    >
                      <CountryFlag code={c.code} size="xs" />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* City / Location Input */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#F3EEE3]/80 mb-1.5">
                  City / Location Tag
                </label>
                <input
                  type="text"
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  required
                  placeholder="e.g., Lagos, Nigeria • London, UK • Atlanta, USA"
                  className="w-full p-2.5 bg-white/10 border border-white/20 rounded-xl text-xs text-white focus:outline-none focus:border-[#D4A843] transition-all"
                />
              </div>

              {/* Live Preview Card */}
              <div className="bg-[#F3EEE3] p-4 rounded-xl border border-[#0B3022]/15 mt-2 text-[#0B3022]">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star key={star} className="w-3.5 h-3.5 fill-[#D4A843] text-[#D4A843]" />
                    ))}
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#0B3022]/10 border border-[#0B3022]/15 text-[11px] font-semibold text-[#0B3022]">
                    <CountryFlag code={editCountryCode} size="xs" />
                    <span>{editLocation || "Nigeria"}</span>
                  </div>
                </div>
                <p className="text-xs italic text-[#0B3022]/90 mb-2">
                  "{editQuote || "Your testimonial quote will appear here..."}"
                </p>
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-[#0B3022] flex items-center justify-center text-[10px] font-bold text-white">
                    {editAuthor ? editAuthor[0].toUpperCase() : "A"}
                  </div>
                  <div>
                    <span className="font-bold text-xs text-[#0B3022]">{editAuthor || "Author"}</span>
                    <span className="text-[11px] text-[#0B3022]/60 ml-1.5">({editRole || "Role"})</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setModalItem(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#F3EEE3]/70 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D4A843] hover:bg-[#dfba59] text-[#0B3022] text-xs font-bold shadow-md cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Publishing...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Save &amp; Publish to Homepage</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Manual Testimonial */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#0B3022] border border-[#D4A843]/30 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl p-6 sm:p-8 relative text-[#F3EEE3]">
            <button
              onClick={() => setIsCreateOpen(false)}
              className="absolute top-5 right-5 text-[#F3EEE3]/60 hover:text-white p-2 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-[#D4A843]/15 border border-[#D4A843]/30 flex items-center justify-center text-[#D4A843]">
                <Plus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Add New Community Testimonial</h3>
                <p className="text-xs text-[#F3EEE3]/70">Directly add a quote from a verified circle member</p>
              </div>
            </div>

            <form onSubmit={handleCreateManualTestimonial} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#F3EEE3]/80 mb-1.5">
                  Testimonial Quote
                </label>
                <textarea
                  rows={3}
                  value={newQuote}
                  onChange={(e) => setNewQuote(e.target.value)}
                  required
                  placeholder="e.g., The direct debit automation took away all the drama from our monthly office circle..."
                  className="w-full p-3 bg-white/10 border border-white/20 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4A843] transition-all resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#F3EEE3]/80 mb-1.5">
                    Member Name
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    required
                    placeholder="e.g., Bisi Adeleke"
                    className="w-full p-2.5 bg-white/10 border border-white/20 rounded-xl text-xs text-white focus:outline-none focus:border-[#D4A843] transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#F3EEE3]/80 mb-1.5">
                    Role / Title
                  </label>
                  <input
                    type="text"
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    required
                    placeholder="e.g., Group Admin, Contributor"
                    className="w-full p-2.5 bg-white/10 border border-white/20 rounded-xl text-xs text-white focus:outline-none focus:border-[#D4A843] transition-all"
                  />
                </div>
              </div>

              {/* Country Selection Pills (1-Click) */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#F3EEE3]/80 mb-1.5 flex items-center justify-between">
                  <span>Country Flag (1-Click Preset)</span>
                  <span className="text-[11px] text-[#D4A843] font-normal">
                    Selected: {PRESET_COUNTRIES.find((c) => c.code === newCountryCode)?.name}
                  </span>
                </label>
                <div className="flex flex-wrap gap-1.5 p-2 bg-white/5 border border-white/10 rounded-xl">
                  {PRESET_COUNTRIES.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setNewCountryCode(c.code);
                        setNewLocation(c.defaultLocation || c.name);
                      }}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        newCountryCode === c.code
                          ? "bg-[#D4A843] text-[#0B3022] font-bold shadow-xs scale-105"
                          : "bg-white/10 text-[#F3EEE3] hover:text-white hover:bg-white/20"
                      }`}
                    >
                      <CountryFlag code={c.code} size="xs" />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* City / Location Input */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#F3EEE3]/80 mb-1.5">
                  City / Location Tag
                </label>
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  required
                  placeholder="e.g., Lagos, Nigeria • London, UK • Atlanta, USA"
                  className="w-full p-2.5 bg-white/10 border border-white/20 rounded-xl text-xs text-white focus:outline-none focus:border-[#D4A843] transition-all"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#F3EEE3]/70 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D4A843] hover:bg-[#dfba59] text-[#0B3022] text-xs font-bold shadow-md cursor-pointer"
                >
                  {isCreating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Add &amp; Publish</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hold-to-Confirm Delete Feedback Modal */}
      {pendingDelete && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border border-rose-200 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-6 bg-rose-50 border-b border-rose-200 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-rose-950">Delete Feedback Item?</h3>
                <p className="text-xs text-rose-800/80 mt-0.5">
                  This permanently removes the submission{pendingDelete.isFeaturedInCommunity ? " and takes it off the homepage" : ""}.
                </p>
              </div>
              <button
                type="button"
                disabled={loadingId === pendingDelete.id}
                onClick={() => setPendingDelete(null)}
                className="p-1.5 rounded-lg text-rose-900/50 hover:text-rose-900 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-[#FAF7F0] border border-[#0B3022]/10 space-y-1">
                <p className="text-xs font-bold text-[#0B3022]">
                  {pendingDelete.name || "Anonymous User"}
                </p>
                <p className="text-xs text-[#0B3022]/75 line-clamp-3">
                  &ldquo;{pendingDelete.message}&rdquo;
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={loadingId === pendingDelete.id}
                  onClick={() => setPendingDelete(null)}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-[#0B3022]/15 hover:bg-[#FAF7F0] text-xs font-bold text-[#0B3022] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <HoldToConfirmButton
                  label="Delete Feedback"
                  holdingLabel="Deleting..."
                  loadingLabel="Deleting..."
                  durationMs={1500}
                  variant="danger"
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  onConfirm={handleConfirmDelete}
                  loading={loadingId === pendingDelete.id}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
