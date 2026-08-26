// @vitest-environment node

import {mkdtemp, readFile, stat} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';

const nodeRequire = createRequire(import.meta.url);
const webSocketRoot = path.dirname(nodeRequire.resolve('ws/package.json'));
const WebSocket = nodeRequire(path.join(webSocketRoot, 'lib', 'websocket.js'));
const WebSocketServer = nodeRequire(path.join(webSocketRoot, 'lib', 'websocket-server.js'));

const {
  CONTROL_PATH,
  isDevControlEnabled,
  MAX_CONTROL_PAYLOAD,
  startDevControl
} = require('./devControl');

function createWindow() {
  const debuggerApi = {
    attach:      vi.fn(),
    detach:      vi.fn(),
    isAttached:  vi.fn(() => false),
    sendCommand: vi.fn(async() => ({result: {type: 'number', value: 42}}))
  };
  const window = {
    close:         vi.fn(),
    focus:         vi.fn(),
    getBounds:     vi.fn(() => ({x: 1, y: 2, width: 800, height: 600})),
    isDestroyed:   vi.fn(() => false),
    isFocused:     vi.fn(() => true),
    isMaximized:   vi.fn(() => false),
    isMinimized:   vi.fn(() => false),
    isVisible:     vi.fn(() => true),
    maximize:      vi.fn(),
    minimize:      vi.fn(),
    restore:       vi.fn(),
    unmaximize:    vi.fn(),
    webContents:   {debugger: debuggerApi}
  };

  return {debuggerApi, window};
}

function connect(control, options = {}) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://${control.host}:${control.port}${options.path || CONTROL_PATH}`, {
      headers: {
        Authorization: options.authorization || `Bearer ${control.token}`,
        ...(options.origin ? {Origin: options.origin} : {})
      }
    });

    socket.once('open', () => resolve(socket));
    socket.once('error', reject);
  });
}

function send(socket, request) {
  return new Promise((resolve) => {
    socket.once('message', (data) => resolve(JSON.parse(data.toString())));
    socket.send(JSON.stringify(request));
  });
}

function expectRejected(control, options) {
  return new Promise((resolve, reject) => {
    const headers = {
      ...(options.authorization ? {Authorization: options.authorization} : {}),
      ...(options.origin ? {Origin: options.origin} : {})
    };
    const socket = new WebSocket(`ws://${control.host}:${control.port}${options.path || CONTROL_PATH}`, {
      headers
    });

    socket.once('unexpected-response', (_request, response) => {
      resolve(response.statusCode);
      response.resume();
    });
    socket.once('open', () => reject(new Error('Unauthorized control socket opened')));
    socket.once('error', () => {});
  });
}

async function createControl() {
  const directory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-control-'));
  const metadataPath = path.join(directory, 'control.json');
  const {debuggerApi, window} = createWindow();
  const control = await startDevControl({
    isPackaged:      false,
    loadFromDist:    false,
    explicitEnabled: true,
    metadataPath,
    WebSocketServer,
    getWindow:       () => window
  });

  return {control, debuggerApi, metadataPath, window};
}

describe('Electron development control', () => {
  it('requires an explicit flag in an unpackaged development launch', () => {
    expect(isDevControlEnabled({isPackaged: false, loadFromDist: false, explicitEnabled: true})).toBe(true);
    expect(isDevControlEnabled({isPackaged: false, loadFromDist: false, explicitEnabled: false})).toBe(false);
    expect(isDevControlEnabled({isPackaged: false, loadFromDist: false, explicitEnabled: '1'})).toBe(false);
    expect(isDevControlEnabled({isPackaged: false, loadFromDist: true, explicitEnabled: true})).toBe(false);
    expect(isDevControlEnabled({isPackaged: true, loadFromDist: false, explicitEnabled: true})).toBe(false);
  });

  it('binds to loopback with a private random token and removes metadata on teardown', async() => {
    const {control, metadataPath} = await createControl();

    try {
      const metadata = JSON.parse(await readFile(metadataPath, 'utf8'));
      const metadataMode = (await stat(metadataPath)).mode & 0o777;

      expect(metadata).toMatchObject({host: '127.0.0.1', path: '/control', port: control.port});
      expect(metadata.token).toBe(control.token);
      expect(Buffer.from(control.token, 'base64url')).toHaveLength(32);
      expect(metadataMode).toBe(0o600);
    } finally {
      await control.close();
    }

    await expect(readFile(metadataPath, 'utf8')).rejects.toMatchObject({code: 'ENOENT'});
  });

  it('rejects missing or wrong bearer credentials, query credentials, and browser origins', async() => {
    const {control} = await createControl();

    try {
      await expect(expectRejected(control, {})).resolves.toBe(401);
      await expect(expectRejected(control, {authorization: 'Bearer wrong'})).resolves.toBe(401);
      await expect(expectRejected(control, {
        authorization: `Bearer ${control.token}`,
        path:          `${CONTROL_PATH}?token=${control.token}`
      })).resolves.toBe(401);
      await expect(expectRejected(control, {
        authorization: `Bearer ${control.token}`,
        origin:        'http://127.0.0.1'
      })).resolves.toBe(403);
    } finally {
      await control.close();
    }
  });

  it('permits only renderer CDP and the fixed native-window allowlist', async() => {
    const {control, debuggerApi, window} = await createControl();
    const socket = await connect(control);

    try {
      await expect(send(socket, {id: 1, method: 'window.getState'})).resolves.toEqual({
        id: 1,
        result: {
          bounds:    {x: 1, y: 2, width: 800, height: 600},
          focused:   true,
          maximized: false,
          minimized: false,
          visible:   true
        }
      });
      await expect(send(socket, {id: 2, method: 'window.minimize'})).resolves.toEqual({id: 2, result: null});
      expect(window.minimize).toHaveBeenCalledOnce();

      await expect(send(socket, {
        id: 3,
        method: 'renderer.evaluate',
        params: {expression: 'document.title.length'}
      })).resolves.toEqual({id: 3, result: {type: 'number', value: 42}});
      expect(debuggerApi.attach).toHaveBeenCalledWith('1.3');
      expect(debuggerApi.sendCommand).toHaveBeenCalledWith('Runtime.evaluate', {
        expression:    'document.title.length',
        awaitPromise:  true,
        returnByValue: true,
        userGesture:   false
      });

      const rejected = await send(socket, {id: 4, method: 'main.evaluate'});
      expect(rejected).toMatchObject({
        id: 4,
        error: {code: 'CONTROL_REQUEST_REJECTED', message: 'Unsupported control method'}
      });

      debuggerApi.sendCommand.mockResolvedValueOnce({
        result: {type: 'string', value: 'x'.repeat(MAX_CONTROL_PAYLOAD)}
      });
      await expect(send(socket, {
        id: 5,
        method: 'renderer.evaluate',
        params: {expression: 'document.body.innerText'}
      })).resolves.toEqual({
        id: 5,
        error: {
          code: 'CONTROL_RESPONSE_TOO_LARGE',
          message: 'Control response exceeds the payload limit'
        }
      });
    } finally {
      socket.close();
      await control.close();
    }
  });

  it('dispatches bounded mouse and keyboard input through an explicit CDP allowlist', async() => {
    const {control, debuggerApi} = await createControl();
    const socket = await connect(control);

    try {
      await expect(send(socket, {
        id:     1,
        method: 'renderer.input',
        params: {type: 'mousePressed', x: 120, y: 240, button: 'left', clickCount: 1}
      })).resolves.toEqual({
        id:     1,
        result: {command: 'Input.dispatchMouseEvent', type: 'mousePressed'}
      });
      expect(debuggerApi.sendCommand).toHaveBeenCalledWith('Input.dispatchMouseEvent', {
        type:       'mousePressed',
        x:          120,
        y:          240,
        button:     'left',
        clickCount: 1
      });

      await expect(send(socket, {
        id:     2,
        method: 'renderer.input',
        params: {type: 'keyDown', key: 'A', code: 'KeyA', modifiers: 8}
      })).resolves.toEqual({
        id:     2,
        result: {command: 'Input.dispatchKeyEvent', type: 'keyDown'}
      });
      expect(debuggerApi.sendCommand).toHaveBeenCalledWith('Input.dispatchKeyEvent', {
        type:      'keyDown',
        key:       'A',
        code:      'KeyA',
        modifiers: 8
      });

      await expect(send(socket, {
        id:     3,
        method: 'renderer.input',
        params: {type: 'char', text: 'hello'}
      })).resolves.toEqual({
        id:     3,
        result: {command: 'Input.dispatchKeyEvent', type: 'char'}
      });
      expect(debuggerApi.sendCommand).toHaveBeenCalledWith('Input.dispatchKeyEvent', {
        type: 'char',
        text: 'hello'
      });
    } finally {
      socket.close();
      await control.close();
    }
  });

  it('rejects unsupported renderer input fields and unsafe ranges', async() => {
    const {control, debuggerApi} = await createControl();
    const socket = await connect(control);

    try {
      const cases = [
        {
          id:     1,
          params: {type: 'mousePressed', x: 10, y: 20, button: 'left', script: 'Runtime.evaluate'}
        },
        {
          id:     2,
          params: {type: 'mousePressed', x: -1, y: 20, button: 'left'}
        },
        {
          id:     3,
          params: {type: 'mouseWheel', x: 10, y: 20, deltaX: 0, deltaY: 0}
        },
        {
          id:     4,
          params: {type: 'keyDown', key: 'A', modifiers: 16}
        },
        {
          id:     5,
          params: {type: 'char', text: ''}
        }
      ];

      for(const request of cases) {
        const response = await send(socket, {method: 'renderer.input', ...request});
        expect(response).toMatchObject({
          id:    request.id,
          error: {code: 'CONTROL_REQUEST_REJECTED'}
        });
      }

      expect(debuggerApi.sendCommand).not.toHaveBeenCalled();
    } finally {
      socket.close();
      await control.close();
    }
  });

  it('closes connections that exceed the bounded payload', async() => {
    const {control} = await createControl();
    const socket = await connect(control);

    try {
      const closeCode = new Promise((resolve) => socket.once('close', resolve));
      socket.send('x'.repeat(MAX_CONTROL_PAYLOAD + 1));
      await expect(closeCode).resolves.toBe(1009);
    } finally {
      await control.close();
    }
  });
});
