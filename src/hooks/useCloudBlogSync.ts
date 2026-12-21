import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@nmc/nmc-auth/ui";
import {
  clearCachedPosts,
  clearQueuedSyncItems,
  deleteCachedPost,
  enqueueSyncItem,
  getCachedPosts,
  getQueuedSyncItems,
  removeQueuedSyncItem,
  replaceCachedPosts,
  upsertCachedPost,
} from "../lib/offlineDb";
import {
  mapRowToPost,
  type PostRow,
  sortPostsOldestFirst,
} from "../lib/postMapper";
import { supabase } from "../lib/supabase";
import type {
  BlogPost,
  NewBlogPostInput,
  PostConflict,
  SyncActionType,
  SyncQueueItem,
} from "../types/blog";

function createSyncId(): string {
  return `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function isAuthOrOwnershipError(error: {
  code?: string;
  status?: number;
  message?: string;
}): boolean {
  if (error.status === 401 || error.status === 403) {
    return true;
  }
  if (error.code === "42501" || error.code === "PGRST301") {
    return true;
  }
  const message = (error.message ?? "").toLowerCase();
  return (
    message.includes("row-level security") ||
    message.includes("permission denied") ||
    message.includes("jwt")
  );
}

// Prune superseded queue entries for the same post before enqueueing a newer mutation.
async function pruneDuplicateQueueItems(
  postId: string,
  actionType: "UPDATE_POST" | "TOGGLE_FAVORITE" | "DELETE_POST",
  userScope: string,
): Promise<string | undefined> {
  const existing = await getQueuedSyncItems(userScope);
  let preservedBaseUpdatedAt: string | undefined;

  for (const item of existing) {
    if (item.postId !== postId || typeof item.seq !== "number") {
      continue;
    }

    if (actionType === "DELETE_POST" && item.type !== "DELETE_POST") {
      await removeQueuedSyncItem(item.seq);
    } else if (actionType === "UPDATE_POST" && item.type === "UPDATE_POST") {
      if (!preservedBaseUpdatedAt && item.baseUpdatedAt) {
        preservedBaseUpdatedAt = item.baseUpdatedAt;
      }
      await removeQueuedSyncItem(item.seq);
    } else if (
      actionType === "TOGGLE_FAVORITE" &&
      item.type === "TOGGLE_FAVORITE"
    ) {
      await removeQueuedSyncItem(item.seq);
    }
  }

  return preservedBaseUpdatedAt;
}

export function useCloudBlogSync() {
  const { user, loading: isAuthLoading } = useAuth();
  const userId = user?.id ?? null;
  const userScope = userId ?? "guest";

  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState<boolean>(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [isSyncingQueue, setIsSyncingQueue] = useState<boolean>(false);
  const [conflict, setConflict] = useState<PostConflict | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  const isSyncingRef = useRef<boolean>(false);
  const isFetchingRef = useRef<boolean>(false);
  const conflictRef = useRef<PostConflict | null>(null);
  const previousUserIdRef = useRef<string | null | undefined>(undefined);
  const sessionEpochRef = useRef<number>(0);
  const postsRef = useRef<BlogPost[]>([]);
  const userIdRef = useRef<string | null>(userId);
  const userScopeRef = useRef<string>(userScope);

  useEffect(() => {
    userIdRef.current = userId;
    userScopeRef.current = userScope;
    postsRef.current = posts;
  }, [userId, userScope, posts]);

  useEffect(() => {
    conflictRef.current = conflict;
  }, [conflict]);

  const refreshPendingCount = useCallback(async (scope: string) => {
    try {
      const items = await getQueuedSyncItems(scope);
      if (scope === userScopeRef.current) {
        setPendingSyncCount(items.length);
      }
    } catch {
      // Ignore IndexedDB read failures in restricted environments.
    }
  }, []);

  const queueOperation = useCallback(
    async (
      type: SyncActionType,
      postId: string,
      nowIso: string,
      payload?: Partial<BlogPost>,
      baseUpdatedAt?: string,
    ) => {
      const scope = userScopeRef.current;
      const ownerId = userIdRef.current;

      try {
        let effectiveBase = baseUpdatedAt;
        if (
          type === "UPDATE_POST" ||
          type === "TOGGLE_FAVORITE" ||
          type === "DELETE_POST"
        ) {
          const prunedBase = await pruneDuplicateQueueItems(
            postId,
            type,
            scope,
          );
          if (type === "UPDATE_POST" && prunedBase) {
            effectiveBase = prunedBase;
          }
        }

        await enqueueSyncItem({
          id: createSyncId(),
          type,
          postId,
          userId: ownerId ?? undefined,
          baseUpdatedAt: effectiveBase,
          clientUpdatedAt: nowIso,
          payload,
          createdAt: nowIso,
        });
        await refreshPendingCount(scope);
      } catch {
        // Ignore IndexedDB write failures in restricted environments.
      }
    },
    [refreshPendingCount],
  );

  const applyQueuedItemToCloud = useCallback(
    async (
      item: SyncQueueItem,
      epoch: number,
    ): Promise<"synced" | "conflict" | "failed" | "unauthorized"> => {
      if (!supabase || epoch !== sessionEpochRef.current) {
        return "failed";
      }

      const activeUserId = userIdRef.current;
      if (!activeUserId) {
        return "unauthorized";
      }

      if (item.userId && item.userId !== activeUserId) {
        return "unauthorized";
      }

      if (item.type === "CREATE_POST" && item.payload) {
        const p = item.payload;
        const nowIso = item.clientUpdatedAt || new Date().toISOString();
        const { error } = await supabase.from("posts").upsert(
          {
            id: item.postId,
            user_id: activeUserId,
            title: p.title ?? "",
            excerpt: p.excerpt ?? "",
            content: p.content ?? "",
            category: p.category ?? "Tech",
            author: p.author ?? "NMC Dev",
            created_at: p.createdAt ?? nowIso.slice(0, 10),
            updated_at: nowIso,
            is_favorite: Boolean(p.isFavorite),
          },
          { onConflict: "id" },
        );

        if (error) {
          return isAuthOrOwnershipError(error) ? "unauthorized" : "failed";
        }
        return "synced";
      }

      if (item.type === "UPDATE_POST" && item.payload) {
        const { data: currentRow, error: fetchError } = await supabase
          .from("posts")
          .select(
            "id, user_id, title, excerpt, content, category, author, created_at, updated_at, is_favorite",
          )
          .eq("id", item.postId)
          .maybeSingle();

        if (fetchError) {
          return isAuthOrOwnershipError(fetchError) ? "unauthorized" : "failed";
        }

        if (!currentRow) {
          return "synced";
        }

        const cloudPost = mapRowToPost(currentRow as PostRow);
        const baseTime = item.baseUpdatedAt
          ? Date.parse(item.baseUpdatedAt)
          : 0;
        const cloudTime = Date.parse(cloudPost.updatedAt);

        const contentChangedOnCloud =
          cloudPost.title !== (item.payload.title ?? cloudPost.title) ||
          cloudPost.content !== (item.payload.content ?? cloudPost.content) ||
          cloudPost.excerpt !== (item.payload.excerpt ?? cloudPost.excerpt) ||
          cloudPost.category !== (item.payload.category ?? cloudPost.category);

        if (baseTime > 0 && cloudTime > baseTime && contentChangedOnCloud) {
          const localPost: BlogPost = {
            ...cloudPost,
            title: item.payload.title ?? cloudPost.title,
            excerpt: item.payload.excerpt ?? cloudPost.excerpt,
            content: item.payload.content ?? cloudPost.content,
            category: item.payload.category ?? cloudPost.category,
            author: item.payload.author ?? cloudPost.author,
            updatedAt: item.clientUpdatedAt || new Date().toISOString(),
          };

          const detected: PostConflict = {
            id: `conflict-${Date.now()}`,
            postId: item.postId,
            localPost,
            cloudPost,
            detectedAt: new Date().toISOString(),
          };

          if (epoch === sessionEpochRef.current) {
            conflictRef.current = detected;
            setConflict(detected);
          }
          return "conflict";
        }

        const p = item.payload;
        const nextUpdatedAt = item.clientUpdatedAt || new Date().toISOString();
        const { error } = await supabase
          .from("posts")
          .update({
            title: p.title,
            excerpt: p.excerpt,
            content: p.content,
            category: p.category,
            author: p.author,
            updated_at: nextUpdatedAt,
          })
          .eq("id", item.postId)
          .eq("user_id", activeUserId);

        if (error) {
          return isAuthOrOwnershipError(error) ? "unauthorized" : "failed";
        }
        return "synced";
      }

      if (item.type === "TOGGLE_FAVORITE" && item.payload) {
        const nextUpdatedAt = item.clientUpdatedAt || new Date().toISOString();
        const { error } = await supabase
          .from("posts")
          .update({
            is_favorite: Boolean(item.payload.isFavorite),
            updated_at: nextUpdatedAt,
          })
          .eq("id", item.postId)
          .eq("user_id", activeUserId);

        if (error) {
          return isAuthOrOwnershipError(error) ? "unauthorized" : "failed";
        }
        return "synced";
      }

      if (item.type === "DELETE_POST") {
        const { error } = await supabase
          .from("posts")
          .delete()
          .eq("id", item.postId)
          .eq("user_id", activeUserId);

        if (error) {
          return isAuthOrOwnershipError(error) ? "unauthorized" : "failed";
        }
        return "synced";
      }

      return "synced";
    },
    [],
  );

  const fetchLatestCloudPosts = useCallback(async (epoch: number) => {
    if (!supabase || !navigator.onLine) {
      return;
    }

    const scope = userScopeRef.current;
    const remainingQueue = await getQueuedSyncItems(scope);
    if (
      remainingQueue.length > 0 ||
      conflictRef.current ||
      epoch !== sessionEpochRef.current
    ) {
      return;
    }

    const { data, error } = await supabase
      .from("posts")
      .select(
        "id, user_id, title, excerpt, content, category, author, created_at, updated_at, is_favorite",
      )
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });

    if (error) {
      throw error;
    }

    if (epoch !== sessionEpochRef.current) {
      return;
    }

    const cloudPosts = sortPostsOldestFirst(
      (data ?? []).map((row) => mapRowToPost(row as PostRow)),
    );
    postsRef.current = cloudPosts;
    setPosts(cloudPosts);

    try {
      await replaceCachedPosts(cloudPosts, scope);
    } catch {
      // Ignore cache write errors.
    }
  }, []);

  const flushSyncQueue = useCallback(
    async (refreshAfterFlush = false) => {
      if (!supabase || !navigator.onLine || isSyncingRef.current) {
        return;
      }

      if (!userIdRef.current) {
        return;
      }

      isSyncingRef.current = true;
      setIsSyncingQueue(true);
      const epoch = sessionEpochRef.current;
      const scope = userScopeRef.current;

      try {
        const queue = await getQueuedSyncItems(scope);
        let anySynced = false;

        for (const item of queue) {
          if (epoch !== sessionEpochRef.current) {
            break;
          }

          const status = await applyQueuedItemToCloud(item, epoch);

          if (status === "unauthorized") {
            setSyncError(
              "Authentication അല്ലെങ്കിൽ ownership പരിശോധന പരാജയപ്പെട്ടു; queued മാറ്റങ്ങൾ സിങ്ക് ചെയ്യാനായില്ല.",
            );
            break;
          }

          // Halt FIFO replay on failure or conflict so ordering and conflict resolution stay intact.
          if (status === "failed" || status === "conflict") {
            break;
          }

          if (typeof item.seq === "number") {
            await removeQueuedSyncItem(item.seq);
            anySynced = true;
          }
        }

        await refreshPendingCount(scope);

        if (
          refreshAfterFlush &&
          anySynced &&
          !conflictRef.current &&
          epoch === sessionEpochRef.current
        ) {
          await fetchLatestCloudPosts(epoch);
        }
      } catch {
        // Keep the UI interactive if flushing fails.
      } finally {
        isSyncingRef.current = false;
        setIsSyncingQueue(false);
      }
    },
    [applyQueuedItemToCloud, fetchLatestCloudPosts, refreshPendingCount],
  );

  const loadPosts = useCallback(async () => {
    if (isAuthLoading || isFetchingRef.current) {
      return;
    }

    isFetchingRef.current = true;
    setSyncError(null);
    const epoch = sessionEpochRef.current;
    const scope = userScopeRef.current;
    const activeUserId = userIdRef.current;

    let cached: BlogPost[] = [];
    try {
      cached = sortPostsOldestFirst(await getCachedPosts(scope));
      if (epoch === sessionEpochRef.current) {
        postsRef.current = cached;
        setPosts(cached);
        await refreshPendingCount(scope);
      }
    } catch {
      // Ignore cache read errors.
    } finally {
      if (epoch === sessionEpochRef.current) {
        setIsLoadingPosts(false);
      }
    }

    if (!supabase) {
      if (epoch === sessionEpochRef.current) {
        setSyncError(
          "Supabase env (.env.local) സജ്ജമാക്കിയിട്ടില്ല അല്ലെങ്കിൽ Dev Server റീസ്റ്റാർട്ട് ചെയ്തിട്ടില്ല.",
        );
      }
      isFetchingRef.current = false;
      return;
    }

    try {
      if (navigator.onLine) {
        if (activeUserId) {
          await flushSyncQueue(false);
        }
        await fetchLatestCloudPosts(epoch);
      }
    } catch (err) {
      if (cached.length === 0 && epoch === sessionEpochRef.current) {
        const message =
          err instanceof Error ? err.message : "ക്ലൗഡിൽ നിന്ന് ലോഡ് ചെയ്യാനായില്ല.";
        setSyncError(`ക്ലൗഡിൽ നിന്ന് പോസ്റ്റുകൾ ലോഡ് ചെയ്യാൻ കഴിഞ്ഞില്ല: ${message}`);
      }
    } finally {
      isFetchingRef.current = false;
    }
  }, [
    fetchLatestCloudPosts,
    flushSyncQueue,
    isAuthLoading,
    refreshPendingCount,
  ]);

  const resolveConflict = useCallback(
    async (choice: "cloud" | "local") => {
      const activeConflict = conflictRef.current ?? conflict;
      const activeUserId = userIdRef.current;
      const scope = userScopeRef.current;
      const epoch = sessionEpochRef.current;

      if (!activeConflict || !supabase) {
        return;
      }

      setSyncError(null);

      try {
        if (choice === "cloud") {
          setPosts((prev) => {
            const next = sortPostsOldestFirst(
              prev.map((p) =>
                p.id === activeConflict.postId ? activeConflict.cloudPost : p,
              ),
            );
            postsRef.current = next;
            return next;
          });
          try {
            await upsertCachedPost(activeConflict.cloudPost, scope);
          } catch {
            // Ignore cache write errors.
          }
        } else {
          if (!activeUserId) {
            setSyncError("ലോക്കൽ മാറ്റം Force Apply ചെയ്യാൻ Sign in ചെയ്യുക.");
            return;
          }

          const nowIso = new Date().toISOString();
          const { data, error } = await supabase
            .from("posts")
            .update({
              title: activeConflict.localPost.title,
              excerpt: activeConflict.localPost.excerpt,
              content: activeConflict.localPost.content,
              category: activeConflict.localPost.category,
              author: activeConflict.localPost.author,
              updated_at: nowIso,
            })
            .eq("id", activeConflict.postId)
            .eq("user_id", activeUserId)
            .select(
              "id, user_id, title, excerpt, content, category, author, created_at, updated_at, is_favorite",
            )
            .maybeSingle();

          if (error) {
            setSyncError(
              `ലോക്കൽ മാറ്റം ക്ലൗഡിൽ അപ്‌ഡേറ്റ് ചെയ്യാൻ കഴിഞ്ഞില്ല: ${error.message}`,
            );
            return;
          }

          const finalPost = data
            ? mapRowToPost(data as PostRow)
            : { ...activeConflict.localPost, updatedAt: nowIso };

          setPosts((prev) => {
            const next = sortPostsOldestFirst(
              prev.map((p) => (p.id === activeConflict.postId ? finalPost : p)),
            );
            postsRef.current = next;
            return next;
          });
          try {
            await upsertCachedPost(finalPost, scope);
          } catch {
            // Ignore cache write errors.
          }
        }

        if (epoch !== sessionEpochRef.current) {
          return;
        }

        await pruneDuplicateQueueItems(
          activeConflict.postId,
          "UPDATE_POST",
          scope,
        );
        conflictRef.current = null;
        setConflict(null);
        await refreshPendingCount(scope);
        void flushSyncQueue(true);
      } catch {
        setSyncError("കോൺഫ്ലിക്റ്റ് പരിഹരിക്കുന്നതിൽ പിശക് സംഭവിച്ചു.");
      }
    },
    [conflict, flushSyncQueue, refreshPendingCount],
  );

  // Advance session epoch and isolate/clear local data when switching accounts or signing out.
  useEffect(() => {
    if (isAuthLoading) {
      return;
    }

    userIdRef.current = userId;
    userScopeRef.current = userScope;

    const prevUserId = previousUserIdRef.current;
    previousUserIdRef.current = userId;

    if (prevUserId !== undefined && prevUserId !== userId) {
      sessionEpochRef.current += 1;
      conflictRef.current = null;
      postsRef.current = [];
      setConflict(null);
      setSyncError(null);
      setPosts([]);
      setPendingSyncCount(0);
      setIsLoadingPosts(true);

      const previousScope = prevUserId ?? "guest";
      if (!userId) {
        void clearCachedPosts(previousScope).catch(() => {});
        void clearQueuedSyncItems(previousScope).catch(() => {});
      }
    }

    void loadPosts();
  }, [isAuthLoading, loadPosts, userId, userScope]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void loadPosts();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [loadPosts]);

  const toggleFavorite = useCallback(
    async (postId: string) => {
      const activeUserId = userIdRef.current;
      const scope = userScopeRef.current;

      if (!activeUserId) {
        setSyncError("Favorites അപ്‌ഡേറ്റ് ചെയ്യാൻ Sign in ചെയ്യുക.");
        return;
      }

      const snapshot = postsRef.current;
      const targetPost = snapshot.find((p) => p.id === postId);
      if (!targetPost) {
        return;
      }

      const nextFavorite = !targetPost.isFavorite;
      const nowIso = new Date().toISOString();
      const updatedPost: BlogPost = {
        ...targetPost,
        isFavorite: nextFavorite,
        updatedAt: nowIso,
      };

      const optimisticPosts = snapshot.map((p) =>
        p.id === postId ? updatedPost : p,
      );
      postsRef.current = optimisticPosts;
      setSyncError(null);
      setPosts(optimisticPosts);

      try {
        await upsertCachedPost(updatedPost, scope);
      } catch {
        // Ignore cache write errors.
      }

      if (!supabase || !navigator.onLine) {
        await queueOperation("TOGGLE_FAVORITE", postId, nowIso, {
          isFavorite: nextFavorite,
        });
        return;
      }

      const { error } = await supabase
        .from("posts")
        .update({ is_favorite: nextFavorite, updated_at: nowIso })
        .eq("id", postId)
        .eq("user_id", activeUserId);

      if (error) {
        if (isAuthOrOwnershipError(error)) {
          postsRef.current = snapshot;
          setPosts(snapshot);
          try {
            await upsertCachedPost(targetPost, scope);
          } catch {
            // Ignore cache rollback errors.
          }
          setSyncError("ഈ പോസ്റ്റ് അപ്‌ഡേറ്റ് ചെയ്യാൻ നിങ്ങൾക്ക് അനുമതിയില്ല.");
          return;
        }
        await queueOperation("TOGGLE_FAVORITE", postId, nowIso, {
          isFavorite: nextFavorite,
        });
      }
    },
    [queueOperation],
  );

  const createPost = useCallback(
    async (input: NewBlogPostInput) => {
      const activeUserId = userIdRef.current;
      const scope = userScopeRef.current;

      if (!activeUserId) {
        setSyncError("പുതിയ പോസ്റ്റ് പ്രസിദ്ധീകരിക്കാൻ Sign in ചെയ്യുക.");
        return;
      }

      const snapshot = postsRef.current;
      const nowIso = new Date().toISOString();
      const newPost: BlogPost = {
        id: `post-${Date.now()}`,
        userId: activeUserId,
        ...input,
        createdAt: nowIso.slice(0, 10),
        updatedAt: nowIso,
        isFavorite: false,
      };

      const optimisticPosts = sortPostsOldestFirst([...snapshot, newPost]);
      postsRef.current = optimisticPosts;
      setSyncError(null);
      setPosts(optimisticPosts);

      try {
        await upsertCachedPost(newPost, scope);
      } catch {
        // Ignore cache write errors.
      }

      if (!supabase || !navigator.onLine) {
        await queueOperation("CREATE_POST", newPost.id, nowIso, newPost);
        return;
      }

      const { data, error } = await supabase
        .from("posts")
        .insert({
          id: newPost.id,
          user_id: activeUserId,
          title: newPost.title,
          excerpt: newPost.excerpt,
          content: newPost.content,
          category: newPost.category,
          author: newPost.author,
          created_at: newPost.createdAt,
          updated_at: nowIso,
          is_favorite: false,
        })
        .select(
          "id, user_id, title, excerpt, content, category, author, created_at, updated_at, is_favorite",
        )
        .single();

      if (error) {
        if (isAuthOrOwnershipError(error)) {
          postsRef.current = snapshot;
          setPosts(snapshot);
          try {
            await deleteCachedPost(newPost.id, scope);
          } catch {
            // Ignore cache rollback errors.
          }
          setSyncError(
            "Authentication അല്ലെങ്കിൽ RLS നയം കാരണം പോസ്റ്റ് പ്രസിദ്ധീകരിക്കാനായില്ല.",
          );
          return;
        }
        await queueOperation("CREATE_POST", newPost.id, nowIso, newPost);
      } else if (data) {
        const savedPost = mapRowToPost(data as PostRow);
        const reconciledPosts = sortPostsOldestFirst(
          postsRef.current.map((p) => (p.id === newPost.id ? savedPost : p)),
        );
        postsRef.current = reconciledPosts;
        setPosts(reconciledPosts);
        try {
          await upsertCachedPost(savedPost, scope);
        } catch {
          // Ignore cache write errors.
        }
      }
    },
    [queueOperation],
  );

  const updatePost = useCallback(
    async (postId: string, input: NewBlogPostInput) => {
      const activeUserId = userIdRef.current;
      const scope = userScopeRef.current;

      if (!activeUserId) {
        setSyncError("ഈ പോസ്റ്റ് അപ്‌ഡേറ്റ് ചെയ്യാൻ Sign in ചെയ്യുക.");
        return;
      }

      const snapshot = postsRef.current;
      const existing = snapshot.find((p) => p.id === postId);
      const nowIso = new Date().toISOString();
      const baseUpdatedAt = existing?.updatedAt;

      const mergedPost: BlogPost = existing
        ? {
            ...existing,
            ...input,
            userId: existing.userId ?? activeUserId,
            updatedAt: nowIso,
          }
        : {
            id: postId,
            userId: activeUserId,
            ...input,
            createdAt: nowIso.slice(0, 10),
            updatedAt: nowIso,
            isFavorite: false,
          };

      const optimisticPosts = snapshot.map((p) =>
        p.id === postId ? mergedPost : p,
      );
      postsRef.current = optimisticPosts;
      setSyncError(null);
      setPosts(optimisticPosts);

      try {
        await upsertCachedPost(mergedPost, scope);
      } catch {
        // Ignore cache write errors.
      }

      if (!supabase || !navigator.onLine) {
        await queueOperation(
          "UPDATE_POST",
          postId,
          nowIso,
          input,
          baseUpdatedAt,
        );
        return;
      }

      const { data, error } = await supabase
        .from("posts")
        .update({
          title: input.title,
          excerpt: input.excerpt,
          content: input.content,
          category: input.category,
          author: input.author,
          updated_at: nowIso,
        })
        .eq("id", postId)
        .eq("user_id", activeUserId)
        .select(
          "id, user_id, title, excerpt, content, category, author, created_at, updated_at, is_favorite",
        )
        .single();

      if (error) {
        if (isAuthOrOwnershipError(error)) {
          postsRef.current = snapshot;
          setPosts(snapshot);
          if (existing) {
            try {
              await upsertCachedPost(existing, scope);
            } catch {
              // Ignore cache rollback errors.
            }
          }
          setSyncError("ഈ പോസ്റ്റ് അപ്‌ഡേറ്റ് ചെയ്യാൻ നിങ്ങൾക്ക് അനുമതിയില്ല.");
          return;
        }
        await queueOperation(
          "UPDATE_POST",
          postId,
          nowIso,
          input,
          baseUpdatedAt,
        );
      } else if (data) {
        const savedPost = mapRowToPost(data as PostRow);
        const reconciledPosts = postsRef.current.map((p) =>
          p.id === postId ? savedPost : p,
        );
        postsRef.current = reconciledPosts;
        setPosts(reconciledPosts);
        try {
          await upsertCachedPost(savedPost, scope);
        } catch {
          // Ignore cache write errors.
        }
      }
    },
    [queueOperation],
  );

  const deletePost = useCallback(
    async (postId: string) => {
      const activeUserId = userIdRef.current;
      const scope = userScopeRef.current;

      if (!activeUserId) {
        setSyncError("ഈ പോസ്റ്റ് ഡിലീറ്റ് ചെയ്യാൻ Sign in ചെയ്യുക.");
        return;
      }

      const snapshot = postsRef.current;
      const targetPost = snapshot.find((p) => p.id === postId);
      const nowIso = new Date().toISOString();

      const optimisticPosts = snapshot.filter((p) => p.id !== postId);
      postsRef.current = optimisticPosts;
      setSyncError(null);
      setPosts(optimisticPosts);

      if (conflictRef.current?.postId === postId) {
        conflictRef.current = null;
        setConflict(null);
      }

      try {
        await deleteCachedPost(postId, scope);
      } catch {
        // Ignore cache delete errors.
      }

      if (!supabase || !navigator.onLine) {
        await queueOperation("DELETE_POST", postId, nowIso);
        return;
      }

      const { error } = await supabase
        .from("posts")
        .delete()
        .eq("id", postId)
        .eq("user_id", activeUserId);

      if (error) {
        if (isAuthOrOwnershipError(error)) {
          postsRef.current = snapshot;
          setPosts(snapshot);
          if (targetPost) {
            try {
              await upsertCachedPost(targetPost, scope);
            } catch {
              // Ignore cache rollback errors.
            }
          }
          setSyncError("ഈ പോസ്റ്റ് ഡിലീറ്റ് ചെയ്യാൻ നിങ്ങൾക്ക് അനുമതിയില്ല.");
          return;
        }
        await queueOperation("DELETE_POST", postId, nowIso);
      }
    },
    [queueOperation],
  );

  return {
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
  };
}
