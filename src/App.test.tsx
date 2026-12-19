import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

const authState = vi.hoisted(() => ({
  user: { id: "test-user-1", email: "test@example.com" } as {
    id: string;
    email: string;
  } | null,
  loading: false,
  signOut: vi.fn<() => Promise<void>>(),
}));

vi.mock("@nmc/nmc-auth/ui", () => ({
  AuthProvider: ({ children }: { children: unknown }) => children,
  AuthForms: () => null,
  useAuth: () => ({
    user: authState.user,
    session: null,
    loading: authState.loading,
    error: null,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: authState.signOut,
    resetPassword: vi.fn(),
    clearError: vi.fn(),
  }),
}));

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

import { App } from "./App";

describe("App navigation", () => {
  beforeEach(() => {
    authState.user = { id: "test-user-1", email: "test@example.com" };
    authState.loading = false;
    authState.signOut = vi
      .fn<() => Promise<void>>()
      .mockResolvedValue(undefined);
  });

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

  it("blocks unauthenticated post creation and displays the sign-in notice", () => {
    authState.user = null;

    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /\+ പുതിയ പോസ്റ്റ്/i }));
    expect(
      screen.queryByRole("heading", { name: /പുതിയ ബ്ലോഗ് പോസ്റ്റ്/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Sign in to create, edit, delete, or favorite posts\./i),
    ).toBeInTheDocument();
  });
});
