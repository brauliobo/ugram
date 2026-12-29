// @vitest-environment node

import {mkdtemp, readFile, stat, writeFile} from 'node:fs/promises';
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
  hasDevControlFlag,
  isDevControlEnabled,
  MAX_CONTROL_PAYLOAD,
  resolveDevControlOptions,
  startDevControl
} = require('./devControl');

function createDebuggerMock(defaultValue = 42) {
  return {
    attach:      vi.fn(),
    detach:      vi.fn(),
    isAttached:  vi.fn(() => false),
    sendCommand: vi.fn(async() => ({result: {type: 'number', value: defaultValue}}))
  };
}

function createWindow() {
  const debuggerApi = createDebuggerMock(42);
  let bounds = {x: 1, y: 2, width: 800, height: 600};
  const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const window = {
    close:       vi.fn(),
    focus:       vi.fn(),
    getBounds:   vi.fn(() => ({...bounds})),
    setBounds:   vi.fn((next) => {
      bounds = {...next};
    }),
    isDestroyed: vi.fn(() => false),
    isFocused:   vi.fn(() => true),
    isMaximized: vi.fn(() => false),
    isMinimized: vi.fn(() => false),
    isVisible:   vi.fn(() => true),
    maximize:    vi.fn(),
    minimize:    vi.fn(),
    restore:     vi.fn(),
    show:        vi.fn(),
    unmaximize:  vi.fn(),
    webContents: {
      debugger:          debuggerApi,
      capturePage:       vi.fn(async() => ({toPNG: () => pngBuffer, getSize: () => ({width: 800, height: 600})})),
      executeJavaScript: vi.fn(async(code) => `ran:${code}`),
      getTitle:          vi.fn(() => 'Ugram'),
      getURL:            vi.fn(() => 'http://localhost:18180/'),
      isLoading:         vi.fn(() => false),
      openDevTools:      vi.fn()
    }
  };

  return {debuggerApi, pngBuffer, window};
}

function createMultimodalMock() {
  const xDebugger = createDebuggerMock(99);
  const xPng = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
  const xWebContents = {
    debugger:          xDebugger,
    capturePage:       vi.fn(async() => ({toPNG: () => xPng, getSize: () => ({width: 1000, height: 700})})),
    executeJavaScript: vi.fn(async(code) => `x:${code}`),
    openDevTools:      vi.fn()
  };

  const redditDebugger = createDebuggerMock(77);
  const redditWebContents = {
    debugger:          redditDebugger,
    capturePage:       vi.fn(async() => ({toPNG: () => xPng, getSize: () => ({width: 1000, height: 700})})),
    executeJavaScript: vi.fn(async(code) => `reddit:${code}`),
    openDevTools:      vi.fn()
  };

  const state = {
    activeMode:     'telegram',
    overlayVisible: false,
    bounds:         {x: 0, y: 40, width: 800, height: 560}
  };

  const multimodal = {
    getState:       vi.fn(() => ({...state})),
    listViews:      vi.fn(() => [
      {target: 'telegram', mode: 'telegram', active: state.activeMode === 'telegram', mounted: true, created: true, unreadCount: 0},
      {target: 'x', mode: 'x', active: state.activeMode === 'x', mounted: state.activeMode === 'x', created: true, unreadCount: 2},
      {target: 'whatsapp', mode: 'whatsapp', active: state.activeMode === 'whatsapp', mounted: false, created: false, unreadCount: 0},
      {target: 'reddit', mode: 'reddit', active: state.activeMode === 'reddit', mounted: state.activeMode === 'reddit', created: true, unreadCount: 3}
    ]),
    switchMode:     vi.fn(async(mode) => {
      state.activeMode = mode;
      return {...state};
    }),
    navigate:       vi.fn(async(target, url) => ({target, url})),
    reload:         vi.fn((target, options) => ({target, reloaded: true, ignoreCache: !!options?.ignoreCache})),
    goBack:         vi.fn((target) => ({target, moved: 'back'})),
    goForward:      vi.fn((target) => ({target, moved: 'forward'})),
    getConsoleLogs: vi.fn((target, opts) => ({target: target || 'telegram', entries: [{level: 'info', message: 'hi'}], clear: !!opts?.clear})),
    injectScript:   vi.fn(async(target, code) => `injected:${target}:${code}`),
    openDevTools:   vi.fn((target, opts) => ({target, opened: true, mode: opts?.mode || 'detach'})),
    refreshConfig:  vi.fn(() => ({
      modes:        ['telegram', 'x', 'whatsapp', 'reddit'],
      addedModes:   ['reddit'],
      shareTargets: ['telegram', 'x', 'whatsapp', 'reddit', 'bridge'],
      refreshedAt:  12345
    })),
    getWebContents: vi.fn((target) => {
      if(target === 'x') return xWebContents;
      if(target === 'reddit') return redditWebContents;
      return null;
    }),
    listAccounts:   vi.fn((mode) => ({
      mode:            mode || 'whatsapp',
      activeAccountId: 'default',
      accounts:        [{id: 'default', label: 'Account 1', active: true}]
    })),
    addAccount:     vi.fn(async(mode, opts) => ({
      activeMode: mode,
      account:    {id: 'acc-2', label: opts?.label || 'Account 2', active: true}
    })),
    switchAccount:  vi.fn(async(mode, accountId) => ({
      activeMode: mode,
      account:    {id: accountId, label: 'Account 2', active: true}
    })),
    renameAccount:  vi.fn(async(mode, accountId, label) => ({
      activeMode: mode,
      account:    {id: accountId, label, active: true}
    })),
    removeAccount:  vi.fn(async(mode, accountId) => ({
      activeMode:       mode,
      removedAccountId: accountId
    }))
  };

  return {multimodal, redditDebugger, xDebugger, xWebContents};
}

function createBridgeMock() {
  const history = [];
  return {
    share:        vi.fn(async(payload) => {
      const item = {id: 'share-1', ...payload, status: 'delivered'};
      history.unshift(item);
      return {item, delivered: true, method: 'ipc-telegram'};
    }),
    getHistory:   vi.fn(({limit} = {}) => history.slice(0, limit || 50)),
    clearHistory: vi.fn(() => {
      history.length = 0;
      return {cleared: true, count: 0};
    })
  };
}

function createTrayMock() {
  let closeToTray = true;
  return {
    getState:       vi.fn(() => ({
      available:     true,
      closeToTray,
      isQuitting:    false,
      iconPath:      '/app/dist/assets/img/favicon-32x32.png',
      tooltip:       'Ugram',
      activeMode:    'telegram',
      unreadCounts:  {telegram: 0, x: 0, whatsapp: 0, reddit: 0},
      totalUnread:   0,
      windowVisible: true
    })),
    setCloseToTray: vi.fn((enabled) => {
      closeToTray = Boolean(enabled);
      return {
        available:     true,
        closeToTray,
        isQuitting:    false,
        iconPath:      '/app/dist/assets/img/favicon-32x32.png',
        tooltip:       'Ugram',
        activeMode:    'telegram',
        unreadCounts:  {telegram: 0, x: 0, whatsapp: 0, reddit: 0},
        totalUnread:   0,
        windowVisible: true
      };
    })
  };
}

function createAutomationMock() {
  const state = {
    version:       1,
    masterEnabled: true,
    rules:         [{id: 'rule-1', name: 'X likes -> Saved', enabled: true, trigger: {type: 'x.like'}, stats: {triggered: 2, succeeded: 2}}],
    pendingJobs:   [],
    runs:          [{id: 'run-1', ruleId: 'rule-1', ruleName: 'X likes -> Saved', status: 'succeeded', startedAt: 1700000000000}],
    seenCount:     3
  };
  return {
    getState:          vi.fn(() => ({...state, rules: state.rules.map((r) => ({...r})), runs: [...state.runs]})),
    setMasterEnabled:  vi.fn((enabled) => {
      state.masterEnabled = Boolean(enabled);
      return {...state};
    }),
    saveRule:          vi.fn((rule) => ({rule: {id: rule.id || 'rule-new', ...rule}, state: {...state}})),
    deleteRule:        vi.fn((ruleId) => ({deletedId: ruleId, state: {...state}})),
    toggleRule:        vi.fn((ruleId, enabled) => {
      const rule = state.rules.find((r) => r.id === ruleId);
      if(!rule) throw new Error(`Automation rule not found: ${ruleId}`);
      rule.enabled = typeof enabled === 'boolean' ? enabled : !rule.enabled;
      return {rule: {...rule}, state: {...state}};
    }),
    testRule:          vi.fn(async(ruleId) => ({run: {id: 'run-test', ruleId, status: 'succeeded'}, state: {...state}})),
    clearRuns:         vi.fn(() => {
      state.runs = [];
      return {...state};
    }),
    clearSeen:         vi.fn(() => {
      state.seenCount = 0;
      return {...state};
    }),
    listTelegramPeers: vi.fn(async() => ({peers: [{peerId: 100, title: 'Saved Messages'}], error: null})),
    triggerManual:     vi.fn(async(payload) => ({runs: [{id: 'run-manual', payload}], state: {...state}}))
  };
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

async function createControl(extra = {}) {
  const directory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-control-'));
  const metadataPath = path.join(directory, 'control.json');
  const {debuggerApi, pngBuffer, window} = createWindow();
  const {multimodal, xDebugger} = createMultimodalMock();
  const bridge = createBridgeMock();
  const automation = createAutomationMock();
  const tray = createTrayMock();
  const appMock = {getVersion: () => '1.0.0'};

  const control = await startDevControl({
    isPackaged:      false,
    loadFromDist:    false,
    explicitEnabled: true,
    metadataPath,
    rootDir:         directory,
    WebSocketServer,
    getWindow:       () => window,
    getMultimodal:   () => (extra.withoutMultimodal ? null : multimodal),
    getBridge:       () => (extra.withoutBridge ? null : bridge),
    getAutomation:   () => (extra.withoutAutomation ? null : automation),
    getTray:         () => (extra.withoutTray ? null : tray),
    getApp:          () => appMock
  });

  return {automation, bridge, control, debuggerApi, directory, metadataPath, multimodal, pngBuffer, tray, window, xDebugger};
}

describe('Electron development control', () => {
  it('requires an explicit flag in an unpackaged development launch', () => {
    expect(isDevControlEnabled({isPackaged: false, loadFromDist: false, explicitEnabled: true})).toBe(true);
    expect(isDevControlEnabled({isPackaged: false, loadFromDist: false, explicitEnabled: false})).toBe(false);
    expect(isDevControlEnabled({isPackaged: false, loadFromDist: false, explicitEnabled: '1'})).toBe(false);
    expect(isDevControlEnabled({isPackaged: false, loadFromDist: true, explicitEnabled: true})).toBe(false);
    expect(isDevControlEnabled({isPackaged: true, loadFromDist: false, explicitEnabled: true})).toBe(false);
    expect(MAX_CONTROL_PAYLOAD).toBe(8 * 1024 * 1024);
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

  it('permits window, renderer CDP, main.evaluate, and rejects unknown methods or oversized responses', async() => {
    const {control, debuggerApi, window} = await createControl();
    const socket = await connect(control);

    try {
      await expect(send(socket, {id: 1, method: 'window.getState'})).resolves.toEqual({
        id:     1,
        result: {
          bounds:    {x: 1, y: 2, width: 800, height: 600},
          focused:   true,
          maximized: false,
          minimized: false,
          visible:   true
        }
      });

      await expect(send(socket, {
        id:     2,
        method: 'window.setBounds',
        params: {width: 1200, height: 900}
      })).resolves.toMatchObject({
        id:     2,
        result: {bounds: {x: 1, y: 2, width: 1200, height: 900}}
      });
      expect(window.setBounds).toHaveBeenCalledWith({x: 1, y: 2, width: 1200, height: 900});

      await expect(send(socket, {id: 3, method: 'window.minimize'})).resolves.toEqual({id: 3, result: null});
      expect(window.minimize).toHaveBeenCalledOnce();

      await expect(send(socket, {
        id:     4,
        method: 'renderer.evaluate',
        params: {expression: 'document.title.length'}
      })).resolves.toEqual({id: 4, result: {type: 'number', value: 42}});
      expect(debuggerApi.attach).toHaveBeenCalledWith('1.3');
      expect(debuggerApi.sendCommand).toHaveBeenCalledWith('Runtime.evaluate', {
        expression:    'document.title.length',
        awaitPromise:  true,
        returnByValue: true,
        userGesture:   false
      });

      await expect(send(socket, {
        id:     5,
        method: 'main.evaluate',
        params: {expression: 'app.getVersion()'}
      })).resolves.toEqual({id: 5, result: {type: 'string', value: '1.0.0'}});

      const rejected = await send(socket, {id: 6, method: 'unknown.method'});
      expect(rejected).toMatchObject({
        id:    6,
        error: {code: 'CONTROL_REQUEST_REJECTED', message: 'Unsupported control method'}
      });

      debuggerApi.sendCommand.mockResolvedValueOnce({
        result: {type: 'string', value: 'x'.repeat(MAX_CONTROL_PAYLOAD)}
      });
      await expect(send(socket, {
        id:     7,
        method: 'renderer.evaluate',
        params: {expression: 'document.body.innerText'}
      })).resolves.toEqual({
        id:    7,
        error: {
          code:    'CONTROL_RESPONSE_TOO_LARGE',
          message: 'Control response exceeds the payload limit'
        }
      });
    } finally {
      socket.close();
      await control.close();
    }
  });

  it('supports view commands, target-scoped CDP, bridge commands, screenshots, and hot module reload', async() => {
    const {bridge, control, directory, multimodal, xDebugger} = await createControl();
    const socket = await connect(control);

    try {
      const viewsRes = await send(socket, {id: 1, method: 'view.list'});
      expect(viewsRes.result.activeMode).toBe('telegram');
      expect(viewsRes.result.views).toHaveLength(4);

      const switchRes = await send(socket, {id: 2, method: 'view.switch', params: {mode: 'x'}});
      expect(switchRes.result.activeMode).toBe('x');

      const switchRedditRes = await send(socket, {id: 21, method: 'view.switch', params: {mode: 'reddit'}});
      expect(switchRedditRes.result.activeMode).toBe('reddit');

      const evalReddit = await send(socket, {id: 22, method: 'renderer.evaluate', params: {target: 'reddit', expression: '1+1'}});
      expect(evalReddit).toEqual({id: 22, result: {type: 'number', value: 77}});

      const invalidTargetRes = await send(socket, {id: 23, method: 'renderer.evaluate', params: {target: 'unknown', expression: '1'}});
      expect(invalidTargetRes).toMatchObject({
        id:    23,
        error: {code: 'CONTROL_REQUEST_REJECTED', message: 'Unsupported target view: unknown'}
      });

      const evalX = await send(socket, {id: 3, method: 'renderer.evaluate', params: {target: 'x', expression: '1+1'}});
      expect(evalX).toEqual({id: 3, result: {type: 'number', value: 99}});
      expect(xDebugger.attach).toHaveBeenCalledWith('1.3');

      const inputX = await send(socket, {
        id:     4,
        method: 'renderer.input',
        params: {target: 'x', type: 'char', text: 'ok'}
      });
      expect(inputX).toEqual({id: 4, result: {command: 'Input.dispatchKeyEvent', type: 'char'}});
      expect(xDebugger.sendCommand).toHaveBeenCalledWith('Input.dispatchKeyEvent', {type: 'char', text: 'ok'});

      const shotRes = await send(socket, {
        id:     5,
        method: 'view.screenshot',
        params: {target: 'telegram', savePath: 'snap.png', includeBase64: true}
      });
      expect(shotRes.result).toMatchObject({
        target: 'telegram',
        path:   path.join(directory, 'tmp', 'screenshots', 'snap.png'),
        width:  800,
        height: 600
      });
      expect(shotRes.result.dataUrl).toMatch(/^data:image\/png;base64,/);
      const savedBytes = await readFile(shotRes.result.path);
      expect(savedBytes.length).toBe(shotRes.result.bytes);

      const injectRes = await send(socket, {
        id:     6,
        method: 'view.injectScript',
        params: {target: 'x', code: 'window.__patched = true'}
      });
      expect(injectRes.result).toEqual({target: 'x', value: 'injected:x:window.__patched = true'});

      const shareRes = await send(socket, {
        id:     7,
        method: 'bridge.share',
        params: {source: 'x', target: 'telegram', text: 'hello'}
      });
      expect(shareRes.result.delivered).toBe(true);
      expect(bridge.share).toHaveBeenCalledOnce();

      const listRes = await send(socket, {id: 8, method: 'bridge.list', params: {limit: 5}});
      expect(listRes.result.items).toHaveLength(1);

      const clearRes = await send(socket, {id: 9, method: 'bridge.clear'});
      expect(clearRes.result).toEqual({cleared: true, count: 0});

      const consoleRes = await send(socket, {id: 10, method: 'view.console', params: {target: 'telegram', limit: 10}});
      expect(consoleRes.result.entries).toHaveLength(1);
      expect(multimodal.getConsoleLogs).toHaveBeenCalledWith('telegram', {limit: 10, clear: false});

      const reloadRes = await send(socket, {id: 11, method: 'control.reloadModules'});
      expect(reloadRes.result.reloaded).toContain('multimodalConstants.js');
      expect(reloadRes.result.reloaded).toContain('devControlHandlers.js');
      expect(typeof reloadRes.result.reloadedAt).toBe('number');
      expect(multimodal.refreshConfig).toHaveBeenCalledOnce();
      expect(reloadRes.result.multimodal).toEqual({
        modes:        ['telegram', 'x', 'whatsapp', 'reddit'],
        addedModes:   ['reddit'],
        shareTargets: ['telegram', 'x', 'whatsapp', 'reddit', 'bridge'],
        refreshedAt:  12345
      });

      // Verify socket remains open and functional right after hot reload
      const postReloadState = await send(socket, {id: 12, method: 'window.getState'});
      expect(postReloadState.result.visible).toBe(true);

      // Account control commands & accountId routing
      const listAccRes = await send(socket, {id: 30, method: 'account.list', params: {mode: 'whatsapp'}});
      expect(listAccRes.result.accounts).toHaveLength(1);
      expect(multimodal.listAccounts).toHaveBeenCalledWith('whatsapp');

      const addAccRes = await send(socket, {id: 31, method: 'account.add', params: {mode: 'whatsapp', label: 'Work'}});
      expect(addAccRes.result.account).toMatchObject({id: 'acc-2', label: 'Work'});
      expect(multimodal.addAccount).toHaveBeenCalledWith('whatsapp', {label: 'Work'});

      const switchAccRes = await send(socket, {id: 32, method: 'account.switch', params: {mode: 'whatsapp', accountId: 'acc-2'}});
      expect(switchAccRes.result.account.id).toBe('acc-2');

      const renameAccRes = await send(socket, {id: 33, method: 'account.rename', params: {mode: 'whatsapp', accountId: 'acc-2', label: 'Office'}});
      expect(renameAccRes.result.account.label).toBe('Office');

      const removeAccRes = await send(socket, {id: 34, method: 'account.remove', params: {mode: 'whatsapp', accountId: 'acc-2'}});
      expect(removeAccRes.result.removedAccountId).toBe('acc-2');

      await send(socket, {id: 35, method: 'renderer.evaluate', params: {target: 'x', accountId: 'acc-2', expression: '1+1'}});
      expect(multimodal.getWebContents).toHaveBeenCalledWith('x', {createIfMissing: true, accountId: 'acc-2'});

      // System tray commands
      const trayStateRes = await send(socket, {id: 36, method: 'tray.getState'});
      expect(trayStateRes.result).toMatchObject({available: true, closeToTray: true, tooltip: 'Ugram'});

      const setTrayOffRes = await send(socket, {id: 37, method: 'tray.setCloseToTray', params: {enabled: false}});
      expect(setTrayOffRes.result.closeToTray).toBe(false);

      const invalidTrayRes = await send(socket, {id: 38, method: 'tray.setCloseToTray', params: {enabled: 'yes'}});
      expect(invalidTrayRes).toMatchObject({
        id:    38,
        error: {code: 'CONTROL_REQUEST_REJECTED', message: 'enabled must be a boolean'}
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

  it('routes target="telegram" to isolated Telegram WebContentsView and target="shell" to mainWindow', async() => {
    const directory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-control-isolated-'));
    const metadataPath = path.join(directory, 'control.json');
    const {debuggerApi: shellDebugger, window} = createWindow();
    const telegramDebugger = createDebuggerMock(555);
    const telegramWebContents = {
      debugger:    telegramDebugger,
      capturePage: vi.fn(async() => ({toPNG: () => Buffer.from([0x89, 0x50, 0x4e, 0x47]), getSize: () => ({width: 1280, height: 822})}))
    };
    const {multimodal} = createMultimodalMock();
    multimodal.getWebContents.mockImplementation((target) => {
      if(target === 'telegram') return telegramWebContents;
      if(target === 'shell') return window.webContents;
      return null;
    });

    const control = await startDevControl({
      isPackaged:      false,
      loadFromDist:    false,
      explicitEnabled: true,
      metadataPath,
      rootDir:         directory,
      WebSocketServer,
      getWindow:       () => window,
      getMultimodal:   () => multimodal
    });
    const socket = await connect(control);

    try {
      const tgEval = await send(socket, {
        id:     1,
        method: 'renderer.evaluate',
        params: {target: 'telegram', expression: 'window.location.href'}
      });
      expect(tgEval).toEqual({id: 1, result: {type: 'number', value: 555}});
      expect(telegramDebugger.sendCommand).toHaveBeenCalledOnce();
      expect(shellDebugger.sendCommand).not.toHaveBeenCalled();

      const shellEval = await send(socket, {
        id:     2,
        method: 'renderer.evaluate',
        params: {target: 'shell', expression: 'document.getElementById("ugram-multimodal-bar") !== null'}
      });
      expect(shellEval).toEqual({id: 2, result: {type: 'number', value: 42}});
      expect(shellDebugger.sendCommand).toHaveBeenCalledOnce();
    } finally {
      socket.close();
      await control.close();
    }
  });

  it('supports zero-dependency HTTP POST control in packaged mode via --dev-control / UGRAM_DEV_CONTROL=1', async() => {
    expect(hasDevControlFlag(['ugram', '--dev-control'])).toBe(true);
    expect(hasDevControlFlag(['ugram', '--ugram-dev-control'])).toBe(true);
    expect(hasDevControlFlag(['ugram'])).toBe(false);

    const resolvedPackaged = resolveDevControlOptions({
      argv:         ['ugram', '--dev-control'],
      env:          {},
      isPackaged:   true,
      loadFromDist: true,
      userDataDir:  '/tmp/ugram-user-data',
      rootDir:      '/usr/lib/ugram'
    });
    expect(resolvedPackaged).toEqual({
      allowPackaged:   true,
      enabled:         true,
      explicitEnabled: true,
      metadataPath:    '/tmp/ugram-user-data/ugram-dev-control.json'
    });

    const resolvedDisabled = resolveDevControlOptions({
      argv:         ['ugram'],
      env:          {UGRAM_ELECTRON_DEV_CONTROL: '1'},
      isPackaged:   true,
      loadFromDist: true,
      userDataDir:  '/tmp/ugram-user-data',
      rootDir:      '/usr/lib/ugram'
    });
    expect(resolvedDisabled.enabled).toBe(false);

    const directory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-control-http-'));
    const metadataPath = path.join(directory, 'ugram-dev-control.json');
    const screenshotsDir = path.join(directory, 'shots');
    const {window} = createWindow();

    const control = await startDevControl({
      isPackaged:      true,
      loadFromDist:    true,
      explicitEnabled: true,
      allowPackaged:   true,
      WebSocketServer: null,
      metadataPath,
      screenshotsDir,
      rootDir:         '/usr/lib/ugram',
      getWindow:       () => window
    });

    try {
      expect(control.transport).toBe('http');

      const {sendControlRequest} = await import('../scripts/lib/electronControlClient.mjs');
      const state = await sendControlRequest('window.getState', undefined, {metadataPath});
      expect(state).toEqual({
        bounds:    {x: 1, y: 2, width: 800, height: 600},
        focused:   true,
        maximized: false,
        minimized: false,
        visible:   true
      });

      const shot = await sendControlRequest('view.screenshot', {target: 'telegram', savePath: 'packaged.png', includeBase64: false}, {metadataPath});
      expect(shot.path).toBe(path.join(screenshotsDir, 'packaged.png'));

      const unauthorizedRes = await fetch(`http://${control.host}:${control.port}${control.path}`, {
        method:  'POST',
        headers: {'Content-Type': 'application/json'},
        body:    JSON.stringify({id: 1, method: 'window.getState'})
      });
      expect(unauthorizedRes.status).toBe(401);

      const originRes = await fetch(`http://${control.host}:${control.port}${control.path}`, {
        method:  'POST',
        headers: {
          'Authorization': `Bearer ${control.token}`,
          'Content-Type':  'application/json',
          'Origin':        'http://127.0.0.1'
        },
        body: JSON.stringify({id: 1, method: 'window.getState'})
      });
      expect(originRes.status).toBe(403);
    } finally {
      await control.close();
    }
  });

  it('supports automation.*, view.waitReady, window.show, and loopback file staging/upload/save', async() => {
    const {automation, control, directory, window} = await createControl();
    const socket = await connect(control);

    try {
      // window.show & view.waitReady
      await expect(send(socket, {id: 1, method: 'window.show'})).resolves.toEqual({id: 1, result: null});
      expect(window.show).toHaveBeenCalledOnce();

      const readyRes = await send(socket, {id: 2, method: 'view.waitReady', params: {target: 'telegram'}});
      expect(readyRes.result).toMatchObject({target: 'telegram', ready: true, loading: false});

      // automation.* commands
      const autoState = await send(socket, {id: 3, method: 'automation.getState'});
      expect(autoState.result.masterEnabled).toBe(true);
      expect(autoState.result.rules).toHaveLength(1);

      const masterOff = await send(socket, {id: 4, method: 'automation.setMasterEnabled', params: {enabled: false}});
      expect(masterOff.result.masterEnabled).toBe(false);

      const toggleOff = await send(socket, {id: 5, method: 'automation.toggleRule', params: {ruleId: 'rule-1', enabled: false}});
      expect(toggleOff.result.rule.enabled).toBe(false);

      const testRun = await send(socket, {id: 6, method: 'automation.testRule', params: {ruleId: 'rule-1'}});
      expect(testRun.result.run.status).toBe('succeeded');

      await send(socket, {id: 7, method: 'automation.clearRuns'});
      expect(automation.clearRuns).toHaveBeenCalledOnce();

      await send(socket, {id: 8, method: 'automation.clearSeen', params: {ruleId: 'rule-1'}});
      expect(automation.clearSeen).toHaveBeenCalledWith('rule-1');

      // file.stage + streaming GET /control/file/<token>
      const samplePath = path.join(directory, 'ugram-android-debug.apk');
      const payload = Buffer.from('PK\x03\x04fake-apk-binary-contents');
      await writeFile(samplePath, payload);

      const staged = await send(socket, {id: 9, method: 'file.stage', params: {path: samplePath}});
      expect(staged.result).toMatchObject({
        name: 'ugram-android-debug.apk',
        mime: 'application/vnd.android.package-archive',
        size: payload.length
      });
      expect(staged.result.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/control\/file\//);

      const fetched = await fetch(staged.result.url);
      expect(fetched.status).toBe(200);
      expect(fetched.headers.get('access-control-allow-origin')).toBe('*');
      expect(fetched.headers.get('content-type')).toBe('application/vnd.android.package-archive');
      const fetchedBytes = Buffer.from(await fetched.arrayBuffer());
      expect(fetchedBytes.equals(payload)).toBe(true);

      // Unknown staged file token -> 404
      const missingRes = await fetch(`http://${control.host}:${control.port}/control/file/nonexistent-token`);
      expect(missingRes.status).toBe(404);

      // file.stageUpload + streaming PUT /control/upload/<token>
      const uploadDest = path.join(directory, 'downloaded', 'out.bin');
      const uploadStage = await send(socket, {id: 10, method: 'file.stageUpload', params: {path: uploadDest}});
      const putRes = await fetch(uploadStage.result.url, {method: 'PUT', body: payload});
      expect(putRes.status).toBe(200);
      expect(await putRes.json()).toEqual({path: uploadDest, size: payload.length});
      expect((await readFile(uploadDest)).equals(payload)).toBe(true);

      // Token is one-time for upload
      const replayPut = await fetch(uploadStage.result.url, {method: 'PUT', body: payload});
      expect(replayPut.status).toBe(404);

      // file.save
      const savedPath = path.join(directory, 'saved.txt');
      const saved = await send(socket, {
        id:     11,
        method: 'file.save',
        params: {path: savedPath, base64: Buffer.from('hello world').toString('base64')}
      });
      expect(saved.result).toEqual({path: savedPath, size: 11});
      expect(await readFile(savedPath, 'utf8')).toBe('hello world');
    } finally {
      socket.close();
      await control.close();
    }
  });
});
