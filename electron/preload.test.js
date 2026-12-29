import {readFileSync} from 'node:fs';
import path from 'node:path';
import {runInNewContext} from 'node:vm';
import {describe, expect, it} from 'vitest';

const preloadSource = readFileSync(path.join(process.cwd(), 'electron/preload.js'), 'utf8');

function loadPreload(platform, argv = []) {
  let exposedHelpers;
  const sentMessages = [];
  const invokedMessages = [];
  const listeners = new Map();

  runInNewContext(preloadSource, {
    process: {platform, argv},
    require: (moduleName) => {
      expect(moduleName).toBe('electron');

      return {
        contextBridge: {
          exposeInMainWorld: (_name, helpers) => {
            exposedHelpers = helpers;
          }
        },
        ipcRenderer: {
          send: (...message) => sentMessages.push(message),
          sendSync: () => ({locale: 'pt-BR', hourCycle: 'h23', platform, source: 'test'}),
          invoke: (...message) => {
            invokedMessages.push(message);
            return Promise.resolve({ok: true});
          },
          on: (channel, fn) => {
            if(!listeners.has(channel)) listeners.set(channel, new Set());
            listeners.get(channel).add(fn);
          },
          removeListener: (channel, fn) => {
            listeners.get(channel)?.delete(fn);
          }
        }
      };
    }
  });

  const emit = (channel, payload) => {
    for(const fn of listeners.get(channel) || []) {
      fn({}, payload);
    }
  };

  return {emit, helpers: exposedHelpers, invokedMessages, listeners, sentMessages};
}

describe('Electron preload window shell, multimodal, and bridge APIs', () => {
  it('exposes the shell, multimodal, and bridge APIs required by the renderer', async() => {
    const {emit, helpers, invokedMessages, listeners, sentMessages} = loadPreload('linux');

    expect(Object.keys(helpers)).toEqual([
      'openExternal',
      'setContentProtection',
      'windowControls',
      'multimodal',
      'bridge',
      'pip',
      'automation',
      'desktopPrefs',
      'downloads',
      'spellcheck',
      'proxy',
      'popout',
      'mediaTranscode',
      'locale'
    ]);
    expect(Object.keys(helpers.windowControls)).toEqual([
      'platform',
      'isCustomWindow',
      'close',
      'minimize',
      'toggleMaximize'
    ]);
    expect(Object.keys(helpers.multimodal)).toEqual([
      'isEmbeddedTelegramView',
      'getState',
      'switchMode',
      'focusWorkspace',
      'setBounds',
      'setOverlayVisible',
      'setDrawerInset',
      'setAccountPopover',
      'navigate',
      'reload',
      'goBack',
      'goForward',
      'openExternalView',
      'addAccount',
      'switchAccount',
      'switchTelegramAccount',
      'warmTelegramAccounts',
      'renameAccount',
      'removeAccount',
      'onStateChange'
    ]);
    expect(helpers.multimodal.isEmbeddedTelegramView).toBe(false);
    expect(Object.keys(helpers.bridge)).toEqual([
      'share',
      'getHistory',
      'clearHistory',
      'deliver',
      'onIncoming',
      'onUpdate'
    ]);
    expect(Object.keys(helpers.pip)).toEqual([
      'supported',
      'focusMainWindow'
    ]);
    expect(Object.keys(helpers.automation)).toEqual([
      'getState',
      'saveRule',
      'deleteRule',
      'toggleRule',
      'setMasterEnabled',
      'testRule',
      'clearRuns',
      'deleteRun',
      'pruneRuns',
      'clearSeen',
      'cancelPendingJob',
      'openChat',
      'listTelegramPeers',
      'triggerManual',
      'reportTelegramIncoming',
      'onTelegramRequest',
      'sendTelegramResponse',
      'onStateChange'
    ]);
    expect(Object.keys(helpers.desktopPrefs)).toEqual([
      'get',
      'set'
    ]);
    expect(Object.keys(helpers.downloads)).toEqual([
      'getDownloadsDir',
      'setDownloadsDir',
      'chooseDownloadsDir',
      'saveFileAs',
      'saveToDownloads',
      'openFile',
      'showInFolder',
      'getHistory',
      'onProgress',
      'onCompleted'
    ]);
    expect(Object.keys(helpers.spellcheck)).toEqual([
      'getState',
      'getAvailableLanguages',
      'getLanguages',
      'setLanguages',
      'setEnabled',
      'addWord'
    ]);
    expect(Object.keys(helpers.proxy)).toEqual([
      'getState',
      'setEnabled',
      'setActive',
      'saveProxy',
      'deleteProxy',
      'testProxy'
    ]);
    expect(Object.keys(helpers.popout)).toEqual([
      'openChat',
      'openMedia',
      'closeAll',
      'list'
    ]);
    expect(Object.keys(helpers.mediaTranscode)).toEqual([
      'isAvailable',
      'createSession',
      'closeSession',
      'onRangeRequest'
    ]);
    expect(helpers.pip.supported).toBe(true);
    expect(helpers.windowControls).toMatchObject({
      platform:       'linux',
      isCustomWindow: true
    });

    helpers.openExternal('https://example.com');
    helpers.setContentProtection(1);
    helpers.windowControls.close();
    helpers.windowControls.minimize();
    helpers.windowControls.toggleMaximize();
    helpers.pip.focusMainWindow();

    expect(sentMessages).toEqual([
      ['ugram-open-external', 'https://example.com'],
      ['ugram-content-protection', true],
      ['ugram-window-close'],
      ['ugram-window-minimize'],
      ['ugram-window-toggle-maximize'],
      ['ugram-pip-focus-main']
    ]);

    await helpers.multimodal.getState();
    await helpers.multimodal.switchMode('x');
    await helpers.multimodal.focusWorkspace('telegram');
    await helpers.multimodal.focusWorkspace('whatsapp', 'acc-2');
    await helpers.multimodal.setBounds({x: 0, y: 40, width: 1200, height: 800});
    await helpers.multimodal.setOverlayVisible(1);
    await helpers.multimodal.setOverlayVisible({open: false, rightInset: 400});
    await helpers.multimodal.setDrawerInset(420);
    await helpers.multimodal.setAccountPopover({open: true, x: 240, y: 38, width: 304, height: 180});
    await helpers.multimodal.navigate('x', 'https://x.com/explore');
    await helpers.multimodal.reload('whatsapp', {ignoreCache: true});
    await helpers.multimodal.goBack('x');
    await helpers.multimodal.goForward('x');
    await helpers.multimodal.openExternalView('whatsapp');
    await helpers.multimodal.addAccount('whatsapp', {label: 'Work'});
    await helpers.multimodal.switchAccount('whatsapp', 'acc-2');
    await helpers.multimodal.switchTelegramAccount(2, {preserveHash: true, hash: '#@durov'});
    await helpers.multimodal.warmTelegramAccounts([1, 2, 3]);
    await helpers.multimodal.renameAccount('whatsapp', 'acc-2', 'Office');
    await helpers.multimodal.removeAccount('whatsapp', 'acc-2');

    await helpers.bridge.share({source: 'telegram', target: 'x', text: 'hi'});
    await helpers.bridge.getHistory({limit: 10});
    await helpers.bridge.clearHistory();
    await helpers.bridge.deliver({id: 'abc', target: 'whatsapp'});

    await helpers.automation.getState();
    await helpers.automation.saveRule({id: 'r1', name: 'Rule 1'});
    await helpers.automation.toggleRule('r1', false);
    await helpers.automation.setMasterEnabled(true);
    await helpers.automation.testRule('r1', {url: 'https://x.com/a/status/1'});
    await helpers.automation.clearRuns();
    await helpers.automation.clearSeen('r1');
    await helpers.automation.deleteRule('r1');
    await helpers.automation.listTelegramPeers();
    await helpers.automation.triggerManual({url: 'https://example.com'});
    await helpers.desktopPrefs.get();
    await helpers.desktopPrefs.set({closeToTray: true, minimizeToTray: true, startOnLogin: true});
    await helpers.downloads.getDownloadsDir();
    await helpers.downloads.setDownloadsDir('/tmp/ugram-downloads');
    await helpers.downloads.chooseDownloadsDir();
    await helpers.downloads.saveFileAs({fileName: 'report.pdf', data: new Uint8Array([1, 2])});
    await helpers.downloads.saveToDownloads({fileName: 'photo_1.jpg', data: new Uint8Array([3, 4])});
    await helpers.downloads.openFile('/tmp/ugram-downloads/report.pdf');
    await helpers.downloads.showInFolder('/tmp/ugram-downloads/report.pdf');
    await helpers.downloads.getHistory();
    await helpers.spellcheck.getState();
    await helpers.spellcheck.getAvailableLanguages();
    await helpers.spellcheck.getLanguages();
    await helpers.spellcheck.setLanguages(['en-US', 'pt-BR']);
    await helpers.spellcheck.setEnabled(1);
    await helpers.spellcheck.addWord('Ugram');
    await helpers.proxy.getState();
    await helpers.proxy.setEnabled(1);
    await helpers.proxy.setActive('p1');
    await helpers.proxy.saveProxy({type: 'socks5', host: '127.0.0.1', port: 1080});
    await helpers.proxy.deleteProxy('p1');
    await helpers.proxy.testProxy('p1');
    await helpers.proxy.testProxy({type: 'http', host: '127.0.0.1', port: 8080}, {timeoutMs: 2000});
    await helpers.popout.openChat({peerId: -10042, threadId: 7, title: 'General'});
    await helpers.popout.openMedia({peerId: -10042, mid: 88, title: 'clip.mp4'});
    await helpers.popout.list();
    await helpers.popout.closeAll();
    await helpers.mediaTranscode.isAvailable();
    await helpers.mediaTranscode.createSession({mimeType: 'video/mp4', fileSize: 4096, duration: 12});
    await helpers.mediaTranscode.closeSession('sess-1');
    helpers.automation.reportTelegramIncoming({peerId: 10, mid: 20});
    helpers.automation.sendTelegramResponse({requestId: 'req-1', ok: true, result: {}});

    expect(invokedMessages).toEqual([
      ['ugram-multimodal-get-state'],
      ['ugram-multimodal-switch-mode', 'x'],
      ['ugram-multimodal-focus-workspace', {mode: 'telegram'}],
      ['ugram-multimodal-focus-workspace', {mode: 'whatsapp', accountId: 'acc-2'}],
      ['ugram-multimodal-set-bounds', {x: 0, y: 40, width: 1200, height: 800}],
      ['ugram-multimodal-set-overlay-visible', true],
      ['ugram-multimodal-set-overlay-visible', {open: false, rightInset: 400}],
      ['ugram-multimodal-set-drawer-inset', 420],
      ['ugram-multimodal-set-account-popover', {open: true, x: 240, y: 38, width: 304, height: 180}],
      ['ugram-multimodal-navigate', {target: 'x', url: 'https://x.com/explore'}],
      ['ugram-multimodal-reload', {target: 'whatsapp', ignoreCache: true}],
      ['ugram-multimodal-go-back', 'x'],
      ['ugram-multimodal-go-forward', 'x'],
      ['ugram-multimodal-open-external-view', 'whatsapp'],
      ['ugram-multimodal-add-account', {mode: 'whatsapp', label: 'Work'}],
      ['ugram-multimodal-switch-account', {mode: 'whatsapp', accountId: 'acc-2'}],
      ['ugram-multimodal-switch-telegram-account', {accountNumber: 2, preserveHash: true, hash: '#@durov'}],
      ['ugram-multimodal-warm-telegram-accounts', [1, 2, 3]],
      ['ugram-multimodal-rename-account', {mode: 'whatsapp', accountId: 'acc-2', label: 'Office'}],
      ['ugram-multimodal-remove-account', {mode: 'whatsapp', accountId: 'acc-2'}],
      ['ugram-bridge-share', {source: 'telegram', target: 'x', text: 'hi'}],
      ['ugram-bridge-get-history', {limit: 10}],
      ['ugram-bridge-clear-history'],
      ['ugram-bridge-deliver', {id: 'abc', target: 'whatsapp'}],
      ['ugram-automation-get-state'],
      ['ugram-automation-save-rule', {id: 'r1', name: 'Rule 1'}],
      ['ugram-automation-toggle-rule', {ruleId: 'r1', enabled: false}],
      ['ugram-automation-set-master-enabled', true],
      ['ugram-automation-test-rule', {ruleId: 'r1', sampleEvent: {url: 'https://x.com/a/status/1'}}],
      ['ugram-automation-clear-runs'],
      ['ugram-automation-clear-seen', 'r1'],
      ['ugram-automation-delete-rule', 'r1'],
      ['ugram-automation-list-telegram-peers'],
      ['ugram-automation-trigger-manual', {url: 'https://example.com'}],
      ['ugram-desktop-get-prefs'],
      ['ugram-desktop-set-prefs', {closeToTray: true, minimizeToTray: true, startOnLogin: true}],
      ['ugram-downloads-get-dir'],
      ['ugram-downloads-set-dir', '/tmp/ugram-downloads'],
      ['ugram-downloads-choose-dir'],
      ['ugram-downloads-save-as', {fileName: 'report.pdf', data: new Uint8Array([1, 2])}],
      ['ugram-downloads-save-to-dir', {fileName: 'photo_1.jpg', data: new Uint8Array([3, 4])}],
      ['ugram-downloads-open-file', '/tmp/ugram-downloads/report.pdf'],
      ['ugram-downloads-show-in-folder', '/tmp/ugram-downloads/report.pdf'],
      ['ugram-downloads-get-history'],
      ['ugram-spellcheck-get-state'],
      ['ugram-spellcheck-get-available-languages'],
      ['ugram-spellcheck-get-languages'],
      ['ugram-spellcheck-set-languages', ['en-US', 'pt-BR']],
      ['ugram-spellcheck-set-enabled', true],
      ['ugram-spellcheck-add-word', 'Ugram'],
      ['ugram-proxy-get-state'],
      ['ugram-proxy-set-enabled', true],
      ['ugram-proxy-set-active', 'p1'],
      ['ugram-proxy-save-proxy', {type: 'socks5', host: '127.0.0.1', port: 1080}],
      ['ugram-proxy-delete-proxy', 'p1'],
      ['ugram-proxy-test-proxy', 'p1'],
      ['ugram-proxy-test-proxy', {type: 'http', host: '127.0.0.1', port: 8080}, {timeoutMs: 2000}],
      ['ugram-popout-open-chat', {peerId: -10042, threadId: 7, title: 'General'}],
      ['ugram-popout-open-media', {peerId: -10042, mid: 88, title: 'clip.mp4'}],
      ['ugram-popout-list'],
      ['ugram-popout-close-all'],
      ['ugram-media-transcode-available'],
      ['ugram-media-transcode-create', {mimeType: 'video/mp4', fileSize: 4096, duration: 12}],
      ['ugram-media-transcode-close', 'sess-1']
    ]);
    expect(sentMessages.slice(-2)).toEqual([
      ['ugram-automation-telegram-incoming', {peerId: 10, mid: 20}],
      ['ugram-automation-telegram-response', {requestId: 'req-1', ok: true, result: {}}]
    ]);

    const autoStateEvents = [];
    const autoReqEvents = [];
    const unsubAutoState = helpers.automation.onStateChange((payload) => autoStateEvents.push(payload));
    const unsubAutoReq = helpers.automation.onTelegramRequest((payload) => autoReqEvents.push(payload));
    emit('ugram-automation-state-changed', {masterEnabled: true});
    emit('ugram-automation-telegram-request', {requestId: 'req-2', action: 'listPeers'});
    expect(autoStateEvents).toEqual([{masterEnabled: true}]);
    expect(autoReqEvents).toEqual([{requestId: 'req-2', action: 'listPeers'}]);
    unsubAutoState();
    unsubAutoReq();
    expect(listeners.get('ugram-automation-state-changed').size).toBe(0);
    expect(listeners.get('ugram-automation-telegram-request').size).toBe(0);

    const stateEvents = [];
    const incomingEvents = [];
    const updateEvents = [];

    const unsubState = helpers.multimodal.onStateChange((payload) => stateEvents.push(payload));
    const unsubIncoming = helpers.bridge.onIncoming((payload) => incomingEvents.push(payload));
    const unsubUpdate = helpers.bridge.onUpdate((payload) => updateEvents.push(payload));

    emit('ugram-multimodal-state-changed', {activeMode: 'x'});
    emit('ugram-bridge-incoming', {id: '1'});
    emit('ugram-bridge-updated', {history: []});

    expect(stateEvents).toEqual([{activeMode: 'x'}]);
    expect(incomingEvents).toEqual([{id: '1'}]);
    expect(updateEvents).toEqual([{history: []}]);

    unsubState();
    unsubIncoming();
    unsubUpdate();

    expect(listeners.get('ugram-multimodal-state-changed').size).toBe(0);
    expect(listeners.get('ugram-bridge-incoming').size).toBe(0);
    expect(listeners.get('ugram-bridge-updated').size).toBe(0);

    const downloadProgressEvents = [];
    const downloadCompletedEvents = [];
    const unsubDownloadProgress = helpers.downloads.onProgress((payload) => downloadProgressEvents.push(payload));
    const unsubDownloadCompleted = helpers.downloads.onCompleted((payload) => downloadCompletedEvents.push(payload));

    emit('ugram-downloads-progress', {id: 'dl-1', progress: 0.5});
    emit('ugram-downloads-completed', {id: 'dl-1', filePath: '/tmp/report.pdf', progress: 1});

    expect(downloadProgressEvents).toEqual([{id: 'dl-1', progress: 0.5}]);
    expect(downloadCompletedEvents).toEqual([{id: 'dl-1', filePath: '/tmp/report.pdf', progress: 1}]);

    unsubDownloadProgress();
    unsubDownloadCompleted();

    expect(listeners.get('ugram-downloads-progress').size).toBe(0);
    expect(listeners.get('ugram-downloads-completed').size).toBe(0);

    const transcodeRangeEvents = [];
    const unsubTranscodeRange = helpers.mediaTranscode.onRangeRequest((payload) => transcodeRangeEvents.push(payload));
    emit('ugram-media-transcode-range-request', {
      requestId: 'req-1',
      sessionId: 'sess-1',
      start: 0,
      end: 1023,
      uploadUrl: 'http://127.0.0.1:45678/chunk/req-1?token=abc'
    });
    expect(transcodeRangeEvents).toEqual([{
      requestId: 'req-1',
      sessionId: 'sess-1',
      start: 0,
      end: 1023,
      uploadUrl: 'http://127.0.0.1:45678/chunk/req-1?token=abc'
    }]);
    unsubTranscodeRange();
    expect(listeners.get('ugram-media-transcode-range-request').size).toBe(0);
  });

  it('reports native macOS controls without enabling the custom shell', () => {
    const {helpers} = loadPreload('darwin');

    expect(helpers.windowControls).toMatchObject({
      platform:       'darwin',
      isCustomWindow: false
    });
  });

  it('flags embedded Telegram WebContentsView and disables duplicate custom window controls', () => {
    const {helpers} = loadPreload('linux', ['electron', '--ugram-embedded-telegram']);

    expect(helpers.multimodal.isEmbeddedTelegramView).toBe(true);
    expect(helpers.windowControls).toMatchObject({
      platform:       'linux',
      isCustomWindow: false
    });
  });

  it('flags popover views and disables duplicate custom window controls', () => {
    const {helpers} = loadPreload('linux', ['electron', '--ugram-popover']);

    expect(helpers.multimodal.isEmbeddedTelegramView).toBe(false);
    expect(helpers.windowControls).toMatchObject({
      platform:       'linux',
      isCustomWindow: false
    });
  });

  it('flags popout views and disables duplicate custom window controls', () => {
    const {helpers} = loadPreload('linux', ['electron', '--ugram-popout']);

    expect(helpers.multimodal.isEmbeddedTelegramView).toBe(false);
    expect(helpers.windowControls).toMatchObject({
      platform:       'linux',
      isCustomWindow: false
    });
  });
});
