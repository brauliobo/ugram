import {defineConfig, devices} from '@playwright/test';

// Browser tests for lottie sticker rendering.
//
// The first-frame / blink bug only reproduces in the REAL pipeline (SharedWorker + transferred
// OffscreenCanvas + the page compositor); jsdom/vitest can't render lottie at all, and a
// self-contained worker would be a *dedicated* worker with different commit timing. So these run
// against the actual dev server in a real browser. Lottie renders without login (the login page
// itself plays .tgs animations), so a plain HTTP Vite preview is enough - no auth/seed needed.
const PORT = 8099;
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || `http://localhost:${PORT}/`;
const AUTH_PREVIEW_URL = process.env.PLAYWRIGHT_AUTH_BASE_URL?.trim();
const WEB_SERVER_COMMAND = process.env.PLAYWRIGHT_WEB_SERVER_COMMAND ||
  `pnpm exec vite --port ${PORT} --strictPort`;


export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1, // one sticker on screen at a time keeps the screenshot detector unambiguous
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    ignoreHTTPSErrors: true, // self-signed dev certs when the dev server runs over https
    headless: true,
    viewport: {width: 800, height: 600}
  },
  projects: [
    {
      name: 'chromium',
      // `integration/` has its own runner: playwright.integration.config.mjs
      testIgnore: ['**/authenticated*.spec.js', '**/integration/**'],
      use: {...devices['Desktop Chrome']}
    },
    {
      name: 'authenticated-chromium',
      testMatch: '**/authenticated*.spec.js',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: AUTH_PREVIEW_URL || BASE_URL
      }
    }
  ],
  webServer: {
    command: WEB_SERVER_COMMAND,
    url: BASE_URL,
    env: {TWEB_PREVIEW: '1'},
    ignoreHTTPSErrors: true,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  }
});
