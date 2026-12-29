// @vitest-environment node

import {EventEmitter} from 'node:events';
import {mkdtemp, readFile, rm, stat, writeFile} from 'node:fs/promises';
import net from 'node:net';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';

const {
  buildProxyRules,
  createProxyManager,
  PROXY_CHANNELS,
  PROXY_PREFS_FILENAME
} = require('./proxyManager');

const tempDirs = [];

async function createTempPrefsPath() {
  const dir = await mkdtemp(path.join(tmpdir(), 'ugram-proxy-test-'));
  tempDirs.push(dir);
  return path.join(dir, PROXY_PREFS_FILENAME);
}

function createSessionMock() {
  const calls = [];
  const defaultSession = {
    setProxy: vi.fn(async(config) => {
      calls.push(config);
    })
  };
  return {
    calls,
    defaultSession,
    session: {defaultSession}
  };
}

function createIpcMainMock() {
  const handlers = new Map();
  return {
    handlers,
    handle: vi.fn((channel, fn) => {
      handlers.set(channel, fn);
    }),
    removeHandler: vi.fn((channel) => {
      handlers.delete(channel);
    }),
    invoke(channel, ...args) {
      const fn = handlers.get(channel);
      if(!fn) throw new Error(`Missing handler for ${channel}`);
      return fn({}, ...args);
    }
  };
}

afterEach(async() => {
  while(tempDirs.length) {
    const dir = tempDirs.pop();
    await rm(dir, {recursive: true, force: true});
  }
});

describe('Electron Proxy Manager', () => {
  it('persists proxy profiles to ugram-proxy-prefs.json with 0o600 permissions and reloads them', async() => {
    const prefsPath = await createTempPrefsPath();
    const {calls, session} = createSessionMock();

    const manager = createProxyManager({session, prefsPath});
    await manager.initialApplyPromise;

    expect(manager.getState()).toEqual({
      enabled:     false,
      activeId:    null,
      proxies:     [],
      activeProxy: null
    });
    expect(calls).toEqual([{mode: 'direct'}]);

    const afterSave = await manager.saveProxy({
      id:       'p-socks',
      type:     'socks5',
      host:     '127.0.0.1',
      port:     1080,
      username: 'alice',
      password: 'secret'
    });
    expect(afterSave.proxies).toEqual([{
      id:       'p-socks',
      type:     'socks5',
      host:     '127.0.0.1',
      port:     1080,
      username: 'alice',
      password: 'secret'
    }]);
    expect(afterSave.activeId).toBe('p-socks');
    expect(afterSave.enabled).toBe(false);

    const enabledState = await manager.setEnabled(true);
    expect(enabledState.enabled).toBe(true);
    expect(calls.at(-1)).toEqual({proxyRules: 'socks5://127.0.0.1:1080'});

    const fileStats = await stat(prefsPath);
    expect(fileStats.mode & 0o777).toBe(0o600);

    const raw = JSON.parse(await readFile(prefsPath, 'utf8'));
    expect(raw).toEqual({
      enabled:  true,
      activeId: 'p-socks',
      proxies:  [{
        id:       'p-socks',
        type:     'socks5',
        host:     '127.0.0.1',
        port:     1080,
        username: 'alice',
        password: 'secret'
      }]
    });

    manager.destroy();

    // Reload into a fresh manager instance and verify automatic session.setProxy application
    const secondMock = createSessionMock();
    const reloaded = createProxyManager({session: secondMock.session, prefsPath});
    await reloaded.initialApplyPromise;
    expect(reloaded.getState().enabled).toBe(true);
    expect(reloaded.getState().activeId).toBe('p-socks');
    expect(secondMock.calls).toEqual([{proxyRules: 'socks5://127.0.0.1:1080'}]);
    reloaded.destroy();
  });

  it('switches between SOCKS5 and HTTP proxies and clears via {mode: direct} when disabled or deleted', async() => {
    const prefsPath = await createTempPrefsPath();
    const {calls, session} = createSessionMock();
    const manager = createProxyManager({session, prefsPath});
    await manager.initialApplyPromise;

    await manager.saveProxy({id: 'p1', type: 'socks5', host: '127.0.0.1', port: 1080});
    await manager.saveProxy({id: 'p2', type: 'http', host: 'proxy.example.com', port: 8080});
    await manager.setEnabled(true);
    expect(calls.at(-1)).toEqual({proxyRules: 'socks5://127.0.0.1:1080'});

    await manager.setActive('p2');
    expect(calls.at(-1)).toEqual({proxyRules: 'http://proxy.example.com:8080'});

    await manager.setEnabled(false);
    expect(calls.at(-1)).toEqual({mode: 'direct'});

    await manager.setEnabled(true);
    expect(calls.at(-1)).toEqual({proxyRules: 'http://proxy.example.com:8080'});

    // Deleting active proxy falls back to remaining proxy
    const afterDeleteActive = await manager.deleteProxy('p2');
    expect(afterDeleteActive.activeId).toBe('p1');
    expect(afterDeleteActive.enabled).toBe(true);
    expect(calls.at(-1)).toEqual({proxyRules: 'socks5://127.0.0.1:1080'});

    // Deleting last proxy disables proxy and resets to direct
    const afterDeleteLast = await manager.deleteProxy('p1');
    expect(afterDeleteLast.activeId).toBeNull();
    expect(afterDeleteLast.enabled).toBe(false);
    expect(calls.at(-1)).toEqual({mode: 'direct'});

    manager.destroy();
  });

  it('validates proxy rules including IPv6 hosts and rejects malformed inputs', async() => {
    expect(buildProxyRules({type: 'socks5', host: '::1', port: 1080})).toBe('socks5://[::1]:1080');
    expect(buildProxyRules({type: 'http', host: '10.0.0.2', port: 3128})).toBe('http://10.0.0.2:3128');

    const prefsPath = await createTempPrefsPath();
    const {session} = createSessionMock();
    const manager = createProxyManager({session, prefsPath});
    await manager.initialApplyPromise;

    await expect(manager.saveProxy({type: 'ftp', host: '127.0.0.1', port: 21})).rejects.toThrow(/Invalid proxy profile/);
    await expect(manager.saveProxy({type: 'http', host: 'bad host;direct://', port: 8080})).rejects.toThrow(/Invalid proxy profile/);
    await expect(manager.saveProxy({type: 'socks5', host: '127.0.0.1', port: 70000})).rejects.toThrow(/Invalid proxy profile/);

    manager.destroy();
  });

  it('probes TCP reachability with real net.connect and handles errors and timeouts', async() => {
    const prefsPath = await createTempPrefsPath();
    const {session} = createSessionMock();

    const server = net.createServer((socket) => {
      socket.end();
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const {port} = server.address();

    const manager = createProxyManager({session, prefsPath});
    await manager.initialApplyPromise;

    try {
      await manager.saveProxy({id: 'live', type: 'socks5', host: '127.0.0.1', port});
      const okResult = await manager.testProxy('live');
      expect(okResult.ok).toBe(true);
      expect(typeof okResult.latencyMs).toBe('number');
      expect(okResult.latencyMs).toBeGreaterThanOrEqual(0);
      expect(okResult.error).toBeNull();

      // Missing proxy id
      const missingResult = await manager.testProxy('does-not-exist');
      expect(missingResult).toEqual({
        ok:        false,
        latencyMs: null,
        error:     'Proxy not found'
      });

      // Timeout path via mock connectImpl
      const timeoutResult = await manager.testProxy(
        {type: 'http', host: '198.51.100.1', port: 8080},
        {
          timeoutMs: 100,
          connectImpl: () => {
            const fakeSocket = new EventEmitter();
            fakeSocket.setTimeout = vi.fn();
            fakeSocket.destroy = vi.fn();
            return fakeSocket;
          }
        }
      );
      expect(timeoutResult).toEqual({
        ok:        false,
        latencyMs: null,
        error:     'Connection timed out'
      });
    } finally {
      manager.destroy();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('registers IPC handlers on ipcMain, supplies proxy auth on app login, and cleans up on destroy', async() => {
    const prefsPath = await createTempPrefsPath();
    await writeFile(prefsPath, '{invalid-json', 'utf8');
    const {session} = createSessionMock();
    const ipcMain = createIpcMainMock();
    const appEmitter = new EventEmitter();

    const manager = createProxyManager({
      session,
      ipcMain,
      prefsPath,
      app: appEmitter
    });
    await manager.initialApplyPromise;

    expect([...ipcMain.handlers.keys()]).toEqual(Object.values(PROXY_CHANNELS));

    const saved = await ipcMain.invoke(PROXY_CHANNELS.saveProxy, {
      id:       'ipc-proxy',
      type:     'http',
      host:     'proxy.internal',
      port:     3128,
      username: 'ugram-user',
      password: 'ugram-pass'
    });
    expect(saved.proxies).toHaveLength(1);

    await ipcMain.invoke(PROXY_CHANNELS.setEnabled, true);
    const loginEvent = {preventDefault: vi.fn()};
    const loginCallback = vi.fn();
    appEmitter.emit('login', loginEvent, {}, {}, {isProxy: true, host: 'proxy.internal'}, loginCallback);
    expect(loginEvent.preventDefault).toHaveBeenCalledTimes(1);
    expect(loginCallback).toHaveBeenCalledWith('ugram-user', 'ugram-pass');

    manager.destroy();
    expect(ipcMain.handlers.size).toBe(0);
    expect(appEmitter.listenerCount('login')).toBe(0);
  });
});
