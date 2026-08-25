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

test('mounts the star-gift and price-change Vapor surfaces in Electron', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-stargifts-'));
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
      const {mountStarGiftsE2E} = await import('/src/components/stargifts/stargiftsE2eHarness.js');
      mountStarGiftsE2E();
    });

    const e2e = page.getByTestId('stargifts-e2e');
    await expect(e2e).toBeVisible({timeout: 20_000});
    await expect(e2e.getByTestId('stargift-grid-item')).toHaveAttribute('data-stargift-grid-item', '42');
    await expect(e2e.getByTestId('stargift-transfer-preview')).toBeVisible();
    await e2e.getByTestId('stargift-grid-item').click();
    await e2e.getByTestId('price-change-resend').click();
    expect(await page.evaluate(() => window.__stargiftsE2E.getState())).toMatchObject({openCount: 1, resendCount: 1});
    expect(runtimeErrors).toEqual([]);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
