import fs from 'node:fs';
import path from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
  DEFAULT_CAPABILITIES,
  PLATFORM_CAPABILITIES,
  PLATFORM_IDS,
  createPlatformHost,
  getPlatformAutomation,
  getPlatformBridge,
  getPlatformDownloads,
  getPlatformHost,
  getPlatformId,
  getPlatformMediaTranscode,
  getPlatformMultimodal,
  getPlatformPip,
  getPlatformPopout,
  getPlatformPrefs,
  getPlatformProxy,
  getPlatformShell,
  getPlatformSpellcheck,
  getPlatformWindow,
  hasPlatformCapability,
  isNativeDesktop,
  isNativeHost,
  isNativeMobile,
  isSafeHostObject,
  registerPlatformAdapter,
  resetPlatformAdapter
} from '@/ugram/platform';
import {createElectronAdapter, isElectronHost} from '@/ugram/platform/adapters/electronAdapter';
import {createAndroidAdapter, isAndroidHost} from '@/ugram/platform/adapters/androidAdapter';
import {createIosAdapter, isIosHost} from '@/ugram/platform/adapters/iosAdapter';
import {createWebAdapter} from '@/ugram/platform/adapters/webAdapter';
import setExternalToAnchor, {getElectronHelpers} from '@helpers/electronHelpers';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';

function walkSourceFiles(dir, results = []) {
  const entries = fs.readdirSync(dir, {withFileTypes: true});
  for(const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if(entry.isDirectory()) {
      if(entry.name === 'tests' || entry.name === 'vendor' || entry.name === 'node_modules') {
        continue;
      }
      walkSourceFiles(fullPath, results);
    } else if(/\.(?:js|mjs|ts|tsx|vue)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Platform Host Abstraction Layer (@/ugram/platform)', () => {
  let prevElectronHelpers;
  let prevAndroidBridge;
  let prevAndroidShim;
  let prevIosBridge;
  let prevWebkit;

  beforeEach(() => {
    resetPlatformAdapter();
    prevElectronHelpers = window.electronHelpers;
    prevAndroidBridge = window.__ugramAndroidBridge;
    prevAndroidShim = window.ugramAndroid;
    prevIosBridge = window.__ugramIosBridge;
    prevWebkit = window.webkit;
    delete window.electronHelpers;
    delete window.__ugramAndroidBridge;
    delete window.ugramAndroid;
    delete window.__ugramIosBridge;
    delete window.webkit;
    delete window.__ugramIosResolve;
    delete window.__ugramIosDispatch;
    document.body.innerHTML = '';
  });

  afterEach(() => {
    resetPlatformAdapter();
    if(prevElectronHelpers === undefined) delete window.electronHelpers;
    else window.electronHelpers = prevElectronHelpers;
    if(prevAndroidBridge === undefined) delete window.__ugramAndroidBridge;
    else window.__ugramAndroidBridge = prevAndroidBridge;
    if(prevAndroidShim === undefined) delete window.ugramAndroid;
    else window.ugramAndroid = prevAndroidShim;
    if(prevIosBridge === undefined) delete window.__ugramIosBridge;
    else window.__ugramIosBridge = prevIosBridge;
    if(prevWebkit === undefined) delete window.webkit;
    else window.webkit = prevWebkit;
    delete window.__ugramIosResolve;
    delete window.__ugramIosDispatch;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  describe('contract & DOM-clobbering guard', () => {
    it('exports canonical PLATFORM_IDS, PLATFORM_CAPABILITIES, and DEFAULT_CAPABILITIES', () => {
      expect(PLATFORM_IDS).toEqual({
        ELECTRON: 'electron',
        ANDROID: 'android',
        IOS: 'ios',
        WEB: 'web'
      });
      expect(Object.isFrozen(PLATFORM_IDS)).toBe(true);
      expect(Object.isFrozen(PLATFORM_CAPABILITIES)).toBe(true);
      expect(PLATFORM_CAPABILITIES).toHaveLength(18);
      for(const cap of PLATFORM_CAPABILITIES) {
        expect(DEFAULT_CAPABILITIES[cap]).toBe(false);
      }
    });

    it('rejects null, primitives, DOM Nodes, and HTMLCollections in isSafeHostObject', () => {
      expect(isSafeHostObject(null)).toBe(false);
      expect(isSafeHostObject(undefined)).toBe(false);
      expect(isSafeHostObject('str')).toBe(false);
      expect(isSafeHostObject(42)).toBe(false);
      expect(isSafeHostObject(document.createElement('div'))).toBe(false);
      expect(isSafeHostObject(document.createElement('mtr'))).toBe(false);
      expect(isSafeHostObject(document.getElementsByTagName('div'))).toBe(false);
      expect(isSafeHostObject({nodeType: 1})).toBe(false);
      expect(isSafeHostObject({})).toBe(true);
    });

    it('normalizes partial specs into a frozen canonical PlatformHost', () => {
      const host = createPlatformHost({
        id: 'custom',
        os: 'linux',
        isNative: true,
        isDesktop: true
      });
      expect(Object.isFrozen(host)).toBe(true);
      expect(Object.isFrozen(host.capabilities)).toBe(true);
      expect(Object.isFrozen(host.shell)).toBe(true);
      expect(Object.keys(host)).toEqual([
        'id',
        'os',
        'isNative',
        'isDesktop',
        'isMobile',
        'capabilities',
        'shell',
        'window',
        'multimodal',
        'bridge',
        'automation',
        'pip',
        'prefs',
        'downloads',
        'spellcheck',
        'proxy',
        'popout',
        'mediaTranscode',
        'locale'
      ]);
      expect(host.window).toBeNull();
      expect(host.multimodal).toBeNull();
      expect(host.shell).toEqual({
        openExternal: null,
        setContentProtection: null,
        share: null,
        haptic: null,
        toast: null,
        copyText: null,
        readText: null,
        saveFile: null
      });
    });
  });

  describe('Electron adapter', () => {
    it('rejects DOM-clobbered electronHelpers and plain objects without callable methods', () => {
      expect(isElectronHost({electronHelpers: document.createElement('mtr')})).toBe(false);
      expect(isElectronHost({electronHelpers: document.getElementsByTagName('div')})).toBe(false);
      expect(isElectronHost({electronHelpers: {}})).toBe(false);
      expect(isElectronHost({electronHelpers: {downloads: document.createElement('div')}})).toBe(false);
      expect(isElectronHost({electronHelpers: {openExternal: 'not-a-fn'}})).toBe(false);
      expect(createElectronAdapter({electronHelpers: document.createElement('div')})).toBeNull();
    });

    it('detects Electron host and delegates all 11 subsystems cleanly', async() => {
      const openExternal = vi.fn();
      const setContentProtection = vi.fn();
      const winClose = vi.fn();
      const winMin = vi.fn();
      const winMax = vi.fn();
      const mmGetState = vi.fn(async() => ({activeMode: 'telegram'}));
      const mmSwitchMode = vi.fn(async() => ({ok: true}));
      const mmSwitchTelegramAccount = vi.fn(async() => ({activeMode: 'telegram', activeAccountId: '2'}));
      const bridgeShare = vi.fn(async() => ({ok: true}));
      const bridgeGetHistory = vi.fn(async() => []);
      const autoGetState = vi.fn(async() => ({masterEnabled: true, rules: []}));
      const autoSaveRule = vi.fn(async() => ({ok: true}));
      const pipFocusMain = vi.fn();
      const prefsGet = vi.fn(async() => ({theme: 'dark'}));
      const prefsSet = vi.fn(async() => ({ok: true}));
      const downloadsApi = {
        getDownloadsDir: vi.fn(async() => '/tmp'),
        openFile: vi.fn(async() => ({ok: true})),
        showInFolder: vi.fn(async() => ({ok: true})),
        saveFileAs: vi.fn(async() => ({ok: true})),
        saveToDownloads: vi.fn(async() => ({ok: true}))
      };
      const spellcheckApi = {
        getState: vi.fn(async() => ({enabled: true, languages: ['en-US']})),
        setEnabled: vi.fn(async() => ({enabled: false}))
      };
      const proxyApi = {
        getState: vi.fn(async() => ({enabled: false, proxies: []})),
        setEnabled: vi.fn(async() => ({enabled: true})),
        setActive: vi.fn(async() => ({})),
        saveProxy: vi.fn(async() => ({})),
        deleteProxy: vi.fn(async() => ({})),
        testProxy: vi.fn(async() => ({ok: true, latencyMs: 12}))
      };
      const openChatPopout = vi.fn(async() => ({ok: true}));
      const openMediaPopout = vi.fn(async() => ({ok: true}));
      const closeAllPopouts = vi.fn(async() => ({ok: true}));
      const listPopouts = vi.fn(async() => []);
      const mediaTranscodeApi = {
        isAvailable: vi.fn(async() => true),
        createSession: vi.fn(async() => ({ok: true, sessionId: 's1', streamUrl: 'http://127.0.0.1:9999/transcode/s1.mp4?token=t'})),
        closeSession: vi.fn(async() => ({ok: true})),
        onRangeRequest: vi.fn(() => () => {})
      };

      window.electronHelpers = {
        openExternal,
        setContentProtection,
        windowControls: {
          platform: 'win32',
          isCustomWindow: true,
          close: winClose,
          minimize: winMin,
          toggleMaximize: winMax
        },
        multimodal: {
          getState: mmGetState,
          switchMode: mmSwitchMode,
          switchTelegramAccount: mmSwitchTelegramAccount
        },
        bridge: {share: bridgeShare, getHistory: bridgeGetHistory},
        automation: {getState: autoGetState, saveRule: autoSaveRule},
        pip: {supported: true, focusMainWindow: pipFocusMain},
        desktopPrefs: {get: prefsGet, set: prefsSet},
        downloads: downloadsApi,
        spellcheck: spellcheckApi,
        proxy: proxyApi,
        popout: {
          openChatPopout,
          openMediaPopout,
          closeAll: closeAllPopouts,
          list: listPopouts
        },
        mediaTranscode: mediaTranscodeApi
      };

      expect(isElectronHost()).toBe(true);
      const host = getPlatformHost();
      expect(host.id).toBe(PLATFORM_IDS.ELECTRON);
      expect(host.os).toBe('win32');
      expect(host.isNative).toBe(true);
      expect(host.isDesktop).toBe(true);
      expect(host.isMobile).toBe(false);
      expect(isNativeDesktop()).toBe(true);
      expect(isNativeMobile()).toBe(false);
      expect(isNativeHost()).toBe(true);

      // Capabilities
      expect(host.capabilities.externalLinks).toBe(true);
      expect(host.capabilities.contentProtection).toBe(true);
      expect(host.capabilities.customWindowControls).toBe(true);
      expect(host.capabilities.multimodal).toBe(true);
      expect(host.capabilities.bridge).toBe(true);
      expect(host.capabilities.automation).toBe(true);
      expect(host.capabilities.pip).toBe(true);
      expect(host.capabilities.prefs).toBe(true);
      expect(host.capabilities.downloads).toBe(true);
      expect(host.capabilities.spellcheck).toBe(true);
      expect(host.capabilities.proxy).toBe(true);
      expect(host.capabilities.popout).toBe(true);
      expect(host.capabilities.mediaTranscode).toBe(true);
      expect(hasPlatformCapability('popout')).toBe(true);
      expect(hasPlatformCapability('mediaTranscode')).toBe(true);

      // Subsystem delegations
      getPlatformShell().openExternal('https://ugram.dev');
      expect(openExternal).toHaveBeenCalledWith('https://ugram.dev');
      getPlatformShell().setContentProtection(true);
      expect(setContentProtection).toHaveBeenCalledWith(true);

      const winCtrl = getPlatformWindow();
      expect(winCtrl.os).toBe('win32');
      expect(winCtrl.platform).toBe('win32');
      expect(winCtrl.isCustomWindow).toBe(true);
      winCtrl.close();
      winCtrl.minimize();
      winCtrl.toggleMaximize();
      expect(winClose).toHaveBeenCalledOnce();
      expect(winMin).toHaveBeenCalledOnce();
      expect(winMax).toHaveBeenCalledOnce();

      await getPlatformMultimodal().switchMode('x');
      expect(mmSwitchMode).toHaveBeenCalledWith('x');
      await getPlatformMultimodal().switchTelegramAccount(2, {preserveHash: false, hash: ''});
      expect(mmSwitchTelegramAccount).toHaveBeenCalledWith(2, {preserveHash: false, hash: ''});
      await getPlatformBridge().share({text: 'hi'});
      expect(bridgeShare).toHaveBeenCalledWith({text: 'hi'});
      await getPlatformAutomation().saveRule({id: 'r1'});
      expect(autoSaveRule).toHaveBeenCalledWith({id: 'r1'});

      const pip = getPlatformPip();
      expect(pip.supported).toBe(true);
      expect(pip.enterNativePip).toBeNull();
      expect(pip.setVideoPlaying).toBeNull();
      pip.focusMainWindow();
      expect(pipFocusMain).toHaveBeenCalledOnce();

      await getPlatformPrefs().get();
      await getPlatformPrefs().set({a: 1});
      expect(prefsGet).toHaveBeenCalledOnce();
      expect(prefsSet).toHaveBeenCalledWith({a: 1});

      expect(getPlatformDownloads()).toBe(downloadsApi);
      expect(getPlatformSpellcheck()).toBe(spellcheckApi);
      expect(getPlatformProxy()).toBe(proxyApi);
      expect(getPlatformMediaTranscode()).toBe(mediaTranscodeApi);

      const popout = getPlatformPopout();
      await popout.openChat({peerId: '42'});
      await popout.openMedia({peerId: '42', mid: 7});
      await popout.closeAll();
      await popout.list();
      expect(openChatPopout).toHaveBeenCalledWith({peerId: '42'});
      expect(openMediaPopout).toHaveBeenCalledWith({peerId: '42', mid: 7});
      expect(closeAllPopouts).toHaveBeenCalledOnce();
      expect(listPopouts).toHaveBeenCalledOnce();

      // Backwards-compatible raw getter
      expect(getElectronHelpers()).toBe(window.electronHelpers);

      // shell.saveFile delegates to downloads.saveToDownloads and saveFileAs
      const sampleBlob = new Blob(['hello electron'], {type: 'text/plain'});
      await getPlatformShell().saveFile({
        blob: sampleBlob,
        fileName: 'note.txt',
        mimeType: 'text/plain',
        peerId: 101,
        mid: 202
      });
      expect(downloadsApi.saveToDownloads).toHaveBeenCalledWith(expect.objectContaining({
        fileName: 'note.txt',
        displayName: 'note.txt',
        mimeType: 'text/plain',
        peerId: 101,
        mid: 202,
        data: expect.any(Uint8Array)
      }));

      await getPlatformShell().saveFile({
        blob: sampleBlob,
        fileName: 'saved-as.txt',
        mimeType: 'text/plain',
        saveAs: true
      });
      expect(downloadsApi.saveFileAs).toHaveBeenCalledWith(expect.objectContaining({
        fileName: 'saved-as.txt',
        displayName: 'saved-as.txt',
        mimeType: 'text/plain',
        data: expect.any(Uint8Array)
      }));
    });
  });

  describe('Android adapter', () => {
    it('detects __ugramAndroidBridge, rejects DOM clobbering, and delegates shell, bridge, automation, and pip', async() => {
      expect(isAndroidHost({__ugramAndroidBridge: document.createElement('div')})).toBe(false);
      expect(isAndroidHost({__ugramAndroidBridge: {openExternal: 'nope'}})).toBe(false);

      const androidBridge = {
        openExternal: vi.fn(),
        setContentProtection: vi.fn(),
        shareToSystem: vi.fn(),
        hapticFeedback: vi.fn(),
        showToast: vi.fn(),
        copyToClipboard: vi.fn(),
        readClipboard: vi.fn(() => 'copied-value'),
        shareToWorkspace: vi.fn(),
        getBridgeHistoryJson: vi.fn(() => JSON.stringify([{id: 's1', target: 'telegram', text: 'hello'}])),
        clearBridgeHistory: vi.fn(),
        getAutomationStateJson: vi.fn(() => JSON.stringify({masterEnabled: true, rules: [{id: 'r1'}], runs: []})),
        setAutomationMasterEnabled: vi.fn(),
        toggleAutomationRule: vi.fn(),
        reportAutomationEvent: vi.fn(),
        enterPipMode: vi.fn(),
        setVideoPlaying: vi.fn()
      };
      window.__ugramAndroidBridge = androidBridge;

      expect(isAndroidHost()).toBe(true);
      const host = getPlatformHost();
      expect(host.id).toBe(PLATFORM_IDS.ANDROID);
      expect(host.os).toBe('android');
      expect(host.isNative).toBe(true);
      expect(host.isDesktop).toBe(false);
      expect(host.isMobile).toBe(true);
      expect(isNativeMobile()).toBe(true);
      expect(isNativeDesktop()).toBe(false);
      expect(getElectronHelpers()).toBeUndefined();

      expect(host.capabilities.externalLinks).toBe(true);
      expect(host.capabilities.contentProtection).toBe(true);
      expect(host.capabilities.nativeShare).toBe(true);
      expect(host.capabilities.haptics).toBe(true);
      expect(host.capabilities.toast).toBe(true);
      expect(host.capabilities.clipboard).toBe(true);
      expect(host.capabilities.bridge).toBe(true);
      expect(host.capabilities.automation).toBe(true);
      expect(host.capabilities.pip).toBe(true);

      // Shell methods
      host.shell.openExternal('https://example.org');
      expect(androidBridge.openExternal).toHaveBeenCalledWith('https://example.org');
      host.shell.setContentProtection(true);
      expect(androidBridge.setContentProtection).toHaveBeenCalledWith(true);
      host.shell.share({title: 'T', text: 'Body', url: 'https://ugram.dev'});
      expect(androidBridge.shareToSystem).toHaveBeenCalledWith('T', 'Body', 'https://ugram.dev');
      host.shell.haptic('heavy');
      expect(androidBridge.hapticFeedback).toHaveBeenCalledWith('heavy');
      host.shell.toast('Saved');
      expect(androidBridge.showToast).toHaveBeenCalledWith('Saved');
      host.shell.copyText('abc');
      expect(androidBridge.copyToClipboard).toHaveBeenCalledWith('abc');
      expect(host.shell.readText()).toBe('copied-value');

      // Bridge methods + events
      await host.bridge.share({target: 'x', text: 'yo', url: 'https://x.com', title: 'Hi', source: 'telegram'});
      expect(androidBridge.shareToWorkspace).toHaveBeenCalledWith('x', 'yo', 'https://x.com', 'Hi', 'telegram');
      await expect(host.bridge.getHistory()).resolves.toEqual([{id: 's1', target: 'telegram', text: 'hello'}]);
      await host.bridge.clearHistory();
      expect(androidBridge.clearBridgeHistory).toHaveBeenCalledOnce();
      await host.bridge.deliver('s1', 'reddit');
      expect(androidBridge.shareToWorkspace).toHaveBeenLastCalledWith('reddit', 'hello', '', '', 'telegram');

      const incomingSpy = vi.fn();
      const unsubIncoming = host.bridge.onIncoming(incomingSpy);
      window.dispatchEvent(new CustomEvent('ugram:android:bridge-incoming', {detail: {id: 'inc-1'}}));
      expect(incomingSpy).toHaveBeenCalledWith({id: 'inc-1'});
      unsubIncoming();

      // Automation methods
      await expect(host.automation.getState()).resolves.toEqual({
        masterEnabled: true,
        rules: [{id: 'r1'}],
        runs: []
      });
      await host.automation.setMasterEnabled(false);
      expect(androidBridge.setAutomationMasterEnabled).toHaveBeenCalledWith(false);
      await host.automation.toggleRule('r1', false);
      expect(androidBridge.toggleAutomationRule).toHaveBeenCalledWith('r1', false);
      await host.automation.reportEvent({type: 'x.like', itemKey: 'k1'});
      expect(androidBridge.reportAutomationEvent).toHaveBeenCalledWith(JSON.stringify({type: 'x.like', itemKey: 'k1'}));

      // PiP methods
      expect(host.pip.supported).toBe(true);
      host.pip.enterNativePip();
      expect(androidBridge.enterPipMode).toHaveBeenCalledOnce();
      host.pip.setVideoPlaying(true);
      expect(androidBridge.setVideoPlaying).toHaveBeenCalledWith(true);

      // setExternalToAnchor automatically uses Android openExternal
      const anchor = document.createElement('a');
      anchor.href = 'https://android-link.example/';
      setExternalToAnchor(anchor);
      document.body.append(anchor);
      const evt = new MouseEvent('click', {bubbles: true, cancelable: true});
      anchor.dispatchEvent(evt);
      expect(evt.defaultPrevented).toBe(true);
      expect(androidBridge.openExternal).toHaveBeenCalledWith('https://android-link.example/');
    });

    it('detects ugramAndroid shim fallback as well', () => {
      const openExternal = vi.fn();
      window.ugramAndroid = {isAndroid: true, openExternal};
      expect(isAndroidHost()).toBe(true);
      const host = createAndroidAdapter();
      expect(host.id).toBe(PLATFORM_IDS.ANDROID);
      host.shell.openExternal('https://shim.test');
      expect(openExternal).toHaveBeenCalledWith('https://shim.test');
    });
  });

  describe('iOS adapter', () => {
    it('supports direct __ugramIosBridge sync/promise host', async() => {
      const openExternal = vi.fn();
      const setContentProtection = vi.fn();
      const haptic = vi.fn();
      const toast = vi.fn();
      const prefs = {get: vi.fn(async() => ({ok: true})), set: vi.fn(async() => ({ok: true}))};
      const downloads = {openFile: vi.fn(async() => ({ok: true}))};
      const popout = {openChat: vi.fn(async() => ({ok: true}))};

      window.__ugramIosBridge = {
        openExternal,
        setContentProtection,
        haptic,
        toast,
        prefs,
        downloads,
        popout
      };

      expect(isIosHost()).toBe(true);
      const host = getPlatformHost();
      expect(host.id).toBe(PLATFORM_IDS.IOS);
      expect(host.os).toBe('ios');
      expect(host.isNative).toBe(true);
      expect(host.isMobile).toBe(true);
      expect(host.isDesktop).toBe(false);
      expect(host.prefs).toBe(prefs);
      expect(host.downloads).toBe(downloads);
      expect(host.popout).toBe(popout);

      host.shell.openExternal('https://ios.example');
      host.shell.setContentProtection(true);
      host.shell.haptic('medium');
      host.shell.toast('Hi iOS');
      expect(openExternal).toHaveBeenCalledWith('https://ios.example');
      expect(setContentProtection).toHaveBeenCalledWith(true);
      expect(haptic).toHaveBeenCalledWith('medium');
      expect(toast).toHaveBeenCalledWith('Hi iOS');
    });

    it('supports WKWebView webkit.messageHandlers.ugramBridge async correlation and event dispatch', async() => {
      expect(isIosHost({webkit: {messageHandlers: {ugramBridge: document.createElement('div')}}})).toBe(false);

      const posted = [];
      window.webkit = {
        messageHandlers: {
          ugramBridge: {
            postMessage: vi.fn((msg) => posted.push(msg))
          }
        }
      };

      expect(isIosHost()).toBe(true);
      const host = createIosAdapter(window);
      expect(host.id).toBe(PLATFORM_IDS.IOS);
      expect(typeof window.__ugramIosResolve).toBe('function');
      expect(typeof window.__ugramIosDispatch).toBe('function');

      // Async request/response correlation (resolve)
      const historyPromise = host.bridge.getHistory({limit: 5});
      expect(posted).toHaveLength(1);
      expect(posted[0]).toMatchObject({action: 'bridge.getHistory', payload: {limit: 5}});
      window.__ugramIosResolve(posted[0].id, [{id: 'ios-1', text: 'from swift'}]);
      await expect(historyPromise).resolves.toEqual([{id: 'ios-1', text: 'from swift'}]);

      // Envelope error rejection
      const readPromise = host.shell.readText();
      expect(posted).toHaveLength(2);
      window.__ugramIosResolve({id: posted[1].id, ok: false, error: 'CLIPBOARD_DENIED'});
      await expect(readPromise).rejects.toThrow('CLIPBOARD_DENIED');

      // Event dispatch + unsubscribe
      const onIncoming = vi.fn();
      const unsub = host.bridge.onIncoming(onIncoming);
      expect(window.__ugramIosDispatch('bridge:incoming', {id: 'evt-1'})).toBe(1);
      expect(onIncoming).toHaveBeenCalledWith({id: 'evt-1'});
      unsub();
      expect(window.__ugramIosDispatch('bridge:incoming', {id: 'evt-2'})).toBe(0);
    });
  });

  describe('Web adapter fallback', () => {
    it('falls back cleanly to Web adapter with null desktop subsystems and browser capabilities', () => {
      const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
      const focusSpy = vi.spyOn(window, 'focus').mockImplementation(() => {});

      const host = getPlatformHost();
      expect(host.id).toBe(PLATFORM_IDS.WEB);
      expect(host.os).toBe('web');
      expect(host.isNative).toBe(false);
      expect(host.isDesktop).toBe(false);
      expect(host.isMobile).toBe(false);
      expect(getPlatformId()).toBe(PLATFORM_IDS.WEB);
      expect(isNativeHost()).toBe(false);

      host.shell.openExternal('https://web.example');
      expect(openSpy).toHaveBeenCalledWith('https://web.example', '_blank', 'noopener,noreferrer');
      host.pip.focusMainWindow();
      expect(focusSpy).toHaveBeenCalledOnce();

      expect(host.window).toBeNull();
      expect(host.multimodal).toBeNull();
      expect(host.bridge).toBeNull();
      expect(host.automation).toBeNull();
      expect(host.prefs).toBeNull();
      expect(host.downloads).toBeNull();
      expect(host.spellcheck).toBeNull();
      expect(host.proxy).toBeNull();
      expect(host.popout).toBeNull();
      expect(host.mediaTranscode).toBeNull();
      expect(host.capabilities.customWindowControls).toBe(false);
      expect(host.capabilities.multimodal).toBe(false);
      expect(host.capabilities.downloads).toBe(false);
      expect(host.capabilities.proxy).toBe(false);
      expect(host.capabilities.popout).toBe(false);
      expect(host.capabilities.mediaTranscode).toBe(false);

      const webAdapter = createWebAdapter({
        open: vi.fn(),
        focus: vi.fn(),
        document: {pictureInPictureEnabled: true},
        navigator: {
          vibrate: vi.fn(),
          share: vi.fn(),
          clipboard: {writeText: vi.fn(), readText: vi.fn()}
        }
      });
      expect(webAdapter.capabilities.pip).toBe(true);
      expect(webAdapter.capabilities.haptics).toBe(true);
      expect(webAdapter.capabilities.nativeShare).toBe(true);
      expect(webAdapter.capabilities.clipboard).toBe(true);
    });

    it('implements browser file download cleanly inside webAdapter shell.saveFile', async() => {
      vi.useFakeTimers();
      try {
        const createdUrls = [];
        const revokedUrls = [];
        const scope = {
          create: vi.fn((blob) => {
            const url = `blob:web-test/${blob.size}`;
            createdUrls.push(url);
            return url;
          }),
          release: vi.fn((url) => revokedUrls.push(url))
        };
        const clickedAnchors = [];
        const origCreateElement = document.createElement.bind(document);
        vi.spyOn(document, 'createElement').mockImplementation((tagName) => {
          const el = origCreateElement(tagName);
          if(String(tagName).toLowerCase() === 'a') {
            el.dispatchEvent = vi.fn(() => {
              clickedAnchors.push({href: el.getAttribute('href'), download: el.download});
              return true;
            });
          }
          return el;
        });

        const onComplete = vi.fn();
        const result = await getPlatformShell().saveFile({
          blob: new Blob(['export-data'], {type: 'application/json'}),
          fileName: 'export.json',
          mimeType: 'application/json',
          objectUrlScope: scope,
          onComplete
        });

        expect(result).toMatchObject({ok: true, fileName: 'export.json'});
        expect(scope.create).toHaveBeenCalledOnce();
        expect(clickedAnchors).toEqual([{href: createdUrls[0], download: 'export.json'}]);
        expect(onComplete).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1000);
        expect(scope.release).toHaveBeenCalledWith(createdUrls[0]);
        expect(revokedUrls).toEqual([createdUrls[0]]);
        expect(onComplete).toHaveBeenCalledOnce();
      } finally {
        vi.useRealTimers();
      }
    });

    it('routes safeWindowOpen through getPlatformShell().openExternal on both web and native hosts', () => {
      const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
      safeWindowOpen('https://example.org/docs');
      expect(openSpy).toHaveBeenCalledWith('https://example.org/docs', '_blank', 'noopener,noreferrer');

      const nativeOpen = vi.fn();
      window.electronHelpers = {openExternal: nativeOpen};
      safeWindowOpen('https://example.org/electron');
      expect(nativeOpen).toHaveBeenCalledWith('https://example.org/electron');
      expect(openSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('registerPlatformAdapter / resetPlatformAdapter DI override', () => {
    it('supports both static adapter specs and factory functions and resets cleanly', () => {
      const customOpen = vi.fn();
      registerPlatformAdapter({
        id: 'ios',
        os: 'ios',
        isNative: true,
        isMobile: true,
        shell: {openExternal: customOpen}
      });

      expect(getPlatformId()).toBe('ios');
      expect(isNativeMobile()).toBe(true);
      getPlatformShell().openExternal('https://di.example');
      expect(customOpen).toHaveBeenCalledWith('https://di.example');

      registerPlatformAdapter((win) => ({
        id: 'electron',
        os: 'darwin',
        isNative: true,
        isDesktop: true,
        prefs: {get: () => ({hasWin: Boolean(win)})}
      }));
      expect(getPlatformId()).toBe('electron');
      expect(isNativeDesktop()).toBe(true);
      expect(getPlatformPrefs().get()).toEqual({hasWin: true});

      resetPlatformAdapter();
      expect(getPlatformId()).toBe(PLATFORM_IDS.WEB);
    });
  });

  describe('Architecture guard', () => {
    it('contains zero direct window.electronHelpers or globalThis.electronHelpers references outside electronAdapter.js', () => {
      const srcRoot = path.resolve(process.cwd(), 'src');
      const allowedFile = path.resolve(srcRoot, 'ugram/platform/adapters/electronAdapter.js');
      const files = walkSourceFiles(srcRoot);
      const forbiddenPattern = /\b(?:window|globalThis|win)\??\.electronHelpers\b/;
      const violations = [];

      for(const file of files) {
        if(file === allowedFile) {
          continue;
        }
        const content = fs.readFileSync(file, 'utf8');
        if(forbiddenPattern.test(content)) {
          violations.push(path.relative(process.cwd(), file));
        }
      }

      expect(violations).toEqual([]);
    });

    it('contains zero getElectronHelpers references outside src/ugram/platform/ and src/helpers/electronHelpers.js', () => {
      const srcRoot = path.resolve(process.cwd(), 'src');
      const allowedFiles = new Set([
        path.resolve(srcRoot, 'helpers/electronHelpers.js')
      ]);
      const platformDir = path.resolve(srcRoot, 'ugram/platform');
      const files = walkSourceFiles(srcRoot);
      const forbiddenPattern = /\bgetElectronHelpers\b/;
      const violations = [];

      for(const file of files) {
        if(allowedFiles.has(file) || file.startsWith(platformDir + path.sep)) {
          continue;
        }
        const content = fs.readFileSync(file, 'utf8');
        if(forbiddenPattern.test(content)) {
          violations.push(path.relative(process.cwd(), file));
        }
      }

      expect(violations).toEqual([]);
    });
  });
});
