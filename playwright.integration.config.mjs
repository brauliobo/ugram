import {defineConfig, devices} from '@playwright/test';

/** Integration scenarios that need a real browser, against the mock Telegram server. */
export default defineConfig({
  testDir: './e2e/integration',
  globalSetup: './e2e/integration/globalSetup.mjs',
  workers: 2,
  timeout: 240_000,
  expect: {timeout: 15_000},
  reporter: [['list']],
  outputDir: '/tmp/ugram-int/results',
  use: {...devices['Desktop Chrome'], headless: true},
  projects: [{name: 'chromium'}]
});
