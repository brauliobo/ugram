import {expect, test} from '@playwright/test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {launchElectron} from './launch.js';

const APP_URL = 'http://127.0.0.1:8102/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

function getElectronEnvironment() {
  const environment = {...process.env, ELECTRON_DEV_SERVER_URL: APP_URL, UGRAM_ELECTRON_DEV_CONTROL: '0'};
  delete environment.ELECTRON_RUN_AS_NODE;
  return environment;
}

test('keeps residual custom elements live and disposable in Electron', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-residual-compatibility-'));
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
      const {mountResidualCompatibilityE2E} = await import('/src/components/residualCompatibilityE2eHarness.js');
      mountResidualCompatibilityE2E({labelFor: (_, langKey) => langKey});
    });
    await expect(page.getByTestId('residual-chat-type-menu')).toBeVisible();
    await page.evaluate(() => window.__residualCompatibilityE2E.select('users'));
    await expect(page.getByTestId('residual-chat-type-menu')).toContainText('UsersOnly');
    await page.getByTestId('residual-empty-search-placeholder').locator('button').click();
    await expect.poll(() => page.evaluate(() => window.__residualCompatibilityE2E.state.allChats)).toBe(1);
    await page.evaluate(() => window.__residualCompatibilityE2E.destroy());
    await expect(page.locator('.residual-compatibility-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
  }
  finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
