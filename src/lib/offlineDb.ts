import type { BlogPost, SyncQueueItem } from "../types/blog";

const DB_NAME = "nmc_pwa_blog_offline_db";
const DB_VERSION = 2;
const POSTS_STORE = "posts_cache";
const QUEUE_STORE = "sync_queue";
const DEFAULT_SCOPE = "guest";

interface CachedPostRecord {
  storageKey: string;
  scope: string;
  post: BlogPost;
}

interface QueuedSyncRecord extends SyncQueueItem {
  scope: string;
}

function normalizeScope(scope?: string): string {
  const trimmed = scope?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : DEFAULT_SCOPE;
}

function buildPostStorageKey(scope: string, postId: string): string {
  return `${scope}::${postId}`;
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB is not supported in this environment"));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const oldVersion = event.oldVersion;

      // Recreate posts_cache with a composite scope::id key to isolate user accounts.
      if (db.objectStoreNames.contains(POSTS_STORE)) {
        db.deleteObjectStore(POSTS_STORE);
      }
      const postsStore = db.createObjectStore(POSTS_STORE, {
        keyPath: "storageKey",
      });
      postsStore.createIndex("by_scope", "scope", { unique: false });

      // Auto-incrementing sequence preserves strict FIFO replay order for offline mutations.
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        const queueStore = db.createObjectStore(QUEUE_STORE, {
          keyPath: "seq",
          autoIncrement: true,
        });
        queueStore.createIndex("by_scope", "scope", { unique: false });
      } else if (oldVersion < 2) {
        const queueStore = request.transaction?.objectStore(QUEUE_STORE);
        if (queueStore && !queueStore.indexNames.contains("by_scope")) {
          queueStore.createIndex("by_scope", "scope", { unique: false });
        }
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Failed to open offline database"));
  });
}

export async function getCachedPosts(scope?: string): Promise<BlogPost[]> {
  const normalizedScope = normalizeScope(scope);
  const db = await openOfflineDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(POSTS_STORE, "readonly");
    const store = tx.objectStore(POSTS_STORE);
    const index = store.index("by_scope");
    const req = index.getAll(IDBKeyRange.only(normalizedScope));

    req.onsuccess = () => {
      const records = (req.result as CachedPostRecord[]) ?? [];
      const items = records.map((record) => record.post);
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

export async function replaceCachedPosts(
  posts: BlogPost[],
  scope?: string,
): Promise<void> {
  const normalizedScope = normalizeScope(scope);
  const db = await openOfflineDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(POSTS_STORE, "readwrite");
    const store = tx.objectStore(POSTS_STORE);
    const index = store.index("by_scope");
    const cursorReq = index.openCursor(IDBKeyRange.only(normalizedScope));

    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
        return;
      }

      for (const post of posts) {
        const record: CachedPostRecord = {
          storageKey: buildPostStorageKey(normalizedScope, post.id),
          scope: normalizedScope,
          post,
        };
        store.put(record);
      }
    };

    cursorReq.onerror = () =>
      reject(cursorReq.error ?? new Error("Failed to clear scoped post cache"));
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to replace cached posts"));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Replace cached posts transaction aborted"));
  });
}

export async function upsertCachedPost(
  post: BlogPost,
  scope?: string,
): Promise<void> {
  const normalizedScope = normalizeScope(scope);
  const db = await openOfflineDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(POSTS_STORE, "readwrite");
    const record: CachedPostRecord = {
      storageKey: buildPostStorageKey(normalizedScope, post.id),
      scope: normalizedScope,
      post,
    };
    tx.objectStore(POSTS_STORE).put(record);

    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to upsert cached post"));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Upsert cached post transaction aborted"));
  });
}

export async function deleteCachedPost(
  postId: string,
  scope?: string,
): Promise<void> {
  const normalizedScope = normalizeScope(scope);
  const db = await openOfflineDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(POSTS_STORE, "readwrite");
    tx.objectStore(POSTS_STORE).delete(
      buildPostStorageKey(normalizedScope, postId),
    );

    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to delete cached post"));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Delete cached post transaction aborted"));
  });
}

export async function clearCachedPosts(scope?: string): Promise<void> {
  const normalizedScope = normalizeScope(scope);
  const db = await openOfflineDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(POSTS_STORE, "readwrite");
    const store = tx.objectStore(POSTS_STORE);
    const index = store.index("by_scope");
    const cursorReq = index.openCursor(IDBKeyRange.only(normalizedScope));

    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };

    cursorReq.onerror = () =>
      reject(cursorReq.error ?? new Error("Failed to clear cached posts"));
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to clear cached posts"));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Clear cached posts transaction aborted"));
  });
}

export async function enqueueSyncItem(
  item: Omit<SyncQueueItem, "seq">,
  scope?: string,
): Promise<void> {
  const normalizedScope = normalizeScope(scope ?? item.userId);
  const db = await openOfflineDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, "readwrite");
    const record: Omit<QueuedSyncRecord, "seq"> = {
      ...item,
      scope: normalizedScope,
    };
    tx.objectStore(QUEUE_STORE).add(record);

    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to enqueue sync item"));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Enqueue sync item transaction aborted"));
  });
}

export async function getQueuedSyncItems(
  scope?: string,
): Promise<SyncQueueItem[]> {
  const normalizedScope = normalizeScope(scope);
  const db = await openOfflineDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, "readonly");
    const store = tx.objectStore(QUEUE_STORE);
    const index = store.index("by_scope");
    const req = index.getAll(IDBKeyRange.only(normalizedScope));

    req.onsuccess = () => {
      const records = (req.result as QueuedSyncRecord[]) ?? [];
      records.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
      const items: SyncQueueItem[] = records.map(
        ({ scope: _scope, ...item }) => item,
      );
      resolve(items);
    };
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

export async function clearQueuedSyncItems(scope?: string): Promise<void> {
  const normalizedScope = normalizeScope(scope);
  const db = await openOfflineDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, "readwrite");
    const store = tx.objectStore(QUEUE_STORE);
    const index = store.index("by_scope");
    const cursorReq = index.openCursor(IDBKeyRange.only(normalizedScope));

    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };

    cursorReq.onerror = () =>
      reject(cursorReq.error ?? new Error("Failed to clear queued sync items"));
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to clear queued sync items"));
    tx.onabort = () =>
      reject(
        tx.error ?? new Error("Clear queued sync items transaction aborted"),
      );
  });
}
