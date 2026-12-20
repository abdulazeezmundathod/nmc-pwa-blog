import type { BlogView } from "../types/blog";

interface BlogNavbarProps {
  activeView: BlogView;
  postCount: number;
  onSelectView: (view: BlogView) => void;
  isRecoveryActive?: boolean;
}

export function BlogNavbar({
  activeView,
  postCount,
  onSelectView,
  isRecoveryActive = false,
}: BlogNavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:py-3.5">
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg">
            NMC PWA Blog
          </h1>
          <p className="truncate text-[11px] text-slate-500 sm:text-xs">
            ആകെ പോസ്റ്റുകൾ: {postCount} · Offline-First PWA
          </p>
        </div>

        <nav
          aria-label="പ്രധാന നാവിഗേഷൻ"
          className="flex shrink-0 items-center gap-1.5 sm:gap-2"
        >
          <button
            type="button"
            aria-current={
              !isRecoveryActive && activeView === "home" ? "page" : undefined
            }
            onClick={() => onSelectView("home")}
            className={`rounded-xl px-3 py-2 text-xs font-semibold transition sm:px-3.5 sm:text-sm ${
              !isRecoveryActive && activeView === "home"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Home
          </button>
          <button
            type="button"
            aria-current={
              !isRecoveryActive && activeView === "post" ? "page" : undefined
            }
            onClick={() => onSelectView("post")}
            className={`rounded-xl px-3 py-2 text-xs font-semibold transition sm:px-3.5 sm:text-sm ${
              !isRecoveryActive && activeView === "post"
                ? "bg-blue-600 text-white shadow-sm"
                : "bg-blue-50 text-blue-700 hover:bg-blue-100"
            }`}
          >
            New Post
          </button>
        </nav>
      </div>
    </header>
  );
}
