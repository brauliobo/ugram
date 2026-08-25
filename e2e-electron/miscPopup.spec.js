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

test('renders and closes the create-bot popup in Electron', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-misc-popup-'));
  const electronApp = await launchElectron({args: ['.', `--user-data-dir=${userDataDirectory}`], env: getElectronEnvironment()});
  try {
    const page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await page.evaluate(async() => {
      const {I18n} = await import('http://127.0.0.1:8102/src/lib/langPack.js');
      await I18n.getCacheLangPackAndApply();
      I18n.setTimeFormat('h23');
    });
    await page.evaluate(async() => {
      const {mountCreateBotPopupE2E} = await import('/src/components/popups/miscPopupE2eHarness.js');
      mountCreateBotPopupE2E();
    });
    const modal = page.getByTestId('create-bot-popup');
    await expect(modal).toBeVisible({timeout: 20_000});
    await modal.getByRole('button', {name: 'Close'}).click();
    await expect(modal).toHaveCount(0);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
