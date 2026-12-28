import { defineConfig } from '@playwright/test';

// Uses the system Edge (no browser download). Run: npm run test:e2e
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: 'msedge',
    viewport: { width: 1280, height: 720 },
    locale: 'it-IT',
    // The sounds are computed, and nobody hears them.
    launchOptions: { args: ['--mute-audio'] },
  },
  webServer: {
    command: 'npm run build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
