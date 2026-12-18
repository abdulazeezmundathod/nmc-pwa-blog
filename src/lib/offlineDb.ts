import type { BlogPost, SyncQueueItem } from "../types/blog";

const DB_NAME = "nmc_pwa_blog_offline_db";
const DB_VERSION = 1;
const POSTS_STORE = "posts_cache";
const QUEUE_STORE = "sync_queue";

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB is not supported in this environment"));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(POSTS_STORE)) {
        db.createObjectStore(POSTS_STORE, { keyPath: "id" });
      }
      // Auto-incrementing sequence preserves strict FIFO replay order for offline mutations
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, {
          keyPath: "seq",
          autoIncrement: true,
        });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Failed to open offline database"));
  });
}

export async function getCachedPosts(): Promise<BlogPost[]> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(POSTS_STORE, "readonly");
    const store = tx.objectStore(POSTS_STORE);
    const req = store.getAll();

    req.onsuccess = () => {
      const items = (req.result as BlogPost[]) ?? [];
      items.sort((a, b) => {
        const aCreated = a.createdAt ?? "";
        const bCreated = b.createdAt ?? "";
        const dateDiff = aCreated.localeCompare(bCreated);
        return dateDiff !== 0 ? dateDiff : a.id.localeCompare(b.id);
      });
      resolve(items);
    };
    req.onerror = () =>
      reject(req.error ?? new Error("Failed to read cached posts"));
  });
}

export async function replaceCachedPosts(posts: BlogPost[]): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(POSTS_STORE, "readwrite");
    const store = tx.objectStore(POSTS_STORE);
    store.clear();

    for (const post of posts) {
      store.put(post);
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to replace cached posts"));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Replace cached posts transaction aborted"));
  });
}

export async function upsertCachedPost(post: BlogPost): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(POSTS_STORE, "readwrite");
    tx.objectStore(POSTS_STORE).put(post);

    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to upsert cached post"));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Upsert cached post transaction aborted"));
  });
}

export async function deleteCachedPost(postId: string): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(POSTS_STORE, "readwrite");
    tx.objectStore(POSTS_STORE).delete(postId);

    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to delete cached post"));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Delete cached post transaction aborted"));
  });
}

export async function enqueueSyncItem(
  item: Omit<SyncQueueItem, "seq">,
): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, "readwrite");
    tx.objectStore(QUEUE_STORE).add(item);

    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to enqueue sync item"));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Enqueue sync item transaction aborted"));
  });
}

export async function getQueuedSyncItems(): Promise<SyncQueueItem[]> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, "readonly");
    const req = tx.objectStore(QUEUE_STORE).getAll();

    req.onsuccess = () => resolve((req.result as SyncQueueItem[]) ?? []);
    req.onerror = () =>
      reject(req.error ?? new Error("Failed to read queued sync items"));
  });
}

export async function removeQueuedSyncItem(seq: number): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, "readwrite");
    tx.objectStore(QUEUE_STORE).delete(seq);

    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to remove queued sync item"));
    tx.onabort = () =>
      reject(
        tx.error ?? new Error("Remove queued sync item transaction aborted"),
      );
  });
}
