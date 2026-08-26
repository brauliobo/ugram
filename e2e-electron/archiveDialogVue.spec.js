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

test('Electron mounts and cleans the native archive dialog', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-archive-'));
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
      const {mountArchiveDialogE2E} = await import('/src/components/archiveDialog/archiveDialogE2eHarness.js');
      mountArchiveDialogE2E();
    });
    await expect(page.getByTestId('native-archive-dialog')).toBeVisible();
    const iconState = await page.locator('[data-testid="native-archive-dialog"] .archive-dialog-media-content').evaluate((media) => ({
      directText: [...media.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent)
        .join('')
        .trim(),
      iconClass: media.firstElementChild?.className,
      iconText: media.firstElementChild?.textContent
    }));
    expect(iconState).toMatchObject({
      directText: '',
      iconClass: expect.stringContaining('tgico')
    });
    expect(iconState.iconText).toBeTruthy();
    await page.evaluate(() => document.querySelector('[data-testid="native-archive-dialog"] .archive-dialog-media').click());
    await expect.poll(() => page.evaluate(() => window.__archiveDialogE2E.openedStories)).toBe(1);
    await page.evaluate(() => window.__archiveDialogE2E.destroy());
    await expect(page.getByTestId('native-archive-dialog')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
