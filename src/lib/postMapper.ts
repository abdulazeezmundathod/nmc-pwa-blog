import type { BlogCategory, BlogPost } from "../types/blog";

export interface PostRow {
  id: string;
  // Optional until all database queries and fixtures project user_id.
  user_id?: string | null;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  author: string;
  created_at: string;
  updated_at?: string | null;
  is_favorite: boolean | null;
}

const VALID_CATEGORIES: BlogCategory[] = ["Tech", "PWA", "Notes", "Life"];

export function normalizeCategory(raw: string): BlogCategory {
  return VALID_CATEGORIES.includes(raw as BlogCategory)
    ? (raw as BlogCategory)
    : "Notes";
}

export function mapRowToPost(row: PostRow): BlogPost {
  const createdAt = row.created_at;
  const updatedAt = row.updated_at || createdAt;

  return {
    id: row.id,
    userId: row.user_id ?? undefined,
    title: row.title,
    excerpt: row.excerpt,
    content: row.content,
    category: normalizeCategory(row.category),
    author: row.author,
    createdAt,
    updatedAt,
    isFavorite: Boolean(row.is_favorite),
  };
}

export function sortPostsOldestFirst(list: BlogPost[]): BlogPost[] {
  return [...list].sort((a, b) => {
    const dateDiff = a.createdAt.localeCompare(b.createdAt);
    return dateDiff !== 0 ? dateDiff : a.id.localeCompare(b.id);
  });
}
