import {_electron as electronLauncher, expect, test} from '@playwright/test';
import {mkdtemp, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const BASE_URL = 'http://127.0.0.1:8101/';

function getElectronEnvironment(extra = {}) {
  const environment = {...process.env, ...extra};

  delete environment.ELECTRON_RUN_AS_NODE;

  return environment;
}

async function readMetadataWhenReady(metadataPath) {
  for(let attempt = 0; attempt < 50; ++attempt) {
    try {
      return JSON.parse(await readFile(metadataPath, 'utf8'));
    } catch(error) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  throw new Error('Electron development control metadata was not created');
}

function openControlSocket(metadata) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://${metadata.host}:${metadata.port}${metadata.path}`, {
      headers: {Authorization: `Bearer ${metadata.token}`}
    });

    socket.once('open', () => resolve(socket));
    socket.once('error', reject);
  });
}

function sendControlMessage(socket, message) {
  return new Promise((resolve) => {
    socket.once('message', (data) => resolve(JSON.parse(data.toString())));
    socket.send(JSON.stringify(message));
  });
}

test('uses native macOS controls and integrated custom controls elsewhere', async() => {
  const electronApp = await electronLauncher.launch({
    args: ['.'],
    env: getElectronEnvironment({
      ELECTRON_DEV_SERVER_URL: BASE_URL,
      UGRAM_ELECTRON_DEV_CONTROL: '0'
    })
  });

  try {
    const page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');

    const platformState = await page.evaluate(() => ({
      platform:       window.electronHelpers.windowControls.platform,
      customWindow:   window.electronHelpers.windowControls.isCustomWindow,
      preloadKeys:    Object.keys(window.electronHelpers),
      windowKeys:     Object.keys(window.electronHelpers.windowControls)
    }));

    expect(platformState.preloadKeys).toEqual(['openExternal', 'setContentProtection', 'windowControls']);
    expect(platformState.windowKeys).toEqual(['platform', 'isCustomWindow', 'close', 'minimize', 'toggleMaximize']);
    expect(platformState.customWindow).toBe(platformState.platform !== 'darwin');

    const controls = page.locator('#ugram-window-controls');

    if(platformState.platform === 'darwin') {
      await expect(controls).toBeHidden();
      return;
    }

    await expect(controls).toBeVisible();
    await expect(controls.locator('[data-ugram-window-action]')).toHaveCount(3);
    await expect(controls.locator('[data-ugram-window-action]').nth(0)).toHaveAttribute('data-ugram-window-action', 'minimize');
    await expect(controls.locator('[data-ugram-window-action]').nth(1)).toHaveAttribute('data-ugram-window-action', 'maximize');
    await expect(controls.locator('[data-ugram-window-action]').nth(2)).toHaveAttribute('data-ugram-window-action', 'close');

    await electronApp.evaluate(({BrowserWindow}) => {
      const window = BrowserWindow.getAllWindows()[0];
      const minimize = window.minimize.bind(window);
      const maximize = window.maximize.bind(window);
      globalThis.__windowShellCalls = {maximize: 0, minimize: 0};
      window.minimize = () => {
        globalThis.__windowShellCalls.minimize++;
        return minimize();
      };
      window.maximize = () => {
        globalThis.__windowShellCalls.maximize++;
        return maximize();
      };
    });

    await controls.locator('[data-ugram-window-action="minimize"]').click();
    await expect.poll(() => electronApp.evaluate(() => globalThis.__windowShellCalls.minimize)).toBe(1);
    await electronApp.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].restore());

    await controls.locator('[data-ugram-window-action="maximize"]').click();
    await expect.poll(() => electronApp.evaluate(() => globalThis.__windowShellCalls.maximize)).toBe(1);
  } finally {
    await electronApp.close();
  }
});

test('starts the authenticated development control only when explicitly enabled', async() => {
  const directory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-e2e-'));
  const metadataPath = path.join(directory, 'control.json');
  const electronApp = await electronLauncher.launch({
    args: ['.'],
    env: getElectronEnvironment({
      ELECTRON_DEV_SERVER_URL: BASE_URL,
      UGRAM_ELECTRON_DEV_CONTROL: '1',
      UGRAM_ELECTRON_DEV_CONTROL_METADATA: metadataPath
    })
  });

  try {
    await electronApp.firstWindow();
    const metadata = await readMetadataWhenReady(metadataPath);
    const socket = await openControlSocket(metadata);

    try {
      const state = await sendControlMessage(socket, {id: 1, method: 'window.getState'});
      expect(state).toMatchObject({
        id: 1,
        result: {
          visible: true,
          bounds: {width: 1280}
        }
      });
      expect(state.result.bounds.height).toBeGreaterThanOrEqual(860);
      await expect(sendControlMessage(socket, {
        id: 2,
        method: 'renderer.evaluate',
        params: {expression: 'document.title'}
      })).resolves.toEqual({
        id: 2,
        result: {type: 'string', value: 'Ugram Electron window controls'}
      });
    } finally {
      socket.close();
    }
  } finally {
    await electronApp.close();
  }

  await expect.poll(async() => {
    try {
      await readFile(metadataPath, 'utf8');
      return false;
    } catch(error) {
      return error.code === 'ENOENT';
    }
  }).toBe(true);
});
