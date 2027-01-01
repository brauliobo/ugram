import {expect, test} from '@playwright/test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {launchElectron} from './launch.js';

const APP_URL = 'http://127.0.0.1:8102/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';
const VIEWPORT = {width: 1459, height: 949};

function getElectronEnvironment() {
  const environment = {
    ...process.env,
    ELECTRON_DEV_SERVER_URL: APP_URL,
    UGRAM_ELECTRON_DEV_CONTROL: '0'
  };

  delete environment.ELECTRON_RUN_AS_NODE;
  return environment;
}

async function bounds(page, testId) {
  return page.getByTestId(testId).evaluate((node) => {
    const box = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return {
      bottom: box.bottom,
      height: box.height,
      left: box.left,
      radius: Number.parseFloat(style.borderTopLeftRadius),
      right: box.right,
      top: box.top,
      width: box.width
    };
  });
}

test('keeps stale production shell markup aligned in Electron', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-shell-'));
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
    await page.setViewportSize(VIEWPORT);
    await page.evaluate(async() => {
      const {mountShellE2eHarness} = await import('/src/components/shellE2eHarness.js');
      mountShellE2eHarness({legacyMarkup: true});
    });
    await expect(page.getByTestId('shell-frame')).toBeVisible({timeout: 20_000});

    const [folders, list, detail] = await Promise.all([
      bounds(page, 'folders-pane'),
      bounds(page, 'list-pane'),
      bounds(page, 'detail-pane')
    ]);
    const folderDensity = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="folder-item-"]')].map((node) => node.getBoundingClientRect().height));
    const viewport = await page.evaluate(() => ({height: window.innerHeight, width: window.innerWidth}));

    expect(folders).toMatchObject({left: 8, radius: 16, top: 8, width: 72});
    expect(viewport.height - folders.bottom).toBeCloseTo(8, 0);
    expect(list.left - folders.right).toBeCloseTo(8, 0);
    expect(detail.left - list.right).toBeCloseTo(8, 0);
    expect(detail.right).toBeCloseTo(viewport.width - 8, 0);
    expect([list.radius, detail.radius]).toEqual([16, 16]);
    expect(folderDensity).toEqual([60, 60, 60]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    expect(runtimeErrors).toEqual([]);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
