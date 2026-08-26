import {expect, test} from '@playwright/test';
import {createServer} from 'node:net';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import WebSocket from 'ws';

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
          qrText: document.querySelector('[data-testid="auth-sign-qr-card"]')?.innerText.trim() || '',
          qrCodepoints: [...(document.querySelector('[data-testid="auth-sign-qr-card"]')?.innerText || '')]
            .filter((character) => /[\uFFFD\u25A0\u25A1]/u.test(character))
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

    if(state.body) return state;
    await delay(100);
  }

  throw new Error(`Renderer stayed blank: ${JSON.stringify(state)}`);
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
      ready: 'complete',
      title: 'Ugram'
    });
    expect(state.body).toContain('Log in by QR Code');
    expect(state.qrText).toContain('Log in by QR Code');
    expect(state.qrText).toContain('Scan with Telegram app on your phone');
    expect(state.qrCodepoints).toEqual([]);
    expect(state.fonts).toEqual({roboto: true, tgico: true});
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
