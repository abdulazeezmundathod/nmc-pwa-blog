import { useEffect, useState } from "react";
import type { BlogCategory, BlogPost, NewBlogPostInput } from "../types/blog";

interface PostEditorViewProps {
  editingPost?: BlogPost | null;
  onCreatePost: (input: NewBlogPostInput) => Promise<void> | void;
  onUpdatePost: (
    postId: string,
    input: NewBlogPostInput,
  ) => Promise<void> | void;
  onCancel: () => void;
}

const CATEGORIES: BlogCategory[] = ["Tech", "PWA", "Notes", "Life"];

export function PostEditorView({
  editingPost = null,
  onCreatePost,
  onUpdatePost,
  onCancel,
}: PostEditorViewProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<BlogCategory>("Tech");
  const [author, setAuthor] = useState("NMC Dev");
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (editingPost) {
      setTitle(editingPost.title);
      setCategory(editingPost.category);
      setAuthor(editingPost.author);
      setExcerpt(editingPost.excerpt);
      setContent(editingPost.content);
    } else {
      setTitle("");
      setCategory("Tech");
      setAuthor("NMC Dev");
      setExcerpt("");
      setContent("");
    }
    setErrorMessage(null);
  }, [editingPost]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const trimmedTitle = title.trim();
    const trimmedExcerpt = excerpt.trim();
    const trimmedContent = content.trim();
    const trimmedAuthor = author.trim() || "NMC Dev";

    if (!trimmedTitle || !trimmedContent) {
      setErrorMessage(
        "തലക്കെട്ടും (Title) പോസ്റ്റിന്റെ ഉള്ളടക്കവും (Content) നിർബന്ധമാണ്.",
      );
      return;
    }

    const autoExcerpt =
      trimmedExcerpt ||
      (trimmedContent.length > 130
        ? `${trimmedContent.slice(0, 130).trim()}...`
        : trimmedContent);

    const payload: NewBlogPostInput = {
      title: trimmedTitle,
      excerpt: autoExcerpt,
      content: trimmedContent,
      category,
      author: trimmedAuthor,
    };

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (editingPost) {
        await onUpdatePost(editingPost.id, payload);
      } else {
        await onCreatePost(payload);
      }
    } catch {
      setErrorMessage("പോസ്റ്റ് സേവ് ചെയ്യുന്നതിൽ പിശക് സംഭവിച്ചു.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-3xl px-4 pb-10 pt-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
              {editingPost ? "പോസ്റ്റ് എഡിറ്റ് ചെയ്യുക" : "പുതിയ ബ്ലോഗ് പോസ്റ്റ്"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {editingPost
                ? "മാറ്റങ്ങൾ വരുത്തിയ ശേഷം ക്ലൗഡിലേക്ക് അപ്‌ഡേറ്റ് ചെയ്യുക."
                : "കുറിപ്പുകൾ എഴുതി ക്ലൗഡിൽ പ്രസിദ്ധീകരിക്കുക."}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            ← തിരികെ
          </button>
        </div>

        {errorMessage && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
            {errorMessage}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="post-title"
              className="block text-xs font-semibold text-slate-700"
            >
              തലക്കെട്ട്
            </label>
            <input
              id="post-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="പോസ്റ്റിന്റെ തലക്കെട്ട് നൽകുക..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="post-category"
                className="block text-xs font-semibold text-slate-700"
              >
                വിഭാഗം
              </label>
              <select
                id="post-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as BlogCategory)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="post-author"
                className="block text-xs font-semibold text-slate-700"
              >
                എഴുതിയത്
              </label>
              <input
                id="post-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="NMC Dev"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="post-excerpt"
              className="block text-xs font-semibold text-slate-700"
            >
              ചുരുക്കവിവരണം (ഐച്ഛികം)
            </label>
            <input
              id="post-excerpt"
              type="text"
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              placeholder="ഒഴിഞ്ഞാൽ ഉള്ളടക്കത്തിൽ നിന്ന് സ്വയം തയ്യാറാക്കും..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="post-content"
              className="block text-xs font-semibold text-slate-700"
            >
              ഉള്ളടക്കം
            </label>
            <textarea
              id="post-content"
              rows={7}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="പോസ്റ്റിന്റെ പൂർണ്ണരൂപം ഇവിടെ എഴുതുക..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-6 text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:text-sm"
            >
              റദ്ദാക്കുക
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 sm:text-sm"
            >
              {isSubmitting
                ? "സേവ് ചെയ്യുന്നു..."
                : editingPost
                  ? "മാറ്റങ്ങൾ സേവ് ചെയ്യുക"
                  : "പോസ്റ്റ് പ്രസിദ്ധീകരിക്കുക"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
