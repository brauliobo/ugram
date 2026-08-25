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

test('opens the native share picker with aligned geometry and explicit send', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-forward-'));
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
      const {showNativeForwardShareModalE2E} = await import('/src/components/popups/forwardE2eHarness.js');
      await showNativeForwardShareModalE2E();
    });

    const modal = page.getByTestId('native-forward-share-e2e');
    await expect(modal).toBeVisible({timeout: 20_000});
    const grid = modal.getByTestId('forward-share-recipient-list');
    await expect(grid).toBeVisible();
    expect((await grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns)).split(' ')).toHaveLength(4);
    const recipient = grid.getByRole('option').first();
    await recipient.click();
    await expect(recipient).toHaveAttribute('aria-selected', 'true');
    expect(await page.evaluate(() => document.activeElement?.matches('.popup-forward-recipient'))).toBe(true);
    await expect(modal.getByRole('button', {name: 'Send'})).toBeEnabled();
    await modal.getByRole('button', {name: 'Send'}).click();
    await expect(modal).toHaveCount(0);
    expect(await page.evaluate(() => window.__nativeForwardShareE2E.getState())).toMatchObject({
      closeCount: 1,
      sentPayloads: [[{peerId: expect.anything(), key: expect.any(String)}]]
    });
    expect(runtimeErrors).toEqual([]);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
