import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BlogPost, PostConflict } from "../types/blog";
import { HomeView } from "./HomeView";

// Reusable fixture posts covering filtering, favorites, and authorship scenarios.
const samplePosts: BlogPost[] = [
  {
    id: "1",
    userId: "user-1",
    title: "React 19 Tips",
    excerpt: "React excerpt",
    content: "Full React content",
    category: "Tech",
    author: "NMC Dev",
    createdAt: "2026-05-01",
    updatedAt: "2026-05-01T00:00:00.000Z",
    isFavorite: true,
  },
  {
    id: "2",
    userId: "user-2",
    title: "Service Worker Cache",
    excerpt: "PWA excerpt",
    content: "Full PWA content",
    category: "PWA",
    author: "Azeez",
    createdAt: "2026-05-02",
    updatedAt: "2026-05-02T00:00:00.000Z",
    isFavorite: false,
  },
];

// Build conflict fixtures so each test can assert independent resolution flows.
function createConflict(id: string): PostConflict {
  return {
    id,
    postId: "1",
    localPost: { ...samplePosts[0], title: "Local Edited Title" },
    cloudPost: { ...samplePosts[0], title: "Cloud Edited Title" },
    detectedAt: "2026-06-10T12:00:00.000Z",
  };
}

function renderHomeView(
  overrides: Partial<Parameters<typeof HomeView>[0]> = {},
) {
  const props: Parameters<typeof HomeView>[0] = {
    posts: samplePosts,
    isOnline: true,
    pendingSyncCount: 0,
    isSyncingQueue: false,
    conflict: null,
    syncError: null,
    onResolveConflict: vi.fn(),
    onFlushQueue: vi.fn(),
    onRetryLoad: vi.fn(),
    onToggleFavorite: vi.fn(),
    onEditPost: vi.fn(),
    onDeletePost: vi.fn(),
    onOpenCreatePost: vi.fn(),
    ...overrides,
  };

  return {
    ...render(<HomeView {...props} />),
    props,
  };
}

describe("HomeView", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("filters posts by category, favorites, search query, and author", async () => {
    renderHomeView();

    expect(screen.getByText("React 19 Tips")).toBeInTheDocument();
    expect(screen.getByText("Service Worker Cache")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "PWA" }));
    expect(screen.queryByText("React 19 Tips")).not.toBeInTheDocument();
    expect(screen.getByText("Service Worker Cache")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "All" }));
    fireEvent.click(screen.getByRole("button", { name: /Favorites/i }));
    expect(screen.getByText("React 19 Tips")).toBeInTheDocument();
    expect(screen.queryByText("Service Worker Cache")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Favorites/i }));
    fireEvent.change(screen.getByPlaceholderText(/തലക്കെട്ടോ ഉള്ളടക്കമോ തിരയുക/i), {
      target: { value: "Azeez" },
    });
    expect(screen.getByText("Service Worker Cache")).toBeInTheDocument();
    expect(screen.queryByText("React 19 Tips")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /ഫിൽട്ടർ ക്ലിയർ ചെയ്യുക/i }),
    );
    await waitFor(() => {
      expect(screen.getByText("React 19 Tips")).toBeInTheDocument();
      expect(screen.getByText("Service Worker Cache")).toBeInTheDocument();
    });
  });

  it("renders offline banner and conflict resolution buttons when active", async () => {
    const onResolveConflict = vi.fn();

    renderHomeView({
      isOnline: false,
      pendingSyncCount: 2,
      conflict: createConflict("c-1"),
      isAuthenticated: true,
      onResolveConflict,
    });

    expect(await screen.findByText(/ഓഫ്‌ലൈൻ മോഡ്/i)).toBeInTheDocument();
    expect(screen.getByText(/Sync Conflict കണ്ടെത്തി/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Cloud പതിപ്പ് നിലനിർത്തുക/i }),
    );

    await waitFor(() => {
      expect(onResolveConflict).toHaveBeenCalledWith("cloud");
    });
  });

  it("guards sync flush and local force-apply when user is unauthenticated", async () => {
    renderHomeView({
      isOnline: true,
      pendingSyncCount: 1,
      conflict: createConflict("c-2"),
      isAuthenticated: false,
    });

    expect(
      await screen.findByText(/സിങ്ക് ചെയ്യാൻ Sign in ചെയ്യുക/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /ഇപ്പോൾ സിങ്ക് ചെയ്യുക/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /എന്റെ മാറ്റം Force Apply ചെയ്യുക/i }),
    ).toBeDisabled();
  });
});
