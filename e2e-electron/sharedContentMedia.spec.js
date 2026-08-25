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

test('mounts and disposes shared content/media native owners in Electron', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-shared-content-media-'));
  const electronApp = await launchElectron({args: ['.', `--user-data-dir=${userDataDirectory}`], env: getElectronEnvironment()});
  const runtimeErrors = [];
  try {
    const page = await electronApp.firstWindow();
    page.on('console', (message) => {
      if(message.type() === 'error') runtimeErrors.push(message.text());
    });
    page.on('pageerror', (error) => runtimeErrors.push(error.stack || error.message));
    await page.waitForLoadState('domcontentloaded');
    await page.evaluate(async() => {
      const {mountSharedContentMediaE2eHarness} = await import('/src/components/sharedContentMediaE2eHarness.js');
      mountSharedContentMediaE2eHarness();
      const {openInAppBrowser} = await import('/src/components/browser.js');
      const content = document.createElement('div');
      content.dataset.testid = 'shared-content-media-browser-page';
      content.textContent = 'Browser lifecycle';
      openInAppBrowser({title: 'Native Browser', content, dispose: () => content.remove()});
    });
    await expect(page.getByTestId('shared-content-media-host')).toBeVisible();
    await expect(page.getByTestId('shared-content-media-browser-page')).toBeVisible();
    await page.evaluate(async() => {
      const module = await import('/src/components/browser.js');
      module.lastContext?.destroy();
      window.__sharedContentMediaE2E.destroy();
    });
    await expect(page.locator('.shared-content-media-e2e-host')).toHaveCount(0);
    await expect(page.locator('[data-testid="in-app-browser"]')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
