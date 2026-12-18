import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import type { BlogPost } from "../types/blog";
import {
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
): BlogPost => ({
  id,
  title,
  excerpt: `Excerpt ${id}`,
  content: `Content ${id}`,
  category: "Tech",
  author: "NMC Dev",
  createdAt,
  updatedAt: `${createdAt}T00:00:00.000Z`,
  isFavorite: false,
});

describe("offlineDb", () => {
  beforeEach(async () => {
    await replaceCachedPosts([]);
    const queued = await getQueuedSyncItems();
    for (const item of queued) {
      if (typeof item.seq === "number") {
        await removeQueuedSyncItem(item.seq);
      }
    }
  });

  it("upserts, retrieves sorted posts, and deletes cached posts", async () => {
    await upsertCachedPost(samplePost("p-2", "2026-06-02"));
    await upsertCachedPost(samplePost("p-1", "2026-06-01"));

    const posts = await getCachedPosts();
    expect(posts.map((p) => p.id)).toEqual(["p-1", "p-2"]);

    await deleteCachedPost("p-1");
    const remaining = await getCachedPosts();
    expect(remaining.map((p) => p.id)).toEqual(["p-2"]);
  });

  it("replaces cached posts atomically", async () => {
    await upsertCachedPost(samplePost("old-1", "2026-01-01"));
    await replaceCachedPosts([
      samplePost("new-2", "2026-06-05"),
      samplePost("new-1", "2026-06-04"),
    ]);

    const posts = await getCachedPosts();
    expect(posts.map((p) => p.id)).toEqual(["new-1", "new-2"]);
  });

  it("enqueues, reads, and removes sync queue items in order", async () => {
    await enqueueSyncItem({
      id: "sync-1",
      type: "CREATE_POST",
      postId: "p-10",
      clientUpdatedAt: "2026-06-10T10:00:00.000Z",
      createdAt: "2026-06-10T10:00:00.000Z",
    });
    await enqueueSyncItem({
      id: "sync-2",
      type: "TOGGLE_FAVORITE",
      postId: "p-10",
      clientUpdatedAt: "2026-06-10T10:05:00.000Z",
      payload: { isFavorite: true },
      createdAt: "2026-06-10T10:05:00.000Z",
    });

    const queue = await getQueuedSyncItems();
    expect(queue).toHaveLength(2);
    expect(queue[0].id).toBe("sync-1");
    expect(typeof queue[0].seq).toBe("number");

    await removeQueuedSyncItem(queue[0].seq!);
    const afterRemove = await getQueuedSyncItems();
    expect(afterRemove).toHaveLength(1);
    expect(afterRemove[0].id).toBe("sync-2");
  });
});
