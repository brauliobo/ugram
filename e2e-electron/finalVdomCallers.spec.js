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

test('Electron runs the final explicit callers on pure Vapor regions', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-vapor-callers-'));
  const electronApp = await launchElectron({
    args: ['.', `--user-data-dir=${userDataDirectory}`],
    env: getElectronEnvironment()
  });
  const runtimeErrors = [];
  try {
    const page = await electronApp.firstWindow();
    page.on('console', (message) => message.type() === 'error' && runtimeErrors.push(message.text()));
    page.on('pageerror', (error) => runtimeErrors.push(error.stack || error.message));
    await page.waitForLoadState('domcontentloaded');

    await page.evaluate(async() => {
      const {mountLockButtonE2E} = await import('/src/vue/sidebar/lockButtonE2eHarness.js');
      mountLockButtonE2E();
    });
    const lockButton = page.getByTestId('sidebar-lock-button');
    await expect(lockButton).toBeVisible();
    await lockButton.click();
    const lockScreen = page.getByTestId('passcode-lock-screen');
    await expect(lockScreen).toBeVisible();
    await lockScreen.getByTestId('passcode-lock-input').fill('2468');
    await lockScreen.getByTestId('passcode-lock-submit').click();
    await expect(lockScreen).toHaveCount(0);
    await page.evaluate(() => window.__lockButtonVueE2E.destroy());

    await page.evaluate(async() => {
      const {mountAutoDeleteMessagesE2E} = await import('/src/vue/settings/autoDeleteMessagesE2eHarness.js');
      mountAutoDeleteMessagesE2E();
    });
    await expect(page.getByTestId('auto-delete-messages-settings')).toBeVisible();
    await page.getByTestId('auto-delete-custom-option').click();
    const popup = page.locator('.popup.auto-delete-messages-custom-time-popup');
    await expect(popup.getByTestId('auto-delete-custom-time-content')).toBeVisible();
    await popup.locator('[data-testid="auto-delete-duration-option"][data-value="172800"]').click();
    await popup.locator('.popup-buttons .popup-button').first().click();
    await expect(popup).toHaveCount(0);
    await page.evaluate(() => window.__autoDeleteMessagesVueE2E.destroy());
    expect(runtimeErrors).toEqual([]);
  }
  finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
