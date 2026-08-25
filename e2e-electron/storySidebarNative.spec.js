import {expect, test} from '@playwright/test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {launchElectron} from './launch.js';

const APP_URL = 'http://127.0.0.1:8102/?vueSmoke=1&shellSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

function getElectronEnvironment() {
  const environment = {
    ...process.env,
    ELECTRON_DEV_SERVER_URL: APP_URL,
    UGRAM_ELECTRON_DEV_CONTROL: '0'
  };
  delete environment.ELECTRON_RUN_AS_NODE;
  return environment;
}

test('Electron renders native story and sidebar-right owners', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-story-sidebar-'));
  const electronApp = await launchElectron({
    args: ['.', `--user-data-dir=${userDataDirectory}`],
    env: getElectronEnvironment()
  });
  const runtimeErrors = [];
  try {
    const page = await electronApp.firstWindow();
    page.on('console', message => { if(message.type() === 'error') runtimeErrors.push(message.text()); });
    page.on('pageerror', error => runtimeErrors.push(error.stack || error.message));
    await page.waitForLoadState('domcontentloaded');
    await page.evaluate(async() => {
      const {mountStorySidebarNativeE2E} = await import('/src/vue/community/storySidebarNativeE2eHarness.js');
      mountStorySidebarNativeE2E();
    });
    await expect(page.getByTestId('native-sidebar-statistics')).toHaveAttribute('data-tab-class', 'AppStatisticsTab');
    await expect(page.getByTestId('stories-rail')).toBeVisible();
    await page.evaluate(() => window.__storySidebarNativeE2E.destroy());
    expect(runtimeErrors).toEqual([]);
  }
  finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
