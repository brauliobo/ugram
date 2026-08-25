import {expect, test} from '@playwright/test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {launchElectron} from './launch.js';

const APP_URL = 'http://127.0.0.1:8102/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

function getElectronEnvironment() {
  const environment = {
    ...process.env,
    ELECTRON_DEV_SERVER_URL: APP_URL,
    UGRAM_ELECTRON_DEV_CONTROL: '0'
  };
  delete environment.ELECTRON_RUN_AS_NODE;
  return environment;
}

test('mounts and cleans up the native RTMP admin stream panel in Electron', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-rtmp-'));
  const electronApp = await launchElectron({
    args: ['.', `--user-data-dir=${userDataDirectory}`],
    env: getElectronEnvironment()
  });
  const runtimeErrors = [];

  try {
    const page = await electronApp.firstWindow();
    page.on('console', (message) => {
      if(message.type() === 'error') runtimeErrors.push(message.text());
    });
    page.on('pageerror', (error) => runtimeErrors.push(error.stack || error.message));
    await page.waitForLoadState('domcontentloaded');
    await page.evaluate(async() => {
      const {mountAdminStreamE2E} = await import('/src/components/rtmp/adminStreamE2eHarness.js');
      mountAdminStreamE2E();
    });
    const panel = page.getByTestId('rtmp-admin-stream');
    await expect(panel).toBeVisible({timeout: 20_000});
    await expect(panel.getByTestId('rtmp-admin-stream-url')).toContainText('rtmp://example.test/live');
    await expect(panel.getByTestId('rtmp-admin-stream-key')).toHaveText(/·+/);
    await panel.getByTestId('rtmp-admin-stream-show-key').click();
    await expect(panel.getByTestId('rtmp-admin-stream-key')).toContainText('stream-secret');
    await page.evaluate(() => window.__rtmpAdminStreamE2E.destroy());
    await expect(page.locator('.rtmp-admin-stream-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
