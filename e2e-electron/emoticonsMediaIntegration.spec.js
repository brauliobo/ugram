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

test('keeps emoji, sticker, search, and media preview integration native in Electron', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-emoticons-'));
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
    await page.evaluate(async(modulePath) => {
      const {mountEmoticonsDropdownE2E} = await import(modulePath);
      mountEmoticonsDropdownE2E();
    }, '/src/components/emoticonsDropdown/emoticonsDropdownE2eHarness.js');
    await expect(page.getByTestId('emoticons-dropdown')).toBeVisible();
    await page.getByTestId('emoticons-tab-stickers').click();
    await expect(page.getByTestId('emoticons-tab-stickers')).toHaveClass(/active/);
    await page.getByTestId('emoticons-search').dispatchEvent('click');
    await expect.poll(() => page.evaluate(() => window.__emoticonsDropdownE2E.activeSearchRoute)).toBe('stickers');
    await page.getByTestId('emoticons-tab-emoji').click();
    await expect(page.getByTestId('emoticons-tab-emoji')).toHaveClass(/active/);
    const storyboard = await page.evaluate(async() => {
      const {parseStoryboardText} = await import('/src/components/mediaViewer/storyboard.js');
      return parseStoryboardText('preview.jpg\nwidth=160\nheight=90\n0,0,0\n2,160,0\n');
    });
    expect(storyboard.frames).toHaveLength(2);
    expect(storyboard.frameWidth).toBe(160);
    await page.evaluate(() => window.__emoticonsDropdownE2E.destroy());
    await expect(page.locator('.emoticons-dropdown-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
