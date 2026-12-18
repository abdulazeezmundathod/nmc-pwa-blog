import { useEffect, useRef, useState } from "react";
import { sortPostsOldestFirst } from "../lib/postMapper";
import type { BlogCategory, BlogPost, PostConflict } from "../types/blog";

interface HomeViewProps {
  posts: BlogPost[];
  isOnline: boolean;
  pendingSyncCount: number;
  isSyncingQueue: boolean;
  conflict: PostConflict | null;
  syncError: string | null;
  onResolveConflict: (choice: "cloud" | "local") => Promise<void> | void;
  onFlushQueue: () => Promise<void> | void;
  onRetryLoad: () => Promise<void> | void;
  onToggleFavorite: (postId: string) => void;
  onEditPost: (post: BlogPost) => void;
  onDeletePost: (postId: string) => Promise<void> | void;
  onOpenCreatePost: () => void;
}

const CATEGORIES: ("All" | BlogCategory)[] = [
  "All",
  "Tech",
  "PWA",
  "Notes",
  "Life",
];

export function HomeView({
  posts,
  isOnline,
  pendingSyncCount,
  isSyncingQueue,
  conflict,
  syncError,
  onResolveConflict,
  onFlushQueue,
  onRetryLoad,
  onToggleFavorite,
  onEditPost,
  onDeletePost,
  onOpenCreatePost,
}: HomeViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<
    "All" | BlogCategory
  >("All");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [expandedPostIds, setExpandedPostIds] = useState<string[]>([]);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const totalFavoriteCount = posts.filter((post) => post.isFavorite).length;
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const orderedPosts = sortPostsOldestFirst(posts);

  // Count favorites matching the active category and search query before applying onlyFavorites
  const matchingFavoriteCount = orderedPosts.filter((post) => {
    const matchesCategory =
      selectedCategory === "All" || post.category === selectedCategory;
    const matchesSearch =
      !normalizedQuery ||
      post.title.toLowerCase().includes(normalizedQuery) ||
      post.excerpt.toLowerCase().includes(normalizedQuery) ||
      post.content.toLowerCase().includes(normalizedQuery);

    return matchesCategory && matchesSearch && post.isFavorite;
  }).length;

  const filteredPosts = orderedPosts.filter((post) => {
    const matchesCategory =
      selectedCategory === "All" || post.category === selectedCategory;
    const matchesFavorite = !onlyFavorites || post.isFavorite;
    const matchesSearch =
      !normalizedQuery ||
      post.title.toLowerCase().includes(normalizedQuery) ||
      post.excerpt.toLowerCase().includes(normalizedQuery) ||
      post.content.toLowerCase().includes(normalizedQuery);

    return matchesCategory && matchesFavorite && matchesSearch;
  });

  const hasSubFilter = selectedCategory !== "All" || normalizedQuery.length > 0;
  const hasActiveFilter = hasSubFilter || onlyFavorites;
  const activeFavoritesLabel = hasSubFilter
    ? `★ Favorites (${matchingFavoriteCount} / ${totalFavoriteCount})`
    : `★ Favorites (${totalFavoriteCount})`;

  const handleClearFilters = () => {
    setSelectedCategory("All");
    setOnlyFavorites(false);
    setSearchQuery("");
  };

  useEffect(() => {
    const scrollToLatestBottom = () => {
      const targetHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight,
      );
      window.scrollTo({
        top: targetHeight,
        behavior: "instant" as ScrollBehavior,
      });
    };

    const rafId = requestAnimationFrame(scrollToLatestBottom);
    const timeoutId = window.setTimeout(scrollToLatestBottom, 60);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
    };
  }, [filteredPosts.length, selectedCategory, onlyFavorites, searchQuery]);

  useEffect(() => {
    if (isMobileSearchOpen) {
      searchInputRef.current?.focus();
    }
  }, [isMobileSearchOpen]);

  const toggleExpandPost = (postId: string) => {
    setExpandedPostIds((prev) =>
      prev.includes(postId)
        ? prev.filter((id) => id !== postId)
        : [...prev, postId],
    );
  };

  const handleDeleteClick = async (post: BlogPost) => {
    const confirmed = window.confirm(
      `"${post.title}" എന്ന പോസ്റ്റ് എന്നെന്നേക്കുമായി ഡിലീറ്റ് ചെയ്യണോ?`,
    );
    if (!confirmed) return;

    setDeletingPostId(post.id);
    try {
      await onDeletePost(post.id);
    } finally {
      setDeletingPostId(null);
    }
  };

  const showSyncBar = !isOnline || pendingSyncCount > 0;

  return (
    <section className="mx-auto max-w-3xl px-4 pb-6 pt-3">
      {/* Keep offline, conflict, error, and filter bars inside one sticky stack to prevent overlap */}
      <div className="sticky top-[64px] z-20 max-h-[55vh] space-y-2.5 overflow-y-auto sm:top-[72px]">
        {conflict && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50/95 p-3.5 text-xs text-amber-950 shadow-sm backdrop-blur">
            <p className="font-bold">
              Sync Conflict കണ്ടെത്തി: &ldquo;{conflict.cloudPost.title}&rdquo;
            </p>
            <p className="mt-1 text-amber-800">
              നിങ്ങൾ മാറ്റം വരുത്തിയതിനിടയിൽ ക്ലൗഡിലും ഈ പോസ്റ്റ് അപ്‌ഡേറ്റ് ആയിട്ടുണ്ട് (Cloud
              അപ്‌ഡേറ്റ്: {conflict.cloudPost.updatedAt}). ഏത് പതിപ്പാണ്
              നിലനിർത്തേണ്ടതെന്ന് തിരഞ്ഞെടുക്കുക:
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onResolveConflict("cloud")}
                className="rounded-xl bg-amber-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-800"
              >
                Cloud പതിപ്പ് നിലനിർത്തുക
              </button>
              <button
                type="button"
                onClick={() => void onResolveConflict("local")}
                className="rounded-xl border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-100"
              >
                എന്റെ മാറ്റം Force Apply ചെയ്യുക
              </button>
            </div>
          </div>
        )}

        {showSyncBar && (
          <div
            className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium shadow-sm backdrop-blur ${
              !isOnline
                ? "border-amber-300 bg-amber-50/95 text-amber-900"
                : "border-blue-300 bg-blue-50/95 text-blue-900"
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                  !isOnline ? "bg-amber-500" : "bg-blue-600"
                }`}
              />
              <span>
                {!isOnline
                  ? `ഓഫ്‌ലൈൻ മോഡ്: മാറ്റങ്ങൾ ലോക്കലിൽ സേവ് ആകുന്നു${
                      pendingSyncCount > 0 ? ` (${pendingSyncCount} ക്യൂവിൽ)` : ""
                    }.`
                  : isSyncingQueue
                    ? "ക്ലൗഡിലേക്ക് മാറ്റങ്ങൾ സിങ്ക് ചെയ്യുന്നു..."
                    : `${pendingSyncCount} മാറ്റങ്ങൾ ക്ലൗഡിലേക്ക് സിങ്ക് ചെയ്യാൻ ബാക്കിയുണ്ട്.`}
              </span>
            </div>
            {isOnline && pendingSyncCount > 0 && !isSyncingQueue && (
              <button
                type="button"
                onClick={() => void onFlushQueue()}
                className="shrink-0 rounded-lg bg-blue-100 px-2.5 py-1 font-semibold hover:bg-blue-200"
              >
                ഇപ്പോൾ സിങ്ക് ചെയ്യുക
              </button>
            )}
          </div>
        )}

        {syncError && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/95 px-3.5 py-2 text-xs font-medium text-red-700 shadow-sm backdrop-blur">
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => void onRetryLoad()}
              className="shrink-0 rounded-lg bg-red-100 px-2.5 py-1 font-semibold hover:bg-red-200"
            >
              വീണ്ടും ശ്രമിക്കുക
            </button>
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-sm backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="flex min-w-0 items-center justify-between gap-2 sm:flex-1">
            <div
              role="group"
              aria-label="വിഭാഗങ്ങളും ഫേവറേറ്റുകളും"
              className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5"
            >
              {CATEGORIES.map((category) => {
                const isActive = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setSelectedCategory(category)}
                    className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
                      isActive
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {category}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setOnlyFavorites((prev) => !prev)}
                aria-pressed={onlyFavorites}
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
                  onlyFavorites
                    ? "bg-amber-500 text-white shadow-sm"
                    : "bg-amber-50 text-amber-800 hover:bg-amber-100"
                }`}
              >
                <span>{onlyFavorites ? "★" : "☆"}</span>
                <span>Favorites ({totalFavoriteCount})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (isMobileSearchOpen) {
                  setSearchQuery("");
                  setIsMobileSearchOpen(false);
                } else {
                  setIsMobileSearchOpen(true);
                }
              }}
              aria-expanded={isMobileSearchOpen}
              aria-label={
                isMobileSearchOpen ? "തിരച്ചിൽ അടയ്ക്കുക" : "പോസ്റ്റുകൾ തിരയുക"
              }
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 sm:hidden"
            >
              <span>🔍</span>
              <span>{isMobileSearchOpen ? "അടയ്ക്കുക" : "തിരയുക"}</span>
            </button>
          </div>

          <div
            className={`relative shrink-0 sm:block sm:w-64 ${
              isMobileSearchOpen ? "block" : "hidden"
            }`}
          >
            <label htmlFor="blog-search" className="sr-only">
              പോസ്റ്റുകൾ തിരയുക
            </label>
            <input
              ref={searchInputRef}
              id="blog-search"
              name="blogSearch"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="തലക്കെട്ടോ ഉള്ളടക്കമോ തിരയുക..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {hasActiveFilter && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/95 px-3.5 py-2 text-xs text-slate-700 shadow-sm backdrop-blur">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-slate-500">
                ആക്ടീവ് ഫിൽട്ടറുകൾ:
              </span>
              {selectedCategory !== "All" && (
                <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-medium text-slate-800">
                  വിഭാഗം: {selectedCategory}
                </span>
              )}
              {onlyFavorites && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-medium text-amber-900">
                  {activeFavoritesLabel}
                </span>
              )}
              {normalizedQuery && (
                <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-medium text-blue-900">
                  തിരച്ചിൽ: &ldquo;{searchQuery.trim()}&rdquo;
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleClearFilters}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              ഫിൽട്ടർ ക്ലിയർ ചെയ്യുക
            </button>
          </div>
        )}
      </div>

      {filteredPosts.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-600">
            {onlyFavorites && hasSubFilter
              ? "നിലവിൽ തിരഞ്ഞെടുത്ത ഫിൽട്ടറുകളിൽ ഫേവറേറ്റ് ചെയ്ത പോസ്റ്റുകളൊന്നുമില്ല."
              : onlyFavorites
                ? "നിലവിൽ ഫേവറേറ്റ് ചെയ്ത പോസ്റ്റുകളൊന്നുമില്ല."
                : "നിലവിലെ തിരച്ചിലിലോ വിഭാഗത്തിലോ പോസ്റ്റുകളൊന്നുമില്ല."}
          </p>
          {hasActiveFilter ? (
            <button
              type="button"
              onClick={handleClearFilters}
              className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              ഫിൽട്ടർ ക്ലിയർ ചെയ്യുക
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenCreatePost}
              className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              ആദ്യ പോസ്റ്റ് എഴുതുക
            </button>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {filteredPosts.map((post) => {
            const isExpanded = expandedPostIds.includes(post.id);
            const isDeleting = deletingPostId === post.id;

            return (
              <article
                key={post.id}
                className={`rounded-2xl border bg-white p-5 shadow-sm transition ${
                  isExpanded
                    ? "border-blue-300 shadow-md"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                      {post.category}
                    </span>
                    <span>{post.createdAt}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(post.id)}
                      aria-pressed={post.isFavorite}
                      aria-label={
                        post.isFavorite
                          ? "ഫേവറേറ്റിൽ നിന്ന് ഒഴിവാക്കുക"
                          : "ഫേവറേറ്റിൽ ചേർക്കുക"
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        post.isFavorite
                          ? "bg-amber-50 text-amber-600 hover:bg-amber-100"
                          : "text-slate-400 hover:bg-slate-100 hover:text-amber-500"
                      }`}
                    >
                      <span className="text-sm leading-none">
                        {post.isFavorite ? "★" : "☆"}
                      </span>
                      <span className="hidden sm:inline">
                        {post.isFavorite ? "Saved" : "Star"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditPost(post)}
                      aria-label="പോസ്റ്റ് എഡിറ്റ് ചെയ്യുക"
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-blue-600"
                    >
                      <span>✏️</span>
                      <span className="hidden sm:inline">Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDeleteClick(post)}
                      disabled={isDeleting}
                      aria-label="പോസ്റ്റ് ഡിലീറ്റ് ചെയ്യുക"
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                    >
                      <span>🗑️</span>
                      <span className="hidden sm:inline">
                        {isDeleting ? "..." : "Delete"}
                      </span>
                    </button>
                  </div>
                </div>

                <h2 className="mt-3 text-lg font-bold text-slate-900 sm:text-xl">
                  {post.title}
                </h2>

                {isExpanded ? (
                  <p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-700 sm:text-base">
                    {post.content}
                  </p>
                ) : (
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {post.excerpt}
                  </p>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-500">
                    എഴുതിയത്: {post.author}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleExpandPost(post.id)}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                  >
                    {isExpanded ? "വായന അടയ്ക്കുക" : "പൂർണ്ണമായി വായിക്കുക →"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
