/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Tests that simulate whole seasons: about two thirds of the time of the suite. They have a project of
 * their own, so that `npm run test:fast` can leave them out; `npx vitest run` still runs everything.
 */
const SLOW_TESTS = [
  'blocking',
  'choiceDates',
  'clashBalance',
  'economy',
  'economyBooks',
  'footballSeasons',
  'longRun',
  'm3Curva',
  'rivals',
  'stadiumEvents',
  'standing',
  'trips',
].map((name) => `tests/${name}.test.ts`);

// Minimal PWA setup. Icons are drawn from public/icon.svg; offline strategy and install polish are phase M9b.
export default defineConfig({
  // Shown in the start menu (src/ui/update.ts).
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registered by src/ui/update.ts, which also follows the new versions.
      injectRegister: false,
      manifest: {
        name: 'ULTRAS',
        short_name: 'ULTRAS',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#111318',
        theme_color: '#111318',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        // A new version takes over at once: the page in use holds all its code already, and the next load is the new one.
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,json,svg,png,ico}'],
        // The main file holds every text in two languages: over the default of 2 MiB the build would fail.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  worker: {
    format: 'es',
  },
  test: {
    environment: 'node',
    // Long simulations (hundreds of days over a full curva) are slow when the whole suite runs in parallel.
    testTimeout: 30_000,
    projects: [
      // The fast tests share their modules (no isolation): one that changes imported data works on a copy or puts it back.
      { extends: true, test: { name: 'fast', include: ['tests/**/*.test.ts'], exclude: SLOW_TESTS, isolate: false } },
      { extends: true, test: { name: 'slow', include: SLOW_TESTS } },
    ],
  },
});
