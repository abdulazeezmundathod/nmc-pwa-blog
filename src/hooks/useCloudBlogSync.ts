import { useCallback, useEffect, useRef, useState } from "react";
import {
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

// Remove redundant or superseded queue entries for the same post before enqueueing
async function pruneDuplicateQueueItems(
  postId: string,
  actionType: "UPDATE_POST" | "TOGGLE_FAVORITE" | "DELETE_POST",
): Promise<string | undefined> {
  const existing = await getQueuedSyncItems();
  let preservedBaseUpdatedAt: string | undefined;

  for (const item of existing) {
    if (item.postId !== postId || typeof item.seq !== "number") continue;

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

  useEffect(() => {
    conflictRef.current = conflict;
  }, [conflict]);

  const refreshPendingCount = useCallback(async () => {
    try {
      const items = await getQueuedSyncItems();
      setPendingSyncCount(items.length);
    } catch {
      // Ignore storage read errors when IndexedDB is restricted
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
      try {
        let effectiveBase = baseUpdatedAt;
        if (
          type === "UPDATE_POST" ||
          type === "TOGGLE_FAVORITE" ||
          type === "DELETE_POST"
        ) {
          const prunedBase = await pruneDuplicateQueueItems(postId, type);
          if (type === "UPDATE_POST" && prunedBase) {
            effectiveBase = prunedBase;
          }
        }

        await enqueueSyncItem({
          id: createSyncId(),
          type,
          postId,
          baseUpdatedAt: effectiveBase,
          clientUpdatedAt: nowIso,
          payload,
          createdAt: nowIso,
        });
        await refreshPendingCount();
      } catch {
        // Ignore storage write errors when IndexedDB is restricted
      }
    },
    [refreshPendingCount],
  );

  const applyQueuedItemToCloud = useCallback(
    async (item: SyncQueueItem): Promise<"synced" | "conflict" | "failed"> => {
      if (!supabase) return "failed";

      if (item.type === "CREATE_POST" && item.payload) {
        const p = item.payload;
        const nowIso = item.clientUpdatedAt || new Date().toISOString();
        const { error } = await supabase.from("posts").upsert(
          {
            id: item.postId,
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
        return error ? "failed" : "synced";
      }

      if (item.type === "UPDATE_POST" && item.payload) {
        const { data: currentRow, error: fetchError } = await supabase
          .from("posts")
          .select(
            "id, title, excerpt, content, category, author, created_at, updated_at, is_favorite",
          )
          .eq("id", item.postId)
          .maybeSingle();

        if (fetchError) return "failed";

        // Skip stale updates if the post no longer exists on the server
        if (!currentRow) return "synced";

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
          conflictRef.current = detected;
          setConflict(detected);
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
          .eq("id", item.postId);

        return error ? "failed" : "synced";
      }

      if (item.type === "TOGGLE_FAVORITE" && item.payload) {
        const nextUpdatedAt = item.clientUpdatedAt || new Date().toISOString();
        const { error } = await supabase
          .from("posts")
          .update({
            is_favorite: Boolean(item.payload.isFavorite),
            updated_at: nextUpdatedAt,
          })
          .eq("id", item.postId);

        return error ? "failed" : "synced";
      }

      if (item.type === "DELETE_POST") {
        const { error } = await supabase
          .from("posts")
          .delete()
          .eq("id", item.postId);

        return error ? "failed" : "synced";
      }

      return "synced";
    },
    [],
  );

  const fetchLatestCloudPosts = useCallback(async () => {
    if (!supabase || !navigator.onLine) return;

    const remainingQueue = await getQueuedSyncItems();
    if (remainingQueue.length > 0 || conflictRef.current) return;

    const { data, error } = await supabase
      .from("posts")
      .select(
        "id, title, excerpt, content, category, author, created_at, updated_at, is_favorite",
      )
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });

    if (error) {
      throw error;
    }

    const cloudPosts = sortPostsOldestFirst(
      (data ?? []).map((row) => mapRowToPost(row as PostRow)),
    );
    setPosts(cloudPosts);

    try {
      await replaceCachedPosts(cloudPosts);
    } catch {
      // Ignore cache write errors
    }
  }, []);

  const flushSyncQueue = useCallback(
    async (refreshAfterFlush = false) => {
      if (!supabase || !navigator.onLine || isSyncingRef.current) return;

      isSyncingRef.current = true;
      setIsSyncingQueue(true);

      try {
        const queue = await getQueuedSyncItems();
        let anySynced = false;

        for (const item of queue) {
          const status = await applyQueuedItemToCloud(item);
          // Halt queue replay on failure or conflict to preserve FIFO ordering and user resolution
          if (status === "failed" || status === "conflict") {
            break;
          }
          if (typeof item.seq === "number") {
            await removeQueuedSyncItem(item.seq);
            anySynced = true;
          }
        }

        await refreshPendingCount();

        if (refreshAfterFlush && anySynced && !conflictRef.current) {
          await fetchLatestCloudPosts();
        }
      } catch {
        // Ignore queue flush errors so UI stays interactive
      } finally {
        isSyncingRef.current = false;
        setIsSyncingQueue(false);
      }
    },
    [applyQueuedItemToCloud, fetchLatestCloudPosts, refreshPendingCount],
  );

  const loadPosts = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setSyncError(null);

    let cached: BlogPost[] = [];
    try {
      cached = sortPostsOldestFirst(await getCachedPosts());
      if (cached.length > 0) {
        setPosts(cached);
        setIsLoadingPosts(false);
      }
      await refreshPendingCount();
    } catch {
      // Ignore cache read errors
    }

    if (!supabase) {
      setSyncError(
        "Supabase env (.env.local) സജ്ജമാക്കിയിട്ടില്ല അല്ലെങ്കിൽ Dev Server റീസ്റ്റാർട്ട് ചെയ്തിട്ടില്ല.",
      );
      setIsLoadingPosts(false);
      isFetchingRef.current = false;
      return;
    }

    try {
      if (navigator.onLine) {
        await flushSyncQueue(false);
        await fetchLatestCloudPosts();
      }
    } catch (err) {
      if (cached.length === 0) {
        const message =
          err instanceof Error ? err.message : "ക്ലൗഡിൽ നിന്ന് ലോഡ് ചെയ്യാനായില്ല.";
        setSyncError(`ക്ലൗഡിൽ നിന്ന് പോസ്റ്റുകൾ ലോഡ് ചെയ്യാൻ കഴിഞ്ഞില്ല: ${message}`);
      }
    } finally {
      setIsLoadingPosts(false);
      isFetchingRef.current = false;
    }
  }, [fetchLatestCloudPosts, flushSyncQueue, refreshPendingCount]);

  const resolveConflict = useCallback(
    async (choice: "cloud" | "local") => {
      const activeConflict = conflictRef.current ?? conflict;
      if (!activeConflict || !supabase) return;

      setSyncError(null);

      try {
        if (choice === "cloud") {
          setPosts((prev) =>
            sortPostsOldestFirst(
              prev.map((p) =>
                p.id === activeConflict.postId ? activeConflict.cloudPost : p,
              ),
            ),
          );
          try {
            await upsertCachedPost(activeConflict.cloudPost);
          } catch {
            // Ignore cache write errors
          }
        } else {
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
            .select(
              "id, title, excerpt, content, category, author, created_at, updated_at, is_favorite",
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

          setPosts((prev) =>
            sortPostsOldestFirst(
              prev.map((p) => (p.id === activeConflict.postId ? finalPost : p)),
            ),
          );
          try {
            await upsertCachedPost(finalPost);
          } catch {
            // Ignore cache write errors
          }
        }

        await pruneDuplicateQueueItems(activeConflict.postId, "UPDATE_POST");
        conflictRef.current = null;
        setConflict(null);
        await refreshPendingCount();
        void flushSyncQueue(true);
      } catch {
        setSyncError("കോൺഫ്ലിക്റ്റ് പരിഹരിക്കുന്നതിൽ പിശക് സംഭവിച്ചു.");
      }
    },
    [conflict, flushSyncQueue, refreshPendingCount],
  );

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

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

  const toggleFavorite = async (postId: string) => {
    const targetPost = posts.find((p) => p.id === postId);
    if (!targetPost) return;

    const nextFavorite = !targetPost.isFavorite;
    const nowIso = new Date().toISOString();
    const updatedPost: BlogPost = {
      ...targetPost,
      isFavorite: nextFavorite,
      updatedAt: nowIso,
    };

    setSyncError(null);
    setPosts((prev) => prev.map((p) => (p.id === postId ? updatedPost : p)));
    try {
      await upsertCachedPost(updatedPost);
    } catch {
      // Ignore cache write errors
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
      .eq("id", postId);

    if (error) {
      await queueOperation("TOGGLE_FAVORITE", postId, nowIso, {
        isFavorite: nextFavorite,
      });
    }
  };

  const createPost = async (input: NewBlogPostInput) => {
    const nowIso = new Date().toISOString();
    const newPost: BlogPost = {
      id: `post-${Date.now()}`,
      ...input,
      createdAt: nowIso.slice(0, 10),
      updatedAt: nowIso,
      isFavorite: false,
    };

    setSyncError(null);
    setPosts((prev) => sortPostsOldestFirst([...prev, newPost]));
    try {
      await upsertCachedPost(newPost);
    } catch {
      // Ignore cache write errors
    }

    if (!supabase || !navigator.onLine) {
      await queueOperation("CREATE_POST", newPost.id, nowIso, newPost);
      return;
    }

    const { data, error } = await supabase
      .from("posts")
      .insert({
        id: newPost.id,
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
        "id, title, excerpt, content, category, author, created_at, updated_at, is_favorite",
      )
      .single();

    if (error) {
      await queueOperation("CREATE_POST", newPost.id, nowIso, newPost);
    } else if (data) {
      const savedPost = mapRowToPost(data as PostRow);
      setPosts((prev) =>
        sortPostsOldestFirst(
          prev.map((p) => (p.id === newPost.id ? savedPost : p)),
        ),
      );
      try {
        await upsertCachedPost(savedPost);
      } catch {
        // Ignore cache write errors
      }
    }
  };

  const updatePost = async (postId: string, input: NewBlogPostInput) => {
    const existing = posts.find((p) => p.id === postId);
    const nowIso = new Date().toISOString();
    const baseUpdatedAt = existing?.updatedAt;

    const mergedPost: BlogPost = existing
      ? { ...existing, ...input, updatedAt: nowIso }
      : {
          id: postId,
          ...input,
          createdAt: nowIso.slice(0, 10),
          updatedAt: nowIso,
          isFavorite: false,
        };

    setSyncError(null);
    setPosts((prev) => prev.map((p) => (p.id === postId ? mergedPost : p)));
    try {
      await upsertCachedPost(mergedPost);
    } catch {
      // Ignore cache write errors
    }

    if (!supabase || !navigator.onLine) {
      await queueOperation("UPDATE_POST", postId, nowIso, input, baseUpdatedAt);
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
      .select(
        "id, title, excerpt, content, category, author, created_at, updated_at, is_favorite",
      )
      .single();

    if (error) {
      await queueOperation("UPDATE_POST", postId, nowIso, input, baseUpdatedAt);
    } else if (data) {
      const savedPost = mapRowToPost(data as PostRow);
      setPosts((prev) => prev.map((p) => (p.id === postId ? savedPost : p)));
      try {
        await upsertCachedPost(savedPost);
      } catch {
        // Ignore cache write errors
      }
    }
  };

  const deletePost = async (postId: string) => {
    const nowIso = new Date().toISOString();
    setSyncError(null);
    setPosts((prev) => prev.filter((p) => p.id !== postId));

    if (conflictRef.current?.postId === postId) {
      conflictRef.current = null;
      setConflict(null);
    }

    try {
      await deleteCachedPost(postId);
    } catch {
      // Ignore cache delete errors
    }

    if (!supabase || !navigator.onLine) {
      await queueOperation("DELETE_POST", postId, nowIso);
      return;
    }

    const { error } = await supabase.from("posts").delete().eq("id", postId);
    if (error) {
      await queueOperation("DELETE_POST", postId, nowIso);
    }
  };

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
