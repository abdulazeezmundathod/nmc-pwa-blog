import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import type { BlogPost } from "../types/blog";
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
} from "./offlineDb";

const samplePost = (
  id: string,
  createdAt: string,
  title = `Title ${id}`,
  userId?: string,
): BlogPost => ({
  id,
  userId,
  title,
  excerpt: `Excerpt ${id}`,
  content: `Content ${id}`,
  category: "Tech",
  author: "NMC Dev",
  createdAt,
  updatedAt: `${createdAt}T00:00:00.000Z`,
  isFavorite: false,
});

const SCOPES = ["guest", "user-a", "user-b"] as const;

describe("offlineDb", () => {
  beforeEach(async () => {
    for (const scope of SCOPES) {
      await clearCachedPosts(scope);
      await clearQueuedSyncItems(scope);
    }
  });

  it("upserts, retrieves sorted posts, and deletes cached posts within a scope", async () => {
    await upsertCachedPost(samplePost("p-2", "2026-06-02"), "user-a");
    await upsertCachedPost(samplePost("p-1", "2026-06-01"), "user-a");

    const posts = await getCachedPosts("user-a");
    expect(posts.map((p) => p.id)).toEqual(["p-1", "p-2"]);

    await deleteCachedPost("p-1", "user-a");
    const remaining = await getCachedPosts("user-a");
    expect(remaining.map((p) => p.id)).toEqual(["p-2"]);
  });

  it("isolates cached posts across user and guest scopes", async () => {
    await upsertCachedPost(
      samplePost("shared-id", "2026-06-01", "Guest Post"),
      "guest",
    );
    await upsertCachedPost(
      samplePost("shared-id", "2026-06-01", "User A Post", "user-a"),
      "user-a",
    );
    await upsertCachedPost(
      samplePost("p-b", "2026-06-02", "User B Post", "user-b"),
      "user-b",
    );

    expect((await getCachedPosts("guest")).map((p) => p.title)).toEqual([
      "Guest Post",
    ]);
    expect((await getCachedPosts("user-a")).map((p) => p.title)).toEqual([
      "User A Post",
    ]);
    expect((await getCachedPosts("user-b")).map((p) => p.title)).toEqual([
      "User B Post",
    ]);

    await clearCachedPosts("user-a");
    expect(await getCachedPosts("user-a")).toEqual([]);
    expect((await getCachedPosts("guest")).map((p) => p.title)).toEqual([
      "Guest Post",
    ]);
    expect((await getCachedPosts("user-b")).map((p) => p.title)).toEqual([
      "User B Post",
    ]);
  });

  it("replaces cached posts atomically without affecting other scopes", async () => {
    await upsertCachedPost(samplePost("other-1", "2026-01-01"), "user-b");
    await upsertCachedPost(samplePost("old-1", "2026-01-01"), "user-a");

    await replaceCachedPosts(
      [samplePost("new-2", "2026-06-05"), samplePost("new-1", "2026-06-04")],
      "user-a",
    );

    expect((await getCachedPosts("user-a")).map((p) => p.id)).toEqual([
      "new-1",
      "new-2",
    ]);
    expect((await getCachedPosts("user-b")).map((p) => p.id)).toEqual([
      "other-1",
    ]);
  });

  it("enqueues, reads in FIFO order, removes, and clears scoped sync queue items", async () => {
    await enqueueSyncItem(
      {
        id: "sync-1",
        type: "CREATE_POST",
        postId: "p-10",
        userId: "user-a",
        clientUpdatedAt: "2026-06-10T10:00:00.000Z",
        createdAt: "2026-06-10T10:00:00.000Z",
      },
      "user-a",
    );
    await enqueueSyncItem(
      {
        id: "sync-2",
        type: "TOGGLE_FAVORITE",
        postId: "p-10",
        userId: "user-a",
        clientUpdatedAt: "2026-06-10T10:05:00.000Z",
        payload: { isFavorite: true },
        createdAt: "2026-06-10T10:05:00.000Z",
      },
      "user-a",
    );
    await enqueueSyncItem(
      {
        id: "sync-b",
        type: "DELETE_POST",
        postId: "p-20",
        userId: "user-b",
        clientUpdatedAt: "2026-06-10T10:06:00.000Z",
        createdAt: "2026-06-10T10:06:00.000Z",
      },
      "user-b",
    );

    const queueA = await getQueuedSyncItems("user-a");
    expect(queueA).toHaveLength(2);
    expect(queueA.map((q) => q.id)).toEqual(["sync-1", "sync-2"]);
    expect(typeof queueA[0].seq).toBe("number");
    // Ensure internal IndexedDB scope metadata is stripped from returned items.
    expect("scope" in queueA[0]).toBe(false);

    await removeQueuedSyncItem(queueA[0].seq!);
    const afterRemove = await getQueuedSyncItems("user-a");
    expect(afterRemove.map((q) => q.id)).toEqual(["sync-2"]);

    await clearQueuedSyncItems("user-a");
    expect(await getQueuedSyncItems("user-a")).toEqual([]);
    expect((await getQueuedSyncItems("user-b")).map((q) => q.id)).toEqual([
      "sync-b",
    ]);
  });
});
