# Changelog

All notable changes to **NMC PWA Blog (`nmc-pwa-blog`)** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## [Unreleased]

---

## [1.0.0] - 2026-12-18

### Added
- **Offline-First IndexedDB Layer (`src/lib/offlineDb.ts`):** Implemented local caching (`posts_cache`) and FIFO mutation queuing (`sync_queue`) under `nmc_pwa_blog_offline_db`.
- **Cloud Sync & Conflict Resolution (`src/hooks/useCloudBlogSync.ts`, `src/components/SyncStatusBanners.tsx`):** Added Supabase integration, offline/online queue flushing, queue pruning, and interactive conflict resolution (`cloud` vs. `local`).
- **Blog Views & CRUD (`src/App.tsx`, `src/components/BlogNavbar.tsx`, `src/components/HomeView.tsx`, `src/components/PostEditorView.tsx`):** Implemented home feed, category/favorites/search filtering, expandable post reading, and post creation, editing, and deletion.
- **Active Filter Summary & Contextual Empty States (`src/components/HomeView.tsx`):** Added an active filter bar displaying active category, favorites, and search query badges with a one-click filter reset action, contextual empty-state messages when combinations yield no posts, and filtered vs. total favorite count reporting (`matchingFavoriteCount / totalFavoriteCount`).
- **Automated Testing Suite:** Added `vitest.config.ts`, `src/test/setup.ts`, and test files covering post mapping (`postMapper.test.ts`), IndexedDB storage and sync queue (`offlineDb.test.ts`), post editor (`PostEditorView.test.tsx`), home view filtering (`HomeView.test.tsx`), and app navigation (`App.test.tsx`).
- **PWA & Asset Tooling (`vite.config.ts`, `scripts/generate-pwa-icons.mjs`):** Configured `vite-plugin-pwa` with Workbox caching strategies, `vite-plugin-mkcert` for local HTTPS, PWA icon generation script, and install screenshots (`screenshot-mobile.png`, `screenshot-wide.png`).
- **Cloudflare Workers Deployment (`wrangler.jsonc`):** Added Cloudflare Workers static asset deployment configuration with SPA fallback routing (`https://nmc-pwa-blog.abdulazeezmundathod.workers.dev`).
- **Project Documentation (`README.md`, `CHANGELOG.md`):** Added comprehensive documentation covering architecture, environment variables, PWA assets, scripts, deployment steps, and release history.

### Changed
- **Category & Favorites Filter Combination (`src/components/HomeView.tsx`):** Allowed category selection and favorites-only filtering to work together instead of clearing `onlyFavorites` whenever a category button is clicked.
- **PWA Screenshots & Manifest Metadata (`vite.config.ts`, `scripts/generate-pwa-icons.mjs`, `public/screenshot-*.png`):** Updated mobile (`1080x2101`) and desktop (`1920x1140`) PWA screenshots and aligned project documentation with the `NMC PWA Blog` naming.
- **TypeScript & Test Configuration (`tsconfig.app.json`, `vitest.config.ts`, `package.json`):** Added Vitest and Jest-DOM type definitions, configured `jsdom` and test setup, and updated npm scripts (`test`, `check`, `format`, `format:check`).
- **Code Formatting (`src/**`):** Formatted source and test files consistently with Prettier.
