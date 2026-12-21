import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import mkcert from 'vite-plugin-mkcert';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const isDev = mode === 'development';

  return {
    plugins: [
      react(),
      tailwindcss(),
      mkcert(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'apple-touch-icon.png',
          'favicon.svg',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'screenshot-mobile.png',
          'screenshot-wide.png',
        ],
        manifest: {
          id: '/',
          name: 'NMC PWA Blog',
          short_name: 'NMC Blog',
          description:
            'Offline-first PWA blog with React, TypeScript, Tailwind CSS, and Supabase',
          theme_color: '#0f172a',
          background_color: '#f8fafc',
          display: 'standalone',
          scope: '/',
          start_url: '/',
          orientation: 'portrait-primary',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          screenshots: [
            {
              src: '/screenshot-wide.png',
              sizes: '1920x1140',
              type: 'image/png',
              form_factor: 'wide',
            },
            {
              src: '/screenshot-mobile.png',
              sizes: '1080x2101',
              type: 'image/png',
              form_factor: 'narrow',
            },
          ],
        },
        workbox: {
          inlineWorkboxRuntime: true,
          globPatterns: ['**/*.{js,css,html,png,svg,woff2,json}'],
          // Fallback to index.html for client-side SPA routing.
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              // Never serve stale Supabase API or auth responses from cache.
              urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              // Cache external images for faster repeat loads while refreshing in background.
              urlPattern: /^https:\/\/.*\.(?:png|jpg|jpeg|webp|gif|svg)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'external-images-cache',
                expiration: {
                  maxEntries: 100,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: isDev,
        },
      }),
    ],
  };
});