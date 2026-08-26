import {expect, test} from '@playwright/test';
import {createServer} from 'node:net';
import {createServer as createHttpServer} from 'node:http';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import WebSocket from 'ws';
import {launchElectron} from './launch.js';

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

function startStaleOriginServer(port) {
  const server = createHttpServer((request, response) => {
    const url = new URL(request.url, `http://localhost:${port}`);

    if(url.pathname === '/stale-sw.js') {
      response.writeHead(200, {'content-type': 'application/javascript'});
      response.end(`
        self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
        self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
        self.addEventListener('fetch', (event) => {
          if(event.request.url.endsWith('/src/pages/bootstrapIm.js')) {
            event.respondWith(new Response('throw new Error("stale service worker")', {
              headers: {'content-type': 'application/javascript'}
            }));
          }
        });
      `);
      return;
    }

    response.writeHead(200, {'content-type': 'text/html'});
    response.end('<!doctype html><title>Electron storage seed</title>');
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '::', () => resolve(server));
  });
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

async function seedStaleOrigin(testDirectory, port) {
  const server = await startStaleOriginServer(port);
  let electronApp;

  try {
    const environment = {
      ...process.env,
      ELECTRON_DEV_SERVER_URL: `http://localhost:${port}/`,
      UGRAM_ELECTRON_DEV_CONTROL: '0',
      XDG_CONFIG_HOME: testDirectory
    };
    delete environment.ELECTRON_RUN_AS_NODE;

    electronApp = await launchElectron({
      args: ['.'],
      env: environment
    });
    const page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await page.evaluate(async() => {
      localStorage.setItem('electron-dev-persistence', 'localstorage-kept');
      await new Promise((resolve, reject) => {
        const request = indexedDB.open('electron-dev-smoke', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('state');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const transaction = request.result.transaction('state', 'readwrite');
          transaction.objectStore('state').put('indexeddb-kept', 'sentinel');
          transaction.onerror = () => reject(transaction.error);
          transaction.oncomplete = () => resolve();
        };
      });
      const registration = await navigator.serviceWorker.register('/stale-sw.js', {scope: '/'});
      await navigator.serviceWorker.ready;

      if(!registration.active) {
        throw new Error('Stale service worker did not activate');
      }
    });
  } finally {
    await electronApp?.close();
    await closeServer(server);
  }
}

async function waitForJson(filePath, child, output) {
  const deadline = Date.now() + 30_000;

  while(Date.now() < deadline) {
    if(child.exitCode !== null) {
      throw new Error(`Electron wrapper exited with ${child.exitCode}:\n${output.join('')}`);
    }

    try {
      return JSON.parse(await readFile(filePath, 'utf8'));
    } catch(error) {
      await delay(100);
    }
  }

  throw new Error(`Timed out waiting for ${filePath}:\n${output.join('')}`);
}

function connectControl(metadata) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://${metadata.host}:${metadata.port}${metadata.path}`, {
      headers: {Authorization: `Bearer ${metadata.token}`}
    });
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error('Timed out connecting to Electron development control'));
    }, 10_000);

    socket.once('open', () => {
      clearTimeout(timeout);
      resolve(socket);
    });
    socket.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
  });
}

function sendControl(socket, request) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Timed out waiting for ${request.method}`)), 10_000);
    socket.once('message', (data) => {
      clearTimeout(timeout);
      const response = JSON.parse(data.toString());

      if(response.error) {
        reject(new Error(response.error.message));
      } else {
        resolve(response.result);
      }
    });
    socket.send(JSON.stringify(request));
  });
}

async function waitForRenderer(socket) {
  const deadline = Date.now() + 30_000;
  let state;

  while(Date.now() < deadline) {
    const value = await sendControl(socket, {
      id: Date.now(),
      method: 'renderer.evaluate',
      params: {
        expression: `JSON.stringify({
          auth: !!document.querySelector('#auth-flow-root'),
          body: document.body.innerText.trim(),
          qrVisible: (() => {
            const card = document.querySelector('[data-testid="auth-sign-qr-card"]');
            const rect = card?.getBoundingClientRect();
            return !!rect && rect.width > 0 && rect.height > 0;
          })(),
          qrText: document.querySelector('[data-testid="auth-sign-qr-card"]')?.innerText.trim() || '',
          qrCodepoints: [...(document.querySelector('[data-testid="auth-sign-qr-card"]')?.innerText || '')]
            .filter((character) => /[\uFFFD\u25A0\u25A1]/u.test(character))
            .map((character) => 'U+' + character.codePointAt(0).toString(16).toUpperCase()),
          qrPrivateUseCodepoints: [...(document.querySelector('[data-testid="auth-sign-qr-card"]')?.innerText || '')]
            .filter((character) => {
              const codepoint = character.codePointAt(0);
              return codepoint >= 0xE000 && codepoint <= 0xF8FF;
            })
            .map((character) => 'U+' + character.codePointAt(0).toString(16).toUpperCase()),
          fonts: {
            roboto: document.fonts.check('16px Roboto'),
            tgico: document.fonts.check('16px tgico')
          },
          pageChats: !!document.querySelector('#page-chats'),
          ready: document.readyState,
          title: document.title
        })`
      }
    });
    state = JSON.parse(value.value);

    if(state.qrVisible && state.qrText.includes('Log in by QR Code')) return state;
    await delay(100);
  }

  throw new Error(`Renderer stayed blank: ${JSON.stringify(state)}`);
}

async function readArchiveState(socket) {
  const value = await sendControl(socket, {
    id: Date.now(),
    method: 'renderer.evaluate',
    params: {
      expression: `(async() => {
        const {mountArchiveDialogE2E} = await import('/src/components/archiveDialog/archiveDialogE2eHarness.js');
        mountArchiveDialogE2E();
        await new Promise((resolve) => setTimeout(resolve, 50));
        const media = document.querySelector('[data-testid="native-archive-dialog"] .archive-dialog-media-content');
        const icon = media?.querySelector('.tgico');
        const result = {
          directText: [...(media?.childNodes || [])]
            .filter((node) => node.nodeType === Node.TEXT_NODE)
            .map((node) => node.textContent)
            .join('')
            .trim(),
          fontReady: document.fonts.check('28px tgico'),
          iconCodepoints: [...(icon?.textContent || '')]
            .map((character) => 'U+' + character.codePointAt(0).toString(16).toUpperCase()),
          iconClass: icon?.className || ''
        };
        window.__archiveDialogE2E.destroy();
        return JSON.stringify(result);
      })()`
    }
  });

  return JSON.parse(value.value);
}

async function readDialogHydrationState(socket) {
  const value = await sendControl(socket, {
    id: Date.now(),
    method: 'renderer.evaluate',
    params: {
      expression: `(async() => {
        const {default: SortedDialogList} = await import('/src/components/sortedDialogList.js');
        const host = document.createElement('div');
        host.style.cssText = 'height: 360px; width: 640px; overflow: auto;';
        document.body.append(host);
        const callbackEvents = [];
        const list = new SortedDialogList({
          appDialogsManager: {},
          indexKey: 'index_0',
          itemSize: 72,
          log: () => {},
          managers: {dialogsStorage: {getDialogIndex: () => 0}},
          onListLengthChange: () => callbackEvents.push('list'),
          requestItemForIdx: () => callbackEvents.push('request'),
          scrollable: {container: host}
        });
        host.append(list.list);
        const dialogRow = document.createElement('li');
        dialogRow.className = 'e2e-hydrated-dialog-row';
        const dialogElement = {dom: {listEl: dialogRow}, destroy() {}};
        const dialog = {type: 'dialog', value: dialogElement};
        list.addDeferredItems([{id: 'hydration-peer', index: 0, value: dialog}], 1);
        const skeletonsDuringHydration = host.querySelectorAll('.loading-dialog-skeleton').length;
        const hydrationDeadline = Date.now() + 500;
        while(host.querySelectorAll('.loading-dialog-skeleton').length && Date.now() < hydrationDeadline) {
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        const skeletonsAfterHydration = host.querySelectorAll('.loading-dialog-skeleton').length;
        const hydratedRows = host.querySelectorAll('.e2e-hydrated-dialog-row').length;

        let resolveCreateItem;
        let canFinish = false;
        list.createItemForKey = () => new Promise((resolve) => resolveCreateItem = resolve);
        const addPromise = list.add('invalidated-add', () => canFinish);
        resolveCreateItem({
          id: 'invalidated-add',
          index: 1,
          value: {dom: {listEl: document.createElement('li')}, destroy() {}}
        });
        await addPromise;
        const invalidatedAddBlocked = !list.has('invalidated-add');

        let resolveIndex;
        list.getIndexForKey = () => new Promise((resolve) => resolveIndex = resolve);
        const updatePromise = list.update('hydration-peer', () => canFinish);
        resolveIndex(2);
        await updatePromise;
        const invalidatedUpdateBlocked = list.getSortedItems().find((item) => item.id === 'hydration-peer').index === 0;

        const result = {
          callbackCount: callbackEvents.length,
          hydratedRows,
          invalidatedAddBlocked,
          invalidatedUpdateBlocked,
          requestCount: callbackEvents.filter((event) => event === 'request').length,
          skeletonsAfterHydration,
          skeletonsDuringHydration
        };
        list.destroy();
        host.remove();
        return JSON.stringify(result);
      })()`
    }
  });

  return JSON.parse(value.value);
}

async function readPersistenceState(socket) {
  const value = await sendControl(socket, {
    id: Date.now(),
    method: 'renderer.evaluate',
    params: {
      expression: `(async() => {
        const registrations = await navigator.serviceWorker.getRegistrations();
        const request = indexedDB.open('electron-dev-smoke');
        const database = await new Promise((resolve, reject) => {
          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve(request.result);
        });
        const indexedDbValue = await new Promise((resolve, reject) => {
          const transaction = database.transaction('state', 'readonly');
          const getRequest = transaction.objectStore('state').get('sentinel');
          getRequest.onerror = () => reject(getRequest.error);
          getRequest.onsuccess = () => resolve(getRequest.result ?? null);
        });
        database.close();
        return JSON.stringify({
          indexedDbValue,
          localStorageValue: localStorage.getItem('electron-dev-persistence'),
          staleServiceWorker: registrations.some((registration) => registration.active?.scriptURL.endsWith('/stale-sw.js'))
        });
      })()`
    }
  });

  return JSON.parse(value.value);
}

test('starts the real Electron dev wrapper with a rendered auth surface', async() => {
  const testDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-wrapper-'));
  const metadataPath = path.join(testDirectory, 'control.json');
  const port = await findFreePort();
  const environment = {
    ...process.env,
    ELECTRON_DEV_PORT: String(port),
    UGRAM_ELECTRON_DEV_CONTROL_METADATA: metadataPath,
    UGRAM_ELECTRON_DEV_CONTROL: '1',
    XDG_CONFIG_HOME: testDirectory
  };
  delete environment.ELECTRON_RUN_AS_NODE;

  const output = [];
  const wrapper = spawn(process.execPath, ['scripts/electron-dev.mjs', '--control'], {
    cwd: process.cwd(),
    detached: true,
    env: environment,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  wrapper.stdout.on('data', (data) => output.push(data.toString()));
  wrapper.stderr.on('data', (data) => output.push(data.toString()));

  let socket;

  try {
    const metadata = await waitForJson(metadataPath, wrapper, output);
    socket = await connectControl(metadata);
    const state = await waitForRenderer(socket);

    expect(state).toMatchObject({
      auth: true,
      pageChats: true,
      qrVisible: true,
      ready: 'complete',
      title: 'Ugram'
    });
    expect(state.body).toContain('Log in by QR Code');
    expect(state.qrText).toContain('Log in by QR Code');
    expect(state.qrText).toContain('Scan with Telegram app on your phone');
    expect(state.qrCodepoints).toEqual([]);
    expect(state.qrPrivateUseCodepoints).toEqual([]);
    expect(state.fonts).toEqual({roboto: true, tgico: true});
    const archive = await readArchiveState(socket);
    expect(archive).toMatchObject({
      directText: '',
      fontReady: true,
      iconClass: expect.stringContaining('tgico')
    });
    expect(archive.iconCodepoints).toHaveLength(1);
    expect(archive.iconCodepoints[0]).toMatch(/^U\+[E-F][0-9A-F]{3,4}$/);
    const hydration = await readDialogHydrationState(socket);
    expect(hydration).toMatchObject({
      hydratedRows: 1,
      invalidatedAddBlocked: true,
      invalidatedUpdateBlocked: true,
      skeletonsAfterHydration: 0
    });
    expect(output.join('')).not.toContain('Failed to fetch dynamically imported module');
  } finally {
    socket?.close();
    if(wrapper.exitCode === null) {
      try {
        process.kill(-wrapper.pid, 'SIGTERM');
      } catch(error) {
        wrapper.kill('SIGTERM');
      }
      await new Promise((resolve) => wrapper.once('exit', resolve));
    }
    await rm(testDirectory, {recursive: true, force: true, maxRetries: 20, retryDelay: 100});
  }
});

test('clears stale dev service workers without clearing persisted auth storage', async() => {
  const testDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-wrapper-storage-'));
  const metadataPath = path.join(testDirectory, 'control.json');
  const port = await findFreePort();
  await seedStaleOrigin(testDirectory, port);

  const environment = {
    ...process.env,
    ELECTRON_DEV_PORT: String(port),
    UGRAM_ELECTRON_DEV_CONTROL_METADATA: metadataPath,
    UGRAM_ELECTRON_DEV_CONTROL: '1',
    XDG_CONFIG_HOME: testDirectory
  };
  delete environment.ELECTRON_RUN_AS_NODE;

  const output = [];
  const wrapper = spawn(process.execPath, ['scripts/electron-dev.mjs', '--control'], {
    cwd: process.cwd(),
    detached: true,
    env: environment,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  wrapper.stdout.on('data', (data) => output.push(data.toString()));
  wrapper.stderr.on('data', (data) => output.push(data.toString()));

  let socket;

  try {
    const metadata = await waitForJson(metadataPath, wrapper, output);
    socket = await connectControl(metadata);
    const state = await waitForRenderer(socket);
    const persistence = await readPersistenceState(socket);

    expect(state.body).toContain('Log in by QR Code');
    expect(persistence).toEqual({
      indexedDbValue: 'indexeddb-kept',
      localStorageValue: 'localstorage-kept',
      staleServiceWorker: false
    });
    expect(output.join('')).not.toContain('Failed to fetch dynamically imported module');
  } finally {
    socket?.close();
    if(wrapper.exitCode === null) {
      try {
        process.kill(-wrapper.pid, 'SIGTERM');
      } catch(error) {
        wrapper.kill('SIGTERM');
      }
      await new Promise((resolve) => wrapper.once('exit', resolve));
    }
    await rm(testDirectory, {recursive: true, force: true, maxRetries: 20, retryDelay: 100});
  }
});
