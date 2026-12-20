import { useState } from "react";
import type { PostConflict } from "../types/blog";

interface SyncStatusBannersProps {
  conflict: PostConflict | null;
  isOnline: boolean;
  pendingSyncCount: number;
  isSyncingQueue: boolean;
  syncError: string | null;
  isAuthenticated?: boolean;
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
  isAuthenticated = true,
  onResolveConflict,
  onFlushQueue,
  onRetryLoad,
}: SyncStatusBannersProps) {
  const [isResolvingConflict, setIsResolvingConflict] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  const handleResolve = async (choice: "cloud" | "local") => {
    if (isResolvingConflict) return;
    setIsResolvingConflict(true);
    try {
      await onResolveConflict(choice);
    } finally {
      setIsResolvingConflict(false);
    }
  };

  const handleRetry = async () => {
    if (isRetrying) return;
    setIsRetrying(true);
    try {
      await onRetryLoad();
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <div className="space-y-2.5">
      {conflict && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 shadow-sm"
        >
          <p className="font-bold">
            Sync Conflict കണ്ടെത്തി: &ldquo;{conflict.cloudPost.title}&rdquo;
          </p>
          <p className="mt-1 text-amber-800">
            നിങ്ങൾ മാറ്റം വരുത്തിയതിനിടയിൽ ക്ലൗഡിലും ഈ പോസ്റ്റ് അപ്‌ഡേറ്റ് ആയിട്ടുണ്ട് (Cloud
            അപ്‌ഡേറ്റ്: {conflict.cloudPost.updatedAt}). ഏത് പതിപ്പാണ് നിലനിർത്തേണ്ടതെന്ന്
            തിരഞ്ഞെടുക്കുക:
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isResolvingConflict}
              onClick={() => void handleResolve("cloud")}
              className="rounded-xl bg-amber-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
            >
              Cloud പതിപ്പ് നിലനിർത്തുക
            </button>
            <button
              type="button"
              disabled={isResolvingConflict || !isAuthenticated}
              onClick={() => void handleResolve("local")}
              className="rounded-xl border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
            >
              എന്റെ മാറ്റം Force Apply ചെയ്യുക
            </button>
          </div>
        </div>
      )}

      {(!isOnline || pendingSyncCount > 0) && (
        <div
          role="status"
          aria-live="polite"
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
                  : isAuthenticated
                    ? `${pendingSyncCount} മാറ്റങ്ങൾ ക്ലൗഡിലേക്ക് സിങ്ക് ചെയ്യാൻ ബാക്കിയുണ്ട്.`
                    : `${pendingSyncCount} മാറ്റങ്ങൾ ക്യൂവിൽ ഉണ്ട്. സിങ്ക് ചെയ്യാൻ Sign in ചെയ്യുക.`}
            </span>
          </div>
          {isOnline &&
            pendingSyncCount > 0 &&
            !isSyncingQueue &&
            isAuthenticated && (
              <button
                type="button"
                onClick={() => void onFlushQueue()}
                className="shrink-0 rounded-lg bg-blue-100 px-2.5 py-1 font-semibold hover:bg-blue-200"
              >
                ഇപ്പോൾ സിങ്ക് ചെയ്യുക
              </button>
            )}
        </div>
      )}

      {syncError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700"
        >
          <span>{syncError}</span>
          <button
            type="button"
            disabled={isRetrying}
            onClick={() => void handleRetry()}
            className="shrink-0 rounded-lg bg-red-100 px-2.5 py-1 font-semibold hover:bg-red-200 disabled:opacity-50"
          >
            {isRetrying ? "ലോഡ് ചെയ്യുന്നു..." : "വീണ്ടും ശ്രമിക്കുക"}
          </button>
        </div>
      )}
    </div>
  );
}
