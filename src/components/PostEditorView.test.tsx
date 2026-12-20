import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BlogPost } from "../types/blog";
import { PostEditorView } from "./PostEditorView";

describe("PostEditorView", () => {
  it("shows a validation error when title or content is missing", async () => {
    const onCreatePost = vi.fn();
    const onUpdatePost = vi.fn();
    const onCancel = vi.fn();

    render(
      <PostEditorView
        onCreatePost={onCreatePost}
        onUpdatePost={onUpdatePost}
        onCancel={onCancel}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /പോസ്റ്റ് പ്രസിദ്ധീകരിക്കുക/i }),
    );

    expect(
      await screen.findByText(
        /തലക്കെട്ടും \(Title\) പോസ്റ്റിന്റെ ഉള്ളടക്കവും \(Content\) നിർബന്ധമാണ്\./i,
      ),
    ).toBeInTheDocument();
    expect(onCreatePost).not.toHaveBeenCalled();
  });

  it("submits a new post with auto-generated excerpt and prevents duplicate submits", async () => {
    let resolveCreate: (() => void) | undefined;
    const onCreatePost = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveCreate = resolve;
        }),
    );
    const onUpdatePost = vi.fn();
    const onCancel = vi.fn();

    render(
      <PostEditorView
        onCreatePost={onCreatePost}
        onUpdatePost={onUpdatePost}
        onCancel={onCancel}
      />,
    );

    fireEvent.change(screen.getByLabelText(/തലക്കെട്ട്/i), {
      target: { value: "  My First PWA Post  " },
    });
    fireEvent.change(screen.getByLabelText(/ഉള്ളടക്കം/i), {
      target: { value: "Short content body" },
    });

    const submitButton = screen.getByRole("button", {
      name: /പോസ്റ്റ് പ്രസിദ്ധീകരിക്കുക/i,
    });
    fireEvent.click(submitButton);
    fireEvent.click(submitButton);

    expect(onCreatePost).toHaveBeenCalledTimes(1);
    expect(onCreatePost).toHaveBeenCalledWith({
      title: "My First PWA Post",
      excerpt: "Short content body",
      content: "Short content body",
      category: "Tech",
      author: "NMC Dev",
    });

    resolveCreate?.();
    await waitFor(() => {
      expect(submitButton).not.toBeDisabled();
    });
  });

  it("truncates long auto-generated excerpts to 130 characters with ellipsis", async () => {
    const onCreatePost = vi.fn().mockResolvedValue(undefined);
    const longContent = "A".repeat(160);

    render(
      <PostEditorView
        onCreatePost={onCreatePost}
        onUpdatePost={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/തലക്കെട്ട്/i), {
      target: { value: "Long Post" },
    });
    fireEvent.change(screen.getByLabelText(/ഉള്ളടക്കം/i), {
      target: { value: longContent },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /പോസ്റ്റ് പ്രസിദ്ധീകരിക്കുക/i }),
    );

    await waitFor(() => {
      expect(onCreatePost).toHaveBeenCalledWith({
        title: "Long Post",
        excerpt: `${"A".repeat(130)}...`,
        content: longContent,
        category: "Tech",
        author: "NMC Dev",
      });
    });
  });

  it("populates fields, falls back blank author, and calls onUpdatePost when editing", async () => {
    const existing: BlogPost = {
      id: "post-99",
      userId: "user-1",
      title: "Old Title",
      excerpt: "Old Excerpt",
      content: "Old Content",
      category: "Notes",
      author: "   ",
      createdAt: "2026-05-01",
      updatedAt: "2026-05-01T00:00:00.000Z",
      isFavorite: false,
    };

    const onCreatePost = vi.fn();
    const onUpdatePost = vi.fn().mockResolvedValue(undefined);
    const onCancel = vi.fn();

    render(
      <PostEditorView
        editingPost={existing}
        onCreatePost={onCreatePost}
        onUpdatePost={onUpdatePost}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByLabelText(/എഴുതിയത്/i)).toHaveValue("NMC Dev");

    fireEvent.change(screen.getByLabelText(/തലക്കെട്ട്/i), {
      target: { value: "Updated Title" },
    });
    fireEvent.click(screen.getByRole("button", { name: /മാറ്റങ്ങൾ സേവ് ചെയ്യുക/i }));

    await waitFor(() => {
      expect(onUpdatePost).toHaveBeenCalledWith("post-99", {
        title: "Updated Title",
        excerpt: "Old Excerpt",
        content: "Old Content",
        category: "Notes",
        author: "NMC Dev",
      });
    });
  });

  it("displays an error message when saving rejects and supports cancel", async () => {
    const onCreatePost = vi.fn().mockRejectedValue(new Error("Network error"));
    const onCancel = vi.fn();

    render(
      <PostEditorView
        onCreatePost={onCreatePost}
        onUpdatePost={vi.fn()}
        onCancel={onCancel}
      />,
    );

    fireEvent.change(screen.getByLabelText(/തലക്കെട്ട്/i), {
      target: { value: "Failing Post" },
    });
    fireEvent.change(screen.getByLabelText(/ഉള്ളടക്കം/i), {
      target: { value: "Body" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /പോസ്റ്റ് പ്രസിദ്ധീകരിക്കുക/i }),
    );

    expect(
      await screen.findByText(/പോസ്റ്റ് സേവ് ചെയ്യുന്നതിൽ പിശക് സംഭവിച്ചു\./i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /റദ്ദാക്കുക/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
