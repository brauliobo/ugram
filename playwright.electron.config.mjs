import {defineConfig} from '@playwright/test';

const PORT = 8101;
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const APP_PORT = 8102;
const APP_BASE_URL = `http://127.0.0.1:${APP_PORT}/`;

export default defineConfig({
  testDir: './e2e-electron',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: [['list']],
  use: {trace: 'retain-on-failure'},
  webServer: [
    {
      command: `nice -n 10 node scripts/electron-e2e-server.mjs`,
      url: BASE_URL,
      env: {ELECTRON_E2E_PORT: String(PORT)},
      reuseExistingServer: !process.env.CI,
      timeout: 120_000
    },
    {
      command: `nice -n 10 pnpm exec vite --host 127.0.0.1 --port ${APP_PORT} --strictPort --clearScreen false`,
      url: APP_BASE_URL,
      env: {UV_THREADPOOL_SIZE: '1'},
      reuseExistingServer: !process.env.CI,
      timeout: 120_000
    }
  ]
});

export {APP_BASE_URL, BASE_URL};
