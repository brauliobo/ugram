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

test('renders application content and initializes the chat picker graph', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-render-'));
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
    await electronApp.evaluate(({BrowserWindow}) => {
      BrowserWindow.getAllWindows()[0].setBounds({x: 0, y: 0, width: 1460, height: 950});
    });
    await expect(page).toHaveTitle('Ugram');
    await expect(page.locator('#page-chats')).toBeAttached();
    await expect(page.getByTestId('vue-coexistence-smoke')).toContainText('Vue and Pug are ready to coexist.');
    await expect(page.getByTestId('shell-frame')).toBeVisible({timeout: 20_000});
    await expect(page.getByTestId('list-search')).toBeVisible();
    await expect(page.getByTestId('detail-topbar')).toBeVisible();
    await expect(page.getByTestId('detail-composer')).toBeVisible();

    const shellGeometry = await page.evaluate(() => {
      const rect = (testId) => document.querySelector(`[data-testid="${testId}"]`).getBoundingClientRect();
      const folders = rect('folders-pane');
      const folderItem = rect('folder-item-sample');
      const list = rect('list-pane');
      const detail = rect('detail-pane');

      return {
        detailGap: detail.left - list.right,
        folderItemHeight: folderItem.height,
        folderListGap: list.left - folders.right,
        folderWidth: folders.width,
        outerInset: folders.left
      };
    });

    expect(shellGeometry).toEqual({
      detailGap: 8,
      folderItemHeight: 60,
      folderListGap: 8,
      folderWidth: 72,
      outerInset: 8
    });

    const picker = await page.evaluate(async() => {
      const {default: emoticonsDropdown} = await import('/src/components/emoticonsDropdown/index.js');
      const element = emoticonsDropdown.getElement();

      return {
        className: element.className,
        hasSearchNavigation: typeof emoticonsDropdown.searchNavigation?.open === 'function'
      };
    });

    expect(picker.className).toContain('emoji-dropdown');
    expect(picker.hasSearchNavigation).toBe(true);
    expect(runtimeErrors).toEqual([]);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
