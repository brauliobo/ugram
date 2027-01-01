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

test('renders the native payment and giveaway compatibility surfaces in Electron', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-popup-'));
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
      const {mountPaymentCompatibilityE2E} = await import('/src/components/popups/paymentCompatibilityE2eHarness.js');
      await mountPaymentCompatibilityE2E({receipt: true});
    });
    await expect(page.getByTestId('payment-checkout-popup')).toBeVisible({timeout: 20_000});
    await page.getByRole('button', {name: 'Close'}).click();
    await page.evaluate(async() => {
      const {mountBoostsCompatibilityE2E} = await import('/src/components/popups/boostsCompatibilityE2eHarness.js');
      await mountBoostsCompatibilityE2E();
    });
    await expect(page.getByTestId('boosts-via-gifts-popup')).toBeVisible({timeout: 20_000});
    await expect(page.getByTestId('boosts-via-gifts-popup-content')).toBeVisible();
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
