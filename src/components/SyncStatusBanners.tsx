import type { PostConflict } from "../types/blog";

interface SyncStatusBannersProps {
  conflict: PostConflict | null;
  isOnline: boolean;
  pendingSyncCount: number;
  isSyncingQueue: boolean;
  syncError: string | null;
  onResolveConflict: (choice: "cloud" | "local") => Promise<void> | void;
  onFlushQueue: () => Promise<void> | void;
  onRetryLoad: () => Promise<void> | void;
}

export function SyncStatusBanners({
  conflict,
  isOnline,
  pendingSyncCount,
  isSyncingQueue,
  syncError,
  onResolveConflict,
  onFlushQueue,
  onRetryLoad,
}: SyncStatusBannersProps) {
  return (
    <>
      {conflict && (
        <div className="mx-auto mt-3 max-w-3xl px-4">
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 shadow-sm">
            <p className="font-bold">
              Sync Conflict കണ്ടെത്തി: &ldquo;{conflict.cloudPost.title}&rdquo;
            </p>
            <p className="mt-1 text-amber-800">
              നിങ്ങൾ മാറ്റം വരുത്തിയതിനിടയിൽ ക്ലൗഡിലും ഈ പോസ്റ്റ് അപ്‌ഡേറ്റ് ആയിട്ടുണ്ട് (Cloud
              അപ്‌ഡേറ്റ്: {conflict.cloudPost.updatedAt}). ഏത് പതിപ്പാണ്
              നിലനിർത്തേണ്ടതെന്ന് തിരഞ്ഞെടുക്കുക:
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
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
        </div>
      )}

      {(!isOnline || pendingSyncCount > 0) && (
        <div className="sticky top-[64px] z-20 mx-auto max-w-3xl px-4 pt-2.5 sm:top-[72px]">
          <div
            className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2 text-xs font-medium shadow-sm backdrop-blur ${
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
        </div>
      )}

      {syncError && (
        <div className="mx-auto mt-3 max-w-3xl px-4">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => void onRetryLoad()}
              className="rounded-lg bg-red-100 px-2.5 py-1 font-semibold hover:bg-red-200"
            >
              വീണ്ടും ശ്രമിക്കുക
            </button>
          </div>
        </div>
      )}
    </>
  );
}
