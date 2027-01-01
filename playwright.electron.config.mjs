import {defineConfig} from '@playwright/test';

const APP_PORT = 8102;
const APP_BASE_URL = `http://127.0.0.1:${APP_PORT}/`;

export default defineConfig({
  testDir: './e2e-electron',
  globalSetup: './e2e/integration/globalSetup.mjs',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: [['list']],
  use: {trace: 'retain-on-failure'},
  webServer: [
    {
      command: `nice -n 10 pnpm exec vite --host 127.0.0.1 --port ${APP_PORT} --strictPort --clearScreen false`,
      url: APP_BASE_URL,
      env: {UV_THREADPOOL_SIZE: '1', NODE_ENV: 'integration', VITEST: '1'},
      reuseExistingServer: !process.env.CI,
      timeout: 120_000
    }
  ]
});

export {APP_BASE_URL};
