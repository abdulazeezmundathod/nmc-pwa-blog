# NMC PWA Blog (`nmc-pwa-blog`)

An offline-first Progressive Web App (PWA) blog built with **React**, **TypeScript**, **Tailwind CSS v4**, **Vite**, and **Supabase**. Posts are cached locally per user/guest scope in **IndexedDB**, mutations made offline are queued in FIFO order and flushed automatically when connectivity returns with ownership checks, and concurrent edits between local changes and cloud updates are detected with interactive conflict resolution.

- **Live Deployment:** `https://nmc-pwa-blog.abdulazeezmundathod.workers.dev`
- **Repository:** `https://github.com/abdulazeezmundathod/nmc-pwa-blog`
- **Release Notes:** See [CHANGELOG.md](./CHANGELOG.md).

---

## Features

- **Authentication & Password Recovery:** Integrates `@nmc/nmc-auth` and Supabase Auth with public reading, sign-in gating for write/favorite/delete actions, pending action resume after login, session-epoch guards, auth-aware sync/conflict banner guards, and a `/reset-password` recovery flow (`ResetPasswordView`) that verifies an active recovery session before updating the password.
- **Scoped Offline-First Storage (IndexedDB):** Caches blog posts (`posts_cache`) and persists offline mutations (`sync_queue`) in the `nmc_pwa_blog_offline_db` (v2) database isolated by `guest` or `userId` scope, with `onblocked`/`onversionchange` handling, connection cleanup, and account-switch/sign-out cleanup.
- **Automatic & Manual Cloud Sync:** Queues `CREATE_POST`, `UPDATE_POST`, `TOGGLE_FAVORITE`, and `DELETE_POST` actions scoped to the active user when offline or when a request fails, prunes superseded queue entries, enforces `user_id` / RLS ownership checks, and rolls back optimistic UI/cache updates on auth/ownership errors.
- **Conflict Detection & Resolution:** Detects when a post was updated on Supabase after the local base timestamp and lets users choose between keeping the **Cloud** version or **Force Applying** their **Local** changes (when authenticated).
- **Filtering, Favorites & Search:** Filter posts by category (`All`, `Tech`, `PWA`, `Notes`, `Life`), combine category/search with favorites-only view, inspect active filters with contextual favorite counts (`matchingFavoriteCount / totalFavoriteCount`), clear filters with one click, search across titles, excerpts, content, and authors, expand/collapse full post content, and create, edit, or delete posts with automatic oldest-first ordering and scroll-to-latest behavior when new posts arrive.
- **Installable PWA with Local HTTPS:** Configured with `vite-plugin-pwa` (Workbox caching with `NetworkOnly` for `*.supabase.co`, `StaleWhileRevalidate` for external images, `navigateFallbackDenylist` for `/api/`, and dev-only `devOptions`) and `vite-plugin-mkcert` for local HTTPS development.
- **Automated Testing Suite:** Unit, database, hook-mocked, and component tests powered by **Vitest**, **Testing Library**, and **fake-indexeddb**.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`)
- **Build & Dev Tools:** Vite, `@vitejs/plugin-react`, `@vitejs/devtools`, `vite-plugin-mkcert`, `vite-plugin-pwa`
- **Auth & Backend:** `@nmc/nmc-auth`, Supabase (`@supabase/supabase-js`) + Scoped Browser IndexedDB
- **Deployment:** Cloudflare Workers Static Assets (`wrangler.jsonc`, Wrangler CLI)
- **Testing:** Vitest, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`, `fake-indexeddb`
- **Code Quality:** Oxlint, Prettier (`npm run format` / `npm run format:check`), TypeScript (`tsc`)
- **PWA Asset Generation:** `sharp` via `scripts/generate-pwa-icons.mjs`

---

## Project Structure

- `wrangler.jsonc` — Cloudflare Workers configuration for static asset deployment and SPA fallback routing.
- `vite.config.ts` — Vite configuration with React, Tailwind CSS v4, `mkcert`, and `VitePWA` manifest/Workbox settings.
- `vitest.config.ts` — Vitest configuration with `jsdom` environment, globals, and test setup file.
- `package.json` — Project metadata, npm scripts, dependencies, and devDependencies.
- `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` — TypeScript project references and compiler options including Vitest & Jest-DOM types.
- `src/test/setup.ts` — Test environment setup with `@testing-library/jest-dom/vitest` and `fake-indexeddb/auto`.
- `src/types/blog.ts` — TypeScript types and interfaces (`BlogView`, `BlogCategory`, `BlogPost` with optional `userId`, `NewBlogPostInput`, `SyncActionType`, `SyncQueueItem`, `PostConflict`).
- `src/lib/supabase.ts` — Supabase client initialization (`isSupabaseConfigured`, `supabase`) with URL validation and PKCE/session auth settings.
- `src/lib/offlineDb.ts` — Scoped IndexedDB wrapper (v2) for `posts_cache` and `sync_queue` with `by_scope` indexes, connection cleanup, and clear helpers.
- `src/lib/postMapper.ts` — `PostRow` mapping to `BlogPost` (including `user_id` trimming/normalization and safe fallbacks), category normalization, and oldest-first post sorting.
- `src/hooks/useCloudBlogSync.ts` — Auth-aware offline-first state, scoped queue flushing, RLS/ownership checks, optimistic rollback, conflict detection/resolution, and CRUD operations.
- `src/App.tsx` — Main application shell (`AuthProvider`, `BlogShell`) managing auth gating, pending actions, password recovery, `home`/`post` views, and sync/conflict state.
- `src/components/BlogNavbar.tsx` — Sticky top navigation bar with post count, recovery-aware active state, and view switcher.
- `src/components/ResetPasswordView.tsx` — Password recovery view verifying active recovery sessions before completing Supabase reset flows.
- `src/components/SyncStatusBanners.tsx` — Auth-aware offline, sync queue, error, and conflict resolution banners with submit/retry guards.
- `src/components/HomeView.tsx` — Category/favorites filter bar, search input (including author matching), active filter summary with contextual favorite counts, `SyncStatusBanners`, and post list.
- `src/components/PostEditorView.tsx` — Create and edit post form with validation, double-submit guard, author fallback, and automatic excerpt generation.
- `src/**/*.test.{ts,tsx}` — Unit and component test suites (`postMapper.test.ts`, `offlineDb.test.ts`, `PostEditorView.test.tsx`, `HomeView.test.tsx`, `App.test.tsx`).
- `scripts/generate-pwa-icons.mjs` — Script to generate PWA icons and assets (`npm run icons:pwa`).

---

## Environment Variables

Create a `.env.local` file in the project root (and configure the same variables in Cloudflare Workers build/runtime settings) with your Supabase credentials:

```env
VITE_SUPABASE_URL=[https://your-project-ref.supabase.co](https://your-project-ref.supabase.co)
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key

```

*(Note: If `VITE_SUPABASE_ANON_KEY` is not set, `VITE_SUPABASE_PUBLISHABLE_KEY` is checked as a fallback.)*

---

## Public PWA Assets

Ensure the following files exist in the `public/` directory when using the full PWA manifest configuration:

* `favicon.svg`
* `apple-touch-icon.png`
* `pwa-192x192.png`
* `pwa-512x512.png`
* `pwa-maskable-512x512.png`
* `screenshot-mobile.png` (`1080x2101`)
* `screenshot-wide.png` (`1920x1140`)

---

## Getting Started

1. **Install dependencies:**
```bash
npm install

```


2. **Configure environment variables:**
Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env.local`.
3. **Generate PWA icons (if needed):**
```bash
npm run icons:pwa

```


4. **Start the development server:**
```bash
npm run dev

```


---

## Deployment (Cloudflare Workers)

1. Verify quality checks and tests:
```bash
npm run check

```


2. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Cloudflare Workers environment variables.
3. Build and deploy:
```bash
npm run build
npx wrangler deploy

```


---

## Available Scripts

* `npm run dev` — Starts the Vite development server.
* `npm run build` — Runs `tsc -b` and builds the production bundle with Vite.
* `npm run preview` — Previews the production build locally.
* `npm run typecheck` — Runs TypeScript type checking (`tsc --noEmit`).
* `npm run lint` — Runs Oxlint across the project.
* `npm run format` — Formats source files with Prettier.
* `npm run format:check` — Verifies Prettier formatting.
* `npm test` — Runs the Vitest test suite once (`vitest run`).
* `npm run check` — Runs `typecheck`, `lint`, `format:check`, `test`, and `build` sequentially.
* `npm run icons:pwa` — Runs `node scripts/generate-pwa-icons.mjs`.

---

## Linting & Compiler Notes

* **React Compiler:** Not enabled by default to avoid dev/build performance overhead.
* **Oxlint:** Configure `.oxlintrc.json` if you want type-aware linting rules enabled (`"typeAware": true`) alongside `react`, `typescript`, and `oxc` plugins.

```