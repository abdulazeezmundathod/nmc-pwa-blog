export type BlogView = "home" | "post";

export type BlogCategory = "Tech" | "PWA" | "Notes" | "Life";

export interface BlogPost {
  id: string;
  title: string;
  excerpt: string;
  content: string;
  category: BlogCategory;
  author: string;
  createdAt: string;
  updatedAt: string;
  isFavorite: boolean;
}

export interface NewBlogPostInput {
  title: string;
  excerpt: string;
  content: string;
  category: BlogCategory;
  author: string;
}

export type SyncActionType =
  "CREATE_POST" | "UPDATE_POST" | "TOGGLE_FAVORITE" | "DELETE_POST";

export interface SyncQueueItem {
  seq?: number;
  id: string;
  type: SyncActionType;
  postId: string;
  baseUpdatedAt?: string;
  clientUpdatedAt: string;
  payload?: Partial<BlogPost>;
  createdAt: string;
}

export interface PostConflict {
  id: string;
  postId: string;
  localPost: BlogPost;
  cloudPost: BlogPost;
  detectedAt: string;
}
