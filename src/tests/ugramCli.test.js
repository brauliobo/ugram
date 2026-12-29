// @vitest-environment node

import {mkdtemp, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {
  extractGlobalFlags,
  getHelpText,
  runUgramCli,
  shouldRunForeground
} from '../../scripts/ugram-cli.mjs';
import {
  parseArgs,
  parseMidList,
  parsePositiveInt
} from '../../scripts/ugram-cli/format.mjs';
import {
  buildDisplayArgs,
  ensureRunning,
  getCandidateMetadataPaths,
  probeRunningInstance,
  resolveElectronBinary,
  resolveLaunchSpec,
  spawnDetachedUgram
} from '../../scripts/ugram-cli/launcher.mjs';

function createBufferStdout() {
  const chunks = [];
  return {
    write(str) {
      chunks.push(String(str));
    },
    output() {
      return chunks.join('');
    }
  };
}

function createMockSession(handler) {
  const calls = [];
  const send = vi.fn(async(method, params, opts) => {
    calls.push({method, params, opts});
    if(handler) {
      return await handler(method, params, opts);
    }
    return null;
  });
  return {
    calls,
    session: {
      reused:       true,
      metadataPath: '/tmp/ugram-dev-control.json',
      metadata:     {pid: 12345, host: '127.0.0.1', port: 19999, path: '/control', token: 'tok'},
      windowState:  {visible: true, focused: true, minimized: false, maximized: false, bounds: {x: 0, y: 0, width: 1280, height: 800}},
      send
    }
  };
}

describe('ugram CLI — argument parsing & format helpers', () => {
  it('parses boolean flags, value flags, --flag=value, and positionals', () => {
    const parsed = parseArgs(['me', '--limit', '15', '--caption=Hello world', '--silent', '--', '--literal'], {
      booleanFlags: ['silent'],
      valueFlags:   ['limit', 'caption']
    });
    expect(parsed).toEqual({
      flags:      {limit: '15', caption: 'Hello world', silent: true},
      positional: ['me', '--literal']
    });
    expect(parsePositiveInt('25', '--limit', 10)).toBe(25);
    expect(() => parsePositiveInt('0', '--limit', 10)).toThrow('--limit must be a positive integer');
    expect(parseMidList('10, 20,10, 30')).toEqual([10, 20, 30]);
    expect(() => parseMidList('abc')).toThrow('Invalid message ID');
  });

  it('detects global --json/-j flags and foreground pass-through flags', () => {
    expect(extractGlobalFlags(['tg', 'chats', '--json', '--limit', '5'])).toEqual({
      json:      true,
      remaining: ['tg', 'chats', '--limit', '5']
    });
    expect(shouldRunForeground(['--dev-control'])).toBe(true);
    expect(shouldRunForeground(['--foreground'])).toBe(true);
    expect(shouldRunForeground(['open'])).toBe(false);
    expect(shouldRunForeground([])).toBe(false);
  });
});

describe('ugram CLI — launcher auto-reuse, detached spawn, and return-after-load', () => {
  it('builds candidate metadata paths in priority order (env -> user config -> repo tmp)', () => {
    const paths = getCandidateMetadataPaths({
      env:      {UGRAM_DEV_CONTROL_METADATA: '/custom/meta.json', XDG_CONFIG_HOME: '/home/u/.cfg'},
      repoRoot: '/repo/ugram',
      homeDir:  '/home/u'
    });
    expect(paths).toEqual([
      '/custom/meta.json',
      '/home/u/.cfg/ugram/ugram-dev-control.json',
      '/repo/ugram/tmp/electron-dev-control.json'
    ]);
  });

  it('resolves Electron binary and Wayland flags for both packaged and dev installs', () => {
    expect(buildDisplayArgs({WAYLAND_DISPLAY: 'wayland-0'})).toContain('--ozone-platform=wayland');
    expect(buildDisplayArgs({DISPLAY: ':0'})).toEqual(['--class=ugram']);

    expect(resolveElectronBinary({
      env:               {UGRAM_ELECTRON_BIN: '/opt/electron'},
      commandExistsImpl: () => false,
      existsSyncImpl:    () => false
    })).toBe('/opt/electron');

    expect(resolveElectronBinary({
      env:               {},
      repoRoot:          '/repo',
      commandExistsImpl: (bin) => bin === 'electron44',
      existsSyncImpl:    () => false
    })).toBe('electron44');

    const packagedSpec = resolveLaunchSpec({
      env:               {UGRAM_APP_DIR: '/usr/lib/ugram', WAYLAND_DISPLAY: 'wayland-0', ELECTRON_RUN_AS_NODE: '1'},
      repoRoot:          '/other',
      existsSyncImpl:    (p) => p === '/usr/lib/ugram/electron/main.js' || p === '/usr/lib/ugram/dist/index.html',
      commandExistsImpl: (bin) => bin === 'electron44'
    });
    expect(packagedSpec.appEntry).toBe('/usr/lib/ugram');
    expect(packagedSpec.loadFromDist).toBe(true);
    expect(packagedSpec.env.ELECTRON_LOAD_DIST).toBe('1');
    expect(packagedSpec.env.ELECTRON_RUN_AS_NODE).toBeUndefined();
    expect(packagedSpec.displayArgs).toContain('--ozone-platform=wayland');
  });

  it('spawns Electron completely detached and unrefs child process', () => {
    const unref = vi.fn();
    const spawnImpl = vi.fn(() => ({pid: 7777, unref}));
    const spec = {
      electronBin: '/usr/bin/electron44',
      appEntry:    '/usr/lib/ugram',
      displayArgs: ['--ozone-platform=wayland'],
      env:         {ELECTRON_LOAD_DIST: '1'}
    };
    const res = spawnDetachedUgram(spec, ['--dev-control'], {spawnImpl});
    expect(res.pid).toBe(7777);
    expect(spawnImpl).toHaveBeenCalledWith(
      '/usr/bin/electron44',
      ['--ozone-platform=wayland', '/usr/lib/ugram', '--dev-control'],
      {env: {ELECTRON_LOAD_DIST: '1'}, detached: true, stdio: 'ignore'}
    );
    expect(unref).toHaveBeenCalledOnce();
  });

  it('reuses an already-running instance and focuses it when focus=true', async() => {
    const sendControl = vi.fn(async(method) => {
      if(method === 'window.getState') {
        return {visible: false, minimized: true, focused: false};
      }
      return null;
    });
    const spawnDetachedImpl = vi.fn();

    const session = await ensureRunning({
      focus:          true,
      candidatePaths: ['/tmp/meta.json'],
      probeImpl:      async() => ({
        metadataPath: '/tmp/meta.json',
        metadata:     {pid: 9001, host: '127.0.0.1', port: 12345, path: '/control', token: 'abc'},
        windowState:  {visible: false, minimized: true, focused: false}
      }),
      spawnDetachedImpl,
      sendControl
    });

    expect(session.reused).toBe(true);
    expect(spawnDetachedImpl).not.toHaveBeenCalled();
    expect(sendControl.mock.calls.map((c) => c[0])).toEqual([
      'window.restore',
      'window.show',
      'window.focus',
      'window.getState'
    ]);
  });

  it('auto-launches detached when not running, polls until loaded, and returns cleanly', async() => {
    let probeCount = 0;
    const probeImpl = vi.fn(async() => {
      probeCount += 1;
      if(probeCount < 3) {
        return null;
      }
      return {
        metadataPath: '/home/u/.config/ugram/ugram-dev-control.json',
        metadata:     {pid: 4242, host: '127.0.0.1', port: 31337, path: '/control', token: 't'},
        windowState:  {visible: true, minimized: false, focused: true}
      };
    });
    const sendControl = vi.fn(async(method) => {
      if(method === 'view.waitReady') return {target: 'telegram', ready: true, loading: false};
      if(method === 'renderer.evaluate') return {type: 'boolean', value: true};
      if(method === 'window.getState') return {visible: true, minimized: false, focused: true};
      return null;
    });
    const spawnDetachedImpl = vi.fn(() => ({pid: 4242}));

    const session = await ensureRunning({
      focus:                 true,
      waitForWindow:         true,
      waitForTelegram:       true,
      pollMs:                1,
      sleepImpl:             async() => {},
      candidatePaths:        ['/home/u/.config/ugram/ugram-dev-control.json'],
      probeImpl,
      resolveLaunchSpecImpl: () => ({electronBin: 'electron44', appEntry: '/usr/lib/ugram', displayArgs: [], env: {}}),
      spawnDetachedImpl,
      sendControl
    });

    expect(session.reused).toBe(false);
    expect(spawnDetachedImpl).toHaveBeenCalledOnce();
    expect(spawnDetachedImpl.mock.calls[0][1]).toEqual(['--dev-control']);
    expect(sendControl.mock.calls.some((c) => c[0] === 'view.waitReady')).toBe(true);
    expect(sendControl.mock.calls.some((c) => c[0] === 'renderer.evaluate')).toBe(true);
  });

  it('probeRunningInstance skips dead PIDs and picks live instance', async() => {
    const files = {
      '/dead.json': JSON.stringify({pid: 111, host: '127.0.0.1', port: 1, path: '/control', token: 'a'}),
      '/live.json': JSON.stringify({pid: 222, host: '127.0.0.1', port: 2, path: '/control', token: 'b'})
    };
    const found = await probeRunningInstance({
      candidatePaths:     ['/dead.json', '/live.json'],
      readFileImpl:       async(p) => files[p],
      isProcessAliveImpl: (pid) => pid === 222,
      sendControl:        async() => ({visible: true, focused: true})
    });
    expect(found.metadataPath).toBe('/live.json');
    expect(found.metadata.pid).toBe(222);
  });

  it('fails fast when Telegram is on the login page instead of hanging until timeout', async() => {
    const sendControl = vi.fn(async(method) => {
      if(method === 'renderer.evaluate') {
        return {value: {ready: false, authPage: true, url: 'http://localhost:18180/'}};
      }
      return {visible: true, focused: true};
    });

    await expect(ensureRunning({
      waitForTelegram: true,
      pollMs:          1,
      timeoutMs:       5000,
      candidatePaths:  ['/tmp/meta.json'],
      probeImpl:       async() => ({
        metadataPath: '/tmp/meta.json',
        metadata:     {pid: 9001, host: '127.0.0.1', port: 12345, path: '/control', token: 'abc'},
        windowState:  {visible: true, minimized: false, focused: true}
      }),
      sendControl
    })).rejects.toThrow('Telegram is not logged in');
  });
});

describe('ugram CLI — top-level commands, Telegram, X, Reddit, WhatsApp, Browser, Bridge & Auto', () => {
  it('returns cleanly after window load on `ugram` (no args) and `ugram open`', async() => {
    const stdout = createBufferStdout();
    const ensureRunningMock = vi.fn(async() => ({
      reused:      false,
      metadata:    {pid: 5555},
      windowState: {visible: true, focused: true}
    }));

    const res1 = await runUgramCli([], {ensureRunning: ensureRunningMock, stdout});
    expect(res1.exitCode).toBe(0);
    expect(ensureRunningMock).toHaveBeenCalledWith({focus: true, waitForWindow: true, timeoutMs: 25000});
    expect(stdout.output()).toBe('');

    const stdoutJson = createBufferStdout();
    const res2 = await runUgramCli(['open', '--json'], {ensureRunning: ensureRunningMock, stdout: stdoutJson});
    expect(res2.exitCode).toBe(0);
    expect(JSON.parse(stdoutJson.output())).toMatchObject({ok: true, pid: 5555});
  });

  it('forwards --dev-control directly to foreground Electron exec', async() => {
    const runForegroundUgram = vi.fn(async() => ({code: 0, signal: null}));
    const resolveLaunchSpecMock = vi.fn(() => ({electronBin: 'electron44', appEntry: '/usr/lib/ugram', displayArgs: [], env: {}}));
    const res = await runUgramCli(['--dev-control'], {
      resolveLaunchSpec: resolveLaunchSpecMock,
      runForegroundUgram
    });
    expect(res.exitCode).toBe(0);
    expect(runForegroundUgram).toHaveBeenCalledWith(expect.any(Object), ['--dev-control']);
  });

  it('handles status, switch, accounts, screenshot, and help', async() => {
    expect(getHelpText()).toContain('ugram tg send-file');
    expect(getHelpText()).toContain('ugram chats');

    const {session, calls} = createMockSession(async(method, params) => {
      if(method === 'view.list') {
        return {activeMode: 'telegram', views: [{mode: 'telegram', target: 'telegram', active: true, created: true, unreadCount: 1, url: 'http://localhost:18181/'}]};
      }
      if(method === 'automation.getState') {
        return {masterEnabled: true, rules: [{id: 'r1', enabled: true}], pendingJobs: [], seenCount: 4};
      }
      if(method === 'account.list') {
        return {mode: params?.mode || 'whatsapp', accounts: [{id: 'default', label: 'Account 1', active: true}]};
      }
      if(method === 'view.switch') return {activeMode: params.mode};
      if(method === 'view.screenshot') return {target: params.target, path: '/tmp/out.png', width: 800, height: 600, bytes: 1234};
      return null;
    });

    const stdout = createBufferStdout();
    await runUgramCli(['status', '--json'], {ensureRunning: async() => session, stdout});
    const statusJson = JSON.parse(stdout.output());
    expect(statusJson.pid).toBe(12345);
    expect(statusJson.activeMode).toBe('telegram');
    expect(statusJson.automation.enabledRules).toBe(1);

    await runUgramCli(['switch', 'x'], {ensureRunning: async() => session, stdout: createBufferStdout()});
    expect(calls.some((c) => c.method === 'view.switch' && c.params.mode === 'x')).toBe(true);

    await runUgramCli(['screenshot', 'x', '--out', '/tmp/x.png'], {ensureRunning: async() => session, stdout: createBufferStdout()});
    expect(calls.some((c) => c.method === 'view.screenshot' && c.params.target === 'x' && c.params.savePath === '/tmp/x.png')).toBe(true);
  });

  it('supports Telegram actions and top-level ergonomic aliases (chats, send, send-file, read, messages)', async() => {
    const tmpDir = await mkdtemp(path.join(tmpdir(), 'ugram-cli-test-'));
    const apkPath = path.join(tmpDir, 'ugram-android-debug.apk');
    await writeFile(apkPath, Buffer.from('fake-apk'));

    const {session, calls} = createMockSession(async(method, params) => {
      if(method === 'file.stage') {
        return {
          url:  'http://127.0.0.1:22222/control/file/tok123',
          name: 'ugram-android-debug.apk',
          mime: 'application/vnd.android.package-archive',
          size: 8
        };
      }
      if(method === 'renderer.evaluate') {
        const expr = params.expression;
        if(expr.includes('appMessagesManager.sendText')) {
          return {value: {sent: true, peerId: 100, title: 'Saved Messages', mid: 901, text: 'hello world'}};
        }
        if(expr.includes('appMessagesManager.sendFile')) {
          return {value: {sent: true, peerId: 100, title: 'Saved Messages', mid: 902, fileName: 'ugram-android-debug.apk', mime: 'application/vnd.android.package-archive', size: 8, caption: 'APK build', isMedia: false}};
        }
        if(expr.includes('appMessagesManager.readHistory')) {
          return {value: {read: true, peerId: 100, title: 'Saved Messages', maxId: 902}};
        }
        if(expr.includes('appMessagesManager.forwardMessages')) {
          return {value: {forwarded: true, fromPeer: {peerId: 100, title: 'Saved Messages'}, mids: [901, 902], targets: [{peerId: -1001, title: 'Channel'}], dropAuthor: true}};
        }
        if(expr.includes('appReactionsManager.sendReaction')) {
          return {value: {reacted: true, peerId: 100, title: 'Saved Messages', mid: 902, emoji: '🔥'}};
        }
        if(expr.includes('rs.managers["appUsersManager"]')) {
          return {value: {id: 100, first_name: 'Braulio'}};
        }
        if(expr.includes('const filterId =')) {
          return {value: {count: 1, total: 1, folderId: 0, query: '', chats: [{peerId: 100, title: 'Saved Messages', kind: 'saved', unreadCount: 0, lastText: 'hi'}]}};
        }
        if(expr.includes('const mids = Array.isArray(res?.history)')) {
          return {value: {peerId: 100, title: 'Saved Messages', count: 1, messages: [{mid: 902, date: 1700000000, isOut: true, text: 'APK build', mediaType: 'document', fileName: 'ugram-android-debug.apk'}]}};
        }
        return {value: {ok: true}};
      }
      return null;
    });

    const ensureRunningMock = vi.fn(async() => session);

    // Top-level `chats` alias
    const chatsOut = createBufferStdout();
    await runUgramCli(['chats', '--limit', '10', '--json'], {ensureRunning: ensureRunningMock, stdout: chatsOut});
    expect(ensureRunningMock).toHaveBeenCalledWith({focus: false, waitForWindow: true, waitForTelegram: true});
    expect(JSON.parse(chatsOut.output()).chats[0].title).toBe('Saved Messages');

    // Top-level `send` alias
    const sendOut = createBufferStdout();
    await runUgramCli(['send', 'me', 'hello', 'world', '--json'], {ensureRunning: ensureRunningMock, stdout: sendOut});
    expect(JSON.parse(sendOut.output())).toMatchObject({sent: true, peerId: 100, mid: 901, text: 'hello world'});

    // `tg send-file` stages file via loopback then calls sendFile
    const fileOut = createBufferStdout();
    await runUgramCli(['tg', 'send-file', 'me', apkPath, '--caption', 'APK build', '--json'], {ensureRunning: ensureRunningMock, stdout: fileOut});
    expect(calls.some((c) => c.method === 'file.stage' && c.params.path === apkPath)).toBe(true);
    expect(JSON.parse(fileOut.output())).toMatchObject({sent: true, fileName: 'ugram-android-debug.apk', mid: 902});

    // Top-level `read` and `messages` aliases
    const readOut = createBufferStdout();
    await runUgramCli(['read', 'me', '--json'], {ensureRunning: ensureRunningMock, stdout: readOut});
    expect(JSON.parse(readOut.output())).toMatchObject({read: true, peerId: 100});

    const msgOut = createBufferStdout();
    await runUgramCli(['messages', 'me', '--limit', '5', '--json'], {ensureRunning: ensureRunningMock, stdout: msgOut});
    expect(JSON.parse(msgOut.output()).messages[0].fileName).toBe('ugram-android-debug.apk');

    // `tg forward`, `tg react`, `tg call`
    const fwdOut = createBufferStdout();
    await runUgramCli(['tg', 'forward', 'me', '901,902', '-1001', '--drop-author', '--json'], {ensureRunning: ensureRunningMock, stdout: fwdOut});
    expect(JSON.parse(fwdOut.output())).toMatchObject({forwarded: true, dropAuthor: true, mids: [901, 902]});

    const reactOut = createBufferStdout();
    await runUgramCli(['tg', 'react', 'me', '902', '🔥', '--json'], {ensureRunning: ensureRunningMock, stdout: reactOut});
    expect(JSON.parse(reactOut.output())).toMatchObject({reacted: true, emoji: '🔥'});

    const callOut = createBufferStdout();
    await runUgramCli(['tg', 'call', 'appUsersManager', 'getSelf', '--json'], {ensureRunning: ensureRunningMock, stdout: callOut});
    expect(JSON.parse(callOut.output())).toEqual({id: 100, first_name: 'Braulio'});
  });

  it('supports X, Reddit, WhatsApp, Browser, Eval, Bridge, and Automations commands', async() => {
    const {session, calls} = createMockSession(async(method, params) => {
      if(method === 'view.navigate') return {target: params.target, url: params.url};
      if(method === 'view.waitReady') return {target: params.target, ready: true, url: 'https://x.com/home', title: 'Home / X'};
      if(method === 'view.switch') return {activeMode: params.mode};
      if(method === 'main.evaluate') return {type: 'string', value: 'main-ok'};
      if(method === 'bridge.share') return {delivered: true, method: 'ipc-telegram', item: {id: 'sh-1'}};
      if(method === 'bridge.list') return {items: [{id: 'sh-1', source: 'x', target: 'telegram', status: 'delivered', text: 'yo'}]};
      if(method === 'automation.getState') {
        return {masterEnabled: true, rules: [{id: 'r1', name: 'Rule 1', enabled: true, trigger: {type: 'x.like'}, stats: {triggered: 1, succeeded: 1}}], pendingJobs: [], runs: [{id: 'run1', ruleId: 'r1', status: 'succeeded', startedAt: 1700000000000}], seenCount: 1};
      }
      if(method === 'automation.setMasterEnabled') return {masterEnabled: params.enabled};
      if(method === 'automation.toggleRule') return {rule: {id: params.ruleId, enabled: params.enabled}};
      if(method === 'automation.testRule') return {run: {id: 'run-test', status: 'succeeded'}};
      if(method === 'renderer.evaluate') {
        if(params.target === 'x') return {value: [{url: 'https://x.com/a/status/1', author: 'Alice', handle: '@alice', text: 'Hello X', hasMedia: false, time: '2026-01-01'}]};
        if(params.target === 'reddit') return {value: [{url: 'https://www.reddit.com/r/linux/comments/1/hi/', title: 'Linux post', subreddit: 'r/linux', author: 'u/bob', score: 42}]};
        if(params.target === 'whatsapp') {
          if(params.expression.includes('openWhatsAppChat')) return {value: {sent: true, chat: 'Mom', text: 'On my way'}};
          return {value: [{name: 'Mom', lastMessage: 'Hi!', unreadCount: 1}]};
        }
        return {value: {url: 'https://example.com', title: 'Example', buttons: [], links: [], inputs: []}};
      }
      return null;
    });

    const ensureRunningMock = async() => session;

    // X feed
    const xOut = createBufferStdout();
    await runUgramCli(['x', 'feed', '--limit', '5', '--json'], {ensureRunning: ensureRunningMock, stdout: xOut});
    expect(JSON.parse(xOut.output()).tweets[0].handle).toBe('@alice');

    // Reddit search
    const redditOut = createBufferStdout();
    await runUgramCli(['reddit', 'search', 'arch', 'linux', '--json'], {ensureRunning: ensureRunningMock, stdout: redditOut});
    expect(calls.some((c) => c.method === 'view.navigate' && c.params.target === 'reddit' && c.params.url.includes('arch%20linux'))).toBe(true);
    expect(JSON.parse(redditOut.output()).posts[0].subreddit).toBe('r/linux');

    // WhatsApp chats + send
    const waChatsOut = createBufferStdout();
    await runUgramCli(['wa', 'chats', '--json'], {ensureRunning: ensureRunningMock, stdout: waChatsOut});
    expect(JSON.parse(waChatsOut.output()).chats[0].name).toBe('Mom');

    const waSendOut = createBufferStdout();
    await runUgramCli(['wa', 'send', 'Mom', 'On', 'my', 'way', '--json'], {ensureRunning: ensureRunningMock, stdout: waSendOut});
    expect(JSON.parse(waSendOut.output())).toMatchObject({sent: true, chat: 'Mom', text: 'On my way'});

    // Browser snapshot + eval main
    const snapOut = createBufferStdout();
    await runUgramCli(['browser', 'snapshot', 'telegram', '--json'], {ensureRunning: ensureRunningMock, stdout: snapOut});
    expect(JSON.parse(snapOut.output())).toMatchObject({target: 'telegram', title: 'Example'});

    const evalOut = createBufferStdout();
    await runUgramCli(['eval', 'main', 'app.getVersion()', '--json'], {ensureRunning: ensureRunningMock, stdout: evalOut});
    expect(JSON.parse(evalOut.output())).toEqual({type: 'string', value: 'main-ok'});

    // Bridge & Automations
    const bridgeOut = createBufferStdout();
    await runUgramCli(['bridge', 'share', '--from', 'x', '--to', 'telegram', '--text', 'hi', '--json'], {ensureRunning: ensureRunningMock, stdout: bridgeOut});
    expect(JSON.parse(bridgeOut.output()).delivered).toBe(true);

    const autoMasterOut = createBufferStdout();
    await runUgramCli(['auto', 'master', 'off', '--json'], {ensureRunning: ensureRunningMock, stdout: autoMasterOut});
    expect(JSON.parse(autoMasterOut.output()).masterEnabled).toBe(false);

    const autoEnableOut = createBufferStdout();
    await runUgramCli(['auto', 'enable', 'r1', '--json'], {ensureRunning: ensureRunningMock, stdout: autoEnableOut});
    expect(JSON.parse(autoEnableOut.output()).rule.enabled).toBe(true);

    const autoTestOut = createBufferStdout();
    await runUgramCli(['auto', 'test', 'r1', '--json'], {ensureRunning: ensureRunningMock, stdout: autoTestOut});
    expect(JSON.parse(autoTestOut.output()).run.status).toBe('succeeded');
  });
});
