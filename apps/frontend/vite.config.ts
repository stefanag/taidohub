import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TanStackRouterVite } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // Load VITE_* env vars from the repo-root `.env` (matches the backend's
  // NestJS `envFilePath: ['../../.env', '.env']`). Single source of truth
  // for the monorepo.
  envDir: path.resolve(__dirname, '../..'),
  plugins: [
    TanStackRouterVite({
      routesDirectory: './src/app/router/routes',
      generatedRouteTree: './src/app/router/routeTree.gen.ts',
      autoCodeSplitting: true,
      routeFileIgnorePattern: '\\.test\\.(ts|tsx)$',
    }),
    react(),
    // Installable app: a manifest and a service worker that keeps the built
    // app, so it starts without a network. The API is never cached here.
    // See docs/superpowers/plans/2026-12-13-installable-app-and-offline-protocols.md.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'TaidoHub',
        short_name: 'TaidoHub',
        description: 'Training, gradings and progression for taido',
        lang: 'en',
        start_url: '/dashboard',
        scope: '/',
        display: 'standalone',
        theme_color: '#1b3a6b',
        background_color: '#f5f7fb',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Only the app's shell is fetched in advance (about 3 MB): the page,
        // the main bundle and styles, the Latin fonts and the icons. Route
        // chunks, flags, the Japanese fonts and the system docs are kept as
        // they are first used (runtime cache below): most users never need
        // them, and their names are hashed, so they never change.
        globPatterns: [
          'index.html',
          'assets/index-*.{js,css}',
          'assets/{manrope,space-grotesk}-latin-*.woff2',
          'icons/apple-touch-icon.png',
          '*.svg',
        ],
        // The main bundle is about 2.4 MB; it must be kept to start offline.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api(\/|$)/, /^\/\.well-known\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.origin === self.location.origin && url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'app-assets',
              expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 90 },
            },
          },
          {
            urlPattern: ({ url }) =>
              url.origin === self.location.origin && url.pathname.startsWith('/checklists/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'checklist-figures',
              expiration: { maxEntries: 200 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
