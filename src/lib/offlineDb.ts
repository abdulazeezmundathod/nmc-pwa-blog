import type { BlogPost, SyncQueueItem } from "../types/blog";

const DB_NAME = "nmc_pwa_blog_offline_db";
const DB_VERSION = 2;
const POSTS_STORE = "posts_cache";
const QUEUE_STORE = "sync_queue";
const SCOPE_INDEX = "by_scope";
const DEFAULT_SCOPE = "guest";

type ScopedStoreName = typeof POSTS_STORE | typeof QUEUE_STORE;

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

function assertNonEmptyId(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`Invalid ${label}: expected a non-empty string`);
  }
  return trimmed;
}

function assertValidSeq(seq: number): number {
  if (!Number.isSafeInteger(seq) || seq <= 0) {
    throw new Error(`Invalid sync queue sequence number: ${seq}`);
  }
  return seq;
}

function parseTimestamp(value?: string): number {
  if (!value) {
    return Number.NaN;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function comparePostsByCreatedAt(a: BlogPost, b: BlogPost): number {
  const aTime = parseTimestamp(a.createdAt);
  const bTime = parseTimestamp(b.createdAt);

  if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) {
    return aTime - bTime;
  }

  const dateDiff = (a.createdAt ?? "").localeCompare(b.createdAt ?? "");
  return dateDiff !== 0 ? dateDiff : a.id.localeCompare(b.id);
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB is not supported in this environment"));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onblocked = () => {
      reject(new Error("Offline database upgrade is blocked by another tab"));
    };

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const oldVersion = event.oldVersion;
      const upgradeTx = request.transaction;

      // Recreate posts_cache with a composite scope::id key to isolate user accounts.
      if (db.objectStoreNames.contains(POSTS_STORE)) {
        db.deleteObjectStore(POSTS_STORE);
      }
      const postsStore = db.createObjectStore(POSTS_STORE, {
        keyPath: "storageKey",
      });
      postsStore.createIndex(SCOPE_INDEX, "scope", { unique: false });

      // Auto-incrementing sequence preserves strict FIFO replay order for offline mutations.
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        const queueStore = db.createObjectStore(QUEUE_STORE, {
          keyPath: "seq",
          autoIncrement: true,
        });
        queueStore.createIndex(SCOPE_INDEX, "scope", { unique: false });
      } else if (oldVersion < 2 && upgradeTx) {
        const queueStore = upgradeTx.objectStore(QUEUE_STORE);
        if (!queueStore.indexNames.contains(SCOPE_INDEX)) {
          queueStore.createIndex(SCOPE_INDEX, "scope", { unique: false });
        }
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
      };
      resolve(db);
    };

    request.onerror = () => {
      reject(request.error ?? new Error("Failed to open offline database"));
    };
  });
}

function runReadByScope<TRecord>(
  storeName: ScopedStoreName,
  scope: string | undefined,
  errorMessage: string,
): Promise<TRecord[]> {
  const normalizedScope = normalizeScope(scope);

  return openOfflineDb().then(
    (db) =>
      new Promise<TRecord[]>((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const index = tx.objectStore(storeName).index(SCOPE_INDEX);
        const req = index.getAll(IDBKeyRange.only(normalizedScope));
        let records: TRecord[] = [];
        let settled = false;

        const fail = (err: unknown) => {
          if (settled) {
            return;
          }
          settled = true;
          db.close();
          reject(err instanceof Error ? err : new Error(errorMessage));
        };

        req.onsuccess = () => {
          records = (req.result as TRecord[]) ?? [];
        };
        req.onerror = () => fail(req.error ?? new Error(errorMessage));

        tx.oncomplete = () => {
          if (settled) {
            return;
          }
          settled = true;
          db.close();
          resolve(records);
        };
        tx.onerror = () =>
          fail(tx.error ?? new Error(`${errorMessage} (transaction failed)`));
        tx.onabort = () =>
          fail(tx.error ?? new Error(`${errorMessage} (transaction aborted)`));
      }),
  );
}

function deleteRecordsInStoreByScope(
  tx: IDBTransaction,
  storeName: ScopedStoreName,
  scope: string,
  errorMessage: string,
  onCleared?: (store: IDBObjectStore) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const store = tx.objectStore(storeName);
    const index = store.index(SCOPE_INDEX);
    const cursorReq = index.openCursor(IDBKeyRange.only(scope));

    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
        return;
      }

      onCleared?.(store);
      resolve();
    };

    cursorReq.onerror = () => {
      reject(cursorReq.error ?? new Error(errorMessage));
    };
  });
}

function runWriteTransaction(
  storeName: ScopedStoreName,
  errorMessage: string,
  execute: (db: IDBDatabase, tx: IDBTransaction) => Promise<void> | void,
): Promise<void> {
  return openOfflineDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        let settled = false;

        const fail = (err: unknown) => {
          if (settled) {
            return;
          }
          settled = true;
          db.close();
          reject(err instanceof Error ? err : new Error(errorMessage));
        };

        tx.oncomplete = () => {
          if (settled) {
            return;
          }
          settled = true;
          db.close();
          resolve();
        };
        tx.onerror = () => fail(tx.error ?? new Error(errorMessage));
        tx.onabort = () =>
          fail(tx.error ?? new Error(`${errorMessage} (transaction aborted)`));

        Promise.resolve(execute(db, tx)).catch(fail);
      }),
  );
}

export async function getCachedPosts(scope?: string): Promise<BlogPost[]> {
  const records = await runReadByScope<CachedPostRecord>(
    POSTS_STORE,
    scope,
    "Failed to read cached posts",
  );
  return records.map((record) => record.post).sort(comparePostsByCreatedAt);
}

export async function replaceCachedPosts(
  posts: BlogPost[],
  scope?: string,
): Promise<void> {
  const normalizedScope = normalizeScope(scope);

  await runWriteTransaction(
    POSTS_STORE,
    "Failed to replace cached posts",
    (_db, tx) =>
      deleteRecordsInStoreByScope(
        tx,
        POSTS_STORE,
        normalizedScope,
        "Failed to clear scoped post cache",
        (store) => {
          for (const post of posts) {
            const postId = assertNonEmptyId(post.id, "post.id");
            const record: CachedPostRecord = {
              storageKey: buildPostStorageKey(normalizedScope, postId),
              scope: normalizedScope,
              post,
            };
            store.put(record);
          }
        },
      ),
  );
}

export async function upsertCachedPost(
  post: BlogPost,
  scope?: string,
): Promise<void> {
  const normalizedScope = normalizeScope(scope);
  const postId = assertNonEmptyId(post.id, "post.id");

  await runWriteTransaction(
    POSTS_STORE,
    "Failed to upsert cached post",
    (_db, tx) => {
      const record: CachedPostRecord = {
        storageKey: buildPostStorageKey(normalizedScope, postId),
        scope: normalizedScope,
        post,
      };
      tx.objectStore(POSTS_STORE).put(record);
    },
  );
}

export async function deleteCachedPost(
  postId: string,
  scope?: string,
): Promise<void> {
  const normalizedScope = normalizeScope(scope);
  const normalizedPostId = assertNonEmptyId(postId, "postId");

  await runWriteTransaction(
    POSTS_STORE,
    "Failed to delete cached post",
    (_db, tx) => {
      tx.objectStore(POSTS_STORE).delete(
        buildPostStorageKey(normalizedScope, normalizedPostId),
      );
    },
  );
}

export async function clearCachedPosts(scope?: string): Promise<void> {
  const normalizedScope = normalizeScope(scope);

  await runWriteTransaction(
    POSTS_STORE,
    "Failed to clear cached posts",
    (_db, tx) =>
      deleteRecordsInStoreByScope(
        tx,
        POSTS_STORE,
        normalizedScope,
        "Failed to clear cached posts",
      ),
  );
}

export async function enqueueSyncItem(
  item: Omit<SyncQueueItem, "seq">,
  scope?: string,
): Promise<void> {
  const normalizedScope = normalizeScope(scope ?? item.userId);

  await runWriteTransaction(
    QUEUE_STORE,
    "Failed to enqueue sync item",
    (_db, tx) => {
      const record: Omit<QueuedSyncRecord, "seq"> = {
        ...item,
        scope: normalizedScope,
      };
      tx.objectStore(QUEUE_STORE).add(record);
    },
  );
}

export async function getQueuedSyncItems(
  scope?: string,
): Promise<SyncQueueItem[]> {
  const records = await runReadByScope<QueuedSyncRecord>(
    QUEUE_STORE,
    scope,
    "Failed to read queued sync items",
  );

  records.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));

  // Strip internal IndexedDB scope metadata before returning queue items to callers.
  return records.map(({ scope: _scope, ...item }) => item);
}

export async function removeQueuedSyncItem(seq: number): Promise<void> {
  const validSeq = assertValidSeq(seq);

  await runWriteTransaction(
    QUEUE_STORE,
    "Failed to remove queued sync item",
    (_db, tx) => {
      tx.objectStore(QUEUE_STORE).delete(validSeq);
    },
  );
}

export async function clearQueuedSyncItems(scope?: string): Promise<void> {
  const normalizedScope = normalizeScope(scope);

  await runWriteTransaction(
    QUEUE_STORE,
    "Failed to clear queued sync items",
    (_db, tx) =>
      deleteRecordsInStoreByScope(
        tx,
        QUEUE_STORE,
        normalizedScope,
        "Failed to clear queued sync items",
      ),
  );
}
