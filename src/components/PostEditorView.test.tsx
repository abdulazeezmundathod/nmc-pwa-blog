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

  it("submits a new post with auto-generated excerpt when excerpt is empty", async () => {
    const onCreatePost = vi.fn().mockResolvedValue(undefined);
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
      target: { value: "My First PWA Post" },
    });
    fireEvent.change(screen.getByLabelText(/ഉള്ളടക്കം/i), {
      target: { value: "Short content body" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: /പോസ്റ്റ് പ്രസിദ്ധീകരിക്കുക/i }),
    );

    await waitFor(() => {
      expect(onCreatePost).toHaveBeenCalledWith({
        title: "My First PWA Post",
        excerpt: "Short content body",
        content: "Short content body",
        category: "Tech",
        author: "NMC Dev",
      });
    });
  });

  it("populates fields and calls onUpdatePost when editing an existing post", async () => {
    const existing: BlogPost = {
      id: "post-99",
      title: "Old Title",
      excerpt: "Old Excerpt",
      content: "Old Content",
      category: "Notes",
      author: "Azeez",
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
        author: "Azeez",
      });
    });
  });
});
