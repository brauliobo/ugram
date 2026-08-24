import {defineConfig} from '@playwright/test';

const PORT = 8101;
const BASE_URL = `http://127.0.0.1:${PORT}/`;

export default defineConfig({
  testDir: './e2e-electron',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: [['list']],
  use: {trace: 'retain-on-failure'},
  webServer: {
    command: `nice -n 10 node scripts/electron-e2e-server.mjs`,
    url: BASE_URL,
    env: {ELECTRON_E2E_PORT: String(PORT)},
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  }
});

export {BASE_URL};
