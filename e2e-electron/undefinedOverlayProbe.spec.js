import {expect, test} from '@playwright/test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {launchElectron} from './launch.js';

const APP_URL = 'http://127.0.0.1:8102/?test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

function getElectronEnvironment() {
  const environment = {
    ...process.env,
    ELECTRON_DEV_SERVER_URL: APP_URL,
    UGRAM_ELECTRON_DEV_CONTROL: '0'
  };
  delete environment.ELECTRON_RUN_AS_NODE;
  return environment;
}

test('does not render undefined text in the chats overlay', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-undefined-overlay-'));
  const electronApp = await launchElectron({
    args: ['.', `--user-data-dir=${userDataDirectory}`],
    env: getElectronEnvironment()
  });
  try {
    const page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    const result = await page.evaluate(async() => {
      const {bootstrapIm, setBootstrapImTestServices} = await import('/src/pages/bootstrapIm.js');
      const {default: appDialogsManager} = await import('/src/lib/appDialogsManager.js');
      setBootstrapImTestServices({
        loadDialogsManager: () => Promise.resolve(appDialogsManager),
        loadFonts: () => Promise.resolve(),
        loadRecorder: () => Promise.resolve(null),
        loadVideoFrameCallback: () => Promise.resolve(),
        persistSignedInState: () => Promise.resolve(),
        scheduleAuthDisposal: () => {}
      });
      await bootstrapIm();
      await new Promise((resolve) => setTimeout(resolve, 500));
      const overlay = document.querySelector('.chatlist-overlay');
      return {
        overlayText: overlay?.textContent || '',
        bodyText: document.body.textContent || '',
        hasFoldersMenu: Boolean(overlay?.querySelector('#folders-tabs')),
        hasFoldersScrollable: Boolean(overlay?.querySelector('.menu-horizontal-scrollable')),
        undefinedNodes: overlay ? [...overlay.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent.includes('undefined'))
          .map((node) => node.textContent) : []
      };
    });
    expect(result.undefinedNodes).toEqual([]);
    expect(result.overlayText).not.toContain('undefined');
    expect(result.bodyText).not.toContain('undefined');
    expect(result.hasFoldersMenu).toBe(true);
    expect(result.hasFoldersScrollable).toBe(true);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
