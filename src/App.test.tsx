import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "./App";
import "@testing-library/jest-dom/vitest";

vi.mock("./hooks/useCloudBlogSync", () => ({
  useCloudBlogSync: () => ({
    posts: [],
    isLoadingPosts: false,
    syncError: null,
    pendingSyncCount: 0,
    isSyncingQueue: false,
    conflict: null,
    isOnline: true,
    loadPosts: vi.fn(),
    flushSyncQueue: vi.fn(),
    resolveConflict: vi.fn(),
    toggleFavorite: vi.fn(),
    createPost: vi.fn(),
    updatePost: vi.fn(),
    deletePost: vi.fn(),
  }),
}));

describe("App navigation", () => {
  it("switches between HomeView and PostEditorView via navbar buttons", () => {
    render(<App />);

    expect(screen.getByText(/NMC PWA Blog/i)).toBeInTheDocument();
    expect(screen.getByText(/ആകെ പോസ്റ്റുകൾ: 0/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /\+ പുതിയ പോസ്റ്റ്/i }));
    expect(
      screen.getByRole("heading", { name: /പുതിയ ബ്ലോഗ് പോസ്റ്റ്/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(
      screen.queryByRole("heading", { name: /പുതിയ ബ്ലോഗ് പോസ്റ്റ്/i }),
    ).not.toBeInTheDocument();
  });
});
