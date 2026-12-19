import { useEffect, useMemo, useState } from "react";
import { createSupabaseAuthAdapter } from "@nmc/nmc-auth";
import { AuthForms, AuthProvider, useAuth } from "@nmc/nmc-auth/ui";
import { BlogNavbar } from "./components/BlogNavbar";
import { HomeView } from "./components/HomeView";
import { PostEditorView } from "./components/PostEditorView";
import { ResetPasswordView } from "./components/ResetPasswordView";
import { useCloudBlogSync } from "./hooks/useCloudBlogSync";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import type { BlogPost, BlogView, NewBlogPostInput } from "./types/blog";

function hasRecoveryParamsInLocation(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  if (window.location.pathname === "/reset-password") {
    return true;
  }

  const hash = window.location.hash ?? "";
  const search = window.location.search ?? "";
  return (
    hash.includes("type=recovery") ||
    hash.includes("access_token=") ||
    search.includes("code=") ||
    search.includes("type=recovery")
  );
}

function BlogShell() {
  const { user, loading: isAuthLoading, signOut } = useAuth();
  const [activeView, setActiveView] = useState<BlogView>("home");
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() =>
    hasRecoveryParamsInLocation(),
  );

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

  useEffect(() => {
    const client = supabase;
    if (!client) {
      return;
    }

    const { data } = client.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setIsPasswordRecovery(true);
        setShowAuthModal(false);
        setAuthNotice(null);
      }
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, []);

  const requireAuth = (action: () => void) => {
    if (isAuthLoading) {
      return;
    }

    if (!user) {
      setAuthNotice("Sign in to create, edit, delete, or favorite posts.");
      setShowAuthModal(true);
      return;
    }

    setAuthNotice(null);
    action();
  };

  const handleSelectView = (view: BlogView) => {
    if (view === "post") {
      requireAuth(() => {
        setEditingPost(null);
        setIsPasswordRecovery(false);
        setActiveView("post");
      });
      return;
    }

    setIsPasswordRecovery(false);
    setActiveView(view);
  };

  const handleStartEditPost = (post: BlogPost) => {
    requireAuth(() => {
      setEditingPost(post);
      setIsPasswordRecovery(false);
      setActiveView("post");
    });
  };

  const handleToggleFavorite = (postId: string) => {
    requireAuth(() => {
      void toggleFavorite(postId);
    });
  };

  const handleDeletePost = async (postId: string) => {
    if (isAuthLoading) {
      return;
    }

    if (!user) {
      setAuthNotice("Sign in to delete posts.");
      setShowAuthModal(true);
      return;
    }

    await deletePost(postId);
  };

  const handleCreateAndReturn = async (input: NewBlogPostInput) => {
    if (!user) {
      setAuthNotice("Sign in to publish a new post.");
      setShowAuthModal(true);
      return;
    }

    await createPost(input);
    setEditingPost(null);
    setActiveView("home");
  };

  const handleUpdateAndReturn = async (
    postId: string,
    input: NewBlogPostInput,
  ) => {
    if (!user) {
      setAuthNotice("Sign in to update this post.");
      setShowAuthModal(true);
      return;
    }

    await updatePost(postId, input);
    setEditingPost(null);
    setActiveView("home");
  };

  const handleSignOut = async () => {
    await signOut();
    setEditingPost(null);
    setIsPasswordRecovery(false);
    setActiveView("home");
    setShowAuthModal(false);
    setAuthNotice(null);
  };

  const handleReturnFromRecovery = () => {
    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", "/");
    }
    setIsPasswordRecovery(false);
    setActiveView("home");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <BlogNavbar
        activeView={activeView}
        postCount={posts.length}
        onSelectView={handleSelectView}
      />

      <div className="mx-auto mt-3 flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-slate-600">
        {!isSupabaseConfigured ? (
          <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 font-medium text-amber-900">
            Supabase environment variables are missing; auth and cloud sync are
            disabled.
          </span>
        ) : isAuthLoading ? (
          <span>Checking session...</span>
        ) : user ? (
          <>
            <span className="truncate font-medium text-slate-700">
              Signed in as {user.email ?? user.id}
            </span>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <span>
              Public reading is enabled. Sign in to write or manage posts.
            </span>
            <button
              type="button"
              onClick={() => {
                setAuthNotice(null);
                setShowAuthModal((prev) => !prev);
              }}
              className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
            >
              {showAuthModal ? "Close auth" : "Sign in"}
            </button>
          </>
        )}
      </div>

      {!user &&
        showAuthModal &&
        isSupabaseConfigured &&
        !isPasswordRecovery && (
          <section
            aria-label="Authentication"
            className="mx-auto mt-4 max-w-md px-4"
          >
            {authNotice && (
              <p className="mb-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-medium text-blue-900">
                {authNotice}
              </p>
            )}
            <AuthForms
              initialMode="login"
              onSuccess={(mode) => {
                if (mode === "login") {
                  setShowAuthModal(false);
                  setAuthNotice(null);
                  void loadPosts();
                }
              }}
            />
          </section>
        )}

      {/* Surface sync errors and conflicts during editing so mutations are never silently lost. */}
      {!isPasswordRecovery &&
        activeView === "post" &&
        (syncError || conflict) && (
          <div className="mx-auto mt-3 max-w-3xl space-y-2 px-4">
            {conflict && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 shadow-sm">
                <p className="font-bold">
                  Sync Conflict കണ്ടെത്തി: &ldquo;{conflict.cloudPost.title}
                  &rdquo;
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
        {isPasswordRecovery ? (
          <ResetPasswordView onBackToHome={handleReturnFromRecovery} />
        ) : activeView === "home" ? (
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
              onToggleFavorite={handleToggleFavorite}
              onEditPost={handleStartEditPost}
              onDeletePost={handleDeletePost}
              onOpenCreatePost={() => handleSelectView("post")}
            />
          )
        ) : (
          <PostEditorView
            key={editingPost?.id ?? "new"}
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

export function App() {
  const passwordResetRedirectTo =
    typeof window === "undefined"
      ? undefined
      : `${window.location.origin}/reset-password`;

  // Adapter accepts a nullable Supabase client and falls back safely when unconfigured.
  const adapter = useMemo(
    () => createSupabaseAuthAdapter(supabase, passwordResetRedirectTo),
    [passwordResetRedirectTo],
  );

  const config = useMemo(
    () => ({
      storageNamespace: "nmc_pwa_blog",
      passwordResetRedirectTo,
      features: {
        allowRegister: true,
        allowForgotPassword: true,
      },
    }),
    [passwordResetRedirectTo],
  );

  return (
    <AuthProvider adapter={adapter} config={config}>
      <BlogShell />
    </AuthProvider>
  );
}

export default App;
