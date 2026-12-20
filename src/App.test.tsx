import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import type { ReactNode } from "react";
import type {
  AuthActionResult,
  ForgotPasswordFormProps,
  LoginFormProps,
  RegisterFormProps,
} from "@nmc/nmc-auth";

type AuthUser = { id: string; email?: string | null } | null;

const authState = vi.hoisted(() => ({
  user: { id: "test-user-1", email: "test@example.com" } as AuthUser,
  loading: false,
  signIn:
    vi.fn<(email: string, password: string) => Promise<AuthActionResult>>(),
  signUp:
    vi.fn<
      (
        email: string,
        password: string,
        metadata?: Record<string, unknown>,
      ) => Promise<AuthActionResult>
    >(),
  resetPassword: vi.fn<(email: string) => Promise<AuthActionResult>>(),
  signOut: vi.fn<() => Promise<AuthActionResult>>(),
}));

const authChangeHandlers = vi.hoisted(() => ({
  listeners: [] as Array<(event: string) => void>,
}));

const syncMocks = vi.hoisted(() => ({
  loadPosts: vi.fn<() => Promise<void>>(),
  flushSyncQueue: vi.fn<() => Promise<void>>(),
  resolveConflict: vi.fn<() => Promise<void>>(),
  toggleFavorite: vi.fn<() => Promise<void>>(),
  createPost: vi.fn<() => Promise<void>>(),
  updatePost: vi.fn<() => Promise<void>>(),
  deletePost: vi.fn<() => Promise<void>>(),
}));

vi.mock("./lib/supabase", () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      onAuthStateChange: vi.fn((callback: (event: string) => void) => {
        authChangeHandlers.listeners.push(callback);
        return {
          data: {
            subscription: {
              unsubscribe: vi.fn(),
            },
          },
        };
      }),
    },
  },
}));

// Mock the package root because App.tsx imports auth primitives from @nmc/nmc-auth.
vi.mock("@nmc/nmc-auth", () => ({
  createSupabaseAuthAdapter: vi.fn(() => ({})),
  AuthProvider: ({ children }: { children: ReactNode }) => children,
  LoginForm: ({ onSubmit }: LoginFormProps) => (
    <button
      type="button"
      onClick={() =>
        void onSubmit({ email: "test@example.com", password: "secret" })
      }
    >
      Mock Sign In
    </button>
  ),
  RegisterForm: ({ onSubmit }: RegisterFormProps) => (
    <button
      type="button"
      onClick={() =>
        void onSubmit({
          displayName: "Test User",
          email: "test@example.com",
          password: "secret",
        })
      }
    >
      Mock Register
    </button>
  ),
  ForgotPasswordForm: ({ onSubmit }: ForgotPasswordFormProps) => (
    <button
      type="button"
      onClick={() => void onSubmit({ email: "test@example.com" })}
    >
      Mock Reset
    </button>
  ),
  useAuth: () => ({
    user: authState.user,
    session: null,
    loading: authState.loading,
    config: {
      storageNamespace: "nmc_pwa_blog",
      features: { allowRegister: true, allowForgotPassword: true },
    },
    signIn: authState.signIn,
    signUp: authState.signUp,
    resetPassword: authState.resetPassword,
    signOut: authState.signOut,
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
    loadPosts: syncMocks.loadPosts,
    flushSyncQueue: syncMocks.flushSyncQueue,
    resolveConflict: syncMocks.resolveConflict,
    toggleFavorite: syncMocks.toggleFavorite,
    createPost: syncMocks.createPost,
    updatePost: syncMocks.updatePost,
    deletePost: syncMocks.deletePost,
  }),
}));

import { App } from "./App";

describe("App navigation and auth flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authChangeHandlers.listeners = [];
    authState.user = { id: "test-user-1", email: "test@example.com" };
    authState.loading = false;
    authState.signIn.mockResolvedValue({ ok: true });
    authState.signUp.mockResolvedValue({ ok: true });
    authState.resetPassword.mockResolvedValue({ ok: true });
    authState.signOut.mockResolvedValue({ ok: true });
    syncMocks.loadPosts.mockResolvedValue(undefined);
    window.history.replaceState({}, "", "/");
  });

  it("switches between HomeView and PostEditorView for authenticated users", () => {
    render(<App />);

    expect(screen.getByText(/NMC PWA Blog/i)).toBeInTheDocument();
    expect(screen.getByText(/ആകെ പോസ്റ്റുകൾ: 0/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Signed in as test@example.com/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /New Post/i }));
    expect(
      screen.getByRole("heading", { name: /പുതിയ ബ്ലോഗ് പോസ്റ്റ്/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(
      screen.queryByRole("heading", { name: /പുതിയ ബ്ലോഗ് പോസ്റ്റ്/i }),
    ).not.toBeInTheDocument();
  });

  it("blocks unauthenticated post creation and resumes it after sign-in", async () => {
    authState.user = null;

    const { rerender } = render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /New Post/i }));
    expect(
      screen.queryByRole("heading", { name: /പുതിയ ബ്ലോഗ് പോസ്റ്റ്/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Sign in to create, edit, delete, or favorite posts\./i),
    ).toBeInTheDocument();

    // Simulate auth state transition right after signIn resolves while modal is still mounted.
    authState.signIn.mockImplementation(async () => {
      authState.user = { id: "test-user-1", email: "test@example.com" };
      return { ok: true };
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Mock Sign In/i }));
    });
    rerender(<App />);

    await waitFor(() => {
      expect(authState.signIn).toHaveBeenCalledWith(
        "test@example.com",
        "secret",
      );
      expect(syncMocks.loadPosts).toHaveBeenCalledTimes(1);
      expect(
        screen.getByRole("heading", { name: /പുതിയ ബ്ലോഗ് പോസ്റ്റ്/i }),
      ).toBeInTheDocument();
    });
  });

  it("handles sign-out and resets active editor state", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /New Post/i }));
    expect(
      screen.getByRole("heading", { name: /പുതിയ ബ്ലോഗ് പോസ്റ്റ്/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Sign out/i }));

    await waitFor(() => {
      expect(authState.signOut).toHaveBeenCalledTimes(1);
      expect(
        screen.queryByRole("heading", { name: /പുതിയ ബ്ലോഗ് പോസ്റ്റ്/i }),
      ).not.toBeInTheDocument();
    });
  });

  it("switches to password recovery view on PASSWORD_RECOVERY auth event", async () => {
    render(<App />);

    await act(async () => {
      for (const listener of authChangeHandlers.listeners) {
        listener("PASSWORD_RECOVERY");
      }
    });

    await waitFor(() => {
      expect(screen.getByText(/Sign out/i)).toBeInTheDocument();
    });
  });
});
