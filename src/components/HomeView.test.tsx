import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BlogPost, PostConflict } from "../types/blog";
import { HomeView } from "./HomeView";

const samplePosts: BlogPost[] = [
  {
    id: "1",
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
    title: "Service Worker Cache",
    excerpt: "PWA excerpt",
    content: "Full PWA content",
    category: "PWA",
    author: "NMC Dev",
    createdAt: "2026-05-02",
    updatedAt: "2026-05-02T00:00:00.000Z",
    isFavorite: false,
  },
];

describe("HomeView", () => {
  it("filters posts by category, favorites, and search query", () => {
    render(
      <HomeView
        posts={samplePosts}
        isOnline={true}
        pendingSyncCount={0}
        isSyncingQueue={false}
        conflict={null}
        syncError={null}
        onResolveConflict={vi.fn()}
        onFlushQueue={vi.fn()}
        onRetryLoad={vi.fn()}
        onToggleFavorite={vi.fn()}
        onEditPost={vi.fn()}
        onDeletePost={vi.fn()}
        onOpenCreatePost={vi.fn()}
      />,
    );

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
      target: { value: "Service Worker" },
    });
    expect(screen.getByText("Service Worker Cache")).toBeInTheDocument();
    expect(screen.queryByText("React 19 Tips")).not.toBeInTheDocument();
  });

  it("renders offline banner and conflict resolution buttons when active", () => {
    const conflict: PostConflict = {
      id: "c-1",
      postId: "1",
      localPost: { ...samplePosts[0], title: "Local Edited Title" },
      cloudPost: { ...samplePosts[0], title: "Cloud Edited Title" },
      detectedAt: "2026-06-10T12:00:00.000Z",
    };
    const onResolveConflict = vi.fn();

    render(
      <HomeView
        posts={samplePosts}
        isOnline={false}
        pendingSyncCount={2}
        isSyncingQueue={false}
        conflict={conflict}
        syncError={null}
        onResolveConflict={onResolveConflict}
        onFlushQueue={vi.fn()}
        onRetryLoad={vi.fn()}
        onToggleFavorite={vi.fn()}
        onEditPost={vi.fn()}
        onDeletePost={vi.fn()}
        onOpenCreatePost={vi.fn()}
      />,
    );

    expect(screen.getByText(/ഓഫ്‌ലൈൻ മോഡ്/i)).toBeInTheDocument();
    expect(screen.getByText(/Sync Conflict കണ്ടെത്തി/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Cloud പതിപ്പ് നിലനിർത്തുക/i }),
    );
    expect(onResolveConflict).toHaveBeenCalledWith("cloud");
  });
});
