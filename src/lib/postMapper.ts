import type { BlogCategory, BlogPost } from "../types/blog";

export interface PostRow {
  id: string;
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

const DEFAULT_AUTHOR = "NMC Dev";

const VALID_CATEGORIES: readonly BlogCategory[] = [
  "Tech",
  "PWA",
  "Notes",
  "Life",
];

function normalizeOptionalString(rawValue: unknown): string | undefined {
  if (typeof rawValue !== "string") {
    return undefined;
  }

  const trimmed = rawValue.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function normalizeCategory(raw: string): BlogCategory {
  const normalized = raw.trim();
  return VALID_CATEGORIES.includes(normalized as BlogCategory)
    ? (normalized as BlogCategory)
    : "Notes";
}

export function mapRowToPost(row: PostRow): BlogPost {
  const createdAt = row.created_at.trim();
  const updatedAt = normalizeOptionalString(row.updated_at) ?? createdAt;
  const userId = normalizeOptionalString(row.user_id);
  const author = normalizeOptionalString(row.author) ?? DEFAULT_AUTHOR;

  // Omit userId when absent so object equality tests stay deterministic.
  return {
    id: row.id,
    ...(userId !== undefined ? { userId } : {}),
    title: row.title,
    excerpt: row.excerpt,
    content: row.content,
    category: normalizeCategory(row.category),
    author,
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
