import { useState } from "react";
import { BlogNavbar } from "./components/BlogNavbar";
import { HomeView } from "./components/HomeView";
import { PostEditorView } from "./components/PostEditorView";
import { useCloudBlogSync } from "./hooks/useCloudBlogSync";
import type { BlogPost, BlogView, NewBlogPostInput } from "./types/blog";

export function App() {
  const [activeView, setActiveView] = useState<BlogView>("home");
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);

  const {
    posts,
    isLoadingPosts,
    syncError,
    pendingSyncCount,
    isSyncingQueue,
    conflict,
    isOnline,
    loadPosts,
    flushSyncQueue,
    resolveConflict,
    toggleFavorite,
    createPost,
    updatePost,
    deletePost,
  } = useCloudBlogSync();

  const handleSelectView = (view: BlogView) => {
    if (view === "post") {
      setEditingPost(null);
    }
    setActiveView(view);
  };

  const handleStartEditPost = (post: BlogPost) => {
    setEditingPost(post);
    setActiveView("post");
  };

  const handleCreateAndReturn = async (input: NewBlogPostInput) => {
    await createPost(input);
    setEditingPost(null);
    setActiveView("home");
  };

  const handleUpdateAndReturn = async (
    postId: string,
    input: NewBlogPostInput,
  ) => {
    await updatePost(postId, input);
    setEditingPost(null);
    setActiveView("home");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <BlogNavbar
        activeView={activeView}
        postCount={posts.length}
        onSelectView={handleSelectView}
      />

      {/* Show sync error or conflict while editing a post so the user is not blind to sync state */}
      {activeView === "post" && (syncError || conflict) && (
        <div className="mx-auto mt-3 max-w-3xl space-y-2 px-4">
          {conflict && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 shadow-sm">
              <p className="font-bold">
                Sync Conflict കണ്ടെത്തി: &ldquo;{conflict.cloudPost.title}&rdquo;
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void resolveConflict("cloud")}
                  className="rounded-xl bg-amber-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-800"
                >
                  Cloud പതിപ്പ് നിലനിർത്തുക
                </button>
                <button
                  type="button"
                  onClick={() => void resolveConflict("local")}
                  className="rounded-xl border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-100"
                >
                  എന്റെ മാറ്റം Force Apply ചെയ്യുക
                </button>
              </div>
            </div>
          )}

          {syncError && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              <span>{syncError}</span>
              <button
                type="button"
                onClick={() => void loadPosts()}
                className="rounded-lg bg-red-100 px-2.5 py-1 font-semibold hover:bg-red-200"
              >
                വീണ്ടും ശ്രമിക്കുക
              </button>
            </div>
          )}
        </div>
      )}

      <main>
        {activeView === "home" ? (
          isLoadingPosts && posts.length === 0 ? (
            <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm font-medium text-slate-500">
              പോസ്റ്റുകൾ ലോഡ് ചെയ്യുന്നു...
            </div>
          ) : (
            <HomeView
              posts={posts}
              isOnline={isOnline}
              pendingSyncCount={pendingSyncCount}
              isSyncingQueue={isSyncingQueue}
              conflict={conflict}
              syncError={syncError}
              onResolveConflict={resolveConflict}
              onFlushQueue={() => flushSyncQueue(true)}
              onRetryLoad={loadPosts}
              onToggleFavorite={(postId) => void toggleFavorite(postId)}
              onEditPost={handleStartEditPost}
              onDeletePost={deletePost}
              onOpenCreatePost={() => handleSelectView("post")}
            />
          )
        ) : (
          <PostEditorView
            editingPost={editingPost}
            onCreatePost={handleCreateAndReturn}
            onUpdatePost={handleUpdateAndReturn}
            onCancel={() => {
              setEditingPost(null);
              setActiveView("home");
            }}
          />
        )}
      </main>
    </div>
  );
}

export default App;
