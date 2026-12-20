import { describe, expect, it } from "vitest";
import type { BlogPost } from "../types/blog";
import {
  mapRowToPost,
  normalizeCategory,
  type PostRow,
  sortPostsOldestFirst,
} from "./postMapper";

describe("postMapper", () => {
  it("normalizes valid categories and falls back to Notes for unknown values", () => {
    expect(normalizeCategory("Tech")).toBe("Tech");
    expect(normalizeCategory("PWA")).toBe("PWA");
    expect(normalizeCategory("Notes")).toBe("Notes");
    expect(normalizeCategory("Life")).toBe("Life");
    expect(normalizeCategory("UnknownCategory")).toBe("Notes");
  });

  it("maps a database PostRow to BlogPost with fallback timestamps and ownership fields", () => {
    const row: PostRow = {
      id: "post-1",
      user_id: "  user-123  ",
      title: "Offline First Guide",
      excerpt: "How IndexedDB works",
      content: "Full content here",
      category: "PWA",
      author: "NMC Dev",
      created_at: "2026-05-01",
      updated_at: null,
      is_favorite: null,
    };

    const mapped = mapRowToPost(row);
    expect(mapped).toEqual({
      id: "post-1",
      userId: "user-123",
      title: "Offline First Guide",
      excerpt: "How IndexedDB works",
      content: "Full content here",
      category: "PWA",
      author: "NMC Dev",
      createdAt: "2026-05-01",
      updatedAt: "2026-05-01",
      isFavorite: false,
    });
  });

  it("normalizes blank or missing user_id and applies safe string fallbacks", () => {
    const row: PostRow = {
      id: "post-blank",
      user_id: "   ",
      title: "",
      excerpt: "",
      content: "",
      category: "Invalid",
      author: "",
      created_at: "",
      updated_at: undefined,
      is_favorite: true,
    };

    const mapped = mapRowToPost(row);
    expect(mapped.userId).toBeUndefined();
    expect(mapped.category).toBe("Notes");
    expect(mapped.author).toBe("NMC Dev");
    expect(mapped.createdAt).toBe("");
    expect(mapped.updatedAt).toBe("");
    expect(mapped.isFavorite).toBe(true);
  });

  it("sorts posts oldest first without mutating the original array", () => {
    const p1: BlogPost = {
      id: "post-b",
      userId: "user-1",
      title: "Second on same day",
      excerpt: "",
      content: "",
      category: "Tech",
      author: "NMC Dev",
      createdAt: "2026-05-10",
      updatedAt: "2026-05-10",
      isFavorite: false,
    };
    const p2: BlogPost = {
      id: "post-a",
      userId: "user-1",
      title: "First on same day",
      excerpt: "",
      content: "",
      category: "Tech",
      author: "NMC Dev",
      createdAt: "2026-05-10",
      updatedAt: "2026-05-10",
      isFavorite: true,
    };
    const p3: BlogPost = {
      id: "post-earlier",
      userId: "user-2",
      title: "Earlier post",
      excerpt: "",
      content: "",
      category: "Notes",
      author: "NMC Dev",
      createdAt: "2026-05-01",
      updatedAt: "2026-05-01",
      isFavorite: false,
    };

    const original = [p1, p2, p3];
    const sorted = sortPostsOldestFirst(original);

    expect(sorted.map((p) => p.id)).toEqual([
      "post-earlier",
      "post-a",
      "post-b",
    ]);
    expect(original.map((p) => p.id)).toEqual([
      "post-b",
      "post-a",
      "post-earlier",
    ]);
  });
});
